import json
import math
import re
import unicodedata

from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, ValidationError
from langchain_core.tools import tool
from langchain_core.messages import AIMessage, HumanMessage, ToolMessage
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
        or cancelled.get("order_order_processing_status_id") != 8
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
            content=json.dumps({**result, "stage": stage}, ensure_ascii=False, default=str),
            artifact={"stage": stage, "result": result},
        )]
    }
    if draft is not None:
        update[state_key] = dict(draft)
    return Command(update=update)


def _validate_create_draft(draft):
    if "coupon_requested" in draft and (draft["coupon_requested"] is not True or "couponId" in draft):
        return _error_response("Lựa chọn voucher chưa hợp lệ.", 400)
    if set(draft) - (set(ORDER_CREATE_FIELDS) | {"coupon_requested"}):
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
        if any(not (item.sku or item.productName) for item in parsed):
            return _error_response("Mỗi sản phẩm cần SKU hoặc tên đã xác minh.", 400)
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


# ==================== PREPARE HELPERS ====================
_NUMBER_WORDS = {"mot": 1, "hai": 2, "ba": 3, "bon": 4, "tu": 4,
                 "nam": 5, "sau": 6, "bay": 7, "tam": 8, "chin": 9, "muoi": 10}


def _plain_text(value):
    value = unicodedata.normalize("NFKD", value.casefold().replace("đ", "d"))
    return "".join(ch for ch in value if not unicodedata.combining(ch))


def _explicit_quantities(runtime):
    """Nhận số lượng rõ ràng trong HumanMessage hiện tại.

    Không dùng số thứ tự, 256GB, số chi nhánh, số coupon hoặc nội dung AI.
    Số đứng riêng chỉ được chấp nhận nếu câu hỏi trước đó chỉ hỏi số lượng.
    Đây là kiểm tra bảo thủ, không phải bộ phân tích mọi cách diễn đạt.
    """
    messages = runtime.state.get("messages", [])
    idx = next((i for i in range(len(messages) - 1, -1, -1)
                if isinstance(messages[i], HumanMessage)), None)
    if idx is None or not isinstance(messages[idx].content, str):
        return set()
    text = _plain_text(messages[idx].content)
    number = r"(?:[0-9]{1,16}|mot|hai|ba|bon|tu|nam|sau|bay|tam|chin|muoi)"
    patterns = (
        rf"\bso\s+luong\s*(?:la\s+|[:=]\s*)?({number})(?!\w|[.,][0-9])",
        rf"(?<![\w.,+-])({number})\s+(?:chiec|cai|may|san\s+pham|bo|cap)\b",
    )
    tokens = [match.group(1) for pattern in patterns for match in re.finditer(pattern, text)]
    if re.fullmatch(rf"\s*(?:(?:toi|minh|em)\s+)?(?:(?:mua|lay|dat)\s+)?{number}\s*[.!]?\s*", text):
        prior = next((m for m in reversed(messages[:idx])
                      if isinstance(m, AIMessage) and isinstance(m.content, str)
                      and m.content.strip() and not m.tool_calls), None)
        question = _plain_text(prior.content) if prior else ""
        if (re.search(r"\b(?:so luong|bao nhieu (?:chiec|cai|may|san pham))\b", question)
                and not re.search(r"\b(?:chi nhanh|voucher|coupon|thanh toan|mau sac|dung luong|giao hang|dia chi)\b", question)):
            tokens.append(re.search(rf"({number})\s*[.!]?\s*$", text).group(1))
    return {int(x) if x.isdigit() else _NUMBER_WORDS[x] for x in tokens}



# ==================== USER CHOICES (shared with Shopping Graph) ====================
def _human_and_previous(messages):
    idx = next((i for i in range(len(messages)-1, -1, -1)
                if isinstance(messages[i], HumanMessage)), None)
    if idx is None:
        return "", ""
    current = messages[idx].content
    previous = next((m.content for m in reversed(messages[:idx])
                     if isinstance(m, AIMessage) and not m.tool_calls
                     and isinstance(m.content, str) and m.content.strip()), "")
    return (_plain_text(current) if isinstance(current, str) else "", _plain_text(previous))


