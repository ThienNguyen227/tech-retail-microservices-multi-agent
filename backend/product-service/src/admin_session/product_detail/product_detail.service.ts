import {
  Injectable,
  BadRequestException,
  UnauthorizedException,
  ForbiddenException,
  NotFoundException,
  ServiceUnavailableException,
  InternalServerErrorException,
  HttpException,
} from '@nestjs/common';

import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import axios from 'axios';

import {
  Product,
  ProductDocument,
} from '../../products/schemas/product.schema';

import {
  Category,
  CategoryDocument,
} from '../../products/schemas/category.schema';

import {
  Brand,
  BrandDocument,
} from '../../products/schemas/brand.schema';

@Injectable()
export class ProductDetailAdminService {
  constructor(
    @InjectModel(Product.name)
    private readonly productModel: Model<ProductDocument>,

    @InjectModel(Category.name)
    private readonly categoryModel: Model<CategoryDocument>,

    @InjectModel(Brand.name)
    private readonly brandModel: Model<BrandDocument>,
  ) {}

  // ==========================================================
  // COMMON - CHECK PERMISSION
  // ==========================================================

  private async checkPermission(
    accessToken: string,
    permissionName: string,
  ): Promise<void> {
    const userServiceUrl = process.env.USER_SERVICE_URL
      ?.trim()
      .replace(/\/+$/, '');

    if (!userServiceUrl) {
      throw new ServiceUnavailableException(
        'Chưa cấu hình địa chỉ User Service.',
      );
    }

    let allowed: boolean;

    try {
      const response = await axios.post<{ allowed: boolean }>(
        `${userServiceUrl}/api/v1/admin-session/user-service/check-permission`,
        {
          permission_name: permissionName,
        },
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
          timeout: 10000,
        },
      );

      allowed = response.data?.allowed === true;

    } catch (error) {
      if (axios.isAxiosError(error)) {
        if (error.response?.status === 401) {
          throw new UnauthorizedException(
            'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.',
          );
        }

        if (error.response?.status === 403) {
          throw new ForbiddenException(
            'Bạn không có quyền truy cập.',
          );
        }
      }

      throw new ServiceUnavailableException(
        'Không thể xác minh quyền truy cập từ User Service.',
      );
    }

    if (!allowed) {
      throw new ForbiddenException(
        'Bạn không có quyền xem chi tiết sản phẩm.',
      );
    }
  }

  // ==========================================================
  // 1. (GET) PRODUCT DETAIL
  // ==========================================================

  async getProductDetail(
    accessToken: string,
    id: string,
  ) {
    // ==========================================
    // 1. CHECK PERMISSION
    // ==========================================

    await this.checkPermission(
      accessToken,
      'product-detail:read',
    );

    // ==========================================
    // 2. VALIDATE PRODUCT ID
    // ==========================================

    if (!/^[a-fA-F0-9]{24}$/.test(id)) {
      throw new BadRequestException(
        'ID sản phẩm không hợp lệ.',
      );
    }

    try {
      // ========================================
      // 3. GET PRODUCT DETAIL
      // ========================================

      const product = await this.productModel
        .findById(id)
        .select('-__v')
        .lean()
        .exec();

      if (!product) {
        throw new NotFoundException(
          'Không tìm thấy sản phẩm.',
        );
      }

      // ========================================
      // 4. GET CATEGORY AND BRAND
      // ========================================

      const [category, brand] = await Promise.all([
        this.categoryModel
          .findOne({
            id: product.categoryId,
          })
          .select({
            _id: 0,
            id: 1,
            name: 1,
            slug: 1,
            description: 1,
          })
          .lean()
          .exec(),

        this.brandModel
          .findOne({
            id: product.brandId,
          })
          .select({
            _id: 0,
            id: 1,
            name: 1,
            slug: 1,
            image: 1,
            categoryId: 1,
          })
          .lean()
          .exec(),
      ]);

      // ========================================
      // 5. GET PRODUCT VARIANTS
      // ========================================

      const variants = Array.isArray(product.variants)
        ? product.variants
        : [];

      // ========================================
      // 6. CALCULATE PRICE RANGE
      // ========================================

      const prices = variants
        .map((variant) => variant.price)
        .filter(
          (price) =>
            typeof price === 'number' &&
            Number.isFinite(price) &&
            price >= 0,
        );

      const minPrice = prices.length > 0
        ? Math.min(...prices)
        : null;

      const maxPrice = prices.length > 0
        ? Math.max(...prices)
        : null;

      // ========================================
      // 7. RETURN PRODUCT DETAIL
      // ========================================

      return {
        success: true,
        message: 'Lấy chi tiết sản phẩm thành công.',

        data: {
          ...product,

          _id: String(product._id),

          // CATEGORY INFORMATION
          categoryName: category?.name ?? null,
          categorySlug: category?.slug ?? null,
          category: category ?? null,

          // BRAND INFORMATION
          brandName: brand?.name ?? null,
          brandSlug: brand?.slug ?? null,
          brand: brand ?? null,

          // VARIANT INFORMATION
          variants,
          variantCount: variants.length,

          // PRICE INFORMATION
          minPrice,
          maxPrice,
        },
      };

    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }

      console.error(
        '[GET PRODUCT DETAIL ERROR]',
        error,
      );

      throw new InternalServerErrorException(
        'Không thể lấy chi tiết sản phẩm.',
      );
    }
  }
}