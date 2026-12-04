import {
  Injectable,
  InternalServerErrorException,
  UnauthorizedException,
  ForbiddenException,
  ServiceUnavailableException,
  HttpException,
} from '@nestjs/common';

import axios from 'axios';
import { Prisma } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';

// ======================================================
// 1. CONSTANTS
// ======================================================

const LOW_STOCK_THRESHOLD = 5;

const LOW_STOCK_LIMIT = 20;

const VIETNAM_OFFSET = 7 * 60 * 60 * 1000;

// ======================================================
// 2. DASHBOARD RESPONSE TYPES
// ======================================================

export interface InventoryDashboardSummary {
  totalWarehouses: number;
  totalSkus: number;
  totalStockQuantity: number;
  availableSerials: number;
  reservedSerials: number;
  outOfStockSkus: number;
}

export interface SerialStatusDistribution {
  status: string;
  label: string;
  total: number;
}

export interface StockMovement {
  year: number;
  month: number;
  label: string;
  importQuantity: number;
  exportQuantity: number;
}

export interface BranchStockDistribution {
  inventoryId: number;
  branchId: number;
  branchName: string;
  total: number;
}

export interface LowStockItem {
  inventoryId: number;
  branchId: number;
  inventorySkuId: number;
  sku: string;
  quantity: number;
  status: 'OUT_OF_STOCK' | 'LOW_STOCK';
}

export interface InventoryDashboardResponse {
  success: boolean;
  message: string;

  data: {
    summary: InventoryDashboardSummary;

    charts: {
      serialStatusDistribution: SerialStatusDistribution[];
      stockMovement: StockMovement[];
      branchStockDistribution: BranchStockDistribution[];
    };

    alerts: {
      lowStock: {
        threshold: number;
        total: number;
        items: LowStockItem[];
      };
    };

    generatedAt: string;
  };
}

// ======================================================
// 3. RAW QUERY TYPES
// ======================================================

interface SkuStatisticsRow {
  totalSkus: bigint;
  outOfStockSkus: bigint;
}

interface StockMovementRow {
  monthKey: string;
  type: string;
  total: bigint;
}

// ======================================================
// 4. DASHBOARD SERVICE
// ======================================================

