import os
import json
from uuid import uuid4
from typing import Literal, TypedDict

from dotenv import load_dotenv
from langchain_ollama import ChatOllama
from langchain_core.messages import SystemMessage, HumanMessage, AIMessage, ToolMessage
from langgraph.graph import StateGraph, MessagesState, START, END
from langgraph.prebuilt import ToolNode, tools_condition

from .shopping_agent_prompt import SHOPPING_AGENT_PROMPT
from ..user_agent.user_tools.customer_session import get_account_information
from ..customer_agent.customer_tools.customer_session import get_customer_information
from ..product_agent.product_tools.customer_session import get_product_variants
from ..branch_agent.branch_tools.customer_session import get_branch_list, get_branch_detail
from ..order_agent.order_tools.customer_session import (
    calculate_final_price, prepare_order, create_order, get_order_list, get_order_detail, cancel_order,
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
    get_all_coupons, calculate_final_price, prepare_order, create_order,
    get_order_list, get_order_detail, cancel_order,
    check_stock_availability,
    get_cart, add_cart_item, update_cart_quantity, remove_cart_item, clear_cart,
]
llm_with_tools = llm.bind_tools(tools)
CART_MUTATION_TOOLS = {
    "add_cart_item", "update_cart_quantity", "remove_cart_item", "clear_cart",
}
MUTATION_TOOLS = {"prepare_order", "create_order", "cancel_order"} | CART_MUTATION_TOOLS

# 2. State và Runtime Context

# ORDER ITEM STATE
class OrderItemState(TypedDict, total=False):
    sku: str
    productName: str
    imageUrl: str | None
    quantity: int


# ORDER CREATE STATE
class OrderCreateState(TypedDict, total=False):
    fulfillmentType: Literal["HOME_DELIVERY", "STORE_PICKUP"]
    branchId: int

    recipientName: str
    recipientPhone: str

    addressLine: str
    ward: str
    province: str

    items: list[OrderItemState]

    paymentMethod: Literal["COD", "MOMO", "VNPAY"]
    couponId: int | None


# ORDER CANCEL STATE
class OrderCancelState(TypedDict, total=False):
    order_id: int
    order_code: str


# CART ADD STATE
class CartAddState(TypedDict, total=False):
    product_id: str
    sku: str
    variant_slug: str
    product_name: str
    image_url: str
    quantity: int
    price: int


# CART UPDATE STATE
class CartUpdateState(TypedDict, total=False):
    sku: str
    quantity: int


# CART REMOVE STATE
class CartRemoveState(TypedDict, total=False):
    sku: str


# CART CLEAR STATE
class CartClearState(TypedDict, total=False):
    requested: bool


# SHOPPING AGENT STATE
class ShoppingAgentState(MessagesState):
    task: str

    # Order Service
    order_create: OrderCreateState
    order_cancel: OrderCancelState

    # Cart Service
    cart_add: CartAddState
    cart_update: CartUpdateState
    cart_remove: CartRemoveState
    cart_clear: CartClearState


# RUNTIME CONTEXT
class AgentRuntimeContext(TypedDict):
    user_id: str
    access_token: str


SHOPPING_BUSINESS_STATE_KEYS = [
    "order_create",
    "order_cancel",
    "cart_add",
    "cart_update",
    "cart_remove",
    "cart_clear",
]

# 3. Helper xử lý Message và Debug Log
# Log đầy đủ dữ liệu nghiệp vụ để debug local. Không dùng trên production.
def _debug_log(label, value):
    print(f"[SHOPPING AGENT] {label}: " + json.dumps(
        value, ensure_ascii=False, indent=2, default=str,
    ))


def _log_tool_calls(label, calls):
    _debug_log(label, [
        {"name": call["name"], "args": call["args"]}
        for call in calls
    ])


