from typing import Literal

from langchain.tools import tool, ToolRuntime

from services.customer_service import (
    search_customer as search_customer_api,
    update_customer_information as update_customer_information_api,
    create_customer_address as create_customer_address_api,
    update_customer_address as update_customer_address_api,
    delete_customer_address as delete_customer_address_api,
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


# ============================================================
# WRITE TOOL AUTHENTICATION
# ============================================================

def _write_auth(runtime: ToolRuntime):
    context = runtime.context or {}
    user_id = context.get("user_id")
    token = context.get("access_token")
    if not isinstance(user_id, str) or not user_id.strip():
        return None, None, {
            "success": False, "data": None, "status_code": 401,
            "message": "Không xác định được tài khoản đăng nhập.",
        }
    if not isinstance(token, str) or not token.strip():
        return None, None, {
            "success": False, "data": None, "status_code": 401,
            "message": "Không tìm thấy Access Token hợp lệ.",
        }
    return user_id.strip(), token.strip(), None


# ============================================================
# UPDATE CUSTOMER INFORMATION TOOL
# ============================================================

@tool
async def update_customer_information(
    runtime: ToolRuntime,
    customer_full_name: str | None = None,
    customer_date_of_birth: str | None = None,
    customer_gender: Literal["MALE", "FEMALE", "OTHER"] | None = None,
    clear_fields: list[Literal["customer_full_name", "customer_date_of_birth", "customer_gender"]] | None = None,
):
    """
    Cập nhật hồ sơ của bản thân qua JWT, không truyền User ID.

    THAM SỐ:
    - customer_full_name: Họ tên, tối đa 100 ký tự.
    - customer_date_of_birth: Ngày sinh YYYY-MM-DD, không ở tương lai.
    - customer_gender: MALE, FEMALE, OTHER.
    - clear_fields: Danh sách trường cần xóa giá trị (gửi null).
    - Chỉ truyền trường cần thay đổi; ít nhất một thay đổi.
    - Chỉ dùng clear_fields nếu người dùng yêu cầu xóa rõ ràng.

    QUY TẮC:
    - Trình bày thay đổi và yêu cầu xác nhận trước khi gọi.
    - Không cập nhật tên tài khoản, phone, email hoặc địa chỉ bằng Tool này.
    - Không tự suy đoán dữ liệu; không cập nhật hồ sơ người khác.
    - Trả lời theo success, data, message; lỗi theo message/detail.
    - outcome_unknown=true: tra cứu lại bằng search_customer(), không tự thử lại.
    """
    user_id, token, error = _write_auth(runtime)
    if error is not None:
        return error
    return await update_customer_information_api(
        customer_full_name=customer_full_name,
        customer_date_of_birth=customer_date_of_birth,
        customer_gender=customer_gender,
        clear_fields=clear_fields,
        access_token=token,
        authenticated_user_id=user_id,
    )


# ============================================================
# CREATE CUSTOMER ADDRESS TOOL
# ============================================================

@tool
async def create_customer_address(
    runtime: ToolRuntime,
    customer_address_line: str,
    customer_address_ward: str,
    customer_address_province: str,
    customer_address_default: bool,
):
    """
    Thêm địa chỉ vào hồ sơ của bản thân qua JWT.

    THAM SỐ BẮT BUỘC:
    - customer_address_line: Địa chỉ chi tiết, tối đa 255 ký tự.
    - customer_address_ward: Phường/xã.
    - customer_address_province: Tỉnh/thành phố.
    - customer_address_default: Có đặt làm mặc định không (boolean).

    QUY TẮC:
    - Chỉ thêm khi người dùng yêu cầu lưu địa chỉ, không tự lưu khi đặt hàng.
    - Không tự bổ sung địa danh hoặc chọn trạng thái mặc định.
    - true sẽ bỏ mặc định của địa chỉ cũ; giải thích khi xác nhận.
    - Trình bày đầy đủ địa chỉ và yêu cầu xác nhận trước khi gọi.
    - Trả lời theo kết quả thực tế; lỗi theo message/detail.
    - outcome_unknown=true: tra cứu lại bằng search_customer(), không tự thử lại.
    """
    _, token, error = _write_auth(runtime)
    if error is not None:
        return error
    return await create_customer_address_api(
        customer_address_line=customer_address_line,
        customer_address_ward=customer_address_ward,
        customer_address_province=customer_address_province,
        customer_address_default=customer_address_default,
        access_token=token,
    )


# ============================================================
# UPDATE CUSTOMER ADDRESS TOOL
# ============================================================

@tool
async def update_customer_address(
    runtime: ToolRuntime,
    address_id: str,
    customer_address_line: str,
    customer_address_ward: str,
    customer_address_province: str,
    customer_address_default: bool,
):
    """
    Sửa địa chỉ hoặc đặt địa chỉ mặc định của bản thân qua JWT.

    THAM SỐ BẮT BUỘC:
    - address_id: customer_address_id dạng chuỗi từ search_customer().
    - customer_address_line: Địa chỉ chi tiết, tối đa 255 ký tự.
    - customer_address_ward: Phường/xã.
    - customer_address_province: Tỉnh/thành phố.
    - customer_address_default: Trạng thái mặc định (boolean).

    QUY TẮC:
    - Dùng search_customer() lấy địa chỉ hiện tại, xác định đúng ID.
    - API yêu cầu cả 4 trường; giữ nguyên giá trị không được yêu cầu sửa.
    - Nếu nhiều địa chỉ phù hợp, hỏi người dùng chọn; không đoán ID.
    - true sẽ bỏ mặc định của địa chỉ khác; false có thể làm mất mặc định.
    - Trình bày kết quả dự kiến và yêu cầu xác nhận trước khi gọi.
    - Trả lời theo kết quả thực tế; lỗi theo message/detail.
    - outcome_unknown=true: tra cứu lại bằng search_customer(), không tự thử lại.
    """
    _, token, error = _write_auth(runtime)
    if error is not None:
        return error
    return await update_customer_address_api(
        address_id=address_id,
        customer_address_line=customer_address_line,
        customer_address_ward=customer_address_ward,
        customer_address_province=customer_address_province,
        customer_address_default=customer_address_default,
        access_token=token,
    )


# ============================================================
# DELETE CUSTOMER ADDRESS TOOL
# ============================================================

@tool
async def delete_customer_address(runtime: ToolRuntime, address_id: str):
    """
    Xóa một địa chỉ đã đăng ký của bản thân qua JWT.

    - address_id: customer_address_id dạng chuỗi từ search_customer().
    - Tra cứu địa chỉ hiện tại, xác định đúng ID; không tự suy đoán.
    - Nếu nhiều địa chỉ phù hợp, hỏi người dùng chọn.
    - Trình bày địa chỉ cần xóa và yêu cầu xác nhận trước khi gọi.
    - Không tự xóa hoặc tự chọn địa chỉ mặc định thay thế.
    - Chỉ báo thành công khi API xác nhận; lỗi theo message/detail.
    - outcome_unknown=true: tra cứu lại bằng search_customer(), không tự thử lại.
    """
    _, token, error = _write_auth(runtime)
    if error is not None:
        return error
    return await delete_customer_address_api(address_id=address_id, access_token=token)
