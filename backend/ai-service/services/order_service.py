import os
from typing import Any

import httpx
from dotenv import load_dotenv

load_dotenv()

ORDER_SERVICE_URL = os.getenv("ORDER_SERVICE_URL")


def _error_response(
    message: str,
    status_code: int | None = None,
    detail: Any = None,
):
    response = {
        "success": False,
        "found": False,
        "data": None,
        "message": message,
    }

    if status_code is not None:
        response["status_code"] = status_code

    if detail is not None:
        response["detail"] = detail

    return response


# ==================== CREATE ORDER ====================

async def create_order(
    order_data: dict[str, Any],
    access_token: str | None = None,
):
    """
    Gọi Order Service để tạo đơn hàng.

    Args:
        order_data: Dữ liệu tạo đơn hàng theo CreateOrderDto.
        access_token: JWT access token của người dùng đang đăng nhập.
    """

    # 1. Kiểm tra cấu hình Order Service
    if not ORDER_SERVICE_URL:
        return _error_response(
            "Order Service chưa được cấu hình địa chỉ kết nối."
        )

    # 2. Kiểm tra dữ liệu đầu vào
    if not isinstance(order_data, dict) or not order_data:
        return _error_response(
            "Dữ liệu tạo đơn hàng không hợp lệ."
        )

    # 3. Kiểm tra JWT
    if not access_token or not access_token.strip():
        return _error_response(
            "Không tìm thấy access token. Vui lòng đăng nhập để tạo đơn hàng."
        )

    # Loại bỏ tiền tố Bearer nếu đã được truyền vào
    token = access_token.strip()

    if token.lower().startswith("bearer "):
        token = token[7:].strip()

    if not token:
        return _error_response(
            "Access token không hợp lệ."
        )

    # 4. API endpoint
    url = (
        f"{ORDER_SERVICE_URL.rstrip('/')}"
        "/api/v1/customer-session/order-service/order"
    )

    headers = {
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json",
    }

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:

            response = await client.post(
                url,
                json=order_data,
                headers=headers,
            )

        # 5. Xử lý dữ liệu phản hồi
        try:
            data = response.json()
        except ValueError:
            if response.is_error:
                return _error_response(
                    "Order Service trả về lỗi với dữ liệu không hợp lệ.",
                    response.status_code,
                    response.text,
                )

            return _error_response(
                "Order Service trả về dữ liệu không hợp lệ.",
                response.status_code,
            )

        # 6. Xử lý HTTP Error
        if response.is_error:
            return _error_response(
                "Không thể tạo đơn hàng.",
                response.status_code,
                data,
            )

        # 7. Tạo đơn hàng thành công
        return {
            "success": True,
            "found": True,
            "data": data,
            "message": "Tạo đơn hàng thành công.",
        }

    except httpx.TimeoutException:
        return _error_response(
            "Order Service phản hồi quá thời gian."
        )

    except httpx.RequestError:
        return _error_response(
            "Không thể kết nối đến Order Service."
        )

# ============================================================
# CALCULATE FINAL PRICE
# ============================================================

