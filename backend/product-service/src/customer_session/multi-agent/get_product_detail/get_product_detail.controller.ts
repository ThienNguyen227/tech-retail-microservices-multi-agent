import { Controller, Get, Query } from '@nestjs/common';
import { GetProductDetailService } from './get_product_detail.service';

@Controller('api/v1/customer-session/product-service/multi-agent')
export class GetProductDetailController {
  constructor(
    private readonly getProductDetailService: GetProductDetailService,
  ) {}

  @Get('product-detail')
  async getProductDetail(
    @Query('productName') productName: string,
    @Query('criteria') criteria?: string | string[],
  ) {
    const normalizedCriteria =
      criteria === undefined
        ? undefined
        : Array.isArray(criteria)
          ? criteria
          : [criteria];

    return this.getProductDetailService.getProductDetail(
      productName,
      normalizedCriteria,
    );
  }
}