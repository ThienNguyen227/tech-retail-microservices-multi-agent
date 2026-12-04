import {
  Injectable,
  InternalServerErrorException,
  UnauthorizedException,
  ForbiddenException,
  ServiceUnavailableException,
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
  Brand,
  BrandDocument,
} from '../../products/schemas/brand.schema';

import {
  Category,
  CategoryDocument,
} from '../../products/schemas/category.schema';

// ========================================
// AGGREGATION TYPES
// ========================================

export interface ProductSummary {
  totalProducts: number;
  totalVariants: number;
}

export interface CategoryDistribution {
  categoryId: string;
  categoryName: string;
  total: number;
}

export interface BrandDistribution {
  brandId: string;
  brandName: string;
  total: number;
}

export interface ProductDashboardAggregation {
  summary: ProductSummary[];
  categoryDistribution: CategoryDistribution[];
  brandDistribution: BrandDistribution[];
  variantDistribution: CategoryDistribution[];
}

// ========================================
// DASHBOARD SERVICE
// ========================================

@Injectable()
export class DashboardService {
  constructor(
    @InjectModel(Product.name)
    private readonly productModel: Model<ProductDocument>,

    @InjectModel(Brand.name)
    private readonly brandModel: Model<BrandDocument>,

    @InjectModel(Category.name)
    private readonly categoryModel: Model<CategoryDocument>,
  ) {}

  // ========================================
  // 1. CHECK PERMISSION
  // ========================================

