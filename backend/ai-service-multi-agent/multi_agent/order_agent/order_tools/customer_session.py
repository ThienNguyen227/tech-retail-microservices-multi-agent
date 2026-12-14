import json
import math
import re

from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, ValidationError
from langchain_core.tools import tool
from langchain_core.messages import HumanMessage, ToolMessage
from langgraph.prebuilt import ToolRuntime
from langgraph.types import Command, interrupt
from langgraph.errors import GraphBubbleUp

from ..order_service.customer_session import (
    calculate_final_price as calculate_final_price_api,
    create_order as create_order_api,
    get_order_list as get_order_list_api,
    get_order_detail as get_order_detail_api,
    cancel_order as cancel_order_api,
)


# ==================== ERROR RESPONSE ====================
def _error_response(
    message: str,
    status_code: int | None = None,
    outcome_unknown: bool = False,
):
    return {
        "success": False,
        "data": None,
        "status_code": status_code,
        "message": message,
        "outcome_unknown": outcome_unknown,
    }


# ==================== INPUT SCHEMAS ====================
class CalculateFinalPriceItemInput(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
        str_strip_whitespace=True,
    )

    sku: str = Field(
        min_length=1,
        description="SKU chính xác của biến thể sản phẩm.",
    )

    quantity: int = Field(
        strict=True,
        ge=1,
        le=9007199254740991,
        description="Số lượng sản phẩm cần mua.",
    )


class OrderItemInput(CalculateFinalPriceItemInput):
    productName: str = Field(
        min_length=1,
        description="Tên sản phẩm từ Product Service.",
    )

    imageUrl: str | None = Field(
        default=None,
        description="Hình ảnh sản phẩm từ Product Service.",
    )


# ==================== GET LATEST PRICE RESULT ====================
def _get_latest_price_result(runtime):
    messages = runtime.state.get("messages", [])

    for message in reversed(messages):
        # Chỉ sử dụng báo giá trong lượt yêu cầu hiện tại.
        if isinstance(message, HumanMessage):
            break

        if (
            isinstance(message, ToolMessage)
            and message.name == "calculate_final_price"
        ):
            try:
                result = json.loads(message.content)
            except (ValueError, TypeError):
                return None

            if (
                isinstance(result, dict)
                and result.get("success") is True
                and isinstance(result.get("data"), dict)
            ):
                return result["data"]

            return None

    return None


# ==================== 1. CALCULATE FINAL PRICE TOOL ====================
@tool
async def calculate_final_price(
    items: list[CalculateFinalPriceItemInput],
    runtime: ToolRuntime[dict[str, str]],
    coupon_id: int | None = None,
):
    """
    Tính giá cuối cùng của danh sách sản phẩm thông qua Order Service.

    WHEN TO USE:
    - Khi khách hàng muốn xem tổng giá sản phẩm.
    - Khi khách hàng thay đổi SKU, số lượng hoặc coupon.
    - Trước khi thực hiện đặt hàng.

    PARAMETERS:
    - items: Danh sách sản phẩm gồm sku và quantity.
    - coupon_id: ID coupon khách hàng đã lựa chọn; None nếu không sử dụng.

    BEHAVIOR:
    - Lấy giá mới nhất từ Backend.
    - Tính khuyến mãi trực tiếp và giảm giá coupon.
    - Không yêu cầu khách hàng xác nhận.

    RETURNS:
    - products: Giá và khuyến mãi của từng sản phẩm.
    - originalSubtotal: Tổng tiền trước giảm giá.
    - subtotal: Tổng tiền sau khuyến mãi trực tiếp.
    - couponDiscountAmount: Tổng giảm giá coupon.
    - discountAmount: Tổng số tiền được giảm.
    - totalAmount: Tổng tiền sau giảm giá, chưa gồm phí vận chuyển.
    - couponApplied: Trạng thái áp dụng coupon.

    RESTRICTIONS:
    - SKU phải được Product Service xác nhận.
    - Không tự tạo SKU, giá hoặc coupon.
    - Không tự lựa chọn coupon thay khách hàng.
    - Không tạo đơn hàng nếu chưa tính giá thành công.
    """

    # 1. GET RUNTIME CONTEXT
    context = runtime.context or {}
    user_id = context.get("user_id")
    access_token = context.get("access_token")

    # 2. VALIDATE AUTHENTICATION
    if not isinstance(user_id, str) or not user_id.strip():
        return _error_response("Không xác định được tài khoản.", 401)

    if not isinstance(access_token, str) or not access_token.strip():
        return _error_response("Access Token không hợp lệ.", 401)

    # 3. VALIDATE ITEMS
    if not 1 <= len(items) <= 100:
        return _error_response(
            "Danh sách sản phẩm phải có từ 1 đến 100 phần tử.",
            400,
        )

    if len({item.sku for item in items}) != len(items):
        return _error_response(
            "SKU bị trùng. Vui lòng gộp số lượng của cùng SKU.",
            400,
        )

    # 4. VALIDATE COUPON
    if coupon_id is not None and not 1 <= coupon_id <= 9007199254740991:
        return _error_response("Coupon ID không hợp lệ.", 400)

    # 5. BUILD PAYLOAD
    items_payload = [item.model_dump() for item in items]

    # 6. CALL CALCULATE FINAL PRICE API
    print("[ORDER TOOL] CALCULATE FINAL PRICE")

    result = await calculate_final_price_api(
        access_token=access_token.strip(),
        items=items_payload,
        coupon_id=coupon_id,
    )

    # 7. HANDLE API ERROR
    if result["success"] is not True:
        print("[ORDER TOOL] CALCULATE FAILED")
        return result

    data = result["data"]

    if data["notFoundSkus"]:
        return {
            **result,
            "success": False,
            "message": "Một số SKU không tồn tại trong Product Service.",
        }

    # 8. VERIFY CALCULATED ITEMS
    expected_items = {
        item.sku: item.quantity for item in items
    }

    products = data["products"]

    calculated_items = {
        product.get("sku"): product.get("quantity")
        for product in products
        if isinstance(product, dict)
    }

    if (
        len(products) != len(expected_items)
        or calculated_items != expected_items
    ):
        return _error_response(
            "Kết quả tính giá không khớp danh sách sản phẩm.",
            502,
        )

    total_amount = data["totalAmount"]

    if not math.isfinite(total_amount) or total_amount < 0:
        return _error_response("Tổng tiền không hợp lệ.", 502)

    # 9. RETURN RESPONSE
    print("[ORDER TOOL] CALCULATE SUCCESS")

    return result


