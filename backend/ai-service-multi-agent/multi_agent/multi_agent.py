# import logging
# from uuid import uuid4
# from datetime import datetime, timezone
# from contextlib import asynccontextmanager

# from fastapi import FastAPI, APIRouter, Depends, HTTPException, Request
# from fastapi.middleware.cors import CORSMiddleware
# from pydantic import BaseModel, Field, StrictBool
# from starlette.concurrency import run_in_threadpool

# from langchain_core.messages import HumanMessage, AIMessage
# from langgraph.types import Command

# from auth.jwt_auth import get_current_auth

# from .global_graph import global_graph, checkpointer
# from .user_agent.user_service.admin_session import (
#     get_account_information as get_admin_account,
#     get_employee_list as get_admin_employee_list,
# )
# from .multi_agent_database import (
#     conversations_collection,
#     messages_collection,
#     create_indexes,
# )

# logger = logging.getLogger(__name__)


# # 1. APPLICATION
# @asynccontextmanager
# async def lifespan(app: FastAPI):
#     await run_in_threadpool(create_indexes)
#     yield


# app = FastAPI(
#     title="Multi Agent AI Service",
#     lifespan=lifespan,
# )

# app.add_middleware(
#     CORSMiddleware,
#     allow_origins=["http://localhost:3000"],
#     allow_credentials=True,
#     allow_methods=["*"],
#     allow_headers=["*"],
# )

# CUSTOMER_API_PREFIX = "/api/v1/customer-session/ai-service-multi-agent"
# ADMIN_API_PREFIX = "/api/v1/admin-session/ai-service-multi-agent"
# router = APIRouter()
# GRAPH_VERSION = 2


# # 2. REQUEST MODELS
# class ChatRequest(BaseModel):
#     message: str | None = None
#     conversation_id: str | None = None
#     decisions: dict[str, StrictBool] | None = None


# class CreateConversationRequest(BaseModel):
#     conversation_id: str | None = None


# class RenameConversationRequest(BaseModel):
#     title: str = Field(min_length=1, max_length=100)


# # 3. SESSION AUTHENTICATION
# async def get_session_auth(
#     request: Request,
#     auth: dict = Depends(get_current_auth),
# ):
#     roles = auth["user"].get("roles", [])
#     path = request.url.path

#     print("[SESSION AUTH] PATH:", path)
#     print("[SESSION AUTH] ROLES:", roles)

#     if not isinstance(roles, list) or not all(
#         isinstance(role, str) for role in roles
#     ):
#         raise HTTPException(
#             status_code=403,
#             detail="Role không hợp lệ.",
#         )

#     # CUSTOMER SESSION
#     if path.startswith(CUSTOMER_API_PREFIX + "/"):
#         if "CUSTOMER" not in roles:
#             raise HTTPException(
#                 status_code=403,
#                 detail="Bạn không có quyền sử dụng Customer AI.",
#             )

#         return {
#             **auth,
#             "session": "customer",
#             "access_scope": "customer",
#         }

#     # ADMIN SESSION
#     if path.startswith(ADMIN_API_PREFIX + "/"):
#         if not set(roles) & {"ADMIN", "MANAGER", "EMPLOYEE"}:
#             raise HTTPException(
#                 status_code=403,
#                 detail="Bạn không có quyền sử dụng Admin AI.",
#             )

#         scope = await resolve_admin_scope(auth)

#         return {
#             **auth,
#             "session": "admin",
#             "access_scope": scope,
#         }

#     raise HTTPException(
#         status_code=403,
#         detail="Session không hợp lệ.",
#     )

# async def resolve_admin_scope(auth: dict):
#     roles = auth["user"]["roles"]

#     # Xác minh tài khoản còn hoạt động bằng API có sẵn.
#     account = await get_admin_account(access_token=auth["access_token"])
#     if not account.get("success"):
#         status = account.get("status_code")
#         raise HTTPException(status_code=status if status in (401, 403) else 503,
#                             detail="Không thể xác minh tài khoản quản trị.")
#     if account["data"].get("user_id") != auth["user"]["sub"]:
#         raise HTTPException(status_code=403, detail="Không thể xác minh tài khoản.")

#     # Phạm vi hội thoại phải khớp quyền hiện tại; ưu tiên ADMIN như User Service.
#     if "ADMIN" in roles:
#         scope = "ADMIN"
#     elif "MANAGER" in roles:
#         # API employee-list đã giới hạn theo chi nhánh của chính Manager.
#         # Manager ACTIVE có ít nhất một nhân viên trong phạm vi (chính mình).
#         result = await get_admin_employee_list(access_token=auth["access_token"], limit=1)
#         if result.get("success"):
#             employees = result["data"].get("employees", [])
#             branch = employees[0].get("employee_branch_id") if employees else None
#             if type(branch) is not int or branch <= 0:
#                 raise HTTPException(status_code=503, detail="Không thể xác minh chi nhánh quản lý.")
#             scope = f"MANAGER:{branch}"
#         elif result.get("status_code") == 403:
#             # Không có quyền tra cứu nhân viên; vẫn cho phép tra cứu tài khoản bản thân.
#             scope = "MANAGER:NO_BRANCH"
#         else:
#             raise HTTPException(status_code=503, detail="Không thể xác minh chi nhánh quản lý.")
#     else:
#         scope = "EMPLOYEE"

#     return scope


# # ============================================================
# # SESSION-SCOPED CONVERSATIONS
# # ============================================================
# def conversation_scope(auth: dict):
#     user_id = auth["user"]["sub"]
#     if auth["session"] == "customer":
#         # Hội thoại cũ chưa có session chỉ thuộc Customer.
#         return {"user_id": user_id, "$or": [
#             {"session": "customer"}, {"session": {"$exists": False}},
#         ]}
#     return {"user_id": user_id, "session": "admin",
#             "access_scope": auth["access_scope"], "revoked": {"$ne": True}}


