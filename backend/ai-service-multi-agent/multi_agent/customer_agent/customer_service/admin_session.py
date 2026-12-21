import os
import httpx

from dotenv import load_dotenv

load_dotenv()

CUSTOMER_SERVICE_URL = os.getenv("CUSTOMER_SERVICE_URL")
API_PREFIX = "/api/v1/admin-session/customer-service/multi-agent"

HTTP_ERROR_MESSAGES = {
    400: "Thông tin tra cứu không hợp lệ.",
    401: "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.",
    403: "Bạn không có quyền tra cứu khách hàng.",
    404: "Không tìm thấy thông tin khách hàng.",
    409: "Dữ liệu đang bị xung đột.",
    429: "Có quá nhiều yêu cầu. Vui lòng thử lại sau.",
}


# ==================== RESPONSE HELPER ====================

def _error_response(message: str, status_code: int | None = None):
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
    # 1. VALIDATE SERVICE CONFIGURATION

    if not CUSTOMER_SERVICE_URL:
        return _error_response(
            "Chưa cấu hình CUSTOMER_SERVICE_URL!", 500
        )

    # 2. BUILD REQUEST

    url = f"{CUSTOMER_SERVICE_URL.rstrip('/')}{API_PREFIX}/{path}"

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

        # 5. HANDLE HTTP ERRORS

        if not response.is_success:
            message = HTTP_ERROR_MESSAGES.get(
                response.status_code,
                "Customer Service không thể xử lý yêu cầu.",
            )

            if (
                response.status_code in (400, 401, 403, 404, 409)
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

        # 6. VALIDATE SUCCESS RESPONSE

        if not isinstance(data, dict):
            return _error_response(
                "Dữ liệu phản hồi từ Customer Service không hợp lệ.",
                502,
            )

        if path == "search-customer":
            if not isinstance(data.get("customers"), list):
                return _error_response(
                    "Danh sách khách hàng không hợp lệ.", 502
                )

        elif path == "customer-detail":
            if (
                not isinstance(data.get("customer_id"), str)
                or not isinstance(data.get("addresses"), list)
            ):
                return _error_response(
                    "Thông tin chi tiết khách hàng không hợp lệ.", 502
                )

        # 7. RETURN RESPONSE

        return {
            "success": True,
            "data": data,
            "status_code": response.status_code,
            "message": "Tra cứu thông tin khách hàng thành công.",
            "outcome_unknown": False,
        }

    except httpx.TimeoutException:
        return _error_response(
            "Customer Service phản hồi quá thời gian.",
            504,
        )

    except httpx.RequestError:
        return _error_response(
            "Không thể kết nối đến Customer Service.",
            503,
        )


# ==================== 1. SEARCH CUSTOMER ====================

async def search_customer(
    access_token: str,
    search: str,
    limit: int = 10,
):
    return await _get(
        path="search-customer",
        access_token=access_token,
        params={
            "search": search,
            "limit": limit,
        },
    )


# ==================== 2. GET CUSTOMER DETAIL ====================

async def get_customer_detail(
    access_token: str,
    customer_id: str | None = None,
    customer_code: str | None = None,
    customer_user_id: str | None = None,
):
    return await _get(
        path="customer-detail",
        access_token=access_token,
        params={
            "customer_id": customer_id,
            "customer_code": customer_code,
            "customer_user_id": customer_user_id,
        },
    )