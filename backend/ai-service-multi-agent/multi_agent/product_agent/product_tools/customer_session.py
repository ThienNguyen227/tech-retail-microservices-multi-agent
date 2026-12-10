from langchain_core.tools import tool
from langgraph.prebuilt import ToolRuntime

from ..product_service.customer_session import (
    get_product_detail as get_product_detail_api,
    search_product as search_product_api,
    compare_products as compare_products_api,
    get_product_variants as get_product_variants_api,
)


# ==================== ALLOWED CRITERIA ====================
ALLOWED_CRITERIA = {
    # COMMON
    "all",
    "variants",

    # PHONE
    "screenTech",
    "screenSize",
    "specifications",
    "performanceAndStorage",
    "cameraAndScreen",
    "batteryAndCharge",
    "utilities",
    "connectivity",
    "designAndMaterials",

    # LAPTOP
    "processor",
    "graphics",
    "memoryAndStorage",
    "display",
    "connectivityAndExpansion",
    "dimensionsAndBattery",

    # TABLET
    "screen",
    "operatingSystemAndCpu",
    "rearCamera",
    "frontCamera",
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
        "outcome_unknown": False,
    }


# ==================== 1. GET PRODUCT DETAIL TOOL ====================
@tool
async def get_product_detail(
    runtime: ToolRuntime[dict[str, str]],
    product_name: str,
    criteria: list[str] | None = None,
):
    """
    Tra cứu thông tin chi tiết của một sản phẩm cụ thể.

    WHEN TO USE:
    - Khi khách hàng muốn xem thông tin chi tiết sản phẩm.
    - Khi khách hàng hỏi về cấu hình, giá bán gốc, RAM, CPU,
      dung lượng, màn hình, camera, pin hoặc thiết kế sản phẩm.
    - Hỗ trợ điện thoại, laptop và máy tính bảng.

    PARAMETERS:
    - product_name: Tên đầy đủ và chính xác của sản phẩm.
      Không phân biệt chữ hoa và chữ thường.
    - criteria: Danh sách thông tin cần truy xuất.
      Không bắt buộc. Nếu bỏ qua hoặc truyền ["all"]
      thì lấy toàn bộ thông tin sản phẩm.

    COMMON CRITERIA:
    - all: Toàn bộ thông tin.
    - variants: Các phiên bản, SKU, giá bán và cấu hình biến thể.

    PHONE CRITERIA:
    - screenTech
    - screenSize
    - specifications
    - performanceAndStorage
    - cameraAndScreen
    - batteryAndCharge
    - utilities
    - connectivity
    - designAndMaterials

    LAPTOP CRITERIA:
    - processor
    - graphics
    - memoryAndStorage
    - display
    - connectivityAndExpansion
    - dimensionsAndBattery

    TABLET CRITERIA:
    - screenTech
    - screenSize
    - screen
    - operatingSystemAndCpu
    - memoryAndStorage
    - rearCamera
    - frontCamera
    - connectivity
    - utilities
    - batteryAndCharge
    - designAndMaterials

    BEHAVIOR:
    - Lấy dữ liệu mới nhất từ Product Service.
    - Tự xác định danh mục sản phẩm thông qua API.
    - Không yêu cầu khách hàng xác nhận.
    - Nếu chưa xác định được criteria phù hợp,
      có thể bỏ qua criteria để lấy toàn bộ thông tin.

    RETURNS:
    - success: Trạng thái thực hiện.
    - data: Thông tin chi tiết sản phẩm.
    - status_code: Mã trạng thái.
    - message: Thông báo kết quả.

    RESTRICTIONS:
    - Chỉ tra cứu một sản phẩm cụ thể.
    - Không sử dụng tên sản phẩm không đầy đủ hoặc mơ hồ.
    - Không tự tạo tên hoặc thông số sản phẩm.
    - Không sử dụng kiến thức mô hình thay thế dữ liệu Tool.
    - Không yêu cầu khách hàng cung cấp Access Token hoặc User ID.
    - Không sử dụng Tool này để kiểm tra tồn kho hoặc khuyến mãi.
    """

    # 1. GET RUNTIME CONTEXT
    context = runtime.context or {}

    access_token = context.get("access_token")
    user_id = context.get("user_id")

    # 2. VALIDATE AUTHENTICATION
    if not isinstance(user_id, str) or not user_id.strip():
        return _error_response(
            "Không xác định được tài khoản.",
            401,
        )

    if not isinstance(access_token, str) or not access_token.strip():
        return _error_response(
            "Access Token không hợp lệ.",
            401,
        )

    access_token = access_token.strip()

    # 3. VALIDATE PRODUCT NAME
    if not isinstance(product_name, str):
        return _error_response(
            "Tên sản phẩm không hợp lệ.",
            400,
        )

    product_name = product_name.strip()

    if not 1 <= len(product_name) <= 200:
        return _error_response(
            "Tên sản phẩm phải từ 1 đến 200 ký tự.",
            400,
        )

    # 4. VALIDATE CRITERIA
    if criteria is not None:
        if not isinstance(criteria, list) or not all(
            isinstance(field, str) for field in criteria
        ):
            return _error_response(
                "Danh sách tiêu chí không hợp lệ.",
                400,
            )

        criteria = list(dict.fromkeys(criteria))

        invalid_criteria = [
            field
            for field in criteria
            if field not in ALLOWED_CRITERIA
        ]

        if invalid_criteria:
            return _error_response(
                f"Tiêu chí không hợp lệ: {', '.join(invalid_criteria)}",
                400,
            )

        if "all" in criteria:
            criteria = ["all"]

    # 5. CALL GET API
    print("[PRODUCT TOOL] GET product detail")

    result = await get_product_detail_api(
        product_name=product_name,
        access_token=access_token,
        criteria=criteria,
    )

    # 6. HANDLE API ERROR
    if result["success"] is not True:
        print(
            "[PRODUCT TOOL] GET FAILED:",
            result["status_code"],
        )

        return result

    # 7. RETURN RESPONSE
    print("[PRODUCT TOOL] GET SUCCESS")

    return result