# ==================== 2. CREATE ORDER TOOL ====================
async def _execute_create_order(
    fulfillmentType: Literal["HOME_DELIVERY", "STORE_PICKUP"],
    branchId: int,
    recipientName: str,
    recipientPhone: str,
    addressLine: str,
    ward: str,
    province: str,
    items: list[OrderItemInput],
    paymentMethod: Literal["COD", "MOMO", "VNPAY"],
    runtime: ToolRuntime[dict[str, str]],
    couponId: int | None = None,
):
    """
    Tạo đơn hàng cho khách hàng đang đăng nhập.

    WHEN TO USE:
    - Khi khách hàng muốn đặt hàng.
    - Khi đã xác định đầy đủ sản phẩm, số lượng, chi nhánh,
      địa chỉ nhận hàng và phương thức thanh toán.
    - Khi đã gọi calculate_final_price thành công.

    PARAMETERS:
    - fulfillmentType: HOME_DELIVERY hoặc STORE_PICKUP.
    - branchId: ID chi nhánh hoặc kho xử lý đơn hàng.
    - recipientName: Họ tên người nhận.
    - recipientPhone: Số điện thoại người nhận.
    - addressLine: Địa chỉ chi tiết.
    - ward: Phường hoặc xã.
    - province: Tỉnh hoặc thành phố.
    - items: Danh sách sản phẩm gồm SKU, tên, hình ảnh và số lượng.
    - paymentMethod: COD, MOMO hoặc VNPAY.
    - couponId: ID coupon đã chọn; None nếu không sử dụng.

    BEHAVIOR:
    - Kiểm tra thông tin đơn hàng.
    - Lấy báo giá từ kết quả calculate_final_price.
    - Tạm dừng bằng Human-in-the-Loop để khách hàng xác nhận.
    - Chỉ gọi API tạo đơn khi khách hàng đồng ý.
    - Backend tự tính lại giá và kiểm tra tồn kho.

    RETURNS:
    - success: Trạng thái tạo đơn hàng.
    - data: Thông tin đơn hàng.
    - status_code: Mã trạng thái HTTP.
    - message: Thông báo kết quả.
    - cancelled: Khách hàng đã hủy thao tác.
    - outcome_unknown: Chưa xác định được kết quả tạo đơn.

    RESTRICTIONS:
    - Không tự tạo SKU, Branch ID hoặc Coupon ID.
    - Không tự lựa chọn chi nhánh, địa chỉ hay phương thức thanh toán.
    - Không tự tính hoặc truyền giá do LLM tạo ra.
    - Không hỏi xác nhận trước khi gọi Tool vì đã có HITL.
    - Không tự động tạo lại đơn hàng khi gặp lỗi.
    - Nếu Backend trả về 409, phải báo giá lại và xác nhận lại.
    """

    # 1. GET RUNTIME CONTEXT
    context = runtime.context or {}
    user_id = context.get("user_id")
    access_token = context.get("access_token")

    # 2. VALIDATE AUTHENTICATION
    if not isinstance(user_id, str) or not user_id.strip():
        return _error_response("Không xác định được tài khoản.", 401)

    if not isinstance(access_token, str) or not access_token.strip():
        return _error_response("Access Token không hợp lệ.", 401)

    user_id = user_id.strip()
    access_token = access_token.strip()

    # 3. VALIDATE BRANCH
    if not 1 <= branchId <= 9007199254740991:
        return _error_response("Chi nhánh hoặc kho không hợp lệ.", 400)

    # 4. VALIDATE RECIPIENT INFORMATION
    recipientName = recipientName.strip()
    recipientPhone = recipientPhone.strip()

    if not recipientName:
        return _error_response("Thiếu họ tên người nhận.", 400)

    if not re.fullmatch(r"[0-9]{10,11}", recipientPhone):
        return _error_response("Số điện thoại người nhận không hợp lệ.", 400)

    # 5. VALIDATE ADDRESS
    addressLine = addressLine.strip()
    ward = ward.strip()
    province = province.strip()

    if not all([addressLine, ward, province]):
        return _error_response("Thông tin địa chỉ chưa đầy đủ.", 400)

    # 6. VALIDATE ORDER ITEMS
    if not 1 <= len(items) <= 100:
        return _error_response(
            "Danh sách sản phẩm phải có từ 1 đến 100 phần tử.",
            400,
        )

    if len({item.sku for item in items}) != len(items):
        return _error_response("Danh sách sản phẩm có SKU bị trùng.", 400)

    if couponId is not None and not 1 <= couponId <= 9007199254740991:
        return _error_response("Coupon ID không hợp lệ.", 400)

    # 7. GET LATEST PRICE RESULT
    price_result = _get_latest_price_result(runtime)

    if price_result is None:
        print("[ORDER TOOL] CREATE FAILED")
        print("[REASON] Không tìm thấy báo giá trong lượt hiện tại")

        return _error_response(
            "Phải gọi calculate_final_price trước khi tạo đơn hàng.",
            400,
        )

    # 8. VERIFY ITEMS AND PRICE
    expected_items = {
        item.sku: item.quantity for item in items
    }

    products = price_result.get("products")

    if not isinstance(products, list):
        return _error_response("Dữ liệu báo giá không hợp lệ.", 502)

    calculated_items = {
        product.get("sku"): product.get("quantity")
        for product in products
        if isinstance(product, dict)
    }

    if (
        len(products) != len(expected_items)
        or expected_items != calculated_items
        or price_result.get("notFoundSkus") != []
    ):
        return _error_response(
            "Sản phẩm hoặc số lượng đã thay đổi. Cần tính lại giá.",
            400,
        )

    # 9. VERIFY COUPON
    if price_result.get("couponId") != couponId:
        return _error_response(
            "Coupon đã thay đổi. Cần tính lại giá.",
            400,
        )

    if couponId is not None and price_result.get("couponApplied") is not True:
        return _error_response(
            "Coupon chưa được áp dụng thành công.",
            400,
        )

    # 10. VERIFY TOTAL AMOUNT
    expected_total = price_result.get("totalAmount")

    if (
        isinstance(expected_total, bool)
        or not isinstance(expected_total, (int, float))
        or not math.isfinite(expected_total)
        or expected_total < 0
    ):
        return _error_response("Tổng tiền đơn hàng không hợp lệ.", 502)

    # 11. BUILD ORDER PAYLOAD
    payload = {
        "fulfillmentType": fulfillmentType,
        "branchId": branchId,
        "recipientName": recipientName,
        "recipientPhone": recipientPhone,
        "addressLine": addressLine,
        "ward": ward,
        "province": province,
        "items": [
            item.model_dump(exclude_none=True)
            for item in items
        ],
        "couponId": couponId,
        "paymentMethod": paymentMethod,
        "expectedTotalAmount": expected_total,
    }

    # 12. HUMAN-IN-THE-LOOP
    print("[ORDER TOOL] WAITING FOR APPROVAL")

    approved = interrupt({
        "action": "create_order",
        "message": "Bạn có xác nhận đặt đơn hàng này không?",
        "data": {
            **payload,
            "subtotal": price_result.get("subtotal"),
            "originalSubtotal": price_result.get("originalSubtotal"),
            "discountAmount": price_result.get("discountAmount"),
            "couponDiscountAmount": price_result.get("couponDiscountAmount"),
            "shippingFee": 0,
            "totalAmount": expected_total,
            "calculatedProducts": products,
        },
    })

    if approved is not True:
        print("[ORDER TOOL] CREATE CANCELLED")

        return {
            "success": False,
            "data": None,
            "status_code": None,
            "message": "Khách hàng đã hủy yêu cầu đặt hàng.",
            "outcome_unknown": False,
            "cancelled": True,
        }

    # 13. CALL CREATE ORDER API
    print("[ORDER TOOL] CREATE APPROVED")
    print("[ORDER TOOL] POST order")

    result = await create_order_api(
        access_token=access_token,
        order_data=payload,
    )

    # 14. HANDLE API ERROR
    if result["success"] is not True:
        print("[ORDER TOOL] CREATE FAILED:", result["status_code"])
        return result

    # 15. VERIFY ORDER OWNERSHIP
    order = result["data"]

    if str(order.get("order_user_id")) != user_id:
        return _error_response(
            "Không thể xác minh tài khoản của đơn hàng vừa tạo.",
            502,
            True,
        )

    # 16. VERIFY ORDER TOTAL
    try:
        actual_total = float(order["order_total_amount"])
    except (KeyError, ValueError, TypeError, OverflowError):
        return _error_response(
            "Chưa xác minh được tổng tiền đơn hàng vừa tạo.",
            502,
            True,
        )

    if actual_total != expected_total:
        return _error_response(
            "Tổng tiền đơn hàng không khớp với báo giá đã xác nhận.",
            502,
            True,
        )

    # 17. RETURN RESPONSE
    print("[ORDER TOOL] CREATE VERIFIED SUCCESS")

    return {
        "success": True,
        "data": order,
        "status_code": result["status_code"],
        "message": "Đặt hàng thành công.",
        "outcome_unknown": False,
    }

