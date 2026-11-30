import { Module } from '@nestjs/common';
import { PromotionSchedulerService } from './promotion_scheduler.service';

@Module({
  imports: [],
  providers: [PromotionSchedulerService],
  exports: [PromotionSchedulerService],
})
export class PromotionSchedulerModule {}