import {
  Injectable,
  InternalServerErrorException,
  UnauthorizedException,
  ForbiddenException,
  ServiceUnavailableException,
  BadRequestException,
  NotFoundException,
  ConflictException,
  HttpException,
} from '@nestjs/common';

import axios from 'axios';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class UpdatePromotionService {
  constructor(private readonly prisma: PrismaService) {}

  // 1. (PATCH) UPDATE PROMOTION
  async updatePromotion(
    accessToken: string,
    promotionId: number,
    payload: {
      promotion_name?: string;
      promotion_description?: string;
      promotion_start_at?: string;
      promotion_end_at?: string;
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
          permission_name: 'promotion:update',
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
        'Bạn không có quyền cập nhật chương trình khuyến mãi.',
      );
    }

    // =========================================
    // 2. VALIDATE INPUT
    // =========================================

    if (!Number.isInteger(promotionId) || promotionId <= 0) {
      throw new BadRequestException(
        'ID chương trình khuyến mãi không hợp lệ.',
      );
    }

    if (
      payload.promotion_name === undefined &&
      payload.promotion_description === undefined &&
      payload.promotion_start_at === undefined &&
      payload.promotion_end_at === undefined
    ) {
      throw new BadRequestException(
        'Không có thông tin cần cập nhật.',
      );
    }

    try {
      const updatedPromotion = await this.prisma.$transaction(
        async (tx) => {
          // =========================================
          // 3. CHECK PROMOTION
          // =========================================

          const promotion = await tx.promotion.findUnique({
            where: {
              promotion_id: promotionId,
            },

            include: {
              promotion_status: true,
            },
          });

          if (!promotion) {
            throw new NotFoundException(
              'Chương trình khuyến mãi không tồn tại.',
            );
          }

          // =========================================
          // 4. CHECK PROMOTION STATUS
          // =========================================

          const statusCode =
            promotion.promotion_status.promotion_status_code;

          if (!['DRAFT', 'SCHEDULED'].includes(statusCode)) {
            throw new BadRequestException(
              'Chỉ được phép cập nhật chương trình khuyến mãi ở trạng thái DRAFT hoặc SCHEDULED.',
            );
          }

          // =========================================
          // 5. NORMALIZE DATA
          // =========================================

          const promotionName =
            payload.promotion_name !== undefined
              ? payload.promotion_name.trim()
              : promotion.promotion_name;

          const promotionDescription =
            payload.promotion_description !== undefined
              ? payload.promotion_description.trim()
              : promotion.promotion_description;

          const startAt =
            payload.promotion_start_at !== undefined
              ? new Date(payload.promotion_start_at)
              : promotion.promotion_start_at;

          const endAt =
            payload.promotion_end_at !== undefined
              ? new Date(payload.promotion_end_at)
              : promotion.promotion_end_at;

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

          // =========================================
          // 6. UPDATE PROMOTION
          // =========================================

          return tx.promotion.update({
            where: {
              promotion_id: promotionId,
            },

            data: {
              promotion_name: promotionName,
              promotion_description: promotionDescription,
              promotion_start_at: startAt,
              promotion_end_at: endAt,
            },

            include: {
              // PROMOTION TYPE
              promotion_type: {
                select: {
                  promotion_type_id: true,
                  promotion_type_code: true,
                  promotion_type_name: true,
                },
              },

              // PROMOTION STATUS
              promotion_status: {
                select: {
                  promotion_status_id: true,
                  promotion_status_code: true,
                  promotion_status_name: true,
                },
              },

              // PROMOTION SKU
              promotion_skus: {
                include: {
                  promotion_discount_type: {
                    select: {
                      promotion_discount_type_id: true,
                      promotion_discount_type_code: true,
                      promotion_discount_type_name: true,
                    },
                  },
                },

                orderBy: {
                  promotion_sku_id: 'asc',
                },
              },

              // PROMOTION COUPON
              promotion_coupons: {
                include: {
                  promotion_discount_type: {
                    select: {
                      promotion_discount_type_id: true,
                      promotion_discount_type_code: true,
                      promotion_discount_type_name: true,
                    },
                  },
                },

                orderBy: {
                  promotion_coupon_id: 'asc',
                },
              },

              // COUNT SKU AND COUPON
              _count: {
                select: {
                  promotion_skus: true,
                  promotion_coupons: true,
                },
              },
            },
          });
        },
        {
          isolationLevel:
            Prisma.TransactionIsolationLevel.Serializable,
        },
      );

      // =========================================
      // 7. RETURN RESULT
      // =========================================

      return {
        success: true,
        message: 'Cập nhật chương trình khuyến mãi thành công.',
        data: updatedPromotion,
      };
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }

      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2034'
      ) {
        throw new ConflictException(
          'Chương trình khuyến mãi đang được cập nhật. Vui lòng tải lại dữ liệu và thử lại.',
        );
      }

      console.error('UPDATE PROMOTION ERROR:', error);

      throw new InternalServerErrorException(
        'Không thể cập nhật chương trình khuyến mãi.',
      );
    }
  }
}