import {
  Injectable,
  BadRequestException,
  UnauthorizedException,
  ForbiddenException,
} from '@nestjs/common';

import type { Prisma } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';

// ============================================================
// INTERFACES
// ============================================================

interface WarrantySearchParams {
  warrantyCode?: string | string[];
  userId?: string | string[];
  limit?: string;
}

// ============================================================
// CONSTANTS
// ============================================================

const MAX_SEARCH_VALUES = 100;
const MAX_INT = 2147483647;

const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 10;

@Injectable()
export class SearchWarrantyService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  // ========================================================
  // NORMALIZE SEARCH VALUES
  // ========================================================

  private normalizeValues(
    values: unknown,
    fieldName: string,
  ): string[] {
    if (values === undefined) {
      return [];
    }

    const list = Array.isArray(values)
      ? values
      : [values];

    if (
      list.some(
        (value) =>
          typeof value !== 'string' ||
          !value.trim(),
      )
    ) {
      throw new BadRequestException(
        `${fieldName} phải là chuỗi không rỗng`,
      );
    }

    const normalized = (list as string[]).map(
      (value) => value.trim(),
    );

    return [...new Set(normalized)];
  }

  // ========================================================
  // VALIDATE POSITIVE INTEGER
  // ========================================================

  private isValidPositiveInt(
    value: unknown,
  ): value is string {
    return (
      typeof value === 'string' &&
      /^[1-9]\d{0,9}$/.test(value) &&
      Number(value) <= MAX_INT
    );
  }

  // ========================================================
  // PARSE POSITIVE INTEGER
  // ========================================================

  private parsePositiveInt(
    value: unknown,
    fieldName: string,
  ): number {
    if (!this.isValidPositiveInt(value)) {
      throw new BadRequestException(
        `${fieldName} phải là số nguyên dương hợp lệ`,
      );
    }

    return Number(value);
  }

  // ========================================================
  // 1. (GET) SEARCH WARRANTIES
  // ========================================================

  async searchWarranty(
    currentUserId: string | undefined,
    roles: unknown,
    params: WarrantySearchParams,
  ) {
    // ======================================================
    // 1. VALIDATE AUTHENTICATED USER ID
    // ======================================================

    if (!this.isValidPositiveInt(currentUserId)) {
      throw new UnauthorizedException(
        'Không xác định được tài khoản đăng nhập',
      );
    }

    const authenticatedUserId = Number(currentUserId);

    // ======================================================
    // 2. VALIDATE ROLES FROM JWT
    // ======================================================

    if (
      !Array.isArray(roles) ||
      roles.some((role) => typeof role !== 'string')
    ) {
      throw new ForbiddenException(
        'Không xác định được quyền của tài khoản',
      );
    }

    // Role 1: CUSTOMER
    const isCustomer = roles.includes('CUSTOMER');

    // Role 2: ADMIN
    const isAdmin = roles.includes('ADMIN');

    // Role 3: MANAGER
    const isManager = roles.includes('MANAGER');

    // Role 4: EMPLOYEE
    const isEmployee = roles.includes('EMPLOYEE');

    const canSearchAll =
      isAdmin ||
      isManager ||
      isEmployee;

    // ======================================================
    // 3. CHECK AUTHORIZATION
    // ======================================================

    if (!isCustomer && !canSearchAll) {
      throw new ForbiddenException(
        'Bạn không có quyền truy vấn thông tin bảo hành',
      );
    }

    // CUSTOMER luôn bị giới hạn quyền truy vấn bản thân.
    const isSelfOnly = isCustomer;

    // ======================================================
    // 4. NORMALIZE SEARCH PARAMETERS
    // ======================================================

    const warrantyCodes = this.normalizeValues(
      params.warrantyCode,
      'Mã phiếu bảo hành',
    );

    const userIds = this.normalizeValues(
      params.userId,
      'User ID',
    );

    // ======================================================
    // 5. VALIDATE SEARCH PARAMETERS
    // ======================================================

    const totalSearchValues =
      warrantyCodes.length +
      userIds.length;

    if (totalSearchValues > MAX_SEARCH_VALUES) {
      throw new BadRequestException(
        'Tối đa 100 giá trị tìm kiếm mỗi lần',
      );
    }

    // warranty_code có kiểu VARCHAR(50).
    if (
      warrantyCodes.some(
        (code) => code.length > 50,
      )
    ) {
      throw new BadRequestException(
        'Mã phiếu bảo hành không được vượt quá 50 ký tự',
      );
    }

    // ADMIN, MANAGER, EMPLOYEE phải cung cấp
    // ít nhất một định danh tìm kiếm.
    if (!isSelfOnly && totalSearchValues === 0) {
      throw new BadRequestException(
        'Vui lòng cung cấp warrantyCode hoặc userId',
      );
    }

    // ======================================================
    // 6. VALIDATE LIMIT
    // ======================================================

    const limit =
      params.limit === undefined
        ? DEFAULT_LIMIT
        : this.parsePositiveInt(params.limit, 'Limit');

    if (limit > MAX_LIMIT) {
      throw new BadRequestException(
        'Tối đa 10 phiếu bảo hành mỗi lần truy vấn',
      );
    }

    // ======================================================
    // 7. BUILD SEARCH CONDITIONS
    // ======================================================

    const conditions: Prisma.WarrantyWhereInput[] = [];

    // SEARCH BY WARRANTY CODE
    if (warrantyCodes.length > 0) {
      conditions.push({
        warranty_code: {
          in: warrantyCodes,
        },
      });
    }

    // SEARCH BY USER ID
    if (userIds.length > 0) {
      conditions.push({
        user_id: {
          in: userIds.map((id) =>
            this.parsePositiveInt(id, 'User ID'),
          ),
        },
      });
    }

    // ======================================================
    // 8. APPLY AUTHORIZATION
    // ======================================================

    const where: Prisma.WarrantyWhereInput = {
      // CUSTOMER chỉ truy vấn phiếu bảo hành của bản thân.
      ...(isSelfOnly
        ? {
            user_id: authenticatedUserId,
          }
        : {}),

      // Batch Search.
      ...(conditions.length > 0
        ? {
            OR: conditions,
          }
        : {}),
    };

    // ======================================================
    // 9. QUERY WARRANTIES
    // ======================================================

    const [total, warranties] =
      await this.prisma.$transaction([
        // COUNT TOTAL MATCHING WARRANTIES
        this.prisma.warranty.count({
          where,
        }),

        // GET LATEST WARRANTIES
        this.prisma.warranty.findMany({
          where,

          include: {
            // Trạng thái phiếu bảo hành
            status: true,

            // Danh sách yêu cầu bảo hành
            requests: {
              include: {
                // Loại yêu cầu bảo hành
                type: true,

                // Trạng thái yêu cầu bảo hành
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

          // Sắp xếp phiếu bảo hành mới nhất trước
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

    // ======================================================
    // 10. RETURN RESULT
    // ======================================================

    return {
      total,
      limit,
      returned: warranties.length,
      data: warranties,
    };
  }
}