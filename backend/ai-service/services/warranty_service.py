import os
from typing import Any

import httpx
from dotenv import load_dotenv

load_dotenv()

WARRANTY_SERVICE_URL = os.getenv("WARRANTY_SERVICE_URL")


# ============================================================
# ERROR RESPONSE
# ============================================================

def _error_response(
    message: str,
    status_code: int | None = None,
    detail: Any = None,
):
    response = {
        "success": False,
        "found": False,
        "data": None,
        "message": message,
    }

    if status_code is not None:
        response["status_code"] = status_code

    if detail is not None:
        response["detail"] = detail

    return response


# ============================================================
# SEARCH WARRANTY
# ============================================================

async def search_warranty(
    warranty_code: list[str] | None = None,
    user_id: list[int] | None = None,
    limit: int = 10,
    access_token: str | None = None,
):
    # ========================================================
    # 1. VALIDATE SERVICE CONFIGURATION
    # ========================================================

    if not WARRANTY_SERVICE_URL:
        return _error_response(
            "Warranty Service chưa được cấu hình địa chỉ kết nối."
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
            status_code=401,
        )

    token = access_token.strip()

    if token.lower().startswith("bearer "):
        token = token[7:].strip()

    if not token:
        return _error_response(
            "Access Token không hợp lệ.",
            status_code=401,
        )

    # ========================================================
    # 3. VALIDATE LIMIT
    # ========================================================

    if (
        isinstance(limit, bool)
        or not isinstance(limit, int)
        or not 1 <= limit <= 10
    ):
        return _error_response(
            "Limit phải là số nguyên từ 1 đến 10.",
            status_code=400,
        )

    # ========================================================
    # 4. VALIDATE WARRANTY CODES
    # ========================================================

    warranty_codes: list[str] = []

    if warranty_code is not None:

        if not isinstance(warranty_code, list):
            return _error_response(
                "warranty_code phải là một danh sách.",
                status_code=400,
            )

        for code in warranty_code:

            if (
                not isinstance(code, str)
                or not code.strip()
                or len(code.strip()) > 50
            ):
                return _error_response(
                    "Mã phiếu bảo hành không hợp lệ.",
                    status_code=400,
                )

            warranty_codes.append(code.strip())

    warranty_codes = list(
        dict.fromkeys(warranty_codes)
    )

    # ========================================================
    # 5. VALIDATE USER IDS
    # ========================================================

    user_ids: list[int] = []

    if user_id is not None:

        if not isinstance(user_id, list):
            return _error_response(
                "user_id phải là một danh sách.",
                status_code=400,
            )

        for value in user_id:

            if (
                isinstance(value, bool)
                or not isinstance(value, int)
                or not 1 <= value <= 2147483647
            ):
                return _error_response(
                    "User ID phải là số nguyên dương hợp lệ.",
                    status_code=400,
                )

            user_ids.append(value)

    user_ids = list(
        dict.fromkeys(user_ids)
    )

    # ========================================================
    # 6. VALIDATE TOTAL SEARCH VALUES
    # ========================================================

    if len(warranty_codes) + len(user_ids) > 100:
        return _error_response(
            "Tối đa 100 giá trị tìm kiếm mỗi lần.",
            status_code=400,
        )

    # ========================================================
    # 7. BUILD REQUEST
    # ========================================================

    url = (
        f"{WARRANTY_SERVICE_URL.rstrip('/')}"
        "/api/v1/ai/warranty-service/search"
    )

    headers = {
        "Authorization": f"Bearer {token}",
        "Accept": "application/json",
    }

    params: list[tuple[str, str]] = []

    for code in warranty_codes:
        params.append(
            ("warrantyCode", code)
        )

    for value in user_ids:
        params.append(
            ("userId", str(value))
        )

    params.append(
        ("limit", str(limit))
    )

    # ========================================================
    # 8. CALL WARRANTY SERVICE
    # ========================================================

    try:

        async with httpx.AsyncClient(timeout=30.0) as client:

            response = await client.get(
                url,
                params=params,
                headers=headers,
            )

        # ====================================================
        # 9. PARSE RESPONSE
        # ====================================================

        try:
            data = response.json()

        except ValueError:
            data = None

        # ====================================================
        # 10. HANDLE HTTP ERROR
        # ====================================================

        if not response.is_success:

            if response.status_code == 401:

                message = (
                    "Phiên đăng nhập không hợp lệ "
                    "hoặc đã hết hạn."
                )

            elif response.status_code == 403:

                message = (
                    "Bạn không có quyền truy vấn "
                    "thông tin bảo hành."
                )

            elif response.status_code == 400:

                message = "Tham số tìm kiếm không hợp lệ."

            else:

                message = "Không thể truy vấn thông tin bảo hành."

            return _error_response(
                message,
                status_code=response.status_code,
                detail=data,
            )

        # ====================================================
        # 11. VALIDATE RESPONSE
        # ====================================================

        if not isinstance(data, dict):
            return _error_response(
                "Dữ liệu phản hồi từ Warranty Service không hợp lệ."
            )

        warranties = data.get("data")
        total = data.get("total")
        returned = data.get("returned")
        response_limit = data.get("limit")

        if not isinstance(warranties, list):
            return _error_response(
                "Danh sách phiếu bảo hành không hợp lệ."
            )

        if (
            type(total) is not int
            or total < 0
            or type(returned) is not int
            or returned != len(warranties)
            or returned > limit
            or total < returned
            or type(response_limit) is not int
            or response_limit != limit
        ):
            return _error_response(
                "Thông tin số lượng phiếu bảo hành không hợp lệ."
            )

        # ====================================================
        # 12. BUILD MESSAGE
        # ====================================================

        if not warranties:

            message = (
                "Không tìm thấy phiếu bảo hành phù hợp "
                "trong phạm vi được cấp quyền."
            )

        else:

            message = (
                f"Tìm thấy {total} phiếu bảo hành phù hợp. "
                f"Trả về {returned} phiếu bảo hành gần nhất."
            )

        # ====================================================
        # 13. RETURN RESULT
        # ====================================================

        return {
            "success": True,
            "found": len(warranties) > 0,
            "data": data,
            "message": message,
        }

    except httpx.TimeoutException:

        return _error_response(
            "Warranty Service phản hồi quá thời gian."
        )

    except httpx.RequestError:

        return _error_response(
            "Không thể kết nối đến Warranty Service."
        )