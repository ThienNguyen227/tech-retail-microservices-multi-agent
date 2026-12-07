import {
  Body,
  Controller,
  Get,
  Patch,
  Req,
  UseGuards,
  ForbiddenException,
} from '@nestjs/common';

import { Transform } from 'class-transformer';

import {
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

import type { JwtPayload } from 'jsonwebtoken';

import { MultiAgentService } from './multi_agent.service';

import { JwtAuthGuard } from '../../auth/jwt-auth.guard';


// ==================== DTO ====================

export class UpdateAccountInformationDto {

  @IsOptional()
  @IsString({ message: 'Tên tài khoản phải là chuỗi ký tự.' })
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @MinLength(1, {
    message: 'Tên tài khoản không được để trống.',
  })
  @MaxLength(50, {
    message: 'Tên tài khoản không được vượt quá 50 ký tự.',
  })
  user_name?: string;


  @IsOptional()
  @IsString({ message: 'Số điện thoại phải là chuỗi ký tự.' })
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @Matches(/^[0-9]{10,11}$/, {
    message: 'Số điện thoại phải có từ 10 đến 11 chữ số!',
  })
  @MaxLength(20, {
    message: 'Số điện thoại không được vượt quá 20 ký tự.',
  })
  user_phone?: string;
}


// ==================== CONTROLLER ====================

@Controller('api/v1/customer-session/user-service/multi-agent')
@UseGuards(JwtAuthGuard)
export class MultiAgentController {

  constructor(
    private readonly multiAgentService: MultiAgentService,
  ) {}


  // ==================== CHECK CUSTOMER ROLE ====================

  private checkCustomerRole(user: JwtPayload) {

    if (
      !Array.isArray(user.roles) ||
      !user.roles.includes('CUSTOMER')
    ) {
      throw new ForbiddenException(
        'Bạn không có quyền truy cập API này!',
      );
    }
  }


  // 1. (GET) ACCOUNT-INFORMATION

  @Get('account-information')
  getAccountInformation(
    @Req() req: { user: JwtPayload },
  ) {

    this.checkCustomerRole(req.user);

    const userId = req.user.sub as string;

    return this.multiAgentService.getAccountInformation(
      userId,
    );
  }


  // 2. (PATCH) ACCOUNT-INFORMATION

  @Patch('account-information')
  updateAccountInformation(
    @Req() req: { user: JwtPayload },
    @Body() dto: UpdateAccountInformationDto,
  ) {

    this.checkCustomerRole(req.user);

    const userId = req.user.sub as string;

    return this.multiAgentService.updateAccountInformation(
      userId,
      dto,
    );
  }
}