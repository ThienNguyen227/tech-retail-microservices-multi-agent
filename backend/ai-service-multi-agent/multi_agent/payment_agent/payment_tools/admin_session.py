from langchain_core.tools import tool
from langgraph.prebuilt import ToolRuntime

from ..payment_service import admin_session as api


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


# ==================== 1. GET PAYMENT DETAIL ====================

@tool
async def get_payment_detail(
    runtime: ToolRuntime[dict[str, str]],
    order_code: str,
):
    """Tra cứu thông tin thanh toán và toàn bộ lịch sử giao dịch theo order_code.
    Nếu chưa biết mã đơn hàng, gọi get_order_list trước.
    Không tự suy đoán mã đơn hàng.
    """

    # 1. VALIDATE AUTHENTICATION

    context = runtime.context or {}
    access_token = context.get("access_token")

    if (
        not isinstance(access_token, str)
        or not access_token.strip()
    ):
        return _error_response(
            "Phiên đăng nhập không hợp lệ.", 401
        )

    # 2. VALIDATE INPUT

    if (
        not isinstance(order_code, str)
        or not order_code.strip()
        or len(order_code.strip()) > 100
    ):
        return _error_response(
            "Mã đơn hàng không hợp lệ.", 400
        )

    # 3. CALL API

    print("[ADMIN PAYMENT TOOL] GET PAYMENT DETAIL")

    return await api.get_payment_detail(
        access_token=access_token.strip(),
        order_code=order_code.strip(),
    )