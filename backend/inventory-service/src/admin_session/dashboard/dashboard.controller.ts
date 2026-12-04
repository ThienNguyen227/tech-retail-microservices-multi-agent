
import {
  Controller,
  Get,
  Headers,
  UseGuards,
  UnauthorizedException,
} from '@nestjs/common';

import { DashboardService } from './dashboard.service';
import type { InventoryDashboardResponse } from './dashboard.service';

import { JwtAuthGuard } from '../../auth/jwt-auth.guard';

@Controller('api/v1/admin-session/inventory-service')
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
  ): Promise<InventoryDashboardResponse> {

    const accessToken = authorization?.replace(
      /^Bearer\s+/i,
      '',
    );

    if (!accessToken) {
      throw new UnauthorizedException(
        'Thiếu access token.',
      );
    }

    return this.dashboardService.getDashboard(
      accessToken,
    );
  }
}