def order_read_data(messages, name, current_only=False):
    for m in reversed(messages):
        if current_only and isinstance(m, HumanMessage):
            break
        if isinstance(m, ToolMessage) and m.name == name:
            try:
                r = json.loads(m.content)
                if getattr(m, "status", None) != "error" and r.get("success") is True:
                    return r.get("data")
            except (ValueError, TypeError, AttributeError):
                pass
            return None  # Never fall back to an older result after a failure.
    return None


def _value(row, keys):
    if not isinstance(row, dict):
        return None
    for k in keys:
        if k in row and row[k] is not None:
            return row[k]
    return None


def _positive_id(value):
    if isinstance(value, str) and re.fullmatch(r"[0-9]{1,16}", value):
        value = int(value)
    return value if type(value) is int and 0 < value <= 9007199254740991 else None


def order_options(messages, kind):
    """Read known API list shapes. Unknown shape => no verified options."""
    branch = kind == "branch"
    data = order_read_data(messages, "get_branch_list" if branch else "get_all_coupons")
    keys = ("branches", "branch_list", "branchList", "items", "data", "results") if branch else ("coupons", "coupon_list", "couponList", "items", "data", "results")
    ids = ("branch_id", "branchId", "id") if branch else ("coupon_id", "couponId", "promotion_coupon_id", "id")
    names = ("branch_name", "branchName", "name") if branch else ("coupon_name", "couponName", "promotion_coupon_name", "promotion_name", "promotionName", "name", "coupon_code", "couponCode", "promotion_coupon_code", "code", "coupon_description", "promotion_coupon_description", "description")
    if isinstance(data, dict):
        data = _value(data, keys)
        if isinstance(data, dict):
            data = _value(data, keys)
    if not isinstance(data, list):
        return None
    result = []
    for row in data:
        ident = _positive_id(_value(row, ids))
        if ident is None or any(x["id"] == ident for x in result):
            return None
        label = _value(row, names)
        if not isinstance(label, str) or not label.strip():
            label = ("Chi nhánh" if branch else "Voucher") + f" ID {ident}"
        result.append({"id": ident, "label": label.strip(), "row": row})
    return result


def order_address(row):
    if not isinstance(row, dict):
        return {}
    nested = _value(row, ("address", "branch_address", "branchAddress", "branch_addresses", "addresses"))
    if isinstance(nested, list) and len(nested) == 1:
        nested = nested[0]
    sources = [nested, row] if isinstance(nested, dict) else [row]
    aliases = {
        "addressLine": ("addressLine", "address_line", "branch_address_line", "customer_address_line"),
        "ward": ("ward", "branch_address_ward", "customer_address_ward"),
        "province": ("province", "branch_address_province", "customer_address_province"),
    }
    result = {}
    for key, names in aliases.items():
        for source in sources:
            value = _value(source, names)
            if isinstance(value, str) and value.strip():
                result[key] = value.strip()
                break
    return result