# ==================== ORDER INFORMATION HELPERS ====================
def _get_order_auth(runtime: ToolRuntime[dict[str, str]]):
    context = runtime.context or {}
    user_id = context.get("user_id")
    access_token = context.get("access_token")
    if (
        not isinstance(user_id, str)
        or not re.fullmatch(r"[0-9]{1,10}", user_id.strip())
        or not 1 <= int(user_id.strip()) <= 2147483647
    ):
        return None, None, _error_response("Không xác định được tài khoản.", 401)
    if not isinstance(access_token, str) or not access_token.strip():
        return None, None, _error_response("Access Token không hợp lệ.", 401)
    return int(user_id.strip()), access_token.strip(), None


def _validate_order_identifier(order_id, order_code):
    if (order_id is None) == (order_code is None):
        return None, None, _error_response("Chỉ cung cấp order_id hoặc order_code.", 400)
    if order_id is not None and (
        type(order_id) is not int or not 1 <= order_id <= 2147483647
    ):
        return None, None, _error_response("Order ID không hợp lệ.", 400)
    if order_code is not None:
        if not isinstance(order_code, str) or not 1 <= len(order_code.strip()) <= 200:
            return None, None, _error_response("Mã đơn hàng không hợp lệ.", 400)
        order_code = order_code.strip()
    return order_id, order_code, None


