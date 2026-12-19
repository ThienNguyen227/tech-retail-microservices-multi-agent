import { adminAxios } from "../../admin-axios";

// CALL DIRECT API
// const INVENTORY_SERVICE_URL = "http://localhost:3006/api/v1/admin-session/inventory-service";

// CALL THROUGH API GATEWAY (NGINX)
const INVENTORY_SERVICE_URL = "http://localhost/api/v1/admin-session/inventory-service";

export interface InventorySku {
  inventory_sku_id: number;
  inventory_sku_code: string;
}

export interface InventoryStock {
  inventory_id: number;
  inventory_sku_id: number;
  inventory_stock_quantity: number;
  sku: InventorySku;
}

export interface InventoryReference {
  inventory_id: number;
  inventory_branch_id: number;
}

export interface Inventory extends InventoryReference {
  inventory_created_at: string;
  inventory_updated_at: string;
  stocks: InventoryStock[];
  total_skus: number;
  total_stock_quantity: number;
}

export type SerialStatus = "AVAILABLE" | "RESERVED" | "CANCELLED" | "SOLD" | "EXPORTED";
export type TransactionType = "IMPORT" | "EXPORT" | "TRANSFER_IN" | "TRANSFER_OUT" | "ADJUSTMENT";

export interface InventorySerial {
  inventory_sku_serial_id: number;
  inventory_sku_serial_number: string;
  inventory_sku_serial_status_id: number;
  inventory_sku_id: number;
  inventory_id: number;
  sku: InventorySku;
  inventory: InventoryReference;
  status: {
    inventory_sku_serial_status_id: number;
    inventory_sku_serial_status_code: SerialStatus;
    inventory_sku_serial_status_name: string;
  };
}

export interface InventoryTransactionItem {
  inventory_sku_id: number;
  inventory_transaction_id: number;
  inventory_transaction_item_quantity: number;
  inventory_transaction_item_before: number;
  inventory_transaction_item_after: number;
  sku: InventorySku;
}

export interface InventoryTransaction {
  inventory_transaction_id: number;
  inventory_transaction_from: string | null;
  inventory_transaction_to: string | null;
  inventory_transaction_created_at: string;
  inventory_transaction_updated_at: string;
  inventory_transaction_type_id: number;
  inventory_id: number;
  inventory: InventoryReference;
  type: {
    inventory_transaction_type_id: number;
    inventory_transaction_type_code: TransactionType;
    inventory_transaction_type_name: string;
  };
  items: InventoryTransactionItem[];
}

export interface InventoryListResponse<T> {
  success: boolean;
  message: string;
  total: number;
  data: T[];
}

// ======================================================
// WAREHOUSE INTERFACES
// ======================================================

export interface WarehouseSerial {
  inventory_sku_serial_id: number;
  inventory_sku_serial_number: string;
  inventory_sku_serial_status_id: number;
  inventory_id: number;
  inventory_sku_id: number;

  status: {
    inventory_sku_serial_status_id: number;
    inventory_sku_serial_status_code: SerialStatus;
    inventory_sku_serial_status_name: string;
  };
}

export interface WarehouseSerialStatistics {
  total: number;
  available: number;
  reserved: number;
  cancelled: number;
  sold: number;
}

export interface WarehouseStock {
  inventory_id: number;
  inventory_branch_id: number;

  inventory_sku_id: number;
  inventory_sku_code: string;

  inventory_stock_quantity: number;

  serial_statistics: WarehouseSerialStatistics;

  serials: WarehouseSerial[];
}

// ======================================================
// WAREHOUSE CREATE SKU INTERFACES
// ======================================================

export interface CreateWarehouseSkuRequest {
  sku: string;
}

export interface CreateWarehouseSkuResponse {
  success: boolean;
  message: string;
  data: WarehouseStock;
}

// ======================================================
// WAREHOUSE BULK CREATE SKU INTERFACES
// ======================================================

export interface CreateWarehouseSkusRequest {
  skus: string[];
}

export interface WarehouseSkippedSku {
  sku: string;
  reason: string;
}

export interface CreateWarehouseSkusResult {
  total_requested: number;
  total_created: number;
  total_skipped: number;

  created_skus: string[];

  created_stocks: WarehouseStock[];

  skipped_skus: WarehouseSkippedSku[];
}

