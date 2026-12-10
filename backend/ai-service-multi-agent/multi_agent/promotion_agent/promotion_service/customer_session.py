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