import {
  BadRequestException, ConflictException, ForbiddenException, HttpException,
  Injectable, InternalServerErrorException, Logger,
  ServiceUnavailableException, UnauthorizedException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import type { Express } from 'express';
import type {} from 'multer';
import axios from 'axios';
import sharp from 'sharp';
import { randomUUID } from 'node:crypto';
import { mkdir, lstat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Product } from '../../products/schemas/product.schema';
import { Category } from '../../products/schemas/category.schema';
import { Brand } from '../../products/schemas/brand.schema';
import { getCreateCategoryId, validateCreateProduct } from './product_create.validation';
import type { ProductKind } from '../product_update/product_update.validation';

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const IMAGE_FORMATS: Record<string, string> = {
  'image/png': 'png', 'image/jpeg': 'jpeg', 'image/webp': 'webp',
};

@Injectable()
export class ProductCreateAdminService {
  private readonly logger = new Logger(ProductCreateAdminService.name);

  constructor(
    @InjectModel(Product.name) private readonly productModel: Model<Product>,
    @InjectModel(Category.name) private readonly categoryModel: Model<Category>,
    @InjectModel(Brand.name) private readonly brandModel: Model<Brand>,
  ) {}

  // ============================================================
  // 1. AUTHORIZATION & COMMON HELPERS
  // ============================================================
  private async checkPermission(accessToken: string): Promise<void> {
    const url = process.env.USER_SERVICE_URL?.trim().replace(/\/+$/, '');
    if (!url) throw new ServiceUnavailableException('Chưa cấu hình User Service.');
    let allowed: boolean;
    try {
      const response = await axios.post<{ allowed: boolean }>(
        `${url}/api/v1/admin-session/user-service/check-permission`,
        { permission_name: 'product:create' },
        { headers: { Authorization: `Bearer ${accessToken}` }, timeout: 10000 },
      );
      allowed = response.data?.allowed === true;
    } catch (error) {
      if (axios.isAxiosError(error)) {
        if (error.response?.status === 401) throw new UnauthorizedException('Phiên đăng nhập không hợp lệ hoặc đã hết hạn.');
        if (error.response?.status === 403) throw new ForbiddenException('Bạn không có quyền thêm sản phẩm.');
      }
      throw new ServiceUnavailableException('Không thể xác minh quyền từ User Service.');
    }
    if (!allowed) throw new ForbiddenException('Bạn không có quyền thêm sản phẩm.');
  }

  private async getKind(categoryId: string): Promise<ProductKind> {
    const category = await this.categoryModel.findOne({ id: categoryId }).select('id slug').lean().exec();
    if (!category) throw new BadRequestException('Danh mục không tồn tại.');
    switch (category.slug) {
      case 'dien-thoai-di-dong': return 'phone';
      case 'may-tinh-xach-tay': return 'laptop';
      case 'may-tinh-bang': return 'tablet';
      default:
        // ID hiện có trong dự án. Không dùng slug do client tự gửi làm đường dẫn.
        if (categoryId === '1') return 'phone';
        if (categoryId === '2') return 'laptop';
        if (categoryId === '3') return 'tablet';
        throw new BadRequestException('Danh mục chưa được hỗ trợ thêm sản phẩm.');
    }
  }

  private getUploadDirectory(): string {
    const root = process.env.PRODUCT_UPLOAD_DIR?.trim();
    if (!root) throw new ServiceUnavailableException('Chưa cấu hình PRODUCT_UPLOAD_DIR.');
    return root;
  }

  private async validateImageReference(image: string): Promise<void> {
    try {
      // image đã được validate tên file, không thể chứa đường dẫn.
      const info = await lstat(join(this.getUploadDirectory(), image));
      if (!info.isFile() || info.size === 0) {
        throw new BadRequestException(`Ảnh ${image} không hợp lệ.`);
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        throw new BadRequestException(`Không tìm thấy ảnh ${image}. Hãy upload trước.`);
      }
      throw error;
    }
  }

  private handleError(error: unknown, operation: string): never {
    if (error instanceof HttpException) throw error;
    const err = error as { code?: number; name?: string; keyPattern?: Record<string, unknown> };
    if (err?.code === 11000) {
      if (err.keyPattern?.['variants.sku']) throw new ConflictException('SKU đã tồn tại trong hệ thống.');
      if (err.keyPattern?.slug) throw new ConflictException('Slug sản phẩm đã tồn tại.');
      throw new ConflictException('Sản phẩm có dữ liệu định danh bị trùng.');
    }
    if (['ValidationError', 'CastError', 'StrictModeError'].includes(err?.name ?? '')) {
      throw new BadRequestException('Dữ liệu không phù hợp Product Schema.');
    }
    this.logger.error(operation, error instanceof Error ? error.stack : undefined);
    throw new InternalServerErrorException('Không thể xử lý yêu cầu sản phẩm.');
  }

  // ============================================================
  // 2. (POST) CREATE PRODUCT
  // ============================================================
  async createProduct(accessToken: string, body: unknown) {
    await this.checkPermission(accessToken);
    try {
      const categoryId = getCreateCategoryId(body);
      const kind = await this.getKind(categoryId);
      const data = validateCreateProduct(body, kind);
      const skus = data.variants.map((item) => item.sku);

      const [brand, duplicateSlug, duplicateSku] = await Promise.all([
        this.brandModel.exists({ id: data.brandId, categoryId }),
        this.productModel.exists({ slug: data.slug }),
        this.productModel.findOne({ 'variants.sku': { $in: skus } }).select('variants.sku').lean().exec(),
      ]);
      if (!brand) throw new BadRequestException('Thương hiệu không thuộc danh mục sản phẩm.');
      if (duplicateSlug) throw new ConflictException('Slug sản phẩm đã tồn tại.');
      if (duplicateSku) {
        const duplicate = duplicateSku.variants.find((item) => skus.includes(item.sku));
        throw new ConflictException(`SKU ${duplicate?.sku ?? ''} đã tồn tại trong hệ thống.`);
      }

      // Kiểm tra tất cả ảnh đại diện và ảnh biến thể trước khi ghi MongoDB.
      const images = new Set([data.image, ...data.variants.flatMap((item) => item.images)]);
      for (const image of images) await this.validateImageReference(image);

      // Một document sản phẩm chứa toàn bộ biến thể.
      // Unique index trên variants.sku cần được tạo để chống trùng SKU đồng thời.
      const created = await this.productModel.create(data);
      const result = created.toObject();
      const prices = data.variants.map((item) => item.price);
      return {
        success: true,
        message: 'Thêm sản phẩm thành công.',
        data: {
          ...result,
          _id: String(created._id),
          variantCount: data.variants.length,
          minPrice: Math.min(...prices),
          maxPrice: Math.max(...prices),
        },
      };
    } catch (error) {
      return this.handleError(error, 'CREATE_PRODUCT');
    }
  }

  // ============================================================
  // 3. (POST) UPLOAD PRODUCT IMAGE
  // ============================================================
  async uploadProductImage(accessToken: string, file?: Express.Multer.File) {
    await this.checkPermission(accessToken);
    if (!file?.buffer?.length || file.buffer.length > MAX_FILE_SIZE) {
      throw new BadRequestException('Vui lòng chọn ảnh không quá 5 MB.');
    }
    const expectedFormat = Object.prototype.hasOwnProperty.call(IMAGE_FORMATS, file.mimetype)
      ? IMAGE_FORMATS[file.mimetype] : undefined;
    if (!expectedFormat) throw new BadRequestException('Chỉ hỗ trợ PNG, JPEG và WebP.');
    try {
      const directory = this.getUploadDirectory();

      // Xác thực nội dung thật của ảnh, giới hạn pixel và loại bỏ metadata.
      let processed: Buffer;
      try {
        const input = sharp(file.buffer, { limitInputPixels: 24_000_000, failOn: 'error' });
        const metadata = await input.metadata();
        if (metadata.format !== expectedFormat || (metadata.pages ?? 1) > 1 || !metadata.width || !metadata.height) {
          throw new BadRequestException('Nội dung ảnh không hợp lệ hoặc ảnh động không được hỗ trợ.');
        }
        processed = await input.rotate().resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true }).webp({ quality: 88 }).toBuffer();
      } catch (error) {
        if (error instanceof HttpException) throw error;
        throw new BadRequestException('Không thể đọc ảnh. Ảnh có thể bị hỏng hoặc vượt giới hạn pixel.');
      }

      const fileName = `${randomUUID()}.webp`;
      await mkdir(directory, { recursive: true });
      await writeFile(join(directory, fileName), processed, { flag: 'wx' });

      // Chỉ upload file; chưa cần sản phẩm hoặc MongoDB ID.
      return {
        success: true,
        message: 'Tải hình ảnh sản phẩm thành công.',
        data: { fileName, image: fileName, url: `/product/${fileName}`, size: processed.length, mimeType: 'image/webp' },
      };
    } catch (error) {
      return this.handleError(error, 'UPLOAD_PRODUCT_IMAGE');
    }
  }
}
