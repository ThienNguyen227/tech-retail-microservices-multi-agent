import {
  Body,
  Controller,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';

import type { JwtPayload } from 'jsonwebtoken';

import {
  IsNotEmpty,
  IsString,
  IsInt,
  Min,
  ValidateIf,
} from 'class-validator';

import { CheckPermissionService } from './check_permission.service';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';

class CheckPermissionDto {
  @IsString({
    message: 'Tên quyền phải là chuỗi ký tự.',
  })
  @IsNotEmpty({
    message: 'Tên quyền không được để trống.',
  })
  permission_name: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsInt({
    message: 'Branch ID phải là số nguyên.',
  })
  @Min(1, {
    message: 'Branch ID phải lớn hơn 0.',
  })
  branch_id?: number;
}

@Controller('api/v1/admin-session/user-service')
export class CheckPermissionController {
  constructor(
    private readonly checkPermissionService: CheckPermissionService,
  ) {}

  @UseGuards(JwtAuthGuard)
  @Post('check-permission')
  async checkPermission(
    @Req() req: { user: JwtPayload },
    @Body() body: CheckPermissionDto,
  ) {
    const userId = req.user.sub as string;

    return this.checkPermissionService.checkPermission(
      userId,
      body.permission_name,
      body.branch_id,
    );
  }
}