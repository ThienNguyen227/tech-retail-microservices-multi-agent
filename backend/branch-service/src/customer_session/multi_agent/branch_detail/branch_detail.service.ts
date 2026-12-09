import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { BranchStatus } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';

@Injectable()
export class BranchDetailService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  // ========================================================
  // GET BRANCH DETAIL BY ID
  // ========================================================

  async findBranchDetail(branchId: string) {
    // 1. VALIDATE BRANCH ID

    if (
      !/^[1-9]\d*$/.test(branchId) ||
      branchId.length > 19 ||
      BigInt(branchId) > 9223372036854775807n
    ) {
      throw new BadRequestException(
        'Branch ID không hợp lệ.',
      );
    }

    // 2. FIND BRANCH DETAIL

    const branch = await this.prisma.branch.findUnique({
      where: {
        branch_id: BigInt(branchId),
      },

      select: {
        branch_id: true,
        branch_code: true,
        branch_name: true,
        branch_phone: true,
        branch_email: true,
        branch_status: true,

        address: {
          select: {
            branch_address_address_line: true,
            branch_address_ward: true,
            branch_address_province: true,
          },
        },

        businessHours: {
          select: {
            branch_business_hour_day_of_week: true,
            branch_business_hour_open_time: true,
            branch_business_hour_close_time: true,
            branch_business_hour_is_closed: true,
          },

          orderBy: {
            branch_business_hour_day_of_week: 'asc',
          },
        },
      },
    });

    // 3. CHECK BRANCH EXISTS

    if (!branch) {
      throw new NotFoundException(
        'Không tìm thấy chi nhánh.',
      );
    }

    // 4. CHECK BRANCH STATUS

    if (branch.branch_status !== BranchStatus.ACTIVE) {
      throw new ConflictException(
        'Chi nhánh hiện không hoạt động.',
      );
    }

    // 5. CHECK BRANCH ADDRESS

    if (!branch.address) {
      throw new NotFoundException(
        'Chi nhánh chưa có thông tin địa chỉ.',
      );
    }

    // 6. FORMAT BUSINESS HOURS

    const businessHours = branch.businessHours.map((item) => {
      const isClosed =
        item.branch_business_hour_is_closed;

      return {
        dayOfWeek:
          item.branch_business_hour_day_of_week,

        openTime: isClosed
          ? null
          : this.formatTime(
              item.branch_business_hour_open_time,
            ),

        closeTime: isClosed
          ? null
          : this.formatTime(
              item.branch_business_hour_close_time,
            ),

        isClosed,
      };
    });

    // 7. RETURN BRANCH DETAIL

    return {
      success: true,

      data: {
        branchId: branch.branch_id.toString(),

        branchCode: branch.branch_code,

        branchName: branch.branch_name,

        branchPhone: branch.branch_phone,

        branchEmail: branch.branch_email,

        branchStatus: branch.branch_status,

        addressLine:
          branch.address.branch_address_address_line,

        ward:
          branch.address.branch_address_ward,

        province:
          branch.address.branch_address_province,

        businessHours,
      },
    };
  }

  // ========================================================
  // FORMAT TIME (HH:mm:ss)
  // ========================================================

  private formatTime(value: Date | null): string | null {
    if (!value) {
      return null;
    }

    return value.toISOString().slice(11, 19);
  }
}