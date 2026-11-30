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

const COUPON_PERMISSION = 'promotion-coupon:delete';
const MAX_INT = 2147483647;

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
export class DeletePromotionCouponService {
  constructor(private readonly prisma: PrismaService) {}

  async deletePromotionCoupon(accessToken: string, couponId: number) {
    await checkCouponPermission(accessToken);
    validateId(couponId, 'Coupon');
    try {
      const result = await this.prisma.$transaction(async (tx) => {
        const coupon = await tx.promotionCoupon.findUnique({
          where: { promotion_coupon_id: couponId },
          include: { promotion: { include: { promotion_type: true, promotion_status: true } } },
        });
        if (!coupon) throw new NotFoundException('Coupon không tồn tại.');
        assertEditablePromotion(coupon.promotion);
        assertUnusedCoupon(coupon.promotion_coupon_used_count);
        await tx.promotionCoupon.delete({ where: { promotion_coupon_id: couponId } });
        const updatedPromotion = await tx.promotion.update({
          where: { promotion_id: coupon.promotion_coupon_promotion_id },
          data: { promotion_updated_at: new Date() },
          include: promotionInclude,
        });
        return { code: coupon.promotion_coupon_code, promotion: updatedPromotion };
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
      return {
        success: true,
        message: `Xóa Coupon ${result.code} thành công.`,
        deletedCouponId: couponId,
        deletedCoupon: result.code,
        data: result.promotion,
      };
    } catch (error) {
      throwCouponError(error, 'xóa');
    }
  }
}
