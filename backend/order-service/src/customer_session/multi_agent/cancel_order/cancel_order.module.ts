import { Module } from '@nestjs/common';

import { PrismaModule } from '../../../prisma/prisma.module';
import { MultiAgentCancelOrderController } from './cancel_order.controller';
import { MultiAgentCancelOrderService } from './cancel_order.service';

@Module({
  imports: [PrismaModule],
  controllers: [MultiAgentCancelOrderController],
  providers: [MultiAgentCancelOrderService],
})
export class MultiAgentCancelOrderModule {}