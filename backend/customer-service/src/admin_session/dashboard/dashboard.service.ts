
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
          permission_name: 'customer-dashboard:read',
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
        'Bạn không có quyền xem thống kê khách hàng.',
      );
    }
  }

  // ========================================
  // 2. GET MONTHLY RANGES
  // ========================================

  private getMonthlyRanges(
    now: Date,
    numberOfMonths = 12,
  ) {
    // Múi giờ Việt Nam: UTC+7.
    const offset = 7 * 60 * 60 * 1000;

    const vietnamNow = new Date(
      now.getTime() + offset,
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

        const month = localMonth.getUTCMonth();

        // Thời điểm bắt đầu tháng tại Việt Nam.
        const startDate = new Date(
          Date.UTC(year, month, 1) - offset,
        );

        // Thời điểm bắt đầu tháng tiếp theo.
        const endDate = new Date(
          Date.UTC(year, month + 1, 1) - offset,
        );

        return {
          year,
          month: month + 1,

          label: `${String(month + 1).padStart(2, '0')}/${year}`,

          startDate,
          endDate,
        };
      },
    );
  }

  // ========================================
  // 3. GET CUSTOMER DASHBOARD
  // ========================================

  async getDashboard(
    accessToken: string,
  ) {
    try {
      // ========================================
      // 3.1. CHECK PERMISSION
      // ========================================

      await this.checkPermission(accessToken);

      // ========================================
      // 3.2. PREPARE TIME RANGE
      // ========================================

      const now = new Date();

      const monthlyRanges =
        this.getMonthlyRanges(now, 12);

      // ========================================
      // 3.3. GET STATISTICS
      // ========================================

      const result = await this.prisma.$transaction(
        async (tx) => {

          // ----------------------------------------
          // A. CUSTOMER STATUS STATISTICS
          // ----------------------------------------

          const customerStatusCounts =
            await tx.customer.groupBy({
              by: ['customer_status'],

              _count: {
                _all: true,
              },
            });

          // ----------------------------------------
          // B. CUSTOMER GENDER STATISTICS
          // ----------------------------------------

          const customerGenderCounts =
            await tx.customer.groupBy({
              by: ['customer_gender'],

              _count: {
                _all: true,
              },
            });

          // ----------------------------------------
          // C. CUSTOMER GROWTH BY MONTH
          // ----------------------------------------

          const customerGrowth = await Promise.all(
            monthlyRanges.map(async (range) => {

              const total = await tx.customer.count({
                where: {
                  customer_created_at: {
                    gte: range.startDate,

                    lt: new Date(
                      Math.min(
                        range.endDate.getTime(),
                        now.getTime(),
                      ),
                    ),
                  },
                },
              });

              return {
                year: range.year,
                month: range.month,
                label: range.label,
                total,
              };
            }),
          );

          return {
            customerStatusCounts,
            customerGenderCounts,
            customerGrowth,
          };
        },

        {
          isolationLevel:
            Prisma.TransactionIsolationLevel.RepeatableRead,

          timeout: 10000,
        },
      );

      // ========================================
      // 3.4. NORMALIZE CUSTOMER STATUS
      // ========================================

      const totalCustomers =
        result.customerStatusCounts.reduce(
          (total, item) => total + item._count._all,
          0,
        );

      const statusMap = new Map(
        result.customerStatusCounts.map((item) => [
          item.customer_status,
          item._count._all,
        ]),
      );

      const activeCustomers =
        statusMap.get('ACTIVE') ?? 0;

      const inactiveCustomers =
        statusMap.get('INACTIVE') ?? 0;

      const blockedCustomers =
        statusMap.get('BLOCKED') ?? 0;

      // ========================================
      // 3.5. NEW CUSTOMERS THIS MONTH
      // ========================================

      const newCustomersThisMonth =
        result.customerGrowth[
          result.customerGrowth.length - 1
        ]?.total ?? 0;

      // ========================================
      // 3.6. NORMALIZE GENDER DISTRIBUTION
      // ========================================

      const genderCounts = {
        MALE: 0,
        FEMALE: 0,
        OTHER: 0,
        UNKNOWN: 0,
      };

      for (const item of result.customerGenderCounts) {

        const gender =
          item.customer_gender?.trim().toUpperCase();

        const total = item._count._all;

        switch (gender) {
          case 'MALE':
            genderCounts.MALE += total;
            break;

          case 'FEMALE':
            genderCounts.FEMALE += total;
            break;

          case 'OTHER':
            genderCounts.OTHER += total;
            break;

          default:
            genderCounts.UNKNOWN += total;
            break;
        }
      }

      const genderDistribution = [
        {
          gender: 'MALE',
          label: 'Nam',
          total: genderCounts.MALE,
        },
        {
          gender: 'FEMALE',
          label: 'Nữ',
          total: genderCounts.FEMALE,
        },
        {
          gender: 'OTHER',
          label: 'Khác',
          total: genderCounts.OTHER,
        },
        {
          gender: 'UNKNOWN',
          label: 'Chưa xác định',
          total: genderCounts.UNKNOWN,
        },
      ];

      // ========================================
      // 3.7. RETURN RESPONSE
      // ========================================

      return {
        success: true,

        message:
          'Lấy thống kê Customer Service thành công.',

        data: {
          summary: {
            totalCustomers,
            activeCustomers,
            inactiveCustomers,
            blockedCustomers,
            newCustomersThisMonth,
          },

          charts: {
            customerGrowth: result.customerGrowth,
            genderDistribution,
          },

          generatedAt: now.toISOString(),
        },
      };

    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }

      console.error(
        '[CUSTOMER DASHBOARD ERROR]',
        error,
      );

      throw new InternalServerErrorException(
        'Không thể lấy dữ liệu thống kê Customer Service.',
      );
    }
  }
}
