import os

import httpx
from dotenv import load_dotenv

load_dotenv()

USER_SERVICE_URL = os.getenv("USER_SERVICE_URL")
API_PREFIX = "/api/v1/admin-session/user-service/multi-agent"

HTTP_ERROR_MESSAGES = {
    400: "Tham số truy vấn không hợp lệ.",
    401: "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.",
    403: "Bạn không có quyền truy vấn thông tin này.",
    404: "Không tìm thấy dữ liệu.",
    429: "Có quá nhiều yêu cầu. Vui lòng thử lại sau.",
}


# ==================== COMMON HELPERS ====================

def _error_response(message: str, status_code: int | None = None):
    return {
        "success": False,
        "data": None,
        "status_code": status_code,
        "message": message,
        "outcome_unknown": False,
    }


async def _get(
    endpoint: str,
    access_token: str,
    params: dict | None = None,
    *,
    expected_key: str,
    expected_type: type,
):
    if not USER_SERVICE_URL:
        return _error_response("Chưa cấu hình USER_SERVICE_URL.", 500)

    url = f"{USER_SERVICE_URL.rstrip('/')}{API_PREFIX}/{endpoint}"
    headers = {"Authorization": f"Bearer {access_token}"}
    query = {
        key: value
        for key, value in (params or {}).items()
        if value is not None
    }

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.get(url, headers=headers, params=query)

        try:
            data = response.json()
        except ValueError:
            data = None

        if not response.is_success:
            message = HTTP_ERROR_MESSAGES.get(
                response.status_code,
                "User Service không thể xử lý yêu cầu.",
            )

            if (
                response.status_code in (400, 401, 403, 404)
                and isinstance(data, dict)
            ):
                api_message = data.get("message")
                if isinstance(api_message, str) and api_message.strip():
                    message = api_message
                elif isinstance(api_message, list) and api_message:
                    message = "; ".join(str(item) for item in api_message)

            return _error_response(message, response.status_code)

        if (
            not isinstance(data, dict)
            or not isinstance(data.get(expected_key), expected_type)
        ):
            return _error_response("Dữ liệu User Service không hợp lệ.", 502)

        if expected_type is str and not data[expected_key].strip():
            return _error_response("Dữ liệu định danh không hợp lệ.", 502)

        return {
            "success": True,
            "data": data,
            "status_code": response.status_code,
            "message": "Tra cứu thông tin thành công.",
            "outcome_unknown": False,
        }

    except httpx.TimeoutException:
        return _error_response("User Service phản hồi quá thời gian.", 504)

    except httpx.RequestError:
        return _error_response("Không thể kết nối đến User Service.", 503)


# ==================== 1. GET ACCOUNT INFORMATION ====================

async def get_account_information(access_token: str):
    return await _get(
        "account-information",
        access_token,
        expected_key="user_id",
        expected_type=str,
    )


# ==================== 2. SEARCH USER ====================

async def search_user(
    access_token: str,
    phones: list[str] | None = None,
    emails: list[str] | None = None,
):
    return await _get(
        "search-user",
        access_token,
        params={"phones": phones, "emails": emails},
        expected_key="users",
        expected_type=list,
    )


# ==================== 3. GET EMPLOYEE LIST ====================

async def get_employee_list(
    access_token: str,
    search: str | None = None,
    branch_id: int | None = None,
    limit: int = 10,
):
    return await _get(
        "employee-list",
        access_token,
        params={"search": search, "branch_id": branch_id, "limit": limit},
        expected_key="employees",
        expected_type=list,
    )


# ==================== 4. GET EMPLOYEE DETAIL ====================

async def get_employee_detail(
    access_token: str,
    employee_id: str | None = None,
    employee_code: str | None = None,
):
    return await _get(
        "employee-detail",
        access_token,
        params={"employeeId": employee_id, "employee_code": employee_code},
        expected_key="employee_id",
        expected_type=str,
    )
