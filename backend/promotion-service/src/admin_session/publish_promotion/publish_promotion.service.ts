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

const PERMISSION = 'promotion:publish';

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

@Injectable()
export class PublishPromotionService {
  constructor(private readonly prisma: PrismaService) {}

  // 1. CHECK PERMISSION
  private async checkPermission(accessToken: string): Promise<void> {
    const userServiceUrl = process.env.USER_SERVICE_URL?.replace(/\/+$/, '');
    if (!userServiceUrl) {
      throw new ServiceUnavailableException('Chưa cấu hình địa chỉ user-service.');
    }

    let allowed: boolean;
    try {
      const response = await axios.post<{ allowed: boolean }>(
        `${userServiceUrl}/api/v1/admin-session/user-service/check-permission`,
        { permission_name: PERMISSION },
        {
          headers: { Authorization: `Bearer ${accessToken}` },
          timeout: 10000,
        },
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
      throw new ForbiddenException('Bạn không có quyền phát hành chương trình khuyến mãi.');
    }
  }

  // (PATCH) PUBLISH PROMOTION
  async publishPromotion(accessToken: string, promotionId: number) {
    await this.checkPermission(accessToken);

    // 2. VALIDATE INPUT
    if (!Number.isSafeInteger(promotionId) || promotionId <= 0 || promotionId > 2147483647) {
      throw new BadRequestException('ID chương trình khuyến mãi không hợp lệ.');
    }

    try {
      const result = await this.prisma.$transaction(
        async (tx) => {
          // 3. CHECK PROMOTION
          const promotion = await tx.promotion.findUnique({
            where: { promotion_id: promotionId },
            include: {
              promotion_type: true,
              promotion_status: true,
              _count: { select: { promotion_skus: true, promotion_coupons: true } },
            },
          });
          if (!promotion) {
            throw new NotFoundException('Chương trình khuyến mãi không tồn tại.');
          }

          // 4. CHECK PROMOTION STATUS
          const previousStatus = promotion.promotion_status.promotion_status_code;
          if (previousStatus !== 'DRAFT') {
            throw new BadRequestException('Chỉ được phát hành chương trình ở trạng thái DRAFT.');
          }

          // 5. CHECK PROMOTION CONTENT
          const typeCode = promotion.promotion_type.promotion_type_code;
          if (typeCode === 'DIRECT_DISCOUNT') {
            if (promotion._count.promotion_skus < 1) {
              throw new BadRequestException('Chương trình giảm giá trực tiếp phải có ít nhất một SKU.');
            }
          } else if (typeCode === 'COUPON') {
            if (promotion._count.promotion_coupons < 1) {
              throw new BadRequestException('Chương trình mã giảm giá phải có ít nhất một Coupon.');
            }
          } else {
            throw new BadRequestException('Loại chương trình khuyến mãi không được hỗ trợ.');
          }

          // 6. CHECK PROMOTION TIME
          const startAt = promotion.promotion_start_at.getTime();
          const endAt = promotion.promotion_end_at.getTime();
          const now = new Date();
          if (!Number.isFinite(startAt) || !Number.isFinite(endAt) || endAt <= startAt) {
            throw new BadRequestException('Thời gian bắt đầu và kết thúc không hợp lệ.');
          }
          if (endAt <= now.getTime()) {
            throw new BadRequestException('Chương trình đã qua thời gian kết thúc, không thể phát hành.');
          }

          // 7. DETERMINE NEXT STATUS (start <= now < end => ACTIVE)
          const nextStatus = now.getTime() < startAt ? 'SCHEDULED' : 'ACTIVE';

          // LOOK UP MASTER DATA BY CODE (không hard-code status ID)
          const targetStatus = await tx.promotionStatus.findUnique({
            where: { promotion_status_code: nextStatus },
            select: { promotion_status_id: true },
          });
          if (!targetStatus) {
            throw new InternalServerErrorException(`Thiếu Master Data trạng thái ${nextStatus}.`);
          }

          // UPDATE AND RETURN FULL PROMOTION
          const updatedPromotion = await tx.promotion.update({
            where: { promotion_id: promotionId },
            data: {
              promotion_status_id: targetStatus.promotion_status_id,
              promotion_updated_at: now,
            },
            include: promotionInclude,
          });

          return { previousStatus, nextStatus, promotion: updatedPromotion };
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );

      return {
        success: true,
        message: result.nextStatus === 'ACTIVE'
          ? 'Phát hành chương trình thành công. Chương trình đang diễn ra.'
          : 'Phát hành chương trình thành công. Chương trình đã được lên lịch.',
        previousStatus: result.previousStatus,
        newStatus: result.nextStatus,
        data: result.promotion,
      };
    } catch (error) {
      if (error instanceof HttpException) throw error;
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2025') {
          throw new NotFoundException('Chương trình khuyến mãi không còn tồn tại.');
        }
        if (error.code === 'P2034') {
          throw new ConflictException('Chương trình đang được cập nhật. Vui lòng làm mới dữ liệu và thử lại.');
        }
      }
      console.error('PUBLISH PROMOTION ERROR:', error);
      throw new InternalServerErrorException('Không thể phát hành chương trình khuyến mãi.');
    }
  }
}
