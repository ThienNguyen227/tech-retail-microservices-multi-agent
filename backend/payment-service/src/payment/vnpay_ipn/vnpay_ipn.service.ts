import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as crypto from 'crypto';

import { PrismaService } from '../../prisma/prisma.service';

type IpnResponse = { RspCode: string; Message: string };

@Injectable()
export class VnpayIpnService {
  private readonly logger = new Logger(VnpayIpnService.name);

  constructor(private readonly prisma: PrismaService) {}

  // ============================================================
  // HANDLE VNPAY IPN
  // ============================================================
  async handleIpn(data: Record<string, unknown>): Promise<IpnResponse> {
    const secret = process.env.VNP_HASHSECRET?.trim();
    const tmnCode = process.env.VNP_TMNCODE?.trim();

    if (!secret || !tmnCode) {
      this.logger.error('Thiếu cấu hình VNPAY');
      return { RspCode: '99', Message: 'Unknown error' };
    }

    // 1. Chỉ nhận các tham số VNPAY có giá trị dạng chuỗi.
    // Từ chối query trùng key (array/object) trước khi kiểm tra chữ ký.
    const params: Record<string, string> = {};
    for (const [key, value] of Object.entries(data)) {
      if (!key.startsWith('vnp_') || typeof value !== 'string') {
        return { RspCode: '97', Message: 'Invalid checksum' };
      }
      params[key] = value;
    }

    // 2. Xác thực chữ ký HMAC-SHA512 và mã Terminal.
    if (!this.verifySignature(params, secret) || params.vnp_TmnCode !== tmnCode) {
      return { RspCode: '97', Message: 'Invalid checksum' };
    }

    const {
      vnp_TxnRef: transactionCode,
      vnp_Amount: amount,
      vnp_ResponseCode: responseCode,
      vnp_TransactionStatus: transactionStatus,
      vnp_TransactionNo: gatewayTransactionNo,
    } = params;

    if (!transactionCode || !/^\d{2}$/.test(responseCode ?? '') ||
        !/^\d{2}$/.test(transactionStatus ?? '') ||
        !/^\d{1,15}$/.test(gatewayTransactionNo ?? '')) {
      return { RspCode: '99', Message: 'Invalid transaction data' };
    }

    if (!/^\d{1,12}$/.test(amount ?? '') || Number(amount) <= 0) {
      return { RspCode: '04', Message: 'Invalid amount' };
    }

    const isSuccess = responseCode === '00' && transactionStatus === '00';
    // Trạng thái chưa rõ, nghi ngờ gian lận hoặc đảo tiền cần đối soát.
    // Không phát payment.failed khi chưa biết kết quả cuối cùng.
    const isFailure = transactionStatus === '02' &&
      responseCode !== '00' && responseCode !== '07';

    // 3. Ghi nhận trong transaction Serializable. Retry khi xung đột.
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        return await this.prisma.$transaction(async (tx): Promise<IpnResponse> => {
          const transaction = await tx.paymentTransaction.findUnique({
            where: {
              payment_transaction_transaction_code: transactionCode,
            },
            include: { payment: true },
          });

          if (!transaction) {
            return { RspCode: '01', Message: 'Order not found' };
          }

          const payment = transaction.payment;

          // 4. Kiểm tra đúng phương thức và số tiền (VND x 100).
          const method = await tx.paymentMethod.findUnique({
            where: { payment_method_id: payment.payment_method_id },
          });

          if (method?.payment_method_code !== 'VNPAY') {
            return { RspCode: '01', Message: 'Order not found' };
          }

          const expectedAmount = Number(payment.payment_amount) * 100;
          if (!Number.isSafeInteger(expectedAmount) ||
              expectedAmount !== Number(amount) || payment.payment_currency !== 'VND') {
            return { RspCode: '04', Message: 'Invalid amount' };
          }

          // 5. Lấy trạng thái trong database, không hard-code ID.
          const [pending, success, failed, unpaid, paid] = await Promise.all([
            tx.paymentTransactionStatus.findUnique({
              where: { payment_transaction_status_code: 'PENDING' },
            }),
            tx.paymentTransactionStatus.findUnique({
              where: { payment_transaction_status_code: 'SUCCESS' },
            }),
            tx.paymentTransactionStatus.findUnique({
              where: { payment_transaction_status_code: 'FAILED' },
            }),
            tx.paymentStatus.findUnique({ where: { payment_status_code: 'UNPAID' } }),
            tx.paymentStatus.findUnique({ where: { payment_status_code: 'PAID' } }),
          ]);

          if (!pending || !success || !failed || !unpaid || !paid) {
            throw new Error('Thiếu cấu hình trạng thái thanh toán');
          }

          // 6. Idempotency: không cập nhật hoặc tạo OutboxEvent lần hai.
          if (transaction.payment_transaction_status_id !==
              pending.payment_transaction_status_id) {
            // Nếu kết quả thành công đến sau trạng thái FAILED, cần đối soát.
            if (isSuccess && transaction.payment_transaction_status_id ===
                failed.payment_transaction_status_id) {
              this.logger.warn(`VNPAY late success requires reconciliation: ${transactionCode}`);
              return { RspCode: '99', Message: 'Reconciliation required' };
            }
            return { RspCode: '02', Message: 'Order already confirmed' };
          }

          if (!isSuccess && !isFailure) {
            this.logger.warn(`VNPAY unresolved transaction: ${transactionCode}, status=${transactionStatus}`);
            return { RspCode: '99', Message: 'Reconciliation required' };
          }

          const alreadyPaid = payment.payment_status_id === paid.payment_status_id;
          const isUnpaid = payment.payment_status_id === unpaid.payment_status_id;
          if (!alreadyPaid && !isUnpaid) {
            return { RspCode: '99', Message: 'Reconciliation required' };
          }

          // 7. PaymentTransaction -> SUCCESS hoặc FAILED.
          await tx.paymentTransaction.update({
            where: { payment_transaction_id: transaction.payment_transaction_id },
            data: {
              payment_transaction_status_id: isSuccess
                ? success.payment_transaction_status_id
                : failed.payment_transaction_status_id,
              payment_transaction_gateway_transaction_id: gatewayTransactionNo,
              payment_transaction_gateway_response_code: responseCode,
              payment_transaction_gateway_message: isSuccess
                ? 'Success'
                : `VNPAY response=${responseCode}, status=${transactionStatus}`,
              payment_transaction_gateway_response: params,
            },
          });

          // 8. Payment -> PAID; không bao giờ hạ PAID xuống UNPAID.
          if (isSuccess && isUnpaid) {
            await tx.payment.update({
              where: { payment_id: payment.payment_id },
              data: { payment_status_id: paid.payment_status_id },
            });
          }

          // 9. Outbox Pattern: cùng database transaction với Payment.
          // Không phát event lần nữa nếu đơn đã PAID bởi lần thử khác.
          if (!alreadyPaid) {
            // Nếu còn lần thử khác PENDING, chưa thông báo thất bại cho Order.
            const otherPending = isSuccess ? 0 : await tx.paymentTransaction.count({
              where: {
                payment_id: payment.payment_id,
                payment_transaction_id: { not: transaction.payment_transaction_id },
                payment_transaction_status_id: pending.payment_transaction_status_id,
              },
            });
            if (isSuccess || otherPending === 0) {
              await tx.outboxEvent.create({
                data: {
                  outbox_event_type: isSuccess ? 'payment.succeeded' : 'payment.failed',
                  outbox_event_payload: { orderId: payment.payment_order_id },
                },
              });
            }
          } else if (isSuccess) {
            // Ghi nhận giao dịch thực sự thành công; cần đối soát khoản thu trùng.
            this.logger.warn(`VNPAY duplicate charge requires reconciliation: ${transactionCode}`);
          }

          // 00 xác nhận merchant đã ghi nhận IPN, không phải mã thành công thanh toán.
          return { RspCode: '00', Message: 'Confirm Success' };
        }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError &&
            error.code === 'P2034' && attempt < 2) {
          continue;
        }
        this.logger.error('Không thể xử lý VNPAY IPN', error instanceof Error ? error.stack : undefined);
        return { RspCode: '99', Message: 'Unknown error' };
      }
    }

    return { RspCode: '99', Message: 'Unknown error' };
  }

  // ============================================================
  // VERIFY VNPAY SIGNATURE (2.1.0)
  // ============================================================
  private verifySignature(params: Record<string, string>, secret: string): boolean {
    const secureHash = params.vnp_SecureHash;
    if (!secureHash || !/^[a-fA-F0-9]{128}$/.test(secureHash)) {
      return false;
    }

    // Cùng cách encode với createVnpayPayment hiện tại.
    const encode = (value: string): string =>
      encodeURIComponent(value).replace(/%20/g, '+');

    const signData = Object.keys(params)
      .filter((key) => key !== 'vnp_SecureHash' && key !== 'vnp_SecureHashType')
      .sort()
      .map((key) => `${encode(key)}=${encode(params[key])}`)
      .join('&');

    const expected = crypto.createHmac('sha512', secret)
      .update(signData, 'utf8')
      .digest();

    return crypto.timingSafeEqual(expected, Buffer.from(secureHash, 'hex'));
  }
}