def order_user_choices(messages):
    """Only unambiguous, explicit current-turn choices; no Supervisor/AI claims."""
    text, previous = _human_and_previous(messages)
    choices = {}
    raw_human = next((m.content for m in reversed(messages) if isinstance(m, HumanMessage)), "")
    if isinstance(raw_human, str) and re.search(r"\bđừng\b", raw_human.casefold()):
        return choices
    # Reject ambiguous alternatives and questions; let the LLM ask for clarification.
    if "?" in text or re.search(r"\b(?:hay la|hoac|hay chon|tu van|nen chon|la gi|khac nhau)\b", text):
        return choices
    pickup = bool(re.search(r"\b(?:nhan (?:hang )?tai chi nhanh|den chi nhanh|lay tai chi nhanh)\b", text))
    delivery = bool(re.search(r"\b(?:giao (?:hang )?(?:tan noi|tai nha|den nha|ve nha)|nhan tai nha|ship (?:ve|den) nha)\b", text))
    if pickup != delivery and not re.search(r"\b(?:khong|chua)\s+(?:muon\s+)?(?:nhan|giao|lay)\b", text):
        choices["fulfillmentType"] = "STORE_PICKUP" if pickup else "HOME_DELIVERY"
    methods = []
    for key, pattern in (("COD", r"\b(?:cod|thanh toan (?:khi|luc|sau khi) nhan(?: hang)?|tra tien khi nhan(?: hang)?)\b"),
                         ("MOMO", r"\bmomo\b"), ("VNPAY", r"\bvnpay\b")):
        if re.search(pattern, text): methods.append(key)
    if len(methods) == 1 and not re.search(r"\b(?:khong|chua)\s+(?:muon\s+)?(?:dung\s+|chon\s+|thanh toan\s+)?(?:cod|momo|vnpay|thanh toan)\b", text):
        choices["paymentMethod"] = methods[0]
    # A bare "có" can answer a single coupon yes/no question, not choose an ID.
    no = bool(re.search(r"\b(?:khong|bo)\s+(?:muon\s+)?(?:su dung\s+|dung\s+|ap dung\s+)?(?:voucher|coupon|ma giam gia)\b", text))
    yes = bool(re.search(r"\b(?:co|muon)\s+(?:su dung\s+|dung\s+|ap dung\s+)?(?:voucher|coupon|ma giam gia)\b", text))
    asked_coupon = bool(re.search(r"\b(?:co muon|co dung|co su dung)\b[^\n?]{0,60}\b(?:voucher|coupon|ma giam gia)\b", previous))
    if asked_coupon and not re.search(r"\b(?:co muon tiep tuc|co muon xac nhan)\b", previous):
        yes = yes or bool(re.fullmatch(r"\s*co[.!]?\s*", text) or re.search(r"(?:^|[\s,;.])co(?=\s*(?:[,;.\n]|$)|\s+(?:tu lay|tu tra cuu|so luong|thanh toan))", text))
        no = no or bool(re.fullmatch(r"\s*khong[.!]?\s*", text))
    if re.search(r"\b(?:doi|thay)\s+(?:voucher|coupon|ma giam gia)\b", text):
        yes = True
    if no and not yes:
        choices["without_coupon"] = True
    elif yes and not no:
        choices["coupon_requested"] = True
    for kind, prefix, field in (("branch", r"chi nhanh", "branchId"), ("coupon", r"(?:voucher|coupon|ma giam gia)", "couponId")):
        options = order_options(messages, kind) or []
        # Name match for branches; explicit ID for either. Never use list position.
        matches = set()
        if kind == "branch":
            for option in options:
                label = _plain_text(option["label"])
                if len(label) >= 4 and re.search(r"(?<!\w)" + re.escape(label) + r"(?!\w)", text):
                    matches.add(option["id"])
        for m in re.finditer(rf"\b{prefix}\s*(?:id\s*[:#]?\s*|so\s+|#\s*)?([0-9]{{1,16}})(?!\w)", text):
            # If branch name matches, name wins unless user explicitly said ID.
            if kind == "branch" and matches and "id" not in m.group(0):
                continue
            ident = int(m.group(1))
            if any(o["id"] == ident for o in options): matches.add(ident)
        if kind == "coupon":
            for option in options:
                code = _value(option["row"], ("coupon_code", "couponCode", "promotion_coupon_code", "code"))
                if isinstance(code, str) and len(code) >= 3 and re.search(r"(?<!\w)"+re.escape(_plain_text(code))+r"(?!\w)", text):
                    matches.add(option["id"])
        if len(matches) == 1 and not re.search(rf"\b(?:khong|bo)\s+(?:chon\s+|dung\s+)?{prefix}\b", text):
            if field != "couponId" or not no:
                choices[field] = next(iter(matches))
    if re.search(r"\b(?:doi|thay)\s+chi nhanh\b", text) and "branchId" not in choices:
        choices["clear_branch"] = True
    if re.search(r"\b(?:doi|thay)\s+(?:phuong thuc thanh toan|cach thanh toan)\b", text) and "paymentMethod" not in choices:
        choices["clear_payment"] = True
    return choices


