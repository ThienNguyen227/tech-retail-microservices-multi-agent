import os
import re
from datetime import date, datetime, timezone
from typing import Literal

import httpx
from dotenv import load_dotenv

load_dotenv()

CUSTOMER_SERVICE_URL = os.getenv("CUSTOMER_SERVICE_URL")

MAX_SEARCH_VALUES = 100
MAX_BIGINT = 9223372036854775807


# ============================================================
# ERROR RESPONSE
# ============================================================

def _error_response(
    message: str,
    status_code: int | None = None,
):
    result = {
        "success": False,
        "found": False,
        "total": 0,
        "totalAddresses": 0,
        "data": None,
        "message": message,
    }

    if status_code is not None:
        result["status_code"] = status_code

    return result


# ============================================================
# NORMALIZE SEARCH VALUES
# ============================================================

def _normalize_values(
    values: list[str] | None,
) -> list[str]:

    if values is None:
        return []

    if not isinstance(values, list):
        raise ValueError(
            "Tham số tìm kiếm phải là danh sách."
        )

    if any(
        not isinstance(value, str)
        or not value.strip()
        for value in values
    ):
        raise ValueError(
            "Giá trị tìm kiếm phải là chuỗi không rỗng."
        )

    # Loại bỏ giá trị trùng lặp
    return list(
        dict.fromkeys(
            value.strip()
            for value in values
        )
    )


# ============================================================
# SEARCH CUSTOMER AND ADDRESSES
# ============================================================

