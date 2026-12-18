import {
  Controller,
  Get,
  Req,
  UseGuards,
} from '@nestjs/common';

import type { JwtPayload } from 'jsonwebtoken';

import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { MyPermissionService } from './my_permission.service';

@Controller('api/v1/admin-session/user-service')
export class MyPermissionController {
  constructor(
    private readonly myPermissionService: MyPermissionService,
  ) {}

  // 1. (GET) MY PERMISSIONS
  @UseGuards(JwtAuthGuard)
  @Get('my-permissions')
  async getMyPermissions(
    @Req() req: { user: JwtPayload },
  ) {
    const userId = req.user.sub as string;

    return this.myPermissionService.getMyPermissions(userId);
  }
}