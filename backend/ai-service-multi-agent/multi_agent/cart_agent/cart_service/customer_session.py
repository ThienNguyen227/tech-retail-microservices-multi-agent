import os
import httpx

from dotenv import load_dotenv

load_dotenv()

CART_SERVICE_URL = os.getenv("CART_SERVICE_URL")
API_PREFIX = "/api/v1/customer-session/cart-service/multi-agent"

HTTP_ERROR_MESSAGES = {
    400: "Thông tin giỏ hàng không hợp lệ.",
    401: "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.",
    403: "Bạn không có quyền thực hiện thao tác này.",
    404: "Không tìm thấy giỏ hàng hoặc sản phẩm.",
    409: "Dữ liệu giỏ hàng xảy ra xung đột.",
    429: "Có quá nhiều yêu cầu. Vui lòng thử lại sau.",
}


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


# ==================== REQUEST HELPER ====================
async def _request(
    method: str,
    endpoint: str,
    access_token: str,
    success_message: str,
    payload: dict | None = None,
    params: dict | None = None,
):
    # 1. VALIDATE SERVICE CONFIGURATION
    if not CART_SERVICE_URL:
        return _error_response(
            "Chưa cấu hình CART_SERVICE_URL!", 500
        )

    is_mutation = method != "GET"

    # 2. BUILD REQUEST
    url = f"{CART_SERVICE_URL.rstrip('/')}{API_PREFIX}{endpoint}"

    headers = {
        "Authorization": f"Bearer {access_token}"
    }

    request_options = {"headers": headers}

    if payload is not None:
        request_options["json"] = payload

    if params is not None:
        request_options["params"] = params

    try:
        # 3. CALL API
        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.request(
                method,
                url,
                **request_options,
            )

        # 4. PARSE RESPONSE
        try:
            data = response.json()
        except ValueError:
            data = None

        # 5. HANDLE HTTP ERRORS
        if not response.is_success:
            message = HTTP_ERROR_MESSAGES.get(
                response.status_code,
                "Cart Service không thể xử lý yêu cầu.",
            )

            if (
                response.status_code in (400, 401, 403, 404, 409)
                and isinstance(data, dict)
            ):
                api_message = data.get("message")

                if isinstance(api_message, str) and api_message.strip():
                    message = api_message

                elif isinstance(api_message, list) and api_message:
                    message = "; ".join(
                        str(item) for item in api_message
                    )

            outcome_unknown = is_mutation and (
                response.status_code >= 500
                or response.status_code == 408
            )

            if outcome_unknown:
                message += " Cần kiểm tra lại giỏ hàng trước khi thực hiện lại."

            return _error_response(
                message,
                response.status_code,
                outcome_unknown,
            )

        # 6. VALIDATE RESPONSE
        if (
            not isinstance(data, dict)
            or not isinstance(data.get("userId"), str)
            or not data["userId"].strip()
            or not isinstance(data.get("items"), list)
            or not isinstance(data.get("totalPrice"), (int, float))
        ):
            return _error_response(
                "Dữ liệu giỏ hàng không hợp lệ.",
                502,
                is_mutation,
            )

        for item in data["items"]:
            if (
                not isinstance(item, dict)
                or not isinstance(item.get("sku"), str)
                or type(item.get("quantity")) is not int
                or item["quantity"] < 1
            ):
                return _error_response(
                    "Dữ liệu sản phẩm trong giỏ hàng không hợp lệ.",
                    502,
                    is_mutation,
                )

        # 7. RETURN RESPONSE
        return {
            "success": True,
            "data": data,
            "status_code": response.status_code,
            "message": success_message,
            "outcome_unknown": False,
        }

    except httpx.TimeoutException:
        return _error_response(
            "Cart Service phản hồi quá thời gian.",
            504,
            is_mutation,
        )

    except httpx.RequestError:
        return _error_response(
            "Không thể kết nối đến Cart Service.",
            503,
            is_mutation,
        )


# ==================== 1. GET CART ====================
async def get_cart(access_token: str):
    return await _request(
        method="GET",
        endpoint="/cart",
        access_token=access_token,
        success_message="Lấy thông tin giỏ hàng thành công.",
    )


# ==================== 2. ADD CART ITEM ====================
async def add_cart_item(
    access_token: str,
    product_id: str,
    sku: str,
    variant_slug: str,
    product_name: str,
    image_url: str,
    quantity: int,
    price: int,
):
    payload = {
        "item": {
            "productId": product_id,
            "sku": sku,
            "variantSlug": variant_slug,
            "productName": product_name,
            "imageUrl": image_url,
            "quantity": quantity,
            "price": price,
        }
    }

    return await _request(
        method="POST",
        endpoint="/item",
        access_token=access_token,
        payload=payload,
        success_message="Thêm sản phẩm vào giỏ hàng thành công.",
    )


# ==================== 3. UPDATE CART QUANTITY ====================
async def update_cart_quantity(
    access_token: str,
    sku: str,
    quantity: int,
):
    payload = {
        "sku": sku,
        "quantity": quantity,
    }

    return await _request(
        method="PUT",
        endpoint="/item/quantity",
        access_token=access_token,
        payload=payload,
        success_message="Cập nhật số lượng sản phẩm thành công.",
    )


# ==================== 4. REMOVE CART ITEM ====================
async def remove_cart_item(
    access_token: str,
    sku: str,
):
    return await _request(
        method="DELETE",
        endpoint="/item",
        access_token=access_token,
        params={"sku": sku},
        success_message="Xóa sản phẩm khỏi giỏ hàng thành công.",
    )


# ==================== 5. CLEAR CART ====================
async def clear_cart(access_token: str):
    return await _request(
        method="DELETE",
        endpoint="/all-items",
        access_token=access_token,
        success_message="Xóa toàn bộ giỏ hàng thành công.",
    )