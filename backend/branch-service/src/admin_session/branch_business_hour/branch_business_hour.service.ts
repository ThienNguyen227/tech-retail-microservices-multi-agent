import {
  Injectable,
  BadRequestException,
  UnauthorizedException,
  ForbiddenException,
  NotFoundException,
  ConflictException,
  ServiceUnavailableException,
} from '@nestjs/common';

import { DayOfWeek, Prisma } from '@prisma/client';

import axios from 'axios';

import { PrismaService } from '../../prisma/prisma.service';

import type {
  BusinessHourItemDto,
  UpdateBranchBusinessHoursDto,
} from './branch_business_hour.controller';

// ========================================
// DAY OF WEEK ORDER
// ========================================

const DAYS_OF_WEEK: DayOfWeek[] = [
  DayOfWeek.MONDAY,
  DayOfWeek.TUESDAY,
  DayOfWeek.WEDNESDAY,
  DayOfWeek.THURSDAY,
  DayOfWeek.FRIDAY,
  DayOfWeek.SATURDAY,
  DayOfWeek.SUNDAY,
];

const DAY_LABELS: Record<DayOfWeek, string> = {
  MONDAY: 'Thứ Hai',
  TUESDAY: 'Thứ Ba',
  WEDNESDAY: 'Thứ Tư',
  THURSDAY: 'Thứ Năm',
  FRIDAY: 'Thứ Sáu',
  SATURDAY: 'Thứ Bảy',
  SUNDAY: 'Chủ Nhật',
};

// ========================================
// SERVICE
// ========================================