def order_recipient_patch(messages, draft):
    """Fill only verified fields. Preserve existing recipient choices."""
    customer = order_read_data(messages, "get_customer_information", True)
    account = order_read_data(messages, "get_account_information", True)
    patch = {}
    name = _value(customer, ("customer_full_name", "customerFullName")) or _value(_value(customer, ("customer", "profile")), ("customer_full_name", "customerFullName"))
    phone = _value(account, ("user_phone", "userPhone")) or _value(_value(account, ("user", "account")), ("user_phone", "userPhone"))
    if not draft.get("recipientName") and isinstance(name, str) and name.strip(): patch["recipientName"] = name.strip()
    if not draft.get("recipientPhone") and isinstance(phone, str) and re.fullmatch(r"[0-9]{10,11}", phone.strip()): patch["recipientPhone"] = phone.strip()
    addr = {}
    if draft.get("fulfillmentType") == "STORE_PICKUP":
        options = order_options(messages, "branch") or []
        match = next((o for o in options if o["id"] == draft.get("branchId")), None)
        if match: addr = order_address(match["row"])
        detail = order_read_data(messages, "get_branch_detail")
        if isinstance(detail, dict):
            detail = detail.get("branch", detail)
            if _positive_id(_value(detail, ("branch_id", "branchId", "id"))) == draft.get("branchId"):
                addr.update(order_address(detail))
    elif draft.get("fulfillmentType") == "HOME_DELIVERY" and isinstance(customer, dict):
        addresses = customer.get("addresses")
        if isinstance(addresses, list):
            default = [a for a in addresses if isinstance(a, dict) and a.get("customer_address_default") is True]
            if len(default) == 1: addr = order_address(default[0])
    for k,v in addr.items():
        if not draft.get(k): patch[k] = v
    return patch


def _current_cart_quantities(runtime):
    """Số lượng từ giỏ hàng chỉ dùng cho yêu cầu đặt hàng từ giỏ rõ ràng."""
    messages = runtime.state.get("messages", [])
    human = next((m for m in reversed(messages) if isinstance(m, HumanMessage)), None)
    if human is None or not isinstance(human.content, str):
        return {}
    text = _plain_text(human.content)
    if not (re.search(r"\b(?:mua|dat|dat hang|dat mua|thanh toan)\b", text)
            and re.search(r"\b(?:gio hang|trong gio)\b", text)
            and re.search(r"\b(?:tat ca|toan bo|het)\b", text)):
        return {}
    for message in reversed(messages):
        if isinstance(message, HumanMessage):
            break
        if isinstance(message, ToolMessage) and message.name == "get_cart":
            if getattr(message, "status", None) == "error":
                return {}
            try:
                result = json.loads(message.content)
                if result.get("success") is not True:
                    return {}
                items = result["data"]["items"]
                if not isinstance(items, list) or any(
                    not isinstance(i, dict) or not isinstance(i.get("sku"), str)
                    or type(i.get("quantity")) is not int or i["quantity"] < 1
                    for i in items
                ):
                    return {}
                values = {i["sku"]: i["quantity"] for i in items}
                return values if len(values) == len(items) else {}
            except (ValueError, TypeError, KeyError, AttributeError):
                return {}
    return {}


def _verified_product_name(runtime, name):
    """Tên của item chưa chọn SKU phải xuất hiện trong kết quả Product Tool."""
    for message in reversed(runtime.state.get("messages", [])):
        if not isinstance(message, ToolMessage) or message.name != "get_product_variants" or getattr(message, "status", None) == "error":
            continue
        try:
            result = json.loads(message.content)
            products = result["data"]["products"] if result.get("success") is True else []
            for product in products:
                actual = product.get("productName")
                if isinstance(actual, str) and actual.strip().casefold() == name.strip().casefold():
                    return actual.strip()
        except (ValueError, TypeError, KeyError, AttributeError):
            continue
    return None


