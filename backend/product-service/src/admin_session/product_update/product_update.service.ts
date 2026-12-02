import {
  BadRequestException, ConflictException, ForbiddenException, HttpException,
  Injectable, InternalServerErrorException, Logger, NotFoundException,
  ServiceUnavailableException, UnauthorizedException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import type { Express } from 'express';
import type {} from 'multer';
import axios from 'axios';
import sharp from 'sharp';
import { randomUUID } from 'node:crypto';
import { mkdir, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Product } from '../../products/schemas/product.schema';
import { Category } from '../../products/schemas/category.schema';
import { Brand } from '../../products/schemas/brand.schema';
import { validateProductPatch } from './product_update.validation';
import type { ProductKind } from './product_update.validation';

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const IMAGE_FORMATS: Record<string, string> = {
  'image/png': 'png', 'image/jpeg': 'jpeg', 'image/webp': 'webp',
};

@Injectable()
export class ProductUpdateAdminService {
  private readonly logger = new Logger(ProductUpdateAdminService.name);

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
        { permission_name: 'product:update' },
        { headers: { Authorization: `Bearer ${accessToken}` }, timeout: 10000 },
      );
      allowed = response.data?.allowed === true;
    } catch (error) {
      if (axios.isAxiosError(error)) {
        if (error.response?.status === 401) throw new UnauthorizedException('Phiên đăng nhập không hợp lệ hoặc đã hết hạn.');
        if (error.response?.status === 403) throw new ForbiddenException('Bạn không có quyền cập nhật sản phẩm.');
      }
      throw new ServiceUnavailableException('Không thể xác minh quyền từ User Service.');
    }
    if (!allowed) throw new ForbiddenException('Bạn không có quyền cập nhật sản phẩm.');
  }

  private validateId(id: string): void {
    if (!/^[a-fA-F0-9]{24}$/.test(id)) throw new BadRequestException('ID sản phẩm không hợp lệ.');
  }

  private async getKind(categoryId: string): Promise<ProductKind> {
    const category = await this.categoryModel.findOne({ id: categoryId }).select('id slug').lean().exec();
    if (!category) throw new ConflictException('Danh mục của sản phẩm không còn tồn tại.');
    switch (category.slug) {
      case 'dien-thoai-di-dong': return 'phone';
      case 'may-tinh-xach-tay': return 'laptop';
      case 'may-tinh-bang': return 'tablet';
      default:
        // ID hiện có trong dự án. Không dùng slug do client tự gửi làm đường dẫn.
        if (categoryId === '1') return 'phone';
        if (categoryId === '2') return 'laptop';
        if (categoryId === '3') return 'tablet';
        throw new BadRequestException('Danh mục chưa được hỗ trợ cập nhật.');
    }
  }

  private getUploadDirectory(): string {
    const root = process.env.PRODUCT_UPLOAD_DIR?.trim();

    if (!root) {
      throw new ServiceUnavailableException(
        'Chưa cấu hình PRODUCT_UPLOAD_DIR.',
      );
    }

    return root;
  }

  // Ảnh cũ đang gắn với sản phẩm được giữ nguyên. Ảnh mới phải có thật
  // trong thư mục của danh mục. Không cho gửi URL tùy ý hoặc path traversal.
  private async validateImageReference(image: string, oldImages: Set<string>, kind: ProductKind): Promise<void> {
    if (oldImages.has(image)) return;
    if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,180}\.(webp|png|jpe?g|gif|avif)$/i.test(image)) {
      throw new BadRequestException('Tên ảnh không hợp lệ. Hãy upload ảnh trước khi lưu.');
    }
    const path = join(this.getUploadDirectory(), image);
    try {
      const info = await stat(path);
      if (!info.isFile()) throw new BadRequestException(`Không tìm thấy ảnh ${image}.`);
    } catch (error) {
      if (error instanceof HttpException) throw error;
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') throw new BadRequestException(`Không tìm thấy ảnh ${image}. Hãy upload trước.`);
      throw error;
    }
  }

  private handleError(error: unknown, operation: string): never {
    if (error instanceof HttpException) throw error;
    const err = error as { code?: number; name?: string; message?: string };
    if (err?.code === 11000) throw new ConflictException('Slug sản phẩm đã tồn tại.');
    if (err?.name === 'ValidationError' || err?.name === 'CastError' || err?.name === 'StrictModeError') {
      throw new BadRequestException('Dữ liệu cập nhật không phù hợp Product Schema.');
    }
    this.logger.error(operation, error instanceof Error ? error.stack : undefined);
    throw new InternalServerErrorException('Không thể xử lý yêu cầu sản phẩm.');
  }

  // ============================================================
  // 2. (PATCH) UPDATE PRODUCT
  // ============================================================
  async updateProduct(accessToken: string, id: string, body: unknown) {
    await this.checkPermission(accessToken);
    this.validateId(id);
    try {
      const product = await this.productModel.findById(id).lean().exec();
      if (!product) throw new NotFoundException('Không tìm thấy sản phẩm.');
      const kind = await this.getKind(product.categoryId);
      const patch = validateProductPatch(body, kind);
      const currentVariants = Array.isArray(product.variants) ? product.variants : [];
      const existingImages = new Set<string>([product.image, ...currentVariants.flatMap((item) => item.images ?? [])]);

      // 2.1. Kiểm tra thương hiệu cùng danh mục.
      if (patch.brandId !== undefined) {
        const brand = await this.brandModel.exists({ id: patch.brandId, categoryId: product.categoryId });
        if (!brand) throw new BadRequestException('Thương hiệu không thuộc danh mục sản phẩm.');
        patch.set.brandId = patch.brandId;
      }

      // 2.2. Kiểm tra ảnh đại diện.
      if (patch.image !== undefined) {
        await this.validateImageReference(patch.image, existingImages, kind);
        patch.set.image = patch.image;
      }

      // 2.3. Cập nhật từng SKU hiện có, không thay thế toàn bộ mảng variants.
      // Dùng arrayFilters để không phụ thuộc vào vị trí SKU trong mảng.
      const arrayFilters: Record<string, string>[] = [];
      const skus: string[] = [];
      for (const [index, item] of patch.variants.entries()) {
        if (currentVariants.filter((variant) => variant.sku === item.sku).length !== 1) {
          throw new ConflictException(`SKU ${item.sku} không tồn tại hoặc bị trùng trong sản phẩm.`);
        }
        const identifier = `v${index}`;
        skus.push(item.sku);
        arrayFilters.push({ [`${identifier}.sku`]: item.sku });
        if (item.price !== undefined) patch.set[`variants.$[${identifier}].price`] = item.price;
        if (item.images !== undefined) {
          for (const image of item.images) await this.validateImageReference(image, existingImages, kind);
          patch.set[`variants.$[${identifier}].images`] = item.images;
        }
      }

      // 2.4. Một thao tác ghi nguyên tử trên một document MongoDB.
      // Không dùng read-modify-write toàn bộ document để tránh ghi đè dữ liệu khác.
      const filter = {
        _id: new Types.ObjectId(id),
        categoryId: product.categoryId,
        ...(skus.length ? { 'variants.sku': { $all: skus } } : {}),
      };
      const update = {
        ...(Object.keys(patch.set).length ? { $set: patch.set } : {}),
        ...(Object.keys(patch.unset).length ? { $unset: patch.unset } : {}),
      };
      const updated = await this.productModel.findOneAndUpdate(filter, update, {
        new: true,
        runValidators: true,
        strict: 'throw',
        ...(arrayFilters.length ? { arrayFilters } : {}),
      }).select('-__v').lean().exec();
      if (!updated) throw new ConflictException('Sản phẩm đã thay đổi. Vui lòng tải lại chi tiết.');
      // Nếu Redis cache được bật lại, cần invalidation cache danh sách/chi tiết tại đây.
      return { success: true, message: 'Cập nhật sản phẩm thành công.', data: updated };
    } catch (error) {
      return this.handleError(error, 'UPDATE_PRODUCT');
    }
  }

  // ============================================================
  // 3. (POST) UPLOAD PRODUCT IMAGE
  // ============================================================
  async uploadProductImage(accessToken: string, id: string, file?: Express.Multer.File) {
    await this.checkPermission(accessToken);
    this.validateId(id);
    if (!file?.buffer?.length || file.buffer.length > MAX_FILE_SIZE) {
      throw new BadRequestException('Vui lòng chọn ảnh không quá 5 MB.');
    }
    const expectedFormat = Object.prototype.hasOwnProperty.call(IMAGE_FORMATS, file.mimetype)
      ? IMAGE_FORMATS[file.mimetype] : undefined;
    if (!expectedFormat) throw new BadRequestException('Chỉ hỗ trợ PNG, JPEG và WebP.');
    try {
      const product = await this.productModel.findById(id).select('categoryId').lean().exec();
      if (!product) throw new NotFoundException('Không tìm thấy sản phẩm.');
      const kind = await this.getKind(product.categoryId);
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

      // Chỉ upload file. Không tự sửa image/variants trong MongoDB.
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
