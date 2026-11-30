import { Module } from '@nestjs/common';
import { PublishPromotionController } from './publish_promotion.controller';
import { PublishPromotionService } from './publish_promotion.service';

@Module({
  imports: [],
  controllers: [PublishPromotionController],
  providers: [PublishPromotionService],
  exports: [PublishPromotionService],
})
export class PublishPromotionModule {}
