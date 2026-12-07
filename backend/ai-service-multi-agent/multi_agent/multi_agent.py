import logging
from uuid import uuid4
from datetime import datetime, timezone
from contextlib import asynccontextmanager

from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, StrictBool
from starlette.concurrency import run_in_threadpool

from langchain_core.messages import HumanMessage, AIMessage
from langgraph.types import Command

from auth.jwt_auth import get_current_auth

from .multi_agent_graph import multi_agent, checkpointer
from .multi_agent_database import (
    conversations_collection,
    messages_collection,
    create_indexes,
)

logger = logging.getLogger(__name__)


# 1. APPLICATION
@asynccontextmanager
async def lifespan(app: FastAPI):
    await run_in_threadpool(create_indexes)
    yield


app = FastAPI(
    title="Multi Agent AI Service",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

API_PREFIX = "/api/v1/customer-session/ai-service-multi-agent"


# 2. REQUEST MODELS
class ChatRequest(BaseModel):
    message: str | None = None
    conversation_id: str | None = None
    decisions: dict[str, StrictBool] | None = None


class CreateConversationRequest(BaseModel):
    conversation_id: str | None = None


class RenameConversationRequest(BaseModel):
    title: str = Field(min_length=1, max_length=100)


# 3. CUSTOMER AUTHENTICATION
async def get_customer_auth(auth: dict = Depends(get_current_auth)):
    user = auth["user"]
    roles = user.get("roles", [])

    if not isinstance(roles, list) or "CUSTOMER" not in roles:
        raise HTTPException(
            status_code=403,
            detail="Bạn không có quyền sử dụng Customer AI.",
        )

    return auth


# 4. CONVERSATION HELPERS
def get_owned_conversation(conversation_id: str, user_id: str):
    conversation = conversations_collection.find_one({
        "_id": conversation_id,
        "user_id": user_id,
    })

    if not conversation:
        raise HTTPException(
            status_code=404,
            detail="Không tìm thấy cuộc trò chuyện.",
        )

    return conversation


def create_new_conversation(
    user_id: str,
    title: str = "Cuộc trò chuyện mới",
):
    conversation_id = str(uuid4())
    now = datetime.now(timezone.utc)

    conversations_collection.insert_one({
        "_id": conversation_id,
        "user_id": user_id,
        "title": title,
        "processing": False,
        "created_at": now,
        "updated_at": now,
    })

    return conversation_id


# 5. CONVERSATION LOCK
def acquire_conversation(conversation_id: str, user_id: str):
    result = conversations_collection.update_one(
        {
            "_id": conversation_id,
            "user_id": user_id,
            "processing": {"$ne": True},
        },
        {
            "$set": {"processing": True},
        },
    )

    if result.modified_count == 0:
        get_owned_conversation(conversation_id, user_id)

        raise HTTPException(
            status_code=409,
            detail="Cuộc trò chuyện đang được xử lý.",
        )


def release_conversation(conversation_id: str, user_id: str):
    conversations_collection.update_one(
        {
            "_id": conversation_id,
            "user_id": user_id,
        },
        {
            "$set": {"processing": False},
        },
    )


# 6. SAVE CHAT MESSAGES
def save_chat_messages(
    conversation_id: str,
    user_id: str,
    message: str,
    response: str,
):
    messages_collection.insert_many([
        {
            "conversation_id": conversation_id,
            "role": "user",
            "content": message,
            "created_at": datetime.now(timezone.utc),
        },
        {
            "conversation_id": conversation_id,
            "role": "assistant",
            "content": response,
            "created_at": datetime.now(timezone.utc),
        },
    ])

    conversations_collection.update_one(
        {
            "_id": conversation_id,
            "user_id": user_id,
            "title": "Cuộc trò chuyện mới",
        },
        {
            "$set": {"title": message[:50]},
        },
    )

    conversations_collection.update_one(
        {
            "_id": conversation_id,
            "user_id": user_id,
        },
        {
            "$set": {"updated_at": datetime.now(timezone.utc)},
        },
    )


# 7. HUMAN-IN-THE-LOOP
def get_pending_interrupts(snapshot):
    # Lấy các interrupt đang chờ trong Graph và Subgraph.
    interrupts = {}

    if not snapshot.next:
        return interrupts

    for item in snapshot.interrupts:
        interrupts[item.id] = item

    for task in snapshot.tasks:
        subgraph_state = task.state

        if hasattr(subgraph_state, "tasks"):
            interrupts.update(get_pending_interrupts(subgraph_state))

    return interrupts


def serialize_approvals(interrupts):
    # Chuyển dữ liệu interrupt thành JSON trả về Frontend.
    return [
        {
            "interrupt_id": item.id,
            "action": item.value["action"],
            "message": item.value["message"],
            "data": item.value["data"],
        }
        for item in interrupts
    ]


# ============================================================
# API 1. POST - CHAT WITH MULTI AGENT
# ============================================================
@app.post(f"{API_PREFIX}/chat")
async def chat(
    request: ChatRequest,
    auth: dict = Depends(get_customer_auth),
):
    user_id = auth["user"]["sub"]
    access_token = auth["access_token"]

    message = (request.message or "").strip()
    conversation_id = request.conversation_id
    decisions = request.decisions
    is_resume = decisions is not None

    # 1. Validate Request
    if is_resume:
        if not conversation_id or not decisions or message:
            raise HTTPException(
                status_code=400,
                detail="Yêu cầu xác nhận không hợp lệ.",
            )
    elif not message:
        raise HTTPException(
            status_code=400,
            detail="Tin nhắn không được để trống.",
        )

    # 2. Create Conversation
    if conversation_id is None:
        conversation_id = await run_in_threadpool(
            create_new_conversation,
            user_id,
            message[:50],
        )

    # 3. Acquire Conversation Lock
    await run_in_threadpool(
        acquire_conversation,
        conversation_id,
        user_id,
    )

    try:
        # 4. Graph Configuration
        config = {
            "configurable": {
                "thread_id": conversation_id,
            },
            "recursion_limit": 50,
        }

        context = {
            "user_id": user_id,
            "access_token": access_token,
        }

        # 5. Check Graph State
        snapshot = await multi_agent.aget_state(
            config,
            subgraphs=True,
        )

        pending = get_pending_interrupts(snapshot)

        # 6. Resume Graph - HUMAN-IN-THE-LOOP
        if is_resume:
            if not pending:
                raise HTTPException(
                    status_code=409,
                    detail="Không có yêu cầu đang chờ xác nhận.",
                )

            # Kiểm tra đúng các interrupt đang chờ.
            if set(decisions) != set(pending):
                raise HTTPException(
                    status_code=409,
                    detail="Yêu cầu xác nhận không còn hợp lệ.",
                )

            print("[MULTI AGENT] RESUME GRAPH")

            result = await multi_agent.ainvoke(
                Command(resume=decisions),
                config=config,
                context=context,
            )

            # Nội dung hiển thị trong lịch sử chat.
            action_labels = {
                "update_account_information": "cập nhật thông tin tài khoản",
                "update_customer_information": "cập nhật thông tin khách hàng",
                "create_customer_address": "thêm địa chỉ",
                "update_customer_address": "chỉnh sửa địa chỉ",
                "delete_customer_address": "xóa địa chỉ",
                "set_default_customer_address": "thiết lập địa chỉ mặc định",
            }

            lines = []

            for interrupt_id, approved in decisions.items():
                action = pending[interrupt_id].value["action"]
                label = action_labels.get(action, "thao tác")
                decision = "Xác nhận" if approved else "Hủy"

                lines.append(f"{decision} {label}")

            message = "\n".join(lines)

        # 7. Invoke Graph - Tin nhắn mới
        else:
            if pending:
                raise HTTPException(
                    status_code=409,
                    detail="Vui lòng xác nhận hoặc hủy yêu cầu đang chờ.",
                )

            if snapshot.next:
                raise HTTPException(
                    status_code=409,
                    detail="Lượt xử lý trước chưa hoàn tất.",
                )

            result = await multi_agent.ainvoke(
                {
                    "messages": [HumanMessage(content=message)],
                },
                config=config,
                context=context,
            )

        # 8. Handle Interrupt
        interrupts = result.get("__interrupt__", [])

        if interrupts:
            print("[MULTI AGENT] WAITING CONFIRMATION")

            approvals = serialize_approvals(interrupts)

            labels = {
                # USER AGENT
                "user_name": "Tên tài khoản mới",
                "user_phone": "Số điện thoại mới",

                # CUSTOMER INFORMATION
                "customer_full_name": "Họ và tên",
                "customer_date_of_birth": "Ngày sinh",
                "customer_gender": "Giới tính",

                # CUSTOMER ADDRESS
                "address_id": "Mã địa chỉ",
                "current_address": "Địa chỉ hiện tại",
                "customer_address_line": "Địa chỉ chi tiết",
                "customer_address_ward": "Phường/xã",
                "customer_address_province": "Tỉnh/thành phố",
                "customer_address_default": "Địa chỉ mặc định",
            }

            lines = []

            for approval in approvals:
                lines.append(approval["message"])

                for key, value in approval["data"].items():
                    label = labels.get(key, key)

                    # FORMAT CURRENT ADDRESS
                    if key == "current_address" and isinstance(value, dict):
                        value = ", ".join(filter(None, [
                            value.get("customer_address_line"),
                            value.get("customer_address_ward"),
                            value.get("customer_address_province"),
                        ]))

                    # FORMAT GENDER
                    elif key == "customer_gender":
                        value = {
                            "MALE": "Nam",
                            "FEMALE": "Nữ",
                            "OTHER": "Khác",
                        }.get(value, value)

                    # FORMAT BOOLEAN
                    elif isinstance(value, bool):
                        value = "Có" if value else "Không"

                    lines.append(f"- {label}: {value}")

            content = "\n".join(lines)

            await run_in_threadpool(
                save_chat_messages,
                conversation_id,
                user_id,
                message,
                content,
            )

            return {
                "conversation_id": conversation_id,
                "status": "WAITING_CONFIRMATION",
                "message": content,
                "approvals": approvals,
            }

        # 9. Get Final Response
        last_message = result["messages"][-1]

        if (
            result.get("next_agent") != "FINISH"
            or not isinstance(last_message, AIMessage)
            or last_message.name != "supervisor"
        ):
            raise RuntimeError("Multi Agent chưa hoàn thành yêu cầu.")

        content = last_message.content

        if isinstance(content, list):
            content = "".join(
                item.get("text", "")
                for item in content
                if isinstance(item, dict)
                and item.get("type") == "text"
            )

        if not isinstance(content, str) or not content.strip():
            raise RuntimeError("Multi Agent trả về phản hồi rỗng.")

        # 10. Save Messages
        await run_in_threadpool(
            save_chat_messages,
            conversation_id,
            user_id,
            message,
            content,
        )

        # 11. Return Response
        return {
            "conversation_id": conversation_id,
            "status": "COMPLETED",
            "message": content,
            "approvals": [],
        }

    except HTTPException:
        raise

    except Exception:
        logger.exception("Multi Agent processing failed.")

        raise HTTPException(
            status_code=503,
            detail="Multi Agent chưa thể xử lý yêu cầu.",
        )

    finally:
        await run_in_threadpool(
            release_conversation,
            conversation_id,
            user_id,
        )


# ============================================================
# API 2. GET - LIST CONVERSATIONS
# ============================================================
@app.get(f"{API_PREFIX}/conversations")
def get_conversations(
    auth: dict = Depends(get_customer_auth),
):
    user_id = auth["user"]["sub"]

    conversations = list(
        conversations_collection.find(
            {"user_id": user_id},
            {
                "_id": 1,
                "title": 1,
                "created_at": 1,
                "updated_at": 1,
            },
        ).sort("updated_at", -1)
    )

    return {
        "user_id": user_id,
        "total": len(conversations),
        "conversations": [
            {
                "conversation_id": str(item["_id"]),
                "title": item["title"],
                "created_at": item["created_at"],
                "updated_at": item["updated_at"],
            }
            for item in conversations
        ],
    }


# ============================================================
# API 3. GET - CONVERSATION MESSAGES
# ============================================================
@app.get(f"{API_PREFIX}/conversations/{{conversation_id}}/messages")
def get_conversation_messages(
    conversation_id: str,
    auth: dict = Depends(get_customer_auth),
):
    user_id = auth["user"]["sub"]

    get_owned_conversation(conversation_id, user_id)

    messages = list(
        messages_collection.find({
            "conversation_id": conversation_id,
        }).sort([
            ("created_at", 1),
            ("_id", 1),
        ])
    )

    return {
        "conversation_id": conversation_id,
        "total": len(messages),
        "messages": [
            {
                "id": str(item["_id"]),
                "role": item["role"],
                "content": item["content"],
                "created_at": item["created_at"],
            }
            for item in messages
        ],
    }


# ============================================================
# API 4. POST - CREATE CONVERSATION
# ============================================================
@app.post(f"{API_PREFIX}/conversations")
def create_conversation(
    request: CreateConversationRequest,
    auth: dict = Depends(get_customer_auth),
):
    user_id = auth["user"]["sub"]

    if request.conversation_id:
        get_owned_conversation(request.conversation_id, user_id)

        has_message = messages_collection.find_one({
            "conversation_id": request.conversation_id,
        })

        if not has_message:
            raise HTTPException(
                status_code=400,
                detail="Cuộc trò chuyện hiện tại chưa có tin nhắn.",
            )

    conversation_id = create_new_conversation(user_id)

    return {
        "conversation_id": conversation_id,
        "title": "Cuộc trò chuyện mới",
        "message": "Tạo cuộc trò chuyện thành công.",
    }


# ============================================================
# API 5. DELETE - DELETE CONVERSATION
# ============================================================
@app.delete(f"{API_PREFIX}/conversations/{{conversation_id}}")
def delete_conversation(
    conversation_id: str,
    auth: dict = Depends(get_customer_auth),
):
    user_id = auth["user"]["sub"]

    acquire_conversation(conversation_id, user_id)

    try:
        # Xóa LangGraph Checkpoint
        checkpointer.delete_thread(conversation_id)

        # Xóa lịch sử tin nhắn
        deleted_messages = messages_collection.delete_many({
            "conversation_id": conversation_id,
        })

        # Xóa cuộc trò chuyện
        deleted_conversation = conversations_collection.delete_one({
            "_id": conversation_id,
            "user_id": user_id,
        })

        if deleted_conversation.deleted_count == 0:
            raise HTTPException(
                status_code=500,
                detail="Không thể xóa cuộc trò chuyện.",
            )

        return {
            "conversation_id": conversation_id,
            "deleted_messages": deleted_messages.deleted_count,
            "message": "Xóa cuộc trò chuyện thành công.",
        }

    finally:
        release_conversation(conversation_id, user_id)


# ============================================================
# API 6. PATCH - RENAME CONVERSATION
# ============================================================
@app.patch(f"{API_PREFIX}/conversations/{{conversation_id}}/rename")
def rename_conversation(
    conversation_id: str,
    request: RenameConversationRequest,
    auth: dict = Depends(get_customer_auth),
):
    user_id = auth["user"]["sub"]
    title = request.title.strip()

    if not title:
        raise HTTPException(
            status_code=400,
            detail="Tên cuộc trò chuyện không được để trống.",
        )

    get_owned_conversation(conversation_id, user_id)

    now = datetime.now(timezone.utc)

    result = conversations_collection.update_one(
        {
            "_id": conversation_id,
            "user_id": user_id,
            "processing": {"$ne": True},
        },
        {
            "$set": {
                "title": title,
                "updated_at": now,
            },
        },
    )

    if result.matched_count == 0:
        raise HTTPException(
            status_code=409,
            detail="Không thể đổi tên cuộc trò chuyện lúc này.",
        )

    return {
        "conversation_id": conversation_id,
        "title": title,
        "updated_at": now,
        "message": "Đổi tên cuộc trò chuyện thành công.",
    }


# ============================================================
# API 7. GET - PENDING APPROVALS
# ============================================================
@app.get(f"{API_PREFIX}/conversations/{{conversation_id}}/approvals")
async def get_pending_approvals(
    conversation_id: str,
    auth: dict = Depends(get_customer_auth),
):
    user_id = auth["user"]["sub"]

    await run_in_threadpool(
        acquire_conversation,
        conversation_id,
        user_id,
    )

    try:
        config = {
            "configurable": {
                "thread_id": conversation_id,
            },
        }

        snapshot = await multi_agent.aget_state(
            config,
            subgraphs=True,
        )

        pending = get_pending_interrupts(snapshot)
        approvals = serialize_approvals(pending.values())

        if approvals:
            status = "WAITING_CONFIRMATION"
        elif snapshot.next:
            status = "INCOMPLETE"
        else:
            status = "IDLE"

        return {
            "conversation_id": conversation_id,
            "status": status,
            "approvals": approvals,
        }

    finally:
        await run_in_threadpool(
            release_conversation,
            conversation_id,
            user_id,
        )