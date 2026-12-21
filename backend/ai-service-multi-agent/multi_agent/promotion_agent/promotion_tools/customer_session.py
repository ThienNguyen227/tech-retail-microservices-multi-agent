from langchain_core.tools import tool
from langgraph.prebuilt import ToolRuntime

from ..promotion_service.customer_session import (
    get_all_coupons as get_all_coupons_api,
    get_all_promotions as get_all_promotions_api,
    get_promotion_detail as get_promotion_detail_api,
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

# ==================== 2. GET ALL PROMOTIONS TOOL ====================
@tool
async def get_all_promotions(
    runtime: ToolRuntime[dict[str, str]],
):
    """
    Tra cứu danh sách chương trình khuyến mãi đang diễn ra
    tại hệ thống cửa hàng.

    WHEN TO USE:
    - Khi khách hàng hỏi về các chương trình khuyến mãi hiện tại.
    - Khi khách hàng muốn biết cửa hàng đang có ưu đãi nào.
    - Khi cần tìm tên và ID của chương trình khuyến mãi.
    - Khi khách hàng muốn biết thời gian diễn ra khuyến mãi.

    PARAMETERS:
    - Không yêu cầu tham số từ khách hàng.

    RETURNS:
    - promotion_id: ID chương trình khuyến mãi.
    - promotion_name: Tên chương trình.
    - promotion_description: Mô tả chương trình.
    - promotion_start_at: Thời gian bắt đầu.
    - promotion_end_at: Thời gian kết thúc.
    - promotion_type: DIRECT_DISCOUNT hoặc COUPON.

    RESTRICTIONS:
    - Chỉ cung cấp thông tin khuyến mãi đang diễn ra.
    - Khi cần thông tin chi tiết, gọi get_promotion_detail.
    - Không tự suy diễn mức giảm giá hoặc điều kiện áp dụng.
    - Không tự tạo hoặc thay đổi chương trình khuyến mãi.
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
    print("[PROMOTION TOOL] GET ALL PROMOTIONS")

    result = await get_all_promotions_api(
        access_token=access_token.strip(),
    )

    # 4. HANDLE ERROR
    if result["success"] is not True:
        print(
            "[PROMOTION TOOL] GET PROMOTIONS FAILED:",
            result.get("status_code"),
        )

        print("[MESSAGE]", result.get("message"))

        return result

    # 5. RETURN RESULT
    print(
        "[PROMOTION TOOL] GET PROMOTIONS SUCCESS:",
        len(result["data"]),
    )

    return result


# ==================== 3. GET PROMOTION DETAIL TOOL ====================
@tool
async def get_promotion_detail(
    promotion_id: int,
    runtime: ToolRuntime[dict[str, str]],
):
    """
    Tra cứu chi tiết một chương trình khuyến mãi đang diễn ra.

    WHEN TO USE:
    - Khi khách hàng muốn biết chi tiết một chương trình khuyến mãi.
    - Khi khách hàng hỏi về mức giảm giá của chương trình.
    - Khi khách hàng muốn biết các SKU được giảm giá.
    - Khi khách hàng muốn biết mã coupon và điều kiện sử dụng.
    - Khi cần biết số lượt sử dụng coupon còn lại.

    PARAMETERS:
    - promotion_id: ID chương trình khuyến mãi.
      Phải lấy từ kết quả get_all_promotions hoặc dữ liệu
      đáng tin cậy đã được tra cứu trước đó.

    RETURNS:
    - promotion_id: ID chương trình khuyến mãi.
    - promotion_name: Tên chương trình.
    - promotion_description: Mô tả chương trình.
    - promotion_start_at: Thời gian bắt đầu.
    - promotion_end_at: Thời gian kết thúc.
    - promotion_type: DIRECT_DISCOUNT hoặc COUPON.

    DIRECT_DISCOUNT:
    - promotion_skus:
        - sku: Mã SKU được giảm giá.
        - discount_value: Giá trị giảm giá.
        - discount_type: PERCENTAGE hoặc FIXED_AMOUNT.

    COUPON:
    - promotion_coupons:
        - coupon_id: ID coupon.
        - coupon_code: Mã coupon.
        - discount_value: Giá trị giảm giá.
        - discount_type: PERCENTAGE hoặc FIXED_AMOUNT.
        - min_order_value: Giá trị đơn hàng tối thiểu.
        - max_discount_value: Mức giảm tối đa.
        - remaining_usage: Số lượt sử dụng còn lại.

    RESTRICTIONS:
    - Không tự suy đoán promotion_id.
    - Không tự suy đoán tên sản phẩm từ mã SKU.
    - Không tự tính giá cuối cùng của đơn hàng.
    - Không khẳng định coupon áp dụng được cho một đơn hàng
      khi chưa được kiểm tra bởi nghiệp vụ tính giá.
    - Không tự áp dụng coupon cho khách hàng.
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

    # 3. VALIDATE INPUT
    if type(promotion_id) is not int or promotion_id <= 0:
        return _error_response(
            "ID chương trình khuyến mãi không hợp lệ.",
            400,
        )

    # 4. CALL API
    print(
        "[PROMOTION TOOL] GET PROMOTION DETAIL:",
        promotion_id,
    )

    result = await get_promotion_detail_api(
        promotion_id=promotion_id,
        access_token=access_token.strip(),
    )

    # 5. HANDLE ERROR
    if result["success"] is not True:
        print(
            "[PROMOTION TOOL] GET PROMOTION DETAIL FAILED:",
            result.get("status_code"),
        )

        print("[MESSAGE]", result.get("message"))

        return result

    # 6. RETURN RESULT
    print(
        "[PROMOTION TOOL] GET PROMOTION DETAIL SUCCESS:",
        promotion_id,
    )

    return result