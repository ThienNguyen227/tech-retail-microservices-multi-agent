import json
import re
from datetime import date
from typing import Literal

from langchain_core.tools import tool
from langchain_core.messages import ToolMessage
from langgraph.prebuilt import ToolRuntime
from langgraph.types import Command, interrupt

from ..customer_service import customer_session as api


# ==================== COMMON RESPONSES ====================

AUTH_ERROR = {
    "success": False, "data": None, "status_code": 401,
    "message": "Phiên đăng nhập không hợp lệ.", "outcome_unknown": False,
}

BAD_REQUEST = {
    "success": False, "data": None, "status_code": 400,
    "message": "Thông tin không hợp lệ.", "outcome_unknown": False,
}

PREPARED = {
    "success": True, "status_code": None, "outcome_unknown": False,
    "message": "Đã lưu thông tin dự kiến. Chưa thay đổi dữ liệu.",
}

CANCELLED = {
    "success": False, "data": None, "status_code": None,
    "message": "Bạn đã từ chối thao tác. Thông tin dự kiến vẫn được lưu lại.",
    "outcome_unknown": False, "cancelled": True,
}

UNKNOWN_RESULT = {
    "success": False, "data": None, "status_code": 502,
    "message": "Chưa xác minh được kết quả thao tác.",
    "outcome_unknown": True,
}

READ_ERROR = {
    **UNKNOWN_RESULT, "outcome_unknown": False,
    "message": "Không thể tra cứu thông tin khách hàng.",
}

ADDRESS_FIELDS = (
    "customer_address_line",
    "customer_address_ward",
    "customer_address_province",
)


# ==================== COMMON FUNCTIONS ====================

def get_token(runtime):
    context = runtime.context or {}
    user_id = context.get("user_id")
    token = context.get("access_token")
    if isinstance(user_id, str) and user_id.strip() and isinstance(token, str) and token.strip():
        return token.strip()
    return None


def respond(runtime, name, state_key, result, draft, stage="finished"):
    # draft = {}: xóa State; draft có dữ liệu: lưu State.
    print(f"[CUSTOMER TOOL] {name} {stage.upper()}")
    return Command(update={
        state_key: dict(draft),
        "messages": [ToolMessage(
            name=name,
            tool_call_id=runtime.tool_call_id,
            content=json.dumps({**result, "stage": stage}, ensure_ascii=False, default=str),
            artifact={"stage": stage, "result": result},
        )],
    })


async def read_addresses(token):
    # Tra cứu dữ liệu thật từ Backend.
    try:
        result = await api.get_customer_information(token)
        if result.get("success") is not True:
            return None, result
        addresses = result["data"]["addresses"]
        if isinstance(addresses, list) and all(
            isinstance(a, dict) and a.get("customer_address_id") is not None
            for a in addresses
        ):
            ids = [str(a["customer_address_id"]) for a in addresses]
            if len(ids) == len(set(ids)):
                return addresses, None
    except Exception:
        pass
    return None, READ_ERROR.copy()


def find_saved_address(runtime, address_id):
    # Chỉ dùng kết quả GET gần nhất; không tự tạo ID.
    for message in reversed(runtime.state.get("messages", [])):
        if isinstance(message, ToolMessage) and message.name == "get_customer_information":
            try:
                result = json.loads(message.content)
                if result.get("success") is True:
                    matches = [
                        a for a in result["data"]["addresses"]
                        if str(a["customer_address_id"]) == address_id
                    ]
                    return matches[0] if len(matches) == 1 else None
            except (ValueError, KeyError, TypeError, AttributeError):
                pass
            break
    return None


# ==================== 1. GET CUSTOMER INFORMATION ====================

@tool
async def get_customer_information(runtime: ToolRuntime[dict[str, str]]):
    """Tra cứu hồ sơ và địa chỉ của khách hàng đang đăng nhập.
    Gọi trước khi sửa, xóa hoặc đặt địa chỉ mặc định. Không cần HITL.
    """
    token = get_token(runtime)
    if not token:
        return AUTH_ERROR.copy()

    print("[CUSTOMER TOOL] GET customer information")
    try:
        return await api.get_customer_information(token)
    except Exception:
        return READ_ERROR.copy()


