import { Module } from '@nestjs/common';

import { PrismaModule } from '../../prisma/prisma.module';

import { BranchManagementController } from './branch_management.controller';
import { BranchManagementService } from './branch_management.service';

@Module({
  imports: [
    PrismaModule,
  ],

  controllers: [
    BranchManagementController,
  ],

  providers: [
    BranchManagementService,
  ],

  exports: [
    BranchManagementService,
  ],
})
export class BranchManagementModule {}