export interface CreateWarehouseSkusResponse {
  success: boolean;
  message: string;

  data: CreateWarehouseSkusResult;
}

// ======================================================
// WAREHOUSE UPDATE SKU INTERFACES
// ======================================================

export interface UpdateWarehouseSkuRequest {
  sku: string;
}

export interface UpdateWarehouseSkuResult
  extends WarehouseStock {
  old_inventory_sku_id: number;
  old_inventory_sku_code: string;
}

export interface UpdateWarehouseSkuResponse {
  success: boolean;
  message: string;
  data: UpdateWarehouseSkuResult;
}

// ======================================================
// WAREHOUSE CREATE SERIALS INTERFACES
// ======================================================

export interface CreateWarehouseSerialsRequest {
  serialNumbers: string[];
  source?: string;
}

export interface WarehouseSkippedSerial {
  serial_number: string;
  reason: string;
}

export interface CreateWarehouseSerialsResult {
  inventory_id: number;
  inventory_branch_id: number;

  inventory_sku_id: number;
  inventory_sku_code: string;

  total_requested: number;
  total_created: number;
  total_skipped: number;

  inventory_stock_quantity_before: number;
  inventory_stock_quantity_after: number;

  inventory_transaction_id: number | null;

  created_serials: WarehouseSerial[];

  skipped_serials: WarehouseSkippedSerial[];
}

export interface CreateWarehouseSerialsResponse {
  success: boolean;
  message: string;
  data: CreateWarehouseSerialsResult;
}

// ======================================================
// WAREHOUSE UPDATE SERIAL INTERFACES
// ======================================================

export interface UpdateWarehouseSerialRequest {
  serialNumber?: string;
  status?: "AVAILABLE" | "CANCELLED";
}

export interface UpdateWarehouseSerialResult {
  inventory_id: number;
  inventory_branch_id: number;

  inventory_sku_id: number;
  inventory_sku_code: string;

  old_serial_number: string;
  new_serial_number: string;

  old_status: SerialStatus;
  new_status: SerialStatus;

  quantity_change: number;

  inventory_stock_quantity_before: number;
  inventory_stock_quantity_after: number;

  inventory_transaction_id: number | null;

  serial: WarehouseSerial;
}

export interface UpdateWarehouseSerialResponse {
  success: boolean;
  message: string;
  data: UpdateWarehouseSerialResult;
}

// ======================================================
// WAREHOUSE EXPORT INVENTORY INTERFACES
// ======================================================

export type WarehouseExportType =
  | "TRANSFER"
  | "EXPORT";

export type ExportWarehouseInventoryRequest =
  | {
      type: "TRANSFER";
      destinationBranchId: number;
      destination?: never;
      serialIds: number[];
    }
  | {
      type: "EXPORT";
      destination: string;
      destinationBranchId?: never;
      serialIds: number[];
    };

export interface WarehouseExportSource
  extends InventoryReference {
  name: string;
}

export interface WarehouseExportDestination {
  inventory_id: number | null;
  inventory_branch_id: number | null;
  name: string;
}

export interface WarehouseExportItem {
  inventory_sku_id: number;
  inventory_sku_code: string;

  quantity: number;

  source_quantity_before: number;
  source_quantity_after: number;

  destination_quantity_before: number | null;
  destination_quantity_after: number | null;

  serial_ids: number[];
  serial_numbers: string[];
}

export interface ExportWarehouseInventoryResult {
  type: WarehouseExportType;

  source: WarehouseExportSource;
  destination: WarehouseExportDestination;

  total_skus: number;
  total_serials: number;
  total_quantity: number;

  source_transaction_id: number;
  destination_transaction_id: number | null;

  items: WarehouseExportItem[];
}

export interface ExportWarehouseInventoryResponse {
  success: boolean;
  message: string;
  data: ExportWarehouseInventoryResult;
}

export interface WarehouseReference extends InventoryReference {
  warehouse_name: string;
}