# ==================== 2. UPDATE CUSTOMER INFORMATION ====================

@tool
async def update_customer_information(
    runtime: ToolRuntime[dict[str, str]],
    mode: Literal["prepare", "execute"],
    customer_full_name: str | None = None,
    customer_date_of_birth: str | None = None,
    customer_gender: str | None = None,
):
    """Cập nhật hồ sơ khách hàng.
    prepare: lưu trường mới vào customer_update, không cần HITL.
    execute: chỉ truyền mode, đọc State, HITL và cập nhật.
    Họ tên 1-100 ký tự; ngày sinh YYYY-MM-DD; giới tính MALE/FEMALE/OTHER.
    Không suy đoán dữ liệu, không chạy hai mode song song.
    Chỉ execute khi đủ thông tin và khách hàng muốn cập nhật.
    Từ chối giữ bản nháp; không tự động thực hiện lại.
    """
    token = get_token(runtime)
    if not token:
        return AUTH_ERROR.copy()

    name = "update_customer_information"
    key = "customer_update"
    payload = dict(runtime.state.get(key) or {})
    new_data = {
        k: v for k, v in {
            "customer_full_name": customer_full_name,
            "customer_date_of_birth": customer_date_of_birth,
            "customer_gender": customer_gender,
        }.items() if v is not None
    }

    # 1. Hợp nhất State
    if mode == "prepare" and new_data:
        payload.update(new_data)
    elif mode != "execute" or new_data:
        return {**BAD_REQUEST, "message": "Prepare cần dữ liệu; execute chỉ nhận mode."}

    # 2. Kiểm tra dữ liệu
    if not payload or set(payload) - {"customer_full_name", "customer_date_of_birth", "customer_gender"}:
        return {**BAD_REQUEST, "message": "Chưa có thông tin cập nhật hợp lệ."}

    if "customer_full_name" in payload:
        value = payload["customer_full_name"]
        if not isinstance(value, str) or not 1 <= len(value.strip()) <= 100:
            return {**BAD_REQUEST, "message": "Họ tên phải từ 1 đến 100 ký tự."}
        payload["customer_full_name"] = value.strip()

    if "customer_date_of_birth" in payload:
        value = payload["customer_date_of_birth"]
        try:
            if not isinstance(value, str) or not re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", value):
                raise ValueError
            date.fromisoformat(value)
        except ValueError:
            return {**BAD_REQUEST, "message": "Ngày sinh phải hợp lệ và có dạng YYYY-MM-DD."}

    if "customer_gender" in payload and payload["customer_gender"] not in ("MALE", "FEMALE", "OTHER"):
        return {**BAD_REQUEST, "message": "Giới tính không hợp lệ."}

    # 3. Prepare
    if mode == "prepare":
        return respond(runtime, name, key, {**PREPARED, "data": payload}, payload, "prepared")

    # 4. HITL
    approved = interrupt({
        "action": name,
        "message": "Bạn có xác nhận cập nhật thông tin khách hàng không?",
        "data": payload,
    })
    if approved is not True:
        return respond(runtime, name, key, CANCELLED, payload)

    # 5. PATCH và xác minh
    try:
        result = await api.update_customer_information(token, **payload)
        if result.get("success") is not True:
            return respond(runtime, name, key, result, {})

        verification = await api.get_customer_information(token)
        data = verification.get("data")
        if verification.get("success") is not True or not isinstance(data, dict):
            return respond(runtime, name, key, UNKNOWN_RESULT, {})
        if any(data.get(k) != v for k, v in payload.items()):
            return respond(runtime, name, key, UNKNOWN_RESULT, {})
    except Exception:
        return respond(runtime, name, key, UNKNOWN_RESULT, {})

    return respond(runtime, name, key, {
        "success": True, "data": data, "status_code": result.get("status_code"),
        "message": "Cập nhật thông tin khách hàng thành công.", "outcome_unknown": False,
    }, {})


