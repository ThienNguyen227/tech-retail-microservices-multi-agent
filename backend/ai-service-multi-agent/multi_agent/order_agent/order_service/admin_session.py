import os
import httpx

from dotenv import load_dotenv

load_dotenv()

ORDER_SERVICE_URL = os.getenv("ORDER_SERVICE_URL")
API_PREFIX = "/api/v1/admin-session/order-service/multi-agent"

HTTP_ERROR_MESSAGES = {
    400: "Thông tin tra cứu không hợp lệ.",
    401: "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.",
    403: "Bạn không có quyền tra cứu đơn hàng.",
    404: "Không tìm thấy đơn hàng.",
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
        "outcome_unknown": False,
    }


# ==================== HTTP REQUEST ====================

async def _get(
    path: str,
    access_token: str,
    params: dict | None = None,
):
    # 1. VALIDATE CONFIGURATION

    if not ORDER_SERVICE_URL:
        return _error_response(
            "Chưa cấu hình ORDER_SERVICE_URL.", 500
        )

    # 2. BUILD REQUEST

    url = f"{ORDER_SERVICE_URL.rstrip('/')}{API_PREFIX}/{path}"

    headers = {
        "Authorization": f"Bearer {access_token}",
    }

    params = {
        key: value
        for key, value in (params or {}).items()
        if value is not None
    }

    try:
        # 3. CALL API

        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.get(
                url,
                headers=headers,
                params=params,
            )

        # 4. PARSE RESPONSE

        try:
            data = response.json()
        except ValueError:
            data = None

        # 5. HANDLE HTTP ERROR

        if not response.is_success:
            message = HTTP_ERROR_MESSAGES.get(
                response.status_code,
                "Order Service không thể xử lý yêu cầu.",
            )

            if (
                response.status_code in (400, 401, 403, 404)
                and isinstance(data, dict)
            ):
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

        # 6. VALIDATE RESPONSE

        if not isinstance(data, dict):
            return _error_response(
                "Dữ liệu từ Order Service không hợp lệ.", 502
            )

        if path == "order-list":
            if not isinstance(data.get("orders"), list):
                return _error_response(
                    "Danh sách đơn hàng không hợp lệ.", 502
                )

        elif path == "order-detail":
            if (
                type(data.get("order_id")) is not int
                or not isinstance(data.get("order_item"), list)
            ):
                return _error_response(
                    "Thông tin chi tiết đơn hàng không hợp lệ.", 502
                )

            if (
                "order_id" in params
                and data["order_id"] != params["order_id"]
            ) or (
                "order_code" in params
                and data.get("order_code") != params["order_code"]
            ):
                return _error_response(
                    "Không thể xác minh đơn hàng.", 502
                )

        # 7. RETURN RESPONSE

        return {
            "success": True,
            "data": data,
            "status_code": response.status_code,
            "message": "Tra cứu đơn hàng thành công.",
            "outcome_unknown": False,
        }

    except httpx.TimeoutException:
        return _error_response(
            "Order Service phản hồi quá thời gian.", 504
        )

    except httpx.RequestError:
        return _error_response(
            "Không thể kết nối đến Order Service.", 503
        )


# ==================== 1. GET ORDER LIST ====================

async def get_order_list(
    access_token: str,
    order_id: int | None = None,
    order_code: str | None = None,
    order_recipient_name: str | None = None,
    order_recipient_phone: str | None = None,
    user_id: int | None = None,
    branch_id: int | None = None,
    limit: int = 10,
):
    return await _get(
        path="order-list",
        access_token=access_token,
        params={
            "order_id": order_id,
            "order_code": order_code,
            "order_recipient_name": order_recipient_name,
            "order_recipient_phone": order_recipient_phone,
            "user_id": user_id,
            "branch_id": branch_id,
            "limit": limit,
        },
    )


# ==================== 2. GET ORDER DETAIL ====================

async def get_order_detail(
    access_token: str,
    order_id: int | None = None,
    order_code: str | None = None,
):
    return await _get(
        path="order-detail",
        access_token=access_token,
        params={
            "order_id": order_id,
            "order_code": order_code,
        },
    )