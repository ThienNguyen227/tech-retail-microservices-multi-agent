import os
import json
import re
import unicodedata
from uuid import uuid4
from types import SimpleNamespace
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
    order_user_choices, order_options, order_address, order_recipient_patch,
    order_read_data, _explicit_quantities, _human_and_previous,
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
MAX_TOOL_ROUNDS = 14  # Nghiệp vụ đặt hàng có nhiều bước đọc/prepare hơn Profile Agent.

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
# Log debug: che thông tin người nhận và địa chỉ. Vẫn cần cấu hình log khi production.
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
# Đọc bản nháp từ State; mode prepare không yêu cầu báo giá.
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
            return (
                f"Chi nhánh có ID {draft['branchId']} "
                "không đủ hàng cho đơn hàng hiện tại.\n\n"
                "Bạn muốn chọn chi nhánh khác, "
                "thay đổi số lượng hay kiểm tra tồn kho "
                "tại các chi nhánh còn lại?"
            )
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
    # Execute không nhận tham số nghiệp vụ; chỉ đọc bản nháp.
    if call["args"] != {"mode": "execute"}:
        return "Vui lòng lưu thông tin bằng create_order(mode=prepare) trước khi tạo đơn."

    draft = state.get("order_create") or {}
    issues = order_draft_issues(draft)
    if issues:
        return "Thông tin đặt hàng còn thiếu hoặc không hợp lệ: " + ", ".join(issues)

    quantities = price_item_quantities(draft["items"])
    if quantities is None:
        return "Thông tin SKU hoặc số lượng chưa đầy đủ hoặc không hợp lệ."
    coupon_id = draft["couponId"]

    # Chỉ dispatch các Tool đọc còn thiếu. Lượt kế tiếp trong Graph kiểm tra lại
    # điều kiện; execute luôn đi qua ToolNode và HITL.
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


# 7. Guard nhỏ trước ToolNode (không có LLM Reviewer)
ORDER_FIELDS = set(ORDER_CREATE_REQUIRED) | {"mode", "without_coupon", "reset_draft", "coupon_requested", "clear_branch", "clear_payment"}
ITEM_FIELDS = {"sku", "productName", "imageUrl", "quantity"}


