import {
  Controller,
  Get,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';

import type { JwtPayload } from 'jsonwebtoken';

import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { AdminMultiAgentService } from './multi_agent.service';

@Controller('api/v1/admin-session/order-service/multi-agent')
@UseGuards(JwtAuthGuard)
export class AdminMultiAgentController {
  constructor(
    private readonly multiAgentService: AdminMultiAgentService,
  ) {}

  // 1. (GET) ORDER LIST
  @Get('order-list')
  getOrderList(
    @Req() req: { user: JwtPayload },
    @Query('order_id') orderId?: string,
    @Query('order_code') orderCode?: string,
    @Query('order_recipient_name') recipientName?: string,
    @Query('order_recipient_phone') recipientPhone?: string,
    @Query('user_id') userId?: string,
    @Query('branch_id') branchId?: string,
    @Query('limit') limit?: string,
  ) {
    return this.multiAgentService.getOrderList(
      req.user.roles,
      {
        order_id: orderId,
        order_code: orderCode,
        order_recipient_name: recipientName,
        order_recipient_phone: recipientPhone,
        user_id: userId,
        branch_id: branchId,
        limit,
      },
    );
  }

  // 2. (GET) ORDER DETAIL
  @Get('order-detail')
  getOrderDetail(
    @Req() req: { user: JwtPayload },
    @Query('order_id') orderId?: string,
    @Query('order_code') orderCode?: string,
  ) {
    return this.multiAgentService.getOrderDetail(
      req.user.roles,
      {
        order_id: orderId,
        order_code: orderCode,
      },
    );
  }
}