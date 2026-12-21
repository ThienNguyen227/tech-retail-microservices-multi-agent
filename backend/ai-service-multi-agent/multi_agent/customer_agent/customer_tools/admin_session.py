import re

from langchain_core.tools import tool
from langgraph.prebuilt import ToolRuntime

from ..customer_service import admin_session as api


# ==================== CONSTANTS ====================

MAX_BIGINT = 9223372036854775807

AUTH_ERROR = {
    "success": False,
    "data": None,
    "status_code": 401,
    "message": "Phiên đăng nhập không hợp lệ.",
    "outcome_unknown": False,
}

BAD_REQUEST = {
    "success": False,
    "data": None,
    "status_code": 400,
    "message": "Thông tin tra cứu không hợp lệ.",
    "outcome_unknown": False,
}

READ_ERROR = {
    "success": False,
    "data": None,
    "status_code": 502,
    "message": "Không thể tra cứu thông tin khách hàng.",
    "outcome_unknown": False,
}


# ==================== COMMON FUNCTIONS ====================

def get_token(runtime):
    context = runtime.context or {}

    user_id = context.get("user_id")
    token = context.get("access_token")

    if (
        isinstance(user_id, str)
        and user_id.strip()
        and isinstance(token, str)
        and token.strip()
    ):
        return token.strip()

    return None


def is_valid_id(value: str) -> bool:
    return (
        isinstance(value, str)
        and re.fullmatch(r"[1-9][0-9]{0,18}", value) is not None
        and int(value) <= MAX_BIGINT
    )


# ==================== 1. SEARCH CUSTOMER ====================

@tool
async def search_customer(
    runtime: ToolRuntime[dict[str, str]],
    search: str,
    limit: int = 10,
):
    """Tìm kiếm khách hàng theo tên hoặc mã khách hàng.

    - search: tên hoặc mã khách hàng cần tìm.
    - limit: số kết quả trả về, mặc định 10, tối đa 50.

    Trả về tổng số kết quả, danh sách khách hàng,
    customer_id, customer_user_id, mã, họ tên,
    giới tính và trạng thái khách hàng.

    ADMIN, MANAGER và EMPLOYEE đều có quyền tra cứu.
    Không sử dụng Tool này để tìm theo số điện thoại hoặc email.
    """

    # 1. VALIDATE AUTHENTICATION

    token = get_token(runtime)

    if not token:
        return AUTH_ERROR.copy()

    # 2. VALIDATE SEARCH

    if (
        not isinstance(search, str)
        or not search.strip()
        or len(search.strip()) > 100
    ):
        return {
            **BAD_REQUEST,
            "message": "Vui lòng cung cấp tên hoặc mã khách hàng hợp lệ.",
        }

    # 3. VALIDATE LIMIT

    if type(limit) is not int or not 1 <= limit <= 50:
        return {
            **BAD_REQUEST,
            "message": "Limit phải nằm trong khoảng từ 1 đến 50.",
        }

    # 4. CALL API

    print("[ADMIN CUSTOMER TOOL] SEARCH CUSTOMER")

    try:
        return await api.search_customer(
            access_token=token,
            search=search.strip(),
            limit=limit,
        )

    except Exception:
        return READ_ERROR.copy()


# ==================== 2. GET CUSTOMER DETAIL ====================

@tool
async def get_customer_detail(
    runtime: ToolRuntime[dict[str, str]],
    customer_id: str | None = None,
    customer_code: str | None = None,
    customer_user_id: str | None = None,
):
    """Tra cứu chi tiết hồ sơ và danh sách địa chỉ của khách hàng.

    Chỉ truyền một trong ba tham số:

    - customer_id: ID khách hàng.
    - customer_code: mã khách hàng.
    - customer_user_id: ID tài khoản liên kết từ User Service.

    Nếu chỉ biết tên, gọi search_customer trước.
    Nếu đã có user_id từ User Service, sử dụng customer_user_id.

    Không nhầm lẫn customer_id với customer_user_id.
    Không tự suy đoán ID hoặc mã khách hàng.

    ADMIN, MANAGER và EMPLOYEE đều có quyền tra cứu.
    """

    # 1. VALIDATE AUTHENTICATION

    token = get_token(runtime)

    if not token:
        return AUTH_ERROR.copy()

    # 2. VALIDATE PARAMETERS

    params = {
        key: value.strip()
        for key, value in {
            "customer_id": customer_id,
            "customer_code": customer_code,
            "customer_user_id": customer_user_id,
        }.items()
        if value is not None
    }

    if len(params) != 1:
        return {
            **BAD_REQUEST,
            "message": (
                "Chỉ được cung cấp một trong ba tham số: "
                "customer_id, customer_code hoặc customer_user_id."
            ),
        }

    # 3. VALIDATE CUSTOMER ID

    for field in ("customer_id", "customer_user_id"):
        if field in params and not is_valid_id(params[field]):
            return {
                **BAD_REQUEST,
                "message": f"{field} không hợp lệ.",
            }

    # 4. VALIDATE CUSTOMER CODE

    if "customer_code" in params:
        if not 1 <= len(params["customer_code"]) <= 50:
            return {
                **BAD_REQUEST,
                "message": "Mã khách hàng không hợp lệ.",
            }

    # 5. CALL API

    print("[ADMIN CUSTOMER TOOL] GET CUSTOMER DETAIL")

    try:
        return await api.get_customer_detail(
            access_token=token,
            **params,
        )

    except Exception:
        return READ_ERROR.copy()