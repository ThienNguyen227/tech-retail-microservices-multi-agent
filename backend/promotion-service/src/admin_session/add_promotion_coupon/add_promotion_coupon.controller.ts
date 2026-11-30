import {
  Controller,
  Post,
  Param,
  ParseIntPipe,
  Headers,
  UseGuards,
  Body,
  UnauthorizedException,
} from '@nestjs/common';

import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { AddPromotionCouponService } from './add_promotion_coupon.service';

import { Transform } from 'class-transformer';

import {
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsPositive,
  IsString,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';

const MAX_DECIMAL = 9999999999999.99;
const MAX_INT = 2147483647;

// ============================================================
// DTO
// ============================================================

class CreatePromotionCouponDto {
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  promotion_coupon_code!: string;

  @IsNumber({
    allowNaN: false,
    allowInfinity: false,
    maxDecimalPlaces: 2,
  })
  @IsPositive()
  @Max(MAX_DECIMAL)
  promotion_coupon_value!: number;

  @IsNumber({
    allowNaN: false,
    allowInfinity: false,
    maxDecimalPlaces: 2,
  })
  @Min(0)
  @Max(MAX_DECIMAL)
  promotion_coupon_min_order_value!: number;

  @ValidateIf(
    (_, value) => value !== undefined && value !== null,
  )
  @IsNumber({
    allowNaN: false,
    allowInfinity: false,
    maxDecimalPlaces: 2,
  })
  @IsPositive()
  @Max(MAX_DECIMAL)
  promotion_coupon_max_discount_value?: number | null;

  @IsInt()
  @IsPositive()
  @Max(MAX_INT)
  promotion_coupon_usage_limit!: number;

  @IsInt()
  @IsPositive()
  @Max(MAX_INT)
  promotion_coupon_promotion_discount_type_id!: number;
}

// ============================================================
// CONTROLLER
// ============================================================

@Controller('api/v1/admin-session/promotion-service')
export class AddPromotionCouponController {
  constructor(
    private readonly addPromotionCouponService: AddPromotionCouponService,
  ) {}

  // 1. (POST) ADD PROMOTION COUPON
  @UseGuards(JwtAuthGuard)
  @Post('promotion/:promotionId/coupons')
  addPromotionCoupon(
    @Headers('authorization') authorization: string,
    @Param('promotionId', ParseIntPipe) promotionId: number,
    @Body() body: CreatePromotionCouponDto,
  ) {
    const match = authorization?.match(/^Bearer\s+(\S+)$/i);

    if (!match) {
      throw new UnauthorizedException(
        'Thiếu access token hợp lệ.',
      );
    }

    const accessToken = match[1];

    return this.addPromotionCouponService.addPromotionCoupon(
      accessToken,
      promotionId,
      body,
    );
  }
}