import {
  Body, Controller, Get, Patch, Req, UseGuards,
  ForbiddenException, UnauthorizedException,
} from '@nestjs/common';
import { Transform } from 'class-transformer';
import {
  IsOptional, IsString, IsDateString, IsIn,
  Matches, MinLength, MaxLength,
} from 'class-validator';
import type { JwtPayload } from 'jsonwebtoken';

import { CustomerInformationService } from './customer_information.service';
import { JwtAuthGuard } from '../../../auth/jwt-auth.guard';

// ==================== DTO ====================

export class UpdateCustomerInformationDto {
  @IsOptional()
  @IsString({ message: 'Họ tên phải là chuỗi ký tự!' })
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @MinLength(1, { message: 'Họ tên không được để trống!' })
  @MaxLength(100, { message: 'Họ tên không được vượt quá 100 ký tự!' })
  customer_full_name?: string;

  @IsOptional()
  @IsDateString(
    { strict: true },
    { message: 'Ngày sinh không hợp lệ. Vui lòng sử dụng định dạng YYYY-MM-DD!' },
  )
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'Ngày sinh phải có định dạng YYYY-MM-DD!',
  })
  customer_date_of_birth?: string;

  @IsOptional()
  @IsString({ message: 'Giới tính phải là chuỗi ký tự!' })
  @IsIn(['MALE', 'FEMALE', 'OTHER'], { message: 'Giới tính không hợp lệ!' })
  customer_gender?: string;
}

// ==================== CONTROLLER ====================

@Controller('api/v1/customer-session/customer-service/multi-agent')
@UseGuards(JwtAuthGuard)
export class CustomerInformationController {
  constructor(private readonly customerInformationService: CustomerInformationService) {}

  // CHECK CUSTOMER ROLE
  private checkCustomerRole(user: JwtPayload) {
    if (!Array.isArray(user.roles) || !user.roles.includes('CUSTOMER')) {
      throw new ForbiddenException('Bạn không có quyền truy cập API này!');
    }
  }

  // GET USER ID
  private getUserId(user: JwtPayload): string {
    if (typeof user.sub !== 'string' || !/^[1-9]\d*$/.test(user.sub)) {
      throw new UnauthorizedException('Thông tin người dùng không hợp lệ!');
    }

    return user.sub;
  }

  // 1. (GET) CUSTOMER-INFORMATION
  @Get('customer-information')
  getCustomerInformation(@Req() req: { user: JwtPayload }) {
    this.checkCustomerRole(req.user);

    const userId = this.getUserId(req.user);

    return this.customerInformationService.getCustomerInformation(userId);
  }

  // 2. (PATCH) CUSTOMER-INFORMATION
  @Patch('customer-information')
  updateCustomerInformation(
    @Req() req: { user: JwtPayload },
    @Body() dto: UpdateCustomerInformationDto,
  ) {
    this.checkCustomerRole(req.user);

    const userId = this.getUserId(req.user);

    return this.customerInformationService.updateCustomerInformation(userId, dto);
  }
}