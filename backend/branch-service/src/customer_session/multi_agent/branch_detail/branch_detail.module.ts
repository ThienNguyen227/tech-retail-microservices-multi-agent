import { Module } from '@nestjs/common';

import { PrismaModule } from '../../../prisma/prisma.module';

import { BranchDetailController } from './branch_detail.controller';
import { BranchDetailService } from './branch_detail.service';

@Module({
  imports: [PrismaModule],

  controllers: [
    BranchDetailController,
  ],

  providers: [
    BranchDetailService,
  ],

  exports: [
    BranchDetailService,
  ],
})
export class BranchDetailMultiAgentModule {}