import {
  Body, Controller, Delete, Headers, Param, Post,
  UnauthorizedException, UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { ProductVariantAdminService } from './product_variant.service';

@Controller('api/v1/admin-session/product-service')
@UseGuards(JwtAuthGuard)
export class ProductVariantAdminController {
  constructor(private readonly productVariantAdminService: ProductVariantAdminService) {}

  private getAccessToken(authorization?: string): string {
    const token = authorization?.match(/^Bearer\s+(\S+)$/i)?.[1];
    if (!token) throw new UnauthorizedException('Access token không hợp lệ.');
    return token;
  }

  // 1. (POST) CREATE PRODUCT VARIANT
  @Post('product/:id/variant')
  createVariant(
    @Headers('authorization') authorization: string,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.productVariantAdminService.createVariant(this.getAccessToken(authorization), id, body);
  }

  // 2. (DELETE) DELETE PRODUCT VARIANT
  @Delete('product/:id/variant/:sku')
  deleteVariant(
    @Headers('authorization') authorization: string,
    @Param('id') id: string,
    @Param('sku') sku: string,
  ) {
    return this.productVariantAdminService.deleteVariant(this.getAccessToken(authorization), id, sku);
  }
}