def _log_mutation_result(message: ToolMessage):
    result = parse_tool_result(message)
    artifact = message.artifact
    summary = {
        "tool": message.name,
        "stage": artifact.get("stage") if isinstance(artifact, dict) else None,
        "status": getattr(message, "status", None),
        "success": result.get("success") if result is not None else None,
        "status_code": result.get("status_code") if result is not None else None,
        "missing_fields": result.get("missing_fields") if result is not None else None,
        "cancelled": result.get("cancelled") if result is not None else None,
        "outcome_unknown": result.get("outcome_unknown") if result is not None else None,
    }
    _debug_log("MUTATION RESULT", summary)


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


# 5. Kiểm tra báo giá trước create_order()
# Đọc bản nháp từ State; prepare_order không yêu cầu báo giá.
def price_item_quantities(items):
    if not isinstance(items, list) or not 1 <= len(items) <= 100:
        return None

    quantities = {}
    for item in items:
        if not isinstance(item, dict):
            return None
        sku = item.get("sku")
        quantity = item.get("quantity")
        if (
            not isinstance(sku, str) or not sku.strip()
            or sku != sku.strip() or sku in quantities
            or type(quantity) is not int
            or not 1 <= quantity <= 9007199254740991
        ):
            return None
        quantities[sku] = quantity
    return quantities


ORDER_CREATE_REQUIRED = (
    "fulfillmentType", "branchId", "recipientName", "recipientPhone",
    "addressLine", "ward", "province", "items", "paymentMethod", "couponId",
)
MAX_ORDER_REPAIR_RETRIES = 2
MAX_ORDER_PREPARES_PER_TURN = 8


def order_draft_issues(draft):
    """Liệt kê chính xác các trường thiếu hoặc không hợp lệ trong State."""
    if not isinstance(draft, dict):
        draft = {}
    issues = [key for key in ORDER_CREATE_REQUIRED if key not in draft]

    def invalid(key, condition):
        if key in draft and not condition:
            issues.append(key)

    invalid("fulfillmentType", draft.get("fulfillmentType") in ("HOME_DELIVERY", "STORE_PICKUP"))
    invalid("paymentMethod", draft.get("paymentMethod") in ("COD", "MOMO", "VNPAY"))
    branch = draft.get("branchId")
    invalid("branchId", type(branch) is int and 1 <= branch <= 9007199254740991
            and (draft.get("fulfillmentType") != "HOME_DELIVERY" or branch == 10))
    for key in ("recipientName", "recipientPhone", "addressLine", "ward", "province"):
        value = draft.get(key)
        invalid(key, isinstance(value, str) and bool(value.strip()))
    phone = draft.get("recipientPhone")
    if isinstance(phone, str) and phone.strip() and not (
        10 <= len(phone) <= 11 and phone.isascii() and phone.isdigit()
    ):
        issues.append("recipientPhone")
    coupon = draft.get("couponId")
    invalid("couponId", coupon is None or (type(coupon) is int and 1 <= coupon <= 9007199254740991))

    if "items" in draft:
        items = draft["items"]
        if not isinstance(items, list) or not 1 <= len(items) <= 100:
            issues.append("items")
        else:
            seen = set()
            for index, item in enumerate(items):
                prefix = f"items[{index}]"
                if not isinstance(item, dict):
                    issues.append(prefix)
                    continue
                sku = item.get("sku")
                if not isinstance(sku, str) or not sku.strip() or sku != sku.strip() or sku in seen:
                    issues.append(f"{prefix}.sku")
                else:
                    seen.add(sku)
                name = item.get("productName")
                if not isinstance(name, str) or not name.strip():
                    issues.append(f"{prefix}.productName")
                quantity = item.get("quantity")
                if type(quantity) is not int or not 1 <= quantity <= 9007199254740991:
                    issues.append(f"{prefix}.quantity")
    return list(dict.fromkeys(issues))


def current_turn_messages(state):
    messages = []
    for message in reversed(state["messages"]):
        if isinstance(message, HumanMessage):
            break
        messages.append(message)
    return list(reversed(messages))


def current_turn_calls(state, name):
    return [call for message in current_turn_messages(state)
            if isinstance(message, AIMessage)
            for call in message.tool_calls if call["name"] == name]


def same_id_argument(raw, expected):
    # Tool schema có thể chuyển ID dạng chuỗi số sang int (như log coupon_id="1").
    if expected is None:
        return raw is None
    if type(raw) is int:
        return raw == expected
    return isinstance(raw, str) and raw.strip() == str(expected)


