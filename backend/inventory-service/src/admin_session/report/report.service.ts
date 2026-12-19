import {
  Injectable,
  BadRequestException,
  UnauthorizedException,
  ForbiddenException,
  NotFoundException,
  ServiceUnavailableException,
  InternalServerErrorException,
  HttpException,
} from '@nestjs/common';

import axios from 'axios';
import { Prisma } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';

// ======================================================
// 1. CONSTANTS
// ======================================================

const VIETNAM_OFFSET = 7 * 60 * 60 * 1000;

const ONE_DAY = 24 * 60 * 60 * 1000;

// Ngưỡng cảnh báo sắp hết hàng
const LOW_STOCK_THRESHOLD = 5;

// Các loại giao dịch kho
const TRANSACTION_TYPES = [
  {
    code: 'IMPORT',
    label: 'Nhập kho',
  },
  {
    code: 'EXPORT',
    label: 'Xuất kho',
  },
  {
    code: 'TRANSFER_IN',
    label: 'Chuyển vào',
  },
  {
    code: 'TRANSFER_OUT',
    label: 'Chuyển ra',
  },
  {
    code: 'ADJUSTMENT',
    label: 'Điều chỉnh',
  },
];

// ======================================================
// 2. TYPES
// ======================================================

export type StockStatus = 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK';

export interface WarehouseStockDetail {
  inventoryId: number;
  branchId: number;
  quantity: number;
  status: StockStatus;
}

export interface SkuStockDetail {
  inventorySkuId: number;
  sku: string;
  quantity: number;
  status: StockStatus;
  warehouses: WarehouseStockDetail[];
}

interface MyPermissionResponse {
  user_id: string;
  roles: string[];
  employee_branch_id: number | null;
  permissions: string[];
}

interface TransactionStatisticsRow {
  type: string;
  totalTransactions: bigint;
  totalQuantity: bigint;
}

interface DailyTransactionRow {
  date: string;
  type: string;
  totalQuantity: bigint;
}

// ======================================================
// 3. REPORT SERVICE
// ======================================================