def normalize_order_call(call):
    """Loại placeholder trống, chuẩn hóa ID số; không tự điền nghiệp vụ."""
    raw = call["args"]
    if not isinstance(raw, dict) or set(raw) - ORDER_FIELDS:
        raise ValueError("Tham số create_order không được hỗ trợ.")
    args = {k: v.strip() if isinstance(v, str) else v for k, v in raw.items()
            if v is not None and not (isinstance(v, str) and not v.strip())}
    if args.get("mode") not in ("prepare", "execute"):
        raise ValueError("Phải chỉ rõ mode=prepare hoặc mode=execute.")
    for flag in ("without_coupon", "reset_draft", "coupon_requested", "clear_branch", "clear_payment"):
        if flag in args and type(args[flag]) is not bool:
            raise ValueError(f"{flag} phải là boolean.")
        if args.get(flag) is False:
            args.pop(flag)
    if args["mode"] == "execute":
        if set(args) != {"mode"}:
            raise ValueError("Execute chỉ nhận mode; dữ liệu mới phải prepare trước.")
        return {**call, "args": args}
    for key in ("branchId", "couponId"):
        if key in args:
            value = args[key]
            if isinstance(value, str) and value.isascii() and value.isdigit() and len(value) <= 16:
                value = int(value)
            if type(value) is not int or not 1 <= value <= 9007199254740991:
                raise ValueError(f"{key} không hợp lệ.")
            args[key] = value
    if "fulfillmentType" in args and args["fulfillmentType"] not in ("HOME_DELIVERY", "STORE_PICKUP"):
        raise ValueError("fulfillmentType không hợp lệ.")
    if "paymentMethod" in args and args["paymentMethod"] not in ("COD", "MOMO", "VNPAY"):
        raise ValueError("paymentMethod không hợp lệ; COD là thanh toán khi nhận hàng.")
    if args.get("without_coupon") and "couponId" in args:
        raise ValueError("Chỉ chọn couponId hoặc without_coupon=True.")
    if args.get("fulfillmentType") == "HOME_DELIVERY" and args.get("branchId", 10) != 10:
        raise ValueError("HOME_DELIVERY sử dụng kho 10.")
    for key in ("recipientName", "recipientPhone", "addressLine", "ward", "province"):
        if key in args and not isinstance(args[key], str):
            raise ValueError(f"{key} phải là chuỗi.")
    if "recipientPhone" in args and not re.fullmatch(r"[0-9]{10,11}", args["recipientPhone"]):
        raise ValueError("Số điện thoại không hợp lệ.")
    if "items" in args:
        if not isinstance(args["items"], list) or not 1 <= len(args["items"]) <= 100:
            raise ValueError("items phải có từ 1 đến 100 sản phẩm.")
        items = []
        seen = set()
        for raw_item in args["items"]:
            if not isinstance(raw_item, dict) or set(raw_item) - ITEM_FIELDS:
                raise ValueError("Thông tin item không hợp lệ.")
            item = {k: v.strip() if isinstance(v, str) else v for k, v in raw_item.items()
                    if v is not None and not (isinstance(v, str) and not v.strip())}
            for key in ("sku", "productName", "imageUrl"):
                if key in item and not isinstance(item[key], str):
                    raise ValueError(f"{key} phải là chuỗi.")
            if not (item.get("sku") or item.get("productName")):
                raise ValueError("Item cần tên sản phẩm hoặc SKU đã xác minh.")
            if "quantity" in item and (type(item["quantity"]) is not int or not 1 <= item["quantity"] <= 9007199254740991):
                raise ValueError("quantity phải là số nguyên dương; chưa biết thì bỏ qua.")
            if item.get("sku"):
                if item["sku"] in seen:
                    raise ValueError("SKU bị trùng.")
                seen.add(item["sku"])
            items.append(item)
        args["items"] = items
    if args.get("reset_draft") and not args.get("items"):
        raise ValueError("Đơn mới cần items đã xác minh.")
    if set(args) == {"mode"}:
        raise ValueError("Prepare cần ít nhất một trường mới.")
    return {**call, "args": args}


def _plain_text(value):
    value = unicodedata.normalize("NFKD", value.casefold().replace("đ", "d"))
    return "".join(ch for ch in value if not unicodedata.combining(ch))


def _latest_human_text(state):
    for message in reversed(state["messages"]):
        if isinstance(message, HumanMessage):
            return message.content if isinstance(message.content, str) else ""
    return ""


def _explicit_direct_purchase(state):
    """Chỉ dùng để khởi tạo tên đã xác minh, không suy đoán SKU hay lựa chọn."""
    text = _plain_text(_latest_human_text(state)).strip()
    if not text or "?" in text or re.search(r"\b(?:gio hang|trong gio|huy|gia bao nhieu|con hang khong|o dau|tu van|so sanh|tra cuu)\b", text):
        return False
    return bool(re.match(r"^(?:(?:toi|minh|em|anh|chi)\s+(?:muon|can)\s+|cho\s+(?:toi|minh|em|anh|chi)\s+)?(?:mua|dat mua|dat hang)\b", text))


def _order_turn(state):
    """Recognize active order continuation, not a general shopping question."""
    if _explicit_direct_purchase(state):
        return True
    text = _plain_text(_latest_human_text(state)).strip()
    task = _plain_text(state.get("task", ""))
    if re.search(r"\b(?:huy|xoa|so sanh|gia bao nhieu|con hang khong|them vao gio)\b", text) or re.match(r"^(?:toi muon |cho toi )?(?:xem|tra cuu|hoi|kiem tra)\b", text):
        return False
    return bool(state.get("order_create") and (
        order_user_choices(state["messages"]) or _explicit_quantities(SimpleNamespace(state=state))
        or re.search(r"\b(?:dat hang|dat mua|tao don hang|mua|hoan tat don hang)\b", task))
        and not re.search(r"\b(?:huy|xoa|them vao gio|cap nhat gio)\b", task))


