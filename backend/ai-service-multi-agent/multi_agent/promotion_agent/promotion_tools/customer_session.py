from langchain_core.tools import tool
from langgraph.prebuilt import ToolRuntime

from ..promotion_service.customer_session import (
    get_all_coupons as get_all_coupons_api,
)


# ==================== ERROR RESPONSE ====================
def _error_response(
    message: str,
    status_code: int | None = None,
):
    return {
        "success": False,
        "data": None,
        "status_code": status_code,
        "message": message,
    }


# ==================== 1. GET ALL COUPONS TOOL ====================
@tool
async def get_all_coupons(
    runtime: ToolRuntime[dict[str, str]],
):
    """
    Tra cứu danh sách coupon đang hoạt động của hệ thống.

    WHEN TO USE:
    - Khi khách hàng muốn tra cứu coupon hoặc chương trình
      giảm giá bằng coupon.
    - Khi khách hàng muốn lựa chọn coupon cho đơn hàng.
    - Khi cần xác minh thông tin và ID coupon phục vụ tính giá.
    - Khi khách hàng cần biết điều kiện sử dụng coupon.

    PARAMETERS:
    - Không yêu cầu tham số từ khách hàng.

    RETURNS:
    - couponId: ID của coupon.
    - couponName: Tên chương trình khuyến mãi.
    - discountValue: Giá trị giảm giá.
    - minOrderValue: Giá trị đơn hàng tối thiểu.
    - maxDiscountValue: Số tiền giảm tối đa.
    - discountType: PERCENTAGE hoặc FIXED_AMOUNT.

    RESTRICTIONS:
    - Chỉ tra cứu coupon đang hoạt động.
    - Không tự tạo hoặc thay đổi coupon.
    - Không tự lựa chọn coupon thay khách hàng.
    - Không khẳng định coupon áp dụng được cho đơn hàng
      khi chưa gọi calculate_final_price.
    - Không tự tính số tiền được giảm.
    - Không yêu cầu xác nhận vì đây là thao tác chỉ đọc.
    - Không tự động gọi lại Tool khi Promotion Service gặp lỗi.
    """

    # 1. GET RUNTIME CONTEXT
    context = runtime.context or {}

    user_id = context.get("user_id")
    access_token = context.get("access_token")

    # 2. VALIDATE AUTHENTICATION
    if not isinstance(user_id, str) or not user_id.strip():
        return _error_response(
            "Không xác định được tài khoản.",
            401,
        )

    if not isinstance(access_token, str) or not access_token.strip():
        return _error_response(
            "Access Token không hợp lệ.",
            401,
        )

    # 3. CALL API
    print("[PROMOTION TOOL] GET ALL COUPONS")

    result = await get_all_coupons_api(
        access_token=access_token.strip(),
    )

    # 4. HANDLE ERROR
    if result["success"] is not True:
        print(
            "[PROMOTION TOOL] GET COUPONS FAILED:",
            result.get("status_code"),
        )

        print("[MESSAGE]", result.get("message"))

        return result

    # 5. RETURN RESULT
    print(
        "[PROMOTION TOOL] GET COUPONS SUCCESS:",
        len(result["data"]),
    )

    return result