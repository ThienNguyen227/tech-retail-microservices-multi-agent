import {
  Body,
  Controller,
  Patch,
  Param,
  ParseIntPipe,
  Headers,
  UseGuards,
  UnauthorizedException,
} from '@nestjs/common';

import {
  IsNumber,
  IsPositive,
  IsInt,
  Max,
  ValidateIf,
} from 'class-validator';

import { UpdatePromotionSkuService } from './update_promotion_sku.service';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';

class UpdatePromotionSkuDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsNumber(
    {
      allowNaN: false,
      allowInfinity: false,
      maxDecimalPlaces: 2,
    },
    {
      message: 'Giá trị giảm giá không hợp lệ.',
    },
  )
  @IsPositive({
    message: 'Giá trị giảm giá phải lớn hơn 0.',
  })
  @Max(9999999999999.99, {
    message: 'Giá trị giảm giá vượt quá giới hạn cho phép.',
  })
  promotion_sku_discount_value?: number;

  @ValidateIf((_, value) => value !== undefined)
  @IsInt({
    message: 'ID loại giảm giá phải là số nguyên.',
  })
  @IsPositive({
    message: 'ID loại giảm giá không hợp lệ.',
  })
  promotion_sku_promotion_discount_type_id?: number;
}

@Controller('api/v1/admin-session/promotion-service')
export class UpdatePromotionSkuController {
  constructor(
    private readonly updatePromotionSkuService: UpdatePromotionSkuService,
  ) {}

  // 1. (PATCH) UPDATE PROMOTION SKU
  @UseGuards(JwtAuthGuard)
  @Patch('promotion-sku/:skuId')
  updatePromotionSku(
    @Headers('authorization') authorization: string,
    @Param('skuId', ParseIntPipe) skuId: number,
    @Body() body: UpdatePromotionSkuDto,
  ) {
    const accessToken = authorization?.replace(/^Bearer\s+/i, '');

    if (!accessToken) {
      throw new UnauthorizedException('Thiếu access token.');
    }

    return this.updatePromotionSkuService.updatePromotionSku(
      accessToken,
      skuId,
      body,
    );
  }
}