# ==================== 3. CREATE CUSTOMER ADDRESS ====================

@tool
async def create_customer_address(
    runtime: ToolRuntime[dict[str, str]],
    mode: Literal["prepare", "execute"],
    customer_address_line: str | None = None,
    customer_address_ward: str | None = None,
    customer_address_province: str | None = None,
    customer_address_default: bool | None = None,
):
    """Thêm địa chỉ nhận hàng.
    prepare: lưu từng phần vào address_create; chưa gọi API ghi.
    execute: chỉ truyền mode; cần đủ địa chỉ chi tiết, phường/xã, tỉnh/thành.
    Đặt mặc định là tùy chọn; Backend tự đặt địa chỉ đầu tiên làm mặc định.
    Không suy đoán thông tin, không chạy hai mode song song.
    Chỉ execute khi khách hàng muốn thêm; từ chối giữ bản nháp; không tự gọi lại.
    """
    token = get_token(runtime)
    if not token:
        return AUTH_ERROR.copy()

    name = "create_customer_address"
    key = "address_create"
    payload = dict(runtime.state.get(key) or {})
    new_data = {
        k: v for k, v in {
            "customer_address_line": customer_address_line,
            "customer_address_ward": customer_address_ward,
            "customer_address_province": customer_address_province,
            "customer_address_default": customer_address_default,
        }.items() if v is not None
    }

    # 1. Hợp nhất và kiểm tra State
    if mode == "prepare" and new_data:
        payload.update(new_data)
    elif mode != "execute" or new_data:
        return {**BAD_REQUEST, "message": "Prepare cần dữ liệu; execute chỉ nhận mode."}

    if set(payload) - {*ADDRESS_FIELDS, "customer_address_default"}:
        return BAD_REQUEST.copy()

    for field in ADDRESS_FIELDS:
        if field in payload:
            value = payload[field]
            if not isinstance(value, str) or not value.strip():
                return {**BAD_REQUEST, "message": "Thông tin địa chỉ không được để trống."}
            payload[field] = value.strip()

    if "customer_address_default" in payload and not isinstance(payload["customer_address_default"], bool):
        return BAD_REQUEST.copy()

    missing = [field for field in ADDRESS_FIELDS if field not in payload]

    # 2. Prepare (cho phép lưu khi còn thiếu trường)
    if mode == "prepare":
        return respond(runtime, name, key, {
            **PREPARED, "data": payload, "missing_fields": missing,
        }, payload, "prepared")

    if missing:
        return {**BAD_REQUEST, "message": "Chưa đủ địa chỉ chi tiết, phường/xã và tỉnh/thành.",
                "missing_fields": missing}

    # 3. HITL
    approved = interrupt({
        "action": name,
        "message": "Bạn có xác nhận thêm địa chỉ này không?",
        "data": payload,
    })
    if approved is not True:
        return respond(runtime, name, key, CANCELLED, payload)

    # 4. POST và xác minh
    before, error = await read_addresses(token)
    if error is not None:
        return respond(runtime, name, key, error, {})

    try:
        result = await api.create_customer_address(token, **payload)
        if result.get("success") is not True:
            return respond(runtime, name, key, result, {})

        address_id = str(result["data"]["customer_address_id"])
        if not re.fullmatch(r"[1-9][0-9]{0,18}", address_id):
            return respond(runtime, name, key, UNKNOWN_RESULT, {})
        if any(str(a["customer_address_id"]) == address_id for a in before):
            return respond(runtime, name, key, UNKNOWN_RESULT, {})

        addresses, error = await read_addresses(token)
        if error is not None:
            return respond(runtime, name, key, UNKNOWN_RESULT, {})

        expected = {**payload, "customer_address_default": (
            not before or payload.get("customer_address_default") is True
        )}
        address = next((a for a in addresses if str(a["customer_address_id"]) == address_id), None)
        if address is None or any(address.get(k) != v for k, v in expected.items()):
            return respond(runtime, name, key, UNKNOWN_RESULT, {})
        if expected["customer_address_default"] and sum(
            a.get("customer_address_default") is True for a in addresses
        ) != 1:
            return respond(runtime, name, key, UNKNOWN_RESULT, {})
    except Exception:
        return respond(runtime, name, key, UNKNOWN_RESULT, {})

    return respond(runtime, name, key, {
        "success": True, "data": address, "status_code": result.get("status_code"),
        "message": "Thêm địa chỉ thành công.", "outcome_unknown": False,
    }, {})


