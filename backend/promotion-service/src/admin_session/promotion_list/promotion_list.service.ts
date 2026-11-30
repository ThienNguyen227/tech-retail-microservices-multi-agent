import {
  Injectable,
  InternalServerErrorException,
  UnauthorizedException,
  ForbiddenException,
  ServiceUnavailableException,
} from '@nestjs/common';

import axios from 'axios';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class PromotionListService {
  constructor(private readonly prisma: PrismaService) {}

  // 1. (GET) PROMOTION-LIST
  async getPromotionList(
    accessToken: string,
    search?: string,
    type?: string,
    status?: string,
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
          permission_name: 'promotion-list:read',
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
        'Bạn không có quyền xem danh sách khuyến mãi.',
      );
    }

    // =========================================
    // 2. GET PROMOTION LIST
    // =========================================

    try {
      const keyword = search?.trim();

      const where: Prisma.PromotionWhereInput = {
        ...(keyword && {
          OR: [
            {
              promotion_name: {
                contains: keyword,
                mode: 'insensitive',
              },
            },
            {
              promotion_description: {
                contains: keyword,
                mode: 'insensitive',
              },
            },
          ],
        }),

        ...(type && {
          promotion_type: {
            is: {
              promotion_type_code: type,
            },
          },
        }),

        ...(status && {
          promotion_status: {
            is: {
              promotion_status_code: status,
            },
          },
        }),
      };

      const [data, total] = await this.prisma.$transaction([
        this.prisma.promotion.findMany({
          where,

          include: {
            // =====================================
            // PROMOTION TYPE
            // =====================================

            promotion_type: {
              select: {
                promotion_type_id: true,
                promotion_type_code: true,
                promotion_type_name: true,
              },
            },

            // =====================================
            // PROMOTION STATUS
            // =====================================

            promotion_status: {
              select: {
                promotion_status_id: true,
                promotion_status_code: true,
                promotion_status_name: true,
              },
            },

            // =====================================
            // PROMOTION SKU
            // =====================================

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

            // =====================================
            // PROMOTION COUPON
            // =====================================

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

            // =====================================
            // COUNT SKU AND COUPON
            // =====================================

            _count: {
              select: {
                promotion_skus: true,
                promotion_coupons: true,
              },
            },
          },

          orderBy: {
            promotion_created_at: 'desc',
          },
        }),

        this.prisma.promotion.count({
          where,
        }),
      ]);

      // =========================================
      // 3. RETURN RESULT
      // =========================================

      return {
        success: true,
        message: 'Lấy danh sách chương trình khuyến mãi thành công.',
        total,
        data,
      };
    } catch (error) {
      console.error('GET PROMOTION LIST ERROR:', error);

      throw new InternalServerErrorException(
        'Không thể lấy danh sách chương trình khuyến mãi.',
      );
    }
  }
}