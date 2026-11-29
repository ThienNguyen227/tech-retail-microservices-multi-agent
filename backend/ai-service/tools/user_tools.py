from langchain.tools import tool, ToolRuntime

from services.user_service import (
    search_user as search_user_api,
    update_account_information as update_account_information_api,
)

# ============================================================
# SEARCH USER TOOL
# ============================================================

@tool
async def search_user(
    runtime: ToolRuntime,
    phones: list[str] | None = None,
    emails: list[str] | None = None,
):
    """
    Tra cứu tài khoản theo phone/email hoặc tài khoản của bản thân.

    THAM SỐ:
    - phones: Danh sách số điện thoại.
    - emails: Danh sách email.
    - Tối đa 100 định danh trong một lần gọi.

    TRA CỨU CÁ NHÂN:
    - Khi hỏi thông tin của bản thân, gọi ngay search_user({}).
    - Backend tự xác định tài khoản từ JWT.
    - Không hỏi hoặc tự suy đoán phone/email của người dùng.
    - Chỉ truyền định danh do người dùng cung cấp hoặc Tool xác minh.

    PHÂN QUYỀN:
    - Role 1 (CUSTOMER): Chỉ tra cứu bản thân.
    - Role 2 (ADMIN): Tra cứu mọi tài khoản theo phone/email.
    - Có cả Role 1 và 2: Ưu tiên giới hạn CUSTOMER.
    - Role khác: Không có quyền.
    - Backend xác thực và phân quyền; chỉ hỏi định danh khi Backend yêu cầu.

    XỬ LÝ KẾT QUẢ:
    - success=true, found=true: Trả về dữ liệu thực tế.
    - success=true, found=false: Không tìm thấy tài khoản phù hợp.
    - 401: Yêu cầu khôi phục phiên đăng nhập.
    - 403: Trả lời nguyên văn message, kết thúc, không yêu cầu đăng nhập lại.
    - Lỗi khác: Thông báo theo message và detail.

    QUY TẮC:
    - Không gọi riêng từng phone/email, không suy đoán hoặc vượt quyền.
    - Không dùng để tra cứu hồ sơ hoặc địa chỉ khách hàng.
    - Tool chỉ đọc dữ liệu, không cần xác nhận.
    """

    # ========================================================
    # 1. GET RUNTIME CONTEXT
    # ========================================================

    context = runtime.context or {}

    user_id = context.get("user_id")
    access_token = context.get("access_token")

    # ========================================================
    # 2. VALIDATE AUTHENTICATION
    # ========================================================

    if not isinstance(user_id, str) or not user_id.strip():
        return {
            "success": False,
            "found": False,
            "total": 0,
            "users": [],
            "status_code": 401,
            "message": "Không xác định được tài khoản người dùng.",
        }

    if (
        not isinstance(access_token, str)
        or not access_token.strip()
    ):
        return {
            "success": False,
            "found": False,
            "total": 0,
            "users": [],
            "status_code": 401,
            "message": "Không tìm thấy Access Token hợp lệ.",
        }

    # ========================================================
    # 3. CALL USER SERVICE
    # ========================================================

    return await search_user_api(
        phones=phones,
        emails=emails,
        access_token=access_token.strip(),
    )


# ============================================================
# UPDATE ACCOUNT INFORMATION TOOL
# ============================================================

@tool
async def update_account_information(
    runtime: ToolRuntime,
    user_name: str | None = None,
    user_phone: str | None = None,
):
    """
    Cập nhật tên hoặc số điện thoại của tài khoản đang đăng nhập.

    THAM SỐ:
    - user_name: Tên tài khoản, 1-50 ký tự.
    - user_phone: Số điện thoại, 10-11 chữ số, giữ nguyên số 0 đầu.
    - Cần ít nhất một trường; không hỗ trợ đổi email.

    QUY TẮC:
    - Chỉ cập nhật bản thân qua JWT; không truyền User ID hoặc token.
    - Chỉ truyền trường người dùng muốn đổi, không tự suy đoán.
    - Phải xác nhận thông tin mới trước khi gọi; thay đổi thì xác nhận lại.
    - Chỉ báo thành công khi Tool xác nhận.

    XỬ LÝ LỖI:
    - 400/409: Thông báo theo message và detail.
    - 401: Yêu cầu khôi phục phiên đăng nhập.
    - 403: Trả nguyên văn message, kết thúc, không yêu cầu đăng nhập lại.
    - Timeout/lỗi kết nối/kết quả chưa rõ: Kiểm tra bằng search_user({})
      nếu được phép, không tự động cập nhật lại.
    """

    # 1. GET RUNTIME CONTEXT
    context = runtime.context or {}
    user_id = context.get("user_id")
    access_token = context.get("access_token")

    # 2. VALIDATE AUTHENTICATION
    if not isinstance(user_id, str) or not user_id.strip():
        return {
            "success": False,
            "data": None,
            "status_code": 401,
            "message": "Không xác định được tài khoản người dùng.",
        }

    if not isinstance(access_token, str) or not access_token.strip():
        return {
            "success": False,
            "data": None,
            "status_code": 401,
            "message": "Không tìm thấy Access Token hợp lệ.",
        }

    # 3. CALL USER SERVICE
    return await update_account_information_api(
        user_name=user_name,
        user_phone=user_phone,
        access_token=access_token.strip(),
    )
