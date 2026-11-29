import {
  Controller,
  Get,
  Query,
  Req,
  UseGuards,
  UnauthorizedException,
} from '@nestjs/common';

import { GetTransactionStatusService } from './get_transaction_status.service';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import type { JwtPayload } from 'jsonwebtoken';

@Controller('api/v1/customer-session/payment-service')
export class GetTransactionStatusController {
  constructor(
    private readonly getTransactionStatusService: GetTransactionStatusService,
  ) {}

  @UseGuards(JwtAuthGuard)
  @Get('transaction-status')
  async getTransactionStatus(
    @Query('transactionCode') transactionCode: string,
    @Req() req: { user: JwtPayload },
  ) {
    const userId = req.user?.sub;

    if (!userId) {
      throw new UnauthorizedException(
        'Không xác định được người dùng!',
      );
    }

    return this.getTransactionStatusService.getTransactionStatus(
      String(userId),
      transactionCode,
    );
  }
}