# def graph_thread_id(conversation: dict):
#     if conversation.get("graph_version") != GRAPH_VERSION:
#         return str(conversation["_id"])
#     return f"v{GRAPH_VERSION}:{conversation['session']}:{conversation['_id']}"


# def require_current_graph(conversation: dict):
#     if conversation.get("graph_version") != GRAPH_VERSION:
#         raise HTTPException(status_code=409, detail=(
#             "Cuộc trò chuyện thuộc Graph cũ. Vui lòng tạo cuộc trò chuyện mới để tiếp tục."
#         ))


# # 4. CONVERSATION HELPERS
# def get_owned_conversation(conversation_id: str, auth: dict):
#     conversation = conversations_collection.find_one({
#         "_id": conversation_id,
#         **conversation_scope(auth),
#     })

#     if not conversation:
#         raise HTTPException(
#             status_code=404,
#             detail="Không tìm thấy cuộc trò chuyện.",
#         )

#     return conversation


# def create_new_conversation(
#     auth: dict,
#     title: str = "Cuộc trò chuyện mới",
# ):
#     conversation_id = str(uuid4())
#     now = datetime.now(timezone.utc)

#     conversations_collection.insert_one({
#         "_id": conversation_id,
#         "user_id": auth["user"]["sub"],
#         "session": auth["session"],
#         "access_scope": auth["access_scope"],
#         "graph_version": GRAPH_VERSION,
#         "title": title,
#         "processing": False,
#         "created_at": now,
#         "updated_at": now,
#     })

#     return conversation_id


# # 5. CONVERSATION LOCK
# def acquire_conversation(conversation_id: str, auth: dict):
#     result = conversations_collection.update_one(
#         {
#             "_id": conversation_id,
#             **conversation_scope(auth),
#             "processing": {"$ne": True},
#         },
#         {
#             "$set": {"processing": True},
#         },
#     )

#     if result.modified_count == 0:
#         get_owned_conversation(conversation_id, auth)

#         raise HTTPException(
#             status_code=409,
#             detail="Cuộc trò chuyện đang được xử lý.",
#         )


# def release_conversation(conversation_id: str, auth: dict):
#     conversations_collection.update_one(
#         {
#             "_id": conversation_id,
#             **conversation_scope(auth),
#         },
#         {
#             "$set": {"processing": False},
#         },
#     )


# # 6. SAVE CHAT MESSAGES
# def save_chat_messages(
#     conversation_id: str,
#     auth: dict,
#     message: str,
#     response: str,
# ):
#     messages_collection.insert_many([
#         {
#             "conversation_id": conversation_id,
#             "role": "user",
#             "content": message,
#             "created_at": datetime.now(timezone.utc),
#         },
#         {
#             "conversation_id": conversation_id,
#             "role": "assistant",
#             "content": response,
#             "created_at": datetime.now(timezone.utc),
#         },
#     ])

#     conversations_collection.update_one(
#         {
#             "_id": conversation_id,
#             **conversation_scope(auth),
#             "title": "Cuộc trò chuyện mới",
#         },
#         {
#             "$set": {"title": message[:50]},
#         },
#     )

#     conversations_collection.update_one(
#         {
#             "_id": conversation_id,
#             **conversation_scope(auth),
#         },
#         {
#             "$set": {"updated_at": datetime.now(timezone.utc)},
#         },
#     )


# # 7. HUMAN-IN-THE-LOOP
# def get_pending_interrupts(snapshot):
#     # Lấy các interrupt đang chờ trong Graph và Subgraph.
#     interrupts = {}

#     if not snapshot.next:
#         return interrupts

#     for item in snapshot.interrupts:
#         interrupts[item.id] = item

#     for task in snapshot.tasks:
#         subgraph_state = task.state

#         if hasattr(subgraph_state, "tasks"):
#             interrupts.update(get_pending_interrupts(subgraph_state))

#     return interrupts


# def serialize_approvals(interrupts):
#     # Chuyển dữ liệu interrupt thành JSON trả về Frontend.
#     return [
#         {
#             "interrupt_id": item.id,
#             "action": item.value["action"],
#             "message": item.value["message"],
#             "data": item.value["data"],
#         }
#         for item in interrupts
#     ]


# # ============================================================
# # API 1. POST - CHAT WITH MULTI AGENT
# # ============================================================
# @router.post("/chat")
# async def chat(
#     request: ChatRequest,
#     auth: dict = Depends(get_session_auth),
# ):
#     user_id = auth["user"]["sub"]
#     access_token = auth["access_token"]

#     message = (request.message or "").strip()
#     conversation_id = request.conversation_id
#     decisions = request.decisions
#     is_resume = decisions is not None

#     if is_resume and auth["session"] == "admin":
#         raise HTTPException(status_code=400, detail="Admin AI hiện chỉ hỗ trợ tra cứu.")

#     # 1. Validate Request
#     if is_resume:
#         if not conversation_id or not decisions or message:
#             raise HTTPException(
#                 status_code=400,
#                 detail="Yêu cầu xác nhận không hợp lệ.",
#             )
#     elif not message:
#         raise HTTPException(
#             status_code=400,
#             detail="Tin nhắn không được để trống.",
#         )

#     # 2. Create Conversation
#     if conversation_id is None:
#         conversation_id = await run_in_threadpool(
#             create_new_conversation,
#             auth,
#             message[:50],
#         )

#     # 3. Acquire Conversation Lock
#     await run_in_threadpool(
#         acquire_conversation,
#         conversation_id,
#         auth,
#     )

