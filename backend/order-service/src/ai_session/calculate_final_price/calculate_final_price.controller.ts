import {
  Body,
  Controller,
  Post,
} from '@nestjs/common';

import {
  CalculateFinalPriceService,
} from './calculate_final_price.service';

import type {
  CalculateFinalPriceRequest,
} from './calculate_final_price.service';

@Controller('api/v1/ai/order-service')
export class CalculateFinalPriceController {
  constructor(
    private readonly calculateFinalPriceService: CalculateFinalPriceService,
  ) {}

  // ==========================================
  // (POST) CALCULATE FINAL PRICE
  // ==========================================

  @Post('calculate-final-price')
  async calculateFinalPrice(
    @Body() body: CalculateFinalPriceRequest,
  ) {
    return this.calculateFinalPriceService.calculateFinalPrice(
      body?.items,
      body?.couponId ?? null,
    );
  }
}