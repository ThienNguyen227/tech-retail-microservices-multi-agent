import re

from langchain_core.tools import tool
from langgraph.prebuilt import ToolRuntime
from langgraph.types import Command, interrupt

import json

from typing import Literal
from langchain_core.messages import ToolMessage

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
    mode: Literal["prepare", "execute"],
    user_name: str | None = None,
    user_phone: str | None = None,
):
    """
    Cập nhật thông tin tài khoản của khách hàng đang đăng nhập.

    MODES:
    - prepare: Lưu thông tin cần cập nhật vào State.
    - execute: Đọc thông tin từ State, xác nhận và gọi API.

    PARAMETERS:
    - user_name: Tên tài khoản mới, từ 1 đến 50 ký tự.
    - user_phone: Số điện thoại mới, từ 10 đến 11 chữ số.

    RULES:
    - Chỉ truyền user_name và user_phone ở mode prepare.
    - Chỉ truyền mode ở chế độ execute.
    - Có thể gọi prepare nhiều lần để bổ sung thông tin.
    - Không gọi prepare và execute cùng lúc.
    - Không tự tạo hoặc suy đoán dữ liệu.
    - Không thông báo cập nhật thành công khi mới prepare.
    - Không tự động thực hiện lại khi thất bại hoặc bị hủy.
    - Không hỗ trợ cập nhật email, mật khẩu, quyền và trạng thái.
    """

    # 1. Hàm trả kết quả và cập nhật State

    def respond(result, stage="finished", account_update=None):

        update = {
            "messages": [
                ToolMessage(
                    name="update_account_information",
                    tool_call_id=runtime.tool_call_id,
                    content=json.dumps(
                        result,
                        ensure_ascii=False,
                        default=str,
                    ),
                    artifact={
                        "stage": stage,
                        "result": result,
                    },
                )
            ]
        }

        if account_update is not None:
            update["account_update"] = account_update

        return Command(update=update)

    # 2. GET RUNTIME CONTEXT

    context = runtime.context or {}

    user_id = context.get("user_id")
    access_token = context.get("access_token")

    # 3. VALIDATE AUTHENTICATION

    if not isinstance(user_id, str) or not user_id.strip():

        return respond(
            _error_response(
                "Không xác định được tài khoản.", 401
            )
        )

    if not isinstance(access_token, str) or not access_token.strip():

        return respond(
            _error_response(
                "Access Token không hợp lệ.", 401
            )
        )

    user_id = user_id.strip()
    access_token = access_token.strip()

    # 4. GET ACCOUNT UPDATE STATE

    payload = dict(
        runtime.state.get("account_update") or {}
    )

    # 5. PREPARE MODE

    if mode == "prepare":

        if user_name is None and user_phone is None:

            return respond(
                _error_response(
                    "Chưa cung cấp thông tin cần cập nhật.", 400
                )
            )

        if user_name is not None:
            payload["user_name"] = user_name

        if user_phone is not None:
            payload["user_phone"] = user_phone

    # 6. EXECUTE MODE

    elif mode == "execute":

        if user_name is not None or user_phone is not None:

            return respond(
                _error_response(
                    "Chế độ execute không nhận dữ liệu mới.", 400
                )
            )

    # 7. VALIDATE PAYLOAD

    if not payload:

        return respond(
            _error_response(
                "Chưa có thông tin cần cập nhật.", 400
            )
        )

    if set(payload) - {"user_name", "user_phone"}:

        return respond(
            _error_response(
                "Dữ liệu chứa trường không được hỗ trợ.", 400
            )
        )

    if "user_name" in payload:

        name = payload["user_name"]

        if not isinstance(name, str):

            return respond(
                _error_response(
                    "Tên tài khoản phải là chuỗi ký tự.", 400
                )
            )

        name = name.strip()

        if not 1 <= len(name) <= 50:

            return respond(
                _error_response(
                    "Tên tài khoản phải từ 1 đến 50 ký tự.", 400
                )
            )

        payload["user_name"] = name

    if "user_phone" in payload:

        phone = payload["user_phone"]

        if not isinstance(phone, str):

            return respond(
                _error_response(
                    "Số điện thoại phải là chuỗi ký tự.", 400
                )
            )

        phone = phone.strip()

        if not re.fullmatch(r"[0-9]{10,11}", phone):

            return respond(
                _error_response(
                    "Số điện thoại phải có từ 10 đến 11 chữ số.",
                    400,
                )
            )

        payload["user_phone"] = phone

    # 8. SAVE STATE

    if mode == "prepare":

        print("[USER TOOL] ACCOUNT UPDATE PREPARED")

        return respond(
            result={
                "success": True,
                "data": payload,
                "status_code": None,
                "message": (
                    "Đã lưu thông tin dự kiến cập nhật. "
                    "Chưa thay đổi dữ liệu tài khoản."
                ),
                "outcome_unknown": False,
            },
            stage="prepared",
            account_update=payload,
        )

    # 9. HUMAN-IN-THE-LOOP

    print("[USER TOOL] WAITING FOR APPROVAL")

    approved = interrupt({
        "action": "update_account_information",
        "message": "Bạn có xác nhận cập nhật thông tin tài khoản không?",
        "data": payload,
    })

    if approved is not True:

        print("[USER TOOL] UPDATE CANCELLED")

        return respond(
            result={
                "success": False,
                "data": None,
                "status_code": None,
                "message": "Khách hàng đã hủy yêu cầu cập nhật.",
                "outcome_unknown": False,
                "cancelled": True,
            },
            account_update=payload,
        )

    # 10. CALL PATCH API

    print("[USER TOOL] UPDATE APPROVED")
    print("[USER TOOL] PATCH account information")

    try:

        result = await update_account_information_api(
            access_token=access_token,
            user_name=payload.get("user_name"),
            user_phone=payload.get("user_phone"),
        )

    except Exception:

        return respond(
            result=_error_response(
                "Chưa xác định được kết quả cập nhật.",
                502,
                True,
            ),
            account_update={},
        )

    # 11. HANDLE PATCH ERROR

    if result.get("success") is not True:

        print("[USER TOOL] PATCH FAILED")

        return respond(
            result=result,
            account_update={},
        )

    # 12. VERIFY ACCOUNT OWNERSHIP

    updated_data = result.get("data") or {}

    if str(updated_data.get("user_id")) != user_id:

        return respond(
            result=_error_response(
                "Không thể xác minh tài khoản vừa cập nhật.",
                502,
                True,
            ),
            account_update={},
        )

    # 13. CALL GET API FOR VERIFICATION

    print("[USER TOOL] GET account for verification")

    try:

        verification = await get_account_information_api(
            access_token=access_token
        )

    except Exception:

        return respond(
            result=_error_response(
                "Chưa thể xác minh lại thông tin tài khoản.",
                502,
                True,
            ),
            account_update={},
        )

    if verification.get("success") is not True:

        return respond(
            result=_error_response(
                "Chưa thể xác minh lại thông tin tài khoản.",
                502,
                True,
            ),
            account_update={},
        )

    current_data = verification.get("data") or {}

    # 14. VERIFY ACCOUNT OWNERSHIP

    if str(current_data.get("user_id")) != user_id:

        return respond(
            result=_error_response(
                "Không thể xác minh tài khoản sau cập nhật.",
                502,
                True,
            ),
            account_update={},
        )

    # 15. VERIFY UPDATED INFORMATION

    for key, value in payload.items():

        if current_data.get(key) != value:

            return respond(
                result=_error_response(
                    "Thông tin hiện tại không khớp yêu cầu cập nhật.",
                    502,
                    True,
                ),
                account_update={},
            )

    # 16. RETURN RESPONSE AND CLEAR STATE

    print("[USER TOOL] PATCH VERIFIED SUCCESS")

    return respond(
        result={
            "success": True,
            "data": current_data,
            "status_code": result.get("status_code"),
            "message": "Cập nhật thông tin tài khoản thành công.",
            "outcome_unknown": False,
        },
        account_update={},
    )