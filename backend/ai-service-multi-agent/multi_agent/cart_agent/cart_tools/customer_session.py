import json
from typing import Literal

from langchain_core.messages import ToolMessage
from langchain_core.tools import tool
from langgraph.prebuilt import ToolRuntime
from langgraph.types import Command, interrupt
from langgraph.errors import GraphBubbleUp

from ..cart_service.customer_session import (
    get_cart as get_cart_api,
    add_cart_item as add_cart_item_api,
    update_cart_quantity as update_cart_quantity_api,
    remove_cart_item as remove_cart_item_api,
    clear_cart as clear_cart_api,
)


# ==================== ERROR RESPONSE ====================
def _error_response(
    message: str,
    status_code: int | None = None,
    outcome_unknown: bool = False,
):
    return {
        "success": False,
        "data": None,
        "status_code": status_code,
        "message": message,
        "outcome_unknown": outcome_unknown,
    }


# ==================== CANCELLED RESPONSE ====================
def _cancelled_response():
    return {
        "success": False,
        "data": None,
        "status_code": None,
        "message": "Khách hàng đã hủy thao tác.",
        "outcome_unknown": False,
        "cancelled": True,
    }


# ==================== GET RUNTIME CONTEXT ====================
def _get_auth(runtime: ToolRuntime[dict[str, str]]):
    context = runtime.context or {}

    user_id = context.get("user_id")
    access_token = context.get("access_token")

    if not isinstance(user_id, str) or not user_id.strip():
        return None, None, _error_response(
            "Không xác định được tài khoản.", 401
        )

    if not isinstance(access_token, str) or not access_token.strip():
        return None, None, _error_response(
            "Access Token không hợp lệ.", 401
        )

    return user_id.strip(), access_token.strip(), None


# ==================== VALIDATE STRING ====================
def _validate_string(value):
    return isinstance(value, str) and bool(value.strip())


# ==================== VALIDATE QUANTITY ====================
def _validate_quantity(quantity):
    return (
        type(quantity) is int
        and 1 <= quantity <= 9007199254740991
    )


# ==================== FIND CART ITEM ====================
def _find_item(cart: dict, sku: str):
    return next(
        (
            item
            for item in cart["items"]
            if item["sku"] == sku
        ),
        None,
    )


# ==================== VERIFY CART OWNERSHIP ====================
def _verify_ownership(
    result: dict,
    user_id: str,
    is_mutation: bool = False,
):
    if result["success"] is not True:
        return result

    if result["data"]["userId"] != user_id:
        return _error_response(
            "Không thể xác minh quyền sở hữu giỏ hàng.",
            502,
            is_mutation,
        )

    return result


# ==================== GET VERIFIED CART ====================
async def _get_verified_cart(
    access_token: str,
    user_id: str,
):
    result = await get_cart_api(
        access_token=access_token
    )

    return _verify_ownership(result, user_id)


# ==================== VERIFY MUTATION ====================
async def _verify_mutation(
    result: dict,
    access_token: str,
    user_id: str,
    verify,
    success_message: str,
):
    # 1. VERIFY API RESPONSE
    result = _verify_ownership(
        result,
        user_id,
        is_mutation=True,
    )

    if result["success"] is not True:
        return result

    if not verify(result["data"]):
        return _error_response(
            "Chưa xác minh được kết quả cập nhật giỏ hàng.",
            502,
            True,
        )

    # 2. GET CART FOR VERIFICATION
    print("[CART TOOL] GET cart for verification")

    verification = await _get_verified_cart(
        access_token,
        user_id,
    )

    if verification["success"] is not True:
        return _error_response(
            "Chưa thể xác minh lại thông tin giỏ hàng.",
            502,
            True,
        )

    current_cart = verification["data"]

    # 3. VERIFY CURRENT CART
    if not verify(current_cart):
        return _error_response(
            "Giỏ hàng hiện tại không khớp với yêu cầu.",
            502,
            True,
        )

    # 4. RETURN RESPONSE
    print("[CART TOOL] VERIFIED SUCCESS")

    return {
        "success": True,
        "data": current_cart,
        "status_code": result["status_code"],
        "message": success_message,
        "outcome_unknown": False,
    }


