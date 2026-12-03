import {
  Injectable,
  BadRequestException,
  UnauthorizedException,
  ForbiddenException,
  NotFoundException,
  ConflictException,
  ServiceUnavailableException,
} from '@nestjs/common';

import { BranchStatus, Prisma } from '@prisma/client';

import axios from 'axios';

import { PrismaService } from '../../prisma/prisma.service';

import type {
  BranchListQueryDto,
  CreateBranchDto,
  UpdateBranchDto,
  UpdateBranchStatusDto,
} from './branch_management.controller';

// ========================================
// BRANCH RELATIONS
// ========================================

const BRANCH_INCLUDE = {
  address: true,
  businessHours: {
    orderBy: {
      branch_business_hour_day_of_week: 'asc',
    },
  },
} as const;

type BranchWithRelations = Prisma.BranchGetPayload<{
  include: typeof BRANCH_INCLUDE;
}>;

// ========================================
// SERVICE
// ========================================

@Injectable()
export class BranchManagementService {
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

    // Giới hạn BIGINT của PostgreSQL
    const maxBigInt = BigInt('9223372036854775807');

    if (id > maxBigInt) {
      throw new BadRequestException(
        'ID chi nhánh vượt quá giới hạn cho phép.',
      );
    }

    return id;
  }

  // ========================================
  // FORMAT BUSINESS HOUR
  // ========================================

  private formatTime(time: Date | null): string | null {
    if (!time) {
      return null;
    }

    return time.toISOString().slice(11, 19);
  }

  // ========================================
  // SERIALIZE BRANCH
  // ========================================

  private serializeBranch(branch: BranchWithRelations) {
    return {
      ...branch,

      branch_id: branch.branch_id.toString(),

      address: branch.address
        ? {
            ...branch.address,

            branch_address_id:
              branch.address.branch_address_id.toString(),

            branch_id:
              branch.address.branch_id.toString(),
          }
        : null,

      businessHours: branch.businessHours.map((hour) => ({
        ...hour,

        branch_business_hour_id:
          hour.branch_business_hour_id.toString(),

        branch_id: hour.branch_id.toString(),

        branch_business_hour_open_time: this.formatTime(
          hour.branch_business_hour_open_time,
        ),

        branch_business_hour_close_time: this.formatTime(
          hour.branch_business_hour_close_time,
        ),
      })),
    };
  }

  // ========================================
  // HANDLE PRISMA ERROR
  // ========================================

  private handleDatabaseError(error: unknown): never {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError
    ) {
      // UNIQUE CONSTRAINT
      if (error.code === 'P2002') {
        throw new ConflictException(
          'Mã chi nhánh đã tồn tại.',
        );
      }

      // RECORD NOT FOUND
      if (error.code === 'P2025') {
        throw new NotFoundException(
          'Không tìm thấy chi nhánh.',
        );
      }
    }

    throw error;
  }

  // ========================================
  // 1. (GET) BRANCH LIST
  // ========================================

  async getBranchList(
    accessToken: string,
    query: BranchListQueryDto,
  ) {
    await this.checkPermission(
      accessToken,
      'branch-list:read',
    );

    const {
      search,
      status,
      page = 1,
      limit = 20,
    } = query;

    const skip = (page - 1) * limit;

    const where: Prisma.BranchWhereInput = {};

    // ========================================
    // FILTER STATUS
    // ========================================

    if (status) {
      where.branch_status = status;
    }

    // ========================================
    // SEARCH BRANCH
    // ========================================

    const keyword = search?.trim();

    if (keyword) {
      where.OR = [
        {
          branch_code: {
            contains: keyword,
            mode: 'insensitive',
          },
        },
        {
          branch_name: {
            contains: keyword,
            mode: 'insensitive',
          },
        },
        {
          branch_phone: {
            contains: keyword,
          },
        },
        {
          branch_email: {
            contains: keyword,
            mode: 'insensitive',
          },
        },
        {
          address: {
            is: {
              OR: [
                {
                  branch_address_address_line: {
                    contains: keyword,
                    mode: 'insensitive',
                  },
                },
                {
                  branch_address_ward: {
                    contains: keyword,
                    mode: 'insensitive',
                  },
                },
                {
                  branch_address_province: {
                    contains: keyword,
                    mode: 'insensitive',
                  },
                },
              ],
            },
          },
        },
      ];
    }

    // ========================================
    // QUERY DATABASE
    // ========================================

    const [branches, total] =
      await this.prisma.$transaction(
        [
          this.prisma.branch.findMany({
            where,

            include: BRANCH_INCLUDE,

            orderBy: {
              branch_id: 'desc',
            },

            skip,
            take: limit,
          }),

          this.prisma.branch.count({
            where,
          }),
        ],
        {
          isolationLevel:
            Prisma.TransactionIsolationLevel.RepeatableRead,
        },
      );

    return {
      success: true,

      data: branches.map((branch) =>
        this.serializeBranch(branch),
      ),

      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  // ========================================
  // 2. (GET) BRANCH DETAIL
  // ========================================

  async getBranchDetail(
    accessToken: string,
    branchId: string,
  ) {
    await this.checkPermission(
      accessToken,
      'branch-detail:read',
    );

    const id = this.parseBranchId(branchId);

    const branch = await this.prisma.branch.findUnique({
      where: {
        branch_id: id,
      },

      include: BRANCH_INCLUDE,
    });

    if (!branch) {
      throw new NotFoundException(
        'Không tìm thấy chi nhánh.',
      );
    }

    return {
      success: true,
      data: this.serializeBranch(branch),
    };
  }

  // ========================================
  // 3. (POST) CREATE BRANCH
  // ========================================

  async createBranch(
    accessToken: string,
    dto: CreateBranchDto,
  ) {
    await this.checkPermission(
      accessToken,
      'branch:create',
    );

    try {
      const branch = await this.prisma.branch.create({
        data: {
          branch_code: dto.branch_code,
          branch_name: dto.branch_name,
          branch_phone: dto.branch_phone,
          branch_email: dto.branch_email,

          branch_status: BranchStatus.ACTIVE,
        },

        include: BRANCH_INCLUDE,
      });

      return {
        success: true,
        message: 'Thêm chi nhánh thành công.',
        data: this.serializeBranch(branch),
      };
    } catch (error) {
      this.handleDatabaseError(error);
    }
  }

  // ========================================
  // 4. (PATCH) UPDATE BRANCH
  // ========================================

  async updateBranch(
    accessToken: string,
    branchId: string,
    dto: UpdateBranchDto,
  ) {
    await this.checkPermission(
      accessToken,
      'branch:update',
    );

    const id = this.parseBranchId(branchId);

    const data: Prisma.BranchUpdateInput = {};

    // ========================================
    // BUILD UPDATE DATA
    // ========================================

    if (dto.branch_code !== undefined) {
      data.branch_code = dto.branch_code;
    }

    if (dto.branch_name !== undefined) {
      data.branch_name = dto.branch_name;
    }

    if (dto.branch_phone !== undefined) {
      data.branch_phone = dto.branch_phone;
    }

    if (dto.branch_email !== undefined) {
      data.branch_email = dto.branch_email;
    }

    if (Object.keys(data).length === 0) {
      throw new BadRequestException(
        'Không có thông tin cần cập nhật.',
      );
    }

    // ========================================
    // UPDATE DATABASE
    // ========================================

    try {
      const branch = await this.prisma.branch.update({
        where: {
          branch_id: id,
        },

        data,

        include: BRANCH_INCLUDE,
      });

      return {
        success: true,
        message: 'Cập nhật chi nhánh thành công.',
        data: this.serializeBranch(branch),
      };
    } catch (error) {
      this.handleDatabaseError(error);
    }
  }

  // ========================================
  // 5. (PATCH) UPDATE BRANCH STATUS
  // ========================================

  async updateBranchStatus(
    accessToken: string,
    branchId: string,
    dto: UpdateBranchStatusDto,
  ) {
    await this.checkPermission(
      accessToken,
      'branch-status:update',
    );

    const id = this.parseBranchId(branchId);

    try {
      const branch = await this.prisma.branch.update({
        where: {
          branch_id: id,
        },

        data: {
          branch_status: dto.branch_status,
        },

        include: BRANCH_INCLUDE,
      });

      return {
        success: true,
        message: 'Cập nhật trạng thái chi nhánh thành công.',
        data: this.serializeBranch(branch),
      };
    } catch (error) {
      this.handleDatabaseError(error);
    }
  }
}