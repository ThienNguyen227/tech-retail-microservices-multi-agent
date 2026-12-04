import { CUSTOMER_URLS } from '@/constants/api';
import { customerAxios } from '../../customer-axios';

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

interface StockListResponse {
  products: ProductStock[];
}

export const customerInventoryService = {
  // (POST) STOCK-LIST
  async getStockList(
    skus: string[],
    signal?: AbortSignal,
  ): Promise<StockListResponse> {
    const uniqueSkus = [...new Set(skus.map((sku) => sku.trim()).filter(Boolean))];
    if (!uniqueSkus.length) return { products: [] };

    const response = await customerAxios.post<StockListResponse>(
      `${CUSTOMER_URLS.inventory}/stock-list`,
      { skus: uniqueSkus },
      { signal },
    );
    return response.data;
  },
};