// Temporary type aliases for the existing warehouse pages.
export type Warehouse1Serial = WarehouseSerial;
export type Warehouse1SerialStatistics = WarehouseSerialStatistics;
export type Warehouse1Stock = WarehouseStock;
export type CreateWarehouse1SkuRequest = CreateWarehouseSkuRequest;
export type CreateWarehouse1SkuResponse = CreateWarehouseSkuResponse;
export type CreateWarehouse1SkusRequest = CreateWarehouseSkusRequest;
export type Warehouse1SkippedSku = WarehouseSkippedSku;
export type CreateWarehouse1SkusResult = CreateWarehouseSkusResult;
export type CreateWarehouse1SkusResponse = CreateWarehouseSkusResponse;
export type UpdateWarehouse1SkuRequest = UpdateWarehouseSkuRequest;
export type UpdateWarehouse1SkuResult = UpdateWarehouseSkuResult;
export type UpdateWarehouse1SkuResponse = UpdateWarehouseSkuResponse;
export type CreateWarehouse1SerialsRequest = CreateWarehouseSerialsRequest;
export type Warehouse1SkippedSerial = WarehouseSkippedSerial;
export type CreateWarehouse1SerialsResult = CreateWarehouseSerialsResult;
export type CreateWarehouse1SerialsResponse = CreateWarehouseSerialsResponse;
export type UpdateWarehouse1SerialRequest = UpdateWarehouseSerialRequest;
export type UpdateWarehouse1SerialResult = UpdateWarehouseSerialResult;
export type UpdateWarehouse1SerialResponse = UpdateWarehouseSerialResponse;
export type Warehouse1ExportType = WarehouseExportType;
export type ExportWarehouse1InventoryRequest = ExportWarehouseInventoryRequest;
export type Warehouse1ExportSource = WarehouseExportSource;
export type Warehouse1ExportDestination = WarehouseExportDestination;
export type Warehouse1ExportItem = WarehouseExportItem;
export type ExportWarehouse1InventoryResult = ExportWarehouseInventoryResult;
export type ExportWarehouse1InventoryResponse = ExportWarehouseInventoryResponse;

// ======================================================
// CENTRAL WAREHOUSE INTERFACES
// Cùng cấu trúc request/response với Kho 1.
// ======================================================

export type CentralWarehouseSerial = WarehouseSerial;
export type CentralWarehouseSerialStatistics = WarehouseSerialStatistics;
export type CentralWarehouseStock = WarehouseStock;
export type CreateCentralWarehouseSkusRequest = CreateWarehouseSkusRequest;
export type CentralWarehouseSkippedSku = WarehouseSkippedSku;
export type CreateCentralWarehouseSkusResult = CreateWarehouseSkusResult;
export type CreateCentralWarehouseSkusResponse = CreateWarehouseSkusResponse;
export type UpdateCentralWarehouseSkuRequest = UpdateWarehouseSkuRequest;
export type UpdateCentralWarehouseSkuResult = UpdateWarehouseSkuResult;
export type UpdateCentralWarehouseSkuResponse = UpdateWarehouseSkuResponse;
export type CreateCentralWarehouseSerialsRequest = CreateWarehouseSerialsRequest;
export type CentralWarehouseSkippedSerial = WarehouseSkippedSerial;
export type CreateCentralWarehouseSerialsResult = CreateWarehouseSerialsResult;
export type CreateCentralWarehouseSerialsResponse = CreateWarehouseSerialsResponse;
export type UpdateCentralWarehouseSerialRequest = UpdateWarehouseSerialRequest;
export type UpdateCentralWarehouseSerialResult = UpdateWarehouseSerialResult;
export type UpdateCentralWarehouseSerialResponse = UpdateWarehouseSerialResponse;
export type CentralWarehouseExportType = WarehouseExportType;
export type ExportCentralWarehouseInventoryRequest = ExportWarehouseInventoryRequest;
export type CentralWarehouseExportSource = WarehouseExportSource;
export type CentralWarehouseExportDestination = WarehouseExportDestination;
export type CentralWarehouseExportItem = WarehouseExportItem;
export type ExportCentralWarehouseInventoryResult = ExportWarehouseInventoryResult;
export type ExportCentralWarehouseInventoryResponse = ExportWarehouseInventoryResponse;

