import {
  Body,
  Controller,
  Post,
  Headers,
  UseGuards,
  UnauthorizedException,
} from '@nestjs/common';

import {
  IsString,
  IsNotEmpty,
  IsInt,
  IsPositive,
  IsDateString,
  Matches,
} from 'class-validator';

import { Transform } from 'class-transformer';

import { CreatePromotionService } from './create_promotion.service';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';

class CreatePromotionDto {
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty({
    message: 'Tên chương trình khuyến mãi không được để trống.',
  })
  promotion_name: string;

  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty({
    message: 'Mô tả chương trình khuyến mãi không được để trống.',
  })
  promotion_description: string;

  @IsDateString(
    { strict: true },
    {
      message: 'Thời gian bắt đầu không hợp lệ.',
    },
  )
  @Matches(/T.*(?:Z|[+-]\d{2}:\d{2})$/, {
    message: 'Thời gian bắt đầu phải bao gồm múi giờ.',
  })
  promotion_start_at: string;

  @IsDateString(
    { strict: true },
    {
      message: 'Thời gian kết thúc không hợp lệ.',
    },
  )
  @Matches(/T.*(?:Z|[+-]\d{2}:\d{2})$/, {
    message: 'Thời gian kết thúc phải bao gồm múi giờ.',
  })
  promotion_end_at: string;

  @IsInt({
    message: 'ID loại khuyến mãi phải là số nguyên.',
  })
  @IsPositive({
    message: 'ID loại khuyến mãi không hợp lệ.',
  })
  promotion_promotion_type_id: number;
}

@Controller('api/v1/admin-session/promotion-service')
export class CreatePromotionController {
  constructor(
    private readonly createPromotionService: CreatePromotionService,
  ) {}

  // 1. (POST) CREATE PROMOTION
  @UseGuards(JwtAuthGuard)
  @Post('promotion')
  createPromotion(
    @Headers('authorization') authorization: string,
    @Body() body: CreatePromotionDto,
  ) {
    const accessToken = authorization?.replace(/^Bearer\s+/i, '');

    if (!accessToken) {
      throw new UnauthorizedException('Thiếu access token.');
    }

    return this.createPromotionService.createPromotion(
      accessToken,
      body,
    );
  }
}