def price_already_requested(state: ShoppingAgentState, quantities, coupon_id):
    return any(
        price_item_quantities(call["args"].get("items")) == quantities
        and same_id_argument(call["args"].get("coupon_id"), coupon_id)
        for call in current_turn_calls(state, "calculate_final_price")
    )


def make_tool_call(name, args):
    return {"id": str(uuid4()), "name": name, "args": args, "type": "tool_call"}


def result_for_call(state, call):
    for message in reversed(current_turn_messages(state)):
        if (isinstance(message, ToolMessage) and message.name == call["name"]
                and message.tool_call_id == call["id"]):
            if getattr(message, "status", None) == "error":
                return None
            return parse_tool_result(message)
    return None


def verified_read_data(result):
    if (isinstance(result, dict) and result.get("success") is True
            and isinstance(result.get("data"), dict)):
        return result["data"]
    return None


def required_order_reads(state, draft, quantities):
    """Kiểm tra kết quả tra cứu của lượt hiện tại, không dùng kết quả kho khác."""
    pending = []
    stock_args = {
        "branch_id": draft["branchId"],
        "items": [{"sku": sku, "quantity": quantity} for sku, quantity in quantities.items()],
    }
    matching = [call for call in current_turn_calls(state, "check_stock_availability")
                if same_id_argument(call["args"].get("branch_id"), draft["branchId"])
                and price_item_quantities(call["args"].get("items")) == quantities]
    if matching:
        data = verified_read_data(result_for_call(state, matching[-1]))
        if data is None or type(data.get("available")) is not bool:
            return "Chưa xác minh được tồn kho cho đơn hàng hiện tại."
        if data["available"] is not True:
            return "Chi nhánh đã chọn không đủ hàng cho đơn hàng hiện tại."
    else:
        pending.append(make_tool_call("check_stock_availability", stock_args))

    for name, label in (("get_customer_information", "hồ sơ khách hàng"),
                        ("get_account_information", "tài khoản khách hàng")):
        calls = current_turn_calls(state, name)
        if not calls:
            pending.append(make_tool_call(name, {}))
        elif verified_read_data(result_for_call(state, calls[-1])) is None:
            return f"Chưa xác minh được thông tin {label}."
    return pending


def prepare_create_order(state: ShoppingAgentState, call):
    # create_order không nhận tham số nghiệp vụ; chỉ đọc bản nháp.
    if call["args"]:
        return "Vui lòng lưu thông tin đặt hàng bằng prepare_order trước khi tạo đơn."

    draft = state.get("order_create") or {}
    issues = order_draft_issues(draft)
    if issues:
        return "Thông tin đặt hàng còn thiếu hoặc không hợp lệ: " + ", ".join(issues)

    quantities = price_item_quantities(draft["items"])
    if quantities is None:
        return "Thông tin SKU hoặc số lượng chưa đầy đủ hoặc không hợp lệ."
    coupon_id = draft["couponId"]

    # Chỉ dispatch các Tool đọc còn thiếu. Không tự tạo đơn sau khi tra cứu.
    # LLM phải đối chiếu kết quả mới với bản nháp và yêu cầu create_order lại.
    reads = required_order_reads(state, draft, quantities)
    if reads:
        return reads

    def request_price():
        if price_already_requested(state, quantities, coupon_id):
            return "Chưa có báo giá hợp lệ cho lựa chọn hiện tại. Vui lòng thử lại ở lượt mới."
        return [{
            "id": str(uuid4()),
            "name": "calculate_final_price",
            "args": {
                "items": [
                    {"sku": sku, "quantity": quantity}
                    for sku, quantity in quantities.items()
                ],
                "coupon_id": coupon_id,
            },
            "type": "tool_call",
        }]

    message = latest_tool_message(state, {"calculate_final_price"})
    if message is None:
        return request_price()

    result = parse_tool_result(message)
    if result is None or getattr(message, "status", None) == "error":
        return "Không thể xác minh kết quả tính giá."
    if result.get("success") is not True:
        return result.get("message") or "Không thể tính giá đơn hàng."
    data = result.get("data")
    if not isinstance(data, dict):
        return "Dữ liệu báo giá không hợp lệ."
    if data.get("notFoundSkus") != []:
        return "Không thể xác minh đầy đủ sản phẩm đặt hàng."

    # Không dùng báo giá của SKU, số lượng hoặc coupon cũ.
    calculated = price_item_quantities(data.get("products"))
    if calculated is None:
        return "Dữ liệu báo giá không hợp lệ."
    if calculated != quantities or data.get("couponId") != coupon_id:
        return request_price()
    if coupon_id is not None and data.get("couponApplied") is not True:
        return "Coupon chưa được áp dụng thành công. Vui lòng lựa chọn lại coupon."

    # Order Tool vẫn kiểm tra đầy đủ báo giá và tổng tiền trước HITL.
    return [call]