async def search_customer(
    user_ids: list[str] | None = None,
    customer_codes: list[str] | None = None,
    access_token: str | None = None,
):
    """
    Tra cứu hồ sơ và địa chỉ của một hoặc nhiều khách hàng.
    """

    # ========================================================
    # 1. VALIDATE SERVICE CONFIGURATION
    # ========================================================

    if not CUSTOMER_SERVICE_URL:
        return _error_response(
            "Customer Service chưa được cấu hình địa chỉ kết nối."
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

    if not token or any(
        char.isspace() for char in token
    ):
        return _error_response(
            "Access Token không hợp lệ.",
            401,
        )

    # ========================================================
    # 3. NORMALIZE SEARCH PARAMETERS
    # ========================================================

    try:
        normalized_user_ids = _normalize_values(
            user_ids
        )

        normalized_customer_codes = _normalize_values(
            customer_codes
        )

        # Giới hạn số lượng giá trị tìm kiếm
        if (
            len(normalized_user_ids)
            + len(normalized_customer_codes)
            > MAX_SEARCH_VALUES
        ):
            raise ValueError(
                "Tối đa 100 giá trị tìm kiếm mỗi lần."
            )

        # Kiểm tra danh sách User ID
        if any(
            not value.isascii()
            or not value.isdigit()
            or value.startswith("0")
            or len(value) > 19
            or int(value) > MAX_BIGINT

            for value in normalized_user_ids
        ):
            raise ValueError(
                "user_ids phải chứa số nguyên dương dạng chuỗi hợp lệ."
            )

        # Kiểm tra danh sách mã khách hàng
        if any(
            len(code) > 256
            for code in normalized_customer_codes
        ):
            raise ValueError(
                "Mã khách hàng quá dài."
            )

    except ValueError as error:
        return _error_response(
            str(error),
            400,
        )

    # CUSTOMER có thể không truyền tham số
    # khi muốn tra cứu chính mình.
    #
    # Backend chịu trách nhiệm kiểm tra Role.

    # ========================================================
    # 4. BUILD REQUEST PARAMETERS
    # ========================================================

    params: list[tuple[str, str]] = []

    for user_id in normalized_user_ids:
        params.append(
            ("userIds", user_id)
        )

    for customer_code in normalized_customer_codes:
        params.append(
            ("customerCodes", customer_code)
        )

    url = (
        f"{CUSTOMER_SERVICE_URL.rstrip('/')}"
        "/api/v1/ai/customer-service/search"
    )

    headers = {
        "Authorization": f"Bearer {token}",
    }

    # ========================================================
    # 5. CALL CUSTOMER SERVICE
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
        # 6. HANDLE AUTHENTICATION ERRORS
        # ====================================================

        if response.status_code == 401:
            return _error_response(
                "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.",
                401,
            )

        if response.status_code == 403:
            return _error_response(
                "Bạn không có quyền thực hiện truy vấn này.",
                403,
            )

        # ====================================================
        # 7. PARSE RESPONSE
        # ====================================================

        try:
            payload = response.json()

        except ValueError:
            payload = None

        # ====================================================
        # 8. HANDLE HTTP ERRORS
        # ====================================================

        if not response.is_success:

            message = (
                "Đã xảy ra lỗi khi tra cứu dữ liệu khách hàng."
            )

            if response.status_code == 503:
                message = (
                    "Không thể xác minh quyền hoặc "
                    "Customer Service chưa sẵn sàng."
                )

            elif (
                400 <= response.status_code < 500
                and isinstance(payload, dict)
            ):
                api_message = payload.get("message")

                if isinstance(api_message, str):
                    message = api_message

            return _error_response(
                message,
                response.status_code,
            )

        # ====================================================
        # 9. VALIDATE RESPONSE
        # ====================================================

        if not isinstance(payload, dict):
            return _error_response(
                "Customer Service trả về dữ liệu không hợp lệ."
            )

        data = payload.get("data")
        total = payload.get("total")
        total_addresses = payload.get("totalAddresses")

        if (
            not isinstance(data, list)

            or any(
                not isinstance(item, dict)
                for item in data
            )

            or type(total) is not int

            or total != len(data)
        ):
            return _error_response(
                "Danh sách khách hàng trả về không hợp lệ."
            )

        # ====================================================
        # 10. VALIDATE CUSTOMER ADDRESSES
        # ====================================================

        for customer in data:

            addresses = customer.get("addresses")
            customer_id = customer.get("customer_id")

            if (
                not isinstance(customer_id, str)
                or not customer_id
                or not isinstance(addresses, list)
            ):
                return _error_response(
                    "Dữ liệu khách hàng hoặc địa chỉ không hợp lệ."
                )

            # Đảm bảo địa chỉ thuộc đúng khách hàng
            if any(
                not isinstance(address, dict)
                or address.get(
                    "customer_address_customer_id"
                ) != customer_id

                for address in addresses
            ):
                return _error_response(
                    "Địa chỉ không khớp với khách hàng."
                )

        if (
            type(total_addresses) is not int

            or total_addresses != sum(
                len(customer["addresses"])
                for customer in data
            )
        ):
            return _error_response(
                "Tổng số địa chỉ khách hàng không hợp lệ."
            )

        # ====================================================
        # 11. RETURN RESULT
        # ====================================================

        return {
            "success": True,

            "found": total > 0,

            "total": total,

            "totalAddresses": total_addresses,

            "data": data,

            "message": (
                "Tra cứu hồ sơ và địa chỉ khách hàng thành công."

                if total

                else (
                    "Không tìm thấy khách hàng phù hợp "
                    "trong phạm vi được phép."
                )
            ),
        }

    except httpx.TimeoutException:
        return _error_response(
            "Customer Service phản hồi quá thời gian."
        )

    except httpx.RequestError:
        return _error_response(
            "Không thể kết nối đến Customer Service."
        )


# ============================================================
# CUSTOMER SESSION - WRITE OPERATIONS
# ============================================================

CustomerProfileField = Literal[
    "customer_full_name", "customer_date_of_birth", "customer_gender"
]


def _write_error(message: str, status_code: int | None = None,
                 detail=None, outcome_unknown: bool = False):
    result = {"success": False, "data": None, "message": message,
              "outcome_unknown": outcome_unknown}
    if status_code is not None:
        result["status_code"] = status_code
    if detail is not None:
        result["detail"] = detail
    return result


def _valid_id(value: str) -> bool:
    return (
        isinstance(value, str)
        and re.fullmatch(r"[1-9][0-9]{0,18}", value) is not None
        and int(value) <= MAX_BIGINT
    )


def _required_text(value: str, label: str, maximum: int | None = None) -> str:
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"{label} phải là chuỗi không rỗng.")
    value = value.strip()
    if maximum is not None and len(value) > maximum:
        raise ValueError(f"{label} không được vượt quá {maximum} ký tự.")
    return value


