import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';

import { PrismaModule } from './prisma/prisma.module';
import { DirectDiscountModule } from './promotion/direct_discount/direct_discount.module';
import { CouponModule } from './promotion/coupon/coupon.module';
import { PromotionListModule } from './promotion/promotion_list/promotion_list.module';
import { PromotionListAdminModule } from './admin_session/promotion_list/promotion_list.module';
import { CreatePromotionModule } from './admin_session/create_promotion/create_promotion.module';
import { UpdatePromotionModule } from './admin_session/update_promotion/update_promotion.module';
import { AddPromotionSkusModule } from './admin_session/add_promotion_skus/add_promotion_skus.module';
import { UpdatePromotionSkuModule } from './admin_session/update_promotion_sku/update_promotion_sku.module';
import { DeletePromotionSkuModule } from './admin_session/delete_promotion_sku/delete_promotion_sku.module';
import { AddPromotionCouponModule } from './admin_session/add_promotion_coupon/add_promotion_coupon.module';
import { UpdatePromotionCouponModule } from './admin_session/update_promotion_coupon/update_promotion_coupon.module';
import { DeletePromotionCouponModule } from './admin_session/delete_promotion_coupon/delete_promotion_coupon.module';
import { PublishPromotionModule } from './admin_session/publish_promotion/publish_promotion.module';
import { CancelPromotionModule } from './admin_session/cancel_promotion/cancel_promotion.module';
import { PromotionSchedulerModule } from './admin_session/scheduler/promotion_scheduler.module';

// MULTI-AGENT
import { MultiAgentCouponModule } from './customer_session/multi_agent/coupon/coupon.module';
import { MultiAgentPromotionModule } from './customer_session/multi_agent/promotion/promotion.module';
import { MultiAgentAdminPromotionModule } from './admin_session/multi_agent/promotion/promotion.module';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    PrismaModule,
    DirectDiscountModule,
    CouponModule,
    PromotionListModule,

    // ADMIN-SESSION
    PromotionListAdminModule,
    CreatePromotionModule,
    UpdatePromotionModule,
    AddPromotionSkusModule,
    UpdatePromotionSkuModule,
    DeletePromotionSkuModule,
    AddPromotionCouponModule,
    UpdatePromotionCouponModule,
    DeletePromotionCouponModule,
    PublishPromotionModule,
    CancelPromotionModule,
    PromotionSchedulerModule,

    // MULTI-AGENT
    MultiAgentCouponModule,
    MultiAgentPromotionModule,
    MultiAgentAdminPromotionModule,
    


  ],

  controllers: [],

  providers: [
  ],
})
export class AppModule {}