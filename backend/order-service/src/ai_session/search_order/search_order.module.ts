import { Module } from '@nestjs/common';

import { SearchOrderController } from './search_order.controller';
import { SearchOrderService } from './search_order.service';

@Module({
  imports: [],
  controllers: [SearchOrderController],
  providers: [SearchOrderService],
  exports: [],
})
export class SearchOrderModule {}