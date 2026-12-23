import os
import httpx

from dotenv import load_dotenv

load_dotenv()

INVENTORY_SERVICE_URL = os.getenv("INVENTORY_SERVICE_URL")

API_PREFIX = "/api/v1/admin-session/inventory-service/multi-agent"

HTTP_ERROR_MESSAGES = {
    400: "Thông tin kiểm tra tồn kho không hợp lệ.",
    401: "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.",
    403: "Bạn không có quyền tra cứu tồn kho.",
    404: "Không tìm thấy SKU hoặc kho hàng.",
    429: "Có quá nhiều yêu cầu. Vui lòng thử lại sau.",
    503: "Không thể xác minh quyền truy cập.",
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
    data,
    sku: str,
    branch_id: int | None,
) -> bool:
    if not isinstance(data, dict) or data.get("sku") != sku:
        return False

    stocks = data.get("stocks")
    total_quantity = data.get("total_quantity")

    if (
        not isinstance(stocks, list)
        or not stocks
        or type(total_quantity) is not int
        or total_quantity < 0
    ):
        return False

    checked_branches = set()

    for stock in stocks:
        if not isinstance(stock, dict):
            return False

        inventory_id = stock.get("inventory_id")
        stock_branch_id = stock.get("branch_id")
        quantity = stock.get("quantity")

        if (
            type(inventory_id) is not int
            or inventory_id <= 0
            or type(stock_branch_id) is not int
            or stock_branch_id <= 0
            or type(quantity) is not int
            or quantity < 0
            or stock_branch_id in checked_branches
        ):
            return False

        if branch_id is not None and stock_branch_id != branch_id:
            return False

        checked_branches.add(stock_branch_id)

    return total_quantity == sum(
        stock["quantity"] for stock in stocks
    )


# ==================== CHECK STOCK AVAILABILITY ====================
async def check_stock_availability(
    access_token: str,
    sku: str,
    branch_id: int | None = None,
):
    # 1. VALIDATE CONFIGURATION
    if not INVENTORY_SERVICE_URL:
        return _error_response(
            "Chưa cấu hình INVENTORY_SERVICE_URL.",
            500,
        )

    # 2. VALIDATE INPUT
    if not isinstance(sku, str) or not sku.strip():
        return _error_response("SKU không hợp lệ.", 400)

    if branch_id is not None and (
        type(branch_id) is not int
        or not 1 <= branch_id <= 2147483647
    ):
        return _error_response("ID chi nhánh không hợp lệ.", 400)

    sku = sku.strip()

    # 3. BUILD REQUEST
    url = (
        f"{INVENTORY_SERVICE_URL.rstrip('/')}"
        f"{API_PREFIX}/stock"
    )

    headers = {
        "Authorization": f"Bearer {access_token}",
        "Accept": "application/json",
    }

    params = {"sku": sku}

    if branch_id is not None:
        params["branch_id"] = str(branch_id)

    try:
        # 4. CALL API
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.get(
                url,
                headers=headers,
                params=params,
            )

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
                    message = "; ".join(map(str, api_message))

            return _error_response(
                message,
                response.status_code,
            )

        # 6. VALIDATE RESPONSE
        if not _validate_response(data, sku, branch_id):
            return _error_response(
                "Dữ liệu tồn kho trả về không hợp lệ.",
                502,
            )

        # 7. RETURN RESULT
        return {
            "success": True,
            "data": data,
            "status_code": response.status_code,
            "message": "Tra cứu tồn kho thành công.",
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