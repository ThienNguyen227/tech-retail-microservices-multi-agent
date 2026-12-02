import {
  Injectable,
  InternalServerErrorException,
  UnauthorizedException,
  ForbiddenException,
  ServiceUnavailableException,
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
export class ProductListService {
  constructor(
    @InjectModel(Product.name)
    private readonly productModel: Model<ProductDocument>,

    @InjectModel(Category.name)
    private readonly categoryModel: Model<CategoryDocument>,

    @InjectModel(Brand.name)
    private readonly brandModel: Model<BrandDocument>,
  ) {}

  // 1. (GET) PRODUCT-LIST
  async getProductList(
    accessToken: string,
    search?: string,
    categoryId?: string,
    brandId?: string,
    page: number = 1,
    pageSize: number = 10,
  ) {
    // ==========================================
    // 1. CHECK PERMISSION
    // ==========================================

    const userServiceUrl = process.env.USER_SERVICE_URL
      ?.trim()
      .replace(/\/+$/, '');

    if (!userServiceUrl) {
      throw new ServiceUnavailableException(
        'Chưa cấu hình địa chỉ user-service.',
      );
    }

    let allowed: boolean;

    try {
      const response = await axios.post<{ allowed: boolean }>(
        `${userServiceUrl}/api/v1/admin-session/user-service/check-permission`,
        {
          permission_name: 'product-list:read',
        },
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
          timeout: 10000,
        },
      );

      allowed = response.data.allowed;
    } catch (error) {
      if (axios.isAxiosError(error)) {
        if (error.response?.status === 401) {
          throw new UnauthorizedException(
            'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.',
          );
        }

        if (error.response?.status === 403) {
          throw new ForbiddenException(
            'Bạn không có quyền kiểm tra quyền truy cập.',
          );
        }
      }

      throw new ServiceUnavailableException(
        'Không thể xác minh quyền truy cập từ user-service.',
      );
    }

    if (allowed !== true) {
      throw new ForbiddenException(
        'Bạn không có quyền xem danh sách sản phẩm.',
      );
    }

    // ==========================================
    // 2. BUILD FILTER
    // ==========================================

    const keyword = search?.trim();
    const selectedCategoryId = categoryId?.trim();
    const selectedBrandId = brandId?.trim();

    // Escape các ký tự đặc biệt trong Regex.
    const escapedKeyword = keyword?.replace(
      /[.*+?^${}()|[\]\\]/g,
      '\\$&',
    );

    const filter = {
      // SEARCH BY NAME OR SKU
      ...(escapedKeyword && {
        $or: [
          {
            name: {
              $regex: escapedKeyword,
              $options: 'i',
            },
          },
          {
            'variants.sku': {
              $regex: escapedKeyword,
              $options: 'i',
            },
          },
        ],
      }),

      // FILTER BY CATEGORY
      ...(selectedCategoryId && {
        categoryId: selectedCategoryId,
      }),

      // FILTER BY BRAND
      ...(selectedBrandId && {
        brandId: selectedBrandId,
      }),
    };

    // ==========================================
    // 3. PAGINATION
    // ==========================================

    const skip = (page - 1) * pageSize;

    try {
      // ==========================================
      // 4. GET PRODUCTS AND TOTAL
      // ==========================================

      const [products, total] = await Promise.all([
        this.productModel
          .find(filter)
          .select({
            _id: 1,
            name: 1,
            slug: 1,
            image: 1,
            brandId: 1,
            categoryId: 1,
            screenTech: 1,
            screenSize: 1,
            ram: 1,
            ssd: 1,
            'variants.sku': 1,
            'variants.price': 1,
          })
          .sort({
            name: 1,
            _id: 1,
          })
          .skip(skip)
          .limit(pageSize)
          .lean()
          .exec(),

        this.productModel
          .countDocuments(filter)
          .exec(),
      ]);

      // ==========================================
      // 5. GET CATEGORY IDS AND BRAND IDS
      // ==========================================

      const categoryIds = [
        ...new Set(
          products.map((product) => product.categoryId),
        ),
      ];

      const brandIds = [
        ...new Set(
          products.map((product) => product.brandId),
        ),
      ];

      // ==========================================
      // 6. GET CATEGORIES AND BRANDS
      // ==========================================

      const [categories, brands] = await Promise.all([
        this.categoryModel
          .find({
            id: {
              $in: categoryIds,
            },
          })
          .select({
            _id: 0,
            id: 1,
            name: 1,
            slug: 1,
          })
          .lean()
          .exec(),

        this.brandModel
          .find({
            id: {
              $in: brandIds,
            },
          })
          .select({
            _id: 0,
            id: 1,
            name: 1,
            slug: 1,
          })
          .lean()
          .exec(),
      ]);

      // ==========================================
      // 7. CREATE CATEGORY AND BRAND MAP
      // ==========================================

      const categoryMap = new Map(
        categories.map((category) => [
          category.id,
          category,
        ]),
      );

      const brandMap = new Map(
        brands.map((brand) => [
          brand.id,
          brand,
        ]),
      );

      // ==========================================
      // 8. FORMAT PRODUCT DATA
      // ==========================================

      const data = products.map((product) => {
        const variants = Array.isArray(product.variants)
          ? product.variants
          : [];

        const prices = variants
          .map((variant) => variant.price)
          .filter(
            (price) =>
              typeof price === 'number' &&
              Number.isFinite(price) &&
              price >= 0,
          );

        const category = categoryMap.get(
          product.categoryId,
        );

        const brand = brandMap.get(
          product.brandId,
        );

        return {
          _id: String(product._id),

          name: product.name,
          slug: product.slug,
          image: product.image,

          // CATEGORY
          categoryId: product.categoryId,
          categoryName: category?.name ?? null,
          categorySlug: category?.slug ?? null,

          // BRAND
          brandId: product.brandId,
          brandName: brand?.name ?? null,
          brandSlug: brand?.slug ?? null,

          // SUMMARY SPECIFICATIONS
          screenTech: product.screenTech,
          screenSize: product.screenSize,
          ram: product.ram,
          ssd: product.ssd,

          // VARIANT STATISTICS
          variantCount: variants.length,

          minPrice:
            prices.length > 0
              ? Math.min(...prices)
              : null,

          maxPrice:
            prices.length > 0
              ? Math.max(...prices)
              : null,
        };
      });

      // ==========================================
      // 9. RETURN RESULT
      // ==========================================

      return {
        success: true,
        message: 'Lấy danh sách sản phẩm thành công.',

        total,

        pagination: {
          currentPage: page,
          pageSize,
          totalProducts: total,
          totalPages: Math.ceil(total / pageSize),
        },

        data,
      };
    } catch (error) {
      console.error(
        'GET PRODUCT LIST ERROR:',
        error,
      );

      throw new InternalServerErrorException(
        'Không thể lấy danh sách sản phẩm.',
      );
    }
  }
}