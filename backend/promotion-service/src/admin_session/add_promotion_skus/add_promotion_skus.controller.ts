import {
  Body,
  Controller,
  Post,
  Param,
  ParseIntPipe,
  Headers,
  UseGuards,
  UnauthorizedException,
} from '@nestjs/common';

import {
  IsArray,
  ArrayMinSize,
  ArrayMaxSize,
  ValidateNested,
  IsString,
  IsNotEmpty,
  IsNumber,
  IsPositive,
  IsInt,
  Max,
} from 'class-validator';

import { Type, Transform } from 'class-transformer';

import { AddPromotionSkusService } from './add_promotion_skus.service';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';

class PromotionSkuDto {
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty({
    message: 'SKU không được để trống.',
  })
  promotion_sku_sku: string;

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
  promotion_sku_discount_value: number;

  @IsInt({
    message: 'ID loại giảm giá phải là số nguyên.',
  })
  @IsPositive({
    message: 'ID loại giảm giá không hợp lệ.',
  })
  promotion_sku_promotion_discount_type_id: number;
}

class AddPromotionSkusDto {
  @IsArray({
    message: 'Danh sách SKU phải là một mảng.',
  })
  @ArrayMinSize(1, {
    message: 'Phải cung cấp ít nhất 1 SKU.',
  })
  @ArrayMaxSize(500, {
    message: 'Chỉ được phép thêm tối đa 500 SKU mỗi lần.',
  })
  @ValidateNested({ each: true })
  @Type(() => PromotionSkuDto)
  skus: PromotionSkuDto[];
}

@Controller('api/v1/admin-session/promotion-service')
export class AddPromotionSkusController {
  constructor(
    private readonly addPromotionSkusService: AddPromotionSkusService,
  ) {}

  // 1. (POST) ADD PROMOTION SKUS
  @UseGuards(JwtAuthGuard)
  @Post('promotion/:promotionId/skus')
  addPromotionSkus(
    @Headers('authorization') authorization: string,
    @Param('promotionId', ParseIntPipe) promotionId: number,
    @Body() body: AddPromotionSkusDto,
  ) {
    const accessToken = authorization?.replace(/^Bearer\s+/i, '');

    if (!accessToken) {
      throw new UnauthorizedException('Thiếu access token.');
    }

    return this.addPromotionSkusService.addPromotionSkus(
      accessToken,
      promotionId,
      body,
    );
  }
}