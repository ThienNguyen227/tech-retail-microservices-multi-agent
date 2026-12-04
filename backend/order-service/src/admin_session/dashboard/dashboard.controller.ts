
import {
  Controller,
  Get,
  Headers,
  UseGuards,
  UnauthorizedException,
} from '@nestjs/common';

import { DashboardService } from './dashboard.service';
import type { OrderDashboardResponse } from './dashboard.service';

import { JwtAuthGuard } from '../../auth/jwt-auth.guard';

@Controller('api/v1/admin-session/order-service')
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
    @Headers('authorization') authorization: string,
  ): Promise<OrderDashboardResponse> {

    const accessToken = authorization
      ?.match(/^Bearer\s+(\S+)$/i)?.[1];

    if (!accessToken) {
      throw new UnauthorizedException(
        'Thiếu access token hợp lệ.',
      );
    }

    return this.dashboardService.getDashboard(
      accessToken,
    );
  }
}
