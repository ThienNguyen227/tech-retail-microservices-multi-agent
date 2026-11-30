import {
  Controller,
  Get,
  Query,
  UseGuards,
  Headers,
  UnauthorizedException,
} from '@nestjs/common';

import {
  IsIn,
  IsOptional,
  IsString,
} from 'class-validator';

import { PromotionListService } from './promotion_list.service';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';

class GetPromotionList {
  @IsOptional()
  @IsString({
    message: 'Từ khóa tìm kiếm phải là chuỗi ký tự.',
  })
  search?: string;

  @IsOptional()
  @IsString()
  @IsIn(['DIRECT_DISCOUNT', 'COUPON'], {
    message: 'Loại khuyến mãi chỉ được phép là DIRECT_DISCOUNT, COUPON.',
  })
  type?: string;

  @IsOptional()
  @IsString()
  @IsIn(
    ['DRAFT', 'SCHEDULED', 'ACTIVE', 'EXPIRED', 'CANCELLED'],
    {
      message: 'Trạng thái chương trình khuyến mãi không hợp lệ.',
    },
  )
  status?: string;
}

@Controller('api/v1/admin-session/promotion-service')
export class PromotionListController {
  constructor(
    private readonly promotionListService: PromotionListService,
  ) {}

  // 1. (GET) PROMOTION-LIST
  @UseGuards(JwtAuthGuard)
  @Get('promotion-list')
  getPromotionList(
    @Headers('authorization') authorization: string,
    @Query() query: GetPromotionList,
  ) {
    const accessToken = authorization?.replace(/^Bearer\s+/i, '');

    if (!accessToken) {
      throw new UnauthorizedException('Thiếu access token.');
    }

    return this.promotionListService.getPromotionList(
      accessToken,
      query.search,
      query.type,
      query.status,
    );
  }
}