def _seed_product_call(state):
    """Sau get_product_variants thành công, lưu tên sản phẩm chính xác bằng Tool.

    Chỉ áp dụng khi có yêu cầu mua trực tiếp rõ ràng, chưa có bản nháp và
    kết quả của lượt này khớp chính xác tên mà khách đã nêu. Không tự chọn SKU.
    Không dựa trên Supervisor Task để suy ra ý định mua.
    """
    if state.get("order_create") or not _explicit_direct_purchase(state):
        return None
    if any(isinstance(m, AIMessage) and any(c["name"] in MUTATION_TOOLS for c in m.tool_calls)
           for m in current_turn_messages(state)):
        return None
    calls = current_turn_calls(state, "get_product_variants")
    if not calls:
        return None
    call = calls[-1]
    names = call["args"].get("product_names")
    data = verified_read_data(result_for_call(state, call))
    products = data.get("products") if data else None
    if not isinstance(names, list) or not names or not isinstance(products, list):
        return None
    text = _plain_text(_latest_human_text(state))
    verified = []
    for name in names:
        if not isinstance(name, str) or not name.strip() or _plain_text(name.strip()) not in text:
            return None
        matches = [p["productName"].strip() for p in products if isinstance(p, dict)
                   and isinstance(p.get("productName"), str)
                   and p["productName"].strip().casefold() == name.strip().casefold()]
        if len(matches) != 1 or matches[0] in verified:
            return None
        verified.append(matches[0])
    return make_tool_call("create_order", {"mode": "prepare", "items": [
        {"productName": name} for name in verified
    ]})


def _current_prepares(state):
    return [c for c in current_turn_calls(state, "create_order") if c["args"].get("mode") == "prepare"]


def _same_read(state, call):
    # Không gọi lại cùng Tool đọc và cùng tham số trong một lượt.
    return any(old["args"] == call["args"] for old in current_turn_calls(state, call["name"]))


def _dispatch(name, args, label="ORDER WORKFLOW"):
    call = make_tool_call(name, args)
    _log_tool_calls(label, [call])
    return {"messages": [tool_response([call])]}


def _dispatch_batch(calls):
    label = "ORDER HITL" if len(calls) == 1 and calls[0]["name"] == "create_order" and calls[0]["args"] == {"mode": "execute"} else "ORDER WORKFLOW READS"
    _log_tool_calls(label, calls)
    return {"messages": [tool_response(calls)]}


def _order_continue_allowed(state):
    """Do not act on an unrelated turn solely because a draft exists."""
    text = _plain_text(_latest_human_text(state)).strip()
    if not _order_turn(state) or not text or "?" in text:
        return False
    if re.search(r"\b(?:chi (?:luu|xem|hoi|tra cuu)|chua (?:muon )?(?:dat|mua|tao don|thanh toan)|khong (?:muon )?(?:dat|mua|tao don)|dung lai|tam dung|de sau|bo don|huy|xoa|doi y|chi hoi gia|kiem tra gia|kiem tra ton kho|xem gio hang)\b", text):
        return False
    if re.fullmatch(r"\s*(?:co|ok|dong y|xac nhan|tiep tuc)[.!]?\s*", text):
        # A bare confirmation is not a new purchase request after cancellation/refusal.
        _, prev = _human_and_previous(state["messages"])
        if not re.search(r"\b(?:voucher|coupon|dat hang|don hang|tiep tuc mua)\b", prev) or re.search(r"\b(?:tu choi|da huy|thanh cong|da dat)\b", prev):
            return False
    return True


def _explicit_patch(state, draft):
    """Capture clear choices even if main LLM omits them. Single-item quantity only."""
    choices = order_user_choices(state["messages"])
    patch = {}
    for key in ("fulfillmentType", "paymentMethod", "branchId", "couponId"):
        if key in choices and choices[key] != draft.get(key):
            patch[key] = choices[key]
    if choices.get("without_coupon") and ("couponId" not in draft or draft["couponId"] is not None):
        patch["without_coupon"] = True
    if choices.get("coupon_requested") and "couponId" not in choices and not draft.get("coupon_requested"):
        patch["coupon_requested"] = True
    if choices.get("clear_branch") and draft.get("fulfillmentType") == "STORE_PICKUP" and draft.get("branchId"):
        patch["clear_branch"] = True
    if choices.get("clear_payment") and draft.get("paymentMethod"):
        patch["clear_payment"] = True
    # Do not select a branch for a delivery order. The tool fills warehouse 10.
    effective = patch.get("fulfillmentType", draft.get("fulfillmentType"))
    if effective != "STORE_PICKUP":
        patch.pop("branchId", None)
    items = draft.get("items") or []
    quantities = _explicit_quantities(SimpleNamespace(state=state))
    if len(items) == 1 and len(quantities) == 1:
        quantity = next(iter(quantities))
        if quantity > 0 and quantity != items[0].get("quantity"):
            patch["items"] = [{**items[0], "quantity": quantity}]
    return patch


