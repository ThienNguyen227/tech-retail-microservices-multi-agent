import {
  Controller,
  Patch,
  Param,
  ParseIntPipe,
  Headers,
  UseGuards,
  UnauthorizedException,
} from '@nestjs/common';

import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { PublishPromotionService } from './publish_promotion.service';

@Controller('api/v1/admin-session/promotion-service')
export class PublishPromotionController {
  constructor(
    private readonly publishPromotionService: PublishPromotionService,
  ) {}

  // 1. (PATCH) PUBLISH PROMOTION
  @UseGuards(JwtAuthGuard)
  @Patch('promotion/:promotionId/publish')
  publishPromotion(
    @Headers('authorization') authorization: string,
    @Param('promotionId', ParseIntPipe) promotionId: number,
  ) {
    const match = authorization?.match(/^Bearer\s+(\S+)$/i);

    if (!match) {
      throw new UnauthorizedException('Thiếu access token hợp lệ.');
    }

    return this.publishPromotionService.publishPromotion(
      match[1],
      promotionId,
    );
  }
}
