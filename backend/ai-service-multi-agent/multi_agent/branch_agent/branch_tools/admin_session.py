import re
from typing import Literal

from langchain_core.tools import tool
from langgraph.prebuilt import ToolRuntime

from ..branch_service import admin_session as api


# ==================== CONSTANTS ====================

MAX_BIGINT = 9223372036854775807


# ==================== COMMON FUNCTIONS ====================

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


def get_token(runtime):
    context = runtime.context or {}
    token = context.get("access_token")

    if isinstance(token, str) and token.strip():
        return token.strip()

    return None


def is_valid_id(value: str) -> bool:
    return (
        isinstance(value, str)
        and re.fullmatch(r"[1-9][0-9]{0,18}", value) is not None
        and int(value) <= MAX_BIGINT
    )


# ==================== 1. GET BRANCH LIST ====================

@tool
async def get_branch_list(
    runtime: ToolRuntime[dict[str, str]],
    search: str | None = None,
    status: Literal["ACTIVE", "INACTIVE", "CLOSED"] | None = None,
    limit: int = 10,
):
    """Tra cứu danh sách và số lượng chi nhánh.
    search: tìm theo tên hoặc mã chi nhánh.
    status: lọc ACTIVE, INACTIVE hoặc CLOSED; bỏ trống để lấy mọi trạng thái.
    limit: mặc định 10, tối đa 50.
    Tất cả tham số đều không bắt buộc.
    """

    # 1. VALIDATE AUTHENTICATION

    token = get_token(runtime)

    if not token:
        return _error_response(
            "Phiên đăng nhập không hợp lệ.", 401
        )

    # 2. VALIDATE SEARCH

    if search is not None:
        if (
            not isinstance(search, str)
            or not search.strip()
            or len(search.strip()) > 100
        ):
            return _error_response(
                "Tên hoặc mã chi nhánh không hợp lệ.", 400
            )

        search = search.strip()

    # 3. VALIDATE STATUS

    if status is not None and status not in (
        "ACTIVE",
        "INACTIVE",
        "CLOSED",
    ):
        return _error_response(
            "Trạng thái chi nhánh không hợp lệ.", 400
        )

    # 4. VALIDATE LIMIT

    if type(limit) is not int or not 1 <= limit <= 50:
        return _error_response(
            "Limit phải nằm trong khoảng từ 1 đến 50.", 400
        )

    # 5. CALL API

    print("[ADMIN BRANCH TOOL] GET BRANCH LIST")

    return await api.get_branch_list(
        access_token=token,
        search=search,
        status=status,
        limit=limit,
    )


# ==================== 2. GET BRANCH DETAIL ====================

@tool
async def get_branch_detail(
    runtime: ToolRuntime[dict[str, str]],
    branch_id: str | None = None,
    branch_code: str | None = None,
):
    """Tra cứu chi tiết chi nhánh, địa chỉ, liên hệ và giờ hoạt động.
    Chỉ truyền branch_id hoặc branch_code.
    Nếu chỉ biết tên, gọi get_branch_list trước.
    Không tự suy đoán ID, mã hoặc giờ hoạt động.
    """

    # 1. VALIDATE AUTHENTICATION

    token = get_token(runtime)

    if not token:
        return _error_response(
            "Phiên đăng nhập không hợp lệ.", 401
        )

    # 2. VALIDATE PARAMETERS

    if (branch_id is None) == (branch_code is None):
        return _error_response(
            "Chỉ được cung cấp branch_id hoặc branch_code.", 400
        )

    # 3. VALIDATE BRANCH ID

    if branch_id is not None:
        if not isinstance(branch_id, str):
            return _error_response(
                "Branch ID phải là chuỗi ký tự.", 400
            )

        branch_id = branch_id.strip()

        if not is_valid_id(branch_id):
            return _error_response(
                "Branch ID không hợp lệ.", 400
            )

    # 4. VALIDATE BRANCH CODE

    if branch_code is not None:
        if (
            not isinstance(branch_code, str)
            or not branch_code.strip()
            or len(branch_code.strip()) > 50
        ):
            return _error_response(
                "Mã chi nhánh không hợp lệ.", 400
            )

        branch_code = branch_code.strip()

    # 5. CALL API

    print("[ADMIN BRANCH TOOL] GET BRANCH DETAIL")

    return await api.get_branch_detail(
        access_token=token,
        branch_id=branch_id,
        branch_code=branch_code,
    )