#     try:
#         # 4. Graph Configuration
#         conversation = await run_in_threadpool(get_owned_conversation, conversation_id, auth)
#         require_current_graph(conversation)
#         config = {
#             "configurable": {
#                 "thread_id": graph_thread_id(conversation),
#             },
#             "recursion_limit": 50,
#         }

#         context = {
#             "user_id": user_id,
#             "access_token": access_token,
#             "roles": auth["user"]["roles"],
#             "session": auth["session"],
#         }

#         # 5. Check Graph State
#         snapshot = await global_graph.aget_state(
#             config,
#             subgraphs=True,
#         )

#         if snapshot.values.get("session") not in (None, auth["session"]):
#             raise HTTPException(status_code=403, detail="Session checkpoint không hợp lệ.")

#         pending = get_pending_interrupts(snapshot)

#         # 6. Resume Graph - HUMAN-IN-THE-LOOP
#         if is_resume:
#             if not pending:
#                 raise HTTPException(
#                     status_code=409,
#                     detail="Không có yêu cầu đang chờ xác nhận.",
#                 )

#             # Kiểm tra đúng các interrupt đang chờ.
#             if set(decisions) != set(pending):
#                 raise HTTPException(
#                     status_code=409,
#                     detail="Yêu cầu xác nhận không còn hợp lệ.",
#                 )

#             print("[MULTI AGENT] RESUME GRAPH")

#             result = await global_graph.ainvoke(
#                 Command(resume=decisions),
#                 config=config,
#                 context=context,
#             )

#             # Nội dung hiển thị trong lịch sử chat.
#             action_labels = {
#                 "update_account_information": "cập nhật thông tin tài khoản",
#                 "update_customer_information": "cập nhật thông tin khách hàng",
#                 "create_customer_address": "thêm địa chỉ",
#                 "update_customer_address": "chỉnh sửa địa chỉ",
#                 "delete_customer_address": "xóa địa chỉ",
#                 "set_default_customer_address": "thiết lập địa chỉ mặc định",
#             }

#             lines = []

#             for interrupt_id, approved in decisions.items():
#                 action = pending[interrupt_id].value["action"]
#                 label = action_labels.get(action, "thao tác")
#                 decision = "Xác nhận" if approved else "Hủy"

#                 lines.append(f"{decision} {label}")

#             message = "\n".join(lines)

#         # 7. Invoke Graph - Tin nhắn mới
#         else:
#             if pending:
#                 raise HTTPException(
#                     status_code=409,
#                     detail="Vui lòng xác nhận hoặc hủy yêu cầu đang chờ.",
#                 )

#             if snapshot.next:
#                 raise HTTPException(
#                     status_code=409,
#                     detail="Lượt xử lý trước chưa hoàn tất.",
#                 )

#             result = await global_graph.ainvoke(
#                 {
#                     "messages": [HumanMessage(content=message)],
#                 },
#                 config=config,
#                 context=context,
#             )

#         # Kiểm tra lại phạm vi trước khi trả dữ liệu quản trị.
#         if auth["session"] == "admin":
#             try:
#                 current_scope = await resolve_admin_scope(auth)
#                 if current_scope != auth["access_scope"]:
#                     raise HTTPException(status_code=403, detail="Phạm vi quản trị đã thay đổi.")
#             except Exception:
#                 # Không cho tái sử dụng checkpoint có thể chứa dữ liệu khác phạm vi.
#                 await run_in_threadpool(
#                     conversations_collection.update_one,
#                     {"_id": conversation_id, **conversation_scope(auth)},
#                     {"$set": {"revoked": True, "processing": False}},
#                 )
#                 raise

#         # 8. Handle Interrupt
#         interrupts = result.get("__interrupt__", [])

#         if interrupts:
#             if auth["session"] == "admin":
#                 raise RuntimeError("Admin Graph không hỗ trợ interrupt.")
#             print("[MULTI AGENT] WAITING CONFIRMATION")

#             approvals = serialize_approvals(interrupts)

#             labels = {
#                 # USER AGENT
#                 "user_name": "Tên tài khoản mới",
#                 "user_phone": "Số điện thoại mới",

#                 # CUSTOMER INFORMATION
#                 "customer_full_name": "Họ và tên",
#                 "customer_date_of_birth": "Ngày sinh",
#                 "customer_gender": "Giới tính",

#                 # CUSTOMER ADDRESS
#                 "address_id": "Mã địa chỉ",
#                 "current_address": "Địa chỉ hiện tại",
#                 "customer_address_line": "Địa chỉ chi tiết",
#                 "customer_address_ward": "Phường/xã",
#                 "customer_address_province": "Tỉnh/thành phố",
#                 "customer_address_default": "Địa chỉ mặc định",
#             }

#             lines = []

#             for approval in approvals:
#                 lines.append(approval["message"])

#                 for key, value in approval["data"].items():
#                     label = labels.get(key, key)

#                     # FORMAT CURRENT ADDRESS
#                     if key == "current_address" and isinstance(value, dict):
#                         value = ", ".join(filter(None, [
#                             value.get("customer_address_line"),
#                             value.get("customer_address_ward"),
#                             value.get("customer_address_province"),
#                         ]))

#                     # FORMAT GENDER
#                     elif key == "customer_gender":
#                         value = {
#                             "MALE": "Nam",
#                             "FEMALE": "Nữ",
#                             "OTHER": "Khác",
#                         }.get(value, value)

#                     # FORMAT BOOLEAN
#                     elif isinstance(value, bool):
#                         value = "Có" if value else "Không"

#                     lines.append(f"- {label}: {value}")

#             content = "\n".join(lines)

#             await run_in_threadpool(
#                 save_chat_messages,
#                 conversation_id,
#                 auth,
#                 message,
#                 content,
#             )

