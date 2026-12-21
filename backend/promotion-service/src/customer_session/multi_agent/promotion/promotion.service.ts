import {
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../../../prisma/prisma.service';

@Injectable()
export class MultiAgentPromotionService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  // 1. ACTIVE PROMOTION CONDITION
  private getActivePromotionCondition() {
    const now = new Date();

    return {
      promotion_status: {
        promotion_status_code: 'ACTIVE',
      },

      promotion_start_at: {
        lte: now,
      },

      promotion_end_at: {
        gt: now,
      },
    };
  }

  // 2. COMMON PROMOTION SELECT
  private readonly promotionSelect = {
    promotion_id: true,
    promotion_name: true,
    promotion_description: true,
    promotion_start_at: true,
    promotion_end_at: true,

    promotion_type: {
      select: {
        promotion_type_code: true,
      },
    },
  } as const;

  // 3. (GET) PROMOTION LIST
  async getAllPromotions() {
    const promotions = await this.prisma.promotion.findMany({
      select: this.promotionSelect,

      where: this.getActivePromotionCondition(),

      orderBy: {
        promotion_id: 'desc',
      },
    });

    return promotions.map((promotion) => ({
      promotion_id: promotion.promotion_id,

      promotion_name: promotion.promotion_name,

      promotion_description: promotion.promotion_description,

      promotion_start_at: promotion.promotion_start_at,

      promotion_end_at: promotion.promotion_end_at,

      promotion_type:
        promotion.promotion_type.promotion_type_code,
    }));
  }

  // 4. (GET) PROMOTION DETAIL
  async getPromotionDetail(promotionId: number) {
    const promotion = await this.prisma.promotion.findFirst({
      where: {
        promotion_id: promotionId,
        ...this.getActivePromotionCondition(),
      },

      select: {
        ...this.promotionSelect,

        promotion_skus: {
          select: {
            promotion_sku_sku: true,
            promotion_sku_discount_value: true,

            promotion_discount_type: {
              select: {
                promotion_discount_type_code: true,
              },
            },
          },
        },

        promotion_coupons: {
          select: {
            promotion_coupon_id: true,
            promotion_coupon_code: true,
            promotion_coupon_value: true,
            promotion_coupon_min_order_value: true,
            promotion_coupon_max_discount_value: true,
            promotion_coupon_usage_limit: true,
            promotion_coupon_used_count: true,

            promotion_discount_type: {
              select: {
                promotion_discount_type_code: true,
              },
            },
          },
        },
      },
    });

    if (!promotion) {
      throw new NotFoundException(
        'Chương trình khuyến mãi không tồn tại hoặc không còn diễn ra.',
      );
    }

    const promotionType =
      promotion.promotion_type.promotion_type_code;

    return {
      promotion_id: promotion.promotion_id,

      promotion_name: promotion.promotion_name,

      promotion_description: promotion.promotion_description,

      promotion_start_at: promotion.promotion_start_at,

      promotion_end_at: promotion.promotion_end_at,

      promotion_type: promotionType,

      promotion_skus:
        promotionType === 'DIRECT_DISCOUNT'
          ? promotion.promotion_skus.map((item) => ({
              sku: item.promotion_sku_sku,

              discount_value: Number(
                item.promotion_sku_discount_value,
              ),

              discount_type:
                item.promotion_discount_type
                  .promotion_discount_type_code,
            }))
          : [],

      promotion_coupons:
        promotionType === 'COUPON'
          ? promotion.promotion_coupons
              .filter(
                (coupon) =>
                  coupon.promotion_coupon_used_count <
                  coupon.promotion_coupon_usage_limit,
              )
              .map((coupon) => ({
                coupon_id: coupon.promotion_coupon_id,

                coupon_code: coupon.promotion_coupon_code,

                discount_value: Number(
                  coupon.promotion_coupon_value,
                ),

                discount_type:
                  coupon.promotion_discount_type
                    .promotion_discount_type_code,

                min_order_value: Number(
                  coupon.promotion_coupon_min_order_value,
                ),

                max_discount_value:
                  coupon.promotion_coupon_max_discount_value !== null
                    ? Number(
                        coupon.promotion_coupon_max_discount_value,
                      )
                    : null,

                remaining_usage:
                  coupon.promotion_coupon_usage_limit -
                  coupon.promotion_coupon_used_count,
              }))
          : [],
    };
  }
}