import { Module } from '@nestjs/common';
import { PrismaModule } from './prisma/prisma.module';
import { BranchModule } from './branches/branch.module';

import { BranchAddressModule } from './ai_session/branch_address/branch_address.module';

// ADMIN-SESSION
import { BranchManagementModule } from './admin_session/branch_management/branch_management.module';
import { BranchAddressAdminModule } from './admin_session/branch_address/branch_address.module';
import { BranchBusinessHourModule } from './admin_session/branch_business_hour/branch_business_hour.module';
@Module({
  imports: 
  [
    PrismaModule, 
    BranchModule, 
    BranchAddressModule,
    // ADMIN-SESSION
    BranchManagementModule,
    BranchAddressAdminModule,
    BranchBusinessHourModule,
  ],
  controllers: [],
  providers: [],
})
export class AppModule {}