async def calculate_final_price(
    items: list[dict],
    access_token: str | None = None,
    coupon_id: int | None = None,
):
    
    order_service_url = os.getenv(
        "ORDER_SERVICE_URL",
        "http://localhost:3007",
    ).rstrip("/")

    # ========================================================
    # 1. VALIDATE ITEMS
    # ========================================================

    if not isinstance(items, list) or not items:
        return {
            "success": False,
            "found": False,
            "data": None,
            "message": "Danh sách sản phẩm không được để trống.",
        }

    if len(items) > 100:
        return {
            "success": False,
            "found": False,
            "data": None,
            "message": "Danh sách sản phẩm không được vượt quá 100 phần tử.",
        }

    normalized_items = []

    for index, item in enumerate(items):

        if not isinstance(item, dict):
            return {
                "success": False,
                "found": False,
                "data": None,
                "message": f"Sản phẩm tại vị trí {index + 1} không hợp lệ.",
            }

        sku = item.get("sku")
        quantity = item.get("quantity")

        if not isinstance(sku, str) or not sku.strip():
            return {
                "success": False,
                "found": False,
                "data": None,
                "message": f"SKU tại vị trí {index + 1} không hợp lệ.",
            }

        if (
            isinstance(quantity, bool)
            or not isinstance(quantity, int)
            or quantity < 1
        ):
            return {
                "success": False,
                "found": False,
                "data": None,
                "message": (
                    f"Số lượng tại vị trí {index + 1} "
                    "phải là số nguyên dương."
                ),
            }

        normalized_items.append({
            "sku": sku.strip(),
            "quantity": quantity,
        })

    # ========================================================
    # 2. VALIDATE COUPON ID
    # ========================================================

    if coupon_id is not None:

        if (
            isinstance(coupon_id, bool)
            or not isinstance(coupon_id, int)
            or coupon_id < 1
        ):
            return {
                "success": False,
                "found": False,
                "data": None,
                "message": "coupon_id phải là số nguyên dương.",
            }

    # ========================================================
    # 3. BUILD REQUEST
    # ========================================================

    url = (
        f"{order_service_url}"
        "/api/v1/ai/order-service/calculate-final-price"
    )

    payload = {
        "items": normalized_items,
    }

    # Chỉ gửi couponId khi người dùng đã chọn coupon.
    if coupon_id is not None:
        payload["couponId"] = coupon_id

    headers = {
        "Content-Type": "application/json",
    }

    if isinstance(access_token, str) and access_token.strip():

        token = access_token.strip()

        if not token.startswith("Bearer "):
            token = f"Bearer {token}"

        headers["Authorization"] = token

    # ========================================================
    # 4. CALL ORDER SERVICE
    # ========================================================

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:

            response = await client.post(
                url,
                json=payload,
                headers=headers,
            )

            response.raise_for_status()

        # ====================================================
        # 5. PARSE RESPONSE
        # ====================================================

        try:
            data = response.json()

        except ValueError:
            return {
                "success": False,
                "found": False,
                "data": None,
                "message": "Order Service trả về dữ liệu không hợp lệ.",
            }

        if not isinstance(data, dict):
            return {
                "success": False,
                "found": False,
                "data": None,
                "message": "Order Service trả về dữ liệu không hợp lệ.",
            }

        products = data.get("products", [])
        not_found_skus = data.get("notFoundSkus", [])

        if not isinstance(products, list):
            return {
                "success": False,
                "found": False,
                "data": None,
                "message": "Danh sách sản phẩm trả về không hợp lệ.",
            }

        if not isinstance(not_found_skus, list):
            return {
                "success": False,
                "found": False,
                "data": None,
                "message": "Danh sách SKU không tìm thấy không hợp lệ.",
            }

        # ====================================================
        # 6. BUILD MESSAGE
        # ====================================================

        if not_found_skus:

            message = (
                "Đã tính giá nhưng có SKU không tìm thấy. "
                "Cần kiểm tra lại danh sách sản phẩm."
            )

        elif coupon_id is not None:

            coupon_result = data.get("coupon")

            if isinstance(coupon_result, dict):

                message = coupon_result.get(
                    "message",
                    "Đã tính giá và kiểm tra coupon thành công.",
                )

            elif data.get("couponApplied") is True:

                message = "Áp dụng coupon thành công."

            else:

                message = (
                    "Đã tính giá sản phẩm. "
                    "Cần kiểm tra lại thông tin coupon trong kết quả."
                )

        else:

            message = "Tính giá sản phẩm thành công."

        # ====================================================
        # 7. RETURN RESULT
        # ====================================================

        return {
            "success": True,
            "found": len(products) > 0,
            "data": data,
            "message": message,
        }

    except httpx.TimeoutException:
        return {
            "success": False,
            "found": False,
            "data": None,
            "message": "Order Service phản hồi quá thời gian.",
        }

    except httpx.HTTPStatusError as e:

        try:
            detail = e.response.json()

        except ValueError:
            detail = e.response.text

        return {
            "success": False,
            "found": False,
            "data": None,
            "message": "Đã xảy ra lỗi khi tính giá sản phẩm.",
            "status_code": e.response.status_code,
            "detail": detail,
        }

    except httpx.RequestError:
        return {
            "success": False,
            "found": False,
            "data": None,
            "message": "Không thể kết nối đến Order Service.",
        }

# ============================================================
# CANCEL ORDER
# ============================================================

