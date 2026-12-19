import {
  Controller,
  Get,
  Query,
  Headers,
  UseGuards,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';

import {
  IsOptional,
  IsInt,
  Min,
  Max,
  IsString,
  Matches,
} from 'class-validator';

import { Type } from 'class-transformer';

import { ReportService } from './report.service';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';

// ========================================
// DTO: GET INVENTORY REPORT
// ========================================

class GetReportDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(2147483647)
  branchId?: number;

  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'Ngày bắt đầu phải có định dạng YYYY-MM-DD.',
  })
  startDate?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'Ngày kết thúc phải có định dạng YYYY-MM-DD.',
  })
  endDate?: string;
}

// ========================================
// CONTROLLER
// ========================================

@Controller('api/v1/admin-session/inventory-service')
export class ReportController {
  constructor(
    private readonly reportService: ReportService,
  ) {}

  // 1. (GET) REPORT
  @UseGuards(JwtAuthGuard)
  @Get('report')
  async getReport(
    @Headers('authorization') authorization: string,

    @Query(new ValidationPipe({ transform: true }))
    query: GetReportDto,
  ) {
    const accessToken = authorization
      ?.match(/^Bearer\s+(\S+)$/i)?.[1];

    if (!accessToken) {
      throw new UnauthorizedException(
        'Thiếu access token hợp lệ.',
      );
    }

    return this.reportService.getReport(
      accessToken,
      query.branchId,
      query.startDate,
      query.endDate,
    );
  }
}