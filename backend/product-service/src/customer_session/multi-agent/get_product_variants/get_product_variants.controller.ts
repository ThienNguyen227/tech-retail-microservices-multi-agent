import { Controller, Get, Query } from '@nestjs/common';
import { GetProductVariantsService } from './get_product_variants.service';

@Controller('api/v1/customer-session/product-service/multi-agent')
export class GetProductVariantsController {
  constructor(
    private readonly getProductVariantsService: GetProductVariantsService,
  ) {}

  // 1. (GET) PRODUCT VARIANTS
  @Get('product-variants')
  async getProductVariants(
    @Query('productName') productName: string | string[],
  ) {
    const productNames = Array.isArray(productName)
      ? productName
      : productName === undefined
        ? []
        : [productName];

    return this.getProductVariantsService.getProductVariants(
      productNames,
    );
  }
}