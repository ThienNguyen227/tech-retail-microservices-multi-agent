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
  IsString,
  IsNotEmpty,
  IsDateString,
  Matches,
  ValidateIf,
} from 'class-validator';

import { Transform } from 'class-transformer';

import { UpdatePromotionService } from './update_promotion.service';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';

class UpdatePromotionDto {
  @ValidateIf((_, value) => value !== undefined)
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty({
    message: 'Tên chương trình không được để trống.',
  })
  promotion_name?: string;

  @ValidateIf((_, value) => value !== undefined)
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty({
    message: 'Mô tả chương trình không được để trống.',
  })
  promotion_description?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsDateString(
    { strict: true },
    {
      message: 'Thời gian bắt đầu không hợp lệ.',
    },
  )
  @Matches(/T.*(?:Z|[+-]\d{2}:\d{2})$/, {
    message: 'Thời gian bắt đầu phải bao gồm múi giờ.',
  })
  promotion_start_at?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsDateString(
    { strict: true },
    {
      message: 'Thời gian kết thúc không hợp lệ.',
    },
  )
  @Matches(/T.*(?:Z|[+-]\d{2}:\d{2})$/, {
    message: 'Thời gian kết thúc phải bao gồm múi giờ.',
  })
  promotion_end_at?: string;
}

@Controller('api/v1/admin-session/promotion-service')
export class UpdatePromotionController {
  constructor(
    private readonly updatePromotionService: UpdatePromotionService,
  ) {}

  // 1. (PATCH) UPDATE PROMOTION
  @UseGuards(JwtAuthGuard)
  @Patch('promotion/:promotionId')
  updatePromotion(
    @Headers('authorization') authorization: string,
    @Param('promotionId', ParseIntPipe) promotionId: number,
    @Body() body: UpdatePromotionDto,
  ) {
    const accessToken = authorization?.replace(/^Bearer\s+/i, '');

    if (!accessToken) {
      throw new UnauthorizedException('Thiếu access token.');
    }

    return this.updatePromotionService.updatePromotion(
      accessToken,
      promotionId,
      body,
    );
  }
}