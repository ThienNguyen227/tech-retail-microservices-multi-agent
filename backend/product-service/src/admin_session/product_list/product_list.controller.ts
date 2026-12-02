import {
  Controller,
  Get,
  Query,
  UseGuards,
  Headers,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';

import {
  IsOptional,
  IsString,
  IsInt,
  Min,
  Max,
  MaxLength,
} from 'class-validator';

import { Type } from 'class-transformer';

import { ProductListService } from './product_list.service';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';

// ============================================================
// DTO
// ============================================================

class GetProductList {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;

  @IsOptional()
  @IsString()
  categoryId?: string;

  @IsOptional()
  @IsString()
  brandId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000000)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number;
}

@Controller('api/v1/admin-session/product-service')
export class ProductListController {
  constructor(
    private readonly productListService: ProductListService,
  ) {}

  // 1. (GET) PRODUCT-LIST
  @UseGuards(JwtAuthGuard)
  @Get('product-list')
  getProductList(
    @Headers('authorization') authorization: string,

    @Query(
      new ValidationPipe({
        transform: true,
        whitelist: true,
      }),
    )
    query: GetProductList,
  ) {
    const accessToken = authorization?.replace(
      /^Bearer\s+/i,
      '',
    );

    if (!accessToken) {
      throw new UnauthorizedException(
        'Thiếu access token.',
      );
    }

    return this.productListService.getProductList(
      accessToken,
      query.search,
      query.categoryId,
      query.brandId,
      query.page,
      query.pageSize,
    );
  }
}