# ==================== 4. UPDATE CUSTOMER ADDRESS ====================

@tool
async def update_customer_address(
    runtime: ToolRuntime[dict[str, str]],
    mode: Literal["prepare", "execute"],
    address_id: str | None = None,
    customer_address_line: str | None = None,
    customer_address_ward: str | None = None,
    customer_address_province: str | None = None,
):
    """Sửa địa chỉ nhận hàng. Phải tra cứu get_customer_information trước.
    prepare: lưu ID và trường mới vào address_update; đổi ID thì bỏ bản nháp cũ.
    execute: chỉ truyền mode; cần ID và ít nhất một trường thay đổi.
    Không dùng để đặt mặc định, không tự chọn ID, không chạy hai mode song song.
    Từ chối giữ bản nháp; chỉ thực thi khi khách hàng muốn; không tự gọi lại.
    """
    token = get_token(runtime)
    if not token:
        return AUTH_ERROR.copy()

    name = "update_customer_address"
    key = "address_update"
    payload = dict(runtime.state.get(key) or {})
    new_data = {
        k: v for k, v in {
            "customer_address_line": customer_address_line,
            "customer_address_ward": customer_address_ward,
            "customer_address_province": customer_address_province,
        }.items() if v is not None
    }

    # 1. Hợp nhất State của đúng địa chỉ
    if mode == "prepare" and (address_id is not None or new_data):
        if address_id is not None and address_id != payload.get("address_id"):
            payload = {"address_id": address_id}
        payload.update(new_data)
    elif mode != "execute" or address_id is not None or new_data:
        return {**BAD_REQUEST, "message": "Prepare cần dữ liệu; execute chỉ nhận mode."}

    target_id = payload.get("address_id")
    if not isinstance(target_id, str) or not re.fullmatch(r"[1-9][0-9]{0,18}", target_id):
        return {**BAD_REQUEST, "message": "Vui lòng chọn địa chỉ hợp lệ trước."}
    if set(payload) - {*ADDRESS_FIELDS, "address_id"}:
        return BAD_REQUEST.copy()

    changes = {}
    for field in ADDRESS_FIELDS:
        if field in payload:
            value = payload[field]
            if not isinstance(value, str) or not value.strip():
                return {**BAD_REQUEST, "message": "Thông tin địa chỉ không được để trống."}
            changes[field] = payload[field] = value.strip()

    current = find_saved_address(runtime, target_id)
    if current is None:
        return {**BAD_REQUEST, "message": "Vui lòng tra cứu địa chỉ trước khi cập nhật."}

    # 2. Prepare
    if mode == "prepare":
        return respond(runtime, name, key, {
            **PREPARED, "data": payload, "missing_fields": [] if changes else ["address_change"],
        }, payload, "prepared")

    if not changes:
        return {**BAD_REQUEST, "message": "Chưa cung cấp trường cần cập nhật."}

    # 3. HITL
    approved = interrupt({
        "action": name,
        "message": "Bạn có xác nhận cập nhật địa chỉ này không?",
        "data": {"address_id": target_id, "current_address": current, **changes},
    })
    if approved is not True:
        return respond(runtime, name, key, CANCELLED, payload)

    # 4. Kiểm tra địa chỉ chưa thay đổi sau xác nhận
    before, error = await read_addresses(token)
    if error is not None:
        return respond(runtime, name, key, error, {})
    if current not in before:
        return respond(runtime, name, key, {
            **BAD_REQUEST, "status_code": 409,
            "message": "Địa chỉ đã thay đổi. Vui lòng tra cứu và xác nhận lại.",
        }, {})

    # 5. PATCH và xác minh
    try:
        result = await api.update_customer_address(token, target_id, **changes)
        if result.get("success") is not True:
            return respond(runtime, name, key, result, {})

        addresses, error = await read_addresses(token)
        if error is not None:
            return respond(runtime, name, key, UNKNOWN_RESULT, {})
        address = next((a for a in addresses if str(a["customer_address_id"]) == target_id), None)
        if address is None or any(address.get(k) != v for k, v in changes.items()):
            return respond(runtime, name, key, UNKNOWN_RESULT, {})
    except Exception:
        return respond(runtime, name, key, UNKNOWN_RESULT, {})

    return respond(runtime, name, key, {
        "success": True, "data": address, "status_code": result.get("status_code"),
        "message": "Cập nhật địa chỉ thành công.", "outcome_unknown": False,
    }, {})


