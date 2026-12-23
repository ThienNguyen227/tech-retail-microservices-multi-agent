import {
  Controller,
  Get,
  Param,
  ParseIntPipe,
  BadRequestException,
  UseGuards,
  Req,
} from '@nestjs/common';

import type { JwtPayload } from 'jsonwebtoken';

import { JwtAuthGuard } from '../../../auth/jwt-auth.guard';
import { MultiAgentAdminPromotionService } from './promotion.service';

@Controller('api/v1/admin-session/promotion-service/multi-agent')
@UseGuards(JwtAuthGuard)
export class MultiAgentAdminPromotionController {
  constructor(
    private readonly promotionService: MultiAgentAdminPromotionService,
  ) {}

  // 1. (GET) PROMOTION LIST
  @Get('promotions')
  async getAllPromotions(
    @Req() req: { user: JwtPayload },
  ) {
    return this.promotionService.getAllPromotions(
      req.user.roles,
    );
  }

  // 2. (GET) PROMOTION DETAIL
  @Get('promotions/:promotionId')
  async getPromotionDetail(
    @Req() req: { user: JwtPayload },

    @Param('promotionId', ParseIntPipe)
    promotionId: number,
  ) {
    if (promotionId <= 0) {
      throw new BadRequestException(
        'ID chương trình khuyến mãi không hợp lệ.',
      );
    }

    return this.promotionService.getPromotionDetail(
      promotionId,
      req.user.roles,
    );
  }
}