import {
  Injectable,
  BadRequestException,
  UnauthorizedException,
  ForbiddenException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';

import { Prisma } from '@prisma/client';

import axios from 'axios';

import { PrismaService } from '../../prisma/prisma.service';

import type {
  UpsertBranchAddressDto,
} from './branch_address.controller';

// ========================================
// SERVICE
// ========================================

@Injectable()
export class BranchAddressService {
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
  // 1. (PUT) CREATE OR UPDATE BRANCH ADDRESS
  // ========================================

  async upsertBranchAddress(
    accessToken: string,
    branchId: string,
    dto: UpsertBranchAddressDto,
  ) {
    // ========================================
    // CHECK PERMISSION
    // ========================================

    await this.checkPermission(
      accessToken,
      'branch-address:update',
    );

    // ========================================
    // VALIDATE BRANCH ID
    // ========================================

    const id = this.parseBranchId(branchId);

    // ========================================
    // PREPARE ADDRESS DATA
    // ========================================

    const addressData = {
      branch_address_address_line:
        dto.branch_address_address_line,

      branch_address_ward:
        dto.branch_address_ward,

      branch_address_province:
        dto.branch_address_province,
    };

    // ========================================
    // CREATE OR UPDATE ADDRESS
    // ========================================

    try {
      const address =
        await this.prisma.branch_Address.upsert({
          where: {
            branch_id: id,
          },

          // Nếu chưa có địa chỉ
          create: {
            branch_id: id,
            ...addressData,
          },

          // Nếu đã có địa chỉ
          update: {
            ...addressData,
          },
        });

      // ========================================
      // RETURN RESPONSE
      // ========================================

      return {
        success: true,

        message: 'Lưu địa chỉ chi nhánh thành công.',

        data: {
          ...address,

          branch_address_id:
            address.branch_address_id.toString(),

          branch_id:
            address.branch_id.toString(),
        },
      };
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError
      ) {
        // FOREIGN KEY CONSTRAINT
        // RECORD NOT FOUND

        if (
          error.code === 'P2003' ||
          error.code === 'P2025'
        ) {
          throw new NotFoundException(
            'Không tìm thấy chi nhánh.',
          );
        }
      }

      throw error;
    }
  }
}