@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  // ========================================
  // 1. CHECK PERMISSION
  // ========================================

  private async checkPermission(
    accessToken: string,
  ): Promise<void> {

    const userServiceUrl = process.env.USER_SERVICE_URL
      ?.replace(/\/+$/, '');

    if (!userServiceUrl) {
      throw new ServiceUnavailableException(
        'Chưa cấu hình địa chỉ User Service.',
      );
    }

    let allowed: boolean;

    try {
      const response = await axios.post<{ allowed: boolean }>(
        `${userServiceUrl}/api/v1/admin-session/user-service/check-permission`,
        {
          permission_name: 'inventory-dashboard:read',
        },
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },

          timeout: 10000,
        },
      );

      allowed = response.data.allowed;

    } catch (error) {
      if (axios.isAxiosError(error)) {
        if (error.response?.status === 401) {
          throw new UnauthorizedException(
            'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.',
          );
        }

        if (error.response?.status === 403) {
          throw new ForbiddenException(
            'Bạn không có quyền kiểm tra quyền truy cập.',
          );
        }
      }

      throw new ServiceUnavailableException(
        'Không thể xác minh quyền truy cập từ User Service.',
      );
    }

    if (allowed !== true) {
      throw new ForbiddenException(
        'Bạn không có quyền xem thống kê tồn kho.',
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
  // 3. GET MONTHLY RANGES
  // ========================================

  private getMonthlyRanges(
    now: Date,
    numberOfMonths = 12,
  ) {

    const vietnamNow = new Date(
      now.getTime() + VIETNAM_OFFSET,
    );

    const currentYear = vietnamNow.getUTCFullYear();

    const currentMonth = vietnamNow.getUTCMonth();

    return Array.from(
      { length: numberOfMonths },
      (_, index) => {

        const monthOffset =
          currentMonth - (numberOfMonths - 1) + index;

        const localMonth = new Date(
          Date.UTC(currentYear, monthOffset, 1),
        );

        const year = localMonth.getUTCFullYear();

        const month = localMonth.getUTCMonth() + 1;

        const monthString = String(month).padStart(2, '0');

        return {
          year,
          month,

          label: `${monthString}/${year}`,

          monthKey: `${year}-${monthString}`,

          startDate: new Date(
            Date.UTC(year, month - 1, 1)
            - VIETNAM_OFFSET,
          ),
        };
      },
    );
  }

  // ========================================
  // 4. GET INVENTORY DASHBOARD
  // ========================================

  async getDashboard(
    accessToken: string,
  ): Promise<InventoryDashboardResponse> {

    try {
      // ========================================
      // 4.1. CHECK PERMISSION
      // ========================================

      await this.checkPermission(accessToken);

      // ========================================
      // 4.2. PREPARE TIME RANGE
      // ========================================

      const now = new Date();

      const monthlyRanges =
        this.getMonthlyRanges(now, 12);

      const startDate = monthlyRanges[0].startDate;

      // ========================================
      // 4.3. GET STATISTICS
      // ========================================

      const [
        warehouses,
        skuStatistics,
        stockGroups,
        serialStatuses,
        stockMovementRows,
        totalLowStockItems,
        lowStockRows,
      ] = await this.prisma.$transaction([

        // ----------------------------------------
        // A. GET ALL WAREHOUSES
        // ----------------------------------------

        this.prisma.inventory.findMany({
          select: {
            inventory_id: true,
            inventory_branch_id: true,
          },

          orderBy: {
            inventory_id: 'asc',
          },
        }),

        // ----------------------------------------
        // B. TOTAL SKU & OUT-OF-STOCK SKU
        // ----------------------------------------
        //
        // Tính tổng tồn kho của từng SKU
        // trên toàn bộ hệ thống.
        //
        // LEFT JOIN giúp tính cả SKU chưa có
        // bản ghi trong inventory_stock.

        this.prisma.$queryRaw<SkuStatisticsRow[]>`
          SELECT
            COUNT(*) AS "totalSkus",

            COUNT(*) FILTER (
              WHERE quantity <= 0
            ) AS "outOfStockSkus"

          FROM (
            SELECT
              sku.inventory_sku_id,

              COALESCE(
                SUM(stock.inventory_stock_quantity),
                0
              ) AS quantity

            FROM inventory_sku AS sku

            LEFT JOIN inventory_stock AS stock
              ON stock.inventory_sku_id =
                 sku.inventory_sku_id

            GROUP BY sku.inventory_sku_id

          ) AS sku_totals
        `,

        // ----------------------------------------
        // C. TOTAL STOCK BY WAREHOUSE
        // ----------------------------------------

        this.prisma.inventoryStock.groupBy({
          by: ['inventory_id'],

          _sum: {
            inventory_stock_quantity: true,
          },
        }),

        // ----------------------------------------
        // D. SERIAL STATUS DISTRIBUTION
        // ----------------------------------------

        this.prisma.inventorySkuSerialStatus.findMany({
          select: {
            inventory_sku_serial_status_code: true,
            inventory_sku_serial_status_name: true,

            _count: {
              select: {
                serials: true,
              },
            },
          },

          orderBy: {
            inventory_sku_serial_status_id: 'asc',
          },
        }),

        // ----------------------------------------
        // E. MONTHLY IMPORT & EXPORT STATISTICS
        // ----------------------------------------
        //
        // Chỉ thống kê IMPORT và EXPORT.
        //
        // Không tính TRANSFER_IN, TRANSFER_OUT,
        // ADJUSTMENT để tránh tính trùng hoạt động
        // luân chuyển hàng hóa nội bộ.
        //
        // Chuyển timestamp UTC sang UTC+7
        // trước khi nhóm dữ liệu theo tháng.

        this.prisma.$queryRaw<StockMovementRow[]>`
          SELECT

            TO_CHAR(
              transaction.inventory_transaction_created_at
              + INTERVAL '7 hours',
              'YYYY-MM'
            ) AS "monthKey",

            transaction_type.inventory_transaction_type_code
              AS "type",

            SUM(
              ABS(
                item.inventory_transaction_item_quantity::bigint
              )
            )::bigint AS "total"

          FROM inventory_transaction_item AS item

          INNER JOIN inventory_transaction AS transaction
            ON item.inventory_transaction_id =
               transaction.inventory_transaction_id

          INNER JOIN inventory_transaction_type AS transaction_type
            ON transaction.inventory_transaction_type_id =
               transaction_type.inventory_transaction_type_id

          WHERE
            transaction_type.inventory_transaction_type_code
              IN ('IMPORT', 'EXPORT')

            AND transaction.inventory_transaction_created_at
              >= CAST(${startDate.toISOString()} AS timestamp)

            AND transaction.inventory_transaction_created_at
              < CAST(${now.toISOString()} AS timestamp)

          GROUP BY 1, 2

          ORDER BY 1 ASC, 2 ASC
        `,

        // ----------------------------------------
        // F. COUNT LOW STOCK ITEMS
        // ----------------------------------------

        this.prisma.inventoryStock.count({
          where: {
            inventory_stock_quantity: {
              lte: LOW_STOCK_THRESHOLD,
            },
          },
        }),

        // ----------------------------------------
        // G. LOW STOCK ALERT LIST
        // ----------------------------------------

        this.prisma.inventoryStock.findMany({
          where: {
            inventory_stock_quantity: {
              lte: LOW_STOCK_THRESHOLD,
            },
          },

          select: {
            inventory_id: true,
            inventory_sku_id: true,
            inventory_stock_quantity: true,

            inventory: {
              select: {
                inventory_branch_id: true,
              },
            },

            sku: {
              select: {
                inventory_sku_code: true,
              },
            },
          },

          orderBy: [
            {
              inventory_stock_quantity: 'asc',
            },
            {
              inventory_id: 'asc',
            },
            {
              inventory_sku_id: 'asc',
            },
          ],

          take: LOW_STOCK_LIMIT,
        }),

      ], {
        isolationLevel:
          Prisma.TransactionIsolationLevel.RepeatableRead,
      });

      // ========================================
      // 4.4. NORMALIZE SKU STATISTICS
      // ========================================

      const totalSkus = this.toNumber(
        skuStatistics[0]?.totalSkus ?? BigInt(0),
      );

      const outOfStockSkus = this.toNumber(
        skuStatistics[0]?.outOfStockSkus ?? BigInt(0),
      );

      // ========================================
      // 4.5. NORMALIZE STOCK STATISTICS
      // ========================================

      const totalWarehouses = warehouses.length;

      const totalStockQuantity = stockGroups.reduce(
        (total, item) =>
          total + (
            item._sum.inventory_stock_quantity ?? 0
          ),
        0,
      );

      const stockMap = new Map(
        stockGroups.map(item => [
          item.inventory_id,
          item._sum.inventory_stock_quantity ?? 0,
        ]),
      );

      // ========================================
      // 4.6. STOCK BY BRANCH
      // ========================================

      const branchStockDistribution:
        BranchStockDistribution[] = warehouses.map(
          warehouse => ({
            inventoryId: warehouse.inventory_id,

            branchId: warehouse.inventory_branch_id,

            branchName:
              `Chi nhánh #${warehouse.inventory_branch_id}`,

            total:
              stockMap.get(warehouse.inventory_id) ?? 0,
          }),
        );

      branchStockDistribution.sort(
        (a, b) =>
          b.total - a.total ||
          a.branchId - b.branchId,
      );

      // ========================================
      // 4.7. SERIAL STATUS DISTRIBUTION
      // ========================================

      const serialStatusDistribution:
        SerialStatusDistribution[] = serialStatuses.map(
          item => ({
            status:
              item.inventory_sku_serial_status_code,

            label:
              item.inventory_sku_serial_status_name,

            total: item._count.serials,
          }),
        );

      const serialStatusMap = new Map(
        serialStatusDistribution.map(item => [
          item.status,
          item.total,
        ]),
      );

      const availableSerials =
        serialStatusMap.get('AVAILABLE') ?? 0;

      const reservedSerials =
        serialStatusMap.get('RESERVED') ?? 0;

      // ========================================
      // 4.8. NORMALIZE MONTHLY STOCK MOVEMENT
      // ========================================

      const movementMap = new Map<string, number>();

      for (const item of stockMovementRows) {

        const key = `${item.monthKey}:${item.type}`;

        movementMap.set(
          key,
          this.toNumber(item.total),
        );
      }

      // Những tháng không có giao dịch
      // vẫn được trả về với số lượng bằng 0.

      const stockMovement: StockMovement[] =
        monthlyRanges.map(range => ({

          year: range.year,

          month: range.month,

          label: range.label,

          importQuantity:
            movementMap.get(
              `${range.monthKey}:IMPORT`,
            ) ?? 0,

          exportQuantity:
            movementMap.get(
              `${range.monthKey}:EXPORT`,
            ) ?? 0,
        }));

      // ========================================
      // 4.9. NORMALIZE LOW STOCK ALERTS
      // ========================================

      const lowStockItems: LowStockItem[] =
        lowStockRows.map(item => ({

          inventoryId: item.inventory_id,

          branchId:
            item.inventory.inventory_branch_id,

          inventorySkuId: item.inventory_sku_id,

          sku: item.sku.inventory_sku_code,

          quantity: item.inventory_stock_quantity,

          status:
            item.inventory_stock_quantity <= 0
              ? 'OUT_OF_STOCK'
              : 'LOW_STOCK',
        }));

      // ========================================
      // 4.10. RETURN RESPONSE
      // ========================================

      return {
        success: true,

        message:
          'Lấy thống kê Inventory Service thành công.',

        data: {
          summary: {
            totalWarehouses,
            totalSkus,
            totalStockQuantity,
            availableSerials,
            reservedSerials,
            outOfStockSkus,
          },

          charts: {
            serialStatusDistribution,
            stockMovement,
            branchStockDistribution,
          },

          alerts: {
            lowStock: {
              threshold: LOW_STOCK_THRESHOLD,

              total: totalLowStockItems,

              items: lowStockItems,
            },
          },

          generatedAt: now.toISOString(),
        },
      };

    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }

      console.error(
        '[INVENTORY DASHBOARD ERROR]',
        error,
      );

      throw new InternalServerErrorException(
        'Không thể lấy dữ liệu thống kê Inventory Service.',
      );
    }
  }
}
