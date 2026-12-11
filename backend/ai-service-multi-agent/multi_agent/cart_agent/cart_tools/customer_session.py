from langchain_core.tools import tool
from langgraph.prebuilt import ToolRuntime
from langgraph.types import interrupt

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
@tool
async def add_cart_item(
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
@tool
async def update_cart_quantity(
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
@tool
async def remove_cart_item(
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
@tool
async def clear_cart(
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