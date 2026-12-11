import os
import json
from uuid import uuid4
from typing import TypedDict

from dotenv import load_dotenv
from langchain_ollama import ChatOllama
from langchain_core.messages import SystemMessage, HumanMessage, AIMessage, ToolMessage
from langgraph.graph import StateGraph, MessagesState, START, END
from langgraph.prebuilt import ToolNode, tools_condition

from .shopping_agent_prompt import SHOPPING_AGENT_PROMPT
from ..user_agent.user_tools.customer_session import get_account_information
from ..customer_agent.customer_tools.customer_session import get_customer_information
from ..product_agent.product_tools.customer_session import search_product, get_product_variants
from ..branch_agent.branch_tools.customer_session import get_branch_list, get_branch_detail
from ..order_agent.order_tools.customer_session import (
    calculate_final_price, create_order, get_order_list, get_order_detail, cancel_order,
)
from ..inventory_agent.inventory_tools.customer_session import check_stock_availability
from ..promotion_agent.promotion_tools.customer_session import get_all_coupons
from ..cart_agent.cart_tools.customer_session import (
    get_cart, add_cart_item, update_cart_quantity, remove_cart_item, clear_cart,
)

load_dotenv()

# 1. LLM và Tools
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

tools = [
    get_account_information, get_customer_information,
    # search_product, 
    get_product_variants,
    get_branch_list, get_branch_detail,
    get_all_coupons, calculate_final_price, create_order,
    get_order_list, get_order_detail, cancel_order,
    check_stock_availability,
    get_cart, add_cart_item, update_cart_quantity, remove_cart_item, clear_cart,
]
llm_with_tools = llm.bind_tools(tools)
CART_MUTATION_TOOLS = {
    "add_cart_item", "update_cart_quantity", "remove_cart_item", "clear_cart",
}
MUTATION_TOOLS = {"create_order", "cancel_order"} | CART_MUTATION_TOOLS


# 2. State và Runtime Context
class ShoppingAgentState(MessagesState):
    task: str


class AgentRuntimeContext(TypedDict):
    user_id: str
    access_token: str


# 3. Helper xử lý Message
def latest_tool_message(state: ShoppingAgentState, names: set[str]):
    for message in reversed(state["messages"]):
        if isinstance(message, HumanMessage):
            break
        if isinstance(message, ToolMessage) and message.name in names:
            return message
    return None


def parse_tool_result(message: ToolMessage):
    try:
        result = json.loads(message.content)
        return result if isinstance(result, dict) else None
    except (ValueError, TypeError):
        return None


def final_response(content: str):
    print("[SHOPPING AGENT] FINAL RESPONSE")
    return {"messages": [AIMessage(name="shopping_agent", content=content)]}


def tool_response(calls):
    return AIMessage(name="shopping_agent", content="", tool_calls=calls)


# 4. Kết quả thao tác ghi: không gọi LLM sau khi Tool hoàn tất
CART_ACTIONS = {
    "add_cart_item": "thêm sản phẩm vào giỏ hàng",
    "update_cart_quantity": "cập nhật số lượng sản phẩm",
    "remove_cart_item": "xóa sản phẩm khỏi giỏ hàng",
    "clear_cart": "xóa toàn bộ giỏ hàng",
}


def handle_cart_mutation_result(message: ToolMessage):
    result = parse_tool_result(message)
    action = CART_ACTIONS[message.name]
    unknown = (
        f"Chưa xác minh được kết quả {action}. "
        "Vui lòng kiểm tra giỏ hàng trước khi thử lại."
    )

    if result is None or result.get("outcome_unknown") is True:
        return final_response(unknown)

    print("[SHOPPING AGENT] CART MUTATION RESULT", message.name,
          result.get("success"), result.get("status_code"))

    if result.get("cancelled") is True:
        return final_response(f"Bạn đã từ chối yêu cầu {action}. Thao tác không được thực hiện.")

    if result.get("success") is not True:
        return final_response(result.get("message") or f"Không thể {action}.")

    cart = result.get("data")
    if not isinstance(cart, dict):
        return final_response(unknown)

    items = cart.get("items")
    total = cart.get("totalPrice")
    if not isinstance(items, list) or type(total) not in (int, float):
        return final_response(unknown)

    if not 0 <= total < float("inf"):
        return final_response(unknown)

    if any(
        not isinstance(item, dict)
        or not isinstance(item.get("sku"), str)
        or type(item.get("quantity")) is not int
        or item["quantity"] < 1
        for item in items
    ):
        return final_response(unknown)

    if message.name == "clear_cart" and (items or total != 0):
        return final_response(unknown)

    success_message = action[0].upper() + action[1:] + " thành công!"
    if not items:
        return final_response(f"{success_message}\n\nGiỏ hàng hiện đang trống.")

    quantity = sum(item["quantity"] for item in items)
    return final_response(
        f"{success_message}\n\n"
        f"- **Tổng số lượng:** {quantity}\n"
        f"- **Tổng tiền giỏ hàng (chưa tính khuyến mãi):** {total:,.0f} VNĐ"
    )


