import {
  Body, Controller, Headers, Param, Patch, Post,
  UnauthorizedException, UploadedFile, UseGuards, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Express } from 'express';
import type {} from 'multer';
import { memoryStorage } from 'multer';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { ProductUpdateAdminService } from './product_update.service';

@Controller('api/v1/admin-session/product-service')
@UseGuards(JwtAuthGuard)
export class ProductUpdateAdminController {
  constructor(private readonly productUpdateAdminService: ProductUpdateAdminService) {}

  private getAccessToken(authorization?: string): string {
    const token = authorization?.match(/^Bearer\s+(\S+)$/i)?.[1];
    if (!token) throw new UnauthorizedException('Access token không hợp lệ.');
    return token;
  }

  // 1. (PATCH) UPDATE PRODUCT
  @Patch('product/:id')
  updateProduct(
    @Headers('authorization') authorization: string,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.productUpdateAdminService.updateProduct(this.getAccessToken(authorization), id, body);
  }

  // 2. (POST) UPLOAD PRODUCT IMAGE
  @Post('product/:id/image')
  @UseInterceptors(FileInterceptor('file', {
    storage: memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 0 },
  }))
  uploadProductImage(
    @Headers('authorization') authorization: string,
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.productUpdateAdminService.uploadProductImage(this.getAccessToken(authorization), id, file);
  }
}
