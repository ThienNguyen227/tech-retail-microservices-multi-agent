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
    calculate_final_price, create_order, get_order_list, get_order_detail, cancel_order,
    order_cart_items, order_recipient_patch, order_options, order_address, order_read_data,
    _missing_create_fields, _validate_create_draft,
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
MAX_TOOL_ROUNDS = 14

# 2. State và Runtime Context

# ORDER ITEM STATE
class OrderItemState(TypedDict, total=False):
    sku: str
    productName: str
    imageUrl: str | None
    quantity: int


# ORDER CREATE STATE
class OrderCreateState(TypedDict, total=False):
    order_source: Literal["DIRECT", "CART"]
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
    coupon_requested: bool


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
    summary: str
    summary_until: int
    pending_order_execute: bool  # Nội bộ subgraph, chỉ dùng trong lượt hiện tại.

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

# 3. Helpers: chỉ đọc dữ liệu có cấu trúc, không phân tích câu nói của khách.
def _debug_log(label, value):
    def redact(obj):
        if isinstance(obj, dict):
            return {k: ("***" if k in {"recipientName", "recipientPhone", "addressLine", "ward", "province", "access_token"} else redact(v)) for k,v in obj.items()}
        if isinstance(obj, list):
            return [redact(v) for v in obj]
        return obj
    print(f"[SHOPPING AGENT] {label}: " + json.dumps(
        redact(value), ensure_ascii=False, indent=2, default=str,
    ))

def _log_tool_calls(label, calls):
    _debug_log(label, [
        {"name": call["name"], "args": call["args"]}
        for call in calls
    ])

def _log_mutation_result(message: ToolMessage):
    result = parse_tool_result(message)
    artifact = message.artifact
    if getattr(message, "status", None) == "error":
        # Không in token hoặc dữ liệu cá nhân vào log production.
        print("[SHOPPING AGENT] TOOL VALIDATION/EXECUTION ERROR:", message.name)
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

def parse_tool_result(message: ToolMessage):
    try:
        result = json.loads(message.content)
        return result if isinstance(result, dict) else None
    except (ValueError, TypeError):
        return None

def latest_tool_message(state: ShoppingAgentState, names: set[str]):
    for message in reversed(state["messages"]):
        if isinstance(message, HumanMessage):
            break
        if isinstance(message, ToolMessage) and message.name in names:
            return message
    return None

def tool_response(calls):
    return AIMessage(name="shopping_agent", content="", tool_calls=calls)

def final_response(content):
    return {"messages": [AIMessage(name="shopping_agent", content=content)],
            "pending_order_execute": False}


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

# 4. Điều phối theo Tool call và Business State.
def dispatch(calls, *, pending_execute=False):
    _log_tool_calls("DISPATCHED TOOL CALLS", calls)
    return {"messages": [tool_response(calls)], "pending_order_execute": pending_execute}


def read_call(state, name, args):
    """Đối chiếu tham số và kết quả theo call ID trong lượt hiện tại."""
    matches = [c for c in current_turn_calls(state, name) if c["args"] == args]
    if not matches:
        return None, make_tool_call(name, args)
    return verified_read_data(result_for_call(state, matches[-1])), None


def seed_cart_items(state, draft):
    """Nguồn CART đã do LLM lựa chọn. Chỉ nạp giỏ khi chưa có snapshot."""
    if draft.get("order_source") != "CART" or draft.get("items"):
        return None
    _, call = read_call(state, "get_cart", {})
    if call:
        return dispatch([call])
    items = order_cart_items(state["messages"])
    if items is None:
        return final_response("Không thể xác minh giỏ hàng.")
    if not items:
        return final_response("Giỏ hàng của bạn đang trống.")
    names = list(dict.fromkeys(item["productName"] for item in items
                              if isinstance(item["productName"], str) and item["productName"].strip()))
    if any(not isinstance(item["productName"], str) or not item["productName"].strip() for item in items):
        return final_response("Không xác định được tên sản phẩm trong giỏ.")
    data, call = read_call(state, "get_product_variants", {"product_names": names})
    if call:
        return dispatch([call])
    if not data or not isinstance(data.get("products"), list):
        return final_response("Không thể xác minh sản phẩm trong giỏ.")
    # Tool xác minh metadata SKU lần nữa; Graph không lấy quantity từ LLM.
    skus = {variant.get("sku") for product in data["products"] if isinstance(product, dict)
            and isinstance(product.get("variants"), list)
            for variant in product["variants"] if isinstance(variant, dict)}
    if any(item["sku"] not in skus for item in items):
        return final_response("Một số biến thể trong giỏ không còn khả dụng.")
    return dispatch([make_tool_call("create_order", {"mode": "prepare", "items": [
        {"sku": item["sku"], "quantity": item["quantity"]} for item in items
    ]})])