  private async checkPermission(
    accessToken: string,
  ): Promise<void> {
    const userServiceUrl = process.env.USER_SERVICE_URL
      ?.replace(/\/+$/, '');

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
          permission_name: 'product-dashboard:read',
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
        'Không thể xác minh quyền truy cập từ User Service.',
      );
    }

    if (allowed !== true) {
      throw new ForbiddenException(
        'Bạn không có quyền xem thống kê sản phẩm.',
      );
    }
  }

  // ========================================
  // 2. GET PRODUCT DASHBOARD
  // ========================================

  async getDashboard(accessToken: string) {
    try {
      // ========================================
      // 2.1. CHECK PERMISSION
      // ========================================

      await this.checkPermission(accessToken);

      // ========================================
      // 2.2. GET STATISTICS
      // ========================================

      const [
        aggregationResult,
        totalBrands,
        totalCategories,
      ] = await Promise.all([

        // ----------------------------------------
        // A. PRODUCT AGGREGATION
        // ----------------------------------------

        this.productModel
          .aggregate<ProductDashboardAggregation>([

            // ====================================
            // PREPARE REQUIRED FIELDS
            // ====================================

            {
              $project: {
                _id: 0,

                categoryId: 1,

                brandId: 1,

                variantCount: {
                  $cond: {
                    if: {
                      $isArray: '$variants',
                    },

                    then: {
                      $size: '$variants',
                    },

                    else: 0,
                  },
                },
              },
            },

            // ====================================
            // FACET - MULTIPLE STATISTICS
            // ====================================

            {
              $facet: {

                // ================================
                // A.1. PRODUCT SUMMARY
                // ================================

                summary: [
                  {
                    $group: {
                      _id: null,

                      totalProducts: {
                        $sum: 1,
                      },

                      totalVariants: {
                        $sum: '$variantCount',
                      },
                    },
                  },

                  {
                    $project: {
                      _id: 0,
                      totalProducts: 1,
                      totalVariants: 1,
                    },
                  },
                ],

                // ================================
                // A.2. CATEGORY DISTRIBUTION
                // ================================

                categoryDistribution: [
                  {
                    $group: {
                      _id: '$categoryId',

                      total: {
                        $sum: 1,
                      },
                    },
                  },

                  // Liên kết với collection categories.
                  {
                    $lookup: {
                      from: 'categories',

                      localField: '_id',

                      foreignField: 'id',

                      as: 'category',
                    },
                  },

                  {
                    $project: {
                      _id: 0,

                      categoryId: {
                        $ifNull: ['$_id', 'UNKNOWN'],
                      },

                      categoryName: {
                        $ifNull: [
                          {
                            $arrayElemAt: [
                              '$category.name',
                              0,
                            ],
                          },
                          'Chưa xác định',
                        ],
                      },

                      total: 1,
                    },
                  },

                  {
                    $sort: {
                      total: -1,
                      categoryId: 1,
                    },
                  },
                ],

                // ================================
                // A.3. BRAND DISTRIBUTION
                // TOP 10 BRANDS
                // ================================

                brandDistribution: [
                  {
                    $group: {
                      _id: '$brandId',

                      total: {
                        $sum: 1,
                      },
                    },
                  },

                  {
                    $sort: {
                      total: -1,
                      _id: 1,
                    },
                  },

                  {
                    $limit: 10,
                  },

                  // Liên kết với collection brands.
                  {
                    $lookup: {
                      from: 'brands',

                      localField: '_id',

                      foreignField: 'id',

                      as: 'brand',
                    },
                  },

                  {
                    $project: {
                      _id: 0,

                      brandId: {
                        $ifNull: ['$_id', 'UNKNOWN'],
                      },

                      brandName: {
                        $ifNull: [
                          {
                            $arrayElemAt: [
                              '$brand.name',
                              0,
                            ],
                          },
                          'Chưa xác định',
                        ],
                      },

                      total: 1,
                    },
                  },
                ],

                // ================================
                // A.4. VARIANT DISTRIBUTION
                // ================================

                variantDistribution: [
                  {
                    $group: {
                      _id: '$categoryId',

                      total: {
                        $sum: '$variantCount',
                      },
                    },
                  },

                  {
                    $lookup: {
                      from: 'categories',

                      localField: '_id',

                      foreignField: 'id',

                      as: 'category',
                    },
                  },

                  {
                    $project: {
                      _id: 0,

                      categoryId: {
                        $ifNull: ['$_id', 'UNKNOWN'],
                      },

                      categoryName: {
                        $ifNull: [
                          {
                            $arrayElemAt: [
                              '$category.name',
                              0,
                            ],
                          },
                          'Chưa xác định',
                        ],
                      },

                      total: 1,
                    },
                  },

                  {
                    $sort: {
                      total: -1,
                      categoryId: 1,
                    },
                  },
                ],
              },
            },
          ])
          .option({
            maxTimeMS: 10000,
          })
          .exec(),

        // ----------------------------------------
        // B. TOTAL BRANDS
        // ----------------------------------------

        this.brandModel
          .countDocuments()
          .maxTimeMS(10000)
          .exec(),

        // ----------------------------------------
        // C. TOTAL CATEGORIES
        // ----------------------------------------

        this.categoryModel
          .countDocuments()
          .maxTimeMS(10000)
          .exec(),
      ]);

      // ========================================
      // 2.3. NORMALIZE AGGREGATION RESULT
      // ========================================

      const statistics = aggregationResult[0];

      const totalProducts =
        statistics?.summary?.[0]?.totalProducts ?? 0;

      const totalVariants =
        statistics?.summary?.[0]?.totalVariants ?? 0;

      const categoryDistribution =
        statistics?.categoryDistribution ?? [];

      const brandDistribution =
        statistics?.brandDistribution ?? [];

      const variantDistribution =
        statistics?.variantDistribution ?? [];

      // ========================================
      // 2.4. RETURN RESPONSE
      // ========================================

      return {
        success: true,

        message:
          'Lấy thống kê Product Service thành công.',

        data: {
          summary: {
            totalProducts,
            totalVariants,
            totalBrands,
            totalCategories,
          },

          charts: {
            categoryDistribution,
            brandDistribution,
            variantDistribution,
          },

          generatedAt: new Date().toISOString(),
        },
      };

    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }

      console.error(
        '[PRODUCT DASHBOARD ERROR]',
        error,
      );

      throw new InternalServerErrorException(
        'Không thể lấy dữ liệu thống kê Product Service.',
      );
    }
  }
}
