import os
import httpx
from dotenv import load_dotenv
import math

load_dotenv()

PRODUCT_SERVICE_URL = os.getenv("PRODUCT_SERVICE_URL")
API_PREFIX = "/api/v1/customer-session/product-service/multi-agent"

HTTP_ERROR_MESSAGES = {
    400: "Thông tin truy vấn sản phẩm không hợp lệ.",
    401: "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.",
    403: "Bạn không có quyền thực hiện thao tác này.",
    404: "Không tìm thấy sản phẩm.",
    409: "Có nhiều sản phẩm trùng tên.",
    429: "Có quá nhiều yêu cầu. Vui lòng thử lại sau.",
}


# ==================== COMMON RESPONSE ====================
def _error_response(message: str, status_code: int | None = None, details=None):
    result = {
        "success": False,
        "data": None,
        "status_code": status_code,
        "message": message,
        "outcome_unknown": False,
    }
    if details:
        result["details"] = details
    return result


def _is_product(data, require_id: bool = True):
    return (
        isinstance(data, dict)
        and isinstance(data.get("name"), str)
        and bool(data["name"].strip())
        and data.get("categoryId") is not None
        and (not require_id or data.get("_id") is not None)
    )


def _is_product_list(data, count_key: str, list_key: str, require_id: bool):
    return (
        isinstance(data, dict)
        and type(data.get(count_key)) is int
        and isinstance(data.get(list_key), list)
        and data[count_key] == len(data[list_key])
        and all(_is_product(item, require_id) for item in data[list_key])
    )


# ==================== COMMON GET API ====================
async def _get(endpoint, access_token, params, validate, success_message):
    if not PRODUCT_SERVICE_URL:
        return _error_response("Chưa cấu hình PRODUCT_SERVICE_URL!", 500)

    url = f"{PRODUCT_SERVICE_URL.rstrip('/')}{API_PREFIX}/{endpoint}"
    headers = {"Authorization": f"Bearer {access_token}"}

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.get(url, params=params, headers=headers)

        try:
            data = response.json()
        except ValueError:
            data = None

        if not response.is_success:
            message = HTTP_ERROR_MESSAGES.get(
                response.status_code, "Product Service không thể xử lý yêu cầu."
            )
            details = {}
            if response.status_code in (400, 404, 409) and isinstance(data, dict):
                api_message = data.get("message")
                if isinstance(api_message, str) and api_message.strip():
                    message = api_message
                elif isinstance(api_message, list) and api_message:
                    message = "; ".join(str(item) for item in api_message)
                for key in ("missingProducts", "ambiguousProducts", "invalidProducts",
                            "invalidCriteria", "allowedCriteria"):
                    if isinstance(data.get(key), list):
                        details[key] = data[key]
            return _error_response(message, response.status_code, details)

        if not validate(data):
            return _error_response("Dữ liệu sản phẩm không hợp lệ.", 502)

        return {
            "success": True,
            "data": data,
            "status_code": response.status_code,
            "message": success_message,
            "outcome_unknown": False,
        }

    except httpx.TimeoutException:
        return _error_response("Product Service phản hồi quá thời gian.", 504)
    except httpx.RequestError:
        return _error_response("Không thể kết nối đến Product Service.", 503)


# ==================== 1. GET PRODUCT DETAIL ====================
async def get_product_detail(
    product_name: str,
    access_token: str,
    criteria: list[str] | None = None,
):
    params = [("productName", product_name)]
    params.extend(("criteria", field) for field in criteria or [])

    return await _get(
        "product-detail", access_token, params, _is_product,
        "Lấy thông tin chi tiết sản phẩm thành công.",
    )


# ==================== 2. SEARCH PRODUCTS ====================
async def search_product(
    access_token: str,
    keyword: str | None = None,
    brand: str | None = None,
    category: str | None = None,
    storage: str | None = None,
    color: str | None = None,
    min_price: int | None = None,
    max_price: int | None = None,
    limit: int = 10,
):
    fields = {
        "keyword": keyword,
        "brand": brand,
        "category": category,
        "storage": storage,
        "color": color,
        "min_price": min_price,
        "max_price": max_price,
        "limit": limit,
    }
    params = [(key, str(value)) for key, value in fields.items() if value is not None]

    return await _get(
        "search-product", access_token, params,
        lambda data: _is_product_list(data, "total", "products", False)
        and data["total"] <= limit
        and all(isinstance(item.get("slug"), str)
                and isinstance(item.get("variants"), list) for item in data["products"]),
        "Tìm kiếm sản phẩm thành công.",
    )


# ==================== 3. COMPARE PRODUCTS ====================
async def compare_products(
    product_names: list[str],
    access_token: str,
    criteria: list[str] | None = None,
):
    params = [("products", name) for name in product_names]
    params.extend(("criteria", field) for field in criteria or [])

    def validate(data):
        if not _is_product_list(data, "count", "data", True):
            return False
        items = data["data"]
        return (
            len(items) == len(product_names)
            and len({str(item["_id"]) for item in items}) == len(items)
            and len({str(item["categoryId"]) for item in items}) == 1
        )

    return await _get(
        "compare-product", access_token, params, validate,
        "Lấy thông tin so sánh sản phẩm thành công.",
    )

# ==================== 4. GET PRODUCT VARIANTS ====================
async def get_product_variants(
    product_names: list[str],
    access_token: str,
):
    # 1. BUILD QUERY PARAMETERS
    params = [
        ("productName", name)
        for name in product_names
    ]

    # 2. VALIDATE RESPONSE
    def validate(data):
        if not isinstance(data, dict):
            return False

        products = data.get("products")
        not_found = data.get("notFoundProductNames")
        requested_count = data.get("requestedCount")
        found_count = data.get("foundCount")

        if (
            not isinstance(products, list)
            or not isinstance(not_found, list)
            or type(requested_count) is not int
            or type(found_count) is not int
            or found_count != len(products)
            or requested_count != found_count + len(not_found)
            or not 1 <= requested_count <= len(product_names)
        ):
            return False

        if not all(
            isinstance(name, str) and name.strip()
            for name in not_found
        ):
            return False

        for product in products:
            if not isinstance(product, dict):
                return False

            if (
                not isinstance(product.get("productName"), str)
                or not product["productName"].strip()
                or not isinstance(product.get("variants"), list)
            ):
                return False

            for variant in product["variants"]:
                if not isinstance(variant, dict):
                    return False

                sku = variant.get("sku")
                color = variant.get("color")
                price = variant.get("price")
                image_url = variant.get("imageUrl")

                if (
                    not isinstance(sku, str)
                    or not sku.strip()
                    or not isinstance(color, str)
                    or not color.strip()
                    or type(price) not in (int, float)
                    or not math.isfinite(price)
                    or price < 0
                    or not isinstance(image_url, str)
                ):
                    return False

                # Optional variant attributes
                for field in ("storage", "ram", "ssd"):
                    if field in variant and not isinstance(
                        variant[field], str
                    ):
                        return False

        return True

    # 3. CALL API
    return await _get(
        "product-variants",
        access_token,
        params,
        validate,
        "Lấy danh sách biến thể sản phẩm thành công.",
    )