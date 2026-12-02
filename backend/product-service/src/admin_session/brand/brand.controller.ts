import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Query,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';

import {
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';

import { UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Express } from 'express';
import type {} from 'multer';

import { BrandAdminService } from './brand.service';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';

// ============================================================
// 1. DTO - GET BRAND LIST
// ============================================================

class GetBrandListDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;

  @IsOptional()
  @IsString()
  @Matches(/^[1-9]\d*$/)
  @MaxLength(30)
  categoryId?: string;
}

// ============================================================
// 2. DTO - CREATE BRAND
// ============================================================

class CreateBrandDto {
  @IsString()
  @Matches(/^[1-9]\d*$/, {
    message: 'ID thương hiệu phải là chuỗi số nguyên dương.',
  })
  @MaxLength(30)
  id: string;

  @IsString()
  @Matches(/\S/, {
    message: 'Tên thương hiệu không được để trống.',
  })
  @MaxLength(200)
  name: string;

  @IsString()
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    message: 'Slug thương hiệu không hợp lệ.',
  })
  @MaxLength(200)
  slug: string;

  @IsString()
  @Matches(/\S/, {
    message: 'Hình ảnh thương hiệu không được để trống.',
  })
  @MaxLength(1000)
  image: string;

  @IsArray()
  @ArrayNotEmpty({
    message: 'Thương hiệu phải thuộc ít nhất một danh mục.',
  })
  @ArrayUnique({
    message: 'Danh mục không được trùng lặp.',
  })
  @IsString({ each: true })
  @Matches(/^[1-9]\d*$/, { each: true })
  @MaxLength(30, { each: true })
  categoryId: string[];
}

// ============================================================
// 3. DTO - UPDATE BRAND
// ============================================================

class UpdateBrandDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @Matches(/\S/)
  @MaxLength(200)
  name?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  @MaxLength(200)
  slug?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @Matches(/\S/)
  @MaxLength(1000)
  image?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique()
  @IsString({ each: true })
  @Matches(/^[1-9]\d*$/, { each: true })
  @MaxLength(30, { each: true })
  categoryId?: string[];
}

// ============================================================
// 4. CONTROLLER
// ============================================================

@Controller('api/v1/admin-session/product-service')
@UseGuards(JwtAuthGuard)
export class BrandAdminController {
  constructor(
    private readonly brandAdminService: BrandAdminService,
  ) {}

  // ==========================================================
  // GET ACCESS TOKEN
  // ==========================================================

  private getAccessToken(authorization: string): string {
    const accessToken = authorization
      ?.match(/^Bearer\s+(\S+)$/i)?.[1];

    if (!accessToken) {
      throw new UnauthorizedException(
        'Thiếu access token hoặc access token không hợp lệ.',
      );
    }

    return accessToken;
  }

  // 1. (GET) BRAND-LIST
  @Get('brand-list')
  getBrandList(
    @Headers('authorization') authorization: string,
    @Query() query: GetBrandListDto,
  ) {
    return this.brandAdminService.getBrandList(
      this.getAccessToken(authorization),
      query.search,
      query.categoryId,
    );
  }

  // 2. (POST) CREATE BRAND
  @Post('brand')
  createBrand(
    @Headers('authorization') authorization: string,
    @Body() body: CreateBrandDto,
  ) {
    return this.brandAdminService.createBrand(
      this.getAccessToken(authorization),
      body,
    );
  }

  // 3. (PATCH) UPDATE BRAND
  @Patch('brand/:id')
  updateBrand(
    @Headers('authorization') authorization: string,
    @Param('id') id: string,
    @Body() body: UpdateBrandDto,
  ) {
    return this.brandAdminService.updateBrand(
      this.getAccessToken(authorization),
      id,
      body,
    );
  }

  // 4. (DELETE) DELETE BRAND
  @Delete('brand/:id')
  deleteBrand(
    @Headers('authorization') authorization: string,
    @Param('id') id: string,
  ) {
    return this.brandAdminService.deleteBrand(
      this.getAccessToken(authorization),
      id,
    );
  }

  // 5. (POST) UPLOAD BRAND IMAGE
  @Post('brand/image')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: {
        fileSize: 5 * 1024 * 1024,
        files: 1,
      },
    }),
  )
  uploadBrandImage(
    @Headers('authorization') authorization: string,
    @UploadedFile() file: Express.Multer.File,
    @Query('mode') mode: string,
  ) {
    return this.brandAdminService.uploadBrandImage(
      this.getAccessToken(authorization),
      file,
      mode,
    );
  }
}