@Injectable()
export class ReportService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  // ========================================
  // 1. CHECK PERMISSION & BRANCH SCOPE
  // ========================================

  private async resolveBranchScope(
    accessToken: string,
    requestedBranchId?: number,
  ): Promise<number | undefined> {
    const userServiceUrl = process.env.USER_SERVICE_URL
      ?.replace(/\/+$/, '');

    if (!userServiceUrl) {
      throw new ServiceUnavailableException(
        'Chưa cấu hình địa chỉ User Service.',
      );
    }

    try {
      const headers = {
        Authorization: `Bearer ${accessToken}`,
      };

      // ----------------------------------------
      // 1.1. GET MY PERMISSIONS
      // ----------------------------------------

      const response = await axios.get<MyPermissionResponse>(
        `${userServiceUrl}/api/v1/admin-session/user-service/my-permissions`,
        {
          headers,
          timeout: 10000,
        },
      );

      const user = response.data;

      if (!Array.isArray(user?.roles)) {
        throw new ServiceUnavailableException(
          'Thông tin phân quyền không hợp lệ.',
        );
      }

      let branchId: number | undefined;

      // ----------------------------------------
      // 1.2. ADMIN
      // ----------------------------------------

      if (user.roles.includes('ADMIN')) {
        branchId = requestedBranchId;
      }

      // ----------------------------------------
      // 1.3. MANAGER
      // ----------------------------------------

      else if (user.roles.includes('MANAGER')) {
        const assignedBranchId =
          user.employee_branch_id;

        if (
          typeof assignedBranchId !== 'number' ||
          !Number.isInteger(assignedBranchId) ||
          assignedBranchId <= 0 ||
          assignedBranchId > 2147483647
        ) {
          throw new ForbiddenException(
            'Bạn chưa được phân công chi nhánh hợp lệ.',
          );
        }

        if (
          requestedBranchId !== undefined &&
          requestedBranchId !== assignedBranchId
        ) {
          throw new ForbiddenException(
            'Bạn không có quyền xem báo cáo của chi nhánh khác.',
          );
        }

        branchId = assignedBranchId;
      }

      // ----------------------------------------
      // 1.4. OTHER ROLES
      // ----------------------------------------

      else {
        throw new ForbiddenException(
          'Bạn không có quyền xem báo cáo tồn kho.',
        );
      }

      // ----------------------------------------
      // 1.5. CHECK PERMISSION
      // ----------------------------------------

      const permissionResponse = await axios.post<{
        allowed: boolean;
      }>(
        `${userServiceUrl}/api/v1/admin-session/user-service/check-permission`,
        {
          permission_name: 'inventory-report:read',

          ...(branchId !== undefined && {
            branch_id: branchId,
          }),
        },
        {
          headers,
          timeout: 10000,
        },
      );

      if (permissionResponse.data.allowed !== true) {
        throw new ForbiddenException(
          'Bạn không có quyền xem báo cáo tồn kho.',
        );
      }

      return branchId;

    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }

      if (axios.isAxiosError(error)) {
        if (error.response?.status === 401) {
          throw new UnauthorizedException(
            'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.',
          );
        }

        if (error.response?.status === 403) {
          throw new ForbiddenException(
            'Bạn không có quyền xem báo cáo.',
          );
        }
      }

      throw new ServiceUnavailableException(
        'Không thể xác minh quyền truy cập từ User Service.',
      );
    }
  }

  // ========================================
  // 2. CONVERT BIGINT TO NUMBER
  // ========================================

  private toNumber(value: bigint): number {
    const result = Number(value);

    if (!Number.isSafeInteger(result)) {
      throw new InternalServerErrorException(
        'Giá trị thống kê vượt quá giới hạn số nguyên an toàn.',
      );
    }

    return result;
  }

  // ========================================
  // 3. PARSE DATE
  // ========================================

  private getStockStatus(quantity: number): StockStatus {
    if (quantity <= 0) return 'OUT_OF_STOCK';
    if (quantity <= LOW_STOCK_THRESHOLD) return 'LOW_STOCK';
    return 'IN_STOCK';
  }

  private parseDate(value: string): Date {
    const date = new Date(`${value}T00:00:00.000Z`);

    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
      Number.isNaN(date.getTime()) ||
      date.toISOString().slice(0, 10) !== value
    ) {
      throw new BadRequestException(
        'Ngày báo cáo không hợp lệ.',
      );
    }

    return new Date(
      date.getTime() - VIETNAM_OFFSET,
    );
  }

  // ========================================
  // 4. GET DATE RANGE
  // ========================================

  private getDateRange(
    startDate?: string,
    endDate?: string,
  ) {
    const vietnamNow = new Date(
      Date.now() + VIETNAM_OFFSET,
    );

    const today = vietnamNow
      .toISOString()
      .slice(0, 10);

    const firstDayOfMonth =
      `${today.slice(0, 7)}-01`;

    if (
      (startDate && !endDate) ||
      (!startDate && endDate)
    ) {
      throw new BadRequestException(
        'Vui lòng cung cấp cả ngày bắt đầu và ngày kết thúc.',
      );
    }

    const from = startDate ?? firstDayOfMonth;
    const to = endDate ?? today;

    const start = this.parseDate(from);

    const end = new Date(
      this.parseDate(to).getTime() + ONE_DAY,
    );

    if (start >= end) {
      throw new BadRequestException(
        'Ngày bắt đầu không được lớn hơn ngày kết thúc.',
      );
    }

    const numberOfDays =
      (end.getTime() - start.getTime()) / ONE_DAY;

    if (numberOfDays > 366) {
      throw new BadRequestException(
        'Khoảng thời gian báo cáo không được vượt quá 366 ngày.',
      );
    }

    return {
      from,
      to,
      start,
      end,
      numberOfDays,
    };
  }

  // ========================================
  // 5. GET INVENTORY REPORT
  // ========================================

  async getReport(
    accessToken: string,
    requestedBranchId?: number,
    startDate?: string,
    endDate?: string,
  ) {
    try {
      // ========================================
      // 5.1. CHECK PERMISSION
      // ========================================

      const branchId = await this.resolveBranchScope(
        accessToken,
        requestedBranchId,
      );

      // ========================================
      // 5.2. PREPARE DATE RANGE
      // ========================================

      const range = this.getDateRange(
        startDate,
        endDate,
      );

      // ========================================
      // 5.3. BUILD INVENTORY FILTER
      // ========================================

      const inventoryWhere: Prisma.InventoryWhereInput = {
        ...(branchId !== undefined && {
          inventory_branch_id: branchId,
        }),
      };

      const stockWhere: Prisma.InventoryStockWhereInput = {
        inventory: {
          is: inventoryWhere,
        },
      };

      // Điều kiện dành cho Raw SQL
      const branchCondition =
        branchId !== undefined
          ? Prisma.sql`
              AND i.inventory_branch_id = ${branchId}
            `
          : Prisma.empty;

      const transactionFilter = Prisma.sql`
        t.inventory_transaction_created_at >=
          CAST(${range.start.toISOString()} AS timestamp)

        AND t.inventory_transaction_created_at <
          CAST(${range.end.toISOString()} AS timestamp)

        ${branchCondition}
      `;

      // ========================================
      // 5.4. GET STATISTICS
      // ========================================

      const [
        inventories,
        stockRows,
        transactionStatistics,
        dailyStatistics,
      ] = await this.prisma.$transaction([

        // ----------------------------------------
        // A. INVENTORY LIST
        // ----------------------------------------

        this.prisma.inventory.findMany({
          where: inventoryWhere,

          select: {
            inventory_id: true,
            inventory_branch_id: true,
          },

          orderBy: {
            inventory_id: 'asc',
          },
        }),

        // ----------------------------------------
        // B. CURRENT STOCK DETAILS
        // ----------------------------------------
        // Chỉ lấy các bản ghi tồn kho trong phạm vi đã phân quyền.
        // Giữ mã SKU và số lượng theo từng kho để tổng hợp bên dưới.
        // Không lọc theo ngày vì đây là tồn kho hiện tại.

        this.prisma.inventoryStock.findMany({
          where: stockWhere,

          select: {
            inventory_id: true,
            inventory_sku_id: true,
            inventory_stock_quantity: true,
            sku: {
              select: {
                inventory_sku_code: true,
              },
            },
            inventory: {
              select: {
                inventory_branch_id: true,
              },
            },
          },

          orderBy: [
            { inventory_sku_id: 'asc' },
            { inventory_id: 'asc' },
          ],
        }),

        // ----------------------------------------
        // C. TRANSACTION STATISTICS
        // ----------------------------------------
        //
        // Đếm số phiếu giao dịch.
        // Tính tổng số lượng sản phẩm theo loại.
        //
        // COUNT DISTINCT tránh đếm trùng phiếu
        // khi một phiếu có nhiều TransactionItem.

        this.prisma.$queryRaw<TransactionStatisticsRow[]>`
          SELECT

            tt.inventory_transaction_type_code
              AS "type",

            COUNT(
              DISTINCT t.inventory_transaction_id
            )::bigint AS "totalTransactions",

            COALESCE(
              SUM(
                item.inventory_transaction_item_quantity
              ),
              0
            )::bigint AS "totalQuantity"

          FROM inventory_transaction AS t

          INNER JOIN inventory AS i

            ON t.inventory_id = i.inventory_id

          INNER JOIN inventory_transaction_type AS tt

            ON t.inventory_transaction_type_id =
               tt.inventory_transaction_type_id

          LEFT JOIN inventory_transaction_item AS item

            ON item.inventory_transaction_id =
               t.inventory_transaction_id

          WHERE ${transactionFilter}

          GROUP BY
            tt.inventory_transaction_type_code

          ORDER BY
            tt.inventory_transaction_type_code ASC
        `,

        // ----------------------------------------
        // D. DAILY TRANSACTION STATISTICS
        // ----------------------------------------
        //
        // Thống kê số lượng nhập, xuất,
        // chuyển vào, chuyển ra theo ngày.

        this.prisma.$queryRaw<DailyTransactionRow[]>`
          SELECT

            TO_CHAR(
              t.inventory_transaction_created_at
                + INTERVAL '7 hours',
              'YYYY-MM-DD'
            ) AS "date",

            tt.inventory_transaction_type_code
              AS "type",

            COALESCE(
              SUM(
                item.inventory_transaction_item_quantity
              ),
              0
            )::bigint AS "totalQuantity"

          FROM inventory_transaction AS t

          INNER JOIN inventory AS i

            ON t.inventory_id = i.inventory_id

          INNER JOIN inventory_transaction_type AS tt

            ON t.inventory_transaction_type_id =
               tt.inventory_transaction_type_id

          LEFT JOIN inventory_transaction_item AS item

            ON item.inventory_transaction_id =
               t.inventory_transaction_id

          WHERE ${transactionFilter}

          GROUP BY 1, 2

          ORDER BY 1 ASC, 2 ASC
        `,

      ], {
        isolationLevel:
          Prisma.TransactionIsolationLevel.RepeatableRead,
      });

      // ========================================
      // 5.5. CHECK INVENTORY EXISTS
      // ========================================

      if (
        branchId !== undefined &&
        inventories.length === 0
      ) {
        throw new NotFoundException(
          'Chi nhánh chưa có kho hàng.',
        );
      }

      // ========================================
      // 5.6. NORMALIZE STOCK STATISTICS & SKU DETAILS
      // ========================================

      const skuMap = new Map<number, SkuStockDetail>();

      for (const row of stockRows) {
        const quantity = row.inventory_stock_quantity;
        let detail = skuMap.get(row.inventory_sku_id);

        if (!detail) {
          detail = {
            inventorySkuId: row.inventory_sku_id,
            sku: row.sku.inventory_sku_code,
            quantity: 0,
            status: 'OUT_OF_STOCK',
            warehouses: [],
          };
          skuMap.set(row.inventory_sku_id, detail);
        }

        detail.quantity += quantity;

        if (!Number.isSafeInteger(detail.quantity)) {
          throw new InternalServerErrorException(
            'Số lượng tồn SKU vượt quá giới hạn số nguyên an toàn.',
          );
        }

        detail.warehouses.push({
          inventoryId: row.inventory_id,
          branchId: row.inventory.inventory_branch_id,
          quantity,
          status: this.getStockStatus(quantity),
        });
      }

      const stockDetails = Array.from(skuMap.values());

      let totalStockQuantity = 0;
      let inStockSkus = 0;
      let normalStockSkus = 0;
      let lowStockSkus = 0;
      let outOfStockSkus = 0;

      for (const item of stockDetails) {
        item.status = this.getStockStatus(item.quantity);
        totalStockQuantity += item.quantity;

        if (item.status === 'OUT_OF_STOCK') {
          outOfStockSkus++;
        } else if (item.status === 'LOW_STOCK') {
          lowStockSkus++;
          inStockSkus++;
        } else {
          normalStockSkus++;
          inStockSkus++;
        }
      }

      if (!Number.isSafeInteger(totalStockQuantity)) {
        throw new InternalServerErrorException(
          'Tổng tồn kho vượt quá giới hạn số nguyên an toàn.',
        );
      }

      const totalSkus = stockDetails.length;

      // SKU hết hàng, sắp hết hàng được ưu tiên lên đầu danh sách.
      const statusPriority: Record<StockStatus, number> = {
        OUT_OF_STOCK: 0,
        LOW_STOCK: 1,
        IN_STOCK: 2,
      };

      stockDetails.sort((a, b) =>
        statusPriority[a.status] - statusPriority[b.status] ||
        a.quantity - b.quantity ||
        a.sku.localeCompare(b.sku),
      );

      // ========================================
      // 5.7. STOCK STATUS DISTRIBUTION
      // ========================================

      const stockStatusDistribution = [
        {
          status: 'IN_STOCK',
          label: 'Còn hàng bình thường',
          total: normalStockSkus,
        },
        {
          status: 'LOW_STOCK',
          label: 'Sắp hết hàng',
          total: lowStockSkus,
        },
        {
          status: 'OUT_OF_STOCK',
          label: 'Hết hàng',
          total: outOfStockSkus,
        },
      ];

      // ========================================
      // 5.8. NORMALIZE TRANSACTION STATISTICS
      // ========================================

      const transactionMap = new Map(
        transactionStatistics.map(item => [
          item.type,
          item,
        ]),
      );

      const transactionDistribution =
        TRANSACTION_TYPES.map(type => {
          const statistics =
            transactionMap.get(type.code);

          return {
            type: type.code,

            label: type.label,

            totalTransactions: this.toNumber(
              statistics?.totalTransactions ?? BigInt(0),
            ),

            totalQuantity: this.toNumber(
              statistics?.totalQuantity ?? BigInt(0),
            ),
          };
        });

      // Hàm lấy số lượng theo loại giao dịch
      const getTransactionQuantity = (
        type: string,
      ): number => {
        return this.toNumber(
          transactionMap.get(type)?.totalQuantity
            ?? BigInt(0),
        );
      };

      const totalImportQuantity =
        getTransactionQuantity('IMPORT');

      const totalExportQuantity =
        getTransactionQuantity('EXPORT');

      const totalTransferInQuantity =
        getTransactionQuantity('TRANSFER_IN');

      const totalTransferOutQuantity =
        getTransactionQuantity('TRANSFER_OUT');

      const totalAdjustmentQuantity =
        getTransactionQuantity('ADJUSTMENT');

      const totalTransactions =
        transactionDistribution.reduce(
          (total, item) =>
            total + item.totalTransactions,
          0,
        );

      // ========================================
      // 5.9. NORMALIZE DAILY STATISTICS
      // ========================================

      const dailyMap = new Map(
        dailyStatistics.map(item => [
          `${item.date}:${item.type}`,
          this.toNumber(item.totalQuantity),
        ]),
      );

      const dailyGrowth = Array.from(
        { length: range.numberOfDays },
        (_, index) => {

          const date = new Date(
            range.start.getTime() +
            VIETNAM_OFFSET +
            index * ONE_DAY,
          )
            .toISOString()
            .slice(0, 10);

          return {
            date,

            importQuantity:
              dailyMap.get(`${date}:IMPORT`) ?? 0,

            exportQuantity:
              dailyMap.get(`${date}:EXPORT`) ?? 0,

            transferInQuantity:
              dailyMap.get(`${date}:TRANSFER_IN`) ?? 0,

            transferOutQuantity:
              dailyMap.get(`${date}:TRANSFER_OUT`) ?? 0,

            adjustmentQuantity:
              dailyMap.get(`${date}:ADJUSTMENT`) ?? 0,
          };
        },
      );

      // ========================================
      // 5.10. RETURN RESPONSE
      // ========================================

      const generatedAt = new Date().toISOString();

      return {
        success: true,

        message:
          'Lấy báo cáo Inventory Service thành công.',

        data: {
          filters: {
            scope:
              branchId === undefined
                ? 'ALL'
                : 'BRANCH',

            branchId: branchId ?? null,

            startDate: range.from,

            endDate: range.to,

            lowStockThreshold:
              LOW_STOCK_THRESHOLD,
          },

          summary: {
            totalInventories: inventories.length,

            totalStockQuantity,

            totalSkus,

            inStockSkus,

            normalStockSkus,

            lowStockSkus,

            outOfStockSkus,

            totalTransactions,

            totalImportQuantity,

            totalExportQuantity,

            totalTransferInQuantity,

            totalTransferOutQuantity,

            totalAdjustmentQuantity,
          },

          charts: {
            stockStatusDistribution,

            transactionDistribution,

            dailyGrowth,
          },

          stockDetails,

          generatedAt,
        },
      };

    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }

      console.error(
        '[INVENTORY REPORT ERROR]',
        error,
      );

      throw new InternalServerErrorException(
        'Không thể lấy dữ liệu báo cáo Inventory Service.',
      );
    }
  }
}