# ==================== 1. GET CART TOOL ====================
@tool
async def get_cart(runtime: ToolRuntime[dict[str, str]]):
    """
    Tra cứu giỏ hàng của khách hàng đang đăng nhập.

    WHEN TO USE:
    - Khi khách hàng muốn xem giỏ hàng.
    - Khi cần kiểm tra sản phẩm, SKU, số lượng và tổng tiền.
    - Khi cần xác định sản phẩm trước khi cập nhật hoặc xóa.

    BEHAVIOR:
    - Lấy dữ liệu mới nhất từ Cart Service.
    - Không yêu cầu khách hàng xác nhận.

    RETURNS:
    - Danh sách sản phẩm trong giỏ hàng.
    - Số lượng, đơn giá và tổng tiền.

    RESTRICTIONS:
    - Chỉ tra cứu giỏ hàng của khách hàng đang đăng nhập.
    - Không sử dụng dữ liệu cũ thay thế kết quả Tool.
    - Không yêu cầu khách hàng cung cấp User ID hoặc Access Token.
    """
    # 1. GET RUNTIME CONTEXT
    user_id, access_token, error = _get_auth(runtime)

    if error:
        return error

    # 2. CALL GET API
    print("[CART TOOL] GET cart")

    result = await _get_verified_cart(
        access_token,
        user_id,
    )

    # 3. RETURN RESPONSE
    if result["success"] is True:
        print("[CART TOOL] GET SUCCESS")
    else:
        print("[CART TOOL] GET FAILED:", result["status_code"])

    return result


# ==================== 2. ADD CART ITEM TOOL ====================
async def _execute_add_cart_item(
    runtime: ToolRuntime[dict[str, str]],
    product_id: str,
    sku: str,
    variant_slug: str,
    product_name: str,
    image_url: str,
    quantity: int,
    price: int,
):
    """
    Thêm sản phẩm vào giỏ hàng của khách hàng đang đăng nhập.

    WHEN TO USE:
    - Khi khách hàng muốn thêm sản phẩm vào giỏ hàng.
    - Khi đã xác định chính xác biến thể và số lượng sản phẩm.

    PARAMETERS:
    - product_id: ID sản phẩm.
    - sku: Mã SKU chính xác của biến thể.
    - variant_slug: Slug của biến thể.
    - product_name: Tên sản phẩm.
    - image_url: Đường dẫn hình ảnh.
    - quantity: Số lượng muốn thêm vào giỏ hàng.
    - price: Đơn giá gốc của một sản phẩm, tính bằng VND.

    BEHAVIOR:
    - Kiểm tra thông tin đầu vào.
    - Yêu cầu khách hàng xác nhận bằng Human-in-the-Loop.
    - Nếu SKU đã tồn tại, cộng thêm số lượng.
    - Tra cứu lại giỏ hàng để xác minh kết quả.

    RESTRICTIONS:
    - Phải lấy thông tin sản phẩm thực tế từ Product Tools.
    - Không tự tạo hoặc suy đoán SKU, ID, slug, hình ảnh và giá.
    - Không truyền giá đã áp dụng coupon.
    - Không tự hỏi xác nhận trước khi gọi Tool vì đã có HITL.
    - Không tự động gọi lại Tool khi gặp lỗi hoặc bị hủy.
    """
    # 1. GET RUNTIME CONTEXT
    user_id, access_token, error = _get_auth(runtime)

    if error:
        return error

    # 2. VALIDATE INPUT
    fields = [
        product_id,
        sku,
        variant_slug,
        product_name,
        image_url,
    ]

    if not all(_validate_string(value) for value in fields):
        return _error_response(
            "Thông tin sản phẩm không đầy đủ.", 400
        )

    if not _validate_quantity(quantity):
        return _error_response(
            "Số lượng sản phẩm không hợp lệ.", 400
        )

    if type(price) is not int or price < 0:
        return _error_response(
            "Giá sản phẩm không hợp lệ.", 400
        )

    product_id = product_id.strip()
    sku = sku.strip()
    variant_slug = variant_slug.strip()
    product_name = product_name.strip()
    image_url = image_url.strip()

    # 3. HUMAN-IN-THE-LOOP
    print("[CART TOOL] WAITING FOR APPROVAL")

    approved = interrupt({
        "action": "add_cart_item",
        "message": "Bạn có xác nhận thêm sản phẩm vào giỏ hàng không?",
        "data": {
            "product_name": product_name,
            "sku": sku,
            "quantity": quantity,
            "price": price,
            "total_price": price * quantity,
        },
    })

    if approved is not True:
        print("[CART TOOL] ADD CANCELLED")
        return _cancelled_response()

    # 4. GET CURRENT CART
    current = await _get_verified_cart(
        access_token,
        user_id,
    )

    if current["success"] is not True:
        return current

    existing_item = _find_item(current["data"], sku)

    expected_quantity = quantity

    if existing_item:
        expected_quantity += existing_item["quantity"]

    if not _validate_quantity(expected_quantity):
        return _error_response(
            "Tổng số lượng sản phẩm không hợp lệ.", 400
        )

    # 5. CALL POST API
    print("[CART TOOL] ADD APPROVED")
    print("[CART TOOL] POST item")

    result = await add_cart_item_api(
        access_token=access_token,
        product_id=product_id,
        sku=sku,
        variant_slug=variant_slug,
        product_name=product_name,
        image_url=image_url,
        quantity=quantity,
        price=price,
    )

    # 6. VERIFY RESULT
    def verify(cart):
        item = _find_item(cart, sku)

        return (
            item is not None
            and item["quantity"] == expected_quantity
            and item.get("price") == price
        )

    return await _verify_mutation(
        result,
        access_token,
        user_id,
        verify,
        "Thêm sản phẩm vào giỏ hàng thành công.",
    )


