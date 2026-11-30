import {
  Injectable,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  InternalServerErrorException,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import axios from 'axios';
import { Prisma } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';

const COUPON_PERMISSION = 'promotion-coupon:update';
const MAX_INT = 2147483647;

type CouponPayload = {
  promotion_coupon_code: string;
  promotion_coupon_value: number;
  promotion_coupon_min_order_value: number;
  promotion_coupon_max_discount_value?: number | null;
  promotion_coupon_usage_limit: number;
  promotion_coupon_promotion_discount_type_id: number;
};

const promotionInclude = {
  promotion_type: {
    select: {
      promotion_type_id: true,
      promotion_type_code: true,
      promotion_type_name: true,
    },
  },
  promotion_status: {
    select: {
      promotion_status_id: true,
      promotion_status_code: true,
      promotion_status_name: true,
    },
  },
  promotion_skus: {
    include: {
      promotion_discount_type: {
        select: {
          promotion_discount_type_id: true,
          promotion_discount_type_code: true,
          promotion_discount_type_name: true,
        },
      },
    },
    orderBy: { promotion_sku_id: 'asc' },
  },
  promotion_coupons: {
    include: {
      promotion_discount_type: {
        select: {
          promotion_discount_type_id: true,
          promotion_discount_type_code: true,
          promotion_discount_type_name: true,
        },
      },
    },
    orderBy: { promotion_coupon_id: 'asc' },
  },
  _count: { select: { promotion_skus: true, promotion_coupons: true } },
} satisfies Prisma.PromotionInclude;

async function checkCouponPermission(accessToken: string) {
  const url = process.env.USER_SERVICE_URL?.replace(/\/+$/, '');
  if (!url) {
    throw new ServiceUnavailableException('Chưa cấu hình địa chỉ user-service.');
  }
  let allowed: boolean;
  try {
    const response = await axios.post<{ allowed: boolean }>(
      `${url}/api/v1/admin-session/user-service/check-permission`,
      { permission_name: COUPON_PERMISSION },
      { headers: { Authorization: `Bearer ${accessToken}` }, timeout: 10000 },
    );
    allowed = response.data?.allowed;
  } catch (error) {
    if (axios.isAxiosError(error)) {
      if (error.response?.status === 401) {
        throw new UnauthorizedException('Phiên đăng nhập không hợp lệ hoặc đã hết hạn.');
      }
      if (error.response?.status === 403) {
        throw new ForbiddenException('Bạn không có quyền kiểm tra quyền truy cập.');
      }
    }
    throw new ServiceUnavailableException('Không thể xác minh quyền truy cập từ user-service.');
  }
  if (allowed !== true) {
    throw new ForbiddenException('Bạn không có quyền quản lý Coupon khuyến mãi.');
  }
}

function validateId(id: number, label: string) {
  if (!Number.isSafeInteger(id) || id <= 0 || id > MAX_INT) {
    throw new BadRequestException(`ID ${label} không hợp lệ.`);
  }
}

function assertEditablePromotion(promotion: {
  promotion_type: { promotion_type_code: string };
  promotion_status: { promotion_status_code: string };
}) {
  if (promotion.promotion_type.promotion_type_code !== 'COUPON') {
    throw new BadRequestException('Chương trình không phải loại mã giảm giá (COUPON).');
  }
  if (!['DRAFT', 'SCHEDULED'].includes(promotion.promotion_status.promotion_status_code)) {
    throw new BadRequestException('Chỉ được quản lý Coupon khi chương trình ở trạng thái DRAFT hoặc SCHEDULED.');
  }
}

function assertUnusedCoupon(usedCount: number) {
  if (usedCount !== 0) {
    throw new ConflictException('Coupon đã có lượt sử dụng, không thể chỉnh sửa hoặc xóa.');
  }
}

function decimal(value: number | Prisma.Decimal, label: string, allowZero = false) {
  if (typeof value !== 'number' && !(value instanceof Prisma.Decimal)) {
    throw new BadRequestException(`${label} không hợp lệ.`);
  }
  const result = new Prisma.Decimal(value);
  if (!result.isFinite() || result.lt(0) || (!allowZero && result.eq(0)) ||
      result.gt('9999999999999.99') || result.decimalPlaces() > 2) {
    throw new BadRequestException(`${label} không hợp lệ (tối đa 13 chữ số phần nguyên và 2 chữ số thập phân).`);
  }
  return result;
}

// Dùng chung cho CREATE và UPDATE, kiểm tra trên toàn bộ dữ liệu sau khi gộp PATCH.
async function validateCouponData(tx: Prisma.TransactionClient, input: {
  promotion_coupon_code: string;
  promotion_coupon_value: number | Prisma.Decimal;
  promotion_coupon_min_order_value: number | Prisma.Decimal;
  promotion_coupon_max_discount_value: number | Prisma.Decimal | null;
  promotion_coupon_usage_limit: number;
  promotion_coupon_promotion_discount_type_id: number;
}) {
  const code = typeof input.promotion_coupon_code === 'string'
    ? input.promotion_coupon_code.trim() : '';
  if (!code) throw new BadRequestException('Mã Coupon không được để trống.');
  validateId(input.promotion_coupon_promotion_discount_type_id, 'loại giảm giá');
  const discountType = await tx.promotionDiscountType.findUnique({
    where: { promotion_discount_type_id: input.promotion_coupon_promotion_discount_type_id },
  });
  if (!discountType || !['PERCENTAGE', 'FIXED_AMOUNT'].includes(discountType.promotion_discount_type_code)) {
    throw new BadRequestException('Loại giảm giá không tồn tại hoặc không được hỗ trợ.');
  }
  const value = decimal(input.promotion_coupon_value, 'Mức giảm giá');
  if (discountType.promotion_discount_type_code === 'PERCENTAGE' && value.gt(100)) {
    throw new BadRequestException('Mức giảm phần trăm không được vượt quá 100%.');
  }
  const minOrder = decimal(input.promotion_coupon_min_order_value, 'Giá trị đơn hàng tối thiểu', true);
  const maxDiscount = input.promotion_coupon_max_discount_value === null ? null
    : decimal(input.promotion_coupon_max_discount_value, 'Mức giảm tối đa');
  if (!Number.isInteger(input.promotion_coupon_usage_limit) ||
      input.promotion_coupon_usage_limit <= 0 || input.promotion_coupon_usage_limit > MAX_INT) {
    throw new BadRequestException('Giới hạn lượt sử dụng phải là số nguyên dương hợp lệ.');
  }
  return {
    promotion_coupon_code: code,
    promotion_coupon_value: value,
    promotion_coupon_min_order_value: minOrder,
    promotion_coupon_max_discount_value: maxDiscount,
    promotion_coupon_usage_limit: input.promotion_coupon_usage_limit,
    promotion_coupon_promotion_discount_type_id: input.promotion_coupon_promotion_discount_type_id,
  };
}

function throwCouponError(error: unknown, action: string): never {
  if (error instanceof HttpException) throw error;
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') throw new ConflictException('Mã Coupon đã tồn tại trong hệ thống.');
    if (error.code === 'P2025') throw new NotFoundException('Coupon hoặc chương trình khuyến mãi không còn tồn tại.');
    if (error.code === 'P2034') throw new ConflictException('Chương trình đang được cập nhật. Vui lòng làm mới dữ liệu và thử lại.');
  }
  console.error(`PROMOTION COUPON ${action}:`, error);
  throw new InternalServerErrorException(`Không thể ${action} Coupon khuyến mãi.`);
}