# ==================== SHARED VALIDATION ====================
def _get_access_token(runtime: ToolRuntime[dict[str, str]]):
    context = runtime.context or {}
    user_id = context.get("user_id")
    access_token = context.get("access_token")

    if not isinstance(user_id, str) or not user_id.strip():
        return None, _error_response("Không xác định được tài khoản.", 401)
    if not isinstance(access_token, str) or not access_token.strip():
        return None, _error_response("Access Token không hợp lệ.", 401)
    return access_token.strip(), None


def _validate_criteria(criteria: list[str] | None):
    if criteria is None:
        return None, None
    if not isinstance(criteria, list) or not all(isinstance(x, str) for x in criteria):
        return None, _error_response("Danh sách tiêu chí không hợp lệ.", 400)
    criteria = list(dict.fromkeys(criteria))
    invalid = [x for x in criteria if x not in ALLOWED_CRITERIA]
    if invalid:
        return None, _error_response(f"Tiêu chí không hợp lệ: {', '.join(invalid)}", 400)
    return (["all"] if "all" in criteria else criteria), None


# ==================== 2. SEARCH PRODUCT TOOL ====================
@tool
async def search_product(
    runtime: ToolRuntime[dict[str, str]],
    keyword: str | None = None,
    brand: str | None = None,
    category: str | None = None,
    storage: str | None = None,
    color: str | None = None,
    min_price: int | None = None,
    max_price: int | None = None,
    limit: int = 10,
):
    """Tìm kiếm sản phẩm trong danh mục cửa hàng theo từ khóa hoặc bộ lọc.

    WHEN TO USE:
    - Tìm danh sách sản phẩm, theo nhu cầu, ngân sách, hoặc tên chưa đầy đủ.
    - Xác định tên chính xác trước khi xem chi tiết hoặc so sánh nếu tên chưa rõ.

    PARAMETERS:
    - keyword: Chuỗi con của tên, slug hoặc SKU; không phân biệt hoa thường.
    - brand: Tên thương hiệu, ví dụ Apple, Samsung; không truyền brandId.
    - category: Tên danh mục trong cửa hàng, ví dụ Điện thoại, Laptop;
      không truyền categoryId. Dùng tên theo dữ liệu cửa hàng nếu đã biết.
    - storage: Chuỗi dung lượng, ví dụ 256GB.
    - color: Tên màu theo dữ liệu cửa hàng.
    - min_price, max_price: Giá bán gốc tối thiểu/tối đa, số nguyên VNĐ, bao gồm hai đầu.
    - limit: Số sản phẩm tối đa, từ 1 đến 100, mặc định 10.
    - Mọi bộ lọc là tùy chọn; chỉ truyền điều kiện có căn cứ từ khách hàng.

    BEHAVIOR:
    - Các bộ lọc được kết hợp AND; storage, color, price trên cùng variant.
    - Không hỗ trợ fuzzy search, lọc RAM/CPU/GPU riêng, sắp xếp giá hoặc tồn kho.
    - Không yêu cầu xác nhận. total là số sản phẩm trả về, không phải tổng toàn bộ DB.
    - success=True và products=[] nghĩa là không có kết quả, không phải lỗi kết nối.
    """
    access_token, error = _get_access_token(runtime)
    if error is not None:
        return error

    fields = {
        "keyword": keyword, "brand": brand, "category": category,
        "storage": storage, "color": color,
    }
    for key, value in fields.items():
        if value is not None:
            if not isinstance(value, str) or len(value.strip()) > 200:
                return _error_response(f"Tham số {key} không hợp lệ.", 400)
            fields[key] = value.strip() or None

    for value in (min_price, max_price):
        if value is not None and (type(value) is not int or not 0 <= value <= 9007199254740991):
            return _error_response("Khoảng giá không hợp lệ.", 400)
    if min_price is not None and max_price is not None and min_price > max_price:
        return _error_response("Giá tối thiểu không được lớn hơn giá tối đa.", 400)
    if type(limit) is not int or not 1 <= limit <= 100:
        return _error_response("limit phải là số nguyên từ 1 đến 100.", 400)

    print("[PRODUCT TOOL] SEARCH products")
    result = await search_product_api(
        access_token=access_token, **fields,
        min_price=min_price, max_price=max_price, limit=limit,
    )
    print("[PRODUCT TOOL] SEARCH", "SUCCESS" if result["success"] else result["status_code"])
    return result


