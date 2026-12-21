import { Module } from '@nestjs/common';

import { AdminMultiAgentController } from './multi_agent.controller';
import { AdminMultiAgentService } from './multi_agent.service';

@Module({
  imports: [],

  controllers: [
    AdminMultiAgentController,
  ],

  providers: [
    AdminMultiAgentService,
  ],

  exports: [],
})
export class AdminMultiAgentModule {}