async def _write_customer(
    method: str,
    endpoint: str,
    access_token: str | None,
    payload: dict | None = None,
    expected_id: str | None = None,
    expected_user_id: str | None = None,
):
    if not CUSTOMER_SERVICE_URL:
        return _write_error("Customer Service chưa được cấu hình địa chỉ kết nối.")

    if not isinstance(access_token, str) or not access_token.strip():
        return _write_error("Không tìm thấy Access Token hợp lệ.", 401)

    token = access_token.strip()
    if token.lower().startswith("bearer "):
        token = token[7:].strip()
    if not token or any(char.isspace() for char in token):
        return _write_error("Access Token không hợp lệ.", 401)

    url = (
        f"{CUSTOMER_SERVICE_URL.rstrip('/')}"
        f"/api/v1/customer-session/customer-service/{endpoint}"
    )
    kwargs = {"headers": {"Authorization": f"Bearer {token}"}}
    if payload is not None:
        kwargs["json"] = payload

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.request(method, url, **kwargs)
    except httpx.RequestError:
        return _write_error(
            "Lỗi kết nối hoặc quá thời gian chờ Customer Service. "
            "Chưa xác định được kết quả thao tác; cần tra cứu lại trước khi thử lại.",
            outcome_unknown=True,
        )

    try:
        result = response.json()
    except ValueError:
        result = None

    message = result.get("message") if isinstance(result, dict) else None
    if isinstance(message, list):
        message = "; ".join(str(item) for item in message)
    if not isinstance(message, str) or not message.strip():
        message = None

    if not response.is_success:
        return _write_error(
            message or "Customer Service không xác nhận thao tác thành công.",
            response.status_code, result,
            outcome_unknown=response.status_code >= 500 or response.is_redirect,
        )

    def unverified():
        return _write_error(
            "Phản hồi Customer Service không đủ để xác minh kết quả. "
            "Hãy tra cứu lại trước khi thử lại.",
            response.status_code, outcome_unknown=True,
        )

    if not isinstance(result, dict) or not message:
        return unverified()

    data = result.get("data")
    # DELETE trả về message, không có data theo API hiện tại.
    if method == "DELETE":
        if message != "Xóa địa chỉ thành công!":
            return unverified()
        return {"success": True, "data": None, "message": message,
                "status_code": response.status_code, "outcome_unknown": False}

    if not isinstance(data, dict):
        return unverified()

    if endpoint == "customer-information":
        if not _valid_id(data.get("customer_id")) or not _valid_id(data.get("customer_user_id")):
            return unverified()
        if expected_user_id is not None and data["customer_user_id"] != expected_user_id:
            return unverified()
    else:
        if not _valid_id(data.get("customer_address_id")) or not _valid_id(data.get("customer_address_customer_id")):
            return unverified()
        if expected_id is not None and data["customer_address_id"] != expected_id:
            return unverified()

    # Đối chiếu các trường đã gửi, riêng DateTime Prisma trả về ISO timestamp.
    for key, value in (payload or {}).items():
        if key not in data:
            return unverified()
        actual = data[key]
        if key == "customer_date_of_birth" and value is not None:
            if not isinstance(actual, str) or actual[:10] != value:
                return unverified()
        elif type(actual) is not type(value) or actual != value:
            return unverified()

    return {"success": True, "data": data, "message": message,
            "status_code": response.status_code, "outcome_unknown": False}


# ============================================================
# UPDATE CUSTOMER INFORMATION
# ============================================================

