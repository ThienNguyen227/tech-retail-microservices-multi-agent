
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

const VIETNAM_OFFSET = 7 * 60 * 60 * 1000;

const TOP_PRODUCT_LIMIT = 10;

const PROCESSING_STATUSES = [
  'CONFIRMED',
  'PROCESSING',
  'READY_FOR_PICKUP',
  'SHIPPING',
  'DELIVERED',
];

// ======================================================
// 2. DASHBOARD RESPONSE TYPES
// ======================================================

// 2.1. ORDER SUMMARY

export interface OrderDashboardSummary {
  totalOrders: number;
  newOrdersThisMonth: number;
  pendingOrders: number;
  processingOrders: number;
  completedOrders: number;
  cancelledOrders: number;
  failedOrders: number;
  totalRevenue: string;
}

// 2.2. ORDER GROWTH

export interface OrderGrowth {
  year: number;
  month: number;
  label: string;
  total: number;
}

// 2.3. REVENUE GROWTH

export interface RevenueGrowth {
  year: number;
  month: number;
  label: string;
  revenue: string;
}

// 2.4. ORDER STATUS DISTRIBUTION

export interface OrderStatusDistribution {
  status: string;
  label: string;
  total: number;
}

// 2.5. DELIVERY METHOD DISTRIBUTION

export interface DeliveryMethodDistribution {
  method: string;
  label: string;
  total: number;
}

// 2.6. BEST SELLING PRODUCT

export interface BestSellingProduct {
  sku: string;
  productName: string;
  productImage: string;
  quantity: number;
}

// 2.7. DASHBOARD RESPONSE

export interface OrderDashboardResponse {
  success: boolean;
  message: string;

  data: {
    summary: OrderDashboardSummary;

    charts: {
      orderGrowth: OrderGrowth[];
      revenueGrowth: RevenueGrowth[];
      statusDistribution: OrderStatusDistribution[];
      deliveryMethodDistribution: DeliveryMethodDistribution[];
      bestSellingProducts: BestSellingProduct[];
    };

    generatedAt: string;
  };
}

// ======================================================
// 3. RAW QUERY TYPES
// ======================================================

interface MonthlyStatisticsRow {
  monthKey: string;
  totalOrders: bigint;
  revenue: Prisma.Decimal;
}

interface BestSellingProductRow {
  sku: string;
  productName: string;
  productImage: string;
  quantity: bigint;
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
          permission_name: 'order-dashboard:read',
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
        'Bạn không có quyền xem thống kê đơn hàng.',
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
  // 4. GET ORDER DASHBOARD
  // ========================================

