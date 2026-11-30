import { Module } from '@nestjs/common';
import { AddPromotionCouponController } from './add_promotion_coupon.controller';
import { AddPromotionCouponService } from './add_promotion_coupon.service';

@Module({
  controllers: [AddPromotionCouponController],
  providers: [AddPromotionCouponService],
  exports: [AddPromotionCouponService],
})
export class AddPromotionCouponModule {}
