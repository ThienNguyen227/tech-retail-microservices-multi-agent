import { Module } from '@nestjs/common';

import { PrismaModule } from '../../../prisma/prisma.module';

import {
  CheckStockAvailabilityController,
} from './check_stock_availability.controller';

import {
  CheckStockAvailabilityService,
} from './check_stock_availability.service';

@Module({
  imports: [PrismaModule],

  controllers: [
    CheckStockAvailabilityController,
  ],

  providers: [
    CheckStockAvailabilityService,
  ],

  exports: [
    CheckStockAvailabilityService,
  ],
})
export class MultiAgentCheckStockAvailabilityModule {}