from langchain_core.tools import tool
from langgraph.prebuilt import ToolRuntime

from ..promotion_service.admin_session import (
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


# ==================== 1. GET ALL PROMOTIONS TOOL ====================
@tool
async def get_all_promotions(
    runtime: ToolRuntime[dict[str, str]],
):
    """
    Tra cứu danh sách chương trình khuyến mãi theo quyền của tài khoản
    nhân viên đang đăng nhập.

    WHEN TO USE:
    - Khi cần tra cứu danh sách, số lượng, loại, trạng thái hoặc thời gian
      của chương trình khuyến mãi.
    - Khi cần xác định promotion_id theo tên chương trình.
    - Khi cần lọc chương trình theo trạng thái từ danh sách trả về.

    PARAMETERS:
    - Không yêu cầu tham số từ người dùng.

    RETURNS:
    - promotion_id, promotion_name, promotion_description.
    - promotion_start_at, promotion_end_at.
    - promotion_type: DIRECT_DISCOUNT hoặc COUPON.
    - promotion_status: DRAFT, SCHEDULED, ACTIVE, EXPIRED hoặc CANCELLED.

    RESTRICTIONS:
    - ADMIN được đọc tất cả trạng thái.
    - MANAGER và EMPLOYEE chỉ được đọc chương trình ACTIVE.
    - Backend xác thực và phân quyền qua Access Token.
    - Không truyền role hoặc tham số lọc không được API hỗ trợ.
    - Không kết luận về chương trình ngoài phạm vi được phép đọc.
    - Khi cần chi tiết, gọi get_promotion_detail.
    - Chỉ đọc, không yêu cầu xác nhận, không tự động gọi lại khi lỗi.
    - Diễn giải mã kỹ thuật bằng tiếng Việt, không hiển thị mã gốc.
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
    print("[ADMIN PROMOTION TOOL] GET ALL PROMOTIONS")

    result = await get_all_promotions_api(
        access_token=access_token.strip(),
    )

    # 4. HANDLE ERROR
    if result["success"] is not True:
        print(
            "[ADMIN PROMOTION TOOL] GET PROMOTIONS FAILED:",
            result.get("status_code"),
        )

        print("[MESSAGE]", result.get("message"))

        return result

    # 5. RETURN RESULT
    print(
        "[ADMIN PROMOTION TOOL] GET PROMOTIONS SUCCESS:",
        len(result["data"]),
    )

    return result


# ==================== 2. GET PROMOTION DETAIL TOOL ====================
@tool
async def get_promotion_detail(
    promotion_id: int,
    runtime: ToolRuntime[dict[str, str]],
):
    """
    Tra cứu chi tiết một chương trình khuyến mãi theo quyền truy cập.

    WHEN TO USE:
    - Khi cần xem chi tiết một chương trình hoặc mức giảm theo SKU.
    - Khi cần tra cứu mã coupon, điều kiện hoặc thống kê lượt sử dụng.
    - Khi cần xác định coupon đã hết lượt sử dụng trong chương trình.

    PARAMETERS:
    - promotion_id: ID chính xác do người dùng cung cấp hoặc được xác định
      từ kết quả tra cứu đáng tin cậy; nếu chưa biết, gọi get_all_promotions.

    RETURNS:
    - promotion_id, promotion_name, promotion_description.
    - promotion_start_at, promotion_end_at.
    - promotion_type: DIRECT_DISCOUNT hoặc COUPON.
    - promotion_status: DRAFT, SCHEDULED, ACTIVE, EXPIRED hoặc CANCELLED.

    DIRECT_DISCOUNT:
    - promotion_skus: sku, discount_value, discount_type.

    COUPON:
    - promotion_coupons: coupon_id, coupon_code, discount_value,
      discount_type, min_order_value, max_discount_value,
      usage_limit, used_count, remaining_usage.
    - Bao gồm coupon đã hết lượt (remaining_usage = 0).
    - discount_type: PERCENTAGE hoặc FIXED_AMOUNT.

    RESTRICTIONS:
    - ADMIN được đọc mọi trạng thái; MANAGER và EMPLOYEE chỉ đọc ACTIVE.
    - Backend xác thực và phân quyền qua Access Token.
    - Không tự suy đoán ID, tên hoặc danh mục sản phẩm từ SKU.
    - Phân biệt trạng thái chương trình với số lượt còn lại của coupon.
    - Không khẳng định coupon còn áp dụng được chỉ dựa vào lượt còn lại.
    - Không tính giá cuối cùng, tạo, cập nhật, xóa hoặc áp dụng coupon.
    - Chỉ đọc, không yêu cầu xác nhận, không tự động gọi lại khi lỗi.
    - Diễn giải mã kỹ thuật bằng tiếng Việt, không hiển thị mã gốc.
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
        "[ADMIN PROMOTION TOOL] GET PROMOTION DETAIL:",
        promotion_id,
    )

    result = await get_promotion_detail_api(
        promotion_id=promotion_id,
        access_token=access_token.strip(),
    )

    # 5. HANDLE ERROR
    if result["success"] is not True:
        print(
            "[ADMIN PROMOTION TOOL] GET PROMOTION DETAIL FAILED:",
            result.get("status_code"),
        )

        print("[MESSAGE]", result.get("message"))

        return result

    # 6. RETURN RESULT
    print(
        "[ADMIN PROMOTION TOOL] GET PROMOTION DETAIL SUCCESS:",
        promotion_id,
    )

    return result
