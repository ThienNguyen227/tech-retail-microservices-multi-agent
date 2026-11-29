from langchain.tools import tool, ToolRuntime

from services.customer_service import (
    search_customer as search_customer_api,
)


# ============================================================
# SEARCH CUSTOMER AND ADDRESSES
# ============================================================

@tool
async def search_customer(
    runtime: ToolRuntime,
    user_ids: list[str] | None = None,
    customer_codes: list[str] | None = None,
):
    """
    TOOL: search_customer

    Tra cứu hồ sơ và địa chỉ của một hoặc nhiều khách hàng.

    THAM SỐ:
    - user_ids: Danh sách User ID.
    - customer_codes: Danh sách mã khách hàng.
    - Tối đa 100 định danh trong một lần gọi.

    TRA CỨU CÁ NHÂN:
    - Khi hỏi hồ sơ hoặc địa chỉ của bản thân, gọi ngay search_customer({}).
    - Backend tự xác định tài khoản từ JWT.
    - Không hỏi hoặc tự suy đoán User ID, mã khách hàng của người dùng.
    - Chỉ truyền định danh do người dùng cung cấp hoặc Tool xác minh.

    PHÂN QUYỀN:
    - CUSTOMER: Chỉ tra cứu bản thân.
    - ADMIN, MANAGER, EMPLOYEE: Tra cứu mọi khách hàng theo định danh.
    - Có CUSTOMER cùng Role khác: Ưu tiên giới hạn CUSTOMER.
    - Role khác: Không có quyền.
    - Backend xác thực và phân quyền; chỉ hỏi định danh khi Backend yêu cầu.

    KẾT QUẢ:
    - data: Danh sách hồ sơ khách hàng.
    - data[i].addresses: Danh sách địa chỉ tương ứng.
    - Phân biệt địa chỉ mặc định.
    - addresses=[]: Chưa đăng ký địa chỉ.
    - success=true, found=false: Không tìm thấy khách hàng phù hợp.

    XỬ LÝ LỖI:
    - 400: Kiểm tra tham số theo message và detail.
    - 401: Yêu cầu khôi phục phiên đăng nhập.
    - 403: Thông báo không có quyền, không yêu cầu đăng nhập lại.
    - Lỗi khác: Thông báo theo message.

    QUY TẮC:
    - Dùng Tool này để lấy địa chỉ khi đặt hàng.
    - Không gọi riêng từng khách hàng.
    - Không suy đoán dữ liệu hoặc vượt quyền.
    - Chỉ trình bày thông tin liên quan đến yêu cầu.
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
            "totalAddresses": 0,
            "data": None,
            "status_code": 401,
            "message": "Không xác định được tài khoản đăng nhập.",
        }

    if (
        not isinstance(access_token, str)
        or not access_token.strip()
    ):
        return {
            "success": False,
            "found": False,
            "total": 0,
            "totalAddresses": 0,
            "data": None,
            "status_code": 401,
            "message": "Không tìm thấy Access Token hợp lệ.",
        }

    # ========================================================
    # 3. CALL CUSTOMER SERVICE
    # ========================================================

    return await search_customer_api(
        user_ids=user_ids,
        customer_codes=customer_codes,
        access_token=access_token.strip(),
    )