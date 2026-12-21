import {
  Controller,
  Get,
  Param,
  ParseIntPipe,
  BadRequestException,
} from '@nestjs/common';

import { MultiAgentPromotionService } from './promotion.service';

@Controller('api/v1/customer-session/promotion-service/multi-agent')
export class MultiAgentPromotionController {
  constructor(
    private readonly promotionService: MultiAgentPromotionService,
  ) {}

  // 1. (GET) PROMOTION LIST
  @Get('promotions')
  async getAllPromotions() {
    return this.promotionService.getAllPromotions();
  }

  // 2. (GET) PROMOTION DETAIL
  @Get('promotions/:promotionId')
  async getPromotionDetail(
    @Param('promotionId', ParseIntPipe) promotionId: number,
  ) {
    if (promotionId <= 0) {
      throw new BadRequestException(
        'ID chương trình khuyến mãi không hợp lệ.',
      );
    }

    return this.promotionService.getPromotionDetail(promotionId);
  }
}