#             return {
#                 "conversation_id": conversation_id,
#                 "status": "WAITING_CONFIRMATION",
#                 "message": content,
#                 "approvals": approvals,
#             }

#         # 9. Get Final Response
#         last_message = result["messages"][-1]

#         if (
#             result.get("next_agent") != "FINISH"
#             or not isinstance(last_message, AIMessage)
#             or last_message.name != "supervisor"
#         ):
#             raise RuntimeError("Multi Agent chưa hoàn thành yêu cầu.")

#         content = last_message.content

#         if isinstance(content, list):
#             content = "".join(
#                 item.get("text", "")
#                 for item in content
#                 if isinstance(item, dict)
#                 and item.get("type") == "text"
#             )

#         if not isinstance(content, str) or not content.strip():
#             raise RuntimeError("Multi Agent trả về phản hồi rỗng.")

#         # 10. Save Messages
#         await run_in_threadpool(
#             save_chat_messages,
#             conversation_id,
#             auth,
#             message,
#             content,
#         )

#         # 11. Return Response
#         return {
#             "conversation_id": conversation_id,
#             "status": "COMPLETED",
#             "message": content,
#             "approvals": [],
#         }

#     except HTTPException:
#         raise

#     except Exception:
#         logger.exception("Multi Agent processing failed.")

#         raise HTTPException(
#             status_code=503,
#             detail="Multi Agent chưa thể xử lý yêu cầu.",
#         )

#     finally:
#         await run_in_threadpool(
#             release_conversation,
#             conversation_id,
#             auth,
#         )


# # ============================================================
# # API 2. GET - LIST CONVERSATIONS
# # ============================================================
# @router.get("/conversations")
# def get_conversations(
#     auth: dict = Depends(get_session_auth),
# ):
#     user_id = auth["user"]["sub"]

#     conversations = list(
#         conversations_collection.find(
#             conversation_scope(auth),
#             {
#                 "_id": 1,
#                 "title": 1,
#                 "created_at": 1,
#                 "updated_at": 1,
#                 "graph_version": 1,
#             },
#         ).sort("updated_at", -1)
#     )

#     return {
#         "user_id": user_id,
#         "total": len(conversations),
#         "conversations": [
#             {
#                 "conversation_id": str(item["_id"]),
#                 "title": item["title"],
#                 "created_at": item["created_at"],
#                 "updated_at": item["updated_at"],
#                 "read_only": item.get("graph_version") != GRAPH_VERSION,
#             }
#             for item in conversations
#         ],
#     }


# # ============================================================
# # API 3. GET - CONVERSATION MESSAGES
# # ============================================================
# @router.get("/conversations/{conversation_id}/messages")
# def get_conversation_messages(
#     conversation_id: str,
#     auth: dict = Depends(get_session_auth),
# ):
#     get_owned_conversation(conversation_id, auth)

#     messages = list(
#         messages_collection.find({
#             "conversation_id": conversation_id,
#         }).sort([
#             ("created_at", 1),
#             ("_id", 1),
#         ])
#     )

#     return {
#         "conversation_id": conversation_id,
#         "total": len(messages),
#         "messages": [
#             {
#                 "id": str(item["_id"]),
#                 "role": item["role"],
#                 "content": item["content"],
#                 "created_at": item["created_at"],
#             }
#             for item in messages
#         ],
#     }


# # ============================================================
# # API 4. POST - CREATE CONVERSATION
# # ============================================================
# @router.post("/conversations")
# def create_conversation(
#     request: CreateConversationRequest,
#     auth: dict = Depends(get_session_auth),
# ):
#     if request.conversation_id:
#         get_owned_conversation(request.conversation_id, auth)

#         has_message = messages_collection.find_one({
#             "conversation_id": request.conversation_id,
#         })

#         if not has_message:
#             raise HTTPException(
#                 status_code=400,
#                 detail="Cuộc trò chuyện hiện tại chưa có tin nhắn.",
#             )

#     conversation_id = create_new_conversation(auth)

#     return {
#         "conversation_id": conversation_id,
#         "title": "Cuộc trò chuyện mới",
#         "message": "Tạo cuộc trò chuyện thành công.",
#     }


# # ============================================================
# # API 5. DELETE - DELETE CONVERSATION
# # ============================================================
# @router.delete("/conversations/{conversation_id}")
# def delete_conversation(
#     conversation_id: str,
#     auth: dict = Depends(get_session_auth),
# ):
#     acquire_conversation(conversation_id, auth)

#     try:
#         # Xóa LangGraph Checkpoint
#         conversation = get_owned_conversation(conversation_id, auth)
#         checkpointer.delete_thread(graph_thread_id(conversation))

#         # Xóa lịch sử tin nhắn
#         deleted_messages = messages_collection.delete_many({
#             "conversation_id": conversation_id,
#         })

#         # Xóa cuộc trò chuyện
#         deleted_conversation = conversations_collection.delete_one({
#             "_id": conversation_id,
#             **conversation_scope(auth),
#         })

#         if deleted_conversation.deleted_count == 0:
#             raise HTTPException(
#                 status_code=500,
#                 detail="Không thể xóa cuộc trò chuyện.",
#             )

#         return {
#             "conversation_id": conversation_id,
#             "deleted_messages": deleted_messages.deleted_count,
#             "message": "Xóa cuộc trò chuyện thành công.",
#         }

#     finally:
#         release_conversation(conversation_id, auth)


# # ============================================================
# # API 6. PATCH - RENAME CONVERSATION
# # ============================================================
# @router.patch("/conversations/{conversation_id}/rename")
# def rename_conversation(
#     conversation_id: str,
#     request: RenameConversationRequest,
#     auth: dict = Depends(get_session_auth),
# ):
#     user_id = auth["user"]["sub"]
#     title = request.title.strip()