# ==================== 3. UPDATE CART QUANTITY TOOL ====================
async def _execute_update_cart_quantity(
    runtime: ToolRuntime[dict[str, str]],
    sku: str,
    quantity: int,
):
    """
    Cập nhật số lượng của một sản phẩm trong giỏ hàng.

    WHEN TO USE:
    - Khi khách hàng muốn tăng hoặc giảm số lượng sản phẩm.
    - Khi khách hàng muốn thay đổi thành một số lượng cụ thể.

    PARAMETERS:
    - sku: SKU chính xác của sản phẩm trong giỏ hàng.
    - quantity: Số lượng cuối cùng sau khi cập nhật.

    BEHAVIOR:
    - Kiểm tra sản phẩm hiện tại trong giỏ hàng.
    - Yêu cầu xác nhận bằng Human-in-the-Loop.
    - Cập nhật trực tiếp số lượng mới.
    - Tra cứu lại giỏ hàng để xác minh.

    RESTRICTIONS:
    - Phải tra cứu giỏ hàng để xác định chính xác SKU.
    - Không nhầm số lượng cuối cùng với số lượng muốn tăng thêm.
    - Số lượng phải là số nguyên lớn hơn 0.
    - Nếu muốn xóa sản phẩm, sử dụng remove_cart_item.
    - Không tự động gọi lại khi gặp lỗi hoặc bị hủy.
    """
    # 1. GET RUNTIME CONTEXT
    user_id, access_token, error = _get_auth(runtime)

    if error:
        return error

    # 2. VALIDATE INPUT
    if not _validate_string(sku):
        return _error_response("SKU không hợp lệ.", 400)

    if not _validate_quantity(quantity):
        return _error_response(
            "Số lượng phải là số nguyên lớn hơn 0.", 400
        )

    sku = sku.strip()

    # 3. HUMAN-IN-THE-LOOP
    print("[CART TOOL] WAITING FOR APPROVAL")

    approved = interrupt({
        "action": "update_cart_quantity",
        "message": "Bạn có xác nhận cập nhật số lượng sản phẩm không?",
        "data": {
            "sku": sku,
            "quantity": quantity,
        },
    })

    if approved is not True:
        print("[CART TOOL] UPDATE CANCELLED")
        return _cancelled_response()

    # 4. GET CURRENT CART
    current = await _get_verified_cart(
        access_token,
        user_id,
    )

    if current["success"] is not True:
        return current

    if _find_item(current["data"], sku) is None:
        return _error_response(
            "Không tìm thấy sản phẩm trong giỏ hàng.", 404
        )

    # 5. CALL PUT API
    print("[CART TOOL] UPDATE APPROVED")
    print("[CART TOOL] PUT item quantity")

    result = await update_cart_quantity_api(
        access_token=access_token,
        sku=sku,
        quantity=quantity,
    )

    # 6. VERIFY RESULT
    def verify(cart):
        item = _find_item(cart, sku)

        return (
            item is not None
            and item["quantity"] == quantity
        )

    return await _verify_mutation(
        result,
        access_token,
        user_id,
        verify,
        "Cập nhật số lượng sản phẩm thành công.",
    )


