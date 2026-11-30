import {
  Controller,
  Patch,
  Param,
  ParseIntPipe,
  Headers,
  UseGuards,
  Body,
  UnauthorizedException,
} from '@nestjs/common';

import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { UpdatePromotionCouponService } from './update_promotion_coupon.service';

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

class UpdatePromotionCouponDto {
  @ValidateIf((_, value) => value !== undefined)
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  promotion_coupon_code?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsNumber({
    allowNaN: false,
    allowInfinity: false,
    maxDecimalPlaces: 2,
  })
  @IsPositive()
  @Max(MAX_DECIMAL)
  promotion_coupon_value?: number;

  @ValidateIf((_, value) => value !== undefined)
  @IsNumber({
    allowNaN: false,
    allowInfinity: false,
    maxDecimalPlaces: 2,
  })
  @Min(0)
  @Max(MAX_DECIMAL)
  promotion_coupon_min_order_value?: number;

  // undefined: giữ nguyên giá trị hiện tại.
  // null: bỏ giới hạn mức giảm tối đa.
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

  @ValidateIf((_, value) => value !== undefined)
  @IsInt()
  @IsPositive()
  @Max(MAX_INT)
  promotion_coupon_usage_limit?: number;

  @ValidateIf((_, value) => value !== undefined)
  @IsInt()
  @IsPositive()
  @Max(MAX_INT)
  promotion_coupon_promotion_discount_type_id?: number;
}

// ============================================================
// CONTROLLER
// ============================================================

@Controller('api/v1/admin-session/promotion-service')
export class UpdatePromotionCouponController {
  constructor(
    private readonly updatePromotionCouponService: UpdatePromotionCouponService,
  ) {}

  // 1. (PATCH) UPDATE PROMOTION COUPON
  @UseGuards(JwtAuthGuard)
  @Patch('promotion-coupon/:couponId')
  updatePromotionCoupon(
    @Headers('authorization') authorization: string,
    @Param('couponId', ParseIntPipe) couponId: number,
    @Body() body: UpdatePromotionCouponDto,
  ) {
    const match = authorization?.match(/^Bearer\s+(\S+)$/i);

    if (!match) {
      throw new UnauthorizedException(
        'Thiếu access token hợp lệ.',
      );
    }

    const accessToken = match[1];

    return this.updatePromotionCouponService.updatePromotionCoupon(
      accessToken,
      couponId,
      body,
    );
  }
}