import json
import re

from langchain_core.tools import tool
from langchain_core.messages import ToolMessage
from langgraph.prebuilt import ToolRuntime
from langgraph.types import interrupt

from ..customer_service import customer_session as api


# ==================== ERROR RESPONSES ====================

AUTH_ERROR = {
    "success": False,
    "data": None,
    "status_code": 401,
    "message": "Phiên đăng nhập không hợp lệ.",
    "outcome_unknown": False,
}

BAD_REQUEST = {
    "success": False,
    "data": None,
    "status_code": 400,
    "message": "Thông tin không hợp lệ.",
    "outcome_unknown": False,
}

CANCELLED = {
    "success": False,
    "data": None,
    "status_code": None,
    "message": "Khách hàng đã hủy yêu cầu.",
    "outcome_unknown": False,
    "cancelled": True,
}

UNKNOWN_RESULT = {
    "success": False,
    "data": None,
    "status_code": 502,
    "message": "Chưa xác minh được kết quả thao tác.",
    "outcome_unknown": True,
}


# ==================== 1. GET CUSTOMER INFORMATION ====================

@tool
async def get_customer_information(runtime: ToolRuntime[dict[str, str]]):
    """
    Tra cứu thông tin khách hàng đang đăng nhập.

    WHEN TO USE:
    - Khi khách hàng muốn xem thông tin cá nhân.
    - Khi cần tra cứu họ tên, ngày sinh, giới tính, trạng thái.
    - Khi cần lấy danh sách địa chỉ và địa chỉ mặc định.
    - Trước khi chỉnh sửa, xóa hoặc thiết lập địa chỉ mặc định.

    RESTRICTIONS:
    - Không yêu cầu khách hàng cung cấp User ID hoặc Access Token.
    - Không sử dụng dữ liệu cũ thay thế kết quả Tool.
    - Không cần khách hàng xác nhận.
    """
    # 1. GET RUNTIME CONTEXT
    context = runtime.context or {}
    user_id = context.get("user_id")
    access_token = context.get("access_token")

    if not user_id or not access_token:
        return AUTH_ERROR.copy()

    # 2. CALL GET API
    print("[CUSTOMER TOOL] GET customer information")

    result = await api.get_customer_information(access_token)

    # 3. RETURN RESPONSE
    return result


# ==================== 2. UPDATE CUSTOMER INFORMATION ====================

@tool
async def update_customer_information(
    runtime: ToolRuntime[dict[str, str]],
    customer_full_name: str | None = None,
    customer_date_of_birth: str | None = None,
    customer_gender: str | None = None,
):
    """
    Cập nhật thông tin cá nhân của khách hàng đang đăng nhập.

    PARAMETERS:
    - customer_full_name: Họ tên, tối đa 100 ký tự.
    - customer_date_of_birth: Ngày sinh, định dạng YYYY-MM-DD.
    - customer_gender: MALE, FEMALE hoặc OTHER.

    BEHAVIOR:
    - Chỉ truyền những thông tin khách hàng muốn cập nhật.
    - Phải cung cấp ít nhất một trường.
    - Tool tự yêu cầu khách hàng xác nhận.
    - Tra cứu lại thông tin sau khi cập nhật.

    RESTRICTIONS:
    - Không tự suy đoán thông tin khách hàng.
    - Không sử dụng Tool này để cập nhật tài khoản hoặc địa chỉ.
    - Không tự động gọi lại Tool khi thất bại hoặc bị hủy.
    """
    # 1. GET RUNTIME CONTEXT
    context = runtime.context or {}
    user_id = context.get("user_id")
    access_token = context.get("access_token")

    if not user_id or not access_token:
        return AUTH_ERROR.copy()

    # 2. BUILD PAYLOAD
    payload = {}

    if customer_full_name is not None:
        payload["customer_full_name"] = customer_full_name.strip()

    if customer_date_of_birth is not None:
        payload["customer_date_of_birth"] = customer_date_of_birth

    if customer_gender is not None:
        payload["customer_gender"] = customer_gender

    if not payload:
        return {**BAD_REQUEST, "message": "Chưa cung cấp thông tin cần cập nhật."}

    # 3. HUMAN-IN-THE-LOOP
    print("[CUSTOMER TOOL] WAITING FOR APPROVAL")

    approved = interrupt({
        "action": "update_customer_information",
        "message": "Bạn có xác nhận cập nhật thông tin khách hàng không?",
        "data": payload,
    })

    if approved is not True:
        return CANCELLED.copy()

    # 4. CALL PATCH API
    print("[CUSTOMER TOOL] PATCH customer information")

    result = await api.update_customer_information(access_token, **payload)

    if not result["success"]:
        return result

    # 5. GET CUSTOMER INFORMATION FOR VERIFICATION
    verification = await api.get_customer_information(access_token)

    if not verification["success"]:
        return UNKNOWN_RESULT.copy()

    current_data = verification["data"]

    if not isinstance(current_data, dict):
        return UNKNOWN_RESULT.copy()

    # 6. VERIFY UPDATED INFORMATION
    for key, value in payload.items():
        if current_data.get(key) != value:
            return UNKNOWN_RESULT.copy()

    # 7. RETURN RESPONSE
    print("[CUSTOMER TOOL] UPDATE CUSTOMER INFORMATION SUCCESS")

    return {
        "success": True,
        "data": current_data,
        "status_code": result["status_code"],
        "message": "Cập nhật thông tin khách hàng thành công.",
        "outcome_unknown": False,
    }