def _choice_lines(options, kind):
    if options is None:
        return ["Chưa đọc được danh sách từ hệ thống. Vui lòng thử lại."]
    if not options:
        return ["Hiện không có chi nhánh khả dụng." if kind == "branch" else "Hiện không có voucher. Bạn có muốn tiếp tục không dùng voucher không?"]
    lines = []
    for option in options:
        row = option["row"]
        label = option["label"].replace("\n", " ").replace("\r", " ")
        if kind == "branch":
            address = order_address(row)
            detail = ", ".join(address[k] for k in ("addressLine", "ward", "province") if k in address)
        else:
            label = f"Voucher {option['id']}"

            values = [
                row.get(k) for k in (
                    "coupon_description",
                    "promotion_coupon_description",
                    "coupon_code",
                    "couponCode",
                    "promotion_coupon_code",
                    "code"
                )
            ]

            detail = " – ".join(
                dict.fromkeys(
                    v.strip() for v in values
                    if isinstance(v, str) and v.strip()
                )
            )
        lines.append(f"- **{label}** (ID {option['id']})" + (f": {detail}" if detail else ""))
    return lines


def _pending_choices_response(state, draft):
    """Deterministic questions after SKU is selected: do not let LLM omit choices."""
    parts = []
    items = draft.get("items") or []
    if any(i.get("quantity") is None for i in items):
        parts.append("Bạn muốn mua bao nhiêu sản phẩm" + (" cho từng biến thể?" if len(items) > 1 else "?"))
    if not draft.get("fulfillmentType"):
        parts.append("Bạn muốn giao tận nơi hay nhận tại chi nhánh?")
    if draft.get("fulfillmentType") == "STORE_PICKUP" and not draft.get("branchId"):
        options = order_options(state["messages"], "branch")
        parts.append("**Chọn chi nhánh nhận hàng:**\n" + "\n".join(_choice_lines(options, "branch")))
    if not draft.get("paymentMethod"):
        parts.append("Bạn muốn thanh toán bằng COD (khi nhận hàng), MoMo hay VNPAY?")
    if "couponId" not in draft:
        if draft.get("coupon_requested"):
            options = order_options(state["messages"], "coupon")
            parts.append("**Chọn voucher:**\n" + "\n".join(_choice_lines(options, "coupon")))
        else:
            parts.append("Bạn có muốn sử dụng voucher không?")
    return "\n\n".join(parts)