#     if not title:
#         raise HTTPException(
#             status_code=400,
#             detail="Tên cuộc trò chuyện không được để trống.",
#         )

#     get_owned_conversation(conversation_id, auth)

#     now = datetime.now(timezone.utc)

#     result = conversations_collection.update_one(
#         {
#             "_id": conversation_id,
#             **conversation_scope(auth),
#             "processing": {"$ne": True},
#         },
#         {
#             "$set": {
#                 "title": title,
#                 "updated_at": now,
#             },
#         },
#     )

#     if result.matched_count == 0:
#         raise HTTPException(
#             status_code=409,
#             detail="Không thể đổi tên cuộc trò chuyện lúc này.",
#         )

#     return {
#         "conversation_id": conversation_id,
#         "title": title,
#         "updated_at": now,
#         "message": "Đổi tên cuộc trò chuyện thành công.",
#     }


# # ============================================================
# # API 7. GET - PENDING APPROVALS
# # ============================================================
# @router.get("/conversations/{conversation_id}/approvals")
# async def get_pending_approvals(
#     conversation_id: str,
#     auth: dict = Depends(get_session_auth),
# ):
#     await run_in_threadpool(
#         acquire_conversation,
#         conversation_id,
#         auth,
#     )

#     try:
#         conversation = await run_in_threadpool(get_owned_conversation, conversation_id, auth)
#         require_current_graph(conversation)
#         config = {
#             "configurable": {
#                 "thread_id": graph_thread_id(conversation),
#             },
#         }

#         snapshot = await global_graph.aget_state(
#             config,
#             subgraphs=True,
#         )

#         pending = get_pending_interrupts(snapshot)
#         approvals = serialize_approvals(pending.values())

#         if approvals:
#             status = "WAITING_CONFIRMATION"
#         elif snapshot.next:
#             status = "INCOMPLETE"
#         else:
#             status = "IDLE"

#         return {
#             "conversation_id": conversation_id,
#             "status": status,
#             "approvals": approvals,
#         }

#     finally:
#         await run_in_threadpool(
#             release_conversation,
#             conversation_id,
#             auth,
#         )


# # 8. REGISTER SESSION ROUTERS
# app.include_router(router, prefix=CUSTOMER_API_PREFIX)
# app.include_router(router, prefix=ADMIN_API_PREFIX)

import json
import asyncio
import logging
from uuid import uuid4
from datetime import datetime, timezone
from contextlib import asynccontextmanager

from fastapi import FastAPI, APIRouter, Depends, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field, StrictBool
from starlette.concurrency import run_in_threadpool

from langchain_core.messages import HumanMessage, AIMessage, AIMessageChunk
from langgraph.types import Command

from auth.jwt_auth import get_current_auth

from .global_graph import global_graph, checkpointer
from .user_agent.user_service.admin_session import (
    get_account_information as get_admin_account,
    get_employee_list as get_admin_employee_list,
)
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

CUSTOMER_API_PREFIX = "/api/v1/customer-session/ai-service-multi-agent"
ADMIN_API_PREFIX = "/api/v1/admin-session/ai-service-multi-agent"
router = APIRouter()
GRAPH_VERSION = 2


# 2. REQUEST MODELS
class ChatRequest(BaseModel):
    message: str | None = None
    conversation_id: str | None = None
    decisions: dict[str, StrictBool] | None = None


class CreateConversationRequest(BaseModel):
    conversation_id: str | None = None


class RenameConversationRequest(BaseModel):
    title: str = Field(min_length=1, max_length=100)


# 3. SESSION AUTHENTICATION
async def get_session_auth(
    request: Request,
    auth: dict = Depends(get_current_auth),
):
    roles = auth["user"].get("roles", [])
    path = request.url.path

    print("[SESSION AUTH] PATH:", path)
    print("[SESSION AUTH] ROLES:", roles)

    if not isinstance(roles, list) or not all(
        isinstance(role, str) for role in roles
    ):
        raise HTTPException(
            status_code=403,
            detail="Role không hợp lệ.",
        )

    # CUSTOMER SESSION
    if path.startswith(CUSTOMER_API_PREFIX + "/"):
        if "CUSTOMER" not in roles:
            raise HTTPException(
                status_code=403,
                detail="Bạn không có quyền sử dụng Customer AI.",
            )

        return {
            **auth,
            "session": "customer",
            "access_scope": "customer",
        }

    # ADMIN SESSION
    if path.startswith(ADMIN_API_PREFIX + "/"):
        if not set(roles) & {"ADMIN", "MANAGER", "EMPLOYEE"}:
            raise HTTPException(
                status_code=403,
                detail="Bạn không có quyền sử dụng Admin AI.",
            )

        scope = await resolve_admin_scope(auth)

        return {
            **auth,
            "session": "admin",
            "access_scope": scope,
        }

    raise HTTPException(
        status_code=403,
        detail="Session không hợp lệ.",
    )


