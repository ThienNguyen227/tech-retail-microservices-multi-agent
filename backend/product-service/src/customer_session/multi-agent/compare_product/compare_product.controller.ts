import { Controller, Get, Query } from '@nestjs/common';
import { CompareProductService } from './compare_product.service';

@Controller('api/v1/customer-session/product-service/multi-agent')
export class CompareProductController {
  constructor(
    private readonly compareProductService: CompareProductService,
  ) {}

  @Get('compare-product')
  async compareProducts(
    @Query('products') products: string | string[],
    @Query('criteria') criteria?: string | string[],
  ) {
    const normalizedProducts = Array.isArray(products)
      ? products
      : products
        ? [products]
        : [];

    const normalizedCriteria =
      criteria === undefined
        ? undefined
        : Array.isArray(criteria)
          ? criteria
          : [criteria];

    return this.compareProductService.compareProducts(
      normalizedProducts,
      normalizedCriteria,
    );
  }
}