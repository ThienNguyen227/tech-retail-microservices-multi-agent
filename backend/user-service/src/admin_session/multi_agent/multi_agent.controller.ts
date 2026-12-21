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

@Controller('api/v1/admin-session/user-service/multi-agent')
@UseGuards(JwtAuthGuard)
export class AdminMultiAgentController {
  constructor(
    private readonly multiAgentService: AdminMultiAgentService,
  ) {}

  // 1. (GET) ACCOUNT INFORMATION
  @Get('account-information')
  getAccountInformation(
    @Req() req: { user: JwtPayload },
  ) {
    return this.multiAgentService.getAccountInformation(
      req.user.sub,
      req.user.roles,
    );
  }

  // 2. (GET) SEARCH USER
  @Get('search-user')
  searchUser(
    @Req() req: { user: JwtPayload },
    @Query('phones') phones?: string | string[],
    @Query('emails') emails?: string | string[],
  ) {
    return this.multiAgentService.searchUser(
      req.user.roles,
      {
        phones,
        emails,
      },
    );
  }

  // 3. (GET) EMPLOYEE LIST
  @Get('employee-list')
  getEmployeeList(
    @Req() req: { user: JwtPayload },
    @Query('search') search?: string,
    @Query('branch_id') branchId?: string,
    @Query('limit') limit?: string,
  ) {
    return this.multiAgentService.getEmployeeList(
      req.user.sub,
      req.user.roles,
      {
        search,
        branch_id: branchId,
        limit,
      },
    );
  }

  // 4. (GET) EMPLOYEE DETAIL
  @Get('employee-detail')
  getEmployeeDetail(
    @Req() req: { user: JwtPayload },
    @Query('employeeId') employeeId?: string,
    @Query('employee_code') employeeCode?: string,
  ) {
    return this.multiAgentService.getEmployeeDetail(
      req.user.sub,
      req.user.roles,
      {
        employeeId,
        employee_code: employeeCode,
      },
    );
  }
}