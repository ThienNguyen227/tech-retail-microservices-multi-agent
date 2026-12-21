import os
import httpx
import math

from dotenv import load_dotenv

load_dotenv()

PROMOTION_SERVICE_URL = os.getenv("PROMOTION_SERVICE_URL")

API_PREFIX = "/api/v1/customer-session/promotion-service/multi-agent"


HTTP_ERROR_MESSAGES = {
    400: "Yêu cầu tra cứu khuyến mãi không hợp lệ.",
    401: "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.",
    403: "Bạn không có quyền thực hiện thao tác này.",
    404: "Không tìm thấy thông tin khuyến mãi.",
    429: "Có quá nhiều yêu cầu. Vui lòng thử lại sau.",
}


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


# ==================== HTTP GET REQUEST ====================
async def _get_request(
    path: str,
    access_token: str,
):
    # 1. VALIDATE SERVICE CONFIGURATION
    if not PROMOTION_SERVICE_URL:
        return _error_response(
            "Chưa cấu hình PROMOTION_SERVICE_URL!",
            500,
        )

    # 2. BUILD REQUEST
    url = f"{PROMOTION_SERVICE_URL.rstrip('/')}{path}"

    headers = {
        "Authorization": f"Bearer {access_token}",
        "Accept": "application/json",
    }

    try:
        # 3. CALL API
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.get(
                url,
                headers=headers,
            )

        # 4. PARSE RESPONSE
        try:
            data = response.json()
        except ValueError:
            data = None

        # 5. HANDLE HTTP ERRORS
        if not response.is_success:
            message = HTTP_ERROR_MESSAGES.get(
                response.status_code,
                "Promotion Service không thể xử lý yêu cầu.",
            )

            if isinstance(data, dict):
                api_message = data.get("message")

                if isinstance(api_message, str) and api_message.strip():
                    message = api_message

                elif isinstance(api_message, list) and api_message:
                    message = "; ".join(
                        str(item) for item in api_message
                    )

            return _error_response(
                message,
                response.status_code,
            )

        # 6. RETURN RESPONSE
        return {
            "success": True,
            "data": data,
            "status_code": response.status_code,
            "message": "Tra cứu khuyến mãi thành công.",
        }

    except httpx.TimeoutException:
        return _error_response(
            "Promotion Service phản hồi quá thời gian.",
            504,
        )

    except httpx.RequestError:
        return _error_response(
            "Không thể kết nối đến Promotion Service.",
            503,
        )


# ==================== NUMBER VALIDATION ====================
def _is_valid_number(value):
    return (
        not isinstance(value, bool)
        and isinstance(value, (int, float))
        and math.isfinite(value)
        and value >= 0
    )


# ==================== 1. GET ALL COUPONS ====================
async def get_all_coupons(
    access_token: str,
):
    # 1. CALL API
    result = await _get_request(
        path=f"{API_PREFIX}/coupons",
        access_token=access_token,
    )

    if result["success"] is not True:
        return result

    # 2. VALIDATE RESPONSE
    coupons = result["data"]

    if not isinstance(coupons, list):
        return _error_response(
            "Dữ liệu danh sách coupon không hợp lệ.",
            502,
        )

    # 3. VALIDATE COUPON INFORMATION
    for coupon in coupons:
        if not isinstance(coupon, dict):
            return _error_response(
                "Dữ liệu coupon không hợp lệ.",
                502,
            )

        coupon_id = coupon.get("couponId")
        coupon_name = coupon.get("couponName")
        discount_type = coupon.get("discountType")
        discount_value = coupon.get("discountValue")
        min_order_value = coupon.get("minOrderValue")
        max_discount_value = coupon.get("maxDiscountValue")

        if (
            type(coupon_id) is not int
            or coupon_id <= 0
            or not isinstance(coupon_name, str)
            or not coupon_name.strip()
            or discount_type not in ["PERCENTAGE", "FIXED_AMOUNT"]
            or not _is_valid_number(discount_value)
        ):
            return _error_response(
                "Thông tin coupon không hợp lệ.",
                502,
            )

        if (
            discount_type == "PERCENTAGE"
            and discount_value > 100
        ):
            return _error_response(
                "Phần trăm giảm giá không hợp lệ.",
                502,
            )

        if (
            min_order_value is not None
            and not _is_valid_number(min_order_value)
        ):
            return _error_response(
                "Giá trị đơn hàng tối thiểu không hợp lệ.",
                502,
            )

        if (
            max_discount_value is not None
            and not _is_valid_number(max_discount_value)
        ):
            return _error_response(
                "Giá trị giảm tối đa không hợp lệ.",
                502,
            )

    # 4. RETURN RESULT
    result["message"] = (
        "Tra cứu danh sách coupon thành công."
        if coupons
        else "Hiện tại không có coupon đang hoạt động."
    )

    return result

# ==================== PROMOTION VALIDATION ====================
def _is_valid_promotion(promotion):
    if not isinstance(promotion, dict):
        return False

    promotion_id = promotion.get("promotion_id")
    promotion_name = promotion.get("promotion_name")
    promotion_description = promotion.get("promotion_description")
    promotion_type = promotion.get("promotion_type")
    promotion_start_at = promotion.get("promotion_start_at")
    promotion_end_at = promotion.get("promotion_end_at")

    return (
        type(promotion_id) is int
        and promotion_id > 0
        and isinstance(promotion_name, str)
        and bool(promotion_name.strip())
        and isinstance(promotion_description, str)
        and promotion_type in ["DIRECT_DISCOUNT", "COUPON"]
        and isinstance(promotion_start_at, str)
        and bool(promotion_start_at.strip())
        and isinstance(promotion_end_at, str)
        and bool(promotion_end_at.strip())
    )


