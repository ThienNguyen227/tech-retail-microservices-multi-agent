from langchain_core.tools import tool
from langgraph.prebuilt import ToolRuntime

from ..user_service.admin_session import (
    get_account_information as get_account_information_api,
    search_user as search_user_api,
    get_employee_list as get_employee_list_api,
    get_employee_detail as get_employee_detail_api,
)


# ==================== COMMON HELPERS ====================

def _error_response(message: str, status_code: int):
    return {
        "success": False,
        "data": None,
        "status_code": status_code,
        "message": message,
        "outcome_unknown": False,
    }


def _get_access_token(runtime: ToolRuntime[dict[str, str]]) -> str | None:
    context = runtime.context or {}
    user_id = context.get("user_id")
    access_token = context.get("access_token")

    if not isinstance(user_id, str) or not user_id.strip():
        return None

    if not isinstance(access_token, str) or not access_token.strip():
        return None

    return access_token.strip()


# ==================== 1. GET ACCOUNT INFORMATION ====================

@tool
async def get_account_information(runtime: ToolRuntime[dict[str, str]]):
    """Tra cứu thông tin tài khoản đang đăng nhập. Không cần tham số."""
    access_token = _get_access_token(runtime)
    if not access_token:
        return _error_response("Phiên đăng nhập không hợp lệ.", 401)

    result = await get_account_information_api(access_token=access_token)

    if result["success"] is not True:
        return result

    user_id = runtime.context["user_id"].strip()
    if result["data"]["user_id"] != user_id:
        return _error_response("Không thể xác minh tài khoản.", 502)

    return result


# ==================== 2. SEARCH USER ====================

@tool
async def search_user(
    runtime: ToolRuntime[dict[str, str]],
    phones: list[str] | None = None,
    emails: list[str] | None = None,
):
    """Tìm tài khoản theo danh sách số điện thoại hoặc email chính xác. Chỉ ADMIN; cần ít nhất một giá trị."""
    access_token = _get_access_token(runtime)
    if not access_token:
        return _error_response("Phiên đăng nhập không hợp lệ.", 401)

    if not phones and not emails:
        return _error_response("Vui lòng cung cấp số điện thoại hoặc email.", 400)

    return await search_user_api(
        access_token=access_token,
        phones=phones,
        emails=emails,
    )


# ==================== 3. GET EMPLOYEE LIST ====================

@tool
async def get_employee_list(
    runtime: ToolRuntime[dict[str, str]],
    search: str | None = None,
    branch_id: int | None = None,
    limit: int = 10,
):
    """Tra cứu nhân viên theo tên, mã hoặc chi nhánh. ADMIN toàn chuỗi, MANAGER cùng chi nhánh; limit 1–50, mặc định 10."""
    access_token = _get_access_token(runtime)
    if not access_token:
        return _error_response("Phiên đăng nhập không hợp lệ.", 401)

    if not 1 <= limit <= 50:
        return _error_response("limit phải từ 1 đến 50.", 400)

    return await get_employee_list_api(
        access_token=access_token,
        search=search,
        branch_id=branch_id,
        limit=limit,
    )


# ==================== 4. GET EMPLOYEE DETAIL ====================

@tool
async def get_employee_detail(
    runtime: ToolRuntime[dict[str, str]],
    employee_id: str | None = None,
    employee_code: str | None = None,
):
    """Tra cứu chi tiết nhân viên bằng đúng một ID hoặc mã. ADMIN toàn chuỗi, MANAGER cùng chi nhánh."""
    access_token = _get_access_token(runtime)
    if not access_token:
        return _error_response("Phiên đăng nhập không hợp lệ.", 401)

    if (employee_id is None) == (employee_code is None):
        return _error_response("Chỉ cung cấp employee_id hoặc employee_code.", 400)

    return await get_employee_detail_api(
        access_token=access_token,
        employee_id=employee_id,
        employee_code=employee_code,
    )
