import { Module } from '@nestjs/common';

import { WarrantyInformationController } from './warranty_information.controller';
import { WarrantyInformationService } from './warranty_information.service';

@Module({
  imports: [],
  controllers: [WarrantyInformationController],
  providers: [WarrantyInformationService],
  exports: [],
})
export class WarrantyInformationMultiAgentModule {}