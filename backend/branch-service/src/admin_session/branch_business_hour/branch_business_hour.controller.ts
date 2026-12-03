import {
  Body,
  Controller,
  Get,
  Put,
  Param,
  Headers,
  UseGuards,
  UsePipes,
  ValidationPipe,
  UnauthorizedException,
} from '@nestjs/common';

import { DayOfWeek } from '@prisma/client';

import {
  IsEnum,
  IsBoolean,
  IsString,
  IsArray,
  ArrayMinSize,
  ArrayMaxSize,
  ArrayUnique,
  ValidateNested,
  ValidateIf,
  Matches,
  IsDefined,
  IsObject,
} from 'class-validator';

import { Type } from 'class-transformer';

import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { BranchBusinessHourService } from './branch_business_hour.service';

// ========================================
// DTO: BUSINESS HOUR ITEM
// ========================================

export class BusinessHourItemDto {
  @IsEnum(DayOfWeek, {
    message: 'Ngày trong tuần không hợp lệ.',
  })
  branch_business_hour_day_of_week!: DayOfWeek;

  @IsBoolean({
    message: 'Trạng thái đóng cửa phải là boolean.',
  })
  branch_business_hour_is_closed!: boolean;

  @ValidateIf(
    (_, value) => value !== null && value !== undefined,
  )
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/, {
    message: 'Giờ mở cửa phải có định dạng HH:mm hoặc HH:mm:ss.',
  })
  branch_business_hour_open_time?: string | null;

  @ValidateIf(
    (_, value) => value !== null && value !== undefined,
  )
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/, {
    message: 'Giờ đóng cửa phải có định dạng HH:mm hoặc HH:mm:ss.',
  })
  branch_business_hour_close_time?: string | null;
}

// ========================================
// DTO: UPDATE BUSINESS HOURS
// ========================================

export class UpdateBranchBusinessHoursDto {
  @IsDefined()
  @IsArray()
  @ArrayMinSize(7, {
    message: 'Phải cung cấp đầy đủ 7 ngày trong tuần.',
  })
  @ArrayMaxSize(7, {
    message: 'Chỉ được cung cấp 7 ngày trong tuần.',
  })
  @IsObject({ each: true })
  @ArrayUnique(
    (item: BusinessHourItemDto) =>
      item?.branch_business_hour_day_of_week,
    {
      message: 'Không được trùng ngày trong tuần.',
    },
  )
  @ValidateNested({ each: true })
  @Type(() => BusinessHourItemDto)
  businessHours!: BusinessHourItemDto[];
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
export class BranchBusinessHourController {
  constructor(
    private readonly branchBusinessHourService:
      BranchBusinessHourService,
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
  // 1. (GET) BRANCH BUSINESS HOURS
  // ========================================

  @Get('branch/:branchId/business-hours')
  async getBranchBusinessHours(
    @Headers('authorization') authorization: string,
    @Param('branchId') branchId: string,
  ) {
    const accessToken =
      this.extractAccessToken(authorization);

    return this.branchBusinessHourService
      .getBranchBusinessHours(
        accessToken,
        branchId,
      );
  }

  // ========================================
  // 2. (PUT) UPDATE BRANCH BUSINESS HOURS
  // ========================================

  @Put('branch/:branchId/business-hours')
  async updateBranchBusinessHours(
    @Headers('authorization') authorization: string,
    @Param('branchId') branchId: string,
    @Body() dto: UpdateBranchBusinessHoursDto,
  ) {
    const accessToken =
      this.extractAccessToken(authorization);

    return this.branchBusinessHourService
      .updateBranchBusinessHours(
        accessToken,
        branchId,
        dto,
      );
  }
}