# ==================== 3. CREATE CUSTOMER ADDRESS ====================

@tool
async def create_customer_address(
    runtime: ToolRuntime[dict[str, str]],
    customer_address_line: str,
    customer_address_ward: str,
    customer_address_province: str,
    customer_address_default: bool | None = None,
):
    """
    Thêm địa chỉ mới cho khách hàng đang đăng nhập.

    PARAMETERS:
    - customer_address_line: Địa chỉ chi tiết.
    - customer_address_ward: Phường hoặc xã.
    - customer_address_province: Tỉnh hoặc thành phố.
    - customer_address_default: Đặt làm mặc định nếu khách hàng yêu cầu.

    BEHAVIOR:
    - Địa chỉ đầu tiên được Backend tự động đặt làm mặc định.
    - Tool tự yêu cầu khách hàng xác nhận.
    - Kiểm tra lại địa chỉ sau khi thêm.

    RESTRICTIONS:
    - Không tự suy đoán địa chỉ.
    - Hỏi bổ sung nếu thiếu thông tin bắt buộc.
    - Không tự động gọi lại Tool khi thất bại hoặc bị hủy.
    """
    # 1. GET RUNTIME CONTEXT
    context = runtime.context or {}
    user_id = context.get("user_id")
    access_token = context.get("access_token")

    if not user_id or not access_token:
        return AUTH_ERROR.copy()

    # 2. BUILD PAYLOAD
    payload = {
        "customer_address_line": customer_address_line.strip(),
        "customer_address_ward": customer_address_ward.strip(),
        "customer_address_province": customer_address_province.strip(),
    }

    if customer_address_default is not None:
        payload["customer_address_default"] = customer_address_default

    # 3. HUMAN-IN-THE-LOOP
    print("[CUSTOMER TOOL] WAITING FOR APPROVAL")

    approved = interrupt({
        "action": "create_customer_address",
        "message": "Bạn có xác nhận thêm địa chỉ này không?",
        "data": payload,
    })

    if approved is not True:
        return CANCELLED.copy()

    # 4. GET CURRENT ADDRESSES
    before = await api.get_customer_information(access_token)

    if not before["success"]:
        return before

    if not isinstance(before["data"], dict):
        return {**BAD_REQUEST, "message": "Không lấy được thông tin khách hàng."}

    old_addresses = before["data"].get("addresses")

    if not isinstance(old_addresses, list):
        return {**BAD_REQUEST, "message": "Không lấy được danh sách địa chỉ."}

    # 5. CALL POST API
    print("[CUSTOMER TOOL] POST customer address")

    result = await api.create_customer_address(access_token, **payload)

    if not result["success"]:
        return result

    if not isinstance(result["data"], dict):
        return UNKNOWN_RESULT.copy()

    address_id = result["data"].get("customer_address_id")

    if not address_id:
        return UNKNOWN_RESULT.copy()

    # 6. VERIFY CREATED ADDRESS
    verification = await api.get_customer_information(access_token)

    if not verification["success"]:
        return UNKNOWN_RESULT.copy()

    if not isinstance(verification["data"], dict):
        return UNKNOWN_RESULT.copy()

    addresses = verification["data"].get("addresses")

    if not isinstance(addresses, list):
        return UNKNOWN_RESULT.copy()

    expected = payload.copy()
    expected["customer_address_default"] = not old_addresses or customer_address_default is True

    for address in addresses:
        if address["customer_address_id"] == address_id:

            for key, value in expected.items():
                if address.get(key) != value:
                    return UNKNOWN_RESULT.copy()

            if expected["customer_address_default"]:
                default_count = 0

                for item in addresses:
                    if item.get("customer_address_default") is True:
                        default_count += 1

                if default_count != 1:
                    return UNKNOWN_RESULT.copy()

            # 7. RETURN RESPONSE
            print("[CUSTOMER TOOL] CREATE ADDRESS SUCCESS")

            return {
                "success": True,
                "data": address,
                "status_code": result["status_code"],
                "message": "Thêm địa chỉ thành công.",
                "outcome_unknown": False,
            }

    return UNKNOWN_RESULT.copy()


