import {
  Injectable,
  BadRequestException,
  ConflictException,
  InternalServerErrorException,
} from '@nestjs/common';

import { MultiAgentCreateOrderDto } from './create_order.dto';
import { CreateOrderService } from '../../create_order/create_order.service';
import { CalculateFinalPriceService } from '../../../ai_session/calculate_final_price/calculate_final_price.service';
import type { CreateOrderDto } from '../../../orders/dto/create_order/create_order.dto';

@Injectable()
export class MultiAgentCreateOrderService {
  constructor(
    private readonly createOrderService: CreateOrderService,
    private readonly calculateFinalPriceService: CalculateFinalPriceService,
  ) {}

  // 1. (POST) CREATE ORDER
  async createOrder(
    userId: string,
    dto: MultiAgentCreateOrderDto,
    authorization: string,
  ) {
    // ==========================================
    // 1. KIỂM TRA DANH SÁCH SẢN PHẨM
    // ==========================================
    if (!Array.isArray(dto.items) || !dto.items.length) {
      throw new BadRequestException(
        'Đơn hàng phải có ít nhất một sản phẩm',
      );
    }

    const itemsBySku = new Map<
      string,
      MultiAgentCreateOrderDto['items'][number]
    >();

    for (const item of dto.items) {
      if (!item || typeof item.sku !== 'string') {
        throw new BadRequestException('SKU không hợp lệ');
      }

      const sku = item.sku.trim();

      if (!sku) {
        throw new BadRequestException('SKU không hợp lệ');
      }

      if (itemsBySku.has(sku)) {
        throw new BadRequestException(
          `SKU ${sku} bị trùng trong đơn hàng`,
        );
      }

      itemsBySku.set(sku, {
        ...item,
        sku,
      });
    }

    // ==========================================
    // 2. TÍNH LẠI GIÁ TỪ BACKEND
    // ==========================================
    const priceResult =
      await this.calculateFinalPriceService.calculateFinalPrice(
        Array.from(itemsBySku.values()).map((item) => ({
          sku: item.sku,
          quantity: item.quantity,
        })),
        dto.couponId ?? null,
      );

    // ==========================================
    // 3. KIỂM TRA KẾT QUẢ TÍNH GIÁ
    // ==========================================
    if (priceResult.notFoundSkus.length > 0) {
      throw new BadRequestException({
        message: 'Một số sản phẩm không tồn tại',
        notFoundSkus: priceResult.notFoundSkus,
      });
    }

    if (priceResult.products.length !== itemsBySku.size) {
      throw new BadRequestException(
        'Không thể xác minh đầy đủ giá sản phẩm',
      );
    }

    // Hiện tại sử dụng phí vận chuyển bằng 0.
    const shippingFee = 0;
    const totalAmount = priceResult.totalAmount + shippingFee;

    if (!Number.isFinite(totalAmount) || totalAmount < 0) {
      throw new InternalServerErrorException(
        'Kết quả tính giá không hợp lệ',
      );
    }

    // ==========================================
    // 4. KIỂM TRA COUPON
    // ==========================================
    if (dto.couponId != null && !priceResult.couponApplied) {
      throw new ConflictException({
        code: 'COUPON_NOT_APPLIED',
        message:
          priceResult.coupon?.message ||
          'Coupon không thể áp dụng',
        quote: {
          ...priceResult,
          shippingFee,
          totalAmount,
        },
      });
    }

    // ==========================================
    // 5. ĐỐI CHIẾU GIÁ KHÁCH HÀNG ĐÃ XÁC NHẬN
    // ==========================================
    if (dto.expectedTotalAmount !== totalAmount) {
      throw new ConflictException({
        code: 'ORDER_PRICE_CHANGED',
        message:
          'Giá đơn hàng đã thay đổi. Vui lòng xác nhận lại.',
        expectedTotalAmount: dto.expectedTotalAmount,
        currentTotalAmount: totalAmount,
        quote: {
          ...priceResult,
          shippingFee,
          totalAmount,
        },
      });
    }

    // ==========================================
    // 6. XÂY DỰNG DTO ĐẶT HÀNG
    // ==========================================
    const orderItems = priceResult.products.map((product) => {
      const item = itemsBySku.get(product.sku);

      if (!item || item.quantity !== product.quantity) {
        throw new InternalServerErrorException(
          'Kết quả tính giá không khớp sản phẩm',
        );
      }

      return {
        sku: product.sku,
        productName: item.productName.trim(),
        imageUrl: item.imageUrl ?? '',
        quantity: product.quantity,

        // Đơn giá sau khuyến mãi trực tiếp.
        price: product.price - product.directDiscountAmount,

        subtotal: product.subtotal,

        promotionId: product.promotionId ?? undefined,
        promotionName: product.promotionName ?? undefined,

        // Tổng giảm giá của SKU theo số lượng.
        directDiscountAmount:
          product.totalDirectDiscountAmount,
      };
    });

    const orderData: CreateOrderDto = {
      userId,

      fulfillmentType: dto.fulfillmentType,
      branchId: dto.branchId,

      recipientName: dto.recipientName.trim(),
      recipientPhone: dto.recipientPhone.trim(),

      addressLine: dto.addressLine.trim(),
      ward: dto.ward.trim(),
      province: dto.province.trim(),

      items: orderItems,

      subtotal: priceResult.subtotal,
      shippingFee,

      couponId: priceResult.couponId ?? undefined,
      couponName: priceResult.couponName ?? undefined,
      couponDiscountAmount: priceResult.couponDiscountAmount,

      discountAmount: priceResult.discountAmount,
      totalAmount,

      paymentMethod: dto.paymentMethod,
    };

    // ==========================================
    // 7. TẠO ĐƠN HÀNG
    // ==========================================
    return this.createOrderService.createOrder(
      userId,
      orderData,
      authorization,
    );
  }
}