# 6. LLM Node
def is_prepared_mutation(message: ToolMessage):
    artifact = message.artifact
    if not isinstance(artifact, dict) or artifact.get("stage") != "prepared":
        return False
    result = parse_tool_result(message)
    artifact_result = artifact.get("result")
    return (
        getattr(message, "status", None) != "error"
        and isinstance(result, dict)
        and result.get("success") is True
        and result.get("cancelled") is not True
        and result.get("outcome_unknown") is not True
        and isinstance(artifact_result, dict)
        and artifact_result.get("success") is True
        and artifact_result.get("cancelled") is not True
        and artifact_result.get("outcome_unknown") is not True
    )


def continue_prepared_cart_add(state: ShoppingAgentState, message: ToolMessage):
    """Chuyển Prepare sang Execute đúng một lần, chỉ trong lượt vừa lưu cart_add."""
    if not is_prepared_mutation(message):
        return final_response("Không thể xác minh kết quả lưu thông tin giỏ hàng.")

    result = parse_tool_result(message)
    draft = state.get("cart_add") or {}
    missing = result.get("missing_fields")
    if not isinstance(missing, list):
        return final_response("Chưa xác minh được thông tin sản phẩm cần thêm vào giỏ hàng.")
    if missing:
        _debug_log("CART ADD MISSING FIELDS", missing)
        return final_response("Thông tin sản phẩm chưa đầy đủ. Chưa thêm sản phẩm vào giỏ hàng.")

    required_strings = ("product_id", "sku", "variant_slug", "product_name", "image_url")
    if (
        not isinstance(draft, dict)
        or result.get("data") != draft
        or any(not isinstance(draft.get(key), str) or not draft[key].strip()
               for key in required_strings)
        or type(draft.get("quantity")) is not int
        or not 1 <= draft["quantity"] <= 9007199254740991
        or type(draft.get("price")) is not int
        or draft["price"] < 0
    ):
        return final_response("Thông tin sản phẩm chưa hợp lệ. Chưa thêm sản phẩm vào giỏ hàng.")

    # Chỉ thực thi từ lời gọi Prepare vừa hoàn thành trong lượt hiện tại.
    # Không tự thực thi bản nháp tồn tại từ lượt trước hoặc sau khi Execute.
    calls = current_turn_calls(state, "add_cart_item")
    if (
        not calls
        or calls[-1]["id"] != message.tool_call_id
        or calls[-1]["args"].get("mode") != "prepare"
        or any(call["args"].get("mode") == "execute" for call in calls)
    ):
        return final_response("Chưa thực hiện thêm sản phẩm vào giỏ hàng. Vui lòng kiểm tra lại yêu cầu.")

    # Execute vẫn đi qua ToolNode và interrupt của Cart Tool; không bỏ qua HITL.
    call = make_tool_call("add_cart_item", {"mode": "execute"})
    _log_tool_calls("DISPATCHED TOOL CALLS", [call])
    return {"messages": [tool_response([call])]}


