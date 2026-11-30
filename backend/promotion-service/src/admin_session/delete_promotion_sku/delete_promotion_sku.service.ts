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
export class DeletePromotionSkuService {
  constructor(private readonly prisma: PrismaService) {}

  // 1. (DELETE) DELETE PROMOTION SKU
  async deletePromotionSku(
    accessToken: string,
    skuId: number,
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
          permission_name: 'promotion-sku:delete',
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
        'Bạn không có quyền xóa SKU khuyến mãi.',
      );
    }

    // =========================================
    // 2. VALIDATE INPUT
    // =========================================

    if (!Number.isInteger(skuId) || skuId <= 0) {
      throw new BadRequestException(
        'ID SKU khuyến mãi không hợp lệ.',
      );
    }

    try {
      const result = await this.prisma.$transaction(
        async (tx) => {
          // =========================================
          // 3. CHECK PROMOTION SKU
          // =========================================

          const promotionSku =
            await tx.promotionSKU.findUnique({
              where: {
                promotion_sku_id: skuId,
              },

              include: {
                promotion: {
                  include: {
                    promotion_type: true,
                    promotion_status: true,
                  },
                },
              },
            });

          if (!promotionSku) {
            throw new NotFoundException(
              'SKU khuyến mãi không tồn tại.',
            );
          }

          // =========================================
          // 4. CHECK PROMOTION TYPE
          // =========================================

          const promotion = promotionSku.promotion;

          if (
            promotion.promotion_type.promotion_type_code !==
            'DIRECT_DISCOUNT'
          ) {
            throw new BadRequestException(
              'Chương trình không phải loại giảm giá trực tiếp.',
            );
          }

          // =========================================
          // 5. CHECK PROMOTION STATUS
          // =========================================

          const statusCode =
            promotion.promotion_status.promotion_status_code;

          if (!['DRAFT', 'SCHEDULED'].includes(statusCode)) {
            throw new BadRequestException(
              'Chỉ được phép xóa SKU khi chương trình ở trạng thái DRAFT hoặc SCHEDULED.',
            );
          }

          // =========================================
          // 6. DELETE PROMOTION SKU
          // =========================================

          await tx.promotionSKU.delete({
            where: {
              promotion_sku_id: skuId,
            },
          });

          // =========================================
          // 7. UPDATE AND RETURN PROMOTION
          // =========================================

          const updatedPromotion =
            await tx.promotion.update({
              where: {
                promotion_id:
                  promotionSku.promotion_sku_promotion_id,
              },

              data: {
                promotion_updated_at: new Date(),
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

                // COUNT
                _count: {
                  select: {
                    promotion_skus: true,
                    promotion_coupons: true,
                  },
                },
              },
            });

          return {
            deletedSkuId: promotionSku.promotion_sku_id,
            deletedSku: promotionSku.promotion_sku_sku,
            promotion: updatedPromotion,
          };
        },

        {
          isolationLevel:
            Prisma.TransactionIsolationLevel.Serializable,
        },
      );

      // =========================================
      // 8. RETURN RESULT
      // =========================================

      return {
        success: true,
        message: `Xóa SKU ${result.deletedSku} khỏi chương trình khuyến mãi thành công.`,
        deletedSkuId: result.deletedSkuId,
        deletedSku: result.deletedSku,
        data: result.promotion,
      };
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }

      if (
        error instanceof Prisma.PrismaClientKnownRequestError
      ) {
        if (error.code === 'P2025') {
          throw new NotFoundException(
            'SKU hoặc chương trình khuyến mãi không còn tồn tại.',
          );
        }

        if (error.code === 'P2034') {
          throw new ConflictException(
            'Chương trình đang được cập nhật. Vui lòng tải lại dữ liệu và thử lại.',
          );
        }
      }

      console.error('DELETE PROMOTION SKU ERROR:', error);

      throw new InternalServerErrorException(
        'Không thể xóa SKU khỏi chương trình khuyến mãi.',
      );
    }
  }
}