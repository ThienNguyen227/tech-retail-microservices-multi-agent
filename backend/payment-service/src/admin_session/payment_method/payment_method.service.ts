
import {
  Injectable,
  InternalServerErrorException,
  UnauthorizedException,
  ForbiddenException,
  ServiceUnavailableException,
} from '@nestjs/common';

import axios from 'axios';

import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class PaymentMethodService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  // ========================================
  // CHECK PERMISSION
  // ========================================

  private async checkPermission(
    accessToken: string,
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
          permission_name: 'payment-method:read',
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
        'Bạn không có quyền xem phương thức thanh toán.',
      );
    }
  }

  // ========================================
  // 1. (GET) PAYMENT-METHOD-LIST
  // ========================================

  async getPaymentMethodList(
    accessToken: string,
  ) {
    // ========================================
    // 1. CHECK PERMISSION
    // ========================================

    await this.checkPermission(accessToken);

    try {
      // ========================================
      // 2. GET PAYMENT METHODS
      // ========================================

      const paymentMethods =
        await this.prisma.paymentMethod.findMany({
          select: {
            payment_method_id: true,
            payment_method_code: true,
            payment_method_name: true,
            payment_method_status: true,
          },

          orderBy: {
            payment_method_id: 'asc',
          },
        });

      // ========================================
      // 3. RESPONSE
      // ========================================

      return {
        success: true,
        message: 'Lấy danh sách phương thức thanh toán thành công.',
        total: paymentMethods.length,
        data: paymentMethods,
      };
    } catch (error) {
      console.error(
        '[GET PAYMENT METHOD LIST ERROR]',
        error,
      );

      throw new InternalServerErrorException(
        'Không thể lấy danh sách phương thức thanh toán.',
      );
    }
  }
}
