from typing import Annotated

from pydantic import Field
from langchain_core.tools import tool
from langgraph.prebuilt import ToolRuntime

from ..inventory_service.admin_session import (
    check_stock_availability as check_stock_availability_api,
)


# ==================== CHECK STOCK AVAILABILITY ====================
@tool
async def check_stock_availability(
    runtime: ToolRuntime[dict[str, str]],

    sku: Annotated[
        str,
        Field(min_length=1, max_length=200),
    ],

    branch_id: Annotated[
        int | None,
        Field(strict=True, ge=1, le=2147483647),
    ] = None,
):
    """
    Tra cứu số lượng tồn kho của một SKU theo phạm vi được phép.

    Args:
        sku: SKU chính xác của biến thể sản phẩm.
        branch_id: ID chi nhánh cần tra cứu, có thể bỏ qua.

    ADMIN được xem toàn bộ kho hoặc một chi nhánh cụ thể.
    MANAGER và EMPLOYEE chỉ được xem chi nhánh công tác.
    Trả về tổng tồn kho và số lượng tại từng kho được phép xem.
    Không tự suy đoán SKU hoặc branch_id.
    """

    # 1. VALIDATE RUNTIME CONTEXT
    context = runtime.context or {}

    user_id = context.get("user_id")
    access_token = context.get("access_token")

    if (
        not isinstance(user_id, str)
        or not user_id.strip()
        or not isinstance(access_token, str)
        or not access_token.strip()
    ):
        return {
            "success": False,
            "data": None,
            "status_code": 401,
            "message": "Phiên đăng nhập không hợp lệ.",
        }

    # 2. CALL API
    print(
        "[INVENTORY TOOL] CHECK STOCK",
        f"sku={sku}",
        f"branch_id={branch_id}",
    )

    result = await check_stock_availability_api(
        access_token=access_token.strip(),
        sku=sku,
        branch_id=branch_id,
    )

    # 3. HANDLE RESULT
    if result["success"]:
        print(
            "[INVENTORY TOOL] CHECK STOCK SUCCESS",
            f"total={result['data']['total_quantity']}",
        )
    else:
        print(
            "[INVENTORY TOOL] CHECK STOCK FAILED",
            result["message"],
        )

    return result