  async getDashboard(
    accessToken: string,
  ): Promise<OrderDashboardResponse> {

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
        orderStatuses,
        deliveryMethods,
        revenueResult,
        monthlyStatistics,
        bestSellingRows,
      ] = await this.prisma.$transaction([

        // ----------------------------------------
        // A. ORDER PROCESSING STATUS
        // ----------------------------------------
        //
        // Thống kê toàn bộ trạng thái xử lý.
        // Bao gồm trạng thái chưa có đơn hàng.

        this.prisma.orderProcessingStatus.findMany({
          select: {
            order_processing_status_code: true,

            order_processing_status_name: true,

            _count: {
              select: {
                order: true,
              },
            },
          },

          orderBy: {
            order_processing_status_id: 'asc',
          },
        }),

        // ----------------------------------------
        // B. DELIVERY METHOD DISTRIBUTION
        // ----------------------------------------
        //
        // Thống kê phương thức nhận hàng
        // của toàn bộ đơn hàng.

        this.prisma.orderDeliveryMethod.findMany({
          select: {
            delivery_method_code: true,

            delivery_method_name: true,

            _count: {
              select: {
                order: true,
              },
            },
          },

          orderBy: {
            delivery_method_id: 'asc',
          },
        }),

        // ----------------------------------------
        // C. TOTAL REVENUE
        // ----------------------------------------
        //
        // Chỉ tính đơn hàng COMPLETED và PAID.
        //
        // order_total_amount đã bao gồm
        // giảm giá và phí vận chuyển.

        this.prisma.order.aggregate({
          where: {
            order_processing_status: {
              order_processing_status_code:
                'COMPLETED',
            },

            order_payment_status: {
              order_payment_status_code:
                'PAID',
            },
          },

          _sum: {
            order_total_amount: true,
          },
        }),

        // ----------------------------------------
        // D. MONTHLY ORDER & REVENUE GROWTH
        // ----------------------------------------
        //
        // Một truy vấn thống kê:
        //
        // 1. Tổng số đơn hàng theo tháng.
        // 2. Tổng doanh thu theo tháng.
        //
        // Nhóm theo thời điểm tạo đơn hàng.
        // Chuyển UTC sang UTC+7 trước khi nhóm.

        this.prisma.$queryRaw<MonthlyStatisticsRow[]>`
          SELECT

            TO_CHAR(
              o.order_created_at + INTERVAL '7 hours',
              'YYYY-MM'
            ) AS "monthKey",

            COUNT(*) AS "totalOrders",

            COALESCE(
              SUM(o.order_total_amount) FILTER (
                WHERE
                  processing_status.order_processing_status_code
                    = 'COMPLETED'

                  AND payment_status.order_payment_status_code
                    = 'PAID'
              ),
              0
            )::numeric AS "revenue"

          FROM "order" AS o

          INNER JOIN order_processing_status
            AS processing_status

            ON o.order_order_processing_status_id =
               processing_status.order_processing_status_id

          INNER JOIN order_payment_status
            AS payment_status

            ON o.order_order_payment_status_id =
               payment_status.order_payment_status_id

          WHERE

            o.order_created_at >=
              CAST(${startDate.toISOString()} AS timestamp)

            AND o.order_created_at <
              CAST(${now.toISOString()} AS timestamp)

          GROUP BY 1

          ORDER BY 1 ASC
        `,

        // ----------------------------------------
        // E. TOP 10 BEST SELLING PRODUCTS
        // ----------------------------------------
        //
        // Nhóm theo SKU và tính tổng số lượng.
        //
        // Chỉ tính đơn hàng COMPLETED và PAID.
        //
        // Lấy tên và hình ảnh sản phẩm từ
        // OrderItem hợp lệ mới nhất của SKU.

        this.prisma.$queryRaw<BestSellingProductRow[]>`
          WITH top_products AS (

            SELECT

              item.order_item_sku AS sku,

              SUM(
                item.order_item_quantity
              )::bigint AS quantity

            FROM order_item AS item

            INNER JOIN "order" AS o

              ON item.order_item_order_id =
                 o.order_id

            INNER JOIN order_processing_status
              AS processing_status

              ON o.order_order_processing_status_id =
                 processing_status.order_processing_status_id

            INNER JOIN order_payment_status
              AS payment_status

              ON o.order_order_payment_status_id =
                 payment_status.order_payment_status_id

            WHERE

              processing_status.order_processing_status_code
                = 'COMPLETED'

              AND payment_status.order_payment_status_code
                = 'PAID'

            GROUP BY item.order_item_sku

            ORDER BY
              quantity DESC,
              item.order_item_sku ASC

            LIMIT ${TOP_PRODUCT_LIMIT}

          )

          SELECT

            top.sku AS "sku",

            latest.product_name AS "productName",

            latest.product_image AS "productImage",

            top.quantity AS "quantity"

          FROM top_products AS top

          INNER JOIN LATERAL (

            SELECT

              item.order_item_product_name
                AS product_name,

              item.order_item_product_image
                AS product_image

            FROM order_item AS item

            INNER JOIN "order" AS o

              ON item.order_item_order_id =
                 o.order_id

            INNER JOIN order_processing_status
              AS processing_status

              ON o.order_order_processing_status_id =
                 processing_status.order_processing_status_id

            INNER JOIN order_payment_status
              AS payment_status

              ON o.order_order_payment_status_id =
                 payment_status.order_payment_status_id

            WHERE

              item.order_item_sku = top.sku

              AND processing_status.order_processing_status_code
                = 'COMPLETED'

              AND payment_status.order_payment_status_code
                = 'PAID'

            ORDER BY
              o.order_created_at DESC,
              item.order_item_id DESC

            LIMIT 1

          ) AS latest ON TRUE

          ORDER BY
            top.quantity DESC,
            top.sku ASC
        `,

      ], {
        isolationLevel:
          Prisma.TransactionIsolationLevel.RepeatableRead,
      });

