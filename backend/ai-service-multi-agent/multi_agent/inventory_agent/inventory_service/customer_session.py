import os
import httpx

from dotenv import load_dotenv

load_dotenv()

INVENTORY_SERVICE_URL = os.getenv("INVENTORY_SERVICE_URL")

API_PREFIX = "/api/v1/customer-session/inventory-service/multi-agent"

HTTP_ERROR_MESSAGES = {
    400: "Thông tin kiểm tra tồn kho không hợp lệ.",
    401: "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.",
    403: "Bạn không có quyền thực hiện thao tác.",
    404: "Không tìm thấy kho hàng của chi nhánh.",
    429: "Có quá nhiều yêu cầu. Vui lòng thử lại sau.",
}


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
    }


# ==================== VALIDATE RESPONSE ====================
def _validate_response(
    data: dict,
    branch_id: int,
    items: list[dict],
) -> bool:

    if not isinstance(data, dict):
        return False

    if (
        type(data.get("branchId")) is not int
        or data["branchId"] != branch_id
    ):
        return False

    if type(data.get("available")) is not bool:
        return False

    results = data.get("items")

    if not isinstance(results, list):
        return False

    expected_items = {
        item["sku"]: item["quantity"]
        for item in items
    }

    if len(results) != len(expected_items):
        return False

    checked_skus = set()

    for item in results:

        if not isinstance(item, dict):
            return False

        sku = item.get("sku")
        requested = item.get("requestedQuantity")
        available_quantity = item.get("availableQuantity")
        available = item.get("available")
        status = item.get("status")

        if (
            not isinstance(sku, str)
            or sku not in expected_items
            or sku in checked_skus
        ):
            return False

        if (
            type(requested) is not int
            or requested != expected_items[sku]
        ):
            return False

        if (
            type(available_quantity) is not int
            or available_quantity < 0
        ):
            return False

        if type(available) is not bool:
            return False

        if available != (available_quantity >= requested):
            return False

        if status not in (
            "AVAILABLE",
            "INSUFFICIENT_STOCK",
            "SKU_NOT_FOUND",
        ):
            return False

        if status == "SKU_NOT_FOUND":
            if available or available_quantity != 0:
                return False

        elif status == "AVAILABLE":
            if not available:
                return False

        elif available:
            return False

        checked_skus.add(sku)

    if checked_skus != set(expected_items):
        return False

    return data["available"] == all(
        item["available"] for item in results
    )


# ==================== CHECK STOCK AVAILABILITY ====================
async def check_stock_availability(
    access_token: str,
    branch_id: int,
    items: list[dict],
):

    # 1. VALIDATE CONFIGURATION
    if not INVENTORY_SERVICE_URL:
        return _error_response(
            "Chưa cấu hình INVENTORY_SERVICE_URL.",
            500,
        )

    # 2. BUILD REQUEST
    url = (
        f"{INVENTORY_SERVICE_URL.rstrip('/')}"
        f"{API_PREFIX}/check-stock-availability"
    )

    headers = {
        "Authorization": f"Bearer {access_token}",
        "Accept": "application/json",
    }

    payload = {
        "branchId": branch_id,
        "items": items,
    }

    try:

        # 3. CALL INVENTORY SERVICE
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.post(
                url,
                json=payload,
                headers=headers,
            )

        # 4. PARSE RESPONSE
        try:
            data = response.json()
        except ValueError:
            data = None

        # 5. HANDLE HTTP ERROR
        if not response.is_success:

            message = HTTP_ERROR_MESSAGES.get(
                response.status_code,
                "Inventory Service không thể xử lý yêu cầu.",
            )

            if isinstance(data, dict):
                api_message = data.get("message")

                if isinstance(api_message, str) and api_message.strip():
                    message = api_message

                elif isinstance(api_message, list) and api_message:
                    message = "; ".join(
                        str(item) for item in api_message
                    )

            return _error_response(
                message,
                response.status_code,
            )

        # 6. VALIDATE RESPONSE
        if not _validate_response(data, branch_id, items):
            return _error_response(
                "Dữ liệu tồn kho trả về không hợp lệ.",
                502,
            )

        # 7. RETURN RESULT
        return {
            "success": True,
            "data": data,
            "status_code": response.status_code,
            "message": (
                "Tất cả sản phẩm đều đủ tồn kho."
                if data["available"]
                else "Có sản phẩm không đủ tồn kho hoặc không tồn tại."
            ),
        }

    except httpx.TimeoutException:
        return _error_response(
            "Inventory Service phản hồi quá thời gian.",
            504,
        )

    except httpx.RequestError:
        return _error_response(
            "Không thể kết nối đến Inventory Service.",
            503,
        )