import {
  Body,
  Controller,
  Post,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';

import {
  IsArray,
  ArrayNotEmpty,
  ArrayMaxSize,
  IsString,
  IsNotEmpty,
  Matches,
} from 'class-validator';

import { StockListService } from './stock_list.service';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';

// ========================================
// DTO: GET STOCK LIST
// ========================================

export class GetStockListDto {
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(100)
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  @Matches(/\S/, { each: true })
  skus: string[];
}

// ========================================
// CONTROLLER
// ========================================

@Controller('api/v1/customer-session/inventory-service')
export class StockListController {
  constructor(
    private readonly stockListService: StockListService,
  ) {}

  // ========================================
  // 1. (POST) STOCK LIST
  // ========================================

  @Post('stock-list')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  async getStockList(@Body() dto: GetStockListDto) {
    return this.stockListService.getStockList(dto.skus);
  }
}