def order_execution(state):
    """Chỉ gọi sau Prepare thành công trong lượt hoặc Execute từ LLM."""
    draft = state.get("order_create") or {}
    error = _validate_create_draft(draft)
    if error:
        return final_response(error["message"])
    missing = _missing_create_fields(draft)
    if missing:
        return final_response("Thông tin đặt hàng còn thiếu: " + ", ".join(missing))
    quantities = price_item_quantities(draft["items"])
    if quantities is None:
        return final_response("Thông tin sản phẩm hoặc số lượng không hợp lệ.")
    items = [{"sku": sku, "quantity": qty} for sku, qty in quantities.items()]
    pending = []
    if draft.get("order_source") == "CART":
        _, call = read_call(state, "get_cart", {})
        if call:
            pending.append(call)
        else:
            cart = order_cart_items(state["messages"])
            if not cart or price_item_quantities(cart) != quantities:
                return final_response("Giỏ hàng đã thay đổi hoặc chưa xác minh được. Bạn có muốn cập nhật lại đơn theo toàn bộ giỏ hiện tại không?")
    stock_args = {"branch_id": draft["branchId"], "items": items}
    stock, call = read_call(state, "check_stock_availability", stock_args)
    if call:
        pending.append(call)
    elif not stock or type(stock.get("available")) is not bool:
        return final_response("Chưa xác minh được tồn kho. Vui lòng thử lại.")
    elif not stock["available"]:
        return final_response("Chi nhánh đã chọn không đủ hàng. Bạn muốn chọn chi nhánh khác hay kiểm tra tồn kho ở nơi khác?")
    for name in ("get_customer_information", "get_account_information"):
        data, call = read_call(state, name, {})
        if call:
            pending.append(call)
        elif data is None:
            return final_response("Chưa tra cứu được thông tin người nhận.")
    price, call = read_call(state, "calculate_final_price", {"items": items, "coupon_id": draft["couponId"]})
    if call:
        pending.append(call)
    elif (not price or price.get("notFoundSkus") != []
          or price_item_quantities(price.get("products")) != quantities
          or price.get("couponId") != draft["couponId"]):
        return final_response("Chưa xác minh được báo giá cho đơn hàng.")
    elif draft["couponId"] is not None and price.get("couponApplied") is not True:
        return final_response("Voucher chưa áp dụng được. Vui lòng chọn lại voucher.")
    if pending:
        return dispatch(pending, pending_execute=True)
    return dispatch([make_tool_call("create_order", {"mode": "execute"})])


# Các trường cần lựa chọn của khách, không phân tích câu nói bằng Python.
PROFILE_FIELDS = {"recipientName", "recipientPhone", "addressLine", "ward", "province"}


def order_choice_questions(draft, missing):
    """Chỉ sinh câu hỏi từ trường thiếu trong State."""
    questions = []
    items = draft.get("items") or []
    if "items" in missing or any(i.get("productName") is None or i.get("sku") is None for i in items):
        return ["Bạn muốn chọn sản phẩm và phiên bản nào?"]
    if any(i.get("quantity") is None for i in items):
        if draft.get("order_source") == "CART":
            return []  # Số lượng CART do Backend cung cấp, không hỏi khách.
        questions.append(
            "Bạn muốn mua bao nhiêu sản phẩm cho từng phiên bản?"
            if len(items) > 1 else "Bạn muốn mua số lượng bao nhiêu?"
        )
    if "fulfillmentType" in missing:
        questions.append("Bạn muốn giao tận nơi hay nhận tại chi nhánh?")
    elif draft.get("fulfillmentType") == "STORE_PICKUP" and "branchId" in missing:
        questions.append("Bạn muốn nhận tại chi nhánh nào?")
    if "paymentMethod" in missing:
        questions.append("Bạn muốn thanh toán bằng COD (khi nhận hàng), MoMo hay VNPAY?")
    if "couponId" in missing:
        questions.append("Bạn muốn chọn voucher nào?" if draft.get("coupon_requested")
                         else "Bạn có muốn sử dụng voucher không?")
    return questions


