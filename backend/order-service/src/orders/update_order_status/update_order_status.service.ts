import {
  Injectable,
  NotFoundException,
  BadRequestException
} from '@nestjs/common';

import { PrismaService } from '../../prisma/prisma.service';

export interface PaymentSucceededEventData {
  orderId: number;
}

export interface PaymentFailedEventData {
  orderId: number;
}

@Injectable()
export class UpdateOrderStatusService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  async markAsPaid(
    eventId: number,
    eventType: string,
    data: PaymentSucceededEventData,
  ) {
    // ======================================================
    // 1. VALIDATE EVENT
    // ======================================================

    if (
      !Number.isInteger(eventId) ||
      eventId <= 0
    ) {
      throw new BadRequestException(
        'Event ID không hợp lệ!',
      );
    }

    if (eventType !== 'payment.succeeded') {
      throw new BadRequestException(
        'Event type không hợp lệ!',
      );
    }

    if (
      !data ||
      !Number.isInteger(data.orderId) ||
      data.orderId <= 0
    ) {
      throw new BadRequestException(
        'Order ID không hợp lệ!',
      );
    }

    // ======================================================
    // 2. DATABASE TRANSACTION
    // ======================================================

    return await this.prisma.$transaction(
      async (tx) => {

        // ======================================================
        // 2.1. KIỂM TRA EVENT ĐÃ XỬ LÝ CHƯA
        // ======================================================

        const processedEvent =
          await tx.processedEvent.findUnique({
            where: {
              processed_event_event_id: eventId,
            },
            select: {
              processed_event_id: true,
            },
          });

        if (processedEvent) {
          return {
            success: true,
            alreadyProcessed: true,
            message: 'Event đã được xử lý trước đó!',
          };
        }

        // ======================================================
        // 2.2. KIỂM TRA ORDER TỒN TẠI
        // ======================================================

        const order = await tx.order.findUnique({
          where: {
            order_id: data.orderId,
          },
        });

        if (!order) {
          throw new NotFoundException(
            `Không tìm thấy Order: ${data.orderId}`,
          );
        }

        // ======================================================
        // 2.3. CẬP NHẬT PAYMENT STATUS -> PAID
        // ======================================================

        const updatedOrder =
          await tx.order.update({
            where: {
              order_id: data.orderId,
            },
            data: {
              order_order_payment_status_id: 2,
            },
          });

        // ======================================================
        // 2.4. GHI NHẬN EVENT ĐÃ XỬ LÝ
        // ======================================================

        await tx.processedEvent.create({
          data: {
            processed_event_event_id: eventId,
            processed_event_event_type: eventType,
          },
        });

        // ======================================================
        // 2.5. TRANSACTION COMMIT
        // ======================================================

        return {
          success: true,
          alreadyProcessed: false,
          message: 'Cập nhật trạng thái thanh toán thành công!',
          data: updatedOrder,
        };
      },
    );
  }

  async markAsFailed(
    eventId: number,
    eventType: string,
    data: PaymentFailedEventData,
  ) {
    // ======================================================
    // 1. VALIDATE EVENT
    // ======================================================

    if (!Number.isInteger(eventId) || eventId <= 0) {
      throw new BadRequestException(
        'Event ID không hợp lệ!',
      );
    }

    if (eventType !== 'payment.failed') {
      throw new BadRequestException(
        'Event type không hợp lệ!',
      );
    }

    if (
      !data ||
      !Number.isInteger(data.orderId) ||
      data.orderId <= 0
    ) {
      throw new BadRequestException(
        'Order ID không hợp lệ!',
      );
    }

    // ======================================================
    // 2. DATABASE TRANSACTION
    // ======================================================

    return await this.prisma.$transaction(
      async (tx) => {

        // ======================================================
        // 2.1. KIỂM TRA VÀ GHI NHẬN EVENT
        // ======================================================

        const processedEvent =
          await tx.processedEvent.createMany({
            data: [
              {
                processed_event_event_id: eventId,
                processed_event_event_type: eventType,
              },
            ],
            skipDuplicates: true,
          });

        if (processedEvent.count === 0) {
          return {
            success: true,
            alreadyProcessed: true,
            statusUpdated: false,
            message: 'Event đã được xử lý trước đó!',
          };
        }

        // ======================================================
        // 2.2. KIỂM TRA ORDER TỒN TẠI
        // ======================================================

        const order = await tx.order.findUnique({
          where: {
            order_id: data.orderId,
          },
        });

        if (!order) {
          throw new NotFoundException(
            `Không tìm thấy Order: ${data.orderId}`,
          );
        }

        // ======================================================
        // 2.3. KIỂM TRA ORDER ĐÃ THANH TOÁN CHƯA
        // ======================================================

        if (order.order_order_payment_status_id === 2) {
          return {
            success: true,
            alreadyProcessed: false,
            statusUpdated: false,
            message: 'Đơn hàng đã được thanh toán, giữ nguyên trạng thái PAID!',
            data: order,
          };
        }

        // ======================================================
        // 2.4. GIỮ NGUYÊN TRẠNG THÁI UNPAID
        // ======================================================

        // Thanh toán thất bại không làm thay đổi trạng thái
        // thanh toán của đơn hàng.
        // Trạng thái FAILED được quản lý tại Payment Service.

        return {
          success: true,
          alreadyProcessed: false,
          statusUpdated: false,
          message: 'Thanh toán thất bại, đơn hàng vẫn ở trạng thái UNPAID!',
          data: order,
        };
      },
    );
  }

  
}
