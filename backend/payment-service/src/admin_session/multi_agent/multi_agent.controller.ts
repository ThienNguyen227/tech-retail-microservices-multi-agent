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

@Controller('api/v1/admin-session/payment-service/multi-agent')
@UseGuards(JwtAuthGuard)
export class AdminMultiAgentController {
  constructor(
    private readonly multiAgentService: AdminMultiAgentService,
  ) {}

  // 1. (GET) PAYMENT DETAIL
  @Get('payment-detail')
  getPaymentDetail(
    @Req() req: { user: JwtPayload },
    @Query('order_code') orderCode: string,
  ) {
    return this.multiAgentService.getPaymentDetail(
      req.user.roles,
      orderCode,
    );
  }
}