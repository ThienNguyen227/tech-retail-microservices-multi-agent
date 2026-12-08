import {
  Injectable,
  BadRequestException,
  UnauthorizedException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';

import type { Prisma } from '@prisma/client';

import { PrismaService } from '../../../prisma/prisma.service';

// ============================================================
// INTERFACES
// ============================================================

interface WarrantyListParams {
  status?: string;
  limit?: string;
}

interface WarrantyDetailParams {
  warrantyCode: string;
}

// ============================================================
// CONSTANTS
// ============================================================

const MAX_INT = 2147483647;

const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 10;

const WARRANTY_STATUSES = ['ACTIVE', 'EXPIRED'];

@Injectable()
export class WarrantyInformationService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  // ==========================================================
  // VALIDATE AUTHENTICATED CUSTOMER
  // ==========================================================

  private validateCustomer(
    currentUserId: unknown,
    roles: unknown,
  ): number {
    if (
      typeof currentUserId !== 'string' ||
      !/^[1-9]\d{0,9}$/.test(currentUserId) ||
      Number(currentUserId) > MAX_INT
    ) {
      throw new UnauthorizedException(
        'Không xác định được tài khoản đăng nhập',
      );
    }

    if (
      !Array.isArray(roles) ||
      roles.some((role) => typeof role !== 'string') ||
      !roles.includes('CUSTOMER')
    ) {
      throw new ForbiddenException(
        'Bạn không có quyền truy vấn thông tin bảo hành',
      );
    }

    return Number(currentUserId);
  }

  // ==========================================================
  // VALIDATE LIMIT
  // ==========================================================

  private validateLimit(value: unknown): number {
    if (value === undefined) {
      return DEFAULT_LIMIT;
    }

    if (
      typeof value !== 'string' ||
      !/^[1-9]\d{0,9}$/.test(value) ||
      Number(value) > MAX_LIMIT
    ) {
      throw new BadRequestException(
        'Limit phải là số nguyên từ 1 đến 10',
      );
    }

    return Number(value);
  }

  // ==========================================================
  // VALIDATE WARRANTY STATUS
  // ==========================================================

  private validateStatus(
    value: unknown,
  ): string | undefined {
    if (value === undefined) {
      return undefined;
    }

    if (typeof value !== 'string') {
      throw new BadRequestException(
        'Trạng thái bảo hành không hợp lệ',
      );
    }

    const status = value.trim().toUpperCase();

    if (!WARRANTY_STATUSES.includes(status)) {
      throw new BadRequestException(
        'Trạng thái bảo hành phải là ACTIVE hoặc EXPIRED',
      );
    }

    return status;
  }

  // ==========================================================
  // VALIDATE WARRANTY CODE
  // ==========================================================

  private validateWarrantyCode(value: unknown): string {
    if (
      typeof value !== 'string' ||
      !value.trim()
    ) {
      throw new BadRequestException(
        'Vui lòng cung cấp mã phiếu bảo hành',
      );
    }

    const warrantyCode = value.trim();

    if (warrantyCode.length > 50) {
      throw new BadRequestException(
        'Mã phiếu bảo hành không được vượt quá 50 ký tự',
      );
    }

    return warrantyCode;
  }

  // ==========================================================
  // 1. (GET) WARRANTY LIST
  // ==========================================================

  async getWarrantyList(
    currentUserId: unknown,
    roles: unknown,
    params: WarrantyListParams,
  ) {
    // 1. VALIDATE CUSTOMER
    const userId = this.validateCustomer(
      currentUserId,
      roles,
    );

    // 2. VALIDATE PARAMETERS
    const limit = this.validateLimit(params.limit);
    const status = this.validateStatus(params.status);

    // 3. BUILD QUERY CONDITIONS
    const where: Prisma.WarrantyWhereInput = {
      user_id: userId,

      ...(status !== undefined
        ? {
            status: {
              is: {
                warranty_status_code: status,
              },
            },
          }
        : {}),
    };

    // 4. QUERY WARRANTIES
    const [total, warranties] =
      await this.prisma.$transaction([
        this.prisma.warranty.count({
          where,
        }),

        this.prisma.warranty.findMany({
          where,

          include: {
            status: true,
          },

          orderBy: [
            {
              warranty_created_at: 'desc',
            },
            {
              warranty_id: 'desc',
            },
          ],

          take: limit,
        }),
      ]);

    // 5. RETURN RESULT
    return {
      total,
      limit,
      returned: warranties.length,
      data: warranties,
    };
  }

  // ==========================================================
  // 2. (GET) WARRANTY DETAIL
  // ==========================================================

  async getWarrantyDetail(
    currentUserId: unknown,
    roles: unknown,
    params: WarrantyDetailParams,
  ) {
    // 1. VALIDATE CUSTOMER
    const userId = this.validateCustomer(
      currentUserId,
      roles,
    );

    // 2. VALIDATE WARRANTY CODE
    const warrantyCode = this.validateWarrantyCode(
      params.warrantyCode,
    );

    // 3. QUERY WARRANTY
    const warranty = await this.prisma.warranty.findFirst({
      where: {
        user_id: userId,
        warranty_code: warrantyCode,
      },

      include: {
        // WARRANTY STATUS
        status: true,

        // WARRANTY REQUESTS
        requests: {
          include: {
            type: true,
            status: true,
          },

          orderBy: [
            {
              warranty_request_created_at: 'desc',
            },
            {
              warranty_request_id: 'desc',
            },
          ],
        },
      },
    });

    // 4. CHECK WARRANTY
    if (!warranty) {
      throw new NotFoundException(
        'Không tìm thấy phiếu bảo hành',
      );
    }

    // 5. RETURN RESULT
    return warranty;
  }
}