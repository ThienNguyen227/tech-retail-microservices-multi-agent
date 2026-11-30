import { Module } from '@nestjs/common';
import { UpdatePromotionCouponController } from './update_promotion_coupon.controller';
import { UpdatePromotionCouponService } from './update_promotion_coupon.service';

@Module({
  controllers: [UpdatePromotionCouponController],
  providers: [UpdatePromotionCouponService],
  exports: [UpdatePromotionCouponService],
})
export class UpdatePromotionCouponModule {}
