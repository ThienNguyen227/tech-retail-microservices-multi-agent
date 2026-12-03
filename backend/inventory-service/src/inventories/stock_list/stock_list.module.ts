import { Module } from '@nestjs/common';

import { StockListController } from './stock_list.controller';
import { StockListService } from './stock_list.service';

@Module({
  imports: [],

  controllers: [
    StockListController,
  ],

  providers: [
    StockListService,
  ],

  exports: [
    StockListService,
  ],
})
export class StockListModule {}