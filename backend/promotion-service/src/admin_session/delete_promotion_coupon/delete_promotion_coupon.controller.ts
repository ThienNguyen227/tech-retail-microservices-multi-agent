import {
  Controller,
  Delete,
  Param,
  ParseIntPipe,
  Headers,
  UseGuards,
  UnauthorizedException,
} from '@nestjs/common';

import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { DeletePromotionCouponService } from './delete_promotion_coupon.service';

@Controller('api/v1/admin-session/promotion-service')
export class DeletePromotionCouponController {
  constructor(
    private readonly deletePromotionCouponService: DeletePromotionCouponService,
  ) {}

  // 1. (DELETE) DELETE PROMOTION COUPON
  @UseGuards(JwtAuthGuard)
  @Delete('promotion-coupon/:couponId')
  deletePromotionCoupon(
    @Headers('authorization') authorization: string,
    @Param('couponId', ParseIntPipe) couponId: number,
  ) {
    const match = authorization?.match(/^Bearer\s+(\S+)$/i);

    if (!match) {
      throw new UnauthorizedException(
        'Thiếu access token hợp lệ.',
      );
    }

    const accessToken = match[1];

    return this.deletePromotionCouponService.deletePromotionCoupon(
      accessToken,
      couponId,
    );
  }
}