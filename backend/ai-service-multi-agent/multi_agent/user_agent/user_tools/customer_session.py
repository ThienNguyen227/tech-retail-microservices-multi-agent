import re

from langchain_core.tools import tool
from langgraph.prebuilt import ToolRuntime
from langgraph.types import interrupt

from ..user_service.customer_session import (
    get_account_information as get_account_information_api,
    update_account_information as update_account_information_api,
)


# ==================== ERROR RESPONSE ====================
def _error_response(message: str, status_code: int | None = None, outcome_unknown: bool = False):
    return {
        "success": False,
        "data": None,
        "status_code": status_code,
        "message": message,
        "outcome_unknown": outcome_unknown,
    }


# ==================== 1. GET ACCOUNT INFORMATION TOOL ====================
@tool
async def get_account_information(runtime: ToolRuntime[dict[str, str]]):
    """
    Tra cứu thông tin tài khoản của khách hàng đang đăng nhập.
    WHEN TO USE:
    - Khi khách hàng muốn xem thông tin tài khoản hiện tại.
    - Khi cần tra cứu tên, email, số điện thoại, mã tài khoản,
      loại tài khoản, trạng thái hoặc vai trò.
    BEHAVIOR:
    - Lấy dữ liệu mới nhất từ User Service.
    - Không yêu cầu khách hàng xác nhận.
    RETURNS:
    - success: Trạng thái thực hiện.
    - data: Thông tin tài khoản.
    - status_code: Mã trạng thái.
    - message: Thông báo kết quả.
    RESTRICTIONS:
    - Chỉ tra cứu tài khoản đang đăng nhập.
    - Không sử dụng dữ liệu cũ thay thế kết quả Tool.
    - Không yêu cầu khách hàng cung cấp Access Token hoặc User ID.
    """
    # 1. GET RUNTIME CONTEXT
    context = runtime.context or {}
    user_id = context.get("user_id")
    access_token = context.get("access_token")

    # 2. VALIDATE AUTHENTICATION
    if not isinstance(user_id, str) or not user_id.strip():
        return _error_response("Không xác định được tài khoản.", 401)

    if not isinstance(access_token, str) or not access_token.strip():
        return _error_response("Access Token không hợp lệ.", 401)

    user_id = user_id.strip()
    access_token = access_token.strip()

    # 3. CALL GET API
    print("[USER TOOL] GET account information")

    result = await get_account_information_api(access_token=access_token)

    # 4. HANDLE API ERROR
    if result["success"] is not True:
        print("[USER TOOL] GET FAILED:", result["status_code"])
        return result

    # 5. VERIFY ACCOUNT OWNERSHIP
    if result["data"]["user_id"] != user_id:
        return _error_response("Không thể xác minh tài khoản.", 502)

    # 6. RETURN RESPONSE
    print("[USER TOOL] GET SUCCESS")

    return result


