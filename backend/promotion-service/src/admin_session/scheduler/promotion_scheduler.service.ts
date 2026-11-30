import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
} from '@nestjs/common';

import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class PromotionSchedulerService
  implements OnApplicationBootstrap
{
  constructor(private readonly prisma: PrismaService) {}

  private readonly logger = new Logger(
    PromotionSchedulerService.name,
  );

  private isRunning = false;

  // =========================================
  // 1. RUN WHEN APPLICATION STARTS
  // =========================================

  async onApplicationBootstrap() {
    await this.updatePromotionStatuses();
  }

  // =========================================
  // 2. RUN EVERY MINUTE
  // =========================================

  @Cron(CronExpression.EVERY_MINUTE)
  async updatePromotionStatuses() {
    // Ngăn Scheduler chạy chồng lên nhau
    if (this.isRunning) return;

    this.isRunning = true;

    try {
      const now = new Date();

      // =========================================
      // 3. GET PROMOTION STATUSES
      // =========================================

      const statuses =
        await this.prisma.promotionStatus.findMany({
          where: {
            promotion_status_code: {
              in: ['SCHEDULED', 'ACTIVE', 'EXPIRED'],
            },
          },
        });

      const scheduledStatus = statuses.find(
        (status) =>
          status.promotion_status_code === 'SCHEDULED',
      );

      const activeStatus = statuses.find(
        (status) =>
          status.promotion_status_code === 'ACTIVE',
      );

      const expiredStatus = statuses.find(
        (status) =>
          status.promotion_status_code === 'EXPIRED',
      );

      if (
        !scheduledStatus ||
        !activeStatus ||
        !expiredStatus
      ) {
        this.logger.error(
          'Promotion Status Master Data không đầy đủ.',
        );

        return;
      }

      // =========================================
      // 4. UPDATE EXPIRED PROMOTIONS
      // =========================================

      const expiredPromotions =
        await this.prisma.promotion.updateMany({
          where: {
            promotion_status_id: {
              in: [
                activeStatus.promotion_status_id,
                scheduledStatus.promotion_status_id,
              ],
            },

            promotion_end_at: {
              lte: now,
            },
          },

          data: {
            promotion_status_id:
              expiredStatus.promotion_status_id,

            promotion_updated_at: now,
          },
        });

      // =========================================
      // 5. ACTIVATE SCHEDULED PROMOTIONS
      // =========================================

      const activatedPromotions =
        await this.prisma.promotion.updateMany({
          where: {
            promotion_status_id:
              scheduledStatus.promotion_status_id,

            promotion_start_at: {
              lte: now,
            },

            promotion_end_at: {
              gt: now,
            },

            // Chỉ kích hoạt khi có SKU hoặc Coupon
            // phù hợp với loại chương trình.
            OR: [
              {
                promotion_type: {
                  is: {
                    promotion_type_code:
                      'DIRECT_DISCOUNT',
                  },
                },

                promotion_skus: {
                  some: {},
                },
              },

              {
                promotion_type: {
                  is: {
                    promotion_type_code: 'COUPON',
                  },
                },

                promotion_coupons: {
                  some: {},
                },
              },
            ],
          },

          data: {
            promotion_status_id:
              activeStatus.promotion_status_id,

            promotion_updated_at: now,
          },
        });

      // =========================================
      // 6. LOG RESULT
      // =========================================

      if (expiredPromotions.count > 0) {
        this.logger.log(
          `${expiredPromotions.count} chương trình đã chuyển sang EXPIRED.`,
        );
      }

      if (activatedPromotions.count > 0) {
        this.logger.log(
          `${activatedPromotions.count} chương trình đã chuyển sang ACTIVE.`,
        );
      }
    } catch (error) {
      this.logger.error(
        'Không thể tự động cập nhật trạng thái khuyến mãi.',
        error instanceof Error
          ? error.stack
          : String(error),
      );
    } finally {
      this.isRunning = false;
    }
  }
}