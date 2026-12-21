import os
import httpx

from dotenv import load_dotenv

load_dotenv()

BRANCH_SERVICE_URL = os.getenv("BRANCH_SERVICE_URL")
API_PREFIX = "/api/v1/admin-session/branch-service/multi-agent"

HTTP_ERROR_MESSAGES = {
    400: "Thông tin tra cứu không hợp lệ.",
    401: "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.",
    403: "Bạn không có quyền tra cứu chi nhánh.",
    404: "Không tìm thấy chi nhánh.",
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

    if not BRANCH_SERVICE_URL:
        return _error_response(
            "Chưa cấu hình BRANCH_SERVICE_URL.", 500
        )

    # 2. BUILD REQUEST

    url = f"{BRANCH_SERVICE_URL.rstrip('/')}{API_PREFIX}/{path}"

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
                "Branch Service không thể xử lý yêu cầu.",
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
                "Dữ liệu từ Branch Service không hợp lệ.", 502
            )

        if path == "branch-list":
            if not isinstance(data.get("branches"), list):
                return _error_response(
                    "Danh sách chi nhánh không hợp lệ.", 502
                )

        elif path == "branch-detail":
            if (
                not isinstance(data.get("branch_id"), str)
                or not isinstance(data.get("businessHours"), list)
            ):
                return _error_response(
                    "Thông tin chi nhánh không hợp lệ.", 502
                )

        # 7. RETURN RESPONSE

        return {
            "success": True,
            "data": data,
            "status_code": response.status_code,
            "message": "Tra cứu chi nhánh thành công.",
            "outcome_unknown": False,
        }

    except httpx.TimeoutException:
        return _error_response(
            "Branch Service phản hồi quá thời gian.", 504
        )

    except httpx.RequestError:
        return _error_response(
            "Không thể kết nối đến Branch Service.", 503
        )


# ==================== 1. GET BRANCH LIST ====================

async def get_branch_list(
    access_token: str,
    search: str | None = None,
    status: str | None = None,
    limit: int = 10,
):
    return await _get(
        path="branch-list",
        access_token=access_token,
        params={
            "search": search,
            "status": status,
            "limit": limit,
        },
    )


# ==================== 2. GET BRANCH DETAIL ====================

async def get_branch_detail(
    access_token: str,
    branch_id: str | None = None,
    branch_code: str | None = None,
):
    return await _get(
        path="branch-detail",
        access_token=access_token,
        params={
            "branch_id": branch_id,
            "branch_code": branch_code,
        },
    )