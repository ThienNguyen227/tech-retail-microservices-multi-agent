import {
  Body,
  Controller,
  Post,
  HttpCode,
  HttpStatus,
  ValidationPipe,
} from '@nestjs/common';

import { Type } from 'class-transformer';

import {
  IsArray,
  IsInt,
  IsString,
  IsNotEmpty,
  Min,
  Max,
  MaxLength,
  ArrayMinSize,
  ArrayMaxSize,
  ValidateNested,
} from 'class-validator';

import { CheckStockAvailabilityService } from './check_stock_availability.service';

// ========================================
// DTO
// ========================================

export class CheckStockItemDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  sku: string;

  @IsInt()
  @Min(1)
  @Max(2147483647)
  quantity: number;
}

export class CheckStockAvailabilityDto {
  @IsInt()
  @Min(1)
  @Max(2147483647)
  branchId: number;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => CheckStockItemDto)
  items: CheckStockItemDto[];
}

// ========================================
// CONTROLLER
// ========================================

@Controller('api/v1/customer-session/inventory-service/multi-agent')
export class CheckStockAvailabilityController {
  constructor(
    private readonly checkStockAvailabilityService:
      CheckStockAvailabilityService,
  ) {}

  @Post('check-stock-availability')
  @HttpCode(HttpStatus.OK)
  async checkStockAvailability(
    @Body(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    )
    dto: CheckStockAvailabilityDto,
  ) {
    return this.checkStockAvailabilityService.checkStockAvailability(
      dto.branchId,
      dto.items,
    );
  }
}