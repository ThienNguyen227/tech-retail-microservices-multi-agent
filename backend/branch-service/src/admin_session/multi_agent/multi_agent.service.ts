import {
  Injectable,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';

import { Prisma, BranchStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';


// ==================== INTERFACES ====================

interface BranchListParams {
  search?: string;
  status?: string;
  limit?: string;
}

interface BranchDetailParams {
  branch_id?: string;
  branch_code?: string;
}


// ==================== CONSTANTS ====================

const MAX_BIGINT = BigInt('9223372036854775807');

const ADMIN_SESSION_ROLES = [
  'ADMIN',
  'MANAGER',
  'EMPLOYEE',
];

const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 50;


// ==================== SERVICE ====================

@Injectable()
export class AdminMultiAgentService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}


  // ========================================================
  // COMMON HELPERS
  // ========================================================

  // 1. VALIDATE ROLES

  private validateRoles(roles: unknown): void {
    if (
      !Array.isArray(roles) ||
      roles.some(
        (role) => typeof role !== 'string',
      )
    ) {
      throw new ForbiddenException(
        'Không xác định được quyền của tài khoản.',
      );
    }

    const hasAccess = ADMIN_SESSION_ROLES.some(
      (role) => roles.includes(role),
    );

    if (!hasAccess) {
      throw new ForbiddenException(
        'Bạn không có quyền sử dụng API này.',
      );
    }
  }


  // 2. VALIDATE BIGINT ID

  private isValidId(value: unknown): value is string {
    return (
      typeof value === 'string' &&
      /^[1-9]\d{0,18}$/.test(value) &&
      BigInt(value) <= MAX_BIGINT
    );
  }


  // 3. NORMALIZE TEXT

  private normalizeText(
    value: unknown,
    maxLength: number,
    fieldName: string,
  ): string | undefined {
    if (value === undefined) {
      return undefined;
    }

    if (
      typeof value !== 'string' ||
      !value.trim() ||
      value.trim().length > maxLength
    ) {
      throw new BadRequestException(
        `${fieldName} không hợp lệ.`,
      );
    }

    return value.trim();
  }


  // 4. PARSE LIMIT

  private parseLimit(value: unknown): number {
    if (value === undefined) {
      return DEFAULT_LIMIT;
    }

    if (
      typeof value !== 'string' ||
      !/^[1-9]\d*$/.test(value)
    ) {
      throw new BadRequestException(
        'Limit phải là số nguyên dương.',
      );
    }

    const limit = Number(value);

    if (
      !Number.isSafeInteger(limit) ||
      limit > MAX_LIMIT
    ) {
      throw new BadRequestException(
        `Limit không được vượt quá ${MAX_LIMIT}.`,
      );
    }

    return limit;
  }


  // 5. PARSE BRANCH STATUS

  private parseStatus(
    value: unknown,
  ): BranchStatus | undefined {
    if (value === undefined) {
      return undefined;
    }

    if (
      typeof value !== 'string' ||
      !Object.values(BranchStatus).includes(
        value as BranchStatus,
      )
    ) {
      throw new BadRequestException(
        'Trạng thái phải là ACTIVE, INACTIVE hoặc CLOSED.',
      );
    }

    return value as BranchStatus;
  }


  // 6. FORMAT BUSINESS HOUR

  private formatTime(value: Date | null): string | null {
    if (!value) {
      return null;
    }

    return value.toISOString().slice(11, 19);
  }


  // ========================================================
  // 1. (GET) BRANCH LIST
  // ========================================================

  async getBranchList(
    roles: unknown,
    params: BranchListParams,
  ) {
    // 1. CHECK ROLE

    this.validateRoles(roles);


    // 2. NORMALIZE SEARCH PARAMETERS

    const search = this.normalizeText(
      params.search,
      100,
      'search',
    );


    // 3. VALIDATE STATUS

    const status = this.parseStatus(
      params.status,
    );


    // 4. VALIDATE LIMIT

    const limit = this.parseLimit(
      params.limit,
    );


    // 5. BUILD QUERY CONDITIONS

    const where: Prisma.BranchWhereInput = {};

    if (status !== undefined) {
      where.branch_status = status;
    }

    if (search) {
      where.OR = [
        {
          branch_code: {
            contains: search,
            mode: 'insensitive',
          },
        },
        {
          branch_name: {
            contains: search,
            mode: 'insensitive',
          },
        },
      ];
    }


    // 6. QUERY BRANCHES

    const [total, branches] =
      await this.prisma.$transaction([
        this.prisma.branch.count({
          where,
        }),

        this.prisma.branch.findMany({
          where,

          select: {
            branch_id: true,
            branch_code: true,
            branch_name: true,
            branch_status: true,
          },

          orderBy: {
            branch_id: 'asc',
          },

          take: limit,
        }),
      ]);


    // 7. RETURN RESPONSE

    return {
      total,

      returned: branches.length,

      limit,

      branches: branches.map((branch) => ({
        ...branch,

        branch_id:
          branch.branch_id.toString(),
      })),
    };
  }


  // ========================================================
  // 2. (GET) BRANCH DETAIL
  // ========================================================

  async getBranchDetail(
    roles: unknown,
    params: BranchDetailParams,
  ) {
    // 1. CHECK ROLE

    this.validateRoles(roles);


    // 2. NORMALIZE PARAMETERS

    const branchId = this.normalizeText(
      params.branch_id,
      19,
      'branch_id',
    );

    const branchCode = this.normalizeText(
      params.branch_code,
      50,
      'branch_code',
    );


    // 3. VALIDATE SEARCH PARAMETERS

    if (!branchId && !branchCode) {
      throw new BadRequestException(
        'Vui lòng cung cấp branch_id hoặc branch_code.',
      );
    }

    if (branchId && branchCode) {
      throw new BadRequestException(
        'Chỉ được cung cấp branch_id hoặc branch_code.',
      );
    }


    // 4. BUILD QUERY CONDITIONS

    let where: Prisma.BranchWhereUniqueInput;

    if (branchId) {
      if (!this.isValidId(branchId)) {
        throw new BadRequestException(
          'Branch ID không hợp lệ.',
        );
      }

      where = {
        branch_id: BigInt(branchId),
      };
    } else {
      where = {
        branch_code: branchCode!,
      };
    }


    // 5. QUERY BRANCH DETAIL

    const branch =
      await this.prisma.branch.findUnique({
        where,

        select: {
          branch_id: true,
          branch_code: true,
          branch_name: true,
          branch_phone: true,
          branch_email: true,
          branch_status: true,
          branch_created_at: true,
          branch_updated_at: true,

          address: {
            select: {
              branch_address_id: true,
              branch_address_address_line: true,
              branch_address_ward: true,
              branch_address_province: true,
              branch_address_created_at: true,
              branch_address_updated_at: true,
            },
          },

          businessHours: {
            select: {
              branch_business_hour_id: true,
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


    // 6. HANDLE NOT FOUND

    if (!branch) {
      throw new NotFoundException(
        'Không tìm thấy thông tin chi nhánh.',
      );
    }


    // 7. RETURN RESPONSE

    return {
      ...branch,

      branch_id:
        branch.branch_id.toString(),

      address: branch.address
        ? {
            ...branch.address,

            branch_address_id:
              branch.address.branch_address_id.toString(),
          }
        : null,

      businessHours: branch.businessHours.map((hour) => ({
        ...hour,

        branch_business_hour_id:
          hour.branch_business_hour_id.toString(),

        branch_business_hour_open_time:
          this.formatTime(
            hour.branch_business_hour_open_time,
          ),

        branch_business_hour_close_time:
          this.formatTime(
            hour.branch_business_hour_close_time,
          ),
      })),
    };
  }
}