# ==================== 5. DELETE CUSTOMER ADDRESS ====================

@tool
async def delete_customer_address(
    runtime: ToolRuntime[dict[str, str]],
    mode: Literal["prepare", "execute"],
    address_id: str | None = None,
):
    """Xóa địa chỉ nhận hàng. Phải tra cứu get_customer_information trước.
    prepare: lưu ID vào address_delete. execute: chỉ truyền mode và yêu cầu HITL.
    Không tự chọn ID, không chạy hai mode song song, không tự gọi lại khi bị từ chối.
    Chỉ thực thi khi khách hàng muốn xóa địa chỉ đã chọn.
    """
    token = get_token(runtime)
    if not token:
        return AUTH_ERROR.copy()

    name = "delete_customer_address"
    key = "address_delete"
    payload = dict(runtime.state.get(key) or {})

    # 1. Đọc hoặc lưu ID
    if mode == "prepare" and address_id is not None:
        payload = {"address_id": address_id}
    elif mode != "execute" or address_id is not None:
        return {**BAD_REQUEST, "message": "Prepare cần ID; execute chỉ nhận mode."}

    target_id = payload.get("address_id")
    if set(payload) != {"address_id"} or not isinstance(target_id, str) or not re.fullmatch(r"[1-9][0-9]{0,18}", target_id):
        return {**BAD_REQUEST, "message": "Chưa xác định được địa chỉ cần xóa."}

    current = find_saved_address(runtime, target_id)
    if current is None:
        return {**BAD_REQUEST, "message": "Vui lòng tra cứu địa chỉ trước khi xóa."}

    if mode == "prepare":
        return respond(runtime, name, key, {**PREPARED, "data": payload}, payload, "prepared")

    # 2. HITL
    approved = interrupt({
        "action": name,
        "message": "Bạn có xác nhận xóa địa chỉ này không?",
        "data": {"address_id": target_id, "current_address": current},
    })
    if approved is not True:
        return respond(runtime, name, key, CANCELLED, payload)

    # 3. Kiểm tra địa chỉ chưa thay đổi
    before, error = await read_addresses(token)
    if error is not None:
        return respond(runtime, name, key, error, {})
    if current not in before:
        return respond(runtime, name, key, {
            **BAD_REQUEST, "status_code": 409,
            "message": "Địa chỉ đã thay đổi. Vui lòng tra cứu và xác nhận lại.",
        }, {})

    # 4. DELETE và xác minh
    try:
        result = await api.delete_customer_address(token, target_id)
        if result.get("success") is not True:
            return respond(runtime, name, key, result, {})

        addresses, error = await read_addresses(token)
        if error is not None or any(str(a["customer_address_id"]) == target_id for a in addresses):
            return respond(runtime, name, key, UNKNOWN_RESULT, {})
        if current.get("customer_address_default") and addresses and sum(
            a.get("customer_address_default") is True for a in addresses
        ) != 1:
            return respond(runtime, name, key, UNKNOWN_RESULT, {})
    except Exception:
        return respond(runtime, name, key, UNKNOWN_RESULT, {})

    return respond(runtime, name, key, {
        "success": True, "data": {"deleted_address_id": target_id, "addresses": addresses},
        "status_code": result.get("status_code"), "message": "Xóa địa chỉ thành công.",
        "outcome_unknown": False,
    }, {})