export const adminInventoryService = {
  // ======================================================
  // 1. (GET) INVENTORY-LIST
  // ======================================================

  async getInventoryList(
    search?: string,
    branchId?: number,
    signal?: AbortSignal,
  ) {
    const response = await adminAxios.get<
      InventoryListResponse<Inventory>
    >(
      `${INVENTORY_SERVICE_URL}/inventory-list`,
      {
        params: {
          search: search?.trim() || undefined,
          branchId,
        },
        signal,
      },
    );

    return response.data;
  },

  // ======================================================
  // 2. (GET) INVENTORY-SERIAL-LIST
  // ======================================================

  async getInventorySerialList(
    search?: string,
    branchId?: number,
    inventoryId?: number,
    sku?: string,
    status?: SerialStatus,
    signal?: AbortSignal,
  ) {
    const response = await adminAxios.get<
      InventoryListResponse<InventorySerial>
    >(
      `${INVENTORY_SERVICE_URL}/inventory-serial-list`,
      {
        params: {
          search: search?.trim() || undefined,
          branchId,
          inventoryId,
          sku: sku?.trim() || undefined,
          status,
        },
        signal,
      },
    );

    return response.data;
  },

  // ======================================================
  // 3. (GET) INVENTORY-TRANSACTION-LIST
  // ======================================================

  async getInventoryTransactionList(
    search?: string,
    branchId?: number,
    inventoryId?: number,
    transactionType?: TransactionType,
    signal?: AbortSignal,
  ) {
    const response = await adminAxios.get<
      InventoryListResponse<InventoryTransaction>
    >(
      `${INVENTORY_SERVICE_URL}/inventory-transaction-list`,
      {
        params: {
          search: search?.trim() || undefined,
          branchId,
          inventoryId,
          transactionType,
        },
        signal,
      },
    );

    return response.data;
  },

  // ======================================================
  // 4. (GET) ACCESSIBLE WAREHOUSES
  // ======================================================

  async getWarehouses(signal?: AbortSignal) {
    const response = await adminAxios.get<InventoryListResponse<WarehouseReference>>(
      `${INVENTORY_SERVICE_URL}/warehouses`,
      { signal },
    );

    return response.data;
  },

  // ======================================================
  // 5. (GET) WAREHOUSE INVENTORY-LIST
  // ======================================================

  async getWarehouseInventoryList(
    inventoryId: number,
    search?: string,
    signal?: AbortSignal,
  ) {
    const response = await adminAxios.get<
      InventoryListResponse<WarehouseStock>
    >(
      `${INVENTORY_SERVICE_URL}/warehouses/${inventoryId}/inventory-list`,
      {
        params: {
          search: search?.trim() || undefined,
        },
        signal,
      },
    );

    return response.data;
  },

  // ======================================================
  // 6. (POST) WAREHOUSE CREATE MULTIPLE INVENTORY SKUS
  // ======================================================

  async createWarehouseSkus(
    inventoryId: number,
    data: CreateWarehouseSkusRequest,
    signal?: AbortSignal,
  ) {
    const response = await adminAxios.post<
      CreateWarehouseSkusResponse
    >(
      `${INVENTORY_SERVICE_URL}/warehouses/${inventoryId}/inventory-skus`,
      {
        skus: data.skus.map((sku) => sku.trim()),
      },
      {
        signal,
      },
    );

    return response.data;
  },

  // ======================================================
  // 7. (PATCH) WAREHOUSE UPDATE INVENTORY SKU
  // ======================================================

  async updateWarehouseSku(
    inventoryId: number,
    skuId: number,
    data: UpdateWarehouseSkuRequest,
    signal?: AbortSignal,
  ) {
    const response = await adminAxios.patch<
      UpdateWarehouseSkuResponse
    >(
      `${INVENTORY_SERVICE_URL}/warehouses/${inventoryId}/inventory-skus/${skuId}`,
      {
        sku: data.sku.trim(),
      },
      {
        signal,
      },
    );

    return response.data;
  },

  // ======================================================
  // 8. (POST) WAREHOUSE CREATE MULTIPLE INVENTORY SERIALS
  // ======================================================
  async createWarehouseSerials(
    inventoryId: number,
    skuId: number,
    data: CreateWarehouseSerialsRequest,
    signal?: AbortSignal,
  ) {
    const response = await adminAxios.post<
      CreateWarehouseSerialsResponse
    >(
      `${INVENTORY_SERVICE_URL}/warehouses/${inventoryId}/inventory-skus/${skuId}/serials`,
      {
        serialNumbers: data.serialNumbers.map(
          (serial) => serial.trim(),
        ),

        source: data.source?.trim() || undefined,
      },
      {
        signal,
      },
    );

    return response.data;
  },

  // ======================================================
  // 9. (PATCH) WAREHOUSE UPDATE INVENTORY SERIAL
  // ======================================================

  async updateWarehouseSerial(
    inventoryId: number,
    serialId: number,
    data: UpdateWarehouseSerialRequest,
    signal?: AbortSignal,
  ) {
    const response = await adminAxios.patch<
      UpdateWarehouseSerialResponse
    >(
      `${INVENTORY_SERVICE_URL}/warehouses/${inventoryId}/inventory-serials/${serialId}`,
      {
        serialNumber: data.serialNumber?.trim(),
        status: data.status,
      },
      {
        signal,
      },
    );

    return response.data;
  },

  // ======================================================
  // 10. (POST) WAREHOUSE EXPORT INVENTORY
  // ======================================================

  async exportWarehouseInventory(
    inventoryId: number,
    data: ExportWarehouseInventoryRequest,
    signal?: AbortSignal,
  ) {
    const payload: ExportWarehouseInventoryRequest =
      data.type === "TRANSFER"
        ? {
            type: "TRANSFER",
            destinationBranchId: data.destinationBranchId,
            serialIds: data.serialIds,
          }
        : {
            type: "EXPORT",
            destination: data.destination.trim(),
            serialIds: data.serialIds,
          };

    const response = await adminAxios.post<
      ExportWarehouseInventoryResponse
    >(
      `${INVENTORY_SERVICE_URL}/warehouses/${inventoryId}/export`,
      payload,
      {
        signal,
      },
    );

    return response.data;
  },

  // ======================================================
  // TEMPORARY COMPATIBILITY FOR OLD PAGES
  // Remove after migrating to [inventoryId]/page.tsx.
  // ======================================================

  getWarehouse1InventoryList(search?: string, signal?: AbortSignal) {
    return adminInventoryService.getWarehouseInventoryList(1, search, signal);
  },

  createWarehouse1Skus(data: CreateWarehouseSkusRequest, signal?: AbortSignal) {
    return adminInventoryService.createWarehouseSkus(1, data, signal);
  },

  updateWarehouse1Sku(skuId: number, data: UpdateWarehouseSkuRequest, signal?: AbortSignal) {
    return adminInventoryService.updateWarehouseSku(1, skuId, data, signal);
  },

  createWarehouse1Serials(skuId: number, data: CreateWarehouseSerialsRequest, signal?: AbortSignal) {
    return adminInventoryService.createWarehouseSerials(1, skuId, data, signal);
  },

  updateWarehouse1Serial(serialId: number, data: UpdateWarehouseSerialRequest, signal?: AbortSignal) {
    return adminInventoryService.updateWarehouseSerial(1, serialId, data, signal);
  },

  exportWarehouse1Inventory(data: ExportWarehouseInventoryRequest, signal?: AbortSignal) {
    return adminInventoryService.exportWarehouseInventory(1, data, signal);
  },

  getCentralWarehouseInventoryList(search?: string, signal?: AbortSignal) {
    return adminInventoryService.getWarehouseInventoryList(10, search, signal);
  },

  createCentralWarehouseSkus(data: CreateWarehouseSkusRequest, signal?: AbortSignal) {
    return adminInventoryService.createWarehouseSkus(10, data, signal);
  },

  updateCentralWarehouseSku(skuId: number, data: UpdateWarehouseSkuRequest, signal?: AbortSignal) {
    return adminInventoryService.updateWarehouseSku(10, skuId, data, signal);
  },

  createCentralWarehouseSerials(skuId: number, data: CreateWarehouseSerialsRequest, signal?: AbortSignal) {
    return adminInventoryService.createWarehouseSerials(10, skuId, data, signal);
  },

  updateCentralWarehouseSerial(serialId: number, data: UpdateWarehouseSerialRequest, signal?: AbortSignal) {
    return adminInventoryService.updateWarehouseSerial(10, serialId, data, signal);
  },

  exportCentralWarehouseInventory(data: ExportWarehouseInventoryRequest, signal?: AbortSignal) {
    return adminInventoryService.exportWarehouseInventory(10, data, signal);
  },
};
