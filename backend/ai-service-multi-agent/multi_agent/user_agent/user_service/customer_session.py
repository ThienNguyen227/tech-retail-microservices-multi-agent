import os
import httpx

from dotenv import load_dotenv

load_dotenv()

USER_SERVICE_URL = os.getenv("USER_SERVICE_URL")
API_PREFIX = "/api/v1/customer-session/user-service/multi-agent"

HTTP_ERROR_MESSAGES = {
    400: "Thông tin tài khoản không hợp lệ.",
    401: "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.",
    403: "Bạn không có quyền thực hiện thao tác này.",
    404: "Không tìm thấy tài khoản.",
    409: "Thông tin tài khoản bị trùng lặp.",
    429: "Có quá nhiều yêu cầu. Vui lòng thử lại sau.",
}


# ==================== ERROR RESPONSE ====================
def _error_response(message: str, status_code: int | None = None, outcome_unknown: bool = False):
    return {
        "success": False,
        "data": None,
        "status_code": status_code,
        "message": message,
        "outcome_unknown": outcome_unknown,
    }


# ==================== 1. GET ACCOUNT INFORMATION ====================
async def get_account_information(access_token: str):
    # 1. VALIDATE SERVICE CONFIGURATION
    if not USER_SERVICE_URL:
        return _error_response("Chưa cấu hình USER_SERVICE_URL!", 500)

    # 2. BUILD REQUEST
    url = f"{USER_SERVICE_URL.rstrip('/')}{API_PREFIX}/account-information"
    headers = {"Authorization": f"Bearer {access_token}"}

    # 3. CALL API
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.get(url, headers=headers)

        # 4. PARSE RESPONSE
        try:
            data = response.json()
        except ValueError:
            data = None

        # 5. HANDLE HTTP ERRORS
        if not response.is_success:
            message = HTTP_ERROR_MESSAGES.get(
                response.status_code,
                "User Service không thể xử lý yêu cầu.",
            )

            if response.status_code in (400, 401, 403) and isinstance(data, dict):
                api_message = data.get("message")

                if isinstance(api_message, str) and api_message.strip():
                    message = api_message
                elif isinstance(api_message, list) and api_message:
                    message = "; ".join(str(item) for item in api_message)

            return _error_response(message, response.status_code)

        # 6. VALIDATE RESPONSE
        if (
            not isinstance(data, dict)
            or not isinstance(data.get("user_id"), str)
            or not data["user_id"].strip()
        ):
            return _error_response("Dữ liệu tài khoản không hợp lệ.", 502)

        # 7. RETURN RESPONSE
        return {
            "success": True,
            "data": data,
            "status_code": response.status_code,
            "message": "Lấy thông tin tài khoản thành công.",
            "outcome_unknown": False,
        }

    except httpx.TimeoutException:
        return _error_response("User Service phản hồi quá thời gian.", 504)

    except httpx.RequestError:
        return _error_response("Không thể kết nối đến User Service.", 503)


# ==================== 2. UPDATE ACCOUNT INFORMATION ====================
async def update_account_information(access_token: str, user_name: str | None = None, user_phone: str | None = None):
    # 1. VALIDATE SERVICE CONFIGURATION
    if not USER_SERVICE_URL:
        return _error_response("Chưa cấu hình USER_SERVICE_URL!", 500)

    # 2. BUILD PAYLOAD
    payload = {}

    if user_name is not None:
        payload["user_name"] = user_name

    if user_phone is not None:
        payload["user_phone"] = user_phone

    # 3. BUILD REQUEST
    url = f"{USER_SERVICE_URL.rstrip('/')}{API_PREFIX}/account-information"
    headers = {"Authorization": f"Bearer {access_token}"}

    # 4. CALL API
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.patch(url, json=payload, headers=headers)

        # 5. PARSE RESPONSE
        try:
            data = response.json()
        except ValueError:
            data = None

        # 6. HANDLE HTTP ERRORS
        if not response.is_success:
            message = HTTP_ERROR_MESSAGES.get(
                response.status_code,
                "User Service không thể xử lý yêu cầu.",
            )

            if response.status_code in (400, 401, 403, 409) and isinstance(data, dict):
                api_message = data.get("message")

                if isinstance(api_message, str) and api_message.strip():
                    message = api_message
                elif isinstance(api_message, list) and api_message:
                    message = "; ".join(str(item) for item in api_message)

            outcome_unknown = response.status_code >= 500

            if outcome_unknown:
                message += " Cần kiểm tra lại thông tin trước khi cập nhật lại."

            return _error_response(message, response.status_code, outcome_unknown)

        # 7. VALIDATE RESPONSE
        if (
            not isinstance(data, dict)
            or not isinstance(data.get("user_id"), str)
            or not data["user_id"].strip()
        ):
            return _error_response("Dữ liệu tài khoản không hợp lệ.", 502, True)

        # 8. VERIFY PATCH RESPONSE
        for key, value in payload.items():
            if data.get(key) != value:
                return _error_response("Chưa xác minh được kết quả cập nhật.", 502, True)

        # 9. RETURN RESPONSE
        return {
            "success": True,
            "data": data,
            "status_code": response.status_code,
            "message": "User Service đã phản hồi cập nhật thành công.",
            "outcome_unknown": False,
        }

    except httpx.TimeoutException:
        return _error_response(
            "User Service phản hồi quá thời gian. Chưa xác định được kết quả cập nhật.",
            504,
            True,
        )

    except httpx.RequestError:
        return _error_response(
            "Không thể kết nối đến User Service. Cần kiểm tra lại kết quả cập nhật.",
            503,
            True,
        )