# ==================== 6. SET DEFAULT CUSTOMER ADDRESS ====================

@tool
async def set_default_customer_address(
    runtime: ToolRuntime[dict[str, str]],
    mode: Literal["prepare", "execute"],
    address_id: str | None = None,
):
    """Đặt địa chỉ mặc định. Phải tra cứu get_customer_information trước.
    prepare: lưu ID vào address_set_default. execute: chỉ truyền mode và yêu cầu HITL.
    Không chỉnh sửa địa chỉ, không tự chọn ID, không chạy hai mode song song.
    Chỉ thực thi khi khách hàng muốn đặt mặc định; không tự động gọi lại.
    """
    token = get_token(runtime)
    if not token:
        return AUTH_ERROR.copy()

    name = "set_default_customer_address"
    key = "address_set_default"
    payload = dict(runtime.state.get(key) or {})

    # 1. Đọc hoặc lưu ID
    if mode == "prepare" and address_id is not None:
        payload = {"address_id": address_id}
    elif mode != "execute" or address_id is not None:
        return {**BAD_REQUEST, "message": "Prepare cần ID; execute chỉ nhận mode."}

    target_id = payload.get("address_id")
    if set(payload) != {"address_id"} or not isinstance(target_id, str) or not re.fullmatch(r"[1-9][0-9]{0,18}", target_id):
        return {**BAD_REQUEST, "message": "Chưa xác định được địa chỉ cần đặt mặc định."}

    current = find_saved_address(runtime, target_id)
    if current is None:
        return {**BAD_REQUEST, "message": "Vui lòng tra cứu địa chỉ trước khi thao tác."}

    if mode == "prepare":
        return respond(runtime, name, key, {**PREPARED, "data": payload}, payload, "prepared")

    # 2. HITL
    approved = interrupt({
        "action": name,
        "message": "Bạn có xác nhận đặt địa chỉ này làm mặc định không?",
        "data": {"address_id": target_id, "current_address": current},
    })
    if approved is not True:
        return respond(runtime, name, key, CANCELLED, payload)

    # 3. Kiểm tra địa chỉ chưa thay đổi
    before, error = await read_addresses(token)
    if error is not None:
        return respond(runtime, name, key, error, {})
    if current not in before:
        return respond(runtime, name, key, {
            **BAD_REQUEST, "status_code": 409,
            "message": "Địa chỉ đã thay đổi. Vui lòng tra cứu và xác nhận lại.",
        }, {})

    # 4. PATCH và xác minh
    try:
        result = await api.set_default_customer_address(token, target_id)
        if result.get("success") is not True:
            return respond(runtime, name, key, result, {})

        addresses, error = await read_addresses(token)
        if error is not None:
            return respond(runtime, name, key, UNKNOWN_RESULT, {})
        defaults = [a for a in addresses if a.get("customer_address_default") is True]
        if len(defaults) != 1 or str(defaults[0]["customer_address_id"]) != target_id:
            return respond(runtime, name, key, UNKNOWN_RESULT, {})
    except Exception:
        return respond(runtime, name, key, UNKNOWN_RESULT, {})

    return respond(runtime, name, key, {
        "success": True, "data": defaults[0], "status_code": result.get("status_code"),
        "message": "Thiết lập địa chỉ mặc định thành công.", "outcome_unknown": False,
    }, {})
