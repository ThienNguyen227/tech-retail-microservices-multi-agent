import {
  Controller,
  Get,
  Headers,
  Param,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';

import { ProductDetailAdminService } from './product_detail.service';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';

@Controller('api/v1/admin-session/product-service')
@UseGuards(JwtAuthGuard)
export class ProductDetailAdminController {
  constructor(
    private readonly productDetailAdminService: ProductDetailAdminService,
  ) {}

  // ==========================================================
  // 1. (GET) PRODUCT DETAIL
  // ==========================================================

  @Get('product/:id')
  getProductDetail(
    @Headers('authorization') authorization: string,
    @Param('id') id: string,
  ) {
    const accessToken = authorization
      ?.match(/^Bearer\s+(\S+)$/i)?.[1];

    if (!accessToken) {
      throw new UnauthorizedException(
        'Access token không hợp lệ.',
      );
    }

    return this.productDetailAdminService.getProductDetail(
      accessToken,
      id,
    );
  }
}