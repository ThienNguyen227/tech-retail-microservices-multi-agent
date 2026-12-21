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

@Controller('api/v1/admin-session/customer-service/multi-agent')
@UseGuards(JwtAuthGuard)
export class AdminMultiAgentController {
  constructor(
    private readonly multiAgentService: AdminMultiAgentService,
  ) {}

  // 1. (GET) SEARCH CUSTOMER
  @Get('search-customer')
  searchCustomer(
    @Req() req: { user: JwtPayload },
    @Query('search') search?: string,
    @Query('limit') limit?: string,
  ) {
    return this.multiAgentService.searchCustomer(
      req.user.roles,
      {
        search,
        limit,
      },
    );
  }

  // 2. (GET) CUSTOMER DETAIL
  @Get('customer-detail')
  getCustomerDetail(
    @Req() req: { user: JwtPayload },
    @Query('customer_id') customerId?: string,
    @Query('customer_code') customerCode?: string,
    @Query('customer_user_id') customerUserId?: string,
  ) {
    return this.multiAgentService.getCustomerDetail(
      req.user.roles,
      {
        customer_id: customerId,
        customer_code: customerCode,
        customer_user_id: customerUserId,
      },
    );
  }
}