async def resolve_admin_scope(auth: dict):
    roles = auth["user"]["roles"]

    # Xác minh tài khoản còn hoạt động bằng API có sẵn.
    account = await get_admin_account(access_token=auth["access_token"])
    if not account.get("success"):
        status = account.get("status_code")
        raise HTTPException(
            status_code=status if status in (401, 403) else 503,
            detail="Không thể xác minh tài khoản quản trị.",
        )
    if account["data"].get("user_id") != auth["user"]["sub"]:
        raise HTTPException(status_code=403, detail="Không thể xác minh tài khoản.")

    # Phạm vi hội thoại phải khớp quyền hiện tại; ưu tiên ADMIN như User Service.
    if "ADMIN" in roles:
        scope = "ADMIN"
    elif "MANAGER" in roles:
        # API employee-list đã giới hạn theo chi nhánh của chính Manager.
        # Manager ACTIVE có ít nhất một nhân viên trong phạm vi (chính mình).
        result = await get_admin_employee_list(access_token=auth["access_token"], limit=1)
        if result.get("success"):
            employees = result["data"].get("employees", [])
            branch = employees[0].get("employee_branch_id") if employees else None
            if type(branch) is not int or branch <= 0:
                raise HTTPException(status_code=503, detail="Không thể xác minh chi nhánh quản lý.")
            scope = f"MANAGER:{branch}"
        elif result.get("status_code") == 403:
            # Không có quyền tra cứu nhân viên; vẫn cho phép tra cứu tài khoản bản thân.
            scope = "MANAGER:NO_BRANCH"
        else:
            raise HTTPException(status_code=503, detail="Không thể xác minh chi nhánh quản lý.")
    else:
        scope = "EMPLOYEE"

    return scope


# ============================================================
# SESSION-SCOPED CONVERSATIONS
# ============================================================
def conversation_scope(auth: dict):
    user_id = auth["user"]["sub"]
    if auth["session"] == "customer":
        # Hội thoại cũ chưa có session chỉ thuộc Customer.
        return {"user_id": user_id, "$or": [
            {"session": "customer"}, {"session": {"$exists": False}},
        ]}
    return {
        "user_id": user_id,
        "session": "admin",
        "access_scope": auth["access_scope"],
        "revoked": {"$ne": True},
    }


def graph_thread_id(conversation: dict):
    if conversation.get("graph_version") != GRAPH_VERSION:
        return str(conversation["_id"])
    return f"v{GRAPH_VERSION}:{conversation['session']}:{conversation['_id']}"


def require_current_graph(conversation: dict):
    if conversation.get("graph_version") != GRAPH_VERSION:
        raise HTTPException(
            status_code=409,
            detail="Cuộc trò chuyện thuộc Graph cũ. Vui lòng tạo cuộc trò chuyện mới để tiếp tục.",
        )


# 4. CONVERSATION HELPERS
def get_owned_conversation(conversation_id: str, auth: dict):
    conversation = conversations_collection.find_one({
        "_id": conversation_id,
        **conversation_scope(auth),
    })

    if not conversation:
        raise HTTPException(
            status_code=404,
            detail="Không tìm thấy cuộc trò chuyện.",
        )

    return conversation


def create_new_conversation(
    auth: dict,
    title: str = "Cuộc trò chuyện mới",
):
    conversation_id = str(uuid4())
    now = datetime.now(timezone.utc)

    conversations_collection.insert_one({
        "_id": conversation_id,
        "user_id": auth["user"]["sub"],
        "session": auth["session"],
        "access_scope": auth["access_scope"],
        "graph_version": GRAPH_VERSION,
        "title": title,
        "processing": False,
        "created_at": now,
        "updated_at": now,
    })

    return conversation_id


# 5. CONVERSATION LOCK
def acquire_conversation(conversation_id: str, auth: dict):
    result = conversations_collection.update_one(
        {
            "_id": conversation_id,
            **conversation_scope(auth),
            "processing": {"$ne": True},
        },
        {
            "$set": {"processing": True},
        },
    )

    if result.modified_count == 0:
        get_owned_conversation(conversation_id, auth)

        raise HTTPException(
            status_code=409,
            detail="Cuộc trò chuyện đang được xử lý.",
        )


def release_conversation(conversation_id: str, auth: dict):
    conversations_collection.update_one(
        {
            "_id": conversation_id,
            **conversation_scope(auth),
        },
        {
            "$set": {"processing": False},
        },
    )


