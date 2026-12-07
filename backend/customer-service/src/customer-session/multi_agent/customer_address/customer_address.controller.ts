import {
  Body, Controller, Post, Patch, Delete, Req, Param,
  UseGuards, ForbiddenException, UnauthorizedException,
} from '@nestjs/common';
import { Transform } from 'class-transformer';
import {
  IsBoolean, IsNotEmpty, IsString, MaxLength, ValidateIf,
} from 'class-validator';
import type { JwtPayload } from 'jsonwebtoken';

import { CustomerAddressService } from './customer_address.service';
import { JwtAuthGuard } from '../../../auth/jwt-auth.guard';

// ==================== CREATE DTO ====================

export class CreateCustomerAddressDto {
  @IsString({ message: 'Địa chỉ phải là chuỗi ký tự!' })
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsNotEmpty({ message: 'Địa chỉ không được để trống!' })
  @MaxLength(255, { message: 'Địa chỉ không được vượt quá 255 ký tự!' })
  customer_address_line: string;

  @IsString({ message: 'Phường/xã phải là chuỗi ký tự!' })
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsNotEmpty({ message: 'Phường/xã không được để trống!' })
  @MaxLength(100, { message: 'Phường/xã không được vượt quá 100 ký tự!' })
  customer_address_ward: string;

  @IsString({ message: 'Tỉnh/thành phố phải là chuỗi ký tự!' })
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsNotEmpty({ message: 'Tỉnh/thành phố không được để trống!' })
  @MaxLength(100, { message: 'Tỉnh/thành phố không được vượt quá 100 ký tự!' })
  customer_address_province: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean({ message: 'Trạng thái địa chỉ mặc định phải là boolean!' })
  customer_address_default?: boolean;
}

// ==================== UPDATE DTO ====================

export class UpdateCustomerAddressDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsString({ message: 'Địa chỉ phải là chuỗi ký tự!' })
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsNotEmpty({ message: 'Địa chỉ không được để trống!' })
  @MaxLength(255, { message: 'Địa chỉ không được vượt quá 255 ký tự!' })
  customer_address_line?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsString({ message: 'Phường/xã phải là chuỗi ký tự!' })
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsNotEmpty({ message: 'Phường/xã không được để trống!' })
  @MaxLength(100, { message: 'Phường/xã không được vượt quá 100 ký tự!' })
  customer_address_ward?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsString({ message: 'Tỉnh/thành phố phải là chuỗi ký tự!' })
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsNotEmpty({ message: 'Tỉnh/thành phố không được để trống!' })
  @MaxLength(100, { message: 'Tỉnh/thành phố không được vượt quá 100 ký tự!' })
  customer_address_province?: string;
}

// ==================== CONTROLLER ====================

@Controller('api/v1/customer-session/customer-service/multi-agent')
@UseGuards(JwtAuthGuard)
export class CustomerAddressController {
  constructor(private readonly customerAddressService: CustomerAddressService) {}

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

  // 1. (POST) CUSTOMER-ADDRESS
  @Post('customer-address')
  createCustomerAddress(@Req() req: { user: JwtPayload }, @Body() dto: CreateCustomerAddressDto) {
    this.checkCustomerRole(req.user);
    const userId = this.getUserId(req.user);

    return this.customerAddressService.createCustomerAddress(userId, dto);
  }

  // 2. (PATCH) CUSTOMER-ADDRESS
  @Patch('customer-address/:addressId')
  updateCustomerAddress(
    @Req() req: { user: JwtPayload },
    @Param('addressId') addressId: string,
    @Body() dto: UpdateCustomerAddressDto,
  ) {
    this.checkCustomerRole(req.user);
    const userId = this.getUserId(req.user);

    return this.customerAddressService.updateCustomerAddress(userId, addressId, dto);
  }

  // 3. (DELETE) CUSTOMER-ADDRESS
  @Delete('customer-address/:addressId')
  deleteCustomerAddress(@Req() req: { user: JwtPayload }, @Param('addressId') addressId: string) {
    this.checkCustomerRole(req.user);
    const userId = this.getUserId(req.user);

    return this.customerAddressService.deleteCustomerAddress(userId, addressId);
  }

  // 4. (PATCH) DEFAULT CUSTOMER-ADDRESS
  @Patch('customer-address/:addressId/default')
  setDefaultCustomerAddress(@Req() req: { user: JwtPayload }, @Param('addressId') addressId: string) {
    this.checkCustomerRole(req.user);
    const userId = this.getUserId(req.user);

    return this.customerAddressService.setDefaultCustomerAddress(userId, addressId);
  }
}