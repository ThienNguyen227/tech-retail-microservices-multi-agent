import { Module } from '@nestjs/common';
import { CancelPromotionController } from './cancel_promotion.controller';
import { CancelPromotionService } from './cancel_promotion.service';

@Module({
  imports: [],
  controllers: [CancelPromotionController],
  providers: [CancelPromotionService],
  exports: [CancelPromotionService],
})
export class CancelPromotionModule {}