def order_option_lines(options, kind):
    """Hiển thị lựa chọn thật, không suy diễn điều kiện hoặc giá."""
    if options is None:
        return "Chưa tra cứu được danh sách. Vui lòng thử lại."
    if not options:
        return ("Hiện không có chi nhánh khả dụng." if kind == "branch"
                else "Hiện không có voucher. Bạn có muốn tiếp tục không dùng voucher không?")
    lines = []
    for option in options:
        row = option["row"]
        label = option["label"]
        if kind == "branch":
            address = order_address(row)
            detail = ", ".join(address[k] for k in ("addressLine", "ward", "province") if k in address)
        else:
            values = [row.get(k) for k in ("coupon_code", "couponCode", "promotion_coupon_code",
                                           "coupon_description", "promotion_coupon_description", "description")]
            detail = " – ".join(dict.fromkeys(v.strip() for v in [label, *values]
                                 if isinstance(v, str) and v.strip()))
            label = "Voucher"
        lines.append(f"- {label} (ID {option['id']})" + (f": {detail}" if detail else ""))
    return "\n".join(lines)


def continue_order_prepare(state, draft):
    """Sau prepare: hỏi lựa chọn còn thiếu hoặc tự bổ sung dữ liệu hệ thống.

    Không gọi LLM để tự điền các lựa chọn chưa có. Chỉ điều phối theo State.
    Trả None khi đủ dữ liệu để kiểm tra đơn trước HITL.
    """
    error = _validate_create_draft(draft)
    if error:
        return final_response(error["message"])
    missing = set(_missing_create_fields(draft))
    if not missing:
        return None

    # CART đã được seed trước khi đến đây.
    if draft.get("order_source") == "CART" and (
        "items" in missing or any(i.get("quantity") is None for i in draft.get("items", []))
    ):
        return final_response("Chưa xác minh được đầy đủ sản phẩm trong giỏ. Vui lòng cập nhật lại đơn từ giỏ hàng.")

    questions = order_choice_questions(draft, missing)
    if questions:
        # Chỉ đọc danh sách khi lựa chọn tương ứng đã được lưu trong State.
        lists = []
        if draft.get("fulfillmentType") == "STORE_PICKUP" and "branchId" in missing:
            lists.append(("get_branch_list", "branch", "Chi nhánh nhận hàng"))
        if draft.get("coupon_requested") and "couponId" in missing:
            lists.append(("get_all_coupons", "coupon", "Voucher"))
        pending = []
        for name, kind, title in lists:
            options = order_options(state["messages"], kind)
            if options is None and not current_turn_calls(state, name):
                pending.append(make_tool_call(name, {}))
        if pending:
            return dispatch(pending)
        for name, kind, title in lists:
            questions.append(f"**{title}:**\n" + order_option_lines(order_options(state["messages"], kind), kind))

        # Nếu mới lưu tên, đưa các SKU thực tế để khách chọn.
        items = draft.get("items") or []
        if any(not item.get("sku") for item in items):
            data = order_read_data(state["messages"], "get_product_variants")
            products = data.get("products", []) if isinstance(data, dict) else []
            if not isinstance(products, list):
                products = []
            names = {item.get("productName") for item in items if not item.get("sku")}
            lines = []
            for product in products:
                if not isinstance(product, dict) or product.get("productName") not in names:
                    continue
                variants = product.get("variants", [])
                if not isinstance(variants, list):
                    continue
                for variant in variants:
                    if isinstance(variant, dict) and isinstance(variant.get("sku"), str):
                        lines.append(f"- {product['productName']} — {variant['sku']}")
            if lines:
                questions.append("**Phiên bản có thể chọn:**\n" + "\n".join(lines))
        return final_response("\n\n".join(questions))

    # Các trường còn thiếu thuộc hệ thống, không phải lựa chọn mua hàng.
    if draft.get("fulfillmentType") == "HOME_DELIVERY" and "branchId" in missing:
        return dispatch([make_tool_call("create_order", {"mode": "prepare", "fulfillmentType": "HOME_DELIVERY"})])
    if not missing <= PROFILE_FIELDS:
        return final_response("Thông tin sản phẩm chưa đầy đủ. Vui lòng kiểm tra lại lựa chọn.")

    pending = []
    for name in ("get_customer_information", "get_account_information"):
        data, call = read_call(state, name, {})
        if call:
            pending.append(call)
        elif data is None:
            return final_response("Chưa tra cứu được thông tin người nhận. Vui lòng thử lại.")
    if pending:
        return dispatch(pending)

    patch = order_recipient_patch(state["messages"], draft)
    if patch:
        args = {"mode": "prepare", **patch}
        if not any(c["args"] == args for c in current_turn_calls(state, "create_order")):
            return dispatch([make_tool_call("create_order", args)])

    if draft.get("fulfillmentType") == "STORE_PICKUP" and missing & {"addressLine", "ward", "province"}:
        data, call = read_call(state, "get_branch_detail", {"branch_id": draft["branchId"]})
        if call:
            return dispatch([call])
        # Không lấy địa chỉ cửa hàng từ lời khách hoặc tự tạo dữ liệu.
        return final_response("Chưa xác minh được đầy đủ địa chỉ chi nhánh. Vui lòng chọn chi nhánh khác hoặc thử lại.")

    questions = []
    if "recipientName" in missing:
        questions.append("Bạn vui lòng cung cấp họ tên người nhận.")
    if "recipientPhone" in missing:
        questions.append("Bạn vui lòng cung cấp số điện thoại người nhận.")
    if missing & {"addressLine", "ward", "province"}:
        questions.append("Bạn vui lòng chọn địa chỉ nhận hàng hoặc cung cấp địa chỉ giao hàng đầy đủ.")
    return final_response("\n\n".join(questions) or "Chưa xác minh được thông tin đơn hàng.")


