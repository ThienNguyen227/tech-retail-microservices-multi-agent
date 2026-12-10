import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';

import { PrismaService } from '../../../prisma/prisma.service';

@Injectable()
export class OrderInformationService {
  constructor(private readonly prisma: PrismaService) {}

  // 1. VALIDATE USER ID
  private validateUserId(userId: string): number {
    const id = Number(userId);

    if (!Number.isSafeInteger(id) || id <= 0 || id > 2147483647) {
      throw new UnauthorizedException('Tài khoản không hợp lệ.');
    }

    return id;
  }

  // 2. GET ORDER LIST
  async getOrderList(userId: string) {
    const customerId = this.validateUserId(userId);

    const orders = await this.prisma.order.findMany({
      where: {
        order_user_id: customerId,
      },
      include: {
        order_item: true,
      },
      orderBy: {
        order_created_at: 'desc',
      },
    });

    return {
      total: orders.length,
      orders,
    };
  }

  // 3. GET ORDER DETAIL
  async getOrderDetail(
    userId: string,
    orderId?: string,
    orderCode?: string,
  ) {
    const customerId = this.validateUserId(userId);

    // 3.1. VALIDATE PARAMETERS
    if (orderId !== undefined && typeof orderId !== 'string') {
      throw new BadRequestException('Order ID không hợp lệ.');
    }

    if (orderCode !== undefined && typeof orderCode !== 'string') {
      throw new BadRequestException('Mã đơn hàng không hợp lệ.');
    }

    const id = orderId?.trim();
    const code = orderCode?.trim();

    if ((!id && !code) || (id && code)) {
      throw new BadRequestException(
        'Vui lòng cung cấp orderId hoặc orderCode.',
      );
    }

    let numericOrderId: number | undefined;

    if (id) {
      numericOrderId = Number(id);

      if (
        !/^\d+$/.test(id) ||
        !Number.isSafeInteger(numericOrderId) ||
        numericOrderId <= 0 ||
        numericOrderId > 2147483647
      ) {
        throw new BadRequestException('Order ID không hợp lệ.');
      }
    }

    if (code && code.length > 200) {
      throw new BadRequestException('Mã đơn hàng không hợp lệ.');
    }

    // 3.2. GET ORDER
    const order = await this.prisma.order.findFirst({
      where: {
        order_user_id: customerId,
        ...(numericOrderId !== undefined
          ? { order_id: numericOrderId }
          : { order_code: code }),
      },
      include: {
        order_item: true,
      },
    });

    // 3.3. CHECK ORDER
    if (!order) {
      throw new NotFoundException('Không tìm thấy đơn hàng.');
    }

    return order;
  }
}