import { Controller, Get } from '@nestjs/common';
import { MultiAgentCouponService } from './coupon.service';

@Controller('api/v1/customer-session/promotion-service/multi-agent')
export class MultiAgentCouponController {
  constructor(
    private readonly couponService: MultiAgentCouponService,
  ) {}

  // 1. (GET) COUPON LIST
  @Get('coupons')
  async getAllCoupons() {
    return this.couponService.getAllCoupons();
  }
}