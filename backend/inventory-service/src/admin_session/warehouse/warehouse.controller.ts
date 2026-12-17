
import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Query,
  Param,
  Headers,
  UseGuards,
  ParseIntPipe,
  UnauthorizedException,
} from '@nestjs/common';

import {
  IsOptional,
  IsString,
  IsNotEmpty,
  IsArray,
  ArrayMinSize,
  ArrayMaxSize,
  ArrayUnique,
  MaxLength,
  IsIn,
  IsInt,
  Min,
} from 'class-validator';

import { WarehouseService } from './warehouse.service';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';

// ======================================================
// 1. DTO: GET INVENTORY LIST
// ======================================================

class GetInventoryListDto {
  @IsOptional()
  @IsString()
  search?: string;
}

// ======================================================
// 2. DTO: CREATE INVENTORY SKUS
// ======================================================

class CreateInventorySkusDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  @MaxLength(200, { each: true })
  skus: string[];
}

// ======================================================
// 3. DTO: UPDATE INVENTORY SKU
// ======================================================

class UpdateInventorySkuDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  sku: string;
}

// ======================================================
// 4. DTO: CREATE INVENTORY SERIALS
// ======================================================

class CreateInventorySerialsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  @MaxLength(200, { each: true })
  serialNumbers: string[];

  @IsOptional()
  @IsString()
  @MaxLength(255)
  source?: string;
}

// ======================================================
// 5. DTO: UPDATE INVENTORY SERIAL
// ======================================================

class UpdateInventorySerialDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  serialNumber?: string;

  @IsOptional()
  @IsString()
  @IsIn(['AVAILABLE', 'CANCELLED'])
  status?: 'AVAILABLE' | 'CANCELLED';
}

// ======================================================
// 6. DTO: EXPORT INVENTORY
// ======================================================

class ExportInventoryDto {
  @IsIn(['TRANSFER', 'EXPORT'])
  type: 'TRANSFER' | 'EXPORT';

  @IsOptional()
  @IsInt()
  @Min(1)
  destinationBranchId?: number;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  destination?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(1, { each: true })
  serialIds: number[];
}

// ======================================================
// CONTROLLER
// ======================================================

@UseGuards(JwtAuthGuard)
@Controller('api/v1/admin-session/inventory-service/warehouses')
export class WarehouseController {
  constructor(
    private readonly warehouseService: WarehouseService,
  ) {}

  // ======================================================
  // GET ACCESS TOKEN
  // ======================================================

  private getAccessToken(authorization: string): string {
    const match = /^Bearer\s+(\S+)$/i.exec(
      authorization?.trim() ?? '',
    );

    if (!match) {
      throw new UnauthorizedException('Thiếu access token.');
    }

    return match[1];
  }

  // ======================================================
  // 1. (GET) ACCESSIBLE WAREHOUSES
  // ======================================================

  @Get()
  async getWarehouses(
    @Headers('authorization') authorization: string,
  ) {
    const accessToken = this.getAccessToken(authorization);

    return this.warehouseService.getWarehouses(accessToken);
  }

  // ======================================================
  // 2. (GET) INVENTORY LIST
  // ======================================================

  @Get(':inventoryId/inventory-list')
  async getInventoryList(
    @Headers('authorization') authorization: string,
    @Param('inventoryId', ParseIntPipe) inventoryId: number,
    @Query() query: GetInventoryListDto,
  ) {
    const accessToken = this.getAccessToken(authorization);

    const warehouse =
      await this.warehouseService.getWarehouse(inventoryId);

    return warehouse.getInventoryList(
      accessToken,
      query.search,
    );
  }

  // ======================================================
  // 3. (POST) CREATE INVENTORY SKUS
  // ======================================================

  @Post(':inventoryId/inventory-skus')
  async createInventorySkus(
    @Headers('authorization') authorization: string,
    @Param('inventoryId', ParseIntPipe) inventoryId: number,
    @Body() dto: CreateInventorySkusDto,
  ) {
    const accessToken = this.getAccessToken(authorization);

    const warehouse =
      await this.warehouseService.getWarehouse(inventoryId);

    return warehouse.createInventorySkus(
      accessToken,
      dto.skus,
    );
  }

  // ======================================================
  // 4. (PATCH) UPDATE INVENTORY SKU
  // ======================================================

  @Patch(':inventoryId/inventory-skus/:skuId')
  async updateInventorySku(
    @Headers('authorization') authorization: string,
    @Param('inventoryId', ParseIntPipe) inventoryId: number,
    @Param('skuId', ParseIntPipe) skuId: number,
    @Body() dto: UpdateInventorySkuDto,
  ) {
    const accessToken = this.getAccessToken(authorization);

    const warehouse =
      await this.warehouseService.getWarehouse(inventoryId);

    return warehouse.updateInventorySku(
      accessToken,
      skuId,
      dto.sku,
    );
  }

  // ======================================================
  // 5. (POST) CREATE INVENTORY SERIALS
  // ======================================================

  @Post(':inventoryId/inventory-skus/:skuId/serials')
  async createInventorySerials(
    @Headers('authorization') authorization: string,
    @Param('inventoryId', ParseIntPipe) inventoryId: number,
    @Param('skuId', ParseIntPipe) skuId: number,
    @Body() dto: CreateInventorySerialsDto,
  ) {
    const accessToken = this.getAccessToken(authorization);

    const warehouse =
      await this.warehouseService.getWarehouse(inventoryId);

    return warehouse.createInventorySerials(
      accessToken,
      skuId,
      dto.serialNumbers,
      dto.source,
    );
  }

  // ======================================================
  // 6. (PATCH) UPDATE INVENTORY SERIAL
  // ======================================================

  @Patch(':inventoryId/inventory-serials/:serialId')
  async updateInventorySerial(
    @Headers('authorization') authorization: string,
    @Param('inventoryId', ParseIntPipe) inventoryId: number,
    @Param('serialId', ParseIntPipe) serialId: number,
    @Body() dto: UpdateInventorySerialDto,
  ) {
    const accessToken = this.getAccessToken(authorization);

    const warehouse =
      await this.warehouseService.getWarehouse(inventoryId);

    return warehouse.updateInventorySerial(
      accessToken,
      serialId,
      dto.serialNumber,
      dto.status,
    );
  }

  // ======================================================
  // 7. (POST) EXPORT INVENTORY
  // ======================================================

  @Post(':inventoryId/export')
  async exportInventory(
    @Headers('authorization') authorization: string,
    @Param('inventoryId', ParseIntPipe) inventoryId: number,
    @Body() dto: ExportInventoryDto,
  ) {
    const accessToken = this.getAccessToken(authorization);

    const warehouse =
      await this.warehouseService.getWarehouse(inventoryId);

    return warehouse.exportInventory(
      accessToken,
      dto.type,
      dto.serialIds,
      dto.destinationBranchId,
      dto.destination,
    );
  }
}
