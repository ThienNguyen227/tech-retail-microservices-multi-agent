import os
import re

import httpx
from dotenv import load_dotenv

load_dotenv()

USER_SERVICE_URL = os.getenv("USER_SERVICE_URL")

MAX_SEARCH_VALUES = 100


# ============================================================
# ERROR RESPONSE
# ============================================================

def _error_response(
    message: str,
    status_code: int | None = None,
    detail=None,
):
    response = {
        "success": False,
        "found": False,
        "total": 0,
        "users": [],
        "message": message,
    }

    if status_code is not None:
        response["status_code"] = status_code

    if detail is not None:
        response["detail"] = detail

    return response


# ============================================================
# NORMALIZE SEARCH VALUES
# ============================================================

def _normalize_values(
    values: list[str] | None,
    lowercase: bool = False,
) -> list[str]:

    if values is None:
        return []

    if not isinstance(values, list):
        raise ValueError(
            "Tham số tìm kiếm phải là danh sách."
        )

    normalized = []

    for value in values:

        if not isinstance(value, str):
            raise ValueError(
                "Giá trị tìm kiếm phải là chuỗi."
            )

        value = value.strip()

        if lowercase:
            value = value.lower()

        if value:
            normalized.append(value)

    # Loại bỏ giá trị trùng lặp
    return list(dict.fromkeys(normalized))


# ============================================================
# SEARCH USER
# ============================================================

async def search_user(
    phones: list[str] | None = None,
    emails: list[str] | None = None,
    access_token: str | None = None,
):
    """
    Gọi User Service để tra cứu một hoặc nhiều tài khoản.
    """

    # ========================================================
    # 1. VALIDATE SERVICE CONFIGURATION
    # ========================================================

    if not USER_SERVICE_URL:
        return _error_response(
            "Chưa cấu hình USER_SERVICE_URL."
        )

    # ========================================================
    # 2. VALIDATE ACCESS TOKEN
    # ========================================================

    if (
        not isinstance(access_token, str)
        or not access_token.strip()
    ):
        return _error_response(
            "Không tìm thấy Access Token hợp lệ.",
            401,
        )

    token = access_token.strip()

    if token.lower().startswith("bearer "):
        token = token[7:].strip()

    if not token:
        return _error_response(
            "Access Token không hợp lệ.",
            401,
        )

    # ========================================================
    # 3. NORMALIZE SEARCH PARAMETERS
    # ========================================================

    try:
        normalized_phones = _normalize_values(
            phones
        )

        normalized_emails = _normalize_values(
            emails,
            lowercase=True,
        )

    except ValueError as error:
        return _error_response(
            str(error),
            400,
        )

    # ========================================================
    # 4. VALIDATE SEARCH LIMIT
    # ========================================================

    if (
        len(normalized_phones) +
        len(normalized_emails) > MAX_SEARCH_VALUES
    ):
        return _error_response(
            "Danh sách tìm kiếm không được vượt quá 100 phần tử.",
            400,
        )

    # Không bắt buộc phones hoặc emails vì CUSTOMER
    # có thể tra cứu chính mình thông qua JWT.

    # ========================================================
    # 5. BUILD REQUEST PARAMETERS
    # ========================================================

    params: list[tuple[str, str]] = []

    for phone in normalized_phones:
        params.append(("phones", phone))

    for email in normalized_emails:
        params.append(("emails", email))

    url = (
        f"{USER_SERVICE_URL.rstrip('/')}"
        "/api/v1/ai/user-service/search"
    )

    headers = {
        "Authorization": f"Bearer {token}",
    }

    # ========================================================
    # 6. CALL USER SERVICE
    # ========================================================

    try:
        async with httpx.AsyncClient(
            timeout=15.0
        ) as client:

            response = await client.get(
                url,
                params=params,
                headers=headers,
            )

        # ====================================================
        # 7. PARSE RESPONSE
        # ====================================================

        try:
            data = response.json()

        except ValueError:
            data = None

        # ====================================================
        # 8. HANDLE AUTHENTICATION AND AUTHORIZATION
        # ====================================================

        if response.status_code == 401:
            return _error_response(
                "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.",
                401,
                data,
            )

        if response.status_code == 403:
            return _error_response(
                "Bạn không có quyền thực hiện truy vấn này.",
                403,
                data,
            )

        # ====================================================
        # 9. HANDLE HTTP ERRORS
        # ====================================================

        if response.is_error:

            message = (
                "Đã xảy ra lỗi khi tìm kiếm tài khoản."
            )

            if isinstance(data, dict):

                api_message = data.get("message")

                if isinstance(api_message, str):
                    message = api_message

            return _error_response(
                message,
                response.status_code,
                data,
            )

        # ====================================================
        # 10. VALIDATE RESPONSE
        # ====================================================

        if not isinstance(data, dict):
            return _error_response(
                "Dữ liệu trả về từ User Service không hợp lệ."
            )

        users = data.get("users")

        if not isinstance(users, list):
            return _error_response(
                "Danh sách tài khoản trả về không hợp lệ."
            )

        total = data.get("total", len(users))

        if (
            isinstance(total, bool)
            or not isinstance(total, int)
            or total != len(users)
        ):
            return _error_response(
                "Tổng số tài khoản trả về không hợp lệ."
            )

        # ====================================================
        # 11. RETURN RESULT
        # ====================================================

        return {
            "success": True,
            "found": len(users) > 0,
            "total": total,
            "users": users,
            "message": (
                "Tìm thấy tài khoản người dùng."
                if users
                else "Không tìm thấy tài khoản người dùng phù hợp."
            ),
        }

    except httpx.TimeoutException:
        return _error_response(
            "User Service phản hồi quá thời gian."
        )

    except httpx.RequestError:
        return _error_response(
            "Không thể kết nối đến User Service."
        )