# ==================== 4. UPDATE CUSTOMER ADDRESS ====================

@tool
async def update_customer_address(
    runtime: ToolRuntime[dict[str, str]],
    address_id: str,
    customer_address_line: str | None = None,
    customer_address_ward: str | None = None,
    customer_address_province: str | None = None,
):
    """
    Chỉnh sửa địa chỉ hiện có của khách hàng.

    PARAMETERS:
    - address_id: ID địa chỉ lấy từ get_customer_information.
    - customer_address_line: Địa chỉ chi tiết mới.
    - customer_address_ward: Phường hoặc xã mới.
    - customer_address_province: Tỉnh hoặc thành phố mới.

    BEHAVIOR:
    - Chỉ truyền những trường cần cập nhật.
    - Phải cung cấp ít nhất một trường.
    - Tool tự yêu cầu khách hàng xác nhận.
    - Kiểm tra lại địa chỉ sau khi cập nhật.

    RESTRICTIONS:
    - Không tự suy đoán ID địa chỉ.
    - Phải tra cứu địa chỉ trước khi cập nhật.
    - Không sử dụng Tool này để thay đổi địa chỉ mặc định.
    - Không tự động gọi lại Tool khi thất bại hoặc bị hủy.
    """
    # 1. GET RUNTIME CONTEXT
    context = runtime.context or {}
    user_id = context.get("user_id")
    access_token = context.get("access_token")

    if not user_id or not access_token:
        return AUTH_ERROR.copy()

    # 2. VALIDATE ADDRESS ID
    if not re.fullmatch(r"[1-9][0-9]{0,18}", address_id):
        return {**BAD_REQUEST, "message": "ID địa chỉ không hợp lệ."}

    # 3. BUILD PAYLOAD
    payload = {}

    if customer_address_line is not None:
        payload["customer_address_line"] = customer_address_line.strip()

    if customer_address_ward is not None:
        payload["customer_address_ward"] = customer_address_ward.strip()

    if customer_address_province is not None:
        payload["customer_address_province"] = customer_address_province.strip()

    if not payload:
        return {**BAD_REQUEST, "message": "Chưa cung cấp thông tin cần cập nhật."}

    # 4. GET ADDRESS FROM STATE
    current_address = None

    for message in reversed(runtime.state.get("messages", [])):
        if isinstance(message, ToolMessage) and message.name == "get_customer_information":
            try:
                result = json.loads(message.content)

                if result.get("success") is True:
                    for address in result["data"]["addresses"]:
                        if address["customer_address_id"] == address_id:
                            current_address = address
                            break

            except (ValueError, KeyError, TypeError, AttributeError):
                pass

            break

    if current_address is None:
        return {**BAD_REQUEST, "message": "Vui lòng tra cứu địa chỉ trước khi cập nhật."}

    # 5. HUMAN-IN-THE-LOOP
    print("[CUSTOMER TOOL] WAITING FOR APPROVAL")

    approved = interrupt({
        "action": "update_customer_address",
        "message": "Bạn có xác nhận cập nhật địa chỉ này không?",
        "data": {
            "address_id": address_id,
            "current_address": current_address,
            **payload,
        },
    })

    if approved is not True:
        return CANCELLED.copy()

    # 6. CHECK ADDRESS BEFORE UPDATE
    before = await api.get_customer_information(access_token)

    if not before["success"]:
        return before

    if not isinstance(before["data"], dict):
        return {**BAD_REQUEST, "message": "Không lấy được thông tin khách hàng."}

    if current_address not in before["data"].get("addresses", []):
        return {
            **BAD_REQUEST,
            "status_code": 409,
            "message": "Địa chỉ đã thay đổi. Vui lòng tra cứu lại.",
        }

    # 7. CALL PATCH API
    print("[CUSTOMER TOOL] PATCH customer address")

    result = await api.update_customer_address(access_token, address_id, **payload)

    if not result["success"]:
        return result

    # 8. VERIFY UPDATED ADDRESS
    verification = await api.get_customer_information(access_token)

    if not verification["success"]:
        return UNKNOWN_RESULT.copy()

    if not isinstance(verification["data"], dict):
        return UNKNOWN_RESULT.copy()

    addresses = verification["data"].get("addresses")

    if not isinstance(addresses, list):
        return UNKNOWN_RESULT.copy()

    for address in addresses:
        if address["customer_address_id"] == address_id:

            for key, value in payload.items():
                if address.get(key) != value:
                    return UNKNOWN_RESULT.copy()

            # 9. RETURN RESPONSE
            print("[CUSTOMER TOOL] UPDATE ADDRESS SUCCESS")

            return {
                "success": True,
                "data": address,
                "status_code": result["status_code"],
                "message": "Cập nhật địa chỉ thành công.",
                "outcome_unknown": False,
            }

    return UNKNOWN_RESULT.copy()


