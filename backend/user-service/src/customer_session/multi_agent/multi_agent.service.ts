import {
  Injectable,
  UnauthorizedException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';

import { Prisma } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';

import type {
  UpdateAccountInformationDto,
} from './multi_agent.controller';


@Injectable()
export class MultiAgentService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}


  // 1. (GET) ACCOUNT-INFORMATION

  async getAccountInformation(userId: string) {
    const user = await this.prisma.users.findUnique({
      where: {
        user_id: BigInt(userId),
      },
      select: {
        user_id: true,
        user_name: true,
        user_email: true,
        user_phone: true,
        user_type: true,
        user_status: true,
        user_created_at: true,
        user_updated_at: true,

        User_Roles: {
          select: {
            role: {
              select: {
                role_name: true,
              },
            },
          },
        },
      },
    });

    if (!user) {
      throw new UnauthorizedException(
        'Tài khoản không tồn tại!',
      );
    }
    const { User_Roles, ...account } = user;

    return {
      ...account,

      user_id: account.user_id.toString(),

      roles: User_Roles.map(
        (item) => item.role.role_name,
      ),
    };
  }


  // 2. (PATCH) ACCOUNT-INFORMATION

  async updateAccountInformation(
    userId: string,
    dto: UpdateAccountInformationDto,
  ) {

    const id = BigInt(userId);


    // ==================== 1. VALIDATE INPUT ====================

    if (!dto.user_name && !dto.user_phone) {

      throw new BadRequestException(
        'Vui lòng cung cấp ít nhất một thông tin cần cập nhật!',
      );
    }


    // ==================== 2. CHECK PHONE NUMBER ====================

    if (dto.user_phone) {

      const phoneOwner = await this.prisma.users.findUnique({

        where: {
          user_phone: dto.user_phone,
        },

        select: {
          user_id: true,
        },
      });


      if (phoneOwner && phoneOwner.user_id !== id) {

        throw new ConflictException(
          'Số điện thoại đã được sử dụng!',
        );
      }
    }


    // ==================== 3. UPDATE ACCOUNT ====================

    try {

      const user = await this.prisma.users.update({

        where: {
          user_id: id,
        },

        data: {

          ...(dto.user_name
            ? { user_name: dto.user_name }
            : {}),

          ...(dto.user_phone
            ? { user_phone: dto.user_phone }
            : {}),
        },

        select: {
          user_id: true,
          user_name: true,
          user_email: true,
          user_phone: true,
          user_type: true,
          user_status: true,
          user_created_at: true,
          user_updated_at: true,

          User_Roles: {
            select: {
              role: {
                select: {
                  role_name: true,
                },
              },
            },
          },
        },
      });


      // ==================== 4. RETURN RESPONSE ====================

      const { User_Roles, ...account } = user;


      return {
        ...account,

        user_id: account.user_id.toString(),

        roles: User_Roles.map(
          (item) => item.role.role_name,
        ),
      };


    } catch (error) {

      if (
        error instanceof Prisma.PrismaClientKnownRequestError
      ) {

        if (error.code === 'P2002') {

          throw new ConflictException(
            'Số điện thoại đã được sử dụng!',
          );
        }


        if (error.code === 'P2025') {

          throw new UnauthorizedException(
            'Tài khoản không tồn tại!',
          );
        }
      }

      throw error;
    }
  }
}