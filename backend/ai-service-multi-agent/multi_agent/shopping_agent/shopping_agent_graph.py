import os
import json

from uuid import uuid4
from typing import TypedDict
from dotenv import load_dotenv
from langchain_ollama import ChatOllama
from langchain_core.messages import (
    SystemMessage, HumanMessage, AIMessage, ToolMessage,
)
from langgraph.graph import StateGraph, MessagesState, START, END
from langgraph.prebuilt import ToolNode, tools_condition

from .shopping_agent_prompt import SHOPPING_AGENT_PROMPT

from ..user_agent.user_tools.customer_session import get_account_information
from ..customer_agent.customer_tools.customer_session import get_customer_information
from ..product_agent.product_tools.customer_session import (
    search_product, get_product_variants,
)
from ..branch_agent.branch_tools.customer_session import (
    get_branch_list, get_branch_detail,
)
from ..order_agent.order_tools.customer_session import (
    calculate_final_price, create_order,
)
from ..promotion_agent.promotion_tools.customer_session import get_all_coupons

load_dotenv()

# 1. LLM
OLLAMA_BASE_URL = os.getenv("OLLAMA_BASE_URL")

if not OLLAMA_BASE_URL:
    raise RuntimeError("Thiếu biến môi trường OLLAMA_BASE_URL.")

llm = ChatOllama(
    model=os.getenv("AGENT_MODEL", "qwen3.5:4b"),
    base_url=OLLAMA_BASE_URL,
    temperature=0,
    reasoning=False,
    num_ctx=int(os.getenv("AGENT_NUM_CTX", "32768")),
    num_predict=int(os.getenv("AGENT_NUM_PREDICT", "1024")),
    keep_alive=-1,
)

# 2. Tools
tools = [
    get_account_information,
    get_customer_information,
    search_product,
    get_product_variants,
    get_branch_list,
    get_branch_detail,
    get_all_coupons,
    calculate_final_price,
    create_order,
]

llm_with_tools = llm.bind_tools(tools)
MUTATION_TOOLS = {"create_order"}

# 3. State và Runtime Context
class ShoppingAgentState(MessagesState):
    task: str


class AgentRuntimeContext(TypedDict):
    user_id: str
    access_token: str


# 4. Lấy kết quả Tool trong lượt hiện tại
def get_latest_tool_message(state: ShoppingAgentState, tool_name: str):
    for message in reversed(state["messages"]):
        if isinstance(message, HumanMessage):
            break

        if isinstance(message, ToolMessage) and message.name == tool_name:
            return message

    return None


def parse_tool_result(message: ToolMessage):
    try:
        result = json.loads(message.content)

        if isinstance(result, dict):
            return result

    except (ValueError, TypeError):
        pass

    return None


# 5. Final Response
def final_response(content: str):
    print("[SHOPPING AGENT] FINAL RESPONSE")

    return {
        "messages": [
            AIMessage(name="shopping_agent", content=content)
        ]
    }


# 6. Xử lý kết quả tạo đơn hàng
def handle_create_order_result(message: ToolMessage):
    result = parse_tool_result(message)

    if result is None:
        print("[SHOPPING AGENT] INVALID CREATE ORDER RESULT")

        return final_response(
            "Không thể xác minh kết quả đặt hàng. "
            "Vui lòng kiểm tra đơn hàng trước khi thử lại."
        )

    print("[SHOPPING AGENT] CREATE ORDER RESULT")
    print("[SUCCESS]", result.get("success"))
    print("[STATUS CODE]", result.get("status_code"))
    print("[MESSAGE]", result.get("message"))

    # 6.1. Chưa xác định được kết quả
    if result.get("outcome_unknown") is True:
        return final_response(
            "Chưa xác minh được kết quả đặt hàng. "
            "Vui lòng kiểm tra đơn hàng trước khi thử lại."
        )

    # 6.2. Khách hàng từ chối HITL
    if result.get("cancelled") is True:
        return final_response("Bạn đã hủy yêu cầu đặt hàng.")

    # 6.3. Tạo đơn thất bại
    if result.get("success") is not True:
        return final_response(
            result.get("message") or "Không thể tạo đơn hàng."
        )

    # 6.4. Tạo đơn thành công
    order = result.get("data")

    if not isinstance(order, dict):
        return final_response(
            "Chưa xác minh được thông tin đơn hàng vừa tạo."
        )

    try:
        order_code = order["order_code"]
        total_amount = float(order["order_total_amount"])

        if not isinstance(order_code, str) or not order_code.strip():
            raise ValueError("Invalid order code")

        return final_response(
            "Đặt hàng thành công!\n\n"
            f"- **Mã đơn hàng:** {order_code}\n"
            f"- **Tổng tiền:** {total_amount:,.0f} VNĐ\n\n"
            "Bạn có thể kiểm tra đơn hàng tại mục Đơn hàng của tôi."
        )

    except (KeyError, TypeError, ValueError, OverflowError):
        return final_response(
            "Chưa xác minh được thông tin đơn hàng. "
            "Vui lòng kiểm tra trước khi thử lại."
        )


