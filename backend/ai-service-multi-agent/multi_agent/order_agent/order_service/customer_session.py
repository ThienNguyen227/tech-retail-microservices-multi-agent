import os
import httpx

from dotenv import load_dotenv

load_dotenv()

ORDER_SERVICE_URL = os.getenv("ORDER_SERVICE_URL")
API_PREFIX = "/api/v1/customer-session/order-service/multi-agent"
AI_API_PREFIX = "/api/v1/ai/order-service"

HTTP_ERROR_MESSAGES = {
    400: "Thông tin đơn hàng không hợp lệ.",
    401: "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.",
    403: "Bạn không có quyền thực hiện thao tác này.",
    404: "Không tìm thấy thông tin yêu cầu.",
    409: "Thông tin hoặc giá đơn hàng đã thay đổi.",
    429: "Có quá nhiều yêu cầu. Vui lòng thử lại sau.",
}


# ==================== ERROR RESPONSE ====================
def _error_response(
    message: str,
    status_code: int | None = None,
    outcome_unknown: bool = False,
    data: dict | None = None,
):
    return {
        "success": False,
        "data": data,
        "status_code": status_code,
        "message": message,
        "outcome_unknown": outcome_unknown,
    }


# ==================== HTTP POST REQUEST ====================
async def _post_request(
    path: str,
    payload: dict,
    access_token: str,
    is_mutation: bool = False,
):
    # 1. VALIDATE SERVICE CONFIGURATION
    if not ORDER_SERVICE_URL:
        return _error_response("Chưa cấu hình ORDER_SERVICE_URL!", 500)

    # 2. BUILD REQUEST
    url = f"{ORDER_SERVICE_URL.rstrip('/')}{path}"
    headers = {"Authorization": f"Bearer {access_token}"}
    timeout = 60.0 if is_mutation else 20.0

    try:
        # 3. CALL API
        async with httpx.AsyncClient(timeout=timeout) as client:
            response = await client.post(
                url,
                json=payload,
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
                "Order Service không thể xử lý yêu cầu.",
            )

            if isinstance(data, dict):
                api_message = data.get("message")

                if isinstance(api_message, str) and api_message.strip():
                    message = api_message
                elif isinstance(api_message, list) and api_message:
                    message = "; ".join(str(item) for item in api_message)

            outcome_unknown = is_mutation and (
                response.status_code >= 500
                or response.status_code == 408
            )

            if outcome_unknown:
                message += " Cần kiểm tra trạng thái đơn hàng trước khi thử lại."

            # Giữ lại báo giá mới khi Backend trả về 409.
            error_data = data if (
                response.status_code == 409
                and isinstance(data, dict)
            ) else None

            return _error_response(
                message,
                response.status_code,
                outcome_unknown,
                error_data,
            )

        # 6. VALIDATE RESPONSE
        if not isinstance(data, dict):
            return _error_response(
                "Dữ liệu Order Service trả về không hợp lệ.",
                502,
                is_mutation,
            )

        # 7. RETURN RESPONSE
        return {
            "success": True,
            "data": data,
            "status_code": response.status_code,
            "message": "Order Service xử lý yêu cầu thành công.",
            "outcome_unknown": False,
        }

    except httpx.TimeoutException:
        return _error_response(
            "Order Service phản hồi quá thời gian.",
            504,
            is_mutation,
        )

    except httpx.RequestError:
        return _error_response(
            "Không thể kết nối đến Order Service.",
            503,
            is_mutation,
        )


# ==================== 1. CALCULATE FINAL PRICE ====================
async def calculate_final_price(
    access_token: str,
    items: list[dict],
    coupon_id: int | None = None,
):
    payload = {
        "items": items,
        "couponId": coupon_id,
    }

    result = await _post_request(
        path=f"{AI_API_PREFIX}/calculate-final-price",
        payload=payload,
        access_token=access_token,
    )

    if result["success"] is not True:
        print("[ORDER TOOL] CALCULATE FAILED")
        print("[STATUS CODE]", result.get("status_code"))
        print("[MESSAGE]", result.get("message"))
        print("[DATA]", result.get("data"))
        return result

    data = result["data"]

    # VALIDATE PRICE RESPONSE
    if (
        not isinstance(data.get("products"), list)
        or not isinstance(data.get("notFoundSkus"), list)
        or not isinstance(data.get("totalAmount"), (int, float))
    ):
        return _error_response("Dữ liệu tính giá không hợp lệ.", 502)

    result["message"] = "Tính giá đơn hàng thành công."

    return result


# ==================== 2. CREATE ORDER ====================
async def create_order(
    access_token: str,
    order_data: dict,
):
    result = await _post_request(
        path=f"{API_PREFIX}/order",
        payload=order_data,
        access_token=access_token,
        is_mutation=True,
    )

    if result["success"] is not True:
        return result

    data = result["data"]

    # VALIDATE ORDER RESPONSE
    if (
        not data.get("order_id")
        or not isinstance(data.get("order_code"), str)
        or not data["order_code"].strip()
    ):
        return _error_response(
            "Chưa xác minh được kết quả tạo đơn hàng.",
            502,
            True,
        )

    result["message"] = "Order Service đã tạo đơn hàng thành công."

    return result