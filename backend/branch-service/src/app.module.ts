import { Module } from '@nestjs/common';
import { PrismaModule } from './prisma/prisma.module';
import { BranchModule } from './branches/branch.module';

import { BranchAddressModule } from './ai_session/branch_address/branch_address.module';

// ADMIN-SESSION
import { BranchManagementModule } from './admin_session/branch_management/branch_management.module';
import { BranchAddressAdminModule } from './admin_session/branch_address/branch_address.module';
import { BranchBusinessHourModule } from './admin_session/branch_business_hour/branch_business_hour.module';

// MULTI-AGENT
import { BranchListMultiAgentModule } from './customer_session/multi_agent/branch_list/branch_list.module';
import { BranchDetailMultiAgentModule } from './customer_session/multi_agent/branch_detail/branch_detail.module';
import { AdminMultiAgentModule } from './admin_session/multi_agent/multi_agent.module';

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

    // MULTI-AGENT
    BranchListMultiAgentModule,
    BranchDetailMultiAgentModule,
    AdminMultiAgentModule,

  ],
  controllers: [],
  providers: [],
})
export class AppModule {}