# 7. LLM Node
async def llm_node(state: ShoppingAgentState):
    # 7.1. Đã thực hiện create_order: trả kết quả trực tiếp
    mutation_result = get_latest_tool_message(state, "create_order")

    if mutation_result is not None:
        return handle_create_order_result(mutation_result)

    # 7.2. Xây dựng System Prompt
    prompt = (
        SHOPPING_AGENT_PROMPT
        + "\n\n# SUPERVISOR TASK\n"
        + state.get("task", "")
        + "\n\n# EXECUTION RULES\n"
        + "- Không hỏi lại thông tin khách hàng đã cung cấp.\n"
        + "- Không tự mặc định số lượng sản phẩm.\n"
        + "- Chủ động gọi Tool để lấy dữ liệu hệ thống.\n"
        + "- Khi đủ thông tin đặt hàng, gọi calculate_final_price "
          "và create_order tuần tự trong cùng lượt.\n"
        + "- Không hỏi xác nhận đặt hàng bằng hội thoại.\n"
        + "- create_order tự xử lý xác nhận thông qua HITL.\n"
        + "- Không trình bày quá trình suy luận nội bộ."
    )

    messages = [
        SystemMessage(content=prompt),
        *state["messages"],
    ]

    print("[SHOPPING AGENT] LLM START")

    response = await llm_with_tools.ainvoke(messages)
    response.name = "shopping_agent"

    # 7.3. Không có Tool Call
    if not response.tool_calls:
        if response.invalid_tool_calls:
            return final_response(
                "Không thể xử lý yêu cầu. Vui lòng thử lại."
            )

        print("[SHOPPING AGENT] FINAL RESPONSE")
        return {"messages": [response]}

    # 7.4. Phân loại Tool
    read_calls = [
        call for call in response.tool_calls
        if call["name"] not in MUTATION_TOOLS
    ]

    mutation_calls = [
        call for call in response.tool_calls
        if call["name"] in MUTATION_TOOLS
    ]

    # 7.5. Chỉ cho phép tạo một đơn hàng mỗi lượt
    if len(mutation_calls) > 1:
        return final_response(
            "Vui lòng thực hiện từng đơn hàng riêng."
        )

    # 7.6. Ưu tiên Tool tra cứu trước Tool tạo đơn
    if read_calls and mutation_calls:
        print("[SHOPPING AGENT] READ TOOLS FIRST")

        response = AIMessage(
            name="shopping_agent",
            content="",
            tool_calls=read_calls,
        )

    # 7.7. Kiểm tra báo giá trước khi tạo đơn
    elif mutation_calls:
        price_message = get_latest_tool_message(
            state, "calculate_final_price"
        )

        # Chưa tính giá trong lượt hiện tại
        if price_message is None:
            print("[SHOPPING AGENT] CALCULATE PRICE FIRST")

            order_args = mutation_calls[0]["args"]
            order_items = order_args.get("items")

            if not isinstance(order_items, list) or not order_items:
                return final_response(
                    "Thông tin sản phẩm đặt hàng chưa đầy đủ."
                )

            try:
                price_items = [
                    {
                        "sku": item["sku"],
                        "quantity": item["quantity"],
                    }
                    for item in order_items
                ]

            except (KeyError, TypeError):
                return final_response(
                    "Thông tin SKU hoặc số lượng chưa đầy đủ."
                )

            # Thay create_order bằng calculate_final_price
            response = AIMessage(
                name="shopping_agent",
                content="",
                tool_calls=[
                    {
                        "id": str(uuid4()),
                        "name": "calculate_final_price",
                        "args": {
                            "items": price_items,
                            "coupon_id": order_args.get("couponId"),
                        },
                        "type": "tool_call",
                    }
                ],
            )

        # Đã tính giá trong lượt hiện tại
        else:
            price_result = parse_tool_result(price_message)

            if price_result is None:
                return final_response(
                    "Không thể xác minh kết quả tính giá."
                )

            if price_result.get("success") is not True:
                return final_response(
                    price_result.get("message")
                    or "Không thể tính giá đơn hàng."
                )

            price_data = price_result.get("data")

            if not isinstance(price_data, dict):
                return final_response("Dữ liệu báo giá không hợp lệ.")

            if price_data.get("notFoundSkus") != []:
                return final_response(
                    "Không thể xác minh đầy đủ sản phẩm đặt hàng."
                )

            if (
                mutation_calls[0]["args"].get("couponId") is not None
                and price_data.get("couponApplied") is not True
            ):
                return final_response(
                    "Coupon chưa được áp dụng thành công. "
                    "Vui lòng lựa chọn lại coupon."
                )

    # Loại bỏ các Tool Call không hợp lệ
    if response.invalid_tool_calls:
        response = AIMessage(
            name="shopping_agent",
            content="",
            tool_calls=response.tool_calls,
        )

    print(
        "[SHOPPING AGENT] TOOL CALLS:",
        [call["name"] for call in response.tool_calls],
    )

    return {"messages": [response]}


# 8. Graph
builder = StateGraph(
    ShoppingAgentState,
    context_schema=AgentRuntimeContext,
)

builder.add_node("llm", llm_node)
builder.add_node("tools", ToolNode(tools))

builder.add_edge(START, "llm")
builder.add_conditional_edges(
    "llm",
    tools_condition,
    {
        "tools": "tools",
        END: END,
    },
)
builder.add_edge("tools", "llm")

# 9. Compile Graph
shopping_agent = builder.compile()