def _merge_verified_items(runtime, old_items, proposed):
    """Giữ quantity cũ của cùng item; bỏ quantity mới không có bằng chứng.

    items vẫn là toàn bộ danh sách mới. Không nối hoặc lấy quantity của SKU khác.
    Khi chọn SKU từ một item mới chỉ có tên, có thể giữ quantity đã xác nhận.
    """
    explicit = _explicit_quantities(runtime)
    cart = _current_cart_quantities(runtime)
    result = []
    ignored_quantity = False
    for item in proposed:
        item = dict(item)
        sku = item.get("sku")
        if sku:
            metadata = _get_verified_product_metadata(runtime, sku)
            if metadata is None:
                raise ValueError("SKU chưa được xác minh. Vui lòng tra cứu biến thể trước.")
            item.pop("productName", None)
            item.pop("imageUrl", None)
            item.update(metadata)
        else:
            name = item.get("productName")
            verified = _verified_product_name(runtime, name) if isinstance(name, str) else None
            if not verified:
                raise ValueError("Tên sản phẩm chưa được xác minh. Vui lòng tra cứu trước.")
            item["productName"] = verified
            item.pop("imageUrl", None)
        # Không gán dữ liệu của SKU khác, kể cả cùng tên sản phẩm.
        matches = [old for old in old_items if isinstance(old, dict) and (
            (sku and old.get("sku") == sku)
            or (not old.get("sku") and old.get("productName") == item.get("productName"))
        )]
        previous = matches[0] if len(matches) == 1 else {}
        # Tránh làm mất SKU khi LLM gửi lại item chỉ có tên đã chọn trước đó.
        if not sku:
            selected = [old for old in old_items if isinstance(old, dict)
                        and old.get("sku") and old.get("productName") == item["productName"]]
            if selected:
                raise ValueError("Giữ SKU đã chọn trong items hoặc truyền SKU mới đã xác minh.")
        old_quantity = previous.get("quantity")
        quantity = item.get("quantity")
        if len(proposed) == 1 and len(explicit) == 1:
            explicit_quantity = next(iter(explicit))
            if explicit_quantity > 0:
                quantity = item["quantity"] = explicit_quantity
        if quantity is None:
            if type(old_quantity) is int and old_quantity > 0:
                item["quantity"] = old_quantity
        elif quantity != old_quantity and cart.get(sku) != quantity:
            if quantity not in explicit:
                if explicit:
                    raise ValueError("Số lượng không khớp thông tin khách vừa cung cấp.")
                ignored_quantity = True
                item.pop("quantity", None)
                if type(old_quantity) is int and old_quantity > 0:
                    item["quantity"] = old_quantity
        result.append(item)
    return result, ignored_quantity


def _verified_current_order_reads(runtime, draft):
    """Khớp kết quả kiểm kho theo call ID, kho, SKU, số lượng; hồ sơ phải thành công."""
    messages = []
    for message in reversed(runtime.state.get("messages", [])):
        if isinstance(message, HumanMessage):
            break
        messages.append(message)
    messages.reverse()
    calls = {call["id"]: call for m in messages if isinstance(m, AIMessage)
             for call in m.tool_calls}
    expected = {i["sku"]: i["quantity"] for i in draft["items"]}
    verified = set()
    for message in reversed(messages):
        if not isinstance(message, ToolMessage) or message.name not in {
            "check_stock_availability", "get_account_information", "get_customer_information"
        }:
            continue
        name = message.name
        call = calls.get(message.tool_call_id)
        if not call or call.get("name") != name:
            continue
        if name == "check_stock_availability":
            args = call.get("args", {})
            try:
                if type(args.get("branch_id")) is bool or str(args.get("branch_id")) != str(draft["branchId"]):
                    continue
                items = args["items"]
                if len(items) != len(expected) or any(type(i.get("quantity")) is not int for i in items):
                    continue
                if {i["sku"]: i["quantity"] for i in items} != expected:
                    continue
            except (KeyError, TypeError, AttributeError):
                continue
        if name in verified:
            continue
        try:
            result = json.loads(message.content)
            data = result.get("data")
            if getattr(message, "status", None) == "error" or result.get("success") is not True or not isinstance(data, dict):
                return False
            if name == "check_stock_availability" and data.get("available") is not True:
                return False
            verified.add(name)
        except (ValueError, TypeError, AttributeError):
            return False
    return verified == {"check_stock_availability", "get_account_information", "get_customer_information"}