# 6. SAVE CHAT MESSAGES
def save_chat_messages(
    conversation_id: str,
    auth: dict,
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
            **conversation_scope(auth),
            "title": "Cuộc trò chuyện mới",
        },
        {
            "$set": {"title": message[:50]},
        },
    )

    conversations_collection.update_one(
        {
            "_id": conversation_id,
            **conversation_scope(auth),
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
# STREAMING HELPERS
# ============================================================
def sse_event(event: str, data: dict) -> str:
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


def extract_text(content) -> str:
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        return "".join(
            item.get("text", "")
            for item in content
            if isinstance(item, dict) and item.get("type") == "text"
        )
    return ""


def build_resume_message(decisions: dict[str, bool], pending: dict) -> str:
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

    return "\n".join(lines)


def format_approval_content(approvals: list[dict]) -> str:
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

    return "\n".join(lines)


# ============================================================
# API 1. POST - CHAT WITH MULTI AGENT
# ============================================================
@router.post("/chat")
async def chat(
    request: ChatRequest,
    auth: dict = Depends(get_session_auth),
):
    user_id = auth["user"]["sub"]
    access_token = auth["access_token"]

    message = (request.message or "").strip()
    conversation_id = request.conversation_id
    decisions = request.decisions
    is_resume = decisions is not None

    if is_resume and auth["session"] == "admin":
        raise HTTPException(status_code=400, detail="Admin AI hiện chỉ hỗ trợ tra cứu.")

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
            auth,
            message[:50],
        )

    # 3. Acquire Conversation Lock
    await run_in_threadpool(
        acquire_conversation,
        conversation_id,
        auth,
    )

    try:
        # 4. Graph Configuration
        conversation = await run_in_threadpool(get_owned_conversation, conversation_id, auth)
        require_current_graph(conversation)
        config = {
            "configurable": {
                "thread_id": graph_thread_id(conversation),
            },
            "recursion_limit": 50,
        }

        context = {
            "user_id": user_id,
            "access_token": access_token,
            "roles": auth["user"]["roles"],
            "session": auth["session"],
        }

        # 5. Check Graph State
        snapshot = await global_graph.aget_state(
            config,
            subgraphs=True,
        )

        if snapshot.values.get("session") not in (None, auth["session"]):
            raise HTTPException(status_code=403, detail="Session checkpoint không hợp lệ.")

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

            result = await global_graph.ainvoke(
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

            result = await global_graph.ainvoke(
                {
                    "messages": [HumanMessage(content=message)],
                },
                config=config,
                context=context,
            )

        # Kiểm tra lại phạm vi trước khi trả dữ liệu quản trị.
        if auth["session"] == "admin":
            try:
                current_scope = await resolve_admin_scope(auth)
                if current_scope != auth["access_scope"]:
                    raise HTTPException(status_code=403, detail="Phạm vi quản trị đã thay đổi.")
            except Exception:
                # Không cho tái sử dụng checkpoint có thể chứa dữ liệu khác phạm vi.
                await run_in_threadpool(
                    conversations_collection.update_one,
                    {"_id": conversation_id, **conversation_scope(auth)},
                    {"$set": {"revoked": True, "processing": False}},
                )
                raise

        # 8. Handle Interrupt
        interrupts = result.get("__interrupt__", [])

        if interrupts:
            if auth["session"] == "admin":
                raise RuntimeError("Admin Graph không hỗ trợ interrupt.")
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
                auth,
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
            auth,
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
            auth,
        )


# ============================================================
# API 1B. POST - STREAM CHAT WITH MULTI AGENT (SSE)
# ============================================================
@router.post("/chat/stream")
async def chat_stream(
    request: ChatRequest,
    auth: dict = Depends(get_session_auth),
):
    user_id = auth["user"]["sub"]
    access_token = auth["access_token"]

    message = (request.message or "").strip()
    conversation_id = request.conversation_id
    decisions = request.decisions
    is_resume = decisions is not None

    if is_resume and auth["session"] == "admin":
        raise HTTPException(status_code=400, detail="Admin AI hiện chỉ hỗ trợ tra cứu.")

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
            auth,
            message[:50],
        )

    # 3. Acquire Conversation Lock
    await run_in_threadpool(
        acquire_conversation,
        conversation_id,
        auth,
    )

    try:
        # 4. Graph Configuration
        conversation = await run_in_threadpool(get_owned_conversation, conversation_id, auth)
        require_current_graph(conversation)
        config = {
            "configurable": {
                "thread_id": graph_thread_id(conversation),
            },
            "recursion_limit": 50,
        }

        context = {
            "user_id": user_id,
            "access_token": access_token,
            "roles": auth["user"]["roles"],
            "session": auth["session"],
        }

        # 5. Check Graph State
        snapshot = await global_graph.aget_state(
            config,
            subgraphs=True,
        )

        if snapshot.values.get("session") not in (None, auth["session"]):
            raise HTTPException(status_code=403, detail="Session checkpoint không hợp lệ.")

        pending = get_pending_interrupts(snapshot)

        # 6. Prepare Graph Input
        if is_resume:
            if not pending:
                raise HTTPException(
                    status_code=409,
                    detail="Không có yêu cầu đang chờ xác nhận.",
                )

            if set(decisions) != set(pending):
                raise HTTPException(
                    status_code=409,
                    detail="Yêu cầu xác nhận không còn hợp lệ.",
                )

            print("[MULTI AGENT] RESUME GRAPH (STREAM)")
            graph_input = Command(resume=decisions)
            message = build_resume_message(decisions, pending)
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

            graph_input = {
                "messages": [HumanMessage(content=message)],
            }
    except Exception:
        await run_in_threadpool(release_conversation, conversation_id, auth)
        raise

    # 7. SSE Stream Generator
    async def event_generator():
        has_streamed = False
        last_node = None

        try:
            yield sse_event("conversation", {"conversation_id": conversation_id})

            async for namespace, mode, chunk in global_graph.astream(
                graph_input,
                config=config,
                context=context,
                stream_mode=["messages", "updates"],
                subgraphs=True,
            ):
                if mode == "messages":
                    msg, metadata = chunk
                    if not isinstance(msg, AIMessageChunk):
                        continue

                    if getattr(msg, "tool_call_chunks", None):
                        continue

                    if metadata.get("langgraph_node") != "llm":
                        continue

                    text = extract_text(msg.content)
                    if not text:
                        continue

                    has_streamed = True
                    yield sse_event("token", {
                        "content": text,
                        "node": metadata.get("langgraph_node"),
                    })

                elif mode == "updates" and isinstance(chunk, dict):
                    for node_name in chunk.keys():
                        if node_name == "__interrupt__" or node_name == last_node:
                            continue
                        last_node = node_name
                        yield sse_event("status", {"node": node_name})

            # Kiểm tra lại phạm vi trước khi trả dữ liệu quản trị.
            if auth["session"] == "admin":
                try:
                    current_scope = await resolve_admin_scope(auth)
                    if current_scope != auth["access_scope"]:
                        raise HTTPException(status_code=403, detail="Phạm vi quản trị đã thay đổi.")
                except Exception:
                    await run_in_threadpool(
                        conversations_collection.update_one,
                        {"_id": conversation_id, **conversation_scope(auth)},
                        {"$set": {"revoked": True, "processing": False}},
                    )
                    raise

            final_snapshot = await global_graph.aget_state(config, subgraphs=True)
            final_pending = get_pending_interrupts(final_snapshot)

            # 8. Handle Interrupt
            if final_pending:
                if auth["session"] == "admin":
                    raise RuntimeError("Admin Graph không hỗ trợ interrupt.")
                print("[MULTI AGENT] WAITING CONFIRMATION (STREAM)")

                approvals = serialize_approvals(final_pending.values())
                content = format_approval_content(approvals)

                await run_in_threadpool(
                    save_chat_messages,
                    conversation_id,
                    auth,
                    message,
                    content,
                )

                yield sse_event("approval", {
                    "conversation_id": conversation_id,
                    "status": "WAITING_CONFIRMATION",
                    "message": content,
                    "approvals": approvals,
                })
                return

            # 9. Get Final Response
            values = final_snapshot.values
            last_message = values["messages"][-1]

            if (
                values.get("next_agent") != "FINISH"
                or not isinstance(last_message, AIMessage)
                or last_message.name != "supervisor"
            ):
                raise RuntimeError("Multi Agent chưa hoàn thành yêu cầu.")

            content = extract_text(last_message.content)

            if not content.strip():
                raise RuntimeError("Multi Agent trả về phản hồi rỗng.")

            # 10. Save Messages
            await run_in_threadpool(
                save_chat_messages,
                conversation_id,
                auth,
                message,
                content,
            )

            # 11. Return Final Event
            if not has_streamed:
                words = content.split(" ")
                for i, word in enumerate(words):
                    chunk = word if i == 0 else " " + word
                    yield sse_event("token", {
                        "content": chunk,
                        "node": "supervisor",
                    })
                    await asyncio.sleep(0.02)
                has_streamed = True

            yield sse_event("done", {
                "conversation_id": conversation_id,
                "status": "COMPLETED",
                "message": content,
                "streamed": has_streamed,
                "approvals": [],
            })

        except HTTPException as exc:
            yield sse_event("error", {
                "status_code": exc.status_code,
                "detail": exc.detail,
            })

        except Exception:
            logger.exception("Multi Agent streaming failed.")
            yield sse_event("error", {
                "status_code": 503,
                "detail": "Multi Agent chưa thể xử lý yêu cầu.",
            })

        finally:
            await run_in_threadpool(
                release_conversation,
                conversation_id,
                auth,
            )

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