# ==================== 3. GET ORDER LIST TOOL ====================
@tool
async def get_order_list(runtime: ToolRuntime[dict[str, str]]):
    """Tra cứu danh sách đơn hàng của khách hàng đang đăng nhập.

    Dùng khi khách hàng muốn xem lịch sử đơn hàng hoặc cần xác định đơn hàng
    cụ thể trước khi tra cứu chi tiết hay hủy. Kết quả gồm total và orders,
    sắp xếp mới nhất trước. Không yêu cầu user_id, access_token hoặc xác nhận.
    Không tự lựa chọn đơn hàng khi có nhiều đơn phù hợp yêu cầu hủy.
    Không xem danh sách rỗng là lỗi và không xem lỗi API là danh sách rỗng.
    """
    user_id, access_token, error = _get_order_auth(runtime)
    if error is not None:
        return error

    print("[ORDER TOOL] GET ORDER LIST")
    result = await get_order_list_api(access_token=access_token)
    if result["success"] is not True:
        return result
    if any(order["order_user_id"] != user_id for order in result["data"]["orders"]):
        return _error_response("Không thể xác minh quyền sở hữu đơn hàng.", 502)
    print("[ORDER TOOL] GET ORDER LIST SUCCESS:", result["data"]["total"])
    return result


# ==================== 4. GET ORDER DETAIL TOOL ====================
@tool
async def get_order_detail(
    runtime: ToolRuntime[dict[str, str]],
    order_id: int | None = None,
    order_code: str | None = None,
):
    """Tra cứu chi tiết một đơn hàng thuộc khách hàng đang đăng nhập.

    PARAMETERS:
    - order_id: ID nội bộ kiểu số, lấy từ kết quả Tool hoặc khách hàng chỉ rõ.
    - order_code: Mã đơn hàng chính xác khách hàng cung cấp hoặc Tool trả về.
    Chỉ truyền một trong hai tham số, không tự tạo ID hoặc mã đơn hàng.
    Kết quả chứa thông tin đơn hàng, sản phẩm, tổng tiền và các ID trạng thái.
    Trạng thái xử lý 1: chờ xác nhận; 8: đã hủy.
    Không suy đoán ý nghĩa các ID trạng thái khác nếu chưa có dữ liệu ánh xạ.
    Không yêu cầu HITL vì đây là thao tác chỉ đọc.
    """
    user_id, access_token, error = _get_order_auth(runtime)
    if error is not None:
        return error
    order_id, order_code, error = _validate_order_identifier(order_id, order_code)
    if error is not None:
        return error

    print("[ORDER TOOL] GET ORDER DETAIL")
    result = await get_order_detail_api(
        access_token=access_token, order_id=order_id, order_code=order_code,
    )
    if result["success"] is not True:
        return result
    if result["data"]["order_user_id"] != user_id:
        return _error_response("Không thể xác minh quyền sở hữu đơn hàng.", 502)
    print("[ORDER TOOL] GET ORDER DETAIL SUCCESS")
    return result


