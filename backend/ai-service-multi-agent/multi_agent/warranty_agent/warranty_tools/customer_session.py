from langchain_core.tools import tool
from langgraph.prebuilt import ToolRuntime

from ..warranty_service.customer_session import (
    get_warranty_list as get_warranty_list_api,
    get_warranty_detail as get_warranty_detail_api,
)


WARRANTY_STATUSES = {"ACTIVE", "EXPIRED"}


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


# ==================== 1. GET WARRANTY LIST TOOL ====================
@tool
async def get_warranty_list(
    runtime: ToolRuntime[dict[str, str]],
    status: str | None = None,
    limit: int = 10,
):
    """
    Tra cứu danh sách phiếu bảo hành của khách hàng.

    WHEN TO USE:
    - Xem danh sách phiếu bảo hành.
    - Xem các phiếu bảo hành gần nhất.
    - Tìm phiếu bảo hành còn hiệu lực hoặc đã hết hạn.
    - Tìm mã phiếu bảo hành trước khi tra cứu chi tiết.

    PARAMETERS:
    - status: ACTIVE hoặc EXPIRED.
      Không truyền nếu muốn xem tất cả trạng thái.
    - limit: Số phiếu trả về, từ 1 đến 10.
      Mặc định là 10.

    RETURNS:
    - total: Tổng số phiếu bảo hành phù hợp.
    - limit: Giới hạn kết quả.
    - returned: Số phiếu thực tế trả về.
    - data: Danh sách phiếu bảo hành.

    RESTRICTIONS:
    - Chỉ tra cứu bảo hành của khách hàng đang đăng nhập.
    - Không yêu cầu khách hàng cung cấp User ID hoặc Access Token.
    - Không cần xác nhận trước khi thực hiện.
    """

    # 1. GET RUNTIME CONTEXT
    context = runtime.context or {}

    user_id = context.get("user_id")
    access_token = context.get("access_token")

    # 2. VALIDATE AUTHENTICATION
    if not isinstance(user_id, str) or not user_id.strip():
        return _error_response(
            "Không xác định được tài khoản.",
            401,
        )

    if not isinstance(access_token, str) or not access_token.strip():
        return _error_response(
            "Access Token không hợp lệ.",
            401,
        )

    user_id = user_id.strip()
    access_token = access_token.strip()

    # 3. VALIDATE INPUT
    if type(limit) is not int or not 1 <= limit <= 10:
        return _error_response(
            "Limit phải là số nguyên từ 1 đến 10.",
            400,
        )

    if status is not None:
        if not isinstance(status, str):
            return _error_response(
                "Trạng thái bảo hành không hợp lệ.",
                400,
            )

        status = status.strip().upper()

        if status not in WARRANTY_STATUSES:
            return _error_response(
                "Trạng thái phải là ACTIVE hoặc EXPIRED.",
                400,
            )

    # 4. CALL GET API
    print("[WARRANTY TOOL] GET warranty list")

    result = await get_warranty_list_api(
        access_token=access_token,
        status=status,
        limit=limit,
    )

    # 5. HANDLE API ERROR
    if result["success"] is not True:
        print(
            "[WARRANTY TOOL] GET LIST FAILED:",
            result["status_code"],
        )

        return result

    # 6. VERIFY WARRANTY OWNERSHIP
    warranties = result["data"]["data"]

    for warranty in warranties:
        if str(warranty.get("user_id")) != user_id:
            return _error_response(
                "Không thể xác minh quyền sở hữu phiếu bảo hành.",
                502,
            )

    # 7. RETURN RESPONSE
    print("[WARRANTY TOOL] GET LIST SUCCESS")

    return result


# ==================== 2. GET WARRANTY DETAIL TOOL ====================
@tool
async def get_warranty_detail(
    runtime: ToolRuntime[dict[str, str]],
    warranty_code: str,
):
    """
    Tra cứu chi tiết một phiếu bảo hành theo mã bảo hành.

    WHEN TO USE:
    - Xem thông tin chi tiết phiếu bảo hành.
    - Kiểm tra thời hạn bảo hành của sản phẩm.
    - Kiểm tra trạng thái phiếu bảo hành.
    - Xem lịch sử yêu cầu bảo hành.
    - Kiểm tra trạng thái xử lý yêu cầu bảo hành.

    PARAMETERS:
    - warranty_code: Mã phiếu bảo hành chính xác,
      tối đa 50 ký tự.

    RETURNS:
    - Thông tin phiếu bảo hành.
    - Trạng thái bảo hành.
    - Danh sách yêu cầu bảo hành.
    - Loại và trạng thái của từng yêu cầu.

    RESTRICTIONS:
    - Chỉ tra cứu bảo hành của khách hàng đang đăng nhập.
    - Không tự tạo mã phiếu bảo hành.
    - Có thể lấy mã từ kết quả Tool get_warranty_list.
    - Không cần xác nhận trước khi thực hiện.
    """

    # 1. GET RUNTIME CONTEXT
    context = runtime.context or {}

    user_id = context.get("user_id")
    access_token = context.get("access_token")

    # 2. VALIDATE AUTHENTICATION
    if not isinstance(user_id, str) or not user_id.strip():
        return _error_response(
            "Không xác định được tài khoản.",
            401,
        )

    if not isinstance(access_token, str) or not access_token.strip():
        return _error_response(
            "Access Token không hợp lệ.",
            401,
        )

    user_id = user_id.strip()
    access_token = access_token.strip()

    # 3. VALIDATE WARRANTY CODE
    if not isinstance(warranty_code, str):
        return _error_response(
            "Mã phiếu bảo hành không hợp lệ.",
            400,
        )

    warranty_code = warranty_code.strip()

    if not 1 <= len(warranty_code) <= 50:
        return _error_response(
            "Mã phiếu bảo hành phải từ 1 đến 50 ký tự.",
            400,
        )

    # 4. CALL GET API
    print("[WARRANTY TOOL] GET warranty detail")

    result = await get_warranty_detail_api(
        access_token=access_token,
        warranty_code=warranty_code,
    )

    # 5. HANDLE API ERROR
    if result["success"] is not True:
        print(
            "[WARRANTY TOOL] GET DETAIL FAILED:",
            result["status_code"],
        )

        return result

    # 6. VERIFY WARRANTY OWNERSHIP
    warranty = result["data"]

    if str(warranty.get("user_id")) != user_id:
        return _error_response(
            "Không thể xác minh quyền sở hữu phiếu bảo hành.",
            502,
        )

    # 7. RETURN RESPONSE
    print("[WARRANTY TOOL] GET DETAIL SUCCESS")

    return result