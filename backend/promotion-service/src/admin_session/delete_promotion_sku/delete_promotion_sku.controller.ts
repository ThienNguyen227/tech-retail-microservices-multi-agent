import {
  Controller,
  Delete,
  Param,
  ParseIntPipe,
  Headers,
  UseGuards,
  UnauthorizedException,
} from '@nestjs/common';

import { DeletePromotionSkuService } from './delete_promotion_sku.service';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';

@Controller('api/v1/admin-session/promotion-service')
export class DeletePromotionSkuController {
  constructor(
    private readonly deletePromotionSkuService: DeletePromotionSkuService,
  ) {}

  // 1. (DELETE) DELETE PROMOTION SKU
  @UseGuards(JwtAuthGuard)
  @Delete('promotion-sku/:skuId')
  deletePromotionSku(
    @Headers('authorization') authorization: string,
    @Param('skuId', ParseIntPipe) skuId: number,
  ) {
    const accessToken = authorization?.replace(/^Bearer\s+/i, '');

    if (!accessToken) {
      throw new UnauthorizedException('Thiếu access token.');
    }

    return this.deletePromotionSkuService.deletePromotionSku(
      accessToken,
      skuId,
    );
  }
}