# ==================== 5. CANCEL ORDER TOOL ====================
async def _execute_cancel_order(
    runtime: ToolRuntime[dict[str, str]],
    order_id: int | None = None,
    order_code: str | None = None,
):
    """Hủy một đơn hàng của khách hàng đang đăng nhập thông qua HITL.

    Chỉ gọi khi khách hàng yêu cầu hủy và đã xác định chính xác một đơn hàng.
    Truyền order_id hoặc order_code, không truyền cả hai. Nếu chưa rõ đơn nào,
    dùng get_order_list và yêu cầu khách hàng lựa chọn, không tự chọn.
    Tool tự tra cứu chi tiết, xác minh quyền sở hữu và trạng thái chờ xác nhận.
    Chỉ đơn có trạng thái xử lý 1 mới được hủy; trạng thái 8 là đã hủy.
    Tool tự yêu cầu HITL; không hỏi xác nhận lần nữa bằng hội thoại.
    Chỉ gọi PATCH sau khi khách hàng xác nhận. Backend kiểm tra lại trạng thái.
    Không tự động gọi lại khi gặp lỗi, không khẳng định đã hoàn tiền hoặc
    đã khôi phục tồn kho chỉ dựa trên kết quả hủy đơn hàng.
    """
    user_id, access_token, error = _get_order_auth(runtime)
    if error is not None:
        return error
    order_id, order_code, error = _validate_order_identifier(order_id, order_code)
    if error is not None:
        return error

    # Đọc dữ liệu trước interrupt; không thực hiện thao tác ghi ở bước này.
    print("[ORDER TOOL] CHECK ORDER BEFORE CANCEL")
    detail = await get_order_detail_api(
        access_token=access_token, order_id=order_id, order_code=order_code,
    )
    if detail["success"] is not True:
        return detail
    order = detail["data"]
    if order["order_user_id"] != user_id:
        return _error_response("Không thể xác minh quyền sở hữu đơn hàng.", 502)

    status = order["order_order_processing_status_id"]
    if status == 8:
        return _error_response("Đơn hàng này đã được hủy trước đó.", 409)
    if status != 1:
        return _error_response("Chỉ có thể hủy đơn hàng đang chờ xác nhận.", 409)

    # Hủy theo ID đã xác minh từ Backend, không theo mã suy đoán.
    resolved_id = order["order_id"]
    resolved_code = order["order_code"]
    print("[ORDER TOOL] WAITING FOR CANCEL APPROVAL")
    approved = interrupt({
        "action": "cancel_order",
        "message": f"Bạn có xác nhận hủy đơn hàng {resolved_code} không?",
        "data": {
            "order_id": resolved_id,
            "order_code": resolved_code,
            "order_total_amount": order.get("order_total_amount"),
        },
    })

    if approved is not True:
        return {
            **_error_response("Bạn đã từ chối thao tác hủy đơn hàng."),
            "cancelled": True,
        }

    print("[ORDER TOOL] CANCEL APPROVED")
    result = await cancel_order_api(access_token=access_token, order_id=resolved_id)
    if result["success"] is not True:
        print("[ORDER TOOL] CANCEL FAILED:", result.get("status_code"))
        return result

    cancelled = result["data"]
    if (
        cancelled["order_user_id"] != user_id
        or cancelled["order_code"] != resolved_code
    ):
        return _error_response("Chưa xác minh được đơn hàng vừa hủy.", 502, True)

    print("[ORDER TOOL] CANCEL VERIFIED SUCCESS")
    return result


# ==================== BUSINESS STATE HELPERS ====================
ORDER_CREATE_FIELDS = (
    "fulfillmentType", "branchId", "recipientName", "recipientPhone",
    "addressLine", "ward", "province", "items", "paymentMethod", "couponId",
)


class OrderItemDraftInput(BaseModel):
    """Cho phép lưu từng phần của một sản phẩm dự kiến đặt mua."""
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    sku: str | None = Field(default=None, min_length=1)
    productName: str | None = Field(default=None, min_length=1)
    imageUrl: str | None = None
    quantity: int | None = Field(default=None, strict=True, ge=1, le=9007199254740991)


def _order_state_response(runtime, name, state_key, result, *, stage="finished", draft=None):
    update = {
        "messages": [ToolMessage(
            name=name,
            tool_call_id=runtime.tool_call_id,
            content=json.dumps(result, ensure_ascii=False, default=str),
            artifact={"stage": stage, "result": result},
        )]
    }
    if draft is not None:
        update[state_key] = dict(draft)
    return Command(update=update)


