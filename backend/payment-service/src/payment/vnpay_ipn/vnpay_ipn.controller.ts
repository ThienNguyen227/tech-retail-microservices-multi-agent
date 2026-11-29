import {
  Controller,
  Get,
  HttpCode,
  Query,
} from '@nestjs/common';

import { VnpayIpnService } from './vnpay_ipn.service';

@Controller('api/v1/customer-session/payment-service/vnpay')
export class VnpayIpnController {
  constructor(
    private readonly vnpayIpnService: VnpayIpnService,
  ) {}

  @Get('ipn')
  @HttpCode(200)
  async handleIpn(@Query() data: Record<string, unknown>) {
    return this.vnpayIpnService.handleIpn(data);
  }
}