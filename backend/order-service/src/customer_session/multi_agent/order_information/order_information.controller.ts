import {
  Controller,
  Get,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { JwtPayload } from 'jsonwebtoken';

import { JwtAuthGuard } from '../../../auth/jwt-auth.guard';
import { OrderInformationService } from './order_information.service';

@Controller('api/v1/customer-session/order-service/multi-agent')
@UseGuards(JwtAuthGuard)
export class OrderInformationController {
  constructor(
    private readonly orderInformationService: OrderInformationService,
  ) {}

  // 1. (GET) ORDER LIST
  @Get('order-list')
  getOrderList(@Req() req: { user: JwtPayload }) {
    const userId = req.user.sub as string;

    return this.orderInformationService.getOrderList(userId);
  }

  // 2. (GET) ORDER DETAIL
  @Get('order-detail')
  getOrderDetail(
    @Req() req: { user: JwtPayload },
    @Query('orderId') orderId?: string,
    @Query('orderCode') orderCode?: string,
  ) {
    const userId = req.user.sub as string;

    return this.orderInformationService.getOrderDetail(
      userId,
      orderId,
      orderCode,
    );
  }
}