# ==================== DISCOUNT VALIDATION ====================
def _is_valid_discount(discount_type, discount_value):
    return (
        discount_type in ["PERCENTAGE", "FIXED_AMOUNT"]
        and _is_valid_number(discount_value)
        and (
            discount_type != "PERCENTAGE"
            or discount_value <= 100
        )
    )


# ==================== 2. GET ALL PROMOTIONS ====================
async def get_all_promotions(
    access_token: str,
):
    # 1. CALL API
    result = await _get_request(
        path=f"{API_PREFIX}/promotions",
        access_token=access_token,
    )

    if result["success"] is not True:
        return result

    # 2. VALIDATE RESPONSE
    promotions = result["data"]

    if not isinstance(promotions, list):
        return _error_response(
            "Dữ liệu danh sách khuyến mãi không hợp lệ.",
            502,
        )

    # 3. VALIDATE PROMOTION INFORMATION
    for promotion in promotions:
        if not _is_valid_promotion(promotion):
            return _error_response(
                "Thông tin chương trình khuyến mãi không hợp lệ.",
                502,
            )

    # 4. RETURN RESULT
    result["message"] = (
        "Tra cứu danh sách chương trình khuyến mãi thành công."
        if promotions
        else "Hiện tại không có chương trình khuyến mãi đang diễn ra."
    )

    return result


# ==================== 3. GET PROMOTION DETAIL ====================
async def get_promotion_detail(
    promotion_id: int,
    access_token: str,
):
    # 1. VALIDATE INPUT
    if type(promotion_id) is not int or promotion_id <= 0:
        return _error_response(
            "ID chương trình khuyến mãi không hợp lệ.",
            400,
        )

    # 2. CALL API
    result = await _get_request(
        path=f"{API_PREFIX}/promotions/{promotion_id}",
        access_token=access_token,
    )

    if result["success"] is not True:
        return result

    # 3. VALIDATE PROMOTION INFORMATION
    promotion = result["data"]

    if (
        not _is_valid_promotion(promotion)
        or promotion.get("promotion_id") != promotion_id
    ):
        return _error_response(
            "Dữ liệu chi tiết chương trình khuyến mãi không hợp lệ.",
            502,
        )

    promotion_type = promotion.get("promotion_type")
    promotion_skus = promotion.get("promotion_skus")
    promotion_coupons = promotion.get("promotion_coupons")

    if (
        not isinstance(promotion_skus, list)
        or not isinstance(promotion_coupons, list)
    ):
        return _error_response(
            "Dữ liệu SKU hoặc coupon không hợp lệ.",
            502,
        )

    # 4. VALIDATE PROMOTION TYPE
    if (
        promotion_type == "DIRECT_DISCOUNT"
        and promotion_coupons
    ) or (
        promotion_type == "COUPON"
        and promotion_skus
    ):
        return _error_response(
            "Dữ liệu không phù hợp với loại khuyến mãi.",
            502,
        )

    # 5. VALIDATE PROMOTION SKUS
    for item in promotion_skus:
        if not isinstance(item, dict):
            return _error_response(
                "Dữ liệu SKU khuyến mãi không hợp lệ.",
                502,
            )

        sku = item.get("sku")
        discount_type = item.get("discount_type")
        discount_value = item.get("discount_value")

        if (
            not isinstance(sku, str)
            or not sku.strip()
            or not _is_valid_discount(
                discount_type,
                discount_value,
            )
        ):
            return _error_response(
                "Thông tin giảm giá theo SKU không hợp lệ.",
                502,
            )

    # 6. VALIDATE PROMOTION COUPONS
    for coupon in promotion_coupons:
        if not isinstance(coupon, dict):
            return _error_response(
                "Dữ liệu coupon không hợp lệ.",
                502,
            )

        coupon_id = coupon.get("coupon_id")
        coupon_code = coupon.get("coupon_code")
        discount_type = coupon.get("discount_type")
        discount_value = coupon.get("discount_value")
        min_order_value = coupon.get("min_order_value")
        max_discount_value = coupon.get("max_discount_value")
        remaining_usage = coupon.get("remaining_usage")

        if (
            type(coupon_id) is not int
            or coupon_id <= 0
            or not isinstance(coupon_code, str)
            or not coupon_code.strip()
            or not _is_valid_discount(
                discount_type,
                discount_value,
            )
            or not _is_valid_number(min_order_value)
            or type(remaining_usage) is not int
            or remaining_usage <= 0
        ):
            return _error_response(
                "Thông tin coupon khuyến mãi không hợp lệ.",
                502,
            )

        if (
            max_discount_value is not None
            and not _is_valid_number(max_discount_value)
        ):
            return _error_response(
                "Giá trị giảm tối đa không hợp lệ.",
                502,
            )

    # 7. RETURN RESULT
    result["message"] = (
        "Tra cứu chi tiết chương trình khuyến mãi thành công."
    )

    return result