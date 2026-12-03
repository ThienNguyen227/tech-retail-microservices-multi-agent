import { customerAxios } from "../../customer-axios";

// CALL DIRECT API
// const INVENTORY_SERVICE_URL = "http://localhost:3006/api/v1/customer-session/inventory-service";

// CALL THROUGH API GATEWAY (NGINX)
const INVENTORY_SERVICE_URL = "http://localhost/api/v1/customer-session/inventory-service";

// ======================================================
// STOCK LIST INTERFACES
// ======================================================

export interface StockListRequest {
  skus: string[];
}

export interface InventoryStock {
  inventory_id: number;
  branch_id: number;
  quantity: number;
}

export interface ProductStock {
  sku: string;
  found: boolean;
  total_quantity: number;
  inventories: InventoryStock[];
}

export interface StockListResponse {
  products: ProductStock[];
}

// ======================================================
// CUSTOMER INVENTORY SERVICE
// ======================================================

export const customerInventoryService = {
  // ======================================================
  // 1. (POST) STOCK-LIST
  // ======================================================

  async getStockList(
    skus: string[],
    signal?: AbortSignal,
  ): Promise<StockListResponse> {
    const uniqueSkus = [
      ...new Set(
        skus.map((sku) => sku.trim()).filter(Boolean),
      ),
    ];

    if (uniqueSkus.length === 0) {
      return {
        products: [],
      };
    }

    const response = await customerAxios.post<StockListResponse>(
      `${INVENTORY_SERVICE_URL}/stock-list`,
      {
        skus: uniqueSkus,
      },
      {
        signal,
      },
    );

    return response.data;
  },
};