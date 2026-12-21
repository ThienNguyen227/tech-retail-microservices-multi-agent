from langchain_core.tools import tool
from langgraph.prebuilt import ToolRuntime

from ..warranty_service import admin_session as api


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


# ==================== 1. GET WARRANTY DETAIL ====================

@tool
async def get_warranty_detail(
    runtime: ToolRuntime[dict[str, str]],
    warranty_code: str,
):
    """Tra cứu chi tiết phiếu bảo hành và lịch sử bảo hành, sửa chữa.
    warranty_code: mã phiếu bảo hành chính xác.
    Không tự suy đoán mã phiếu hoặc trạng thái bảo hành.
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
        not isinstance(warranty_code, str)
        or not warranty_code.strip()
        or len(warranty_code.strip()) > 50
    ):
        return _error_response(
            "Mã phiếu bảo hành không hợp lệ.", 400
        )

    # 3. CALL API

    print("[ADMIN WARRANTY TOOL] GET WARRANTY DETAIL")

    return await api.get_warranty_detail(
        access_token=access_token.strip(),
        warranty_code=warranty_code.strip(),
    )