      // ========================================
      // 4.4. ORDER STATUS DISTRIBUTION
      // ========================================

      const statusDistribution:
        OrderStatusDistribution[] = orderStatuses.map(
          item => ({

            status:
              item.order_processing_status_code,

            label:
              item.order_processing_status_name,

            total:
              item._count.order,
          }),
        );

      const statusMap = new Map(
        statusDistribution.map(item => [
          item.status,
          item.total,
        ]),
      );

      // ========================================
      // 4.5. NORMALIZE ORDER SUMMARY
      // ========================================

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

      // ========================================
      // 4.6. NORMALIZE TOTAL REVENUE
      // ========================================

      const totalRevenue =
        revenueResult._sum.order_total_amount
          ?.toFixed() ?? '0';

      // ========================================
      // 4.7. MONTHLY STATISTICS MAP
      // ========================================

      const monthlyStatisticsMap = new Map(
        monthlyStatistics.map(item => [
          item.monthKey,
          item,
        ]),
      );

      // ========================================
      // 4.8. ORDER GROWTH
      // ========================================
      //
      // Tháng không có đơn hàng trả về 0.

      const orderGrowth: OrderGrowth[] =
        monthlyRanges.map(range => {

          const statistics =
            monthlyStatisticsMap.get(range.monthKey);

          return {
            year: range.year,

            month: range.month,

            label: range.label,

            total: this.toNumber(
              statistics?.totalOrders ?? BigInt(0),
            ),
          };
        });

      const newOrdersThisMonth =
        orderGrowth[orderGrowth.length - 1]?.total ?? 0;

      // ========================================
      // 4.9. REVENUE GROWTH
      // ========================================
      //
      // Giữ nguyên kiểu Decimal bằng string.

      const revenueGrowth: RevenueGrowth[] =
        monthlyRanges.map(range => {

          const statistics =
            monthlyStatisticsMap.get(range.monthKey);

          return {
            year: range.year,

            month: range.month,

            label: range.label,

            revenue:
              statistics?.revenue.toFixed() ?? '0',
          };
        });

      // ========================================
      // 4.10. DELIVERY METHOD DISTRIBUTION
      // ========================================

      const deliveryMethodDistribution:
        DeliveryMethodDistribution[] = deliveryMethods.map(
          item => ({

            method:
              item.delivery_method_code,

            label:
              item.delivery_method_name,

            total:
              item._count.order,
          }),
        );

      // ========================================
      // 4.11. BEST SELLING PRODUCTS
      // ========================================

      const bestSellingProducts:
        BestSellingProduct[] = bestSellingRows.map(
          item => ({

            sku: item.sku,

            productName: item.productName,

            productImage: item.productImage,

            quantity: this.toNumber(item.quantity),
          }),
        );

      // ========================================
      // 4.12. RETURN RESPONSE
      // ========================================

      return {
        success: true,

        message:
          'Lấy thống kê Order Service thành công.',

        data: {
          summary: {
            totalOrders,
            newOrdersThisMonth,
            pendingOrders,
            processingOrders,
            completedOrders,
            cancelledOrders,
            failedOrders,
            totalRevenue,
          },

          charts: {
            orderGrowth,
            revenueGrowth,
            statusDistribution,
            deliveryMethodDistribution,
            bestSellingProducts,
          },

          generatedAt: now.toISOString(),
        },
      };

    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }

      console.error(
        '[ORDER DASHBOARD ERROR]',
        error,
      );

      throw new InternalServerErrorException(
        'Không thể lấy dữ liệu thống kê Order Service.',
      );
    }
  }
}
