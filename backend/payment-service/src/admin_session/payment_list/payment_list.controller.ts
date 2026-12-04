
import {
  Controller,
  Get,
  Query,
  Param,
  Headers,
  UseGuards,
  ParseIntPipe,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';

import {
  IsOptional,
  IsString,
  IsIn,
  IsInt,
  Min,
  Max,
  MaxLength,
} from 'class-validator';

import { Type } from 'class-transformer';

import { PaymentListService } from './payment_list.service';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';

// ========================================
// DTO
// ========================================

class GetPaymentListDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @IsOptional()
  @IsString()
  @IsIn(['UNPAID', 'PAID'], {
    message: 'Trạng thái thanh toán không hợp lệ.',
  })
  status?: string;

  @IsOptional()
  @IsString()
  @IsIn(['COD', 'MOMO', 'VNPAY'], {
    message: 'Phương thức thanh toán không hợp lệ.',
  })
  method?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000000)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

// ========================================
// CONTROLLER
// ========================================

@UseGuards(JwtAuthGuard)
@Controller('api/v1/admin-session/payment-service')
export class PaymentListController {
  constructor(
    private readonly paymentListService: PaymentListService,
  ) {}

  // ========================================
  // 1. (GET) PAYMENT-LIST
  // ========================================

  @Get('payment-list')
  getPaymentList(
    @Headers('authorization') authorization: string,

    @Query(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    )
    query: GetPaymentListDto,
  ) {
    const accessToken = authorization?.replace(
      /^Bearer\s+/i,
      '',
    );

    if (!accessToken) {
      throw new UnauthorizedException('Thiếu access token.');
    }

    return this.paymentListService.getPaymentList(
      accessToken,
      query.search,
      query.status,
      query.method,
      query.page ?? 1,
      query.limit ?? 10,
    );
  }

  // ========================================
  // 2. (GET) PAYMENT-DETAIL
  // ========================================

  @Get('payment-detail/:paymentId')
  getPaymentDetail(
    @Headers('authorization') authorization: string,

    @Param('paymentId', ParseIntPipe)
    paymentId: number,
  ) {
    const accessToken = authorization?.replace(
      /^Bearer\s+/i,
      '',
    );

    if (!accessToken) {
      throw new UnauthorizedException('Thiếu access token.');
    }

    return this.paymentListService.getPaymentDetail(
      accessToken,
      paymentId,
    );
  }
}
