import {
  BadRequestException,
  ConflictException,
  HttpException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';

import { PrismaService } from '../../../prisma/prisma.service';

@Injectable()
export class MultiAgentCancelOrderService {
  constructor(private readonly prisma: PrismaService) {}

  // 1. CANCEL ORDER
  async cancelOrder(userId: string, orderId: number) {
    const customerId = Number(userId);

    // 1. VALIDATE USER
    if (!Number.isSafeInteger(customerId) || customerId <= 0) {
      throw new UnauthorizedException('Tài khoản không hợp lệ.');
    }

    // 2. VALIDATE ORDER ID
    if (
      !Number.isSafeInteger(orderId) ||
      orderId <= 0 ||
      orderId > 2147483647
    ) {
      throw new BadRequestException('Mã đơn hàng không hợp lệ.');
    }

    try {
      // 3. CANCEL ORDER AND CREATE OUTBOX EVENT
      const cancelledOrder = await this.prisma.$transaction(
        async (tx) => {
          // 3.1. ATOMIC CONDITIONAL UPDATE
          const result = await tx.order.updateMany({
            where: {
              order_id: orderId,
              order_user_id: customerId,
              order_order_processing_status_id: 1,
            },
            data: {
              order_order_processing_status_id: 8,
            },
          });

          // 3.2. HANDLE UPDATE FAILURE
          if (result.count === 0) {
            const order = await tx.order.findFirst({
              where: {
                order_id: orderId,
                order_user_id: customerId,
              },
              select: {
                order_order_processing_status_id: true,
              },
            });

            if (!order) {
              throw new NotFoundException(
                'Không tìm thấy đơn hàng.',
              );
            }

            if (order.order_order_processing_status_id === 8) {
              throw new ConflictException(
                'Đơn hàng này đã được hủy trước đó.',
              );
            }

            throw new ConflictException(
              'Chỉ có thể hủy đơn hàng đang chờ xác nhận.',
            );
          }

          // 3.3. GET CANCELLED ORDER
          const updatedOrder = await tx.order.findUniqueOrThrow({
            where: {
              order_id: orderId,
            },
            include: {
              order_item: true,
            },
          });

          // 3.4. CREATE OUTBOX EVENT
          await tx.outboxEvent.create({
            data: {
              outbox_event_type: 'order.cancelled',
              outbox_event_payload: {
                orderId: updatedOrder.order_id,
                branchId: updatedOrder.order_branch_id,
                items: updatedOrder.order_item.map((item) => ({
                  sku: item.order_item_sku,
                  quantity: item.order_item_quantity,
                  serialNumber: item.order_item_serial_number,
                })),
              },
            },
          });

          return updatedOrder;
        },
      );

      // 4. RETURN RESULT
      return {
        success: true,
        message: 'Hủy đơn hàng thành công.',
        data: cancelledOrder,
      };
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }

      console.error('[MULTI AGENT CANCEL ORDER ERROR]', error);

      throw new InternalServerErrorException(
        'Không thể hủy đơn hàng.',
      );
    }
  }
}