def handle_mutation_result(message: ToolMessage):
    if message.name in CART_MUTATION_TOOLS:
        return handle_cart_mutation_result(message)

    result = parse_tool_result(message)
    is_cancel = message.name == "cancel_order"
    action = "hủy đơn hàng" if is_cancel else "đặt hàng"
    unknown = (
        f"Chưa xác minh được kết quả {action}. "
        "Vui lòng kiểm tra đơn hàng trước khi thử lại."
    )
    if result is None or result.get("outcome_unknown") is True:
        return final_response(unknown)

    print("[SHOPPING AGENT] MUTATION RESULT", message.name,
          result.get("success"), result.get("status_code"))

    if result.get("cancelled") is True:
        return final_response(
            "Bạn đã từ chối yêu cầu hủy đơn hàng. Thao tác hủy không được thực hiện."
            if is_cancel else "Bạn đã hủy yêu cầu đặt hàng."
        )
    if result.get("success") is not True:
        return final_response(
            result.get("message") or
            ("Không thể hủy đơn hàng." if is_cancel else "Không thể tạo đơn hàng.")
        )

    order = result.get("data")
    if not isinstance(order, dict):
        return final_response(unknown)
    code = order.get("order_code")
    if not isinstance(code, str) or not code.strip():
        return final_response(unknown)

    if is_cancel:
        if order.get("order_order_processing_status_id") != 8:
            return final_response(unknown)
        return final_response(
            f"Hủy đơn hàng thành công!\n\n- **Mã đơn hàng:** {code}\n"
            "- **Trạng thái:** Đã hủy."
        )

    try:
        total = float(order["order_total_amount"])
    except (KeyError, TypeError, ValueError, OverflowError):
        return final_response(unknown)
    return final_response(
        f"Đặt hàng thành công!\n\n- **Mã đơn hàng:** {code}\n"
        f"- **Tổng tiền:** {total:,.0f} VNĐ\n\n"
        "Bạn có thể kiểm tra đơn hàng tại mục Đơn hàng của tôi."
    )


# 5. Kiểm tra báo giá trước create_order
# Trả về danh sách Tool Calls hoặc thông báo lỗi.
def prepare_create_order(state: ShoppingAgentState, call):
    args = call["args"]
    message = latest_tool_message(state, {"calculate_final_price"})

    if message is None:
        items = args.get("items")
        if not isinstance(items, list) or not items:
            return "Thông tin sản phẩm đặt hàng chưa đầy đủ."
        try:
            price_items = [
                {"sku": item["sku"], "quantity": item["quantity"]}
                for item in items
            ]
        except (KeyError, TypeError):
            return "Thông tin SKU hoặc số lượng chưa đầy đủ."

        print("[SHOPPING AGENT] CALCULATE PRICE FIRST")
        return [{
            "id": str(uuid4()),
            "name": "calculate_final_price",
            "args": {"items": price_items, "coupon_id": args.get("couponId")},
            "type": "tool_call",
        }]

    result = parse_tool_result(message)
    if result is None:
        return "Không thể xác minh kết quả tính giá."
    if result.get("success") is not True:
        return result.get("message") or "Không thể tính giá đơn hàng."
    data = result.get("data")
    if not isinstance(data, dict):
        return "Dữ liệu báo giá không hợp lệ."
    if data.get("notFoundSkus") != []:
        return "Không thể xác minh đầy đủ sản phẩm đặt hàng."
    if args.get("couponId") is not None and data.get("couponApplied") is not True:
        return "Coupon chưa được áp dụng thành công. Vui lòng lựa chọn lại coupon."
    return [call]


# 6. LLM Node
async def llm_node(state: ShoppingAgentState):
    mutation = latest_tool_message(state, MUTATION_TOOLS)
    if mutation is not None:
        return handle_mutation_result(mutation)

    prompt = f"{SHOPPING_AGENT_PROMPT}\n\n# SUPERVISOR TASK\n{state.get('task', '')}"
    print("[SHOPPING AGENT] LLM START")
    response = await llm_with_tools.ainvoke([
        SystemMessage(content=prompt), *state["messages"],
    ])
    response.name = "shopping_agent"
    calls = response.tool_calls

    if not calls:
        if response.invalid_tool_calls:
            return final_response("Không thể xử lý yêu cầu. Vui lòng thử lại.")
        print("[SHOPPING AGENT] FINAL RESPONSE")
        return {"messages": [response]}

    reads = [call for call in calls if call["name"] not in MUTATION_TOOLS]
    mutations = [call for call in calls if call["name"] in MUTATION_TOOLS]

    if len(mutations) > 1:
        return final_response("Vui lòng thực hiện từng thao tác thay đổi giỏ hàng hoặc đơn hàng riêng.")

    if reads and mutations:
        print("[SHOPPING AGENT] READ TOOLS FIRST")
        response = tool_response(reads)
    elif mutations and mutations[0]["name"] == "create_order":
        prepared = prepare_create_order(state, mutations[0])
        if isinstance(prepared, str):
            return final_response(prepared)
        if prepared != calls:
            response = tool_response(prepared)

    if response.invalid_tool_calls:
        response = tool_response(response.tool_calls)

    print("[SHOPPING AGENT] TOOL CALLS:", [call["name"] for call in response.tool_calls])
    return {"messages": [response]}


# 7. Graph
builder = StateGraph(ShoppingAgentState, context_schema=AgentRuntimeContext)
builder.add_node("llm", llm_node)
builder.add_node("tools", ToolNode(tools))
builder.add_edge(START, "llm")
builder.add_conditional_edges("llm", tools_condition, {"tools": "tools", END: END})
builder.add_edge("tools", "llm")
shopping_agent = builder.compile()
