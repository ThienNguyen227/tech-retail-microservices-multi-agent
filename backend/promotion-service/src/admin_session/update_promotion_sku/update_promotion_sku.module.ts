import { Module } from '@nestjs/common';

import { UpdatePromotionSkuController } from './update_promotion_sku.controller';
import { UpdatePromotionSkuService } from './update_promotion_sku.service';

@Module({
  imports: [],
  controllers: [UpdatePromotionSkuController],
  providers: [UpdatePromotionSkuService],
  exports: [UpdatePromotionSkuService],
})
export class UpdatePromotionSkuModule {}