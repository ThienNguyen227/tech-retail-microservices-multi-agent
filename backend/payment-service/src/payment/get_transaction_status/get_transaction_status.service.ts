import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
  ServiceUnavailableException,
} from '@nestjs/common';

import axios from 'axios';

import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class GetTransactionStatusService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  private readonly orderServiceUrl = (
    process.env.ORDER_SERVICE_URL || 'http://localhost:3007'
  ).replace(/\/+$/, '');

  async getTransactionStatus(
    userId: string,
    transactionCode: string,
  ) {
    // ======================================================
    // 1. VALIDATE INPUT
    // ======================================================

    if (
      typeof transactionCode !== 'string' ||
      !transactionCode.trim()
    ) {
      throw new BadRequestException(
        'Mã giao dịch không hợp lệ!',
      );
    }

    transactionCode = transactionCode.trim();

    // ======================================================
    // 2. TÌM PAYMENT TRANSACTION
    // ======================================================

    const transaction =
      await this.prisma.paymentTransaction.findUnique({
        where: {
          payment_transaction_transaction_code: transactionCode,
        },
        include: {
          payment: true,
        },
      });

    if (!transaction) {
      throw new NotFoundException(
        'Không tìm thấy giao dịch thanh toán!',
      );
    }

    const payment = transaction.payment;

    // ======================================================
    // 3. KIỂM TRA QUYỀN SỞ HỮU ĐƠN HÀNG
    // ======================================================

    let order: {
      order_id: number;
      order_user_id: number | string;
    };

    try {
      const response = await axios.get(
        `${this.orderServiceUrl}/api/v1/order/payment`,
        {
          params: {
            orderId: payment.payment_order_id,
          },
          timeout: 5000,
        },
      );

      order = response.data;

    } catch (error) {
      if (
        axios.isAxiosError(error) &&
        error.response?.status === 404
      ) {
        throw new NotFoundException(
          'Không tìm thấy đơn hàng!',
        );
      }

      throw new ServiceUnavailableException(
        'Không thể kết nối đến Order Service!',
      );
    }

    if (
      !order ||
      Number(order.order_id) !== payment.payment_order_id
    ) {
      throw new NotFoundException(
        'Không tìm thấy đơn hàng!',
      );
    }

    if (String(order.order_user_id) !== String(userId)) {
      throw new ForbiddenException(
        'Bạn không có quyền truy cập giao dịch này!',
      );
    }

    // ======================================================
    // 4. LẤY THÔNG TIN TRẠNG THÁI
    // ======================================================

    const [
      transactionStatus,
      paymentStatus,
      paymentMethod,
    ] = await Promise.all([

      this.prisma.paymentTransactionStatus.findUnique({
        where: {
          payment_transaction_status_id:
            transaction.payment_transaction_status_id,
        },
      }),

      this.prisma.paymentStatus.findUnique({
        where: {
          payment_status_id:
            payment.payment_status_id,
        },
      }),

      this.prisma.paymentMethod.findUnique({
        where: {
          payment_method_id:
            payment.payment_method_id,
        },
      }),

    ]);

    if (
      !transactionStatus ||
      !paymentStatus ||
      !paymentMethod
    ) {
      throw new ServiceUnavailableException(
        'Không xác định được trạng thái thanh toán!',
      );
    }

    // ======================================================
    // 5. RETURN RESPONSE
    // ======================================================

    return {
      orderId: payment.payment_order_id,

      paymentId: payment.payment_id,

      transactionId:
        transaction.payment_transaction_id,

      transactionCode:
        transaction.payment_transaction_transaction_code,

      transactionStatus:
        transactionStatus.payment_transaction_status_code,

      paymentStatus:
        paymentStatus.payment_status_code,

      paymentMethod:
        paymentMethod.payment_method_code,

      amount: payment.payment_amount,

      currency: payment.payment_currency,

      expiredAt:
        transaction.payment_transaction_expired_at,
    };
  }
}