import {
  Controller,
  Param,
  ParseIntPipe,
  Patch,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { JwtPayload } from 'jsonwebtoken';

import { MultiAgentCancelOrderService } from './cancel_order.service';
import { JwtAuthGuard } from '../../../auth/jwt-auth.guard';

@Controller('api/v1/customer-session/order-service/multi-agent')
export class MultiAgentCancelOrderController {
  constructor(
    private readonly cancelOrderService: MultiAgentCancelOrderService,
  ) {}

  // 1. (PATCH) CANCEL ORDER
  @UseGuards(JwtAuthGuard)
  @Patch(':orderId/cancel')
  async cancelOrder(
    @Param('orderId', ParseIntPipe) orderId: number,
    @Req() req: { user: JwtPayload },
  ) {
    const userId = req.user.sub as string;

    return this.cancelOrderService.cancelOrder(userId, orderId);
  }
}