def _continue_order(state, draft, final=False):
    """Deterministic next steps, only for a current explicit purchase continuation.

    It never writes Backend: even automated execute is a ToolNode call with HITL.
    Unknown language/shape stays with the main LLM or asks a concrete question.
    """
    if not draft or not _order_continue_allowed(state):
        return None
    text = _plain_text(_latest_human_text(state))
    items = draft.get("items") or []
    if not items or not all(isinstance(i, dict) for i in items):
        return None
    prepares = _current_prepares(state)
    # On a product/variant change, let the main LLM resolve the new SKU first.
    if not prepares and re.search(r"\b(?:mau|dung luong|san pham khac|don moi|mua them)\b|\b[0-9]+\s*(?:gb|tb)\b", text):
        return None
    if not prepares and re.search(r"\b(?:doi|thay)\b", text) and not order_user_choices(state["messages"]):
        return None
    if not prepares and _explicit_direct_purchase(state):
        return None
    patch = _explicit_patch(state, draft)
    if patch:
        args = {"mode": "prepare", **patch}
        if not any(c["args"] == args for c in prepares):
            return _dispatch("create_order", args, "USER CHOICE PREPARE")
    # Only continue automatically after a new successful prepare, a clear current
    # choice, or an explicit request to complete the active purchase. Never merely
    # because the Supervisor says "create" or an old draft is complete.
    choices = order_user_choices(state["messages"])
    explicit_continue = bool(re.fullmatch(r"\s*(?:co|ok|dong y|xac nhan|tiep tuc|dat hang|dat don|tao don|hoan tat don hang)[.!]?\s*", text))
    explicit_qty = bool(_explicit_quantities(SimpleNamespace(state=state)))
    if not (prepares or choices or explicit_qty or explicit_continue):
        return None
    if not all(i.get("sku") for i in items):
        return None  # variant selection is still the LLM's job
    # Required choice lists and profile reads can run concurrently.
    pending = []
    def need_list(name, kind):
        if order_options(state["messages"], kind) is None and not current_turn_calls(state, name):
            pending.append(make_tool_call(name, {}))
    if draft.get("fulfillmentType") == "STORE_PICKUP" and not draft.get("branchId"):
        need_list("get_branch_list", "branch")
    if draft.get("coupon_requested") and "couponId" not in draft:
        need_list("get_all_coupons", "coupon")
    choice_question = _pending_choices_response(state, draft)
    profile_requested = bool(re.search(r"\b(?:tu lay|tu tra cuu|lay thong tin|lay ho so|dung thong tin|dung dia chi mac dinh)\b", text))
    if profile_requested or not choice_question:
        for name in ("get_customer_information", "get_account_information"):
            if not current_turn_calls(state, name):
                pending.append(make_tool_call(name, {}))
    if pending:
        return _dispatch_batch(pending)
    # A verified list may have become available after the initial explicit patch.
    patch = order_recipient_patch(state["messages"], draft) if (profile_requested or not choice_question) else {}
    if patch:
        args = {"mode": "prepare", **patch}
        if not any(c["args"] == args for c in prepares):
            return _dispatch("create_order", args, "VERIFIED RECIPIENT PREPARE")
    if choice_question:
        return final_response(choice_question)
    issues = order_draft_issues(draft)
    if issues:
        # If API failed, do not ask the user to compensate for a failed read.
        for name in ("get_customer_information", "get_account_information"):
            if current_turn_calls(state, name) and order_read_data(state["messages"], name, True) is None:
                return final_response("Chưa tra cứu được thông tin người nhận. Vui lòng thử lại.")
        return None  # main LLM can resolve absent profile/address fields via real tools
    if any(c["args"].get("mode") == "execute" for c in current_turn_calls(state, "create_order")):
        return None
    # Never advance a stale draft on an unresolved request to change choices.
    if re.search(r"\b(?:doi|thay)\s+(?:chi nhanh|voucher|coupon|phuong thuc thanh toan|hinh thuc nhan)\b", text) and not choices:
        return final_response("Bạn muốn thay đổi sang lựa chọn nào? Vui lòng chọn cụ thể trước khi đặt hàng.")
    checked = prepare_create_order(state, make_tool_call("create_order", {"mode": "execute"}))
    if isinstance(checked, str):
        return final_response(checked)
    return _dispatch_batch(checked)


def _final_order_question(state, response):
    continued = _continue_order(state, state.get("order_create") or {}, final=True)
    if continued is not None:
        return continued
    return {"messages": [response]}


def _cancel_target_confirmed(state, draft):
    """Only auto-forward when the user identifies the prepared order.

    The Tool still checks ownership and status before HITL; never call API here.
    """
    text, previous = _human_and_previous(state["messages"])
    if "?" in text or re.search(r"\b(?:khong huy|chua huy|dung huy|cach huy|the nao)\b", text):
        return False
    explicit_cancel = bool(re.search(r"\bhuy\b", text))
    choosing_cancel_target = bool(re.search(r"\b(?:chon|don nao|ma don)\b", previous) and re.search(r"\bhuy\b", previous))
    if not (explicit_cancel or choosing_cancel_target):
        return False
    code = draft.get("order_code")
    ident = draft.get("order_id")
    if isinstance(code, str) and code and re.search(r"(?<!\w)" + re.escape(_plain_text(code)) + r"(?!\w)", text):
        return True
    if type(ident) is int and re.search(rf"\b(?:id|ma don|don hang id)\s*[:#]?\s*{ident}(?!\d)", text):
        return True
    if explicit_cancel and re.search(r"\b(?:don (?:hang )?(?:tren|vua dat|vua tao|nay)|don do)\b", text):
        # The demonstrative refers to the latest successfully created or viewed order.
        for message in reversed(state["messages"]):
            if not isinstance(message, ToolMessage) or message.name not in {"create_order", "get_order_detail", "cancel_order"}:
                continue
            result = parse_tool_result(message)
            if not isinstance(result, dict) or result.get("success") is not True:
                continue
            if message.name == "create_order" and (message.artifact or {}).get("stage") != "finished":
                continue
            if message.name == "cancel_order":
                if (message.artifact or {}).get("stage") == "finished":
                    return False
                continue
            data = result.get("data")
            if isinstance(data, dict):
                return (code is not None and data.get("order_code") == code) or (ident is not None and same_id_argument(data.get("order_id"), ident))
    return False