def _validate_create_draft(draft):
    if set(draft) - set(ORDER_CREATE_FIELDS):
        return _error_response("Bản nháp chứa trường không hợp lệ.", 400)
    if "fulfillmentType" in draft and draft["fulfillmentType"] not in ("HOME_DELIVERY", "STORE_PICKUP"):
        return _error_response("Hình thức nhận hàng không hợp lệ.", 400)
    if "paymentMethod" in draft and draft["paymentMethod"] not in ("COD", "MOMO", "VNPAY"):
        return _error_response("Phương thức thanh toán không hợp lệ.", 400)
    if "branchId" in draft and (type(draft["branchId"]) is not int or not 1 <= draft["branchId"] <= 9007199254740991):
        return _error_response("Chi nhánh hoặc kho không hợp lệ.", 400)
    if draft.get("fulfillmentType") == "HOME_DELIVERY" and "branchId" in draft and draft["branchId"] != 10:
        return _error_response("Giao tận nơi sử dụng kho branchId=10.", 400)
    for key in ("recipientName", "recipientPhone", "addressLine", "ward", "province"):
        if key in draft and (not isinstance(draft[key], str) or not draft[key].strip()):
            return _error_response(f"Thông tin {key} không hợp lệ.", 400)
    if "recipientPhone" in draft and not re.fullmatch(r"[0-9]{10,11}", draft["recipientPhone"]):
        return _error_response("Số điện thoại người nhận không hợp lệ.", 400)
    coupon = draft.get("couponId")
    if coupon is not None and (type(coupon) is not int or not 1 <= coupon <= 9007199254740991):
        return _error_response("Coupon ID không hợp lệ.", 400)
    if "items" in draft:
        items = draft["items"]
        if not isinstance(items, list) or not 1 <= len(items) <= 100:
            return _error_response("Danh sách sản phẩm phải có từ 1 đến 100 phần tử.", 400)
        try:
            parsed = [OrderItemDraftInput.model_validate(item) for item in items]
        except ValidationError:
            return _error_response("Thông tin sản phẩm dự kiến không hợp lệ.", 400)
        skus = [item.sku for item in parsed if item.sku is not None]
        if len(skus) != len(set(skus)):
            return _error_response("Danh sách sản phẩm có SKU bị trùng.", 400)
    return None


def _missing_create_fields(draft):
    missing = [key for key in ORDER_CREATE_FIELDS if key not in draft]
    for index, item in enumerate(draft.get("items", [])):
        for key in ("sku", "productName", "quantity"):
            if item.get(key) is None:
                missing.append(f"items[{index}].{key}")
    return missing


def _prepared_order_response(draft, missing):
    return {
        "success": True,
        "data": draft,
        "missing_fields": missing,
        "status_code": None,
        "message": "Đã lưu thông tin dự kiến. Chưa thay đổi dữ liệu đơn hàng.",
        "outcome_unknown": False,
    }


def _get_verified_product_metadata(runtime, sku: str):
    """Lấy tên và ảnh theo đúng SKU từ kết quả get_product_variants đã có."""
    # Đọc cả các lượt trước của cùng hội thoại, không dừng ở HumanMessage.
    for message in reversed(runtime.state.get("messages", [])):
        if (
            not isinstance(message, ToolMessage)
            or message.name != "get_product_variants"
            or getattr(message, "status", None) == "error"
        ):
            continue
        try:
            result = json.loads(message.content)
        except (TypeError, ValueError):
            continue
        if not isinstance(result, dict) or result.get("success") is not True:
            continue
        data = result.get("data")
        if not isinstance(data, dict) or not isinstance(data.get("products"), list):
            continue

        matches = []
        for product in data["products"]:
            if not isinstance(product, dict) or not isinstance(product.get("variants"), list):
                continue
            for variant in product["variants"]:
                if isinstance(variant, dict) and variant.get("sku") == sku:
                    matches.append((product, variant))

        if not matches:
            continue
        # Không chọn tùy ý nếu dữ liệu trả về có nhiều biến thể trùng SKU.
        if len(matches) != 1:
            return None
        product, variant = matches[0]
        name = product.get("productName")
        if not isinstance(name, str) or not name.strip():
            return None
        metadata = {"productName": name.strip()}
        image = variant.get("imageUrl")
        if isinstance(image, str) and image.strip():
            metadata["imageUrl"] = image.strip()
        return metadata
    return None


def _enrich_order_items(runtime, items):
    """Bổ sung metadata từ Tool, không tự tạo SKU hay số lượng."""
    enriched = []
    for item in items:
        item = dict(item)
        sku = item.get("sku")
        if sku:
            metadata = _get_verified_product_metadata(runtime, sku)
            # Khi đã có SKU, không tin tên/ảnh do LLM tự điền hoặc của SKU cũ.
            item.pop("productName", None)
            item.pop("imageUrl", None)
            if metadata is not None:
                item.update(metadata)
            else:
                print("[ORDER TOOL] PRODUCT METADATA NOT VERIFIED:", sku)
                # Thiếu productName sẽ được missing_fields báo và Graph chặn.
        enriched.append(item)
    return enriched


