import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { CartMultiAgentController } from './multi_agent.controller';
import { CartMultiAgentService } from './multi_agent.service';

import {
  Cart,
  CartSchema,
} from '../../carts/schemas/cart.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      {
        name: Cart.name,
        schema: CartSchema,
      },
    ]),
  ],

  controllers: [CartMultiAgentController],

  providers: [CartMultiAgentService],

  exports: [CartMultiAgentService],
})
export class CartMultiAgentModule {}