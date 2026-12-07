import os
import httpx

from dotenv import load_dotenv

load_dotenv()

CUSTOMER_SERVICE_URL = os.getenv("CUSTOMER_SERVICE_URL")
API_PREFIX = "/api/v1/customer-session/customer-service/multi-agent"

HTTP_ERROR_MESSAGES = {
    400: "Thông tin khách hàng không hợp lệ.",
    401: "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.",
    403: "Bạn không có quyền thực hiện thao tác này.",
    404: "Không tìm thấy thông tin khách hàng hoặc địa chỉ.",
    409: "Dữ liệu đang bị xung đột. Vui lòng thử lại sau.",
    429: "Có quá nhiều yêu cầu. Vui lòng thử lại sau.",
}


# ==================== RESPONSE HELPER ====================
def _error_response(message: str, status_code: int | None = None, outcome_unknown: bool = False):
    return {
        "success": False,
        "data": None,
        "status_code": status_code,
        "message": message,
        "outcome_unknown": outcome_unknown,
    }


# ==================== HTTP REQUEST ====================
async def _request(method: str, path: str, access_token: str, payload: dict | None = None):
    # 1. VALIDATE SERVICE CONFIGURATION
    if not CUSTOMER_SERVICE_URL:
        return _error_response("Chưa cấu hình CUSTOMER_SERVICE_URL!", 500)

    # 2. BUILD REQUEST
    is_mutation = method != "GET"
    url = f"{CUSTOMER_SERVICE_URL.rstrip('/')}{API_PREFIX}/{path}"
    headers = {"Authorization": f"Bearer {access_token}"}
    kwargs = {"json": payload} if payload is not None else {}

    try:
        # 3. CALL API
        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.request(method, url, headers=headers, **kwargs)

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

            if response.status_code in (400, 401, 403, 404, 409) and isinstance(data, dict):
                api_message = data.get("message")

                if isinstance(api_message, str) and api_message.strip():
                    message = api_message
                elif isinstance(api_message, list) and api_message:
                    message = "; ".join(str(item) for item in api_message)

            outcome_unknown = is_mutation and (response.status_code >= 500 or response.status_code == 408)

            if outcome_unknown:
                message += " Cần kiểm tra lại dữ liệu trước khi thực hiện lại."

            return _error_response(message, response.status_code, outcome_unknown)

        # 6. PARSE SUCCESS RESPONSE
        if not isinstance(data, dict):
            return _error_response("Dữ liệu phản hồi từ Customer Service không hợp lệ.", 502, is_mutation)

        if path == "customer-information":
            result_data = data
        elif method == "DELETE":
            result_data = None
        else:
            result_data = data.get("data")

        # 7. RETURN RESPONSE
        return {
            "success": True,
            "data": result_data,
            "status_code": response.status_code,
            "message": data.get("message", "Customer Service đã xử lý yêu cầu."),
            "outcome_unknown": False,
        }

    except httpx.TimeoutException:
        message = "Customer Service phản hồi quá thời gian."

        if is_mutation:
            message += " Chưa xác định được kết quả thao tác."

        return _error_response(message, 504, is_mutation)

    except httpx.RequestError:
        message = "Không thể kết nối đến Customer Service."

        if is_mutation:
            message += " Cần kiểm tra lại kết quả thao tác."

        return _error_response(message, 503, is_mutation)


# ==================== 1. GET CUSTOMER INFORMATION ====================
async def get_customer_information(access_token: str):
    return await _request("GET", "customer-information", access_token)


# ==================== 2. UPDATE CUSTOMER INFORMATION ====================
async def update_customer_information(
    access_token: str,
    customer_full_name: str | None = None,
    customer_date_of_birth: str | None = None,
    customer_gender: str | None = None,
):
    payload = {}

    if customer_full_name is not None:
        payload["customer_full_name"] = customer_full_name

    if customer_date_of_birth is not None:
        payload["customer_date_of_birth"] = customer_date_of_birth

    if customer_gender is not None:
        payload["customer_gender"] = customer_gender

    if not payload:
        return _error_response("Chưa cung cấp thông tin cần cập nhật.", 400)

    return await _request("PATCH", "customer-information", access_token, payload)


# ==================== 3. CREATE CUSTOMER ADDRESS ====================
async def create_customer_address(
    access_token: str,
    customer_address_line: str,
    customer_address_ward: str,
    customer_address_province: str,
    customer_address_default: bool | None = None,
):
    payload = {
        "customer_address_line": customer_address_line,
        "customer_address_ward": customer_address_ward,
        "customer_address_province": customer_address_province,
    }

    if customer_address_default is not None:
        payload["customer_address_default"] = customer_address_default

    return await _request("POST", "customer-address", access_token, payload)


# ==================== 4. UPDATE CUSTOMER ADDRESS ====================
async def update_customer_address(
    access_token: str,
    address_id: str,
    customer_address_line: str | None = None,
    customer_address_ward: str | None = None,
    customer_address_province: str | None = None,
):
    payload = {}

    if customer_address_line is not None:
        payload["customer_address_line"] = customer_address_line

    if customer_address_ward is not None:
        payload["customer_address_ward"] = customer_address_ward

    if customer_address_province is not None:
        payload["customer_address_province"] = customer_address_province

    if not payload:
        return _error_response("Chưa cung cấp địa chỉ cần cập nhật.", 400)

    return await _request("PATCH", f"customer-address/{address_id}", access_token, payload)


# ==================== 5. DELETE CUSTOMER ADDRESS ====================
async def delete_customer_address(access_token: str, address_id: str):
    return await _request("DELETE", f"customer-address/{address_id}", access_token)


# ==================== 6. SET DEFAULT CUSTOMER ADDRESS ====================
async def set_default_customer_address(access_token: str, address_id: str):
    return await _request("PATCH", f"customer-address/{address_id}/default", access_token)