# ==================== PUBLIC PREPARE ORDER TOOL ====================
@tool
async def prepare_order(
    runtime: ToolRuntime[dict[str, str]],
    fulfillmentType: Literal["HOME_DELIVERY", "STORE_PICKUP"] | None = None,
    branchId: int | None = None,
    recipientName: str | None = None,
    recipientPhone: str | None = None,
    addressLine: str | None = None,
    ward: str | None = None,
    province: str | None = None,
    items: list[OrderItemDraftInput] | None = None,
    paymentMethod: Literal["COD", "MOMO", "VNPAY"] | None = None,
    couponId: int | None = None,
    without_coupon: bool = False,
):
    """Lưu bản nháp đặt hàng vào order_create, kể cả khi chưa đủ thông tin.

    Gọi khi có thông tin đặt hàng mới đã xác định, trước khi hỏi phần còn thiếu.
    Chỉ truyền trường mới hoặc thay đổi; các trường không truyền được giữ nguyên.
    Nếu truyền items, gửi toàn bộ danh sách dự kiến (kể cả item cần giữ), không nối.
    Có thể lưu item chưa đủ trường. Với SKU đã chọn, chỉ cần truyền SKU và
    số lượng đã xác định. Tool tự lấy productName và imageUrl từ kết quả
    get_product_variants đã có theo SKU, kể cả ở lượt trước. Nếu không tìm
    thấy dữ liệu đã xác minh, tra cứu lại trước khi tạo đơn.
    Không mặc định số lượng đặt mua, không tự chọn chi nhánh, thanh toán, coupon.
    couponId là ID khách chọn; without_coupon=True khi khách chọn không dùng.
    Không truyền cả hai. Chưa chọn coupon thì không truyền trường nào.
    HOME_DELIVERY dùng branchId=10; STORE_PICKUP dùng chi nhánh đã xác minh.
    Khi đổi hình thức nhận hoặc chi nhánh nhận, phải xác định lại địa chỉ.
    Trả về bản nháp và missing_fields. Không gọi API ghi, không HITL, không tạo đơn.
    """
    def respond(result, *, stage="finished", draft=None):
        return _order_state_response(runtime, "prepare_order", "order_create", result,
                                     stage=stage, draft=draft)

    context = runtime.context or {}
    user_id = context.get("user_id")
    access_token = context.get("access_token")
    if not isinstance(user_id, str) or not user_id.strip():
        return respond(_error_response("Không xác định được tài khoản.", 401))
    if not isinstance(access_token, str) or not access_token.strip():
        return respond(_error_response("Access Token không hợp lệ.", 401))

    draft = dict(runtime.state.get("order_create") or {})
    changes = {key: value.strip() if isinstance(value, str) else value
               for key, value in {
                   "fulfillmentType": fulfillmentType, "branchId": branchId,
                   "recipientName": recipientName, "recipientPhone": recipientPhone,
                   "addressLine": addressLine, "ward": ward, "province": province,
                   "paymentMethod": paymentMethod, "couponId": couponId,
               }.items() if value is not None}
    if items is not None:
        changes["items"] = [item.model_dump(exclude_none=True) for item in items]
    if without_coupon:
        if couponId is not None:
            return respond(_error_response("Không thể vừa chọn coupon vừa không dùng coupon.", 400))
        changes["couponId"] = None

    if not changes:
        return respond(_error_response("Chưa cung cấp thông tin cần lưu.", 400))

    # Không dùng lại địa chỉ/kho cũ khi hình thức nhận hàng thay đổi.
    if ("fulfillmentType" in changes
            and changes["fulfillmentType"] != draft.get("fulfillmentType")):
        for key in ("branchId", "addressLine", "ward", "province"):
            draft.pop(key, None)
    effective_type = changes.get("fulfillmentType", draft.get("fulfillmentType"))
    if ("branchId" in changes and changes["branchId"] != draft.get("branchId")
            and effective_type != "HOME_DELIVERY"):
        for key in ("addressLine", "ward", "province"):
            draft.pop(key, None)

    draft.update(changes)
    if draft.get("fulfillmentType") == "HOME_DELIVERY":
        draft.setdefault("branchId", 10)
    error = _validate_create_draft(draft)
    if error is not None:
        return respond(error)

    # Bổ sung cả item mới lẫn item đang lưu từ lượt trước.
    if "items" in draft:
        draft["items"] = _enrich_order_items(runtime, draft["items"])

    return respond(_prepared_order_response(draft, _missing_create_fields(draft)),
                   stage="prepared", draft=draft)


