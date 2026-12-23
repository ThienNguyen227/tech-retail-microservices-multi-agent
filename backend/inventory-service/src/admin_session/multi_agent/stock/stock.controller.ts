import {
  Controller,
  Get,
  Query,
  Headers,
  UseGuards,
  BadRequestException,
  UnauthorizedException,
} from '@nestjs/common';

import { JwtAuthGuard } from '../../../auth/jwt-auth.guard';
import { MultiAgentAdminStockService } from './stock.service';

@Controller('api/v1/admin-session/inventory-service/multi-agent')
@UseGuards(JwtAuthGuard)
export class MultiAgentAdminStockController {
  constructor(
    private readonly stockService: MultiAgentAdminStockService,
  ) {}

  // 1. (GET) CHECK STOCK AVAILABILITY
  @Get('stock')
  async checkStockAvailability(
    @Headers('authorization') authorization: string,
    @Query('sku') sku: string,
    @Query('branch_id') branchId?: string,
  ) {
    // 1. VALIDATE ACCESS TOKEN
    const token = authorization?.match(/^Bearer\s+(\S+)$/i)?.[1];

    if (!token) {
      throw new UnauthorizedException(
        'Access Token không hợp lệ.',
      );
    }

    // 2. VALIDATE SKU
    if (typeof sku !== 'string' || !sku.trim()) {
      throw new BadRequestException(
        'SKU sản phẩm không hợp lệ.',
      );
    }

    // 3. VALIDATE BRANCH ID
    let requestedBranchId: number | undefined;

    if (branchId !== undefined) {
      if (
        typeof branchId !== 'string' ||
        !/^\d+$/.test(branchId)
      ) {
        throw new BadRequestException(
          'ID chi nhánh không hợp lệ.',
        );
      }

      requestedBranchId = Number(branchId);

      if (
        !Number.isInteger(requestedBranchId) ||
        requestedBranchId <= 0 ||
        requestedBranchId > 2147483647
      ) {
        throw new BadRequestException(
          'ID chi nhánh không hợp lệ.',
        );
      }
    }

    // 4. CHECK STOCK
    return this.stockService.checkStockAvailability(
      token,
      sku.trim(),
      requestedBranchId,
    );
  }
}