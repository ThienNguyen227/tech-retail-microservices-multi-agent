import { adminAxios } from "../../../admin-axios";

// CALL DIRECT API
// const INVENTORY_SERVICE_URL = "http://localhost:3006/api/v1/admin-session/inventory-service";

// CALL THROUGH API GATEWAY (NGINX)
const INVENTORY_SERVICE_URL = "http://localhost/api/v1/admin-session/inventory-service";

// ======================================== TYPES ======================================== //

export interface InventoryReportFilters {
  branchId?: number;
  startDate?: string;
  endDate?: string;
}

export interface InventoryReportSummary {
  totalInventories: number;

  // STOCK
  totalStockQuantity: number;
  totalSkus: number;
  inStockSkus: number;
  normalStockSkus: number;
  lowStockSkus: number;
  outOfStockSkus: number;

  // TRANSACTION
  totalTransactions: number;
  totalImportQuantity: number;
  totalExportQuantity: number;
  totalTransferInQuantity: number;
  totalTransferOutQuantity: number;
  totalAdjustmentQuantity: number;
}

export type InventoryReportStockStatus = "IN_STOCK" | "LOW_STOCK" | "OUT_OF_STOCK";

export interface InventoryReportWarehouseStockDetail {
  inventoryId: number;
  branchId: number;
  quantity: number;
  status: InventoryReportStockStatus;
}

export interface InventoryReportStockDetail {
  inventorySkuId: number;
  sku: string;
  quantity: number;
  status: InventoryReportStockStatus;
  warehouses: InventoryReportWarehouseStockDetail[];
}

export interface InventoryReportStockStatusDistribution {
  status: InventoryReportStockStatus;
  label: string;
  total: number;
}

export interface InventoryReportTransactionDistribution {
  type: "IMPORT" | "EXPORT" | "TRANSFER_IN" | "TRANSFER_OUT" | "ADJUSTMENT";
  label: string;
  totalTransactions: number;
  totalQuantity: number;
}

export interface InventoryReportDailyGrowth {
  date: string;
  importQuantity: number;
  exportQuantity: number;
  transferInQuantity: number;
  transferOutQuantity: number;
  adjustmentQuantity: number;
}

export interface InventoryReportResponse {
  success: boolean;
  message: string;

  data: {
    filters: {
      scope: "ALL" | "BRANCH";
      branchId: number | null;
      startDate: string;
      endDate: string;
      lowStockThreshold: number;
    };

    summary: InventoryReportSummary;

    charts: {
      stockStatusDistribution: InventoryReportStockStatusDistribution[];
      transactionDistribution: InventoryReportTransactionDistribution[];
      dailyGrowth: InventoryReportDailyGrowth[];
    };

    // CURRENT STOCK DETAILS — không phụ thuộc khoảng thời gian báo cáo
    stockDetails: InventoryReportStockDetail[];

    generatedAt: string;
  };
}

// ======================================== REPORT SERVICE ======================================== //

export const adminInventoryReportService = {
  // 1. (GET) INVENTORY REPORT
  async getReport(
    filters: InventoryReportFilters = {},
  ): Promise<InventoryReportResponse> {
    const response = await adminAxios.get<InventoryReportResponse>(
      `${INVENTORY_SERVICE_URL}/report`,
      {
        params: {
          ...(filters.branchId !== undefined && {
            branchId: filters.branchId,
          }),

          ...(filters.startDate && {
            startDate: filters.startDate,
          }),

          ...(filters.endDate && {
            endDate: filters.endDate,
          }),
        },
      },
    );

    return response.data;
  },
};
