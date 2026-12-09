import { Module } from '@nestjs/common';

import { PrismaModule } from '../../../prisma/prisma.module';

import { BranchListController } from './branch_list.controller';
import { BranchListService } from './branch_list.service';

@Module({
  imports: [PrismaModule],

  controllers: [
    BranchListController,
  ],

  providers: [
    BranchListService,
  ],

  exports: [
    BranchListService,
  ],
})
export class BranchListMultiAgentModule {}