
import {
  Controller,
  Get,
  Headers,
  UseGuards,
  UnauthorizedException,
} from '@nestjs/common';

import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { PaymentMethodService } from './payment_method.service';

@Controller('api/v1/admin-session/payment-service')
export class PaymentMethodController {
  constructor(
    private readonly paymentMethodService: PaymentMethodService,
  ) {}

  // ========================================
  // 1. (GET) PAYMENT-METHOD-LIST
  // ========================================

  @UseGuards(JwtAuthGuard)
  @Get('payment-method-list')
  getPaymentMethodList(
    @Headers('authorization') authorization: string,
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

    return this.paymentMethodService.getPaymentMethodList(
      accessToken,
    );
  }
}