# ==================== 5. DELETE CUSTOMER ADDRESS ====================

@tool
async def delete_customer_address(
    runtime: ToolRuntime[dict[str, str]],
    address_id: str,
):
    """
    Xóa địa chỉ hiện có của khách hàng.

    PARAMETERS:
    - address_id: ID địa chỉ lấy từ get_customer_information.

    BEHAVIOR:
    - Tool tự yêu cầu khách hàng xác nhận trước khi xóa.
    - Kiểm tra lại danh sách địa chỉ sau khi xóa.
    - Nếu xóa địa chỉ mặc định, Backend chọn địa chỉ còn lại
      làm mặc định nếu có.

    RESTRICTIONS:
    - Không tự suy đoán ID địa chỉ.
    - Phải tra cứu địa chỉ trước khi xóa.
    - Không tự xác nhận thay khách hàng.
    - Không tự động gọi lại Tool khi thất bại hoặc bị hủy.
    """
    # 1. GET RUNTIME CONTEXT
    context = runtime.context or {}
    user_id = context.get("user_id")
    access_token = context.get("access_token")

    if not user_id or not access_token:
        return AUTH_ERROR.copy()

    # 2. VALIDATE ADDRESS ID
    if not re.fullmatch(r"[1-9][0-9]{0,18}", address_id):
        return {**BAD_REQUEST, "message": "ID địa chỉ không hợp lệ."}

    # 3. GET ADDRESS FROM STATE
    current_address = None

    for message in reversed(runtime.state.get("messages", [])):
        if isinstance(message, ToolMessage) and message.name == "get_customer_information":
            try:
                result = json.loads(message.content)

                if result.get("success") is True:
                    for address in result["data"]["addresses"]:
                        if address["customer_address_id"] == address_id:
                            current_address = address
                            break

            except (ValueError, KeyError, TypeError, AttributeError):
                pass

            break

    if current_address is None:
        return {**BAD_REQUEST, "message": "Vui lòng tra cứu địa chỉ trước khi xóa."}

    # 4. HUMAN-IN-THE-LOOP
    print("[CUSTOMER TOOL] WAITING FOR APPROVAL")

    approved = interrupt({
        "action": "delete_customer_address",
        "message": "Bạn có xác nhận xóa địa chỉ này không?",
        "data": {
            "address_id": address_id,
            "current_address": current_address,
        },
    })

    if approved is not True:
        return CANCELLED.copy()

    # 5. CHECK ADDRESS BEFORE DELETE
    before = await api.get_customer_information(access_token)

    if not before["success"]:
        return before

    if not isinstance(before["data"], dict):
        return {**BAD_REQUEST, "message": "Không lấy được thông tin khách hàng."}

    if current_address not in before["data"].get("addresses", []):
        return {
            **BAD_REQUEST,
            "status_code": 409,
            "message": "Địa chỉ đã thay đổi. Vui lòng tra cứu lại.",
        }

    # 6. CALL DELETE API
    print("[CUSTOMER TOOL] DELETE customer address")

    result = await api.delete_customer_address(access_token, address_id)

    if not result["success"]:
        return result

    # 7. VERIFY DELETED ADDRESS
    verification = await api.get_customer_information(access_token)

    if not verification["success"]:
        return UNKNOWN_RESULT.copy()

    if not isinstance(verification["data"], dict):
        return UNKNOWN_RESULT.copy()

    addresses = verification["data"].get("addresses")

    if not isinstance(addresses, list):
        return UNKNOWN_RESULT.copy()

    for address in addresses:
        if address["customer_address_id"] == address_id:
            return UNKNOWN_RESULT.copy()

    # 8. VERIFY DEFAULT ADDRESS
    if current_address.get("customer_address_default") and addresses:
        default_count = 0

        for address in addresses:
            if address.get("customer_address_default") is True:
                default_count += 1

        if default_count != 1:
            return UNKNOWN_RESULT.copy()

    # 9. RETURN RESPONSE
    print("[CUSTOMER TOOL] DELETE ADDRESS SUCCESS")

    return {
        "success": True,
        "data": {
            "deleted_address_id": address_id,
            "addresses": addresses,
        },
        "status_code": result["status_code"],
        "message": "Xóa địa chỉ thành công.",
        "outcome_unknown": False,
    }