# ==================== PUBLIC CREATE ORDER TOOL ====================
@tool
async def create_order(
    runtime: ToolRuntime[dict[str, str]],
    mode: Literal["prepare", "execute"],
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
    reset_draft: bool = False,
    coupon_requested: bool = False,
    clear_branch: bool = False,
    clear_payment: bool = False,
):
    """Đặt hàng: một Tool, hai mode giống Profile Agent.

    prepare: lưu ngay thông tin mới đã xác định vào order_create, kể cả chỉ
    mới biết tên sản phẩm. Không cần đủ trường, không HITL, không gọi API ghi.
    Chỉ truyền các trường đã biết, bỏ qua trường chưa có; không truyền "".
    items là TOÀN BỘ danh sách dự kiến, giữ SKU và số lượng đã xác nhận.
    SKU/tên/ảnh phải từ get_product_variants; không mặc định số lượng đặt mua.
    HOME_DELIVERY dùng kho 10; STORE_PICKUP phải do khách chọn chi nhánh.
    COD = thanh toán khi nhận hàng. couponId là ID đã chọn; without_coupon=True
    chỉ khi khách chọn không dùng. Chưa chọn thì bỏ cả hai tham số coupon.
    coupon_requested=True chỉ lưu ý định muốn voucher, chưa chọn ID.
    clear_branch/clear_payment chỉ dùng khi khách muốn đổi nhưng chưa chọn mới.
    reset_draft=True chỉ khi khách rõ ràng bắt đầu đơn mới/bỏ bản nháp cũ;
    phải kèm items mới. Không dùng để bổ sung thông tin cùng đơn.
    Trả data, missing_fields; success=True ở prepare chỉ có nghĩa đã lưu.

    execute: chỉ truyền mode="execute", không truyền dữ liệu nghiệp vụ.
    Đọc bản nháp đầy đủ, kiểm tra tồn kho, hồ sơ, báo giá trong lượt hiện tại,
    HITL rồi gọi API. Từ chối giữ bản nháp; không tự thử lại sau execute.
    """
    def respond(result, *, stage="finished", draft=None):
        return _order_state_response(runtime, "create_order", "order_create", result,
                                     stage=stage, draft=draft)

    _, _, error = _get_order_auth(runtime)
    if error is not None:
        return respond(error)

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

    if mode == "prepare":
        # Valid syntax is not evidence of a customer choice. Reject unsupported
        # new choices without discarding the other verified partial fields.
        confirmed = order_user_choices(runtime.state.get("messages", []))
        effective_old = {} if reset_draft else draft
        clear_branch = clear_branch and confirmed.get("clear_branch") is True
        clear_payment = clear_payment and confirmed.get("clear_payment") is True
        ignored_choices = []
        if coupon_requested and confirmed.get("coupon_requested") is not True:
            coupon_requested = False
        for key in ("fulfillmentType", "paymentMethod", "branchId", "couponId"):
            if key not in changes or (key in effective_old and changes[key] == effective_old[key]):
                continue
            if key == "branchId" and changes[key] == 10 and (
                changes.get("fulfillmentType", effective_old.get("fulfillmentType")) == "HOME_DELIVERY"
                and (confirmed.get("fulfillmentType") == "HOME_DELIVERY" or effective_old.get("fulfillmentType") == "HOME_DELIVERY")
            ):
                continue
            if key == "couponId" and changes[key] is None and confirmed.get("without_coupon") is True:
                continue
            if confirmed.get(key) != changes[key] or key == "couponId" and changes[key] is None:
                ignored_choices.append(key)
                changes.pop(key)
        # Never keep a pickup address from an unchosen branch.
        if "branchId" in ignored_choices or "fulfillmentType" in ignored_choices:
            for key in ("addressLine", "ward", "province"):
                changes.pop(key, None)
        effective_type = changes.get("fulfillmentType", effective_old.get("fulfillmentType"))
        effective_branch = changes.get("branchId", effective_old.get("branchId"))
        if effective_type != "HOME_DELIVERY" and effective_type != "STORE_PICKUP":
            changes.pop("branchId", None)
        if effective_type == "STORE_PICKUP":
            verified_address = order_recipient_patch(runtime.state.get("messages", []), {
                "fulfillmentType": effective_type, "branchId": effective_branch,
            })
            for key in ("addressLine", "ward", "province"):
                if key in changes and changes[key] != effective_old.get(key) and changes[key] != verified_address.get(key):
                    changes.pop(key)
        if effective_type is None:
            for key in ("addressLine", "ward", "province"):
                changes.pop(key, None)
        if confirmed.get("coupon_requested") and "couponId" not in confirmed:
            coupon_requested = True
        if coupon_requested and "couponId" not in changes:
            changes["coupon_requested"] = True
        if reset_draft:
            if not changes.get("items"):
                return respond(_error_response("Đơn mới cần danh sách sản phẩm mới.", 400))
            draft = {}
        if clear_branch and draft.get("fulfillmentType") == "STORE_PICKUP":
            for key in ("branchId", "addressLine", "ward", "province"):
                draft.pop(key, None)
                changes.pop(key, None)
        if clear_payment:
            draft.pop("paymentMethod", None)
            changes.pop("paymentMethod", None)
        if not changes and not (clear_branch or clear_payment):
            return respond(_error_response("Chưa cung cấp thông tin cần lưu.", 400))

        # Khi thay đổi cách nhận/chi nhánh, không giữ kho và địa chỉ cũ.
        if ("fulfillmentType" in changes
                and changes["fulfillmentType"] != draft.get("fulfillmentType")):
            for key in ("branchId", "addressLine", "ward", "province"):
                draft.pop(key, None)
        effective_type = changes.get("fulfillmentType", draft.get("fulfillmentType"))
        if ("branchId" in changes and changes["branchId"] != draft.get("branchId")
                and effective_type != "HOME_DELIVERY"):
            for key in ("addressLine", "ward", "province"):
                draft.pop(key, None)

        ignored_quantity = False
        if "items" in changes:
            try:
                changes["items"], ignored_quantity = _merge_verified_items(
                    runtime, draft.get("items", []), changes["items"]
                )
            except ValueError as exc:
                return respond(_error_response(str(exc), 400))

        draft.update(changes)
        if "couponId" in changes:
            draft.pop("coupon_requested", None)
        elif coupon_requested:
            # New explicit request to use/change a coupon must not retain old selection.
            draft.pop("couponId", None)
        if draft.get("fulfillmentType") == "HOME_DELIVERY":
            draft.setdefault("branchId", 10)
        error = _validate_create_draft(draft)
        if error is not None:
            return respond(error)
        result = _prepared_order_response(draft, _missing_create_fields(draft))
        if ignored_choices:
            result["ignored_choices"] = ignored_choices
            result["message"] += " Chưa lưu lựa chọn chưa được khách xác nhận: " + ", ".join(ignored_choices)
        if ignored_quantity:
            result["message"] += " Số lượng chưa được khách xác nhận; chỉ giữ số lượng đã lưu hợp lệ (nếu có)."
        print("[ORDER TOOL] CREATE PREPARED")
        return respond(result, stage="prepared", draft=draft)

    if mode != "execute" or changes or reset_draft or coupon_requested or clear_branch or clear_payment:
        return respond(_error_response("Execute chỉ nhận mode; hãy prepare trước.", 400))

    error = _validate_create_draft(draft)
    if error is not None:
        return respond(error)
    missing = _missing_create_fields(draft)
    if missing:
        return respond({**_error_response("Thông tin đặt hàng chưa đầy đủ.", 400),
                        "missing_fields": missing})
    # Kiểm tra chứng cứ tra cứu trong lượt hiện tại trước HITL.
    if not _verified_current_order_reads(runtime, draft):
        return respond(_error_response("Chưa xác minh tồn kho hoặc hồ sơ khách hàng cho đơn hiện tại.", 400))
    try:
        payload = {k: draft[k] for k in ORDER_CREATE_FIELDS}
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
        return respond(_error_response("Execute chỉ nhận mode; hãy prepare trước.", 400))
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
