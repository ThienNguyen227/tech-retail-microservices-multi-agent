
import {
  Injectable,
  InternalServerErrorException,
  UnauthorizedException,
  ForbiddenException,
  ServiceUnavailableException,
  BadRequestException,
  NotFoundException,
  HttpException,
} from '@nestjs/common';

import axios from 'axios';
import { Prisma } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class PaymentListService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  // ========================================
  // CHECK PERMISSION
  // ========================================

  private async checkPermission(
    accessToken: string,
    permissionName: string,
  ): Promise<void> {
    const userServiceUrl = process.env.USER_SERVICE_URL
      ?.replace(/\/+$/, '');

    if (!userServiceUrl) {
      throw new ServiceUnavailableException(
        'Chưa cấu hình địa chỉ User Service.',
      );
    }

    let allowed: boolean;

    try {
      const response = await axios.post<{ allowed: boolean }>(
        `${userServiceUrl}/api/v1/admin-session/user-service/check-permission`,
        {
          permission_name: permissionName,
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
        'Không thể xác minh quyền truy cập từ User Service.',
      );
    }

    if (allowed !== true) {
      throw new ForbiddenException(
        'Bạn không có quyền xem thông tin thanh toán.',
      );
    }
  }

  // ========================================
  // 1. (GET) PAYMENT-LIST
  // ========================================

  async getPaymentList(
    accessToken: string,
    search?: string,
    status?: string,
    method?: string,
    page = 1,
    limit = 10,
  ) {
    // ========================================
    // 1. CHECK PERMISSION
    // ========================================

    await this.checkPermission(
      accessToken,
      'payment-list:read',
    );

    // ========================================
    // 2. VALIDATE PAGINATION
    // ========================================

    if (
      !Number.isSafeInteger(page) ||
      page < 1 ||
      page > 1000000 ||
      !Number.isSafeInteger(limit) ||
      limit < 1 ||
      limit > 100
    ) {
      throw new BadRequestException(
        'Thông tin phân trang không hợp lệ.',
      );
    }

    try {
      // ========================================
      // 3. SEARCH AND FILTER
      // ========================================

      const keyword = search?.trim();

      const where: Prisma.PaymentWhereInput = {};

      if (keyword) {
        const conditions: Prisma.PaymentWhereInput[] = [
          {
            payment_order_code: {
              contains: keyword,
              mode: 'insensitive',
            },
          },
        ];

        // Tìm kiếm theo ID nếu từ khóa là số nguyên hợp lệ.
        const numericId = Number(keyword);

        if (
          /^\d+$/.test(keyword) &&
          Number.isSafeInteger(numericId) &&
          numericId > 0 &&
          numericId <= 2147483647
        ) {
          conditions.push(
            {
              payment_id: numericId,
            },
            {
              payment_order_id: numericId,
            },
            {
              payment_user_id: numericId,
            },
          );
        }

        where.OR = conditions;
      }

      // Lọc trạng thái thanh toán.
      if (status) {
        where.payment_status = {
          is: {
            payment_status_code: status,
          },
        };
      }

      // Lọc phương thức thanh toán.
      if (method) {
        where.payment_method = {
          is: {
            payment_method_code: method,
          },
        };
      }

      // ========================================
      // 4. PAGINATION
      // ========================================

      const skip = (page - 1) * limit;

      // ========================================
      // 5. GET PAYMENT LIST
      // ========================================

      const [payments, total] =
        await this.prisma.$transaction([
          this.prisma.payment.findMany({
            where,

            skip,
            take: limit,

            include: {
              payment_method: true,

              payment_status: true,

              // Chỉ lấy số lượng giao dịch.
              // Không tải toàn bộ lịch sử giao dịch.
              _count: {
                select: {
                  payment_transaction: true,
                },
              },
            },

            orderBy: [
              {
                payment_created_at: 'desc',
              },
              {
                payment_id: 'desc',
              },
            ],
          }),

          this.prisma.payment.count({
            where,
          }),
        ]);

      // ========================================
      // 6. RESPONSE
      // ========================================

      return {
        success: true,
        message: 'Lấy danh sách thanh toán thành công.',
        data: payments,

        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      };
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }

      console.error('[GET PAYMENT LIST ERROR]', error);

      throw new InternalServerErrorException(
        'Không thể lấy danh sách thanh toán.',
      );
    }
  }

  // ========================================
  // 2. (GET) PAYMENT-DETAIL
  // ========================================

  async getPaymentDetail(
    accessToken: string,
    paymentId: number,
  ) {
    // ========================================
    // 1. CHECK PERMISSION
    // ========================================

    await this.checkPermission(
      accessToken,
      'payment-list:read',
    );

    // ========================================
    // 2. VALIDATE PAYMENT ID
    // ========================================

    if (
      !Number.isSafeInteger(paymentId) ||
      paymentId <= 0 ||
      paymentId > 2147483647
    ) {
      throw new BadRequestException(
        'ID thanh toán không hợp lệ.',
      );
    }

    try {
      // ========================================
      // 3. GET PAYMENT DETAIL
      // ========================================

      const payment = await this.prisma.payment.findUnique({
        where: {
          payment_id: paymentId,
        },

        include: {
          // Phương thức thanh toán.
          payment_method: true,

          // Trạng thái thanh toán.
          payment_status: true,

          // Lịch sử các lần giao dịch.
          payment_transaction: {
            select: {
              payment_transaction_id: true,
              payment_id: true,

              payment_transaction_transaction_code: true,

              payment_transaction_gateway_transaction_id: true,

              payment_transaction_gateway_response_code: true,

              payment_transaction_gateway_message: true,

              payment_transaction_created_at: true,

              payment_transaction_updated_at: true,

              payment_transaction_expired_at: true,

              payment_transaction_status_id: true,

              payment_transaction_status: true,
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
      });

      // ========================================
      // 4. CHECK PAYMENT
      // ========================================

      if (!payment) {
        throw new NotFoundException(
          'Không tìm thấy thông tin thanh toán.',
        );
      }

      // ========================================
      // 5. RESPONSE
      // ========================================

      return {
        success: true,
        message: 'Lấy chi tiết thanh toán thành công.',
        data: payment,
      };
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }

      console.error('[GET PAYMENT DETAIL ERROR]', error);

      throw new InternalServerErrorException(
        'Không thể lấy chi tiết thanh toán.',
      );
    }
  }
}
