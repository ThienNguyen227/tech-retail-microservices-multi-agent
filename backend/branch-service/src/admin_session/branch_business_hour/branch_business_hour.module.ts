import { Module } from '@nestjs/common';

import { PrismaModule } from '../../prisma/prisma.module';

import { BranchBusinessHourController } from './branch_business_hour.controller';
import { BranchBusinessHourService } from './branch_business_hour.service';

@Module({
  imports: [
    PrismaModule,
  ],

  controllers: [
    BranchBusinessHourController,
  ],

  providers: [
    BranchBusinessHourService,
  ],

  exports: [
    BranchBusinessHourService,
  ],
})
export class BranchBusinessHourModule {}