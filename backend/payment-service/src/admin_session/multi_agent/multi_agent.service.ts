import {
  Injectable,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';

import { PrismaService } from '../../prisma/prisma.service';


// ==================== CONSTANTS ====================

const ADMIN_SESSION_ROLES = [
  'ADMIN',
  'MANAGER',
  'EMPLOYEE',
];


// ==================== SERVICE ====================

@Injectable()
export class AdminMultiAgentService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}


  // ========================================================
  // VALIDATE ROLES
  // ========================================================

  private validateRoles(roles: unknown): void {
    if (
      !Array.isArray(roles) ||
      roles.some(
        (role) => typeof role !== 'string',
      )
    ) {
      throw new ForbiddenException(
        'Không xác định được quyền của tài khoản.',
      );
    }

    const hasAccess = ADMIN_SESSION_ROLES.some(
      (role) => roles.includes(role),
    );

    if (!hasAccess) {
      throw new ForbiddenException(
        'Bạn không có quyền tra cứu thanh toán.',
      );
    }
  }


  // ========================================================
  // 1. (GET) PAYMENT DETAIL
  // ========================================================

  async getPaymentDetail(
    roles: unknown,
    orderCode: string,
  ) {
    // 1. CHECK ROLE

    this.validateRoles(roles);


    // 2. VALIDATE INPUT

    if (
      typeof orderCode !== 'string' ||
      !orderCode.trim() ||
      orderCode.trim().length > 100
    ) {
      throw new BadRequestException(
        'Mã đơn hàng không hợp lệ.',
      );
    }

    orderCode = orderCode.trim();


    // 3. QUERY PAYMENT DETAIL

    const payments = await this.prisma.payment.findMany({
      where: {
        payment_order_code: orderCode,
      },

      select: {
        payment_id: true,
        payment_order_id: true,
        payment_order_code: true,
        payment_user_id: true,

        payment_amount: true,
        payment_currency: true,
        payment_created_at: true,
        payment_updated_at: true,

        payment_method: {
          select: {
            payment_method_code: true,
          },
        },

        payment_status: {
          select: {
            payment_status_code: true,
          },
        },

        payment_transaction: {
          select: {
            payment_transaction_id: true,
            payment_transaction_transaction_code: true,
            payment_transaction_gateway_transaction_id: true,
            payment_transaction_gateway_response_code: true,
            payment_transaction_gateway_message: true,

            payment_transaction_created_at: true,
            payment_transaction_updated_at: true,
            payment_transaction_expired_at: true,

            payment_transaction_status: {
              select: {
                payment_transaction_status_code: true,
              },
            },
          },

          orderBy: [
            {
              payment_transaction_created_at: 'desc',
            },
            {
              payment_transaction_id: 'desc',
            },
          ],
        },
      },

      take: 2,
    });


    // 4. HANDLE NOT FOUND

    if (payments.length === 0) {
      throw new NotFoundException(
        'Không tìm thấy thông tin thanh toán của đơn hàng.',
      );
    }


    // 5. HANDLE DUPLICATE ORDER CODE

    if (payments.length > 1) {
      throw new ConflictException(
        'Tồn tại nhiều bản ghi thanh toán cùng mã đơn hàng.',
      );
    }

    const payment = payments[0];


    // 6. RETURN RESPONSE

    return {
      payment_id:
        payment.payment_id,

      payment_order_id:
        payment.payment_order_id,

      payment_order_code:
        payment.payment_order_code,

      payment_user_id:
        payment.payment_user_id,

      payment_amount:
        payment.payment_amount.toString(),

      payment_currency:
        payment.payment_currency,

      payment_method:
        payment.payment_method.payment_method_code,

      payment_status:
        payment.payment_status.payment_status_code,

      payment_created_at:
        payment.payment_created_at,

      payment_updated_at:
        payment.payment_updated_at,

      payment_transaction:
        payment.payment_transaction.map(
          ({ payment_transaction_status, ...transaction }) => ({
            ...transaction,

            transaction_status:
              payment_transaction_status
                .payment_transaction_status_code,
          }),
        ),
    };
  }
}