async def update_customer_information(
    customer_full_name: str | None = None,
    customer_date_of_birth: str | None = None,
    customer_gender: str | None = None,
    clear_fields: list[CustomerProfileField] | None = None,
    access_token: str | None = None,
    authenticated_user_id: str | None = None,
):
    """PATCH hồ sơ của tài khoản đang đăng nhập; clear_fields gửi null có chủ đích."""
    payload = {}
    try:
        if customer_full_name is not None:
            payload["customer_full_name"] = _required_text(customer_full_name, "Họ tên", 100)

        if customer_date_of_birth is not None:
            birthday = _required_text(customer_date_of_birth, "Ngày sinh")
            if not re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", birthday):
                raise ValueError("Ngày sinh phải có định dạng YYYY-MM-DD.")
            try:
                parsed_date = date.fromisoformat(birthday)
            except ValueError:
                raise ValueError("Ngày sinh không hợp lệ.") from None
            if parsed_date > datetime.now(timezone.utc).date():
                raise ValueError("Ngày sinh không được lớn hơn ngày hiện tại.")
            payload["customer_date_of_birth"] = birthday

        if customer_gender is not None:
            gender = _required_text(customer_gender, "Giới tính").upper()
            if gender not in ("MALE", "FEMALE", "OTHER"):
                raise ValueError("Giới tính phải là MALE, FEMALE hoặc OTHER.")
            payload["customer_gender"] = gender

        if clear_fields is not None:
            allowed = ("customer_full_name", "customer_date_of_birth", "customer_gender")
            if not isinstance(clear_fields, list) or any(
                not isinstance(field, str) or field not in allowed for field in clear_fields
            ):
                raise ValueError("clear_fields chứa trường không hợp lệ.")
            for field in dict.fromkeys(clear_fields):
                if field in payload:
                    raise ValueError(f"Không thể vừa cập nhật vừa xóa {field}.")
                payload[field] = None

        if not payload:
            raise ValueError("Vui lòng cung cấp ít nhất một thông tin cần cập nhật.")
    except ValueError as error:
        return _write_error(str(error), 400)

    return await _write_customer(
        "PATCH", "customer-information", access_token, payload,
        expected_user_id=authenticated_user_id,
    )


# ============================================================
# CUSTOMER ADDRESS
# ============================================================

def _address_payload(customer_address_line: str, customer_address_ward: str,
                     customer_address_province: str, customer_address_default: bool):
    if type(customer_address_default) is not bool:
        raise ValueError("Trạng thái địa chỉ mặc định phải là boolean.")
    return {
        "customer_address_line": _required_text(customer_address_line, "Địa chỉ", 255),
        "customer_address_ward": _required_text(customer_address_ward, "Phường/xã"),
        "customer_address_province": _required_text(customer_address_province, "Tỉnh/thành phố"),
        "customer_address_default": customer_address_default,
    }


async def create_customer_address(
    customer_address_line: str,
    customer_address_ward: str,
    customer_address_province: str,
    customer_address_default: bool,
    access_token: str | None = None,
):
    try:
        payload = _address_payload(customer_address_line, customer_address_ward,
                                   customer_address_province, customer_address_default)
    except ValueError as error:
        return _write_error(str(error), 400)
    return await _write_customer("POST", "customer-address", access_token, payload)


async def update_customer_address(
    address_id: str,
    customer_address_line: str,
    customer_address_ward: str,
    customer_address_province: str,
    customer_address_default: bool,
    access_token: str | None = None,
):
    if not _valid_id(address_id):
        return _write_error("ID địa chỉ phải là số nguyên dương dạng chuỗi hợp lệ.", 400)
    try:
        payload = _address_payload(customer_address_line, customer_address_ward,
                                   customer_address_province, customer_address_default)
    except ValueError as error:
        return _write_error(str(error), 400)
    return await _write_customer(
        "PATCH", f"customer-address/{address_id}", access_token, payload,
        expected_id=address_id,
    )


async def delete_customer_address(address_id: str, access_token: str | None = None):
    if not _valid_id(address_id):
        return _write_error("ID địa chỉ phải là số nguyên dương dạng chuỗi hợp lệ.", 400)
    return await _write_customer("DELETE", f"customer-address/{address_id}", access_token)
