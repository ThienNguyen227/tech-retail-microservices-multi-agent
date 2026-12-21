import os
import httpx

from dotenv import load_dotenv

load_dotenv()

WARRANTY_SERVICE_URL = os.getenv("WARRANTY_SERVICE_URL")
API_PREFIX = "/api/v1/admin-session/warranty-service/multi-agent"

HTTP_ERROR_MESSAGES = {
    400: "Mã phiếu bảo hành không hợp lệ.",
    401: "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.",
    403: "Bạn không có quyền tra cứu bảo hành.",
    404: "Không tìm thấy phiếu bảo hành.",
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


# ==================== 1. GET WARRANTY DETAIL ====================

async def get_warranty_detail(
    access_token: str,
    warranty_code: str,
):
    # 1. VALIDATE CONFIGURATION

    if not WARRANTY_SERVICE_URL:
        return _error_response(
            "Chưa cấu hình WARRANTY_SERVICE_URL.", 500
        )

    # 2. BUILD REQUEST

    url = (
        f"{WARRANTY_SERVICE_URL.rstrip('/')}"
        f"{API_PREFIX}/warranty-detail"
    )

    headers = {
        "Authorization": f"Bearer {access_token}",
    }

    params = {
        "warranty_code": warranty_code,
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
                "Warranty Service không thể xử lý yêu cầu.",
            )

            if (
                response.status_code in (400, 401, 403, 404)
                and isinstance(data, dict)
            ):
                api_message = data.get("message")

                if isinstance(api_message, str) and api_message.strip():
                    message = api_message

            return _error_response(
                message,
                response.status_code,
            )

        # 6. VALIDATE RESPONSE

        if (
            not isinstance(data, dict)
            or type(data.get("warranty_id")) is not int
            or not isinstance(data.get("requests"), list)
        ):
            return _error_response(
                "Dữ liệu bảo hành không hợp lệ.", 502
            )

        if data.get("warranty_code") != warranty_code:
            return _error_response(
                "Không thể xác minh phiếu bảo hành.", 502
            )

        # 7. RETURN RESPONSE

        return {
            "success": True,
            "data": data,
            "status_code": response.status_code,
            "message": "Tra cứu bảo hành thành công.",
            "outcome_unknown": False,
        }

    except httpx.TimeoutException:
        return _error_response(
            "Warranty Service phản hồi quá thời gian.", 504
        )

    except httpx.RequestError:
        return _error_response(
            "Không thể kết nối đến Warranty Service.", 503
        )