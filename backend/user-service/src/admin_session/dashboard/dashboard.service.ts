
import {
  Injectable,
  InternalServerErrorException,
  UnauthorizedException,
  ForbiddenException,
  HttpException,
} from '@nestjs/common';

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
    userId: string,
  ): Promise<void> {
    if (
      !/^\d{1,19}$/.test(userId) ||
      BigInt(userId) <= 0n ||
      BigInt(userId) > 9223372036854775807n
    ) {
      throw new UnauthorizedException(
        'ID tài khoản không hợp lệ.',
      );
    }

    const user = await this.prisma.users.findFirst({
      where: {
        user_id: BigInt(userId),
        user_status: 'ACTIVE',

        User_Roles: {
          some: {
            role: {
              Role_Permissions: {
                some: {
                  permission: {
                    permission_name: 'user-dashboard:read',
                  },
                },
              },
            },
          },
        },
      },

      select: {
        user_id: true,
      },
    });

    if (!user) {
      throw new ForbiddenException(
        'Bạn không có quyền xem thống kê User Service.',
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
    // Giờ Việt Nam: UTC+7.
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

        // Chuyển đầu tháng theo giờ Việt Nam sang UTC.
        const startDate = new Date(
          Date.UTC(year, month, 1) - offset,
        );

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
  // 3. GET DASHBOARD
  // ========================================

  async getDashboard(userId: string) {
    try {
      // ========================================
      // 3.1. CHECK PERMISSION
      // ========================================

      await this.checkPermission(userId);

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
          // A. Thống kê tài khoản theo trạng thái
          // ----------------------------------------

          const userStatusCounts = await tx.users.groupBy({
            by: ['user_status'],

            _count: {
              _all: true,
            },
          });

          // ----------------------------------------
          // B. Tổng số nhân viên
          // ----------------------------------------

          const totalEmployees = await tx.employees.count();

          // ----------------------------------------
          // C. Phân bố tài khoản theo Role
          // ----------------------------------------

          const roles = await tx.roles.findMany({
            select: {
              role_name: true,

              _count: {
                select: {
                  User_Roles: true,
                },
              },
            },

            orderBy: {
              role_id: 'asc',
            },
          });

          // ----------------------------------------
          // D. Tăng trưởng tài khoản theo tháng
          // ----------------------------------------

          const registrationGrowth = await Promise.all(
            monthlyRanges.map(async (range) => {

              const total = await tx.users.count({
                where: {
                  user_created_at: {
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
            userStatusCounts,
            totalEmployees,
            roles,
            registrationGrowth,
          };
        },

        {
          isolationLevel:
            Prisma.TransactionIsolationLevel.RepeatableRead,
          timeout: 10000,
        },
      );

      // ========================================
      // 3.4. NORMALIZE USER STATISTICS
      // ========================================

      const totalUsers = result.userStatusCounts.reduce(
        (total, item) => total + item._count._all,
        0,
      );

      const statusMap = new Map(
        result.userStatusCounts.map((item) => [
          item.user_status,
          item._count._all,
        ]),
      );

      const activeUsers = statusMap.get('ACTIVE') ?? 0;

      const inactiveUsers = statusMap.get('INACTIVE') ?? 0;

      const blockedUsers = statusMap.get('BLOCKED') ?? 0;

      const newUsersThisMonth =
        result.registrationGrowth[
          result.registrationGrowth.length - 1
        ]?.total ?? 0;

      // ========================================
      // 3.5. NORMALIZE ROLE DISTRIBUTION
      // ========================================

      const roleDistribution = result.roles.map(
        (role) => ({
          role: role.role_name,
          total: role._count.User_Roles,
        }),
      );

      // ========================================
      // 3.6. RETURN RESPONSE
      // ========================================

      return {
        success: true,

        message: 'Lấy thống kê User Service thành công.',

        data: {
            summary: {
                totalUsers,
                totalEmployees: result.totalEmployees,
                activeUsers,
                inactiveUsers,
                blockedUsers,
                newUsersThisMonth,
            },

            charts: {
                registrationGrowth: result.registrationGrowth,
                roleDistribution,
            },

            generatedAt: now.toISOString(),
        },
        };

    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }

      console.error(
        '[USER DASHBOARD ERROR]',
        error,
      );

      throw new InternalServerErrorException(
        'Không thể lấy dữ liệu thống kê User Service.',
      );
    }
  }
}