async def cancel_order(
    order_id: int,
    access_token: str | None = None,
):
    """
    Gọi Order Service để hủy đơn hàng của khách hàng.
    """

    # ========================================================
    # 1. VALIDATE SERVICE CONFIGURATION
    # ========================================================

    if not ORDER_SERVICE_URL:
        return _error_response(
            "Order Service chưa được cấu hình địa chỉ kết nối."
        )

    # ========================================================
    # 2. VALIDATE ORDER ID
    # ========================================================

    if (
        isinstance(order_id, bool)
        or not isinstance(order_id, int)
        or order_id < 1
    ):
        return _error_response(
            "Order ID phải là số nguyên dương."
        )

    # ========================================================
    # 3. VALIDATE ACCESS TOKEN
    # ========================================================

    if (
        not isinstance(access_token, str)
        or not access_token.strip()
    ):
        return _error_response(
            "Không tìm thấy Access Token. Vui lòng đăng nhập."
        )

    token = access_token.strip()

    if token.lower().startswith("bearer "):
        token = token[7:].strip()

    if not token:
        return _error_response(
            "Access Token không hợp lệ."
        )

    # ========================================================
    # 4. BUILD REQUEST
    # ========================================================

    url = (
        f"{ORDER_SERVICE_URL.rstrip('/')}"
        f"/api/v1/customer-session/order-service/{order_id}/cancel"
    )

    headers = {
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json",
    }

    # ========================================================
    # 5. CALL ORDER SERVICE
    # ========================================================

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:

            response = await client.patch(
                url,
                headers=headers,
            )

        # ====================================================
        # 6. PARSE RESPONSE
        # ====================================================

        try:
            data = response.json()

        except ValueError:
            return _error_response(
                "Order Service trả về dữ liệu không hợp lệ.",
                response.status_code,
                response.text,
            )

        # ====================================================
        # 7. HANDLE HTTP ERROR
        # ====================================================

        if response.is_error:

            message = "Không thể hủy đơn hàng."

            if isinstance(data, dict):
                message = data.get("message") or message

            return _error_response(
                message,
                response.status_code,
                data,
            )

        # ====================================================
        # 8. VALIDATE RESPONSE
        # ====================================================

        if not isinstance(data, dict):
            return _error_response(
                "Dữ liệu phản hồi từ Order Service không hợp lệ."
            )

        if data.get("success") is not True:
            return _error_response(
                data.get("message") or "Chưa xác nhận hủy đơn hàng thành công.",
                response.status_code,
                data,
            )

        # ====================================================
        # 9. RETURN RESULT
        # ====================================================

        return {
            "success": True,
            "found": True,
            "data": data.get("data"),
            "message": data.get(
                "message",
                "Hủy đơn hàng thành công.",
            ),
        }

    except httpx.TimeoutException:
        return _error_response(
            "Order Service phản hồi quá thời gian. "
            "Cần kiểm tra trạng thái đơn hàng trước khi thử lại."
        )

    except httpx.RequestError:
        return _error_response(
            "Không thể kết nối đến Order Service. "
            "Chưa xác định được kết quả hủy đơn hàng."
        )

# ============================================================
# SEARCH ORDER
# ============================================================

