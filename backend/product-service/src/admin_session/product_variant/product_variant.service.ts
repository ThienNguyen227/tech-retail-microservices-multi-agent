import {
  BadRequestException, ConflictException, ForbiddenException, HttpException,
  Injectable, InternalServerErrorException, Logger, NotFoundException,
  ServiceUnavailableException, UnauthorizedException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import axios from 'axios';
import { lstat } from 'node:fs/promises';
import { join } from 'node:path';
import { Product } from '../../products/schemas/product.schema';
import { Category } from '../../products/schemas/category.schema';
import { asObject, text } from '../product_update/product_update.validation';
import type { ProductKind } from '../product_update/product_update.validation';
import { imageName } from '../product_create/product_create.validation';
import type { CreateVariant } from '../product_create/product_create.validation';

@Injectable()
export class ProductVariantAdminService {
  private readonly logger = new Logger(ProductVariantAdminService.name);

  constructor(
    @InjectModel(Product.name) private readonly productModel: Model<Product>,
    @InjectModel(Category.name) private readonly categoryModel: Model<Category>,
  ) {}

  // ============================================================
  // 1. AUTHORIZATION & COMMON HELPERS
  // ============================================================
  private async checkPermission(accessToken: string, permissionName: string): Promise<void> {
    const url = process.env.USER_SERVICE_URL?.trim().replace(/\/+$/, '');
    if (!url) throw new ServiceUnavailableException('Chưa cấu hình User Service.');
    let allowed: boolean;
    try {
      const response = await axios.post<{ allowed: boolean }>(
        `${url}/api/v1/admin-session/user-service/check-permission`,
        { permission_name: permissionName },
        { headers: { Authorization: `Bearer ${accessToken}` }, timeout: 10000 },
      );
      allowed = response.data?.allowed === true;
    } catch (error) {
      if (axios.isAxiosError(error)) {
        if (error.response?.status === 401) throw new UnauthorizedException('Phiên đăng nhập không hợp lệ hoặc đã hết hạn.');
        if (error.response?.status === 403) throw new ForbiddenException('Bạn không có quyền thực hiện thao tác này.');
      }
      throw new ServiceUnavailableException('Không thể xác minh quyền từ User Service.');
    }
    if (!allowed) throw new ForbiddenException('Bạn không có quyền thực hiện thao tác này.');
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
        throw new BadRequestException('Danh mục chưa được hỗ trợ thêm biến thể.');
    }
  }

  private slugValue(value: unknown, label: string): string {
    const slug = text(value, label, 250);
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      throw new BadRequestException(`${label} không hợp lệ.`);
    }
    return slug;
  }

  private validateCreateVariant(value: unknown, kind: ProductKind): CreateVariant {
    const input = asObject(value, 'Biến thể');
    const allowed = new Set([
      'sku', 'slug', 'color', 'colorSlug', 'price', 'images',
      ...(kind === 'laptop' ? ['ram', 'ssd'] : ['storage']),
    ]);
    for (const key of Object.keys(input)) {
      if (!allowed.has(key)) throw new BadRequestException(`Không hỗ trợ trường biến thể ${key}.`);
    }
    const sku = text(input.sku, 'SKU', 200);
    if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(sku)) {
      throw new BadRequestException('SKU chỉ chứa chữ, số, dấu chấm, gạch ngang hoặc gạch dưới.');
    }
    const price = input.price;
    if (typeof price !== 'number' || !Number.isSafeInteger(price) || price < 0) {
      throw new BadRequestException(`Giá SKU ${sku} phải là số nguyên VND không âm.`);
    }
    if (!Array.isArray(input.images) || input.images.length < 1 || input.images.length > 20) {
      throw new BadRequestException(`SKU ${sku} cần từ 1 đến 20 ảnh.`);
    }
    return {
      sku,
      slug: this.slugValue(input.slug, 'Slug biến thể'),
      color: text(input.color, 'Màu sắc', 250),
      colorSlug: this.slugValue(input.colorSlug, 'Slug màu'),
      price,
      images: [...new Set(input.images.map(imageName))],
      ...(kind === 'laptop'
        ? { ram: text(input.ram, 'RAM', 250), ssd: text(input.ssd, 'SSD', 250) }
        : { storage: text(input.storage, 'Dung lượng lưu trữ', 250) }),
    };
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

  private parseId(id: string): Types.ObjectId {
    if (!/^[a-fA-F0-9]{24}$/.test(id)) {
      throw new BadRequestException('Product ID không hợp lệ.');
    }
    return new Types.ObjectId(id);
  }

  private async getProduct(id: Types.ObjectId) {
    const product = await this.productModel.findById(id).lean().exec();
    if (!product) throw new NotFoundException('Không tìm thấy sản phẩm.');
    return product;
  }

  private buildResult(product: Product, id: Types.ObjectId, message: string) {
    const prices = product.variants.map((variant) => variant.price);
    return {
      success: true,
      message,
      data: {
        ...product,
        _id: id.toHexString(),
        variantCount: product.variants.length,
        minPrice: prices.length ? Math.min(...prices) : null,
        maxPrice: prices.length ? Math.max(...prices) : null,
      },
    };
  }

  // ============================================================
  // 2. (POST) CREATE PRODUCT VARIANT
  // ============================================================
  async createVariant(accessToken: string, id: string, body: unknown) {
    await this.checkPermission(accessToken, 'product-variant:create');
    try {
      const objectId = this.parseId(id);
      const product = await this.getProduct(objectId);
      const kind = await this.getKind(product.categoryId);
      const variant = this.validateCreateVariant(body, kind);

      if (product.variants.length >= 200) {
        throw new ConflictException('Sản phẩm chỉ hỗ trợ tối đa 200 biến thể.');
      }
      if (product.variants.some((item) => item.slug === variant.slug)) {
        throw new ConflictException('Slug biến thể đã tồn tại trong sản phẩm.');
      }
      if (await this.productModel.exists({ 'variants.sku': variant.sku })) {
        throw new ConflictException('SKU đã tồn tại trong hệ thống.');
      }
      for (const image of variant.images) await this.validateImageReference(image);

      // Điều kiện được kiểm tra lại ngay khi ghi để chống request đồng thời.
      // Unique multikey index variants.sku bảo vệ SKU giữa các document.
      const updated = await this.productModel.findOneAndUpdate(
        {
          _id: objectId,
          categoryId: product.categoryId,
          'variants.sku': { $ne: variant.sku },
          'variants.slug': { $ne: variant.slug },
          'variants.199': { $exists: false },
        },
        { $push: { variants: variant } },
        { new: true, runValidators: true, strict: 'throw' },
      ).select('-__v').lean().exec();
      if (!updated) {
        throw new ConflictException('Sản phẩm đã thay đổi hoặc biến thể bị trùng. Vui lòng tải lại.');
      }
      return this.buildResult(updated, objectId, 'Thêm biến thể thành công.');
    } catch (error) {
      return this.handleError(error, 'CREATE_PRODUCT_VARIANT');
    }
  }

  // ============================================================
  // 3. (DELETE) DELETE PRODUCT VARIANT
  // ============================================================
  async deleteVariant(accessToken: string, id: string, sku: string) {
    await this.checkPermission(accessToken, 'product-variant:delete');
    try {
      const objectId = this.parseId(id);
      // SKU là định danh chính xác (phân biệt hoa/thường), không dùng regex query.
      if (!sku || sku.length > 200 || sku !== sku.trim()) {
        throw new BadRequestException('SKU không hợp lệ.');
      }
      const product = await this.getProduct(objectId);
      const matches = product.variants.filter((item) => item.sku === sku);
      if (!matches.length) throw new NotFoundException('Không tìm thấy biến thể.');
      if (matches.length !== 1) throw new ConflictException('SKU bị trùng trong dữ liệu hiện tại.');
      if (product.variants.length <= 1) {
        throw new ConflictException('Không thể xóa biến thể cuối cùng của sản phẩm.');
      }

      // $expr kiểm tra đúng một SKU khớp ngay tại thời điểm update.
      // variants.1 bảo đảm còn tối thiểu hai biến thể trước khi $pull.
      const updated = await this.productModel.findOneAndUpdate(
        {
          _id: objectId,
          'variants.1': { $exists: true },
          'variants.sku': sku,
          $expr: {
            $eq: [
              { $size: { $filter: { input: '$variants', as: 'variant', cond: { $eq: ['$$variant.sku', { $literal: sku }] } } } },
              1,
            ],
          },
        },
        { $pull: { variants: { sku } } },
        { new: true, runValidators: true, strict: 'throw' },
      ).select('-__v').lean().exec();
      if (!updated) {
        throw new ConflictException('Không thể xóa biến thể do dữ liệu đã thay đổi. Vui lòng tải lại.');
      }
      // Không xóa file ảnh: ảnh có thể được dùng bởi sản phẩm hoặc SKU khác.
      return this.buildResult(updated, objectId, 'Xóa biến thể thành công.');
    } catch (error) {
      return this.handleError(error, 'DELETE_PRODUCT_VARIANT');
    }
  }
}