# ==================== 2. UPDATE ACCOUNT INFORMATION TOOL ====================
@tool
async def update_account_information(
    runtime: ToolRuntime[dict[str, str]],
    user_name: str | None = None,
    user_phone: str | None = None,
):
    """
    Cập nhật thông tin tài khoản của khách hàng đang đăng nhập.
    WHEN TO USE:
    - Khi khách hàng muốn thay đổi tên hoặc số điện thoại.
    - Khi khách hàng đã cung cấp đủ thông tin cần cập nhật.
    PARAMETERS:
    - user_name: Tên tài khoản mới, từ 1 đến 50 ký tự.
    - user_phone: Số điện thoại mới, gồm 10 đến 11 chữ số.
    - Phải cung cấp ít nhất một tham số cần cập nhật.
    BEHAVIOR:
    - Kiểm tra dữ liệu đầu vào.
    - Tạm dừng bằng Human-in-the-Loop để khách hàng xác nhận.
    - Chỉ cập nhật khi khách hàng đồng ý.
    - Tra cứu lại tài khoản để xác minh kết quả cập nhật.
    RETURNS:
    - success: Trạng thái thực hiện.
    - data: Thông tin tài khoản sau cập nhật nếu thành công.
    - status_code: Mã trạng thái.
    - message: Thông báo kết quả.
    - outcome_unknown: Chưa xác định được kết quả cập nhật.
    - cancelled: Khách hàng đã hủy thao tác, nếu có.
    RESTRICTIONS:
    - Chỉ truyền những trường khách hàng muốn cập nhật.
    - Không tự tạo hoặc suy đoán giá trị.
    - Không tự hỏi xác nhận trước khi gọi Tool vì đã có HITL.
    - Không tự động gọi lại Tool khi gặp lỗi hoặc bị hủy.
    - Không hỗ trợ cập nhật email, mật khẩu, quyền và trạng thái.
    """
    # 1. GET RUNTIME CONTEXT
    context = runtime.context or {}
    user_id = context.get("user_id")
    access_token = context.get("access_token")

    # 2. VALIDATE AUTHENTICATION
    if not isinstance(user_id, str) or not user_id.strip():
        return _error_response("Không xác định được tài khoản.", 401)

    if not isinstance(access_token, str) or not access_token.strip():
        return _error_response("Access Token không hợp lệ.", 401)

    user_id = user_id.strip()
    access_token = access_token.strip()

    # 3. VALIDATE INPUT
    payload = {}

    if user_name is not None:
        if not isinstance(user_name, str):
            return _error_response("Tên tài khoản phải là chuỗi ký tự.", 400)

        user_name = user_name.strip()

        if not 1 <= len(user_name) <= 50:
            return _error_response("Tên tài khoản phải từ 1 đến 50 ký tự.", 400)

        payload["user_name"] = user_name

    if user_phone is not None:
        if not isinstance(user_phone, str):
            return _error_response("Số điện thoại phải là chuỗi ký tự.", 400)

        user_phone = user_phone.strip()

        if not re.fullmatch(r"[0-9]{10,11}", user_phone):
            return _error_response("Số điện thoại phải có từ 10 đến 11 chữ số.", 400)

        payload["user_phone"] = user_phone

    if not payload:
        return _error_response("Chưa cung cấp thông tin cần cập nhật.", 400)

    # 4. HUMAN-IN-THE-LOOP
    print("[USER TOOL] WAITING FOR APPROVAL")

    approved = interrupt({
        "action": "update_account_information",
        "message": "Bạn có xác nhận cập nhật thông tin tài khoản không?",
        "data": payload,
    })

    if approved is not True:
        print("[USER TOOL] UPDATE CANCELLED")

        return {
            "success": False,
            "data": None,
            "status_code": None,
            "message": "Khách hàng đã hủy yêu cầu cập nhật.",
            "outcome_unknown": False,
            "cancelled": True,
        }

    # 5. CALL PATCH API
    print("[USER TOOL] UPDATE APPROVED")
    print("[USER TOOL] PATCH account information")

    result = await update_account_information_api(
        access_token=access_token,
        user_name=user_name,
        user_phone=user_phone,
    )

    # 6. HANDLE PATCH ERROR
    if result["success"] is not True:
        print("[USER TOOL] PATCH FAILED:", result["status_code"])
        return result

    # 7. VERIFY ACCOUNT OWNERSHIP
    if result["data"]["user_id"] != user_id:
        return _error_response("Không thể xác minh tài khoản vừa cập nhật.", 502, True)

    # 8. CALL GET API FOR VERIFICATION
    print("[USER TOOL] GET account for verification")

    verification = await get_account_information_api(access_token=access_token)

    if verification["success"] is not True:
        return _error_response("Chưa thể xác minh lại thông tin tài khoản.", 502, True)

    current_data = verification["data"]

    # 9. VERIFY ACCOUNT OWNERSHIP
    if current_data["user_id"] != user_id:
        return _error_response("Không thể xác minh tài khoản sau cập nhật.", 502, True)

    # 10. VERIFY UPDATED INFORMATION
    for key, value in payload.items():
        if current_data.get(key) != value:
            return _error_response("Thông tin hiện tại không khớp yêu cầu cập nhật.", 502, True)

    # 11. RETURN RESPONSE
    print("[USER TOOL] PATCH VERIFIED SUCCESS")

    return {
        "success": True,
        "data": current_data,
        "status_code": result["status_code"],
        "message": "Cập nhật thông tin tài khoản thành công.",
        "outcome_unknown": False,
    }