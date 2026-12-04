
import {
  Controller,
  Get,
  Req,
  UseGuards,
  UnauthorizedException,
} from '@nestjs/common';

import type { JwtPayload } from 'jsonwebtoken';

import { DashboardService } from './dashboard.service';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';

@Controller('api/v1/admin-session/user-service')
export class DashboardController {
  constructor(
    private readonly dashboardService: DashboardService,
  ) {}

  // ========================================
  // 1. (GET) DASHBOARD
  // ========================================

  @UseGuards(JwtAuthGuard)
  @Get('dashboard')
  async getDashboard(
    @Req() req: { user: JwtPayload },
  ) {
    const userId = req.user?.sub;

    if (!userId) {
      throw new UnauthorizedException(
        'Không tìm thấy thông tin tài khoản.',
      );
    }

    return this.dashboardService.getDashboard(userId);
  }
}