# ==================== 6. SET DEFAULT CUSTOMER ADDRESS ====================

@tool
async def set_default_customer_address(
    runtime: ToolRuntime[dict[str, str]],
    address_id: str,
):
    """
    Thiết lập địa chỉ mặc định cho khách hàng.

    PARAMETERS:
    - address_id: ID địa chỉ lấy từ get_customer_information.

    BEHAVIOR:
    - Tool tự yêu cầu khách hàng xác nhận.
    - Kiểm tra lại địa chỉ mặc định sau khi cập nhật.
    - Chỉ tồn tại một địa chỉ mặc định.

    RESTRICTIONS:
    - Không tự suy đoán ID địa chỉ.
    - Phải tra cứu địa chỉ trước khi thao tác.
    - Không sử dụng Tool này để thêm hoặc chỉnh sửa địa chỉ.
    - Không tự động gọi lại Tool khi thất bại hoặc bị hủy.
    """
    # 1. GET RUNTIME CONTEXT
    context = runtime.context or {}
    user_id = context.get("user_id")
    access_token = context.get("access_token")

    if not user_id or not access_token:
        return AUTH_ERROR.copy()

    # 2. VALIDATE ADDRESS ID
    if not re.fullmatch(r"[1-9][0-9]{0,18}", address_id):
        return {**BAD_REQUEST, "message": "ID địa chỉ không hợp lệ."}

    # 3. GET ADDRESS FROM STATE
    current_address = None

    for message in reversed(runtime.state.get("messages", [])):
        if isinstance(message, ToolMessage) and message.name == "get_customer_information":
            try:
                result = json.loads(message.content)

                if result.get("success") is True:
                    for address in result["data"]["addresses"]:
                        if address["customer_address_id"] == address_id:
                            current_address = address
                            break

            except (ValueError, KeyError, TypeError, AttributeError):
                pass

            break

    if current_address is None:
        return {**BAD_REQUEST, "message": "Vui lòng tra cứu địa chỉ trước khi thao tác."}

    # 4. HUMAN-IN-THE-LOOP
    print("[CUSTOMER TOOL] WAITING FOR APPROVAL")

    approved = interrupt({
        "action": "set_default_customer_address",
        "message": "Bạn có xác nhận đặt địa chỉ này làm mặc định không?",
        "data": {
            "address_id": address_id,
            "current_address": current_address,
        },
    })

    if approved is not True:
        return CANCELLED.copy()

    # 5. CHECK ADDRESS BEFORE UPDATE
    before = await api.get_customer_information(access_token)

    if not before["success"]:
        return before

    if not isinstance(before["data"], dict):
        return {**BAD_REQUEST, "message": "Không lấy được thông tin khách hàng."}

    if current_address not in before["data"].get("addresses", []):
        return {
            **BAD_REQUEST,
            "status_code": 409,
            "message": "Địa chỉ đã thay đổi. Vui lòng tra cứu lại.",
        }

    # 6. CALL PATCH API
    print("[CUSTOMER TOOL] PATCH default customer address")

    result = await api.set_default_customer_address(access_token, address_id)

    if not result["success"]:
        return result

    # 7. VERIFY DEFAULT ADDRESS
    verification = await api.get_customer_information(access_token)

    if not verification["success"]:
        return UNKNOWN_RESULT.copy()

    if not isinstance(verification["data"], dict):
        return UNKNOWN_RESULT.copy()

    addresses = verification["data"].get("addresses")

    if not isinstance(addresses, list):
        return UNKNOWN_RESULT.copy()

    default_addresses = []

    for address in addresses:
        if address.get("customer_address_default") is True:
            default_addresses.append(address)

    if len(default_addresses) != 1:
        return UNKNOWN_RESULT.copy()

    default_address = default_addresses[0]

    if default_address["customer_address_id"] != address_id:
        return UNKNOWN_RESULT.copy()

    # 8. RETURN RESPONSE
    print("[CUSTOMER TOOL] SET DEFAULT ADDRESS SUCCESS")

    return {
        "success": True,
        "data": default_address,
        "status_code": result["status_code"],
        "message": "Thiết lập địa chỉ mặc định thành công.",
        "outcome_unknown": False,
    }