import { Module } from '@nestjs/common';

import { MultiAgentCreateOrderController } from './create_order.controller';
import { MultiAgentCreateOrderService } from './create_order.service';

import { CreateOrderModule } from '../../create_order/create_order.module';
import { CalculateFinalPriceModule } from '../../../ai_session/calculate_final_price/calculate_final_price.module';

@Module({
  imports: [
    CreateOrderModule,
    CalculateFinalPriceModule,
  ],
  controllers: [MultiAgentCreateOrderController],
  providers: [MultiAgentCreateOrderService],
})
export class MultiAgentCreateOrderModule {}