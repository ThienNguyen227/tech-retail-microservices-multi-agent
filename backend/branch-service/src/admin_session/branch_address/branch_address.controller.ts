import {
  Body,
  Controller,
  Put,
  Param,
  Headers,
  UseGuards,
  UsePipes,
  ValidationPipe,
  UnauthorizedException,
} from '@nestjs/common';

import {
  IsString,
  IsNotEmpty,
  MaxLength,
} from 'class-validator';

import { Transform } from 'class-transformer';

import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { BranchAddressService } from './branch_address.service';

// ========================================
// DTO: CREATE OR UPDATE BRANCH ADDRESS
// ========================================

export class UpsertBranchAddressDto {
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty({
    message: 'Địa chỉ chi nhánh không được để trống.',
  })
  @MaxLength(255)
  branch_address_address_line!: string;

  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty({
    message: 'Phường/Xã không được để trống.',
  })
  @MaxLength(100)
  branch_address_ward!: string;

  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty({
    message: 'Tỉnh/Thành phố không được để trống.',
  })
  @MaxLength(100)
  branch_address_province!: string;
}

// ========================================
// CONTROLLER
// ========================================

@Controller('api/v1/admin-session/branch-service')
@UseGuards(JwtAuthGuard)
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
export class BranchAddressController {
  constructor(
    private readonly branchAddressService: BranchAddressService,
  ) {}

  // ========================================
  // EXTRACT ACCESS TOKEN
  // ========================================

  private extractAccessToken(
    authorization?: string,
  ): string {
    const match = authorization?.match(/^Bearer\s+(\S+)$/i);

    if (!match) {
      throw new UnauthorizedException(
        'Access token không hợp lệ.',
      );
    }

    return match[1];
  }

  // ========================================
  // 1. (PUT) CREATE OR UPDATE BRANCH ADDRESS
  // ========================================

  @Put('branch/:branchId/address')
  async upsertBranchAddress(
    @Headers('authorization') authorization: string,
    @Param('branchId') branchId: string,
    @Body() dto: UpsertBranchAddressDto,
  ) {
    const accessToken = this.extractAccessToken(authorization);

    return this.branchAddressService.upsertBranchAddress(
      accessToken,
      branchId,
      dto,
    );
  }
}