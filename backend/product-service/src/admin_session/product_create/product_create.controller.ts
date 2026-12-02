import {
  Body, Controller, Headers, Post,
  UnauthorizedException, UploadedFile, UseGuards, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Express } from 'express';
import type {} from 'multer';
import { memoryStorage } from 'multer';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { ProductCreateAdminService } from './product_create.service';

@Controller('api/v1/admin-session/product-service')
@UseGuards(JwtAuthGuard)
export class ProductCreateAdminController {
  constructor(private readonly productCreateAdminService: ProductCreateAdminService) {}

  private getAccessToken(authorization?: string): string {
    const token = authorization?.match(/^Bearer\s+(\S+)$/i)?.[1];
    if (!token) throw new UnauthorizedException('Access token không hợp lệ.');
    return token;
  }

  // 1. (POST) CREATE PRODUCT
  @Post('product')
  createProduct(
    @Headers('authorization') authorization: string,
    @Body() body: unknown,
  ) {
    return this.productCreateAdminService.createProduct(this.getAccessToken(authorization), body);
  }

  // 2. (POST) UPLOAD PRODUCT IMAGE
  @Post('product/image')
  @UseInterceptors(FileInterceptor('file', {
    storage: memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 0 },
  }))
  uploadProductImage(
    @Headers('authorization') authorization: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.productCreateAdminService.uploadProductImage(this.getAccessToken(authorization), file);
  }
}