# 8. LLM Node: cùng một LLM như Profile Agent
async def llm_node(state: ShoppingAgentState):
    business_state = {key: state.get(key) or {} for key in SHOPPING_BUSINESS_STATE_KEYS}
    last_message = state["messages"][-1] if state["messages"] else None
    if not isinstance(last_message, ToolMessage):
        _debug_log("BUSINESS STATE BEFORE TURN", business_state)
    elif last_message.name in MUTATION_TOOLS:
        _log_mutation_result(last_message)
        _debug_log(f"BUSINESS STATE AFTER {last_message.name}", business_state)

    mutation = latest_tool_message(state, MUTATION_TOOLS)
    if mutation is not None:
        call = next((c for c in current_turn_calls(state, mutation.name)
                     if c["id"] == mutation.tool_call_id), None)
        mode = call["args"].get("mode") if call else None
        artifact = mutation.artifact
        prepared_stage = isinstance(artifact, dict) and artifact.get("stage") == "prepared"
        if mode == "prepare" or prepared_stage:
            if not is_prepared_mutation(mutation):
                result = parse_tool_result(mutation)
                return final_response((result or {}).get("message") or "Không thể lưu thông tin yêu cầu. Vui lòng kiểm tra lại.")
            if mutation.name == "cancel_order" and last_message is mutation:
                draft_cancel = business_state["order_cancel"]
                if (_cancel_target_confirmed(state, draft_cancel)
                        and set(draft_cancel) in ({"order_id"}, {"order_code"})
                        and parse_tool_result(mutation).get("data") == draft_cancel
                        and not any(c["args"].get("mode") == "execute" for c in current_turn_calls(state, "cancel_order"))):
                    return _dispatch("cancel_order", {"mode": "execute"}, "CANCEL HITL")
            if mutation.name == "add_cart_item":
                if last_message is not mutation:
                    return final_response("Thông tin đã được lưu, nhưng chưa thêm sản phẩm vào giỏ hàng.")
                return continue_prepared_cart_add(state, mutation)
        else:
            # Giống Profile Agent: execute xong thì trả kết quả và dừng.
            return handle_mutation_result(mutation)

    tool_rounds = sum(1 for m in current_turn_messages(state) if isinstance(m, AIMessage) and m.tool_calls)
    if tool_rounds >= MAX_TOOL_ROUNDS:
        return final_response("Chưa thể hoàn tất yêu cầu. Vui lòng kiểm tra lại thông tin và tiếp tục.")

    seed = _seed_product_call(state)
    if seed:
        _log_tool_calls("INITIAL ORDER PREPARE", [seed])
        return {"messages": [tool_response([seed])]}

    draft = business_state["order_create"]
    if mutation is None or mutation.name == "create_order":
        continued = _continue_order(state, draft)
        if continued is not None:
            return continued
    prompt = (SHOPPING_AGENT_PROMPT + "\n\n# SUPERVISOR TASK\n" + state.get("task", "")
              + "\n\n# BUSINESS STATE\n" + json.dumps(business_state, ensure_ascii=False)
              + "\nState là bản nháp, không phải dữ liệu Backend hoặc kết quả thực thi.")
    if draft:
        issues = order_draft_issues(draft)
        prompt += "\n\n# ORDER DRAFT STATUS\n" + (
            "Còn thiếu/không hợp lệ: " + ", ".join(issues) if issues else "Các trường đã đủ; vẫn phải xác minh nghiệp vụ trước execute."
        )
    if _order_turn(state):
        prompt += ("\n\n# CURRENT ORDER TURN\nNếu khách vừa cung cấp lựa chọn mới, gọi "
                   "create_order(mode=prepare, ...) trước khi hỏi tiếp. "
                   "Chưa chọn biến thể/số lượng/chi nhánh/coupon vẫn lưu phần đã biết. "
                   "Không dùng quantity=1 nếu khách chưa chọn. Không suy ra từ nội dung AI. "
                   "Khi chỉ mới chọn dung lượng/màu, lưu SKU, bỏ quantity chưa biết. "
                   "Không tự chọn branchId, couponId, paymentMethod. Graph tự tiếp tục HITL khi đủ dữ liệu.")

    feedback = ""
    for attempt in range(MAX_ORDER_REPAIR_RETRIES + 1):
        response = await llm_with_tools.ainvoke([SystemMessage(content=prompt + feedback), *state["messages"]])
        response.name = "shopping_agent"
        calls = list(response.tool_calls)
        _log_tool_calls("LLM TOOL CALLS", calls)

        if not calls:
            if response.invalid_tool_calls:
                if attempt < MAX_ORDER_REPAIR_RETRIES:
                    feedback = "\n\nLời gọi Tool sai định dạng. Chỉ truyền đúng các tham số đã biết, hoặc hỏi khách nếu chưa xác định."
                    continue
                return final_response("Không thể xử lý yêu cầu. Vui lòng thử lại.")
            # Không có Reviewer. Chỉ cho chính LLM một cơ hội sửa nếu đang đặt hàng
            # và chưa gọi prepare trong lượt; không buộc lưu dữ liệu khi chưa có gì mới.
            if _order_turn(state) and not _current_prepares(state) and attempt == 0:
                feedback = ("\n\n# GRAPH FEEDBACK\nTrước khi trả lời, kiểm tra thông tin MỚI của khách trong lượt này. "
                            "Nếu đã xác định sản phẩm, SKU, số lượng, nhận hàng, thanh toán hoặc coupon mà State chưa lưu, "
                            "hãy thực sự gọi create_order(mode=prepare) chỉ với dữ liệu đã xác minh. "
                            "Không mặc định số lượng. Nếu không có dữ liệu mới hợp lệ, trả lời/hỏi khách bình thường.")
                continue
            return _final_order_question(state, response)

        if response.invalid_tool_calls:
            if attempt < MAX_ORDER_REPAIR_RETRIES:
                feedback = "\n\nCó lời gọi Tool không hợp lệ; sửa lời gọi, không trộn lẫn lời gọi hợp lệ và lỗi."
                continue
            return final_response("Không thể xử lý yêu cầu. Vui lòng thử lại.")

        if any(c["name"] not in {tool.name for tool in tools} for c in calls):
            if attempt < MAX_ORDER_REPAIR_RETRIES:
                feedback = "\n\nChỉ sử dụng Tool đã được đăng ký. Tạo đơn dùng create_order với mode prepare/execute."
                continue
            return final_response("Không thể xử lý yêu cầu. Vui lòng thử lại.")
        reads = [c for c in calls if c["name"] not in MUTATION_TOOLS]
        mutations = [c for c in calls if c["name"] in MUTATION_TOOLS]
        if len(mutations) > 1:
            # Chuẩn như Profile Agent: một mutation mỗi batch; không chạy prepare/execute song song.
            if attempt < MAX_ORDER_REPAIR_RETRIES:
                feedback = "\n\nMỗi batch chỉ gọi một Tool thay đổi dữ liệu. Prepare và execute phải riêng; không thực thi nhiều nghiệp vụ."
                continue
            return final_response("Vui lòng thực hiện từng thao tác đặt hàng hoặc giỏ hàng riêng.")

        if reads:
            # Đọc trước ghi như Profile Agent. Loại các read đã thực hiện để tránh vòng lặp.
            pending = []
            for call in reads:
                if not _same_read(state, call) and not any(c["name"] == call["name"] and c["args"] == call["args"] for c in pending):
                    pending.append(call)
            if pending:
                if pending != calls:
                    _log_tool_calls("DISPATCHED TOOL CALLS", pending)
                return {"messages": [tool_response(pending)]}
            if not mutations:
                if attempt < MAX_ORDER_REPAIR_RETRIES:
                    feedback = "\n\nTool đọc với tham số này đã gọi ở lượt hiện tại. Đọc ToolMessage đã có; lưu dữ liệu mới hoặc hỏi khách."
                    continue
                return final_response("Chưa thể hoàn tất tra cứu. Vui lòng kiểm tra lại lựa chọn của bạn.")

        call = mutations[0]
        if call["name"] == "create_order":
            try:
                call = normalize_order_call(call)
                if call["args"]["mode"] == "prepare":
                    previous = _current_prepares(state)
                    if len(previous) >= MAX_ORDER_PREPARES_PER_TURN:
                        return final_response("Chưa thể hoàn tất thông tin đặt hàng. Vui lòng tiếp tục ở lượt mới.")
                    if any(c["args"] == call["args"] for c in previous):
                        raise ValueError("Thông tin này đã lưu trong lượt; không lặp lại. Hỏi đúng phần còn thiếu.")
                else:
                    if not _order_continue_allowed(state):
                        raise ValueError("Chỉ thực thi khi khách đang yêu cầu hoàn tất đặt hàng.")
                    checked = prepare_create_order(state, call)
                    if isinstance(checked, str):
                        # Cho LLM sửa khi thiếu draft; lỗi tồn kho/báo giá thì dừng.
                        if order_draft_issues(draft):
                            raise ValueError(checked + ". Hỏi khách hoặc prepare thông tin hợp lệ còn thiếu.")
                        return final_response(checked)
                    _log_tool_calls("DISPATCHED TOOL CALLS", checked)
                    return {"messages": [tool_response(checked)]}
            except ValueError as exc:
                print("[SHOPPING AGENT] ORDER CALL BLOCKED:", str(exc))
                if attempt < MAX_ORDER_REPAIR_RETRIES:
                    feedback = "\n\n# GRAPH FEEDBACK\n" + str(exc) + " Không tự suy đoán dữ liệu."
                    continue
                return final_response("Thông tin đặt hàng chưa đầy đủ hoặc chưa hợp lệ. Vui lòng kiểm tra lại lựa chọn.")
        elif call["name"] == "cancel_order" and call["args"].get("mode") == "execute":
            # Một số model lặp lại ID đã prepare. Chỉ bỏ ID nếu nó khớp State,
            # không tự thay đổi đơn hàng cần hủy hoặc chấp nhận ID khác.
            args = call["args"]
            cancel_draft = business_state["order_cancel"]
            extra = {k: v for k, v in args.items() if k != "mode" and v is not None}
            if (not set(extra) - {"order_id", "order_code"} and all(
                k in cancel_draft and (same_id_argument(v, cancel_draft[k]) if k == "order_id" else v == cancel_draft[k])
                for k, v in extra.items()
            )):
                call = {**call, "args": {"mode": "execute"}}
            else:
                return final_response("Thông tin đơn cần hủy không khớp lựa chọn đã lưu.")
        # Không tự thử lại mutation đã gọi, kể cả prepare trùng.
        if any(c["args"] == call["args"] for c in current_turn_calls(state, call["name"])):
            if attempt < MAX_ORDER_REPAIR_RETRIES:
                feedback = "\n\nKhông gọi lại Tool ghi với cùng tham số. Đọc kết quả trước, bổ sung phần khác hoặc hỏi khách."
                continue
            return final_response("Chưa thể hoàn tất yêu cầu. Vui lòng kiểm tra lại thông tin.")
        _log_tool_calls("DISPATCHED TOOL CALLS", [call])
        return {"messages": [tool_response([call])]}

    return final_response("Chưa thể hoàn tất yêu cầu.")


# 9. Graph
builder = StateGraph(ShoppingAgentState, context_schema=AgentRuntimeContext)
builder.add_node("llm", llm_node)
builder.add_node("tools", ToolNode(tools))
builder.add_edge(START, "llm")
builder.add_conditional_edges("llm", tools_condition, {"tools": "tools", END: END})
builder.add_edge("tools", "llm")
shopping_agent = builder.compile()
