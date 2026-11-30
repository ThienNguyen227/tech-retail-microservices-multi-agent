import {
  Injectable,
  InternalServerErrorException,
  UnauthorizedException,
  ForbiddenException,
  ServiceUnavailableException,
  BadRequestException,
  HttpException,
} from '@nestjs/common';

import axios from 'axios';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class CreatePromotionService {
  constructor(private readonly prisma: PrismaService) {}

  // 1. (POST) CREATE PROMOTION
  async createPromotion(
    accessToken: string,
    payload: {
      promotion_name: string;
      promotion_description: string;
      promotion_start_at: string;
      promotion_end_at: string;
      promotion_promotion_type_id: number;
    },
  ) {
    // =========================================
    // 1. CHECK PERMISSION
    // =========================================

    const userServiceUrl = process.env.USER_SERVICE_URL;

    if (!userServiceUrl) {
      throw new ServiceUnavailableException(
        'Chưa cấu hình địa chỉ user-service.',
      );
    }

    let allowed: boolean;

    try {
      const response = await axios.post<{ allowed: boolean }>(
        `${userServiceUrl}/api/v1/admin-session/user-service/check-permission`,
        {
          permission_name: 'promotion:create',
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
        'Không thể xác minh quyền truy cập từ user-service.',
      );
    }

    if (allowed !== true) {
      throw new ForbiddenException(
        'Bạn không có quyền tạo chương trình khuyến mãi.',
      );
    }

    // =========================================
    // 2. VALIDATE INPUT
    // =========================================

    const promotionName = payload.promotion_name.trim();

    const promotionDescription =
      payload.promotion_description.trim();

    const startAt = new Date(payload.promotion_start_at);
    const endAt = new Date(payload.promotion_end_at);

    if (!promotionName) {
      throw new BadRequestException(
        'Tên chương trình khuyến mãi không được để trống.',
      );
    }

    if (!promotionDescription) {
      throw new BadRequestException(
        'Mô tả chương trình khuyến mãi không được để trống.',
      );
    }

    if (
      Number.isNaN(startAt.getTime()) ||
      Number.isNaN(endAt.getTime())
    ) {
      throw new BadRequestException(
        'Thời gian chương trình khuyến mãi không hợp lệ.',
      );
    }

    if (endAt.getTime() <= startAt.getTime()) {
      throw new BadRequestException(
        'Thời gian kết thúc phải lớn hơn thời gian bắt đầu.',
      );
    }

    try {
      // =========================================
      // 3. CHECK PROMOTION TYPE
      // =========================================

      const promotionType =
        await this.prisma.promotionType.findUnique({
          where: {
            promotion_type_id:
              payload.promotion_promotion_type_id,
          },
        });

      if (!promotionType) {
        throw new BadRequestException(
          'Loại chương trình khuyến mãi không tồn tại.',
        );
      }

      if (
        !['DIRECT_DISCOUNT', 'COUPON'].includes(
          promotionType.promotion_type_code,
        )
      ) {
        throw new BadRequestException(
          'Loại chương trình khuyến mãi không được hỗ trợ.',
        );
      }

      // =========================================
      // 4. GET DEFAULT STATUS (DRAFT)
      // =========================================

      const draftStatus =
        await this.prisma.promotionStatus.findUnique({
          where: {
            promotion_status_code: 'DRAFT',
          },
        });

      if (!draftStatus) {
        throw new InternalServerErrorException(
          'Không tìm thấy trạng thái DRAFT của chương trình khuyến mãi.',
        );
      }

      // =========================================
      // 5. CREATE PROMOTION
      // =========================================

      const promotion = await this.prisma.promotion.create({
        data: {
          promotion_name: promotionName,

          promotion_description: promotionDescription,

          promotion_start_at: startAt,

          promotion_end_at: endAt,

          promotion_promotion_type_id:
            promotionType.promotion_type_id,

          promotion_status_id:
            draftStatus.promotion_status_id,
        },

        include: {
          promotion_type: {
            select: {
              promotion_type_id: true,
              promotion_type_code: true,
              promotion_type_name: true,
            },
          },

          promotion_status: {
            select: {
              promotion_status_id: true,
              promotion_status_code: true,
              promotion_status_name: true,
            },
          },

          _count: {
            select: {
              promotion_skus: true,
              promotion_coupons: true,
            },
          },
        },
      });

      // =========================================
      // 6. RETURN RESULT
      // =========================================

      return {
        success: true,
        message: 'Tạo chương trình khuyến mãi thành công.',
        data: promotion,
      };
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }

      console.error('CREATE PROMOTION ERROR:', error);

      throw new InternalServerErrorException(
        'Không thể tạo chương trình khuyến mãi.',
      );
    }
  }
}