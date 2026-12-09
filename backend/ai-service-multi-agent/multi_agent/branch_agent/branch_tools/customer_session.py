from langchain_core.tools import tool
from langgraph.prebuilt import ToolRuntime

from ..branch_service.customer_session import (
    get_branch_list as get_branch_list_api,
    get_branch_detail as get_branch_detail_api,
)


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


# ==================== 1. GET BRANCH LIST TOOL ====================
@tool
async def get_branch_list(
    runtime: ToolRuntime[dict[str, str]],
):
    """
    Tra cứu danh sách chi nhánh đang hoạt động của hệ thống.

    WHEN TO USE:
    - Khi khách hàng muốn xem danh sách hoặc số lượng chi nhánh.
    - Khi khách hàng muốn tìm chi nhánh theo tên hoặc địa chỉ.
    - Khi khách hàng cần lựa chọn chi nhánh để đặt hàng.
    - Khi chưa xác định được Branch ID.

    BEHAVIOR:
    - Lấy danh sách mới nhất từ Branch Service.
    - Chỉ lấy chi nhánh đang hoạt động và đã có địa chỉ.
    - Không yêu cầu khách hàng xác nhận.

    RETURNS:
    - success: Trạng thái thực hiện.
    - total: Tổng số chi nhánh trong danh sách.
    - data: Danh sách chi nhánh gồm:
        + branchId: ID chi nhánh.
        + branchName: Tên chi nhánh.
        + addressLine: Địa chỉ.
        + ward: Phường hoặc xã.
        + province: Tỉnh hoặc thành phố.
    - status_code: Mã trạng thái.
    - message: Thông báo kết quả.

    RESTRICTIONS:
    - Không tự tạo thông tin chi nhánh.
    - Không tự lựa chọn chi nhánh thay khách hàng.
    - Không kiểm tra tồn kho sản phẩm.
    - Không yêu cầu khách hàng cung cấp Access Token.
    """

    # 1. GET RUNTIME CONTEXT

    context = runtime.context or {}
    access_token = context.get("access_token")

    # 2. VALIDATE AUTHENTICATION

    if (
        not isinstance(access_token, str)
        or not access_token.strip()
    ):
        return _error_response(
            "Access Token không hợp lệ.",
            401,
        )

    # 3. CALL API

    print("[BRANCH TOOL] GET branch list")

    result = await get_branch_list_api(
        access_token=access_token.strip(),
    )

    # 4. HANDLE API ERROR

    if result["success"] is not True:
        print(
            "[BRANCH TOOL] GET FAILED:",
            result["status_code"],
        )
        return result

    # 5. RETURN RESPONSE

    print("[BRANCH TOOL] GET SUCCESS")

    return result


# ==================== 2. GET BRANCH DETAIL TOOL ====================
@tool
async def get_branch_detail(
    runtime: ToolRuntime[dict[str, str]],
    branch_id: str,
):
    """
    Tra cứu thông tin chi tiết của một chi nhánh cụ thể.

    WHEN TO USE:
    - Khi khách hàng muốn xem chi tiết chi nhánh.
    - Khi khách hàng muốn biết địa chỉ chi nhánh.
    - Khi khách hàng muốn biết số điện thoại hoặc email.
    - Khi khách hàng muốn biết giờ mở cửa hoặc đóng cửa.
    - Khi khách hàng muốn xem lịch hoạt động trong tuần.
    - Khi khách hàng đã lựa chọn chi nhánh để đặt hàng.
    - Khi cần cung cấp thông tin chi nhánh cho Order Agent.

    PARAMETERS:
    - branch_id: ID chính xác của chi nhánh, dạng chuỗi số.

    BEHAVIOR:
    - Lấy thông tin mới nhất từ Branch Service.
    - Kiểm tra chi nhánh tồn tại và đang hoạt động.
    - Lấy địa chỉ, liên hệ và lịch hoạt động đã cấu hình.
    - Không yêu cầu xác nhận vì đây là thao tác tra cứu.

    RETURNS:
    - success: Trạng thái thực hiện.
    - data:
        + branchId: ID chi nhánh.
        + branchCode: Mã chi nhánh.
        + branchName: Tên chi nhánh.
        + branchPhone: Số điện thoại.
        + branchEmail: Email.
        + branchStatus: Trạng thái chi nhánh.
        + addressLine: Địa chỉ.
        + ward: Phường hoặc xã.
        + province: Tỉnh hoặc thành phố.
        + businessHours: Danh sách giờ hoạt động.
            * dayOfWeek: Ngày trong tuần.
            * openTime: Giờ mở cửa, HH:mm:ss hoặc null.
            * closeTime: Giờ đóng cửa, HH:mm:ss hoặc null.
            * isClosed: Ngày nghỉ theo lịch cấu hình.
    - status_code: Mã trạng thái.
    - message: Thông báo kết quả.

    RESTRICTIONS:
    - Không tự tạo hoặc suy đoán Branch ID.
    - Nếu chưa biết Branch ID, sử dụng get_branch_list.
    - Không tự suy đoán giờ hoạt động.
    - Không xem ngày chưa có dữ liệu là ngày nghỉ.
    - Không xem ACTIVE là đang mở cửa tại thời điểm hiện tại.
    - Không tự lựa chọn chi nhánh thay khách hàng.
    - Không thực hiện đặt hàng hoặc kiểm tra tồn kho.
    """

    # 1. GET RUNTIME CONTEXT

    context = runtime.context or {}
    access_token = context.get("access_token")

    # 2. VALIDATE AUTHENTICATION

    if (
        not isinstance(access_token, str)
        or not access_token.strip()
    ):
        return _error_response(
            "Access Token không hợp lệ.",
            401,
        )

    # 3. VALIDATE INPUT

    if not isinstance(branch_id, str):
        return _error_response(
            "Branch ID phải là chuỗi ký tự.",
            400,
        )

    branch_id = branch_id.strip()

    # 4. CALL API

    print("[BRANCH TOOL] GET branch detail")

    result = await get_branch_detail_api(
        access_token=access_token.strip(),
        branch_id=branch_id,
    )

    # 5. HANDLE API ERROR

    if result["success"] is not True:
        print(
            "[BRANCH TOOL] GET FAILED:",
            result["status_code"],
        )
        return result

    # 6. RETURN RESPONSE

    print("[BRANCH TOOL] GET SUCCESS")

    return result