# ==================== 4. REMOVE CART ITEM TOOL ====================
async def _execute_remove_cart_item(
    runtime: ToolRuntime[dict[str, str]],
    sku: str,
):
    """
    Xóa một sản phẩm khỏi giỏ hàng của khách hàng.

    WHEN TO USE:
    - Khi khách hàng muốn xóa một sản phẩm khỏi giỏ hàng.

    PARAMETERS:
    - sku: SKU chính xác của sản phẩm cần xóa.

    BEHAVIOR:
    - Yêu cầu xác nhận bằng Human-in-the-Loop.
    - Xóa toàn bộ số lượng của SKU được chỉ định.
    - Tra cứu lại giỏ hàng để xác minh sản phẩm đã được xóa.

    RESTRICTIONS:
    - Phải tra cứu giỏ hàng để xác định SKU.
    - Không tự tạo hoặc suy đoán SKU.
    - Không sử dụng Tool này để giảm số lượng.
    - Không tự động gọi lại khi gặp lỗi hoặc bị hủy.
    """
    # 1. GET RUNTIME CONTEXT
    user_id, access_token, error = _get_auth(runtime)

    if error:
        return error

    # 2. VALIDATE INPUT
    if not _validate_string(sku):
        return _error_response("SKU không hợp lệ.", 400)

    sku = sku.strip()

    # 3. HUMAN-IN-THE-LOOP
    print("[CART TOOL] WAITING FOR APPROVAL")

    approved = interrupt({
        "action": "remove_cart_item",
        "message": "Bạn có xác nhận xóa sản phẩm khỏi giỏ hàng không?",
        "data": {
            "sku": sku,
        },
    })

    if approved is not True:
        print("[CART TOOL] REMOVE CANCELLED")
        return _cancelled_response()

    # 4. CALL DELETE API
    print("[CART TOOL] REMOVE APPROVED")
    print("[CART TOOL] DELETE item")

    result = await remove_cart_item_api(
        access_token=access_token,
        sku=sku,
    )

    # 5. VERIFY RESULT
    return await _verify_mutation(
        result,
        access_token,
        user_id,
        lambda cart: _find_item(cart, sku) is None,
        "Xóa sản phẩm khỏi giỏ hàng thành công.",
    )


# ==================== 5. CLEAR CART TOOL ====================
async def _execute_clear_cart(
    runtime: ToolRuntime[dict[str, str]],
):
    """
    Xóa toàn bộ sản phẩm trong giỏ hàng của khách hàng.

    WHEN TO USE:
    - Khi khách hàng yêu cầu xóa toàn bộ giỏ hàng.
    - Khi khách hàng muốn làm trống giỏ hàng.

    BEHAVIOR:
    - Yêu cầu khách hàng xác nhận bằng Human-in-the-Loop.
    - Xóa tất cả sản phẩm trong giỏ hàng.
    - Tra cứu lại giỏ hàng để xác minh kết quả.

    RESTRICTIONS:
    - Chỉ thực hiện khi khách hàng yêu cầu xóa toàn bộ.
    - Không sử dụng để xóa một sản phẩm riêng lẻ.
    - Không tự động xóa giỏ hàng.
    - Không tự động gọi lại khi gặp lỗi hoặc bị hủy.
    """
    # 1. GET RUNTIME CONTEXT
    user_id, access_token, error = _get_auth(runtime)

    if error:
        return error

    # 2. HUMAN-IN-THE-LOOP
    print("[CART TOOL] WAITING FOR APPROVAL")

    approved = interrupt({
        "action": "clear_cart",
        "message": "Bạn có xác nhận xóa toàn bộ sản phẩm trong giỏ hàng không?",
        "data": {},
    })

    if approved is not True:
        print("[CART TOOL] CLEAR CANCELLED")
        return _cancelled_response()

    # 3. CALL DELETE API
    print("[CART TOOL] CLEAR APPROVED")
    print("[CART TOOL] DELETE all items")

    result = await clear_cart_api(
        access_token=access_token,
    )

    # 4. VERIFY RESULT
    return await _verify_mutation(
        result,
        access_token,
        user_id,
        lambda cart: (
            len(cart["items"]) == 0
            and cart["totalPrice"] == 0
        ),
        "Xóa toàn bộ giỏ hàng thành công.",
    )