# ==================== 3. COMPARE PRODUCTS TOOL ====================
@tool
async def compare_products(
    runtime: ToolRuntime[dict[str, str]],
    product_names: list[str],
    criteria: list[str] | None = None,
):
    """Lấy dữ liệu để so sánh từ 2 đến 5 sản phẩm cùng danh mục.

    PARAMETERS:
    - product_names: Danh sách tên đầy đủ, chính xác, không trùng nhau.
      Nếu tên chưa rõ, gọi search_product trước và xác nhận lựa chọn khi mơ hồ.
    - criteria: Tùy chọn; bỏ qua hoặc ["all"] để lấy toàn bộ dữ liệu.
      Chung: variants (phiên bản, giá bán gốc).
      Điện thoại: screenTech, screenSize, specifications, performanceAndStorage,
      cameraAndScreen, batteryAndCharge, utilities, connectivity, designAndMaterials.
      Laptop: processor, graphics, memoryAndStorage, display,
      connectivityAndExpansion, dimensionsAndBattery.
      Tablet: screenTech, screenSize, screen, operatingSystemAndCpu,
      memoryAndStorage, rearCamera, frontCamera, connectivity, utilities,
      batteryAndCharge, designAndMaterials.

    BEHAVIOR:
    - Không so sánh khác danh mục; backend kiểm tra danh mục và criteria.
    - Không yêu cầu xác nhận thao tác đọc.
    - Trả về count và data theo thứ tự tên đầu vào; không tự tạo thông số.
    """
    access_token, error = _get_access_token(runtime)
    if error is not None:
        return error

    if not isinstance(product_names, list) or not 2 <= len(product_names) <= 5:
        return _error_response("Cần từ 2 đến 5 sản phẩm để so sánh.", 400)
    if not all(isinstance(name, str) and 1 <= len(name.strip()) <= 200 for name in product_names):
        return _error_response("Tên sản phẩm phải từ 1 đến 200 ký tự.", 400)
    product_names = [name.strip() for name in product_names]
    if len({name.casefold() for name in product_names}) != len(product_names):
        return _error_response("Danh sách không được chứa sản phẩm trùng tên.", 400)

    criteria, error = _validate_criteria(criteria)
    if error is not None:
        return error

    print("[PRODUCT TOOL] COMPARE products")
    result = await compare_products_api(
        product_names=product_names, access_token=access_token, criteria=criteria,
    )
    print("[PRODUCT TOOL] COMPARE", "SUCCESS" if result["success"] else result["status_code"])
    return result

