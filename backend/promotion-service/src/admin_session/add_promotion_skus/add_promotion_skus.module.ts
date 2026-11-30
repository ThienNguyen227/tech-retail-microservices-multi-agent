import { Module } from '@nestjs/common';

import { AddPromotionSkusController } from './add_promotion_skus.controller';
import { AddPromotionSkusService } from './add_promotion_skus.service';

@Module({
  imports: [],
  controllers: [AddPromotionSkusController],
  providers: [AddPromotionSkusService],
  exports: [AddPromotionSkusService],
})
export class AddPromotionSkusModule {}