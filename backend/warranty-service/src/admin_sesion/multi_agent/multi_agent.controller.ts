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

@Controller('api/v1/admin-session/warranty-service/multi-agent')
@UseGuards(JwtAuthGuard)
export class AdminMultiAgentController {
  constructor(
    private readonly multiAgentService: AdminMultiAgentService,
  ) {}

  // 1. (GET) WARRANTY DETAIL
  @Get('warranty-detail')
  getWarrantyDetail(
    @Req() req: { user: JwtPayload },
    @Query('warranty_code') warrantyCode: string,
  ) {
    return this.multiAgentService.getWarrantyDetail(
      req.user.roles,
      warrantyCode,
    );
  }
}