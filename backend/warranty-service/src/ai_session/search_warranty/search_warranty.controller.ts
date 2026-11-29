import {
  Controller,
  Get,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';

import type { JwtPayload } from 'jsonwebtoken';

import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { SearchWarrantyService } from './search_warranty.service';

// 1. (DTO) (GET) SEARCH WARRANTIES
interface SearchWarrantyDto {
  warrantyCode?: string | string[];
  userId?: string | string[];
  limit?: string;
}

@Controller('api/v1/ai/warranty-service')
export class SearchWarrantyController {
  constructor(
    private readonly searchWarrantyService: SearchWarrantyService,
  ) {}

  // 1. (GET) SEARCH WARRANTIES
  @UseGuards(JwtAuthGuard)
  @Get('search')
  searchWarranty(
    @Req() req: { user: JwtPayload },
    @Query() dto: SearchWarrantyDto,
  ) {
    const currentUserId = req.user?.sub;
    const roles = req.user?.roles;

    return this.searchWarrantyService.searchWarranty(
      currentUserId,
      roles,
      dto,
    );
  }
}