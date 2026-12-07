import { Module } from '@nestjs/common';

import { MultiAgentController } from './multi_agent.controller';

import { MultiAgentService } from './multi_agent.service';


@Module({
  imports: [],
  controllers: [MultiAgentController],
  providers: [MultiAgentService],
  exports: [],
})
export class MultiAgentModule {}