import {
  Body,
  Controller,
  Delete,
  Get,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
  BadRequestException,
} from '@nestjs/common';

import { CartMultiAgentService } from './multi_agent.service';
import { CartItem } from '../../carts/schemas/cart.schema';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import type { JwtPayload } from 'jsonwebtoken';

@Controller('api/v1/customer-session/cart-service/multi-agent')
@UseGuards(JwtAuthGuard)
export class CartMultiAgentController {
  constructor(
    private readonly cartService: CartMultiAgentService,
  ) {}

  // HELPER: GET USER ID
  private getUserId(req: { user: JwtPayload }): string {
    const userId = req.user.sub;

    if (!userId) {
      throw new BadRequestException('userId không hợp lệ');
    }

    return userId;
  }

  // 1. (GET) CART
  @Get('cart')
  async getCart(
    @Req() req: { user: JwtPayload },
  ) {
    const userId = this.getUserId(req);

    return this.cartService.getCart(userId);
  }

  // 2. (POST) ADD ITEM
  @Post('item')
  async addItem(
    @Req() req: { user: JwtPayload },
    @Body('item') item: CartItem,
  ) {
    const userId = this.getUserId(req);

    return this.cartService.addItem(userId, item);
  }

  // 3. (PUT) UPDATE ITEM QUANTITY
  @Put('item/quantity')
  async updateQuantity(
    @Req() req: { user: JwtPayload },
    @Body('sku') sku: string,
    @Body('quantity') quantity: number,
  ) {
    const userId = this.getUserId(req);

    return this.cartService.updateQuantity(
      userId,
      sku,
      quantity,
    );
  }

  // 4. (DELETE) REMOVE ITEM
  @Delete('item')
  async removeItem(
    @Req() req: { user: JwtPayload },
    @Query('sku') sku: string,
  ) {
    const userId = this.getUserId(req);

    return this.cartService.removeItem(userId, sku);
  }

  // 5. (DELETE) CLEAR CART
  @Delete('all-items')
  async clearCart(
    @Req() req: { user: JwtPayload },
  ) {
    const userId = this.getUserId(req);

    return this.cartService.clearCart(userId);
  }
}