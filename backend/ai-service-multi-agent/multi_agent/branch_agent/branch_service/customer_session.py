import os
import re
import httpx

from dotenv import load_dotenv

load_dotenv()

BRANCH_SERVICE_URL = os.getenv("BRANCH_SERVICE_URL")
API_PREFIX = "/api/v1/customer-session/branch-service/multi-agent"

HTTP_ERROR_MESSAGES = {
    400: "Thông tin chi nhánh không hợp lệ.",
    401: "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.",
    403: "Bạn không có quyền thực hiện thao tác này.",
    404: "Không tìm thấy chi nhánh hoặc địa chỉ chi nhánh.",
    409: "Chi nhánh hiện không hoạt động.",
    429: "Có quá nhiều yêu cầu. Vui lòng thử lại sau.",
}

DAYS_OF_WEEK = {
    "MONDAY",
    "TUESDAY",
    "WEDNESDAY",
    "THURSDAY",
    "FRIDAY",
    "SATURDAY",
    "SUNDAY",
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


# ==================== VALIDATE BRANCH ID ====================
def _is_valid_branch_id(branch_id: str):
    return (
        isinstance(branch_id, str)
        and len(branch_id) <= 19
        and re.fullmatch(r"[1-9][0-9]*", branch_id) is not None
        and int(branch_id) <= 9223372036854775807
    )


# ==================== VALIDATE BRANCH DATA ====================
def _is_valid_branch(data):
    if not isinstance(data, dict):
        return False

    if not _is_valid_branch_id(data.get("branchId")):
        return False

    required_fields = [
        "branchName",
        "addressLine",
        "ward",
        "province",
    ]

    return all(
        isinstance(data.get(field), str)
        and data[field].strip()
        for field in required_fields
    )


# ==================== VALIDATE TIME ====================
def _is_valid_time(value):
    return (
        value is None
        or (
            isinstance(value, str)
            and re.fullmatch(
                r"(?:[01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9]",
                value,
            ) is not None
        )
    )


# ==================== VALIDATE BUSINESS HOURS ====================
def _is_valid_business_hours(business_hours):
    if not isinstance(business_hours, list):
        return False

    visited_days = set()

    for item in business_hours:
        if not isinstance(item, dict):
            return False

        required_fields = {
            "dayOfWeek",
            "openTime",
            "closeTime",
            "isClosed",
        }

        if not required_fields.issubset(item):
            return False

        day = item["dayOfWeek"]
        is_closed = item["isClosed"]
        open_time = item["openTime"]
        close_time = item["closeTime"]

        # VALIDATE DAY
        if (
            not isinstance(day, str)
            or day not in DAYS_OF_WEEK
            or day in visited_days
        ):
            return False

        visited_days.add(day)

        # VALIDATE CLOSED STATUS
        if not isinstance(is_closed, bool):
            return False

        # VALIDATE TIME
        if not _is_valid_time(open_time):
            return False

        if not _is_valid_time(close_time):
            return False

        # CLOSED DAY MUST NOT HAVE OPENING HOURS
        if is_closed and (
            open_time is not None
            or close_time is not None
        ):
            return False

    return True


# ==================== VALIDATE BRANCH DETAIL ====================
def _is_valid_branch_detail(data):
    if not _is_valid_branch(data):
        return False

    required_fields = [
        "branchCode",
        "branchPhone",
        "branchEmail",
    ]

    if not all(
        isinstance(data.get(field), str)
        for field in required_fields
    ):
        return False

    if data.get("branchStatus") != "ACTIVE":
        return False

    if not _is_valid_business_hours(
        data.get("businessHours")
    ):
        return False

    return True


# ==================== GET REQUEST ====================
async def _get_request(
    endpoint: str,
    access_token: str,
):
    # 1. VALIDATE SERVICE CONFIGURATION

    if not BRANCH_SERVICE_URL:
        return _error_response(
            "Chưa cấu hình BRANCH_SERVICE_URL!",
            500,
        )

    # 2. BUILD REQUEST

    url = (
        f"{BRANCH_SERVICE_URL.rstrip('/')}"
        f"{API_PREFIX}{endpoint}"
    )

    headers = {
        "Authorization": f"Bearer {access_token}"
    }

    # 3. CALL API

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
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
                "Branch Service không thể xử lý yêu cầu.",
            )

            return _error_response(
                message,
                response.status_code,
            )

        # 6. VALIDATE RESPONSE

        if (
            not isinstance(data, dict)
            or data.get("success") is not True
            or "data" not in data
        ):
            return _error_response(
                "Dữ liệu từ Branch Service không hợp lệ.",
                502,
            )

        # 7. RETURN RESPONSE

        return {
            "success": True,
            "data": data["data"],
            "status_code": response.status_code,
            "message": "Tra cứu chi nhánh thành công.",
            "outcome_unknown": False,
        }

    except httpx.TimeoutException:
        return _error_response(
            "Branch Service phản hồi quá thời gian.",
            504,
        )

    except httpx.RequestError:
        return _error_response(
            "Không thể kết nối đến Branch Service.",
            503,
        )


# ==================== 1. GET BRANCH LIST ====================
async def get_branch_list(access_token: str):
    # 1. CALL API

    result = await _get_request(
        endpoint="/branch-list",
        access_token=access_token,
    )

    # 2. HANDLE API ERROR

    if result["success"] is not True:
        return result

    # 3. VALIDATE BRANCH LIST

    branches = result["data"]

    if (
        not isinstance(branches, list)
        or not all(
            _is_valid_branch(branch)
            for branch in branches
        )
    ):
        return _error_response(
            "Danh sách chi nhánh không hợp lệ.",
            502,
        )

    # 4. RETURN RESPONSE

    return {
        **result,
        "total": len(branches),
        "message": "Lấy danh sách chi nhánh thành công.",
    }


# ==================== 2. GET BRANCH DETAIL ====================
async def get_branch_detail(
    access_token: str,
    branch_id: str,
):
    # 1. VALIDATE BRANCH ID

    if not _is_valid_branch_id(branch_id):
        return _error_response(
            "Branch ID không hợp lệ.",
            400,
        )

    # 2. CALL API

    result = await _get_request(
        endpoint=f"/branch-detail/{branch_id}",
        access_token=access_token,
    )

    # 3. HANDLE API ERROR

    if result["success"] is not True:
        return result

    # 4. VALIDATE BRANCH DETAIL

    data = result["data"]

    if not _is_valid_branch_detail(data):
        return _error_response(
            "Dữ liệu chi tiết chi nhánh không hợp lệ.",
            502,
        )

    # 5. VERIFY BRANCH ID

    if data["branchId"] != branch_id:
        return _error_response(
            "Không thể xác minh chi nhánh.",
            502,
        )

    # 6. RETURN RESPONSE

    return {
        **result,
        "message": "Lấy chi tiết chi nhánh thành công.",
    }