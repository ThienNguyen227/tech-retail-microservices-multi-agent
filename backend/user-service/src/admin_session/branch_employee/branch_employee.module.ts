import { Module } from '@nestjs/common';

import { PrismaModule } from '../../prisma/prisma.module';

import { BranchEmployeeController } from './branch_employee.controller';
import { BranchEmployeeService } from './branch_employee.service';

@Module({
  imports: [PrismaModule],
  controllers: [BranchEmployeeController],
  providers: [BranchEmployeeService],
  exports: [],
})
export class BranchEmployeeModule {}