@Injectable()
export class UpdatePromotionCouponService {
  constructor(private readonly prisma: PrismaService) {}

  async updatePromotionCoupon(accessToken: string, couponId: number, payload: Partial<CouponPayload>) {
    await checkCouponPermission(accessToken);
    validateId(couponId, 'Coupon');
    if ([payload.promotion_coupon_code, payload.promotion_coupon_value,
         payload.promotion_coupon_min_order_value, payload.promotion_coupon_max_discount_value,
         payload.promotion_coupon_usage_limit, payload.promotion_coupon_promotion_discount_type_id]
        .every((value) => value === undefined)) {
      throw new BadRequestException('Không có thông tin cần cập nhật.');
    }
    try {
      const result = await this.prisma.$transaction(async (tx) => {
        const coupon = await tx.promotionCoupon.findUnique({
          where: { promotion_coupon_id: couponId },
          include: { promotion: { include: { promotion_type: true, promotion_status: true } } },
        });
        if (!coupon) throw new NotFoundException('Coupon không tồn tại.');
        assertEditablePromotion(coupon.promotion);
        assertUnusedCoupon(coupon.promotion_coupon_used_count);

        // Kiểm tra giá trị cuối cùng của tất cả các trường, kể cả trường không gửi.
        const data = await validateCouponData(tx, {
          promotion_coupon_code: payload.promotion_coupon_code !== undefined ? payload.promotion_coupon_code : coupon.promotion_coupon_code,
          promotion_coupon_value: payload.promotion_coupon_value !== undefined ? payload.promotion_coupon_value : coupon.promotion_coupon_value,
          promotion_coupon_min_order_value: payload.promotion_coupon_min_order_value !== undefined ? payload.promotion_coupon_min_order_value : coupon.promotion_coupon_min_order_value,
          promotion_coupon_max_discount_value: payload.promotion_coupon_max_discount_value !== undefined ? payload.promotion_coupon_max_discount_value : coupon.promotion_coupon_max_discount_value,
          promotion_coupon_usage_limit: payload.promotion_coupon_usage_limit !== undefined ? payload.promotion_coupon_usage_limit : coupon.promotion_coupon_usage_limit,
          promotion_coupon_promotion_discount_type_id: payload.promotion_coupon_promotion_discount_type_id !== undefined ? payload.promotion_coupon_promotion_discount_type_id : coupon.promotion_coupon_promotion_discount_type_id,
        });
        await tx.promotionCoupon.update({
          where: { promotion_coupon_id: couponId },
          data,
        });
        return tx.promotion.update({
          where: { promotion_id: coupon.promotion_coupon_promotion_id },
          data: { promotion_updated_at: new Date() },
          include: promotionInclude,
        });
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
      return {
        success: true,
        message: 'Cập nhật Coupon thành công.',
        updatedCouponId: couponId,
        data: result,
      };
    } catch (error) {
      throwCouponError(error, 'cập nhật');
    }
  }
}