# ==================== BUSINESS STATE HELPERS ====================
def _cart_state_response(runtime, name, state_key, result, *, stage="finished", draft=None):
    update = {
        "messages": [
            ToolMessage(
                name=name,
                tool_call_id=runtime.tool_call_id,
                content=json.dumps(result, ensure_ascii=False, default=str),
                artifact={"stage": stage, "result": result},
            )
        ]
    }
    if draft is not None:
        update[state_key] = dict(draft)
    return Command(update=update)


def _validate_draft_fields(payload):
    for key, value in payload.items():
        if key == "quantity":
            if not _validate_quantity(value):
                return _error_response("Số lượng sản phẩm không hợp lệ.", 400)
        elif key == "price":
            if type(value) is not int or value < 0:
                return _error_response("Giá sản phẩm không hợp lệ.", 400)
        elif key == "requested":
            if value is not True:
                return _error_response("Chưa có yêu cầu xóa toàn bộ giỏ hàng.", 400)
        elif not _validate_string(value):
            return _error_response("Thông tin sản phẩm không hợp lệ.", 400)
    return None


async def _run_cart_tool(
    runtime, name, state_key, mode, fields, required_fields, execute,
    *, identity_fields=(), default_quantity=False,
):
    def respond(result, *, stage="finished", draft=None):
        return _cart_state_response(
            runtime, name, state_key, result, stage=stage, draft=draft,
        )

    _, _, error = _get_auth(runtime)
    if error:
        return respond(error)

    draft = dict(runtime.state.get(state_key) or {})
    changes = {
        key: value.strip() if isinstance(value, str) else value
        for key, value in fields.items()
        if value is not None
    }

    if mode == "prepare":
        if not changes:
            return respond(_error_response("Chưa cung cấp thông tin cần lưu.", 400))

        error = _validate_draft_fields(changes)
        if error:
            return respond(error)

        # Không mang dữ liệu của SKU/sản phẩm cũ sang sản phẩm mới.
        if any(
            key in changes and key in draft and changes[key] != draft[key]
            for key in identity_fields
        ):
            draft = {}

        draft.update(changes)
        if default_quantity:
            draft.setdefault("quantity", 1)

        if set(draft) - set(required_fields):
            return respond(_error_response("Bản nháp chứa trường không hợp lệ.", 400))

        error = _validate_draft_fields(draft)
        if error:
            return respond(error)

        missing = [key for key in required_fields if key not in draft]
        return respond({
            "success": True,
            "data": draft,
            "missing_fields": missing,
            "status_code": None,
            "message": "Đã lưu thông tin dự kiến. Chưa thay đổi giỏ hàng.",
            "outcome_unknown": False,
        }, stage="prepared", draft=draft)

    if mode != "execute":
        return respond(_error_response("Chế độ thực hiện không hợp lệ.", 400))

    if changes:
        return respond(_error_response("Chế độ execute không nhận dữ liệu mới.", 400))

    if set(draft) - set(required_fields):
        return respond(_error_response("Bản nháp chứa trường không hợp lệ.", 400))

    missing = [key for key in required_fields if key not in draft]
    if missing:
        return respond({
            **_error_response("Thông tin dự kiến chưa đầy đủ.", 400),
            "missing_fields": missing,
        })

    error = _validate_draft_fields(draft)
    if error:
        return respond(error)

    try:
        result = await execute(
            runtime,
            **{key: value for key, value in draft.items() if key != "requested"},
        )
    except GraphBubbleUp:
        # interrupt/resume của LangGraph phải được truyền ra ngoài.
        raise
    except Exception as exc:
        print("[CART TOOL] EXECUTION ERROR", name, type(exc).__name__)
        return respond(
            _error_response("Chưa xác minh được kết quả thao tác.", 502, True),
            draft={},
        )

    # Giữ bản nháp nếu khách từ chối HITL; không tự thực hiện lại.
    # Các kết quả execute còn lại xóa bản nháp, kể cả kết quả chưa rõ.
    return respond(result, draft=draft if result.get("cancelled") is True else {})


