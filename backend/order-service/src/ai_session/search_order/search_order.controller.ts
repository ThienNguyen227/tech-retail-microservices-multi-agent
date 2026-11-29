import {
  Controller,
  Get,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';

import type { JwtPayload } from 'jsonwebtoken';

import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { SearchOrderService } from './search_order.service';

// 1. (DTO) (GET) SEARCH ORDERS
interface SearchOrderDto {
  orderId?: string | string[];
  orderCode?: string | string[];
  orderUserId?: string | string[];
  orderRecipientPhone?: string | string[];
  limit?: string;
}

@Controller('api/v1/ai/order-service')
export class SearchOrderController {
  constructor(
    private readonly searchOrderService: SearchOrderService,
  ) {}

  // 1. (GET) SEARCH ORDERS
  @UseGuards(JwtAuthGuard)
  @Get('search')
  searchOrder(
    @Req() req: { user: JwtPayload },
    @Query() dto: SearchOrderDto,
  ) {
    const currentUserId = req.user?.sub;
    const roles = req.user?.roles;

    return this.searchOrderService.searchOrder(
      currentUserId,
      roles,
      dto,
    );
  }
}