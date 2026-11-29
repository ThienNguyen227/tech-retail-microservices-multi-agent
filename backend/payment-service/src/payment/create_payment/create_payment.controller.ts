import {
  Body,
  Controller,
  Post,
  UseGuards,
  Req,
} from '@nestjs/common';

import { CreatePaymentService } from './create_payment.service';
import { CreatePaymentDto } from '../../dto/create_payment.dto';
import { JwtAuthGuard } from "../../auth/jwt-auth.guard";
import type { JwtPayload } from "jsonwebtoken";

@Controller('api/v1/customer-session/payment-service')
export class CreatePaymentController {
  constructor(private readonly createPaymentService: CreatePaymentService) {}

  @UseGuards(JwtAuthGuard)
  @Post('payment')
  async createPayment(@Req() req: { user: JwtPayload }, @Body() createPaymentDto: CreatePaymentDto) {
    const userId = req.user.sub as string;
    return this.createPaymentService.createPayment(userId, createPaymentDto);
  }
}