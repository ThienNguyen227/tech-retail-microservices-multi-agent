import json
import math
import re

from typing import Literal
from pydantic import BaseModel, ConfigDict, Field
from langchain_core.tools import tool
from langchain_core.messages import HumanMessage, ToolMessage
from langgraph.prebuilt import ToolRuntime
from langgraph.types import interrupt

from ..order_service.customer_session import (
    calculate_final_price as calculate_final_price_api,
    create_order as create_order_api,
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
@tool
async def create_order(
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