# ============================================================
# API 2. GET - LIST CONVERSATIONS
# ============================================================
@router.get("/conversations")
def get_conversations(
    auth: dict = Depends(get_session_auth),
):
    user_id = auth["user"]["sub"]

    conversations = list(
        conversations_collection.find(
            conversation_scope(auth),
            {
                "_id": 1,
                "title": 1,
                "created_at": 1,
                "updated_at": 1,
                "graph_version": 1,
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
                "read_only": item.get("graph_version") != GRAPH_VERSION,
            }
            for item in conversations
        ],
    }


# ============================================================
# API 3. GET - CONVERSATION MESSAGES
# ============================================================
@router.get("/conversations/{conversation_id}/messages")
def get_conversation_messages(
    conversation_id: str,
    auth: dict = Depends(get_session_auth),
):
    get_owned_conversation(conversation_id, auth)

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
@router.post("/conversations")
def create_conversation(
    request: CreateConversationRequest,
    auth: dict = Depends(get_session_auth),
):
    if request.conversation_id:
        get_owned_conversation(request.conversation_id, auth)

        has_message = messages_collection.find_one({
            "conversation_id": request.conversation_id,
        })

        if not has_message:
            raise HTTPException(
                status_code=400,
                detail="Cuộc trò chuyện hiện tại chưa có tin nhắn.",
            )

    conversation_id = create_new_conversation(auth)

    return {
        "conversation_id": conversation_id,
        "title": "Cuộc trò chuyện mới",
        "message": "Tạo cuộc trò chuyện thành công.",
    }


# ============================================================
# API 5. DELETE - DELETE CONVERSATION
# ============================================================
@router.delete("/conversations/{conversation_id}")
def delete_conversation(
    conversation_id: str,
    auth: dict = Depends(get_session_auth),
):
    acquire_conversation(conversation_id, auth)

    try:
        # Xóa LangGraph Checkpoint
        conversation = get_owned_conversation(conversation_id, auth)
        checkpointer.delete_thread(graph_thread_id(conversation))

        # Xóa lịch sử tin nhắn
        deleted_messages = messages_collection.delete_many({
            "conversation_id": conversation_id,
        })

        # Xóa cuộc trò chuyện
        deleted_conversation = conversations_collection.delete_one({
            "_id": conversation_id,
            **conversation_scope(auth),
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
        release_conversation(conversation_id, auth)


# ============================================================
# API 6. PATCH - RENAME CONVERSATION
# ============================================================
@router.patch("/conversations/{conversation_id}/rename")
def rename_conversation(
    conversation_id: str,
    request: RenameConversationRequest,
    auth: dict = Depends(get_session_auth),
):
    user_id = auth["user"]["sub"]
    title = request.title.strip()

    if not title:
        raise HTTPException(
            status_code=400,
            detail="Tên cuộc trò chuyện không được để trống.",
        )

    get_owned_conversation(conversation_id, auth)

    now = datetime.now(timezone.utc)

    result = conversations_collection.update_one(
        {
            "_id": conversation_id,
            **conversation_scope(auth),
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
@router.get("/conversations/{conversation_id}/approvals")
async def get_pending_approvals(
    conversation_id: str,
    auth: dict = Depends(get_session_auth),
):
    await run_in_threadpool(
        acquire_conversation,
        conversation_id,
        auth,
    )

    try:
        conversation = await run_in_threadpool(get_owned_conversation, conversation_id, auth)
        require_current_graph(conversation)
        config = {
            "configurable": {
                "thread_id": graph_thread_id(conversation),
            },
        }

        snapshot = await global_graph.aget_state(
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
            auth,
        )


# 8. REGISTER SESSION ROUTERS
app.include_router(router, prefix=CUSTOMER_API_PREFIX)
app.include_router(router, prefix=ADMIN_API_PREFIX)