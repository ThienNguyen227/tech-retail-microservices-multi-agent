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

@Controller('api/v1/admin-session/branch-service/multi-agent')
@UseGuards(JwtAuthGuard)
export class AdminMultiAgentController {
  constructor(
    private readonly multiAgentService: AdminMultiAgentService,
  ) {}

  // 1. (GET) BRANCH LIST
  @Get('branch-list')
  getBranchList(
    @Req() req: { user: JwtPayload },
    @Query('search') search?: string,
    @Query('status') status?: string,
    @Query('limit') limit?: string,
  ) {
    return this.multiAgentService.getBranchList(
      req.user.roles,
      {
        search,
        status,
        limit,
      },
    );
  }

  // 2. (GET) BRANCH DETAIL
  @Get('branch-detail')
  getBranchDetail(
    @Req() req: { user: JwtPayload },
    @Query('branch_id') branchId?: string,
    @Query('branch_code') branchCode?: string,
  ) {
    return this.multiAgentService.getBranchDetail(
      req.user.roles,
      {
        branch_id: branchId,
        branch_code: branchCode,
      },
    );
  }
}