# ==================== VERIFIED PRODUCT METADATA ====================
def _get_verified_cart_product(runtime, sku: str):
    """Lấy metadata theo SKU từ kết quả get_product_variants trong hội thoại."""
    for message in reversed(runtime.state.get("messages", [])):
        if (
            not isinstance(message, ToolMessage)
            or message.name != "get_product_variants"
            or getattr(message, "status", None) == "error"
        ):
            continue
        try:
            result = json.loads(message.content)
        except (TypeError, ValueError):
            continue
        if not isinstance(result, dict) or result.get("success") is not True:
            continue
        data = result.get("data")
        if not isinstance(data, dict) or not isinstance(data.get("products"), list):
            continue

        matches = []
        for product in data["products"]:
            if not isinstance(product, dict) or not isinstance(product.get("variants"), list):
                continue
            for variant in product["variants"]:
                if isinstance(variant, dict) and variant.get("sku") == sku:
                    matches.append((product, variant))

        if not matches:
            continue
        if len(matches) != 1:
            return None, _error_response("Có nhiều biến thể trùng SKU.", 409)

        product, variant = matches[0]
        metadata = {
            "product_id": product.get("productId"),
            "sku": sku,
            "variant_slug": variant.get("variantSlug"),
            "product_name": product.get("productName"),
            "image_url": variant.get("imageUrl"),
        }
        missing = [key for key, value in metadata.items() if not _validate_string(value)]
        price = variant.get("price")
        # Giá VND phải là số nguyên không âm; không làm tròn giá lẻ.
        if type(price) not in (int, float) or not 0 <= price <= 9007199254740991 or price != int(price):
            missing.append("price")
        if missing:
            return None, {
                **_error_response("Dữ liệu biến thể từ Product Service chưa đầy đủ hoặc không hợp lệ.", 502),
                "missing_fields": missing,
            }
        metadata = {key: value.strip() for key, value in metadata.items()}
        metadata["price"] = int(price)
        return metadata, None

    return None, _error_response(
        "Chưa có dữ liệu biến thể đã xác minh cho SKU này. Cần tra cứu lại sản phẩm.", 400,
    )


# ==================== PUBLIC CART MUTATION TOOLS ====================
@tool
async def add_cart_item(
    runtime: ToolRuntime[dict[str, str]],
    mode: Literal["prepare", "execute"],
    product_id: str | None = None,
    sku: str | None = None,
    variant_slug: str | None = None,
    product_name: str | None = None,
    image_url: str | None = None,
    quantity: int | None = None,
    price: int | None = None,
):
    """Thêm một biến thể sản phẩm vào giỏ hàng.
    prepare: chỉ cần SKU đã chọn và số lượng (mặc định 1 khi khách chưa nêu).
    Tool tự lấy product_id, variant_slug, product_name, image_url và price
    từ get_product_variants theo đúng SKU, kể cả kết quả ở lượt trước.
    Các tham số metadata cũ được giữ để tương thích, không dùng làm nguồn dữ liệu.
    Prepare chỉ lưu cart_add, không gọi API ghi hoặc HITL.
    execute: chỉ truyền mode; đọc bản nháp đã xác minh, HITL, gọi API và
    kiểm tra kết quả. Không tự tạo dữ liệu hoặc tự động thử lại.
    """
    def respond(error):
        return _cart_state_response(runtime, "add_cart_item", "cart_add", error)

    _, _, error = _get_auth(runtime)
    if error:
        return respond(error)

    required_fields = (
        "product_id", "sku", "variant_slug", "product_name", "image_url", "quantity", "price",
    )
    supplied = {
        "product_id": product_id,
        "sku": sku,
        "variant_slug": variant_slug,
        "product_name": product_name,
        "image_url": image_url,
        "quantity": quantity,
        "price": price,
    }
    draft = runtime.state.get("cart_add") or {}

    if mode == "prepare":
        # Không tin metadata do LLM cung cấp. SKU là khóa tra cứu duy nhất.
        if sku is None and quantity is not None:
            sku = draft.get("sku")
        if not _validate_string(sku):
            return respond(_error_response("Chưa xác định SKU của biến thể cần thêm.", 400))
        if quantity is not None and not _validate_quantity(quantity):
            return respond(_error_response("Số lượng sản phẩm không hợp lệ.", 400))
        metadata, error = _get_verified_cart_product(runtime, sku.strip())
        if error:
            return respond(error)
        # Giữ số lượng đã chọn khi tiếp tục cùng SKU; SKU mới mặc định 1.
        if quantity is None:
            quantity = draft.get("quantity", 1) if draft.get("sku") == metadata["sku"] else 1
        fields = {**metadata, "quantity": quantity}

    elif mode == "execute":
        # Giữ hợp đồng execute hiện có: chỉ nhận mode, không cập nhật bản nháp.
        if any(value is not None for value in supplied.values()):
            return respond(_error_response("Chế độ execute không nhận dữ liệu mới.", 400))
        fields = {}
        if all(key in draft for key in required_fields):
            if not _validate_string(draft["sku"]):
                return respond(_error_response("SKU không hợp lệ.", 400))
            metadata, error = _get_verified_cart_product(runtime, draft["sku"])
            if error:
                return respond(error)
            if any(draft.get(key) != value for key, value in metadata.items()):
                return respond(_error_response(
                    "Thông tin sản phẩm trong bản nháp không khớp dữ liệu đã xác minh. Cần lưu lại trước khi thêm vào giỏ hàng.", 400,
                ))
    else:
        return respond(_error_response("Chế độ thực hiện không hợp lệ.", 400))

    return await _run_cart_tool(
        runtime, "add_cart_item", "cart_add", mode, fields,
        required_fields, _execute_add_cart_item,
        identity_fields=("product_id", "sku", "variant_slug"),
        default_quantity=True,
    )

