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
import { CancelPromotionService } from './cancel_promotion.service';

@Controller('api/v1/admin-session/promotion-service')
export class CancelPromotionController {
  constructor(
    private readonly cancelPromotionService: CancelPromotionService,
  ) {}

  // 1. (PATCH) CANCEL PROMOTION
  @UseGuards(JwtAuthGuard)
  @Patch('promotion/:promotionId/cancel')
  cancelPromotion(
    @Headers('authorization') authorization: string,
    @Param('promotionId', ParseIntPipe) promotionId: number,
  ) {
    const match = authorization?.match(/^Bearer\s+(\S+)$/i);

    if (!match) {
      throw new UnauthorizedException('Thiếu access token hợp lệ.');
    }

    return this.cancelPromotionService.cancelPromotion(
      match[1],
      promotionId,
    );
  }
}
