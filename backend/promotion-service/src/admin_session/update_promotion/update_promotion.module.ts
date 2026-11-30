import { Module } from '@nestjs/common';

import { UpdatePromotionController } from './update_promotion.controller';
import { UpdatePromotionService } from './update_promotion.service';

@Module({
  imports: [],
  controllers: [UpdatePromotionController],
  providers: [UpdatePromotionService],
  exports: [UpdatePromotionService],
})
export class UpdatePromotionModule {}