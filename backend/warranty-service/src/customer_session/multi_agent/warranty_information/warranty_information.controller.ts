import {
  Controller,
  Get,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';

import type { JwtPayload } from 'jsonwebtoken';

import { JwtAuthGuard } from '../../../auth/jwt-auth.guard';
import { WarrantyInformationService } from './warranty_information.service';

// 1. (DTO) GET WARRANTY LIST
interface WarrantyListDto {
  status?: string;
  limit?: string;
}

// 2. (DTO) GET WARRANTY DETAIL
interface WarrantyDetailDto {
  warrantyCode: string;
}

@Controller('api/v1/customer-session/warranty-service/multi-agent')
@UseGuards(JwtAuthGuard)
export class WarrantyInformationController {
  constructor(
    private readonly warrantyInformationService: WarrantyInformationService,
  ) {}

  // 1. (GET) WARRANTY LIST
  @Get('warranty-list')
  getWarrantyList(
    @Req() req: { user: JwtPayload },
    @Query() dto: WarrantyListDto,
  ) {
    return this.warrantyInformationService.getWarrantyList(
      req.user?.sub,
      req.user?.roles,
      dto,
    );
  }

  // 2. (GET) WARRANTY DETAIL
  @Get('warranty-detail')
  getWarrantyDetail(
    @Req() req: { user: JwtPayload },
    @Query() dto: WarrantyDetailDto,
  ) {
    return this.warrantyInformationService.getWarrantyDetail(
      req.user?.sub,
      req.user?.roles,
      dto,
    );
  }
}