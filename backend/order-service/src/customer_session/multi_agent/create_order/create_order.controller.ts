import {
  Body,
  Controller,
  Post,
  Req,
  Headers,
  UseGuards,
  UsePipes,
  ValidationPipe,
  UnauthorizedException,
} from '@nestjs/common';
import type { JwtPayload } from 'jsonwebtoken';

import { JwtAuthGuard } from '../../../auth/jwt-auth.guard';
import { MultiAgentCreateOrderService } from './create_order.service';
import { MultiAgentCreateOrderDto } from './create_order.dto';

@Controller('api/v1/customer-session/order-service/multi-agent')
export class MultiAgentCreateOrderController {
  constructor(
    private readonly createOrderService: MultiAgentCreateOrderService,
  ) {}

  // 1. (POST) CREATE ORDER FOR MULTI-AGENT
  @UseGuards(JwtAuthGuard)
  @Post('order')
  async createOrder(
    @Body() dto: MultiAgentCreateOrderDto,
    @Req() req: { user: JwtPayload },
    @Headers('authorization') authorization: string,
  ) {
    const userId = String(req.user?.sub ?? '');

    if (
      !/^\d+$/.test(userId) ||
      !Number.isSafeInteger(Number(userId)) ||
      Number(userId) <= 0
    ) {
      throw new UnauthorizedException(
        'Không xác định được tài khoản người dùng',
      );
    }

    return this.createOrderService.createOrder(
      userId,
      dto,
      authorization,
    );
  }
}