# ==================== 4. GET PRODUCT VARIANTS TOOL ====================
@tool
async def get_product_variants(
    runtime: ToolRuntime[dict[str, str]],
    product_names: list[str],
):
    """
    Tra cứu danh sách biến thể của một hoặc nhiều sản phẩm
    phục vụ nghiệp vụ đặt hàng.

    WHEN TO USE:
    - Khi cần xác định SKU và phiên bản sản phẩm.
    - Khi cần xác định màu sắc, dung lượng, RAM hoặc SSD.
    - Khi cần lấy thông tin sản phẩm phục vụ đặt hàng.
    - Khi cần tra cứu biến thể của nhiều sản phẩm cùng lúc.

    PARAMETERS:
    - product_names: Danh sách tên đầy đủ và chính xác
      của các sản phẩm cần tra cứu.
    - Tối thiểu 1 và tối đa 20 sản phẩm.
    - Không phân biệt chữ hoa và chữ thường.
    - Nếu chưa biết tên chính xác, sử dụng search_product trước.

    RETURNS:
    - requestedCount: Số sản phẩm yêu cầu.
    - foundCount: Số sản phẩm tìm thấy.
    - notFoundProductNames: Danh sách sản phẩm không tìm thấy.
    - products: Danh sách sản phẩm và các biến thể.

    VARIANT INFORMATION:
    - sku: Mã định danh biến thể.
    - storage: Dung lượng điện thoại hoặc máy tính bảng.
    - ram: Dung lượng RAM của laptop.
    - ssd: Dung lượng SSD của laptop.
    - color: Màu sắc.
    - price: Giá bán gốc.
    - imageUrl: Hình ảnh đại diện.

    RESTRICTIONS:
    - Không tự tạo SKU hoặc thông tin biến thể.
    - Không tự lựa chọn biến thể khi khách hàng chưa xác định.
    - Không sử dụng giá gốc thay cho giá thanh toán cuối cùng.
    - Không sử dụng để kiểm tra tồn kho hoặc khuyến mãi.
    - Không yêu cầu xác nhận vì đây là thao tác chỉ đọc.
    - Không gọi lại với cùng tham số khi đã có đủ dữ liệu.
    - Không tự động gọi lại liên tục khi Service gặp lỗi.
    """

    # 1. VALIDATE AUTHENTICATION
    access_token, error = _get_access_token(runtime)

    if error is not None:
        return error

    # 2. VALIDATE PRODUCT NAMES
    if (
        not isinstance(product_names, list)
        or not 1 <= len(product_names) <= 20
    ):
        return _error_response(
            "Cần từ 1 đến 20 sản phẩm để tra cứu biến thể.",
            400,
        )

    if not all(
        isinstance(name, str)
        and 1 <= len(name.strip()) <= 200
        for name in product_names
    ):
        return _error_response(
            "Tên sản phẩm phải từ 1 đến 200 ký tự.",
            400,
        )

    # 3. NORMALIZE PRODUCT NAMES
    unique_names = {}

    for name in product_names:
        name = name.strip()
        unique_names.setdefault(name.casefold(), name)

    product_names = list(unique_names.values())

    # 4. CALL API
    print("[PRODUCT TOOL] GET product variants")

    result = await get_product_variants_api(
        product_names=product_names,
        access_token=access_token,
    )

    # 5. HANDLE API ERROR
    if result["success"] is not True:
        print(
            "[PRODUCT TOOL] GET VARIANTS FAILED:",
            result.get("status_code"),
        )

        print("[MESSAGE]", result.get("message"))

        return result

    # 6. RETURN RESPONSE
    print("[PRODUCT TOOL] GET VARIANTS SUCCESS")

    return result