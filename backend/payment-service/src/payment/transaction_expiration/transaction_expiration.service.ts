import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';

import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class TransactionExpirationService {
  constructor(private readonly prisma: PrismaService) {}

  private readonly logger = new Logger(
    TransactionExpirationService.name,
  );

  // ============================================================
  // EXPIRE PAYMENT TRANSACTIONS
  // Chạy mỗi 1 phút
  // ============================================================

  @Cron(CronExpression.EVERY_MINUTE)
  async expireTransactions() {
    try {
      const now = new Date();

      // ========================================================
      // 1. Lấy Transaction Status = PENDING
      // ========================================================

      const pendingStatus =
        await this.prisma.paymentTransactionStatus.findUnique({
          where: {
            payment_transaction_status_code: 'PENDING',
          },
        });

      // ========================================================
      // 2. Lấy Transaction Status = EXPIRED
      // ========================================================

      const expiredStatus =
        await this.prisma.paymentTransactionStatus.findUnique({
          where: {
            payment_transaction_status_code: 'EXPIRED',
          },
        });

      if (!pendingStatus || !expiredStatus) {
        this.logger.error(
          'Không tìm thấy trạng thái PENDING hoặc EXPIRED',
        );

        return;
      }

      // ========================================================
      // 3. Cập nhật các giao dịch đã hết hạn
      // ========================================================

      const result =
        await this.prisma.paymentTransaction.updateMany({
          where: {
            payment_transaction_status_id:
              pendingStatus.payment_transaction_status_id,

            payment_transaction_expired_at: {
              not: null,
              lte: now,
            },
          },

          data: {
            payment_transaction_status_id:
              expiredStatus.payment_transaction_status_id,
          },
        });

      // ========================================================
      // 4. Log kết quả
      // ========================================================

      if (result.count > 0) {
        this.logger.log(
          `Đã cập nhật ${result.count} giao dịch từ PENDING sang EXPIRED`,
        );
      }

    } catch (error) {
      this.logger.error(
        'Lỗi khi xử lý giao dịch hết hạn',
        error instanceof Error ? error.stack : String(error),
      );
    }
  }
}