async def search_order(
    order_ids: list[int] | None = None,
    order_codes: list[str] | None = None,
    order_user_ids: list[int] | None = None,
    order_recipient_phones: list[str] | None = None,
    limit: int = 10,
    access_token: str | None = None,
):
    # ========================================================
    # 1. VALIDATE SERVICE CONFIGURATION
    # ========================================================

    if not ORDER_SERVICE_URL:
        return _error_response(
            "Order Service chưa được cấu hình địa chỉ kết nối."
        )

    # ========================================================
    # 2. VALIDATE ACCESS TOKEN
    # ========================================================

    if (
        not isinstance(access_token, str)
        or not access_token.strip()
    ):
        return _error_response(
            "Không tìm thấy Access Token hợp lệ.",
            status_code=401,
        )

    token = access_token.strip()

    if token.lower().startswith("bearer "):
        token = token[7:].strip()

    if not token:
        return _error_response(
            "Access Token không hợp lệ.",
            status_code=401,
        )

    # ========================================================
    # 3. VALIDATE LIMIT
    # ========================================================

    if (
        isinstance(limit, bool)
        or not isinstance(limit, int)
        or limit < 1
        or limit > 10
    ):
        return _error_response(
            "Limit phải là số nguyên từ 1 đến 10.",
            status_code=400,
        )

    # ========================================================
    # 4. NORMALIZE SEARCH PARAMETERS
    # ========================================================

    search_fields = {
        "orderId": order_ids,
        "orderCode": order_codes,
        "orderUserId": order_user_ids,
        "orderRecipientPhone": order_recipient_phones,
    }

    integer_fields = {
        "orderId",
        "orderUserId",
    }

    max_lengths = {
        "orderCode": 256,
        "orderRecipientPhone": 32,
    }

    normalized_fields: dict[str, list[str]] = {}

    for field_name, values in search_fields.items():

        if values is None:
            continue

        if not isinstance(values, list):
            return _error_response(
                f"{field_name} phải là một danh sách.",
                status_code=400,
            )

        normalized_values = []

        for value in values:

            # VALIDATE INTEGER FIELDS
            if field_name in integer_fields:

                if (
                    isinstance(value, bool)
                    or not isinstance(value, int)
                    or value < 1
                    or value > 2147483647
                ):
                    return _error_response(
                        f"{field_name} phải là số nguyên dương hợp lệ.",
                        status_code=400,
                    )

                normalized_values.append(str(value))

            # VALIDATE STRING FIELDS
            else:

                if (
                    not isinstance(value, str)
                    or not value.strip()
                ):
                    return _error_response(
                        f"{field_name} phải là chuỗi không rỗng.",
                        status_code=400,
                    )

                value = value.strip()

                if len(value) > max_lengths[field_name]:
                    return _error_response(
                        f"{field_name} vượt quá độ dài cho phép.",
                        status_code=400,
                    )

                normalized_values.append(value)

        # Loại bỏ giá trị trùng lặp
        normalized_values = list(
            dict.fromkeys(normalized_values)
        )

        if normalized_values:
            normalized_fields[field_name] = normalized_values

    # ========================================================
    # 5. VALIDATE TOTAL SEARCH VALUES
    # ========================================================

    total_search_values = sum(
        len(values)
        for values in normalized_fields.values()
    )

    if total_search_values > 100:
        return _error_response(
            "Tối đa 100 giá trị tìm kiếm mỗi lần.",
            status_code=400,
        )

    # ========================================================
    # 6. BUILD REQUEST
    # ========================================================

    url = (
        f"{ORDER_SERVICE_URL.rstrip('/')}"
        "/api/v1/ai/order-service/search"
    )

    headers = {
        "Authorization": f"Bearer {token}",
        "Accept": "application/json",
    }

    params: list[tuple[str, str]] = []

    for field_name, values in normalized_fields.items():

        for value in values:

            params.append(
                (field_name, value)
            )

    params.append(
        ("limit", str(limit))
    )

    # ========================================================
    # 7. CALL ORDER SERVICE
    # ========================================================

    try:

        async with httpx.AsyncClient(timeout=30.0) as client:

            response = await client.get(
                url,
                params=params,
                headers=headers,
            )

        # ====================================================
        # 8. PARSE RESPONSE
        # ====================================================

        try:
            data = response.json()

        except ValueError:
            return _error_response(
                "Order Service trả về dữ liệu không hợp lệ.",
                status_code=response.status_code,
            )

        # ====================================================
        # 9. HANDLE HTTP ERROR
        # ====================================================

        if response.is_error:

            if response.status_code == 401:

                message = (
                    "Phiên đăng nhập không hợp lệ "
                    "hoặc đã hết hạn."
                )

            elif response.status_code == 403:

                message = (
                    "Bạn không có quyền truy vấn "
                    "thông tin đơn hàng."
                )

            elif response.status_code == 400:

                message = "Tham số tìm kiếm không hợp lệ."

            else:

                message = "Không thể truy vấn đơn hàng."

            return _error_response(
                message,
                status_code=response.status_code,
                detail=data,
            )

        # ====================================================
        # 10. VALIDATE RESPONSE
        # ====================================================

        if not isinstance(data, dict):
            return _error_response(
                "Dữ liệu phản hồi từ Order Service không hợp lệ."
            )

        orders = data.get("data")
        total = data.get("total")
        returned = data.get("returned")
        response_limit = data.get("limit")

        if not isinstance(orders, list):
            return _error_response(
                "Danh sách đơn hàng trả về không hợp lệ."
            )

        if (
            type(total) is not int
            or total < 0
            or type(returned) is not int
            or returned != len(orders)
            or total < returned
            or type(response_limit) is not int
            or response_limit != limit
            or returned > limit
        ):
            return _error_response(
                "Thông tin số lượng đơn hàng trả về không hợp lệ."
            )

        # ====================================================
        # 11. BUILD MESSAGE
        # ====================================================

        if not orders:

            message = (
                "Không tìm thấy đơn hàng phù hợp "
                "trong phạm vi được cấp quyền."
            )

        else:

            message = (
                f"Tìm thấy {total} đơn hàng phù hợp. "
                f"Trả về {returned} đơn hàng gần nhất."
            )

        # ====================================================
        # 12. RETURN RESULT
        # ====================================================

        return {
            "success": True,
            "found": len(orders) > 0,
            "data": data,
            "message": message,
        }

    except httpx.TimeoutException:

        return _error_response(
            "Order Service phản hồi quá thời gian."
        )

    except httpx.RequestError:

        return _error_response(
            "Không thể kết nối đến Order Service."
        )