from langchain_core.tools import tool
from langgraph.prebuilt import ToolRuntime

from ..order_service import admin_session as api


# ==================== CONSTANTS ====================

MAX_INT = 2147483647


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


def is_valid_id(value):
    return (
        type(value) is int
        and 1 <= value <= MAX_INT
    )


def is_valid_text(value, max_length):
    return (
        isinstance(value, str)
        and 1 <= len(value.strip()) <= max_length
    )


# ==================== 1. GET ORDER LIST ====================

@tool
async def get_order_list(
    runtime: ToolRuntime[dict[str, str]],
    order_id: int | None = None,
    order_code: str | None = None,
    order_recipient_name: str | None = None,
    order_recipient_phone: str | None = None,
    user_id: int | None = None,
    branch_id: int | None = None,
    limit: int = 10,
):
    """Tra cứu danh sách và số lượng đơn hàng.
    Lọc theo ID, mã đơn, tên hoặc số điện thoại người nhận,
    user_id (ID tài khoản) và branch_id (ID chi nhánh).
    Các bộ lọc không bắt buộc, kết hợp bằng AND.
    limit mặc định 10, tối đa 50.
    """

    # 1. VALIDATE AUTHENTICATION

    token = get_token(runtime)

    if not token:
        return _error_response(
            "Phiên đăng nhập không hợp lệ.", 401
        )

    # 2. VALIDATE IDs

    ids = {
        "order_id": order_id,
        "user_id": user_id,
        "branch_id": branch_id,
    }

    for field, value in ids.items():
        if value is not None and not is_valid_id(value):
            return _error_response(
                f"{field} không hợp lệ.", 400
            )

    # 3. VALIDATE TEXT PARAMETERS

    text_fields = {
        "order_code": (order_code, 100),
        "order_recipient_name": (order_recipient_name, 100),
        "order_recipient_phone": (order_recipient_phone, 20),
    }

    for field, (value, max_length) in text_fields.items():
        if value is not None and not is_valid_text(value, max_length):
            return _error_response(
                f"{field} không hợp lệ.", 400
            )

    # 4. VALIDATE LIMIT

    if type(limit) is not int or not 1 <= limit <= 50:
        return _error_response(
            "Limit phải nằm trong khoảng từ 1 đến 50.", 400
        )

    # 5. CALL API

    print("[ADMIN ORDER TOOL] GET ORDER LIST")

    return await api.get_order_list(
        access_token=token,
        order_id=order_id,
        order_code=order_code.strip() if order_code else None,
        order_recipient_name=(
            order_recipient_name.strip()
            if order_recipient_name else None
        ),
        order_recipient_phone=(
            order_recipient_phone.strip()
            if order_recipient_phone else None
        ),
        user_id=user_id,
        branch_id=branch_id,
        limit=limit,
    )


# ==================== 2. GET ORDER DETAIL ====================

@tool
async def get_order_detail(
    runtime: ToolRuntime[dict[str, str]],
    order_id: int | None = None,
    order_code: str | None = None,
):
    """Tra cứu chi tiết đơn hàng, người nhận, trạng thái,
    thanh toán, sản phẩm, SKU, Serial và khuyến mãi.
    Chỉ truyền order_id hoặc order_code.
    Nếu chưa biết ID hoặc mã, gọi get_order_list trước.
    """

    # 1. VALIDATE AUTHENTICATION

    token = get_token(runtime)

    if not token:
        return _error_response(
            "Phiên đăng nhập không hợp lệ.", 401
        )

    # 2. VALIDATE PARAMETERS

    if (order_id is None) == (order_code is None):
        return _error_response(
            "Chỉ được cung cấp order_id hoặc order_code.", 400
        )

    if order_id is not None and not is_valid_id(order_id):
        return _error_response(
            "Order ID không hợp lệ.", 400
        )

    if order_code is not None:
        if not is_valid_text(order_code, 100):
            return _error_response(
                "Mã đơn hàng không hợp lệ.", 400
            )

        order_code = order_code.strip()

    # 3. CALL API

    print("[ADMIN ORDER TOOL] GET ORDER DETAIL")

    return await api.get_order_detail(
        access_token=token,
        order_id=order_id,
        order_code=order_code,
    )