import os
import httpx

from dotenv import load_dotenv

load_dotenv()

ORDER_SERVICE_URL = os.getenv("ORDER_SERVICE_URL")
API_PREFIX = "/api/v1/customer-session/order-service/multi-agent"
AI_API_PREFIX = "/api/v1/ai/order-service"

HTTP_ERROR_MESSAGES = {
    400: "Thông tin đơn hàng không hợp lệ.",
    401: "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.",
    403: "Bạn không có quyền thực hiện thao tác này.",
    404: "Không tìm thấy thông tin yêu cầu.",
    409: "Thông tin hoặc giá đơn hàng đã thay đổi.",
    429: "Có quá nhiều yêu cầu. Vui lòng thử lại sau.",
}


# ==================== ERROR RESPONSE ====================
def _error_response(
    message: str,
    status_code: int | None = None,
    outcome_unknown: bool = False,
    data: dict | None = None,
):
    return {
        "success": False,
        "data": data,
        "status_code": status_code,
        "message": message,
        "outcome_unknown": outcome_unknown,
    }


# ==================== HTTP REQUEST ====================
async def _request(
    path: str,
    access_token: str,
    payload: dict | None = None,
    is_mutation: bool = False,
    method: str = "POST",
    params: dict | None = None,
):
    # 1. VALIDATE SERVICE CONFIGURATION
    if not ORDER_SERVICE_URL:
        return _error_response("Chưa cấu hình ORDER_SERVICE_URL!", 500)

    # 2. BUILD REQUEST
    url = f"{ORDER_SERVICE_URL.rstrip('/')}{path}"
    headers = {"Authorization": f"Bearer {access_token}"}
    timeout = 60.0 if is_mutation else 20.0

    try:
        # 3. CALL API
        async with httpx.AsyncClient(timeout=timeout) as client:
            response = await client.request(
                method,
                url,
                headers=headers,
                params=params,
                **({"json": payload} if payload is not None else {}),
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
                "Order Service không thể xử lý yêu cầu.",
            )

            if isinstance(data, dict):
                api_message = data.get("message")

                if isinstance(api_message, str) and api_message.strip():
                    message = api_message
                elif isinstance(api_message, list) and api_message:
                    message = "; ".join(str(item) for item in api_message)

            outcome_unknown = is_mutation and (
                response.status_code >= 500
                or response.status_code == 408
            )

            if outcome_unknown:
                message += " Cần kiểm tra trạng thái đơn hàng trước khi thử lại."

            # Giữ lại báo giá mới khi Backend trả về 409.
            error_data = data if (
                response.status_code == 409
                and isinstance(data, dict)
            ) else None

            return _error_response(
                message,
                response.status_code,
                outcome_unknown,
                error_data,
            )

        # 6. VALIDATE RESPONSE
        if not isinstance(data, dict):
            return _error_response(
                "Dữ liệu Order Service trả về không hợp lệ.",
                502,
                is_mutation,
            )

        # 7. RETURN RESPONSE
        return {
            "success": True,
            "data": data,
            "status_code": response.status_code,
            "message": "Order Service xử lý yêu cầu thành công.",
            "outcome_unknown": False,
        }

    except httpx.TimeoutException:
        return _error_response(
            "Order Service phản hồi quá thời gian.",
            504,
            is_mutation,
        )

    except httpx.RequestError:
        return _error_response(
            "Không thể kết nối đến Order Service.",
            503,
            is_mutation,
        )


# ==================== 1. CALCULATE FINAL PRICE ====================
async def calculate_final_price(
    access_token: str,
    items: list[dict],
    coupon_id: int | None = None,
):
    payload = {
        "items": items,
        "couponId": coupon_id,
    }

    result = await _request(
        path=f"{AI_API_PREFIX}/calculate-final-price",
        payload=payload,
        access_token=access_token,
    )

    if result["success"] is not True:
        print("[ORDER TOOL] CALCULATE FAILED")
        print("[STATUS CODE]", result.get("status_code"))
        print("[MESSAGE]", result.get("message"))
        print("[DATA]", result.get("data"))
        return result

    data = result["data"]

    # VALIDATE PRICE RESPONSE
    if (
        not isinstance(data.get("products"), list)
        or not isinstance(data.get("notFoundSkus"), list)
        or not isinstance(data.get("totalAmount"), (int, float))
    ):
        return _error_response("Dữ liệu tính giá không hợp lệ.", 502)

    result["message"] = "Tính giá đơn hàng thành công."

    return result


