import { Module } from '@nestjs/common';

import { SearchWarrantyController } from './search_warranty.controller';
import { SearchWarrantyService } from './search_warranty.service';

@Module({
  imports: [],
  controllers: [SearchWarrantyController],
  providers: [SearchWarrantyService],
  exports: [],
})
export class SearchWarrantyModule {}