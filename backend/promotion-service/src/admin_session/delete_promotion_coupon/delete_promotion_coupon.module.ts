import { Module } from '@nestjs/common';
import { DeletePromotionCouponController } from './delete_promotion_coupon.controller';
import { DeletePromotionCouponService } from './delete_promotion_coupon.service';

@Module({
  controllers: [DeletePromotionCouponController],
  providers: [DeletePromotionCouponService],
  exports: [DeletePromotionCouponService],
})
export class DeletePromotionCouponModule {}