# ==================== 2. CREATE ORDER ====================
async def create_order(
    access_token: str,
    order_data: dict,
):
    result = await _request(
        path=f"{API_PREFIX}/order",
        payload=order_data,
        access_token=access_token,
        is_mutation=True,
    )

    if result["success"] is not True:
        return result

    data = result["data"]

    # VALIDATE ORDER RESPONSE
    if (
        not data.get("order_id")
        or not isinstance(data.get("order_code"), str)
        or not data["order_code"].strip()
    ):
        return _error_response(
            "Chưa xác minh được kết quả tạo đơn hàng.",
            502,
            True,
        )

    result["message"] = "Order Service đã tạo đơn hàng thành công."

    return result

# ==================== ORDER RESPONSE VALIDATION ====================
def _is_order(data):
    return (
        isinstance(data, dict)
        and type(data.get("order_id")) is int
        and 1 <= data["order_id"] <= 2147483647
        and isinstance(data.get("order_code"), str)
        and bool(data["order_code"].strip())
        and type(data.get("order_user_id")) is int
        and data["order_user_id"] > 0
        and type(data.get("order_order_processing_status_id")) is int
        and isinstance(data.get("order_item"), list)
        and all(isinstance(item, dict) for item in data["order_item"])
    )


# ==================== 3. GET ORDER LIST ====================
async def get_order_list(access_token: str):
    result = await _request(
        path=f"{API_PREFIX}/order-list",
        access_token=access_token,
        method="GET",
    )
    if result["success"] is not True:
        return result

    data = result["data"]
    orders = data.get("orders")
    total = data.get("total")
    if (
        not isinstance(orders, list)
        or type(total) is not int
        or total != len(orders)
        or not all(_is_order(order) for order in orders)
    ):
        return _error_response("Dữ liệu danh sách đơn hàng không hợp lệ.", 502)

    result["message"] = (
        "Lấy danh sách đơn hàng thành công." if orders
        else "Bạn chưa có đơn hàng nào."
    )
    return result


# ==================== 4. GET ORDER DETAIL ====================
async def get_order_detail(
    access_token: str,
    order_id: int | None = None,
    order_code: str | None = None,
):
    if (order_id is None) == (order_code is None):
        return _error_response("Cần cung cấp orderId hoặc orderCode.", 400)

    params = {"orderId": order_id} if order_id is not None else {"orderCode": order_code}
    result = await _request(
        path=f"{API_PREFIX}/order-detail",
        access_token=access_token,
        method="GET",
        params=params,
    )
    if result["success"] is not True:
        return result

    order = result["data"]
    if (
        not _is_order(order)
        or (order_id is not None and order["order_id"] != order_id)
        or (order_code is not None and order["order_code"] != order_code)
    ):
        return _error_response("Thông tin đơn hàng không khớp yêu cầu.", 502)

    result["message"] = "Lấy thông tin đơn hàng thành công."
    return result


# ==================== 5. CANCEL ORDER ====================
async def cancel_order(access_token: str, order_id: int):
    if type(order_id) is not int or not 1 <= order_id <= 2147483647:
        return _error_response("Order ID không hợp lệ.", 400)

    result = await _request(
        path=f"{API_PREFIX}/{order_id}/cancel",
        access_token=access_token,
        method="PATCH",
        is_mutation=True,
    )
    if result["success"] is not True:
        return result

    # API hủy trả {success, message, data}; không giống API tạo đơn.
    body = result["data"]
    order = body.get("data")
    if (
        body.get("success") is not True
        or not _is_order(order)
        or order["order_id"] != order_id
        or order["order_order_processing_status_id"] != 8
    ):
        return _error_response("Chưa xác minh được kết quả hủy đơn hàng.", 502, True)

    result["data"] = order
    result["message"] = "Hủy đơn hàng thành công."
    return result
