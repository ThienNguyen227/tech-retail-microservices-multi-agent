import { Module } from '@nestjs/common';

import { CreatePromotionController } from './create_promotion.controller';
import { CreatePromotionService } from './create_promotion.service';

@Module({
  imports: [],
  controllers: [CreatePromotionController],
  providers: [CreatePromotionService],
  exports: [CreatePromotionService],
})
export class CreatePromotionModule {}