# ==================== PUBLIC CREATE ORDER TOOL ====================
@tool
async def create_order(runtime: ToolRuntime[dict[str, str]]):
    """Tạo đơn hàng từ bản nháp order_create đã được lưu bằng prepare_order.

    Không nhận bất kỳ tham số nghiệp vụ nào. Không dùng để lưu thông tin mới.
    Chỉ gọi khi khách muốn đặt hàng và bản nháp đã đủ, đúng lựa chọn của khách.
    Trước khi gọi phải xác minh tồn kho, người nhận và báo giá phù hợp trong
    lượt hiện tại theo workflow. Thiếu dữ liệu thì dùng prepare_order trước.
    Tool kiểm tra bản nháp, báo giá, thực hiện HITL, gọi API và xác minh kết quả.
    Không tự xác nhận, không tự động thử lại khi lỗi hoặc khách từ chối.
    """
    def respond(result, *, stage="finished", draft=None):
        return _order_state_response(runtime, "create_order", "order_create", result,
                                     stage=stage, draft=draft)

    context = runtime.context or {}
    user_id = context.get("user_id")
    access_token = context.get("access_token")
    if not isinstance(user_id, str) or not user_id.strip():
        return respond(_error_response("Không xác định được tài khoản.", 401))
    if not isinstance(access_token, str) or not access_token.strip():
        return respond(_error_response("Access Token không hợp lệ.", 401))

    draft = dict(runtime.state.get("order_create") or {})
    error = _validate_create_draft(draft)
    if error is not None:
        return respond(error)
    missing = _missing_create_fields(draft)
    if missing:
        return respond({**_error_response("Thông tin đặt hàng chưa đầy đủ.", 400),
                        "missing_fields": missing})
    try:
        payload = dict(draft)
        payload["items"] = [OrderItemInput.model_validate(item) for item in draft["items"]]
    except ValidationError:
        return respond(_error_response("Thông tin sản phẩm đặt hàng không hợp lệ.", 400))

    try:
        result = await _execute_create_order(runtime=runtime, **payload)
    except GraphBubbleUp:
        raise
    except Exception as exc:
        print("[ORDER TOOL] CREATE EXECUTION ERROR", type(exc).__name__)
        return respond(_error_response("Chưa xác minh được kết quả đặt hàng.", 502, True), draft={})
    return respond(result, draft=draft if result.get("cancelled") is True else {})


# ==================== PUBLIC CANCEL ORDER TOOL ====================
@tool
async def cancel_order(
    runtime: ToolRuntime[dict[str, str]],
    mode: Literal["prepare", "execute"],
    order_id: int | None = None,
    order_code: str | None = None,
):
    """Hủy đúng một đơn hàng theo Business State.

    prepare: lưu order_id hoặc order_code đã xác định, không truyền cả hai.
    Chỉ lưu bản nháp, chưa hủy đơn. Khi đổi định danh, thay thế định danh cũ.
    execute: chỉ truyền mode, tra cứu lại đơn, xác minh quyền sở hữu và trạng thái
    chờ xác nhận (1), HITL rồi gọi API. Không tự chọn đơn hoặc thử lại.
    """
    def respond(result, *, stage="finished", draft=None):
        return _order_state_response(runtime, "cancel_order", "order_cancel", result,
                                     stage=stage, draft=draft)

    _, _, error = _get_order_auth(runtime)
    if error is not None:
        return respond(error)
    draft = dict(runtime.state.get("order_cancel") or {})

    if mode == "prepare":
        order_id, order_code, error = _validate_order_identifier(order_id, order_code)
        if error is not None:
            return respond(error)
        draft = {"order_id": order_id} if order_id is not None else {"order_code": order_code}
        return respond(_prepared_order_response(draft, []), stage="prepared", draft=draft)

    if mode != "execute":
        return respond(_error_response("Chế độ thực hiện không hợp lệ.", 400))
    if order_id is not None or order_code is not None:
        supplied_id, supplied_code, error = _validate_order_identifier(
            order_id, order_code
        )

        if error is not None:
            return respond(error)

        if (
            supplied_id != draft.get("order_id")
            or supplied_code != draft.get("order_code")
        ):
            return respond(_error_response(
                "Thông tin đơn hàng không khớp với bản nháp.", 400
            ))
    if set(draft) - {"order_id", "order_code"}:
        return respond(_error_response("Bản nháp chứa trường không hợp lệ.", 400))
    order_id, order_code, error = _validate_order_identifier(draft.get("order_id"), draft.get("order_code"))
    if error is not None:
        return respond(error)

    try:
        result = await _execute_cancel_order(runtime=runtime, order_id=order_id, order_code=order_code)
    except GraphBubbleUp:
        raise
    except Exception as exc:
        print("[ORDER TOOL] CANCEL EXECUTION ERROR", type(exc).__name__)
        return respond(_error_response("Chưa xác minh được kết quả hủy đơn hàng.", 502, True), draft={})
    return respond(result, draft=draft if result.get("cancelled") is True else {})