async def llm_node(state: ShoppingAgentState):
    # In State đầu lượt và sau mỗi Tool thay đổi bản nháp / Backend.
    # Đặt trước nhánh return sớm để thấy cả State sau execute hoặc lỗi.
    business_state = {
        key: state.get(key) or {}
        for key in SHOPPING_BUSINESS_STATE_KEYS
    }
    last_message = state["messages"][-1] if state["messages"] else None
    if not isinstance(last_message, ToolMessage):
        _debug_log("BUSINESS STATE BEFORE TURN", business_state)
    elif last_message.name in MUTATION_TOOLS:
        _log_mutation_result(last_message)
        _debug_log(f"BUSINESS STATE AFTER {last_message.name}", business_state)

    mutation = latest_tool_message(state, MUTATION_TOOLS)
    if mutation is not None:
        artifact = mutation.artifact
        if mutation.name == "prepare_order":
            # Tool lưu bản nháp riêng, không phải thao tác tạo đơn hàng.
            if not is_prepared_mutation(mutation):
                result = parse_tool_result(mutation)
                if isinstance(result, dict) and result.get("success") is False:
                    return final_response(result.get("message") or "Không thể lưu thông tin đặt hàng.")
                return final_response("Không thể xác minh kết quả lưu thông tin dự kiến.")
        elif isinstance(artifact, dict) and artifact.get("stage") == "prepared":
            # Prepare chỉ lưu bản nháp. Không xử lý như kết quả ghi Backend.
            if not is_prepared_mutation(mutation):
                return final_response("Không thể xác minh kết quả lưu thông tin dự kiến.")
            if mutation.name == "add_cart_item":
                # Chỉ chuyển tiếp khi kết quả Prepare thuộc Tool vừa chạy.
                # Không để LLM báo thành công khi mới lưu cart_add.
                if last_message is not mutation:
                    return final_response("Thông tin đã được lưu, nhưng chưa thêm sản phẩm vào giỏ hàng.")
                return continue_prepared_cart_add(state, mutation)
        else:
            # Execute hoàn tất, lỗi hoặc từ chối: giữ nguyên xử lý cũ.
            return handle_mutation_result(mutation)

    prompt = (
        SHOPPING_AGENT_PROMPT
        + "\n\n# SUPERVISOR TASK\n"
        + state.get("task", "")
        + "\n\n# BUSINESS STATE\n"
        + json.dumps(business_state, ensure_ascii=False)
        + "\nDữ liệu trên là bản nháp nghiệp vụ, không phải dữ liệu hiện tại "
          "trong Backend hoặc bằng chứng thao tác đã thành công. "
          "Không tự thực thi chỉ vì có bản nháp. "
          "Chỉ tiếp tục nghiệp vụ khách hàng đang yêu cầu."
    )
    if mutation is not None and mutation.name == "prepare_order":
        issues = order_draft_issues(business_state["order_create"])
        if issues:
            prompt += (
                "\n\n# ORDER DRAFT VALIDATION\n"
                "Bản nháp chưa đủ hoặc có trường không hợp lệ: " + ", ".join(issues)
                + ". KHÔNG gọi create_order lúc này. Dùng dữ liệu đã xác minh "
                  "hoặc gọi Tool đọc phù hợp, rồi prepare_order để bổ sung. "
                  "Nếu thiếu lựa chọn của khách, hỏi khách. Khi sửa items, gửi lại "
                  "toàn bộ danh sách, giữ SKU, số lượng và các trường hợp lệ."
            )

    feedback = ""
    # Thử sửa lời gọi quá sớm trong cùng node; không ghi tool call bị từ chối
    # vào MessagesState nên không tạo ToolMessage mồ côi hoặc vòng lặp Graph.
    for attempt in range(MAX_ORDER_REPAIR_RETRIES + 1):
        response = await llm_with_tools.ainvoke([
            SystemMessage(content=prompt + feedback), *state["messages"],
        ])
        response.name = "shopping_agent"
        calls = response.tool_calls
        original_calls = list(calls)
        _log_tool_calls("LLM TOOL CALLS", original_calls)
        if response.invalid_tool_calls:
            print("[SHOPPING AGENT] INVALID CALLS:", len(response.invalid_tool_calls))

        if not calls:
            if response.invalid_tool_calls:
                return final_response("Không thể xử lý yêu cầu. Vui lòng thử lại.")
            return {"messages": [response]}

        reads = [call for call in calls if call["name"] not in MUTATION_TOOLS]
        mutations = [call for call in calls if call["name"] in MUTATION_TOOLS]

        if len(mutations) > 1:
            # Giữ nguyên quy tắc prepare trước create và Tool đọc trước Tool ghi.
            names = [call["name"] for call in mutations]
            if len(names) == 2 and set(names) == {"prepare_order", "create_order"}:
                mutations = [call for call in mutations if call["name"] == "prepare_order"]
                calls = reads + mutations
                response = tool_response(calls)
            else:
                print("[SHOPPING AGENT] BLOCKED: multiple mutation tools")
                return final_response("Vui lòng thực hiện từng thao tác thay đổi giỏ hàng hoặc đơn hàng riêng.")

        if reads and mutations:
            response = tool_response(reads)
        elif mutations and mutations[0]["name"] == "prepare_order":
            previous = current_turn_calls(state, "prepare_order")
            if len(previous) >= MAX_ORDER_PREPARES_PER_TURN:
                print("[SHOPPING AGENT] BLOCKED: prepare_order limit")
                return final_response("Chưa thể hoàn tất thông tin đặt hàng. Vui lòng kiểm tra lại các lựa chọn của bạn.")
            if any(call["args"] == mutations[0]["args"] for call in previous):
                print("[SHOPPING AGENT] BLOCKED: duplicate prepare_order")
                if attempt < MAX_ORDER_REPAIR_RETRIES:
                    feedback = (
                        "\n\n# GRAPH FEEDBACK\nBạn vừa gọi lại prepare_order với "
                        "cùng dữ liệu đã xử lý trong lượt này. Không lặp lại. "
                        "Đọc State và kết quả Tool, bổ sung dữ liệu mới hoặc hỏi khách."
                    )
                    continue
                return final_response("Chưa thể bổ sung thông tin đặt hàng. Vui lòng kiểm tra lại các lựa chọn của bạn.")
        elif mutations and mutations[0]["name"] == "create_order":
            prepared = prepare_create_order(state, mutations[0])
            if isinstance(prepared, str):
                print("[SHOPPING AGENT] CREATE ORDER BLOCKED:", prepared)
                issues = order_draft_issues(business_state["order_create"])
                if (issues or mutations[0]["args"]) and attempt < MAX_ORDER_REPAIR_RETRIES:
                    feedback = (
                        "\n\n# GRAPH FEEDBACK\ncreate_order chưa được thực thi. "
                        + prepared + ". Không gọi lại create_order khi bản nháp chưa đủ. "
                        "Hãy gọi Tool đọc để lấy thông tin có thật nếu cần, sau đó "
                        "prepare_order bổ sung các trường còn thiếu. Khi sửa items, "
                        "gửi toàn bộ danh sách và giữ các giá trị đã xác minh. "
                        "Nếu thiếu lựa chọn của khách, hỏi đúng lựa chọn còn thiếu. "
                        "Không tự tạo tên sản phẩm, người nhận, địa chỉ hoặc lựa chọn thanh toán."
                    )
                    print(f"[SHOPPING AGENT] ORDER REPAIR {attempt + 1}/{MAX_ORDER_REPAIR_RETRIES}")
                    continue
                return final_response(prepared)
            if prepared != calls:
                response = tool_response(prepared)

        if response.invalid_tool_calls:
            response = tool_response(response.tool_calls)

        if response.tool_calls != original_calls:
            _log_tool_calls("DISPATCHED TOOL CALLS", response.tool_calls)
        return {"messages": [response]}

    return final_response("Chưa thể hoàn tất thông tin đặt hàng.")


# 7. Graph
builder = StateGraph(ShoppingAgentState, context_schema=AgentRuntimeContext)
builder.add_node("llm", llm_node)
builder.add_node("tools", ToolNode(tools))
builder.add_edge(START, "llm")
builder.add_conditional_edges("llm", tools_condition, {"tools": "tools", END: END})
builder.add_edge("tools", "llm")
shopping_agent = builder.compile()