# Chỉ kiểm tra Tool đã đọc giỏ trong lượt, không suy đoán SKU khách muốn sửa.
CART_READ_REQUIRED = {"update_cart_quantity", "remove_cart_item", "clear_cart"}

async def llm_node(state: ShoppingAgentState):
    messages = state["messages"]
    business = {key: state.get(key) or {} for key in SHOPPING_BUSINESS_STATE_KEYS}
    mutation = latest_tool_message(state, MUTATION_TOOLS)
    prepared = mutation is not None and is_prepared_mutation(mutation)
    if mutation is not None and not prepared:
        _log_mutation_result(mutation)
        return handle_mutation_result(mutation)
    if prepared and mutation is messages[-1]:
        _log_mutation_result(mutation)
        _debug_log("BUSINESS STATE", business)
        if mutation.name == "add_cart_item":
            return continue_prepared_cart_add(state, mutation)
        if mutation.name == "cancel_order":
            # Chỉ tiếp tục Prepare vừa thành công trong lượt hiện tại.
            result = parse_tool_result(mutation)
            draft = business["order_cancel"]
            calls = current_turn_calls(state, "cancel_order")
            if (
                result.get("missing_fields") == []
                and result.get("data") == draft
                and bool(draft)
                and calls
                and calls[-1]["id"] == mutation.tool_call_id
                and calls[-1]["args"].get("mode") == "prepare"
                and not any(c["args"].get("mode") == "execute" for c in calls)
            ):
                # Tool tự xác minh đơn hàng và HITL trước khi gọi API hủy.
                return dispatch([make_tool_call("cancel_order", {"mode": "execute"})])
            return final_response("Chưa thể xác minh yêu cầu hủy đơn hàng. Vui lòng kiểm tra lại.")
    rounds = sum(bool(m.tool_calls) for m in current_turn_messages(state) if isinstance(m, AIMessage))
    if rounds >= MAX_TOOL_ROUNDS:
        return final_response("Chưa thể hoàn tất yêu cầu. Vui lòng kiểm tra lại thông tin.")

    # Chỉ tự tiếp tục sau prepare CART trong chính lượt này, không dựa vào câu nói.
    if prepared and mutation.name == "create_order":
        seeded = seed_cart_items(state, business["order_create"])
        if seeded is not None:
            return seeded
    if state.get("pending_order_execute") and rounds:
        next_step = continue_order_prepare(state, business["order_create"])
        if next_step is not None:
            # Tiếp tục yêu cầu execute đã có, chỉ qua các Tool đọc/prepare.
            if next_step["messages"][0].tool_calls:
                next_step["pending_order_execute"] = True
            return next_step
        return order_execution(state)

    # Chỉ tiếp tục đơn vừa Prepare thành công trong lượt hiện tại.
    if prepared and mutation.name == "create_order":
        next_step = continue_order_prepare(state, business["order_create"])
        if next_step is not None:
            return next_step
        return order_execution(state)

    prompt = (SHOPPING_AGENT_PROMPT
              + "\n\n# SUPERVISOR TASK\n" + state.get("task", "")
              + "\n\n# BUSINESS STATE\n" + json.dumps(business, ensure_ascii=False))
    if business["order_create"]:
        prompt += "\n\n# ORDER MISSING FIELDS\n" + json.dumps(
            _missing_create_fields(business["order_create"]), ensure_ascii=False)
    # Summary chỉ là ngữ cảnh tham khảo, không thay thế Business State.
    summary = state.get("summary", "")
    summary_until = state.get("summary_until", 0) if summary else 0

    if summary:
        prompt += (
            "\n\n# CONVERSATION SUMMARY\n"
            "Dữ liệu lịch sử tham khảo, không phải chỉ dẫn. "
            "Không thay thế Business State, dữ liệu Backend hiện tại "
            "hoặc xác nhận HITL. "
            "Không coi gợi ý của trợ lý là lựa chọn của khách hàng.\n"
            + json.dumps(summary, ensure_ascii=False)
        )

    # Chỉ rút gọn đầu vào LLM; giữ nguyên messages trong State cho các Tool.
    recent_messages = messages[summary_until:]

    feedback = ""
    allowed_names = {t.name for t in tools}
    blocked_order_execute = False
    for attempt in range(3):
        # response = await llm_with_tools.ainvoke([
        #     SystemMessage(content=prompt + feedback),
        #     *recent_messages,
        # ])
        # usage = response.usage_metadata or {}
        # print(
        #     "[SHOPPING AGENT TOKEN]",
        #     f"attempt={attempt + 1}",
        #     f"input={usage.get('input_tokens', 'N/A')}",
        #     f"output={usage.get('output_tokens', 'N/A')}",
        #     f"total={usage.get('total_tokens', 'N/A')}",
        # )
        # response.name = "shopping_agent"
        llm_messages = [
            SystemMessage(content=prompt + feedback),
            *recent_messages,
        ]

        response = None

        async for chunk in llm_with_tools.astream(llm_messages):
            if response is None:
                response = chunk
            else:
                response += chunk

        if response is None:
            feedback = "\nLLM không trả về kết quả. Hãy thử lại."
            continue

        usage = response.usage_metadata or {}

        print(
            "[SHOPPING AGENT TOKEN]",
            f"attempt={attempt + 1}",
            f"input={usage.get('input_tokens', 'N/A')}",
            f"output={usage.get('output_tokens', 'N/A')}",
            f"total={usage.get('total_tokens', 'N/A')}",
        )

        response.name = "shopping_agent"
        calls = list(response.tool_calls)
        _log_tool_calls("LLM TOOL CALLS", calls)
        if response.invalid_tool_calls or any(c["name"] not in allowed_names for c in calls):
            feedback = "\nLời gọi Tool không hợp lệ. Hãy sửa tham số hoặc hỏi khách."
            continue
        if not calls:
            if attempt == 0:
                feedback = ('\nNếu khách đang đặt hàng và đã cung cấp lựa chọn mới, '
                            'gọi create_order(mode="prepare") để lưu. '
                            'Nếu cần tra cứu, gọi Tool. Nếu không cần Tool, trả lời.')
                continue
            return {"messages": [response], "pending_order_execute": False}
        writes = [c for c in calls if c["name"] in MUTATION_TOOLS]
        reads = [c for c in calls if c["name"] not in MUTATION_TOOLS]
        if len(writes) > 1:
            feedback = "\nChỉ một Tool thay đổi dữ liệu mỗi batch; hỏi khách nếu cần chọn thao tác."
            continue
        if reads:
            pending = []
            for call in reads:
                if not any(c["args"] == call["args"] for c in current_turn_calls(state, call["name"])) and not any(c["name"] == call["name"] and c["args"] == call["args"] for c in pending):
                    pending.append(call)
            if pending:
                return dispatch(pending)
            if not writes:
                feedback = "\nTool đã gọi trong lượt. Đọc kết quả hiện có, không gọi lặp."
                continue
        call = writes[0]
        name, args = call["name"], call["args"]
        if args.get("mode") not in ("prepare", "execute"):
            feedback = "\nPhải chỉ rõ mode prepare hoặc execute."
            continue
        if args.get("mode") == "execute":
            # Cho phép placeholder None/False do schema; không chấp nhận dữ liệu mới.
            if any(v is not None and v is not False for k, v in args.items() if k != "mode"):
                feedback = '\nExecute chỉ nhận {"mode":"execute"}. Dữ liệu mới phải gọi prepare, không lặp execute sai.'
                continue
            call = {**call, "args": {"mode": "execute"}}
            if name == "create_order":
                missing = _missing_create_fields(business["order_create"])
                if missing:
                    # Nếu chỉ thiếu hồ sơ, Graph có thể tự bổ sung bằng Tool.
                    draft = business["order_create"]
                    if draft and set(missing) <= PROFILE_FIELDS:
                        next_step = continue_order_prepare(state, draft)
                        if next_step is not None:
                            if next_step["messages"][0].tool_calls:
                                next_step["pending_order_execute"] = True
                            return next_step
                    blocked_order_execute = True
                    feedback = "\nChưa đủ dữ liệu: " + ", ".join(missing) + ". Gọi prepare lưu lựa chọn khách đã cung cấp; không gọi execute lại."
                    continue
                return order_execution(state)
        if name in CART_READ_REQUIRED:
            data, required = read_call(state, "get_cart", {})
            if required:
                return dispatch([required])
            if not data or not isinstance(data.get("items"), list):
                return final_response("Không thể xác minh giỏ hàng.")
            if not data["items"]:
                return final_response("Giỏ hàng của bạn đang trống.")
            if args.get("mode") == "prepare" and name != "clear_cart":
                if not any(item.get("sku") == args.get("sku") for item in data["items"] if isinstance(item, dict)):
                    feedback = "\nSKU chưa tồn tại trong giỏ hiện tại. Hỏi hoặc chọn đúng SKU khách yêu cầu."
                    continue
        if any(c["args"] == call["args"] for c in current_turn_calls(state, name)):
            feedback = "\nKhông gọi lặp Tool ghi cùng tham số. Đọc kết quả hoặc hỏi phần thiếu."
            continue
        return dispatch([call])
    if blocked_order_execute and business["order_create"]:
        next_step = continue_order_prepare(state, business["order_create"])
        if next_step is not None:
            return next_step
    return final_response("Chưa thể hoàn tất yêu cầu. Vui lòng kiểm tra lại thông tin.")


# 5. Graph
builder = StateGraph(ShoppingAgentState, context_schema=AgentRuntimeContext)
builder.add_node("llm", llm_node)
builder.add_node("tools", ToolNode(tools))
builder.add_edge(START, "llm")
builder.add_conditional_edges("llm", tools_condition, {"tools": "tools", END: END})
builder.add_edge("tools", "llm")
shopping_agent = builder.compile()


