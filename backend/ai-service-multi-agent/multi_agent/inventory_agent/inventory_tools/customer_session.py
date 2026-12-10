from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field
from langchain_core.tools import tool
from langgraph.prebuilt import ToolRuntime

from ..inventory_service.customer_session import (
    check_stock_availability as check_stock_availability_api,
)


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


# ==================== INPUT SCHEMA ====================
class CheckStockItemInput(BaseModel):

    model_config = ConfigDict(
        extra="forbid",
        str_strip_whitespace=True,
    )

    sku: str = Field(
        min_length=1,
        max_length=200,
        description="SKU chính xác của biến thể sản phẩm.",
    )

    quantity: int = Field(
        strict=True,
        ge=1,
        le=2147483647,
        description="Số lượng sản phẩm khách hàng muốn mua.",
    )


# ==================== CHECK STOCK AVAILABILITY ====================
@tool
async def check_stock_availability(
    runtime: ToolRuntime[dict[str, str]],

    branch_id: Annotated[
        int,
        Field(
            strict=True,
            ge=1,
            le=2147483647,
        ),
    ],

    items: Annotated[
        list[CheckStockItemInput],
        Field(
            min_length=1,
            max_length=100,
        ),
    ],
):
    """
    Kiểm tra số lượng tồn kho thực tế của một hoặc nhiều SKU
    tại một chi nhánh cụ thể.

    Sử dụng trước khi tạo đơn hàng hoặc khi khách hàng muốn
    kiểm tra lại tình trạng tồn kho.

    Args:
        branch_id: ID chính xác của chi nhánh hoặc kho xử lý.
        items: Danh sách SKU và số lượng cần mua.

    Returns:
        available: Tất cả sản phẩm có đủ số lượng hay không.
        items: Số lượng yêu cầu, số lượng khả dụng và trạng thái
        tồn kho của từng SKU.

    Không tự tạo SKU, branch_id hoặc số lượng.
    Không sử dụng kết quả tồn kho cũ để kết luận tồn kho hiện tại.
    Tool chỉ đọc dữ liệu, không giữ hàng và không trừ tồn kho.
    Không yêu cầu HITL.
    """

    # 1. VALIDATE RUNTIME CONTEXT
    user_id = runtime.context.get("user_id")
    access_token = runtime.context.get("access_token")

    if (
        not isinstance(user_id, str)
        or not user_id.strip()
        or not isinstance(access_token, str)
        or not access_token.strip()
    ):
        return _error_response(
            "Phiên đăng nhập không hợp lệ.",
            401,
        )

    # 2. VALIDATE BRANCH ID
    if (
        type(branch_id) is not int
        or branch_id <= 0
        or branch_id > 2147483647
    ):
        return _error_response(
            "ID chi nhánh không hợp lệ.",
            400,
        )

    # 3. VALIDATE ITEMS
    if not items or len(items) > 100:
        return _error_response(
            "Danh sách sản phẩm không hợp lệ.",
            400,
        )

    # 4. GROUP DUPLICATE SKUS
    grouped_items: dict[str, int] = {}

    for item in items:

        sku = item.sku
        quantity = item.quantity

        total_quantity = (
            grouped_items.get(sku, 0) + quantity
        )

        if total_quantity > 2147483647:
            return _error_response(
                f"Số lượng của SKU {sku} vượt giới hạn.",
                400,
            )

        grouped_items[sku] = total_quantity

    normalized_items = [
        {
            "sku": sku,
            "quantity": quantity,
        }
        for sku, quantity in grouped_items.items()
    ]

    # 5. CALL INVENTORY SERVICE
    print(
        "[INVENTORY TOOL] CHECK STOCK",
        f"branch_id={branch_id}",
        f"items={normalized_items}",
    )

    result = await check_stock_availability_api(
        access_token=access_token.strip(),
        branch_id=branch_id,
        items=normalized_items,
    )

    # 6. HANDLE RESULT
    if result.get("success") is not True:

        print("[INVENTORY TOOL] CHECK STOCK FAILED")
        print("[MESSAGE]", result.get("message"))

        return result

    data = result["data"]

    print(
        "[INVENTORY TOOL] CHECK STOCK SUCCESS",
        f"available={data['available']}",
    )

    return result