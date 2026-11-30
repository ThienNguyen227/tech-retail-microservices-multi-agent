import { Module } from '@nestjs/common';

import { DeletePromotionSkuController } from './delete_promotion_sku.controller';
import { DeletePromotionSkuService } from './delete_promotion_sku.service';

@Module({
  imports: [],
  controllers: [DeletePromotionSkuController],
  providers: [DeletePromotionSkuService],
  exports: [DeletePromotionSkuService],
})
export class DeletePromotionSkuModule {}