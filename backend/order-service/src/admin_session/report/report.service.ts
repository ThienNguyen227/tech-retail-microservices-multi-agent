import {
  Injectable,
  BadRequestException,
  UnauthorizedException,
  ForbiddenException,
  ServiceUnavailableException,
  InternalServerErrorException,
  HttpException,
} from '@nestjs/common';

import axios from 'axios';
import { Prisma } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';

// ========================================
// 1. CONSTANTS
// ========================================

const VIETNAM_OFFSET = 7 * 60 * 60 * 1000;

const ONE_DAY = 24 * 60 * 60 * 1000;

const TOP_PRODUCT_LIMIT = 5;

const PROCESSING_STATUSES = [
  'CONFIRMED',
  'PROCESSING',
  'READY_FOR_PICKUP',
  'SHIPPING',
  'DELIVERED',
];

// ========================================
// 2. TYPES
// ========================================

interface MyPermissionResponse {
  user_id: string;
  roles: string[];
  employee_branch_id: number | null;
  permissions: string[];
}

interface DailyStatisticsRow {
  date: string;
  totalOrders: bigint;
  revenue: Prisma.Decimal;
}

interface BestSellingProductRow {
  sku: string;
  productName: string;
  productImage: string;
  quantity: bigint;
}

// ========================================
// 3. REPORT SERVICE
// ========================================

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

      // Lấy thông tin quyền và chi nhánh đang công tác
      const response = await axios.get<MyPermissionResponse>(
        `${userServiceUrl}/api/v1/admin-session/user-service/my-permissions`,
        {
          headers,
          timeout: 10000,
        },
      );

      const user = response.data;

      let branchId: number | undefined;

      // ADMIN: xem toàn chuỗi hoặc chi nhánh bất kỳ
      if (user.roles.includes('ADMIN')) {
        branchId = requestedBranchId;
      }

      // MANAGER: chỉ xem chi nhánh đang công tác
      else if (user.roles.includes('MANAGER')) {
        const assignedBranchId = user.employee_branch_id;

        if (
          assignedBranchId === null ||
          !Number.isInteger(assignedBranchId) ||
          assignedBranchId <= 0
        ) {
          throw new ForbiddenException(
            'Bạn chưa được phân công chi nhánh.',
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

      // Các role khác không được xem báo cáo
      else {
        throw new ForbiddenException(
          'Bạn không có quyền xem báo cáo.',
        );
      }

      // Kiểm tra permission
      const permissionResponse = await axios.post<{
        allowed: boolean;
      }>(
        `${userServiceUrl}/api/v1/admin-session/user-service/check-permission`,
        {
          permission_name: 'order-report:read',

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
          'Bạn không có quyền xem báo cáo đơn hàng.',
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

    // Chuyển ngày Việt Nam sang UTC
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

    // Mặc định: đầu tháng đến ngày hiện tại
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
  // 5. GET ORDER REPORT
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
      // 5.3. BUILD FILTER
      // ========================================

      const where: Prisma.OrderWhereInput = {
        order_created_at: {
          gte: range.start,
          lt: range.end,
        },

        ...(branchId !== undefined && {
          order_branch_id: branchId,
        }),
      };

      // Đơn hàng hợp lệ để tính doanh thu
      const completedWhere: Prisma.OrderWhereInput = {
        ...where,

        order_processing_status: {
          order_processing_status_code: 'COMPLETED',
        },

        order_payment_status: {
          order_payment_status_code: 'PAID',
        },
      };

      // Điều kiện dành cho Raw SQL
      const branchCondition =
        branchId !== undefined
          ? Prisma.sql`
              AND o.order_branch_id = ${branchId}
            `
          : Prisma.empty;

      const sqlFilter = Prisma.sql`
        o.order_created_at >=
          CAST(${range.start.toISOString()} AS timestamp)

        AND o.order_created_at <
          CAST(${range.end.toISOString()} AS timestamp)

        ${branchCondition}
      `;

      // ========================================
      // 5.4. GET STATISTICS
      // ========================================

      const [
        orderStatuses,
        revenueResult,
        soldResult,
        dailyStatistics,
        bestSellingRows,
      ] = await this.prisma.$transaction([

        // ----------------------------------------
        // A. ORDER STATUS DISTRIBUTION
        // ----------------------------------------

        this.prisma.orderProcessingStatus.findMany({
          select: {
            order_processing_status_code: true,

            order_processing_status_name: true,

            _count: {
              select: {
                order: {
                  where,
                },
              },
            },
          },

          orderBy: {
            order_processing_status_id: 'asc',
          },
        }),

        // ----------------------------------------
        // B. REVENUE
        // ----------------------------------------

        this.prisma.order.aggregate({
          where: completedWhere,

          _sum: {
            order_total_amount: true,
          },

          _avg: {
            order_total_amount: true,
          },

          _count: {
            _all: true,
          },
        }),

        // ----------------------------------------
        // C. TOTAL SOLD PRODUCTS
        // ----------------------------------------

        this.prisma.orderItem.aggregate({
          where: {
            order: completedWhere,
          },

          _sum: {
            order_item_quantity: true,
          },
        }),

        // ----------------------------------------
        // D. DAILY ORDER & REVENUE
        // ----------------------------------------

        this.prisma.$queryRaw<DailyStatisticsRow[]>`
          SELECT

            TO_CHAR(
              o.order_created_at + INTERVAL '7 hours',
              'YYYY-MM-DD'
            ) AS "date",

            COUNT(*) AS "totalOrders",

            COALESCE(
              SUM(o.order_total_amount) FILTER (
                WHERE
                  ps.order_processing_status_code
                    = 'COMPLETED'

                  AND pay.order_payment_status_code
                    = 'PAID'
              ),
              0
            )::numeric AS "revenue"

          FROM "order" AS o

          INNER JOIN order_processing_status AS ps

            ON o.order_order_processing_status_id =
               ps.order_processing_status_id

          INNER JOIN order_payment_status AS pay

            ON o.order_order_payment_status_id =
               pay.order_payment_status_id

          WHERE ${sqlFilter}

          GROUP BY 1

          ORDER BY 1 ASC
        `,

        // ----------------------------------------
        // E. TOP 5 BEST SELLING PRODUCTS
        // ----------------------------------------

        this.prisma.$queryRaw<BestSellingProductRow[]>`
          WITH eligible_items AS (

            SELECT
              item.order_item_id,

              item.order_item_sku AS sku,

              item.order_item_product_name
                AS product_name,

              item.order_item_product_image
                AS product_image,

              item.order_item_quantity AS quantity,

              o.order_created_at AS created_at

            FROM order_item AS item

            INNER JOIN "order" AS o

              ON item.order_item_order_id =
                 o.order_id

            INNER JOIN order_processing_status AS ps

              ON o.order_order_processing_status_id =
                 ps.order_processing_status_id

            INNER JOIN order_payment_status AS pay

              ON o.order_order_payment_status_id =
                 pay.order_payment_status_id

            WHERE ${sqlFilter}

              AND ps.order_processing_status_code
                = 'COMPLETED'

              AND pay.order_payment_status_code
                = 'PAID'
          ),

          top_products AS (

            SELECT

              sku,

              SUM(quantity)::bigint AS quantity

            FROM eligible_items

            GROUP BY sku

            ORDER BY quantity DESC, sku ASC

            LIMIT ${TOP_PRODUCT_LIMIT}
          ),

          latest_products AS (

            SELECT DISTINCT ON (sku)

              sku,
              product_name,
              product_image

            FROM eligible_items

            ORDER BY
              sku,
              created_at DESC,
              order_item_id DESC
          )

          SELECT

            top.sku AS "sku",

            latest.product_name AS "productName",

            latest.product_image AS "productImage",

            top.quantity AS "quantity"

          FROM top_products AS top

          INNER JOIN latest_products AS latest
            ON latest.sku = top.sku

          ORDER BY top.quantity DESC, top.sku ASC
        `,

      ], {
        isolationLevel:
          Prisma.TransactionIsolationLevel.RepeatableRead,
      });

      // ========================================
      // 5.5. NORMALIZE ORDER STATUS
      // ========================================

      const statusDistribution = orderStatuses.map(
        item => ({
          status: item.order_processing_status_code,
          label: item.order_processing_status_name,
          total: item._count.order,
        }),
      );

      const statusMap = new Map(
        statusDistribution.map(item => [
          item.status,
          item.total,
        ]),
      );

      const totalOrders = statusDistribution.reduce(
        (total, item) => total + item.total,
        0,
      );

      const pendingOrders =
        statusMap.get('PENDING') ?? 0;

      const processingOrders =
        PROCESSING_STATUSES.reduce(
          (total, status) =>
            total + (statusMap.get(status) ?? 0),
          0,
        );

      const completedOrders =
        statusMap.get('COMPLETED') ?? 0;

      const cancelledOrders =
        statusMap.get('CANCELLED') ?? 0;

      const failedOrders =
        statusMap.get('FAILED') ?? 0;

      const cancellationRate =
        totalOrders > 0
          ? Number(
              (
                cancelledOrders / totalOrders * 100
              ).toFixed(2),
            )
          : 0;

      // ========================================
      // 5.6. NORMALIZE REVENUE
      // ========================================

      const totalRevenue =
        revenueResult._sum.order_total_amount
          ?.toFixed() ?? '0';

      const averageOrderValue =
        revenueResult._avg.order_total_amount
          ?.toFixed(2) ?? '0';

      const totalProductsSold =
        soldResult._sum.order_item_quantity ?? 0;

      // ========================================
      // 5.7. NORMALIZE DAILY STATISTICS
      // ========================================

      const dailyMap = new Map(
        dailyStatistics.map(item => [
          item.date,
          item,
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

          const statistics = dailyMap.get(date);

          return {
            date,

            totalOrders: this.toNumber(
              statistics?.totalOrders ?? BigInt(0),
            ),

            revenue:
              statistics?.revenue.toFixed() ?? '0',
          };
        },
      );

      // ========================================
      // 5.8. NORMALIZE BEST SELLING PRODUCTS
      // ========================================

      const bestSellingProducts = bestSellingRows.map(
        item => ({
          sku: item.sku,

          productName: item.productName,

          productImage: item.productImage,

          quantity: this.toNumber(item.quantity),
        }),
      );

      // ========================================
      // 5.9. RETURN RESPONSE
      // ========================================

      return {
        success: true,

        message:
          'Lấy báo cáo Order Service thành công.',

        data: {
          filters: {
            scope:
              branchId === undefined
                ? 'ALL'
                : 'BRANCH',

            branchId: branchId ?? null,

            startDate: range.from,

            endDate: range.to,
          },

          summary: {
            totalRevenue,

            averageOrderValue,

            revenueOrders: revenueResult._count._all,

            totalOrders,

            pendingOrders,

            processingOrders,

            completedOrders,

            cancelledOrders,

            failedOrders,

            cancellationRate,

            totalProductsSold,
          },

          charts: {
            dailyGrowth,

            statusDistribution,

            bestSellingProducts,
          },

          generatedAt: new Date().toISOString(),
        },
      };

    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }

      console.error('[ORDER REPORT ERROR]', error);

      throw new InternalServerErrorException(
        'Không thể lấy dữ liệu báo cáo Order Service.',
      );
    }
  }
}