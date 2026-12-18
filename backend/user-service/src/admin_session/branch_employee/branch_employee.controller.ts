import {
  Controller,
  Get,
  Req,
  UseGuards,
} from '@nestjs/common';

import type { JwtPayload } from 'jsonwebtoken';

import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { BranchEmployeeService } from './branch_employee.service';

@Controller('api/v1/admin-session/user-service')
export class BranchEmployeeController {
  constructor(
    private readonly branchEmployeeService: BranchEmployeeService,
  ) {}

  // 1. (GET) BRANCH EMPLOYEE LIST FOR ROLE: MANAGER
  @UseGuards(JwtAuthGuard)
  @Get('branch-employee-list')
  async getBranchEmployeeList(
    @Req() req: { user: JwtPayload },
  ) {
    const userId = req.user.sub as string;

    return this.branchEmployeeService.getBranchEmployeeList(
      userId,
    );
  }
}