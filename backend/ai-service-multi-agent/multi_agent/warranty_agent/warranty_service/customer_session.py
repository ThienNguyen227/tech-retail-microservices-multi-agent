import os
import httpx

from dotenv import load_dotenv

load_dotenv()

WARRANTY_SERVICE_URL = os.getenv("WARRANTY_SERVICE_URL")
API_PREFIX = "/api/v1/customer-session/warranty-service/multi-agent"

HTTP_ERROR_MESSAGES = {
    400: "Thông tin tra cứu bảo hành không hợp lệ.",
    401: "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.",
    403: "Bạn không có quyền tra cứu thông tin bảo hành.",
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


# ==================== GET REQUEST ====================
async def _get_request(
    endpoint: str,
    access_token: str,
    params: dict,
    success_message: str,
):
    # 1. VALIDATE SERVICE CONFIGURATION
    if not WARRANTY_SERVICE_URL:
        return _error_response(
            "Chưa cấu hình WARRANTY_SERVICE_URL!",
            500,
        )

    # 2. BUILD REQUEST
    url = (
        f"{WARRANTY_SERVICE_URL.rstrip('/')}"
        f"{API_PREFIX}/{endpoint}"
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
                "Warranty Service không thể xử lý yêu cầu.",
            )

            return _error_response(
                message,
                response.status_code,
            )

        # 6. VALIDATE RESPONSE
        if not isinstance(data, dict):
            return _error_response(
                "Dữ liệu bảo hành không hợp lệ.",
                502,
            )

        # 7. RETURN RESPONSE
        return {
            "success": True,
            "data": data,
            "status_code": response.status_code,
            "message": success_message,
            "outcome_unknown": False,
        }

    except httpx.TimeoutException:
        return _error_response(
            "Warranty Service phản hồi quá thời gian.",
            504,
        )

    except httpx.RequestError:
        return _error_response(
            "Không thể kết nối đến Warranty Service.",
            503,
        )


# ==================== 1. GET WARRANTY LIST ====================
async def get_warranty_list(
    access_token: str,
    status: str | None = None,
    limit: int = 10,
):
    # 1. BUILD PARAMS
    params = {
        "limit": limit,
    }

    if status is not None:
        params["status"] = status

    # 2. CALL API
    result = await _get_request(
        endpoint="warranty-list",
        access_token=access_token,
        params=params,
        success_message="Tra cứu danh sách bảo hành thành công.",
    )

    # 3. HANDLE API ERROR
    if result["success"] is not True:
        return result

    # 4. VALIDATE RESPONSE
    data = result["data"]
    warranties = data.get("data")

    if (
        not isinstance(warranties, list)
        or type(data.get("total")) is not int
        or type(data.get("returned")) is not int
        or data["total"] < len(warranties)
        or data["returned"] != len(warranties)
        or len(warranties) > limit
        or any(
            not isinstance(item, dict)
            for item in warranties
        )
    ):
        return _error_response(
            "Danh sách bảo hành không hợp lệ.",
            502,
        )

    return result


# ==================== 2. GET WARRANTY DETAIL ====================
async def get_warranty_detail(
    access_token: str,
    warranty_code: str,
):
    # 1. BUILD PARAMS
    params = {
        "warrantyCode": warranty_code,
    }

    # 2. CALL API
    result = await _get_request(
        endpoint="warranty-detail",
        access_token=access_token,
        params=params,
        success_message="Tra cứu chi tiết bảo hành thành công.",
    )

    # 3. HANDLE API ERROR
    if result["success"] is not True:
        return result

    # 4. VALIDATE RESPONSE
    data = result["data"]

    if (
        data.get("warranty_code") != warranty_code
        or not isinstance(data.get("requests"), list)
    ):
        return _error_response(
            "Chi tiết phiếu bảo hành không hợp lệ.",
            502,
        )

    return result