# ============================================================
# UPDATE ACCOUNT INFORMATION
# ============================================================

async def update_account_information(
    user_name: str | None = None,
    user_phone: str | None = None,
    access_token: str | None = None,
):
    """Cập nhật tên tài khoản và/hoặc số điện thoại qua User Service."""

    def error_response(
        message: str,
        status_code: int | None = None,
        detail=None,
    ):
        result = {
            "success": False,
            "data": None,
            "message": message,
        }
        if status_code is not None:
            result["status_code"] = status_code
        if detail is not None:
            result["detail"] = detail
        return result

    # 1. VALIDATE SERVICE CONFIGURATION AND AUTHENTICATION
    if not USER_SERVICE_URL:
        return error_response("Chưa cấu hình USER_SERVICE_URL.")

    if not isinstance(access_token, str) or not access_token.strip():
        return error_response("Không tìm thấy Access Token hợp lệ.", 401)

    token = access_token.strip()
    if token.lower().startswith("bearer "):
        token = token[7:].strip()

    if not token or token.lower() == "bearer":
        return error_response("Access Token không hợp lệ.", 401)

    # 2. VALIDATE INPUT (chỉ gửi trường cần cập nhật)
    payload = {}

    if user_name is not None:
        if not isinstance(user_name, str):
            return error_response("Tên tài khoản phải là chuỗi.", 400)

        user_name = user_name.strip()
        if not 1 <= len(user_name) <= 50:
            return error_response(
                "Tên tài khoản phải từ 1 đến 50 ký tự.", 400
            )
        payload["user_name"] = user_name

    if user_phone is not None:
        if not isinstance(user_phone, str):
            return error_response("Số điện thoại phải là chuỗi.", 400)

        user_phone = user_phone.strip()
        if not re.fullmatch(r"[0-9]{10,11}", user_phone):
            return error_response(
                "Số điện thoại phải có từ 10 đến 11 chữ số.", 400
            )
        payload["user_phone"] = user_phone

    if not payload:
        return error_response(
            "Vui lòng cung cấp ít nhất một thông tin cần cập nhật.", 400
        )

    # 3. CALL USER SERVICE
    url = (
        f"{USER_SERVICE_URL.rstrip('/')}"
        "/api/v1/customer-session/user-service/account-information"
    )
    headers = {"Authorization": f"Bearer {token}"}

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.patch(url, json=payload, headers=headers)

        # 4. PARSE RESPONSE
        try:
            data = response.json()
        except ValueError:
            data = None

        # 5. HANDLE HTTP ERRORS
        if not response.is_success:
            default_messages = {
                400: "Thông tin cập nhật không hợp lệ.",
                401: "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.",
                403: "Bạn không có quyền cập nhật thông tin tài khoản.",
                409: "Số điện thoại đã được sử dụng!",
            }
            message = default_messages.get(
                response.status_code,
                "Không thể xác nhận cập nhật thông tin tài khoản.",
            )
            if isinstance(data, dict):
                api_message = data.get("message")
                if isinstance(api_message, str) and api_message.strip():
                    message = api_message
                elif isinstance(api_message, list) and api_message:
                    message = "; ".join(map(str, api_message))

            if response.status_code >= 500:
                message += " Cần kiểm tra lại tài khoản trước khi thử lại."

            return error_response(message, response.status_code, data)

        # 6. VALIDATE RESPONSE
        if (
            not isinstance(data, dict)
            or not isinstance(data.get("user_id"), str)
            or not data["user_id"].strip()
            or any(data.get(key) != value for key, value in payload.items())
        ):
            return error_response(
                "Chưa xác minh được kết quả cập nhật. "
                "Cần kiểm tra lại tài khoản trước khi thử lại.",
                response.status_code,
            )

        # 7. RETURN RESULT
        return {
            "success": True,
            "data": data,
            "message": "Cập nhật thông tin tài khoản thành công.",
            "status_code": response.status_code,
        }

    except httpx.TimeoutException:
        return error_response(
            "User Service phản hồi quá thời gian. "
            "Chưa xác định được kết quả cập nhật; cần kiểm tra lại tài khoản."
        )

    except httpx.RequestError:
        return error_response(
            "Không thể kết nối đến User Service. "
            "Chưa xác định được kết quả cập nhật; cần kiểm tra lại tài khoản."
        )