@tool
async def update_cart_quantity(
    runtime: ToolRuntime[dict[str, str]],
    mode: Literal["prepare", "execute"],
    sku: str | None = None,
    quantity: int | None = None,
):
    """Cập nhật số lượng một SKU trong giỏ hàng.
    prepare: lưu SKU đã xác minh qua get_cart và số lượng CUỐI CÙNG,
    nguyên dương. Nếu tăng/giảm, tính từ giỏ hiện tại; không mặc định 1.
    execute: chỉ truyền mode, dùng bản nháp để HITL, gọi API và xác minh.
    Không tự động thử lại; giảm về 0 dùng remove_cart_item nếu ý định rõ.
    """
    return await _run_cart_tool(
        runtime, "update_cart_quantity", "cart_update", mode,
        {"sku": sku, "quantity": quantity},
        ("sku", "quantity"), _execute_update_cart_quantity,
        identity_fields=("sku",),
    )


@tool
async def remove_cart_item(
    runtime: ToolRuntime[dict[str, str]],
    mode: Literal["prepare", "execute"],
    sku: str | None = None,
):
    """Xóa toàn bộ số lượng của đúng một SKU khỏi giỏ hàng.
    prepare: lưu SKU chính xác đã xác minh qua get_cart.
    execute: chỉ truyền mode, dùng bản nháp để HITL, gọi API và xác minh.
    Không dùng để giảm số lượng, không tự động thử lại.
    """
    return await _run_cart_tool(
        runtime, "remove_cart_item", "cart_remove", mode,
        {"sku": sku}, ("sku",), _execute_remove_cart_item,
        identity_fields=("sku",),
    )


@tool
async def clear_cart(
    runtime: ToolRuntime[dict[str, str]],
    mode: Literal["prepare", "execute"],
):
    """Xóa toàn bộ giỏ hàng khi khách yêu cầu rõ ràng.
    prepare: lưu ý định xóa toàn bộ, không gọi API ghi hay HITL.
    execute: chỉ truyền mode, đọc ý định đã lưu, HITL rồi gọi API và xác minh.
    Tra cứu get_cart trước; nếu giỏ trống thì không cần thực thi.
    Không tự động xóa giỏ hoặc tự động thử lại.
    """
    return await _run_cart_tool(
        runtime, "clear_cart", "cart_clear", mode,
        {"requested": True} if mode == "prepare" else {},
        ("requested",), _execute_clear_cart,
    )
