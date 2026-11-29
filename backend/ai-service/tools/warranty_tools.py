from langchain.tools import tool, ToolRuntime

from services.warranty_service import (
    search_warranty as search_warranty_api,
)

# ============================================================
# SEARCH WARRANTY TOOL
# ============================================================

@tool
async def search_warranty(
    runtime: ToolRuntime,
    warranty_code: list[str] | None = None,
    user_id: list[int] | None = None,
    limit: int = 10,
):
    """
    TOOL: search_warranty

    Tra cứu phiếu bảo hành, thời hạn bảo hành, thông tin sản phẩm,
    trạng thái và lịch sử yêu cầu bảo hành hoặc sửa chữa.

    1. THAM SỐ

    - warranty_code: Danh sách mã phiếu bảo hành.
    - user_id: Danh sách ID khách hàng sở hữu phiếu bảo hành.
    - limit: Số phiếu trả về, từ 1 đến 5, mặc định 5.

    Các tham số không bắt buộc.
    Tối đa 100 định danh, kết hợp bằng OR.
    Kết quả sắp xếp từ mới nhất đến cũ nhất.

    2. QUY TẮC TRA CỨU

    - Khi người dùng muốn tra cứu bảo hành của bản thân
    (tôi, của tôi, bảo hành của tôi), gọi ngay Tool
    mà không truyền user_id hoặc warranty_code nếu không có
    định danh cụ thể.
    - Backend tự xác định tài khoản đăng nhập thông qua JWT.
    - KHÔNG tự tạo, suy đoán hoặc gán user_id mặc định.
    - KHÔNG yêu cầu người dùng cung cấp User ID của chính mình.
    - Chỉ truyền user_id khi người dùng cung cấp rõ ràng
    hoặc đã xác định được từ kết quả Tool trước đó.
    - Nếu người dùng yêu cầu tất cả phiếu bảo hành, sử dụng
    limit=5 và thông báo tổng số phiếu dựa trên data.total.
    - Nếu tổng số phiếu lớn hơn số phiếu trả về, phải thông báo
    đây chỉ là các phiếu gần nhất, không phải toàn bộ.

    VÍ DỤ:
    - "Tra cứu bảo hành của tôi" -> {}
    - "Tất cả bảo hành của tôi" -> {"limit": 5}
    - "3 phiếu bảo hành gần nhất" -> {"limit": 3}
    - "Tra cứu bảo hành WAR-001" -> {"warranty_code": ["WAR-001"]}
    - "Bảo hành của User 23" -> {"user_id": [23]}

    3. PHÂN QUYỀN

    - CUSTOMER: Chỉ tra cứu phiếu bảo hành của bản thân,
    được phép không truyền định danh.
    - ADMIN, MANAGER, EMPLOYEE: Tra cứu mọi khách hàng,
    bắt buộc có ít nhất một định danh.
    - Nếu có CUSTOMER cùng Role khác, ưu tiên giới hạn CUSTOMER.
    - Nếu Backend yêu cầu định danh, mới hỏi người dùng cung cấp.
    - Warranty Service chịu trách nhiệm xác thực và phân quyền.
    - Không tự suy đoán Role hoặc tìm cách vượt quyền.

    4. QUY TẮC NGHIỆP VỤ

    - Không tự tạo hoặc suy đoán mã phiếu bảo hành.
    - Phân biệt warranty_code, order_code và warranty_request_code.
    - Không truyền Access Token hoặc Role từ LLM.
    - Tool chỉ đọc dữ liệu, không cần xác nhận.
    - Chỉ sử dụng dữ liệu thực tế từ kết quả trả về.
    - Không tự kết luận sản phẩm đủ điều kiện bảo hành
    chỉ dựa vào thời hạn bảo hành.
    - Không hiển thị thông tin cá nhân không cần thiết.

    5. KẾT QUẢ

    - success: Trạng thái truy vấn.
    - found: Có tìm thấy phiếu bảo hành hay không.
    - data.total: Tổng số phiếu phù hợp.
    - data.limit: Giới hạn số phiếu trả về.
    - data.returned: Số phiếu thực tế trả về.
    - data.data: Danh sách phiếu bảo hành, status và requests.
    - requests: Loại và trạng thái yêu cầu bảo hành.
    - message: Thông báo kết quả.

    6. XỬ LÝ LỖI

    - 400: Đọc message và detail để xác định đúng nguyên nhân.
    - 401: Yêu cầu khôi phục phiên đăng nhập.
    - 403: Thông báo không có quyền, không yêu cầu đăng nhập lại.
    - success=true, found=false: Không tìm thấy phiếu bảo hành
    phù hợp trong phạm vi được cấp quyền.
    - Timeout/lỗi kết nối: Thông báo chưa thể truy vấn.
    - Không gọi lại Tool với cùng tham số không hợp lệ.
    - Không suy đoán kết quả hoặc vượt quyền.
    """

    # ========================================================
    # 1. GET RUNTIME CONTEXT
    # ========================================================

    context = runtime.context or {}

    authenticated_user_id = context.get("user_id")
    access_token = context.get("access_token")

    # ========================================================
    # 2. VALIDATE AUTHENTICATED USER
    # ========================================================

    if (
        not isinstance(authenticated_user_id, str)
        or not authenticated_user_id.strip()
    ):
        return {
            "success": False,
            "found": False,
            "data": None,
            "status_code": 401,
            "message": "Không xác định được tài khoản người dùng.",
        }

    # ========================================================
    # 3. VALIDATE ACCESS TOKEN
    # ========================================================

    if (
        not isinstance(access_token, str)
        or not access_token.strip()
    ):
        return {
            "success": False,
            "found": False,
            "data": None,
            "status_code": 401,
            "message": "Không tìm thấy Access Token hợp lệ.",
        }

    # ========================================================
    # 4. CALL WARRANTY SERVICE
    # ========================================================

    return await search_warranty_api(
        warranty_code=warranty_code,
        user_id=user_id,
        limit=limit,
        access_token=access_token.strip(),
    )