import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
  ConflictException,
  ForbiddenException
} from '@nestjs/common';

import { PrismaService } from '../../prisma/prisma.service';
import { CreatePaymentDto } from '../../dto/create_payment.dto';
import { Prisma } from '@prisma/client';

import axios from 'axios';
import * as crypto from 'crypto';

@Injectable()
export class CreatePaymentService {
  constructor(private readonly prisma: PrismaService) {}

  // ============================================================
  // CREATE PAYMENT
  // ============================================================

  private readonly orderServiceUrl = process.env.ORDER_SERVICE_URL || 'http://localhost:3007';
  async createPayment(userId: string, createPaymentDto: CreatePaymentDto) {
    const { order_id, payment_method_id } = createPaymentDto;

    // ============================================================
    // 1. Lấy thông tin Order từ Order-Service
    // ============================================================

    let order;

    try {
      const response = await axios.get(
        `${this.orderServiceUrl}/api/v1/order/payment`,
        {
          params: {
            orderId: order_id,
          },
        },
      );
      order = response.data;
    } catch (error) {
      console.error('GET ORDER ERROR:', error);

      throw new NotFoundException('Không tìm thấy đơn hàng');
    }

    if (!order) {
      throw new NotFoundException('Không tìm thấy đơn hàng');
    }

    // ============================================================
    // 2. Lấy dữ liệu từ Order
    // ============================================================

    if (String(order.order_user_id) !== String(userId)) {
      throw new ForbiddenException(
        'Bạn không có quyền thanh toán đơn hàng này',
      );
    }

    const orderId = order.order_id;
    const orderCode = order.order_code;
    const orderUserId  = order.order_user_id;
    const amount = Number(order.order_total_amount);

    // ============================================================
    // 3. Lấy Payment Method
    // ============================================================

    const paymentMethod = await this.prisma.paymentMethod.findUnique({
      where: {
        payment_method_id,
      },
    });

    if (!paymentMethod) {
      throw new NotFoundException('Không tìm thấy phương thức thanh toán');
    }

    // ============================================================
    // 4. Lấy Payment Status = UNPAID
    // ============================================================

    const unpaidStatus = await this.prisma.paymentStatus.findUnique({
      where: {
        payment_status_code: 'UNPAID',
      },
    });

    if (!unpaidStatus) {
      throw new InternalServerErrorException('Không tìm thấy trạng thái UNPAID');
    }

    // ============================================================
    // 5. Lấy Transaction Status = PENDING
    // ============================================================

    const pendingStatus = await this.prisma.paymentTransactionStatus.findUnique({
      where: {
        payment_transaction_status_code: 'PENDING',
      },
    });

    if (!pendingStatus) {
      throw new InternalServerErrorException('Không tìm thấy trạng thái PENDING');
    }

    const paidStatus = await this.prisma.paymentStatus.findUnique({
      where: {
        payment_status_code: 'PAID',
      },
    });

    if (!paidStatus) {
      throw new InternalServerErrorException(
        'Không tìm thấy trạng thái PAID',
      );
    }

    // ============================================================
    // 6. Payment + PaymentTransaction
    //    Thực hiện trong cùng một Database Transaction
    // ============================================================

    try {
      const result = await this.prisma.$transaction(
        async (tx) => {
          // ========================================================
          // 6.1. Tìm Payment theo Order
          // ========================================================

          let payment = await tx.payment.findFirst({
            where: {
              payment_order_id: orderId,
            },
          });

          if (payment) {
            if (payment.payment_status_id === paidStatus.payment_status_id) {
              throw new ConflictException('Đơn hàng đã được thanh toán');
            }
          }

          // ========================================================
          // 6.2. Nếu chưa có Payment → tạo Payment
          // ========================================================

          if (!payment) {
            payment = await tx.payment.create({
              data: {
                payment_order_id: orderId,
                payment_order_code: orderCode,
                payment_user_id: orderUserId,
                payment_amount: amount,
                payment_currency: 'VND',
                payment_method_id: payment_method_id,
                payment_status_id: unpaidStatus.payment_status_id,
              },
            });
          }

          // ========================================================
          // 6.3. Tạo Payment Transaction
          // ========================================================

          const transactionCode = this.generateTransactionCode();

          const expiredAt = ['MOMO', 'VNPAY'].includes(paymentMethod.payment_method_code) ? new Date(Date.now() + 15 * 60 * 1000) : null;

          const transaction = await tx.paymentTransaction.create({
            data: {
              payment_id: payment.payment_id,

              payment_transaction_transaction_code: transactionCode,

              payment_transaction_status_id: pendingStatus.payment_transaction_status_id,

              payment_transaction_expired_at: expiredAt,
            },
          });

          return {
            payment,
            transaction,
            transactionCode,
          };
        },
      );

      const {
        payment,
        transaction,
        transactionCode,
      } = result;

      // ============================================================
      // 7. COD
      // ============================================================

      if (paymentMethod.payment_method_code === 'COD') {
        return {
          payment: {
            payment_id: payment.payment_id,
            order_id: payment.payment_order_id,
            order_code: payment.payment_order_code,
            amount: payment.payment_amount,
            currency: payment.payment_currency,
            method: paymentMethod.payment_method_code,
            status: 'UNPAID',
          },

          transaction: {
            transaction_id:
              transaction.payment_transaction_id,

            transaction_code:
              transaction.payment_transaction_transaction_code,

            status: 'PENDING',
          },

          payUrl: null,

          message: 'Thanh toán khi nhận hàng',
        };
      }

      // ============================================================
      // 8. MOMO
      // ============================================================

      if (paymentMethod.payment_method_code === 'MOMO') {
        try {
          const payUrl = await this.createMomoPayment({
            payment,
            transactionCode,
            amount,
          });

          return {
            payment: {
              payment_id: payment.payment_id,
              order_id: payment.payment_order_id,
              order_code: payment.payment_order_code,
              amount: payment.payment_amount,
              currency: payment.payment_currency,
              method: paymentMethod.payment_method_code,
              status: 'UNPAID',
            },

            transaction: {
              transaction_id:
                transaction.payment_transaction_id,

              transaction_code:
                transaction.payment_transaction_transaction_code,

              status: 'PENDING',
            },

            payUrl,

            message: 'Tạo thanh toán MoMo thành công',
          };
        } catch (error) {
          // ============================================================
          // MoMo thất bại → PENDING → FAILED
          // ============================================================

          const failedStatus =
            await this.prisma.paymentTransactionStatus.findUnique({
              where: {
                payment_transaction_status_code: 'FAILED',
              },
            });

          if (!failedStatus) {
            throw new InternalServerErrorException(
              'Không tìm thấy trạng thái FAILED',
            );
          }

          await this.prisma.paymentTransaction.update({
            where: {
              payment_transaction_id:
                transaction.payment_transaction_id,
            },

            data: {
              payment_transaction_status_id:
                failedStatus.payment_transaction_status_id,
            },
          });

          throw error;
        }
      }

      // ============================================================
      // 9. VNPAY
      // ============================================================

      if (paymentMethod.payment_method_code === 'VNPAY') {
        try {
          const payUrl = this.createVnpayPayment({
            payment,
            transactionCode,
            amount,
            expiredAt: transaction.payment_transaction_expired_at!,
          });

          return {
            payment: {
              payment_id: payment.payment_id,
              order_id: payment.payment_order_id,
              order_code: payment.payment_order_code,
              amount: payment.payment_amount,
              currency: payment.payment_currency,
              method: paymentMethod.payment_method_code,
              status: 'UNPAID',
            },

            transaction: {
              transaction_id:
                transaction.payment_transaction_id,

              transaction_code:
                transaction.payment_transaction_transaction_code,

              status: 'PENDING',
            },

            payUrl,

            message: 'Tạo thanh toán VNPAY thành công',
          };
        } catch (error) {
          const failedStatus =
            await this.prisma.paymentTransactionStatus.findUnique({
              where: {
                payment_transaction_status_code: 'FAILED',
              },
            });

          if (!failedStatus) {
            throw new InternalServerErrorException(
              'Không tìm thấy trạng thái FAILED',
            );
          }

          await this.prisma.paymentTransaction.update({
            where: {
              payment_transaction_id:
                transaction.payment_transaction_id,
            },

            data: {
              payment_transaction_status_id:
                failedStatus.payment_transaction_status_id,
            },
          });

          throw error;
        }
      }

      // ============================================================
      // 9. Phương thức thanh toán chưa hỗ trợ
      // ============================================================

      throw new BadRequestException(
        'Phương thức thanh toán chưa được hỗ trợ',
      );
    } catch (error) {
      // ============================================================
      // 10. Prisma P2002 - Unique Constraint
      // ============================================================

      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Tài khoản đang thực hiện giao dịch ở nơi khác');
      }

      // ============================================================
      // 11. Các lỗi khác
      // ============================================================

      throw error;
    }
  }

  // ============================================================
  // GENERATE TRANSACTION CODE
  // ============================================================

  private generateTransactionCode(): string {
    return `PTX_${Date.now()}_${crypto
      .randomBytes(4)
      .toString('hex')
      .toUpperCase()}`;
  }

  // ============================================================
  // CREATE MOMO PAYMENT
  // ============================================================

  private async createMomoPayment(data: {
    payment: any;
    transactionCode: string;
    amount: number;
  }) {
    const {payment, transactionCode, amount} = data;

    const accessKey = process.env.MOMO_ACCESS_KEY;

    const secretKey = process.env.MOMO_SECRET_KEY;

    const partnerCode = process.env.MOMO_PARTNER_CODE;

    const redirectUrl = process.env.MOMO_REDIRECT_URL;

    const ipnUrl = process.env.MOMO_IPN_URL;

    if (!accessKey || !secretKey || !partnerCode || !redirectUrl || !ipnUrl) {
      throw new InternalServerErrorException('Thiếu cấu hình MoMo');
    }

    // ============================================================
    // MoMo request
    // ============================================================

    const requestId = transactionCode;

    const orderId = transactionCode;

    const orderInfo = `Thanh toán hóa đơn ${payment.payment_order_code}`;

    const requestType = 'payWithATM';

    // ============================================================
    // Signature
    // ============================================================

    const rawSignature =
      `accessKey=${accessKey}` +
      `&amount=${amount}` +
      `&extraData=` +
      `&ipnUrl=${ipnUrl}` +
      `&orderId=${orderId}` +
      `&orderInfo=${orderInfo}` +
      `&partnerCode=${partnerCode}` +
      `&redirectUrl=${redirectUrl}` +
      `&requestId=${requestId}` +
      `&requestType=${requestType}`;

    const signature =
      crypto
        .createHmac('sha256', secretKey)
        .update(rawSignature)
        .digest('hex');

    try {
      const response = await axios.post(
        'https://test-payment.momo.vn/v2/gateway/api/create',
        {
          partnerCode,
          requestId,
          amount,
          orderId,
          orderInfo,
          redirectUrl,
          ipnUrl,
          requestType,
          extraData: '',
          signature,
          lang: 'vi',
        },
      );

      // console.log('MOMO RESPONSE:', response.data);

      const payUrl = response.data?.payUrl;

      if (!payUrl) {
        throw new InternalServerErrorException(
          'MoMo không trả về payUrl',
        );
      }

      return payUrl;
    } catch (error) {
      console.error(
        'MOMO ERROR:',
        axios.isAxiosError(error)
          ? error.response?.data
          : error,
      );

      throw new InternalServerErrorException(
        'Không thể tạo thanh toán MoMo',
      );
    }
  }

  // ============================================================
  // CREATE VNPAY PAYMENT
  // ============================================================

  // ============================================================
  // CREATE VNPAY PAYMENT
  // ============================================================

  private createVnpayPayment(data: {
    payment: { payment_order_code: string };
    transactionCode: string;
    amount: number;
    expiredAt: Date;
  }): string {
    const { payment, transactionCode, amount, expiredAt } = data;

    // ============================================================
    // 1. VNPAY CONFIGURATION
    // ============================================================

    const tmnCode = process.env.VNP_TMNCODE?.trim();
    const hashSecret = process.env.VNP_HASHSECRET?.trim();
    const vnpUrl = process.env.VNP_URL?.trim();
    const returnUrl = process.env.VNP_RETURN_URL?.trim();

    if (!tmnCode || !hashSecret || !vnpUrl || !returnUrl) {
      throw new InternalServerErrorException(
        'Thiếu cấu hình VNPAY',
      );
    }

    // ============================================================
    // 2. VALIDATE AMOUNT
    // ============================================================

    if (
      !Number.isSafeInteger(amount) ||
      amount <= 0 ||
      !Number.isSafeInteger(amount * 100)
    ) {
      throw new BadRequestException(
        'Số tiền thanh toán không hợp lệ',
      );
    }

    // ============================================================
    // 3. VALIDATE EXPIRATION
    // ============================================================

    const now = new Date();

    if (
      !(expiredAt instanceof Date) ||
      !Number.isFinite(expiredAt.getTime()) ||
      expiredAt.getTime() <= now.getTime()
    ) {
      throw new BadRequestException(
        'Thời hạn thanh toán không hợp lệ hoặc đã hết hạn',
      );
    }

    // ============================================================
    // 4. IP ADDRESS
    // ============================================================

    const ipAddress = '127.0.0.1';

    // ============================================================
    // 5. FORMAT DATE (GMT+7)
    // ============================================================

    const formatDate = (date: Date): string =>
      new Date(date.getTime() + 7 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 19)
        .replace(/[-T:]/g, '');

    // ============================================================
    // 6. VNPAY PARAMETERS
    // ============================================================

    const vnpParams: Record<string, string> = {
      vnp_Version: '2.1.0',

      vnp_Command: 'pay',

      vnp_TmnCode: tmnCode,

      vnp_Amount: String(amount * 100),

      vnp_CurrCode: 'VND',

      vnp_TxnRef: transactionCode,

      vnp_OrderInfo:
        `Thanh toan don hang ${payment.payment_order_code}`,

      vnp_OrderType: 'other',

      vnp_Locale: 'vn',

      vnp_ReturnUrl: returnUrl,

      vnp_IpAddr: ipAddress,

      vnp_CreateDate: formatDate(now),

      vnp_ExpireDate: formatDate(expiredAt),
    };

    // ============================================================
    // 7. SORT AND ENCODE PARAMETERS
    // ============================================================

    const encode = (value: string): string =>
      encodeURIComponent(value).replace(/%20/g, '+');

    const signData = Object.keys(vnpParams)
      .sort()
      .map((key) =>
        `${encode(key)}=${encode(vnpParams[key])}`,
      )
      .join('&');

    // ============================================================
    // 8. GENERATE SIGNATURE
    // ============================================================

    const secureHash = crypto
      .createHmac('sha512', hashSecret)
      .update(signData, 'utf8')
      .digest('hex');

    // ============================================================
    // 9. GENERATE PAYMENT URL
    // ============================================================

    return `${vnpUrl}?${signData}&vnp_SecureHash=${secureHash}`;
  }
}