@Injectable()
export class BranchBusinessHourService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  private readonly USER_SERVICE_URL = (
    process.env.USER_SERVICE_URL ||
    'http://localhost:3001'
  ).replace(/\/+$/, '');

  // ========================================
  // CHECK PERMISSION
  // ========================================

  private async checkPermission(
    accessToken: string,
    permissionName: string,
  ): Promise<void> {
    let allowed = false;

    try {
      const response = await axios.post<{
        allowed: boolean;
      }>(
        `${this.USER_SERVICE_URL}/api/v1/admin-session/user-service/check-permission`,
        {
          permission_name: permissionName,
        },
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
          timeout: 10000,
        },
      );

      allowed = response.data?.allowed === true;
    } catch (error) {
      if (axios.isAxiosError(error)) {
        const status = error.response?.status;

        if (status === 401) {
          throw new UnauthorizedException(
            'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.',
          );
        }

        if (status === 403) {
          throw new ForbiddenException(
            'Bạn không có quyền thực hiện chức năng này.',
          );
        }
      }

      throw new ServiceUnavailableException(
        'Không thể kết nối đến User Service.',
      );
    }

    if (!allowed) {
      throw new ForbiddenException(
        'Bạn không có quyền thực hiện chức năng này.',
      );
    }
  }

  // ========================================
  // VALIDATE BRANCH ID
  // ========================================

  private parseBranchId(branchId: string): bigint {
    if (
      typeof branchId !== 'string' ||
      !/^[1-9]\d{0,18}$/.test(branchId)
    ) {
      throw new BadRequestException(
        'ID chi nhánh không hợp lệ.',
      );
    }

    const id = BigInt(branchId);

    const maxBigInt = BigInt('9223372036854775807');

    if (id > maxBigInt) {
      throw new BadRequestException(
        'ID chi nhánh vượt quá giới hạn cho phép.',
      );
    }

    return id;
  }

  // ========================================
  // CONVERT TIME STRING TO DATE
  // ========================================

  private parseTime(time: string): Date {
    if (
      !/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(time)
    ) {
      throw new BadRequestException(
        'Giờ hoạt động không hợp lệ.',
      );
    }

    const normalizedTime =
      time.length === 5
        ? `${time}:00`
        : time;

    return new Date(
      `1970-01-01T${normalizedTime}.000Z`,
    );
  }

  // ========================================
  // CONVERT DATE TO TIME STRING
  // ========================================

  private formatTime(time: Date | null): string | null {
    if (!time) {
      return null;
    }

    return time.toISOString().slice(11, 19);
  }

  // ========================================
  // SERIALIZE BUSINESS HOUR
  // ========================================

  private serializeBusinessHour(hour: {
    branch_business_hour_id: bigint;
    branch_id: bigint;
    branch_business_hour_day_of_week: DayOfWeek;
    branch_business_hour_open_time: Date | null;
    branch_business_hour_close_time: Date | null;
    branch_business_hour_is_closed: boolean;
  }) {
    return {
      branch_business_hour_id:
        hour.branch_business_hour_id.toString(),

      branch_id:
        hour.branch_id.toString(),

      branch_business_hour_day_of_week:
        hour.branch_business_hour_day_of_week,

      branch_business_hour_open_time:
        this.formatTime(
          hour.branch_business_hour_open_time,
        ),

      branch_business_hour_close_time:
        this.formatTime(
          hour.branch_business_hour_close_time,
        ),

      branch_business_hour_is_closed:
        hour.branch_business_hour_is_closed,
    };
  }

  // ========================================
  // VALIDATE BUSINESS HOUR ITEM
  // ========================================

  private validateBusinessHour(
    item: BusinessHourItemDto,
  ) {
    const day =
      item.branch_business_hour_day_of_week;

    const dayLabel = DAY_LABELS[day];

    const isClosed =
      item.branch_business_hour_is_closed;

    const openTime =
      item.branch_business_hour_open_time;

    const closeTime =
      item.branch_business_hour_close_time;

    // ========================================
    // CASE 1: CHI NHÁNH ĐÓNG CỬA
    // ========================================

    if (isClosed) {
      if (
        openTime != null ||
        closeTime != null
      ) {
        throw new BadRequestException(
          `${dayLabel}: Không được thiết lập giờ mở cửa hoặc đóng cửa vào ngày nghỉ.`,
        );
      }

      return {
        branch_business_hour_day_of_week: day,

        branch_business_hour_is_closed: true,

        branch_business_hour_open_time: null,

        branch_business_hour_close_time: null,
      };
    }

    // ========================================
    // CASE 2: CHI NHÁNH HOẠT ĐỘNG
    // ========================================

    if (!openTime || !closeTime) {
      throw new BadRequestException(
        `${dayLabel}: Phải cung cấp giờ mở cửa và giờ đóng cửa.`,
      );
    }

    const parsedOpenTime =
      this.parseTime(openTime);

    const parsedCloseTime =
      this.parseTime(closeTime);

    // ========================================
    // VALIDATE OPEN AND CLOSE TIME
    // ========================================

    if (
      parsedOpenTime.getTime() >=
      parsedCloseTime.getTime()
    ) {
      throw new BadRequestException(
        `${dayLabel}: Giờ đóng cửa phải lớn hơn giờ mở cửa.`,
      );
    }

    return {
      branch_business_hour_day_of_week: day,

      branch_business_hour_is_closed: false,

      branch_business_hour_open_time:
        parsedOpenTime,

      branch_business_hour_close_time:
        parsedCloseTime,
    };
  }

  // ========================================
  // 1. (GET) BRANCH BUSINESS HOURS
  // ========================================

  async getBranchBusinessHours(
    accessToken: string,
    branchId: string,
  ) {
    // ========================================
    // CHECK PERMISSION
    // ========================================

    await this.checkPermission(
      accessToken,
      'branch-business-hour:read',
    );

    // ========================================
    // VALIDATE BRANCH ID
    // ========================================

    const id = this.parseBranchId(branchId);

    // ========================================
    // GET BRANCH AND BUSINESS HOURS
    // ========================================

    const branch = await this.prisma.branch.findUnique({
      where: {
        branch_id: id,
      },

      select: {
        branch_id: true,
        branch_code: true,
        branch_name: true,

        businessHours: {
          orderBy: {
            branch_business_hour_day_of_week: 'asc',
          },
        },
      },
    });

    if (!branch) {
      throw new NotFoundException(
        'Không tìm thấy chi nhánh.',
      );
    }

    // ========================================
    // SORT BUSINESS HOURS
    // ========================================

    const businessHours = [...branch.businessHours]
      .sort(
        (a, b) =>
          DAYS_OF_WEEK.indexOf(
            a.branch_business_hour_day_of_week,
          ) -
          DAYS_OF_WEEK.indexOf(
            b.branch_business_hour_day_of_week,
          ),
      )
      .map((hour) =>
        this.serializeBusinessHour(hour),
      );

    // ========================================
    // RETURN RESPONSE
    // ========================================

    return {
      success: true,

      data: {
        branch_id:
          branch.branch_id.toString(),

        branch_code:
          branch.branch_code,

        branch_name:
          branch.branch_name,

        businessHours,

        is_configured:
          businessHours.length === 7,
      },
    };
  }

  // ========================================
  // 2. (PUT) UPDATE BRANCH BUSINESS HOURS
  // ========================================

  async updateBranchBusinessHours(
    accessToken: string,
    branchId: string,
    dto: UpdateBranchBusinessHoursDto,
  ) {
    // ========================================
    // CHECK PERMISSION
    // ========================================

    await this.checkPermission(
      accessToken,
      'branch-business-hour:update',
    );

    // ========================================
    // VALIDATE BRANCH ID
    // ========================================

    const id = this.parseBranchId(branchId);

    // ========================================
    // VALIDATE BUSINESS HOURS
    // ========================================

    if (
      !Array.isArray(dto.businessHours) ||
      dto.businessHours.length !== 7
    ) {
      throw new BadRequestException(
        'Phải cung cấp đầy đủ 7 ngày trong tuần.',
      );
    }

    const receivedDays = new Set(
      dto.businessHours.map(
        (item) =>
          item.branch_business_hour_day_of_week,
      ),
    );

    if (
      receivedDays.size !== 7 ||
      !DAYS_OF_WEEK.every(
        (day) => receivedDays.has(day),
      )
    ) {
      throw new BadRequestException(
        'Danh sách ngày trong tuần không hợp lệ hoặc bị trùng.',
      );
    }

    // ========================================
    // PREPARE BUSINESS HOUR DATA
    // ========================================

    const businessHours = dto.businessHours
      .map((item) =>
        this.validateBusinessHour(item),
      )
      .sort(
        (a, b) =>
          DAYS_OF_WEEK.indexOf(
            a.branch_business_hour_day_of_week,
          ) -
          DAYS_OF_WEEK.indexOf(
            b.branch_business_hour_day_of_week,
          ),
      );

    // ========================================
    // DATABASE TRANSACTION
    // ========================================

    try {
      const result = await this.prisma.$transaction(
        async (tx) => {
          // ========================================
          // CHECK BRANCH EXISTS
          // ========================================

          const branch = await tx.branch.findUnique({
            where: {
              branch_id: id,
            },

            select: {
              branch_id: true,
              branch_code: true,
              branch_name: true,
            },
          });

          if (!branch) {
            throw new NotFoundException(
              'Không tìm thấy chi nhánh.',
            );
          }

          // ========================================
          // UPSERT BUSINESS HOURS
          // ========================================

          for (const hour of businessHours) {
            await tx.branch_Business_Hour.upsert({
              where: {
                uq_branch_business_hour_day: {
                  branch_id: id,

                  branch_business_hour_day_of_week:
                    hour.branch_business_hour_day_of_week,
                },
              },

              // Nếu ngày này chưa được thiết lập
              create: {
                branch_id: id,

                branch_business_hour_day_of_week:
                  hour.branch_business_hour_day_of_week,

                branch_business_hour_open_time:
                  hour.branch_business_hour_open_time,

                branch_business_hour_close_time:
                  hour.branch_business_hour_close_time,

                branch_business_hour_is_closed:
                  hour.branch_business_hour_is_closed,
              },

              // Nếu ngày này đã được thiết lập
              update: {
                branch_business_hour_open_time:
                  hour.branch_business_hour_open_time,

                branch_business_hour_close_time:
                  hour.branch_business_hour_close_time,

                branch_business_hour_is_closed:
                  hour.branch_business_hour_is_closed,
              },
            });
          }

          // ========================================
          // GET UPDATED BUSINESS HOURS
          // ========================================

          const updatedBusinessHours =
            await tx.branch_Business_Hour.findMany({
              where: {
                branch_id: id,
              },

              orderBy: {
                branch_business_hour_day_of_week: 'asc',
              },
            });

          return {
            branch,

            businessHours: updatedBusinessHours,
          };
        },
        {
          maxWait: 5000,
          timeout: 10000,
        },
      );

      // ========================================
      // RETURN RESPONSE
      // ========================================

      return {
        success: true,

        message:
          'Cập nhật giờ hoạt động chi nhánh thành công.',

        data: {
          branch_id:
            result.branch.branch_id.toString(),

          branch_code:
            result.branch.branch_code,

          branch_name:
            result.branch.branch_name,

          businessHours: [...result.businessHours]
            .sort(
              (a, b) =>
                DAYS_OF_WEEK.indexOf(
                  a.branch_business_hour_day_of_week,
                ) -
                DAYS_OF_WEEK.indexOf(
                  b.branch_business_hour_day_of_week,
                ),
            )
            .map((hour) =>
              this.serializeBusinessHour(hour),
            ),

          is_configured: true,
        },
      };
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError
      ) {
        // FOREIGN KEY / RECORD NOT FOUND
        if (
          error.code === 'P2003' ||
          error.code === 'P2025'
        ) {
          throw new NotFoundException(
            'Không tìm thấy chi nhánh.',
          );
        }

        // TRANSACTION CONFLICT / UNIQUE CONSTRAINT
        if (
          error.code === 'P2034' ||
          error.code === 'P2002'
        ) {
          throw new ConflictException(
            'Giờ hoạt động đang được cập nhật. Vui lòng thử lại.',
          );
        }

        // TRANSACTION TIMEOUT
        if (error.code === 'P2028') {
          throw new ServiceUnavailableException(
            'Không thể hoàn tất cập nhật giờ hoạt động.',
          );
        }
      }

      throw error;
    }
  }
}