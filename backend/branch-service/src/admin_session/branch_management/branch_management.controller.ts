import {
  Body,
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Query,
  Headers,
  UseGuards,
  UsePipes,
  ValidationPipe,
  UnauthorizedException,
} from '@nestjs/common';

import { BranchStatus } from '@prisma/client';

import {
  IsString,
  IsNotEmpty,
  IsEmail,
  IsEnum,
  IsInt,
  Min,
  Max,
  MaxLength,
  ValidateIf,
} from 'class-validator';

import { Transform, Type } from 'class-transformer';

import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { BranchManagementService } from './branch_management.service';

// ========================================
// DTO: LẤY DANH SÁCH CHI NHÁNH
// ========================================

export class BranchListQueryDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @MaxLength(100)
  search?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsEnum(BranchStatus, {
    message: 'Trạng thái chi nhánh không hợp lệ.',
  })
  status?: BranchStatus;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000000)
  page: number = 1;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 20;
}

// ========================================
// DTO: THÊM CHI NHÁNH
// ========================================

export class CreateBranchDto {
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty({ message: 'Mã chi nhánh không được để trống.' })
  @MaxLength(50)
  branch_code!: string;

  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty({ message: 'Tên chi nhánh không được để trống.' })
  @MaxLength(100)
  branch_name!: string;

  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty({ message: 'Số điện thoại không được để trống.' })
  @MaxLength(20)
  branch_phone!: string;

  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsEmail({}, { message: 'Email chi nhánh không hợp lệ.' })
  @MaxLength(100)
  branch_email!: string;
}

// ========================================
// DTO: CẬP NHẬT CHI NHÁNH
// ========================================

export class UpdateBranchDto {
  @ValidateIf((_, value) => value !== undefined)
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  branch_code?: string;

  @ValidateIf((_, value) => value !== undefined)
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  branch_name?: string;

  @ValidateIf((_, value) => value !== undefined)
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  branch_phone?: string;

  @ValidateIf((_, value) => value !== undefined)
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsEmail({}, { message: 'Email chi nhánh không hợp lệ.' })
  @MaxLength(100)
  branch_email?: string;
}

// ========================================
// DTO: CẬP NHẬT TRẠNG THÁI
// ========================================

export class UpdateBranchStatusDto {
  @IsEnum(BranchStatus, {
    message: 'Trạng thái chi nhánh không hợp lệ.',
  })
  branch_status!: BranchStatus;
}

// ========================================
// CONTROLLER
// ========================================

@Controller('api/v1/admin-session/branch-service')
@UseGuards(JwtAuthGuard)
export class BranchManagementController {
  constructor(
    private readonly branchManagementService: BranchManagementService,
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
  // 1. (GET) BRANCH LIST
  // ========================================

  @Get('branch-list')
  async getBranchList(
    @Headers('authorization') authorization: string,
    @Query() query: BranchListQueryDto,
  ) {
    const accessToken = this.extractAccessToken(authorization);

    return this.branchManagementService.getBranchList(
      accessToken,
      query,
    );
  }

  // ========================================
  // 2. (GET) BRANCH DETAIL
  // ========================================

  @Get('branch-detail/:branchId')
  async getBranchDetail(
    @Headers('authorization') authorization: string,
    @Param('branchId') branchId: string,
  ) {
    const accessToken = this.extractAccessToken(authorization);

    return this.branchManagementService.getBranchDetail(
      accessToken,
      branchId,
    );
  }

  // ========================================
  // 3. (POST) CREATE BRANCH
  // ========================================

  @Post('branch')
  async createBranch(
    @Headers('authorization') authorization: string,
    @Body() dto: CreateBranchDto,
  ) {
    const accessToken = this.extractAccessToken(authorization);

    return this.branchManagementService.createBranch(
      accessToken,
      dto,
    );
  }

  // ========================================
  // 4. (PATCH) UPDATE BRANCH
  // ========================================

  @Patch('branch/:branchId')
  async updateBranch(
    @Headers('authorization') authorization: string,
    @Param('branchId') branchId: string,
    @Body() dto: UpdateBranchDto,
  ) {
    const accessToken = this.extractAccessToken(authorization);

    return this.branchManagementService.updateBranch(
      accessToken,
      branchId,
      dto,
    );
  }

  // ========================================
  // 5. (PATCH) UPDATE BRANCH STATUS
  // ========================================

  @Patch('branch/:branchId/status')
  async updateBranchStatus(
    @Headers('authorization') authorization: string,
    @Param('branchId') branchId: string,
    @Body() dto: UpdateBranchStatusDto,
  ) {
    const accessToken = this.extractAccessToken(authorization);

    return this.branchManagementService.updateBranchStatus(
      accessToken,
      branchId,
      dto,
    );
  }
}