import {
  Injectable,
  BadRequestException,
  UnauthorizedException,
  ForbiddenException,
  NotFoundException,
  ConflictException,
  InternalServerErrorException,
  ServiceUnavailableException,
  HttpException,
} from '@nestjs/common';

import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import axios from 'axios';

import {
  Category,
  CategoryDocument,
} from '../../products/schemas/category.schema';

import {
  Product,
  ProductDocument,
} from '../../products/schemas/product.schema';

import {
  Brand,
  BrandDocument,
} from '../../products/schemas/brand.schema';

// ============================================================
// 1. TYPES
// ============================================================

type CreateCategoryPayload = {
  id: string;
  name: string;
  slug: string;
  description: string;
};

type UpdateCategoryPayload = {
  name?: string;
  slug?: string;
  description?: string;
};

// ============================================================
// 2. SERVICE
// ============================================================

@Injectable()
export class CategoryAdminService {
  constructor(
    @InjectModel(Category.name)
    private readonly categoryModel: Model<CategoryDocument>,

    @InjectModel(Product.name)
    private readonly productModel: Model<ProductDocument>,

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
        'Chưa cấu hình địa chỉ user-service.',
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
            'Bạn không có quyền kiểm tra quyền truy cập.',
          );
        }
      }

      throw new ServiceUnavailableException(
        'Không thể xác minh quyền truy cập từ user-service.',
      );
    }

    if (!allowed) {
      throw new ForbiddenException(
        'Bạn không có quyền thực hiện chức năng này.',
      );
    }
  }

  // ==========================================================
  // COMMON - VALIDATE CATEGORY ID
  // ==========================================================

  private validateCategoryId(id: string): void {
    if (
      typeof id !== 'string' ||
      !/^[1-9]\d*$/.test(id) ||
      id.length > 30
    ) {
      throw new BadRequestException(
        'ID danh mục không hợp lệ.',
      );
    }
  }

  // ==========================================================
  // COMMON - HANDLE DATABASE ERROR
  // ==========================================================

  private handleDatabaseError(
    error: unknown,
    message: string,
  ): never {
    if (error instanceof HttpException) {
      throw error;
    }

    const mongoError = error as {
      code?: number;
      name?: string;
      keyPattern?: Record<string, number>;
    };

    // DUPLICATE KEY
    if (mongoError?.code === 11000) {
      if (mongoError.keyPattern?.id) {
        throw new ConflictException(
          'ID danh mục đã tồn tại.',
        );
      }

      if (mongoError.keyPattern?.slug) {
        throw new ConflictException(
          'Slug danh mục đã tồn tại.',
        );
      }

      throw new ConflictException(
        'Thông tin danh mục đã tồn tại.',
      );
    }

    // MONGOOSE VALIDATION ERROR
    if (
      mongoError?.name === 'ValidationError' ||
      mongoError?.name === 'CastError'
    ) {
      throw new BadRequestException(
        'Dữ liệu danh mục không hợp lệ.',
      );
    }

    console.error('CATEGORY ADMIN ERROR:', error);

    throw new InternalServerErrorException(message);
  }

  // ==========================================================
  // 1. (GET) CATEGORY-LIST
  // ==========================================================

  async getCategoryList(
    accessToken: string,
    search?: string,
  ) {
    // ==========================================
    // 1. CHECK PERMISSION
    // ==========================================

    await this.checkPermission(
      accessToken,
      'category-list:read',
    );

    try {
      // ========================================
      // 2. BUILD FILTER
      // ========================================

      const keyword = search?.trim();

      const escapedKeyword = keyword?.replace(
        /[.*+?^${}()|[\]\\]/g,
        '\\$&',
      );

      const filter = escapedKeyword
        ? {
            $or: [
              {
                id: {
                  $regex: escapedKeyword,
                  $options: 'i',
                },
              },
              {
                name: {
                  $regex: escapedKeyword,
                  $options: 'i',
                },
              },
              {
                slug: {
                  $regex: escapedKeyword,
                  $options: 'i',
                },
              },
              {
                description: {
                  $regex: escapedKeyword,
                  $options: 'i',
                },
              },
            ],
          }
        : {};

      // ========================================
      // 3. GET CATEGORY LIST
      // ========================================

      const categories = await this.categoryModel
        .find(filter)
        .select({
          _id: 1,
          id: 1,
          name: 1,
          slug: 1,
          description: 1,
        })
        .sort({
          name: 1,
          id: 1,
        })
        .lean()
        .exec();

      // ========================================
      // 4. RETURN RESULT
      // ========================================

      return {
        success: true,
        message: 'Lấy danh sách danh mục thành công.',
        total: categories.length,
        data: categories,
      };
    } catch (error) {
      this.handleDatabaseError(
        error,
        'Không thể lấy danh sách danh mục.',
      );
    }
  }

  // ==========================================================
  // 2. (POST) CREATE CATEGORY
  // ==========================================================

  async createCategory(
    accessToken: string,
    payload: CreateCategoryPayload,
  ) {
    // ==========================================
    // 1. CHECK PERMISSION
    // ==========================================

    await this.checkPermission(
      accessToken,
      'category:create',
    );

    // ==========================================
    // 2. NORMALIZE INPUT
    // ==========================================

    const id = payload.id.trim();
    const name = payload.name.trim();
    const slug = payload.slug.trim();
    const description = payload.description.trim();

    this.validateCategoryId(id);

    if (!name || !slug || !description) {
      throw new BadRequestException(
        'Thông tin danh mục không được để trống.',
      );
    }

    try {
      // ========================================
      // 3. CHECK DUPLICATE CATEGORY
      // ========================================

      const [existingId, existingSlug] =
        await Promise.all([
          this.categoryModel.exists({ id }).exec(),

          this.categoryModel.exists({ slug }).exec(),
        ]);

      if (existingId) {
        throw new ConflictException(
          `ID danh mục '${id}' đã tồn tại.`,
        );
      }

      if (existingSlug) {
        throw new ConflictException(
          `Slug danh mục '${slug}' đã tồn tại.`,
        );
      }

      // ========================================
      // 4. CREATE CATEGORY
      // ========================================

      const category = await this.categoryModel.create({
        id,
        name,
        slug,
        description,
      });

      // ========================================
      // 5. RETURN RESULT
      // ========================================

      return {
        success: true,
        message: 'Thêm danh mục thành công.',
        data: category.toObject(),
      };
    } catch (error) {
      this.handleDatabaseError(
        error,
        'Không thể thêm danh mục.',
      );
    }
  }

  // ==========================================================
  // 3. (PATCH) UPDATE CATEGORY
  // ==========================================================

  async updateCategory(
    accessToken: string,
    id: string,
    payload: UpdateCategoryPayload,
  ) {
    // ==========================================
    // 1. CHECK PERMISSION
    // ==========================================

    await this.checkPermission(
      accessToken,
      'category:update',
    );

    this.validateCategoryId(id);

    // ==========================================
    // 2. BUILD UPDATE DATA
    // ==========================================

    const updateData: UpdateCategoryPayload = {};

    if (payload.name !== undefined) {
      updateData.name = payload.name.trim();
    }

    if (payload.slug !== undefined) {
      updateData.slug = payload.slug.trim();
    }

    if (payload.description !== undefined) {
      updateData.description =
        payload.description.trim();
    }

    if (Object.keys(updateData).length === 0) {
      throw new BadRequestException(
        'Không có thông tin cần cập nhật.',
      );
    }

    try {
      // ========================================
      // 3. CHECK CATEGORY EXIST
      // ========================================

      const existingCategory = await this.categoryModel
        .findOne({ id })
        .lean()
        .exec();

      if (!existingCategory) {
        throw new NotFoundException(
          `Không tìm thấy danh mục có ID '${id}'.`,
        );
      }

      // ========================================
      // 4. CHECK SLUG
      // ========================================

      if (
        updateData.slug !== undefined &&
        updateData.slug !== existingCategory.slug
      ) {
        // Các slug đang được sử dụng trực tiếp
        // trong logic Customer Product Service.

        const protectedSlugs = [
          'dien-thoai-di-dong',
          'may-tinh-xach-tay',
          'may-tinh-bang',
        ];

        if (
          protectedSlugs.includes(existingCategory.slug)
        ) {
          throw new ConflictException(
            'Không thể thay đổi slug của danh mục hệ thống.',
          );
        }

        const existingSlug = await this.categoryModel
          .exists({
            slug: updateData.slug,
            id: { $ne: id },
          })
          .exec();

        if (existingSlug) {
          throw new ConflictException(
            `Slug '${updateData.slug}' đã tồn tại.`,
          );
        }
      }

      // ========================================
      // 5. UPDATE CATEGORY
      // ========================================

      const updatedCategory = await this.categoryModel
        .findOneAndUpdate(
          { id },
          {
            $set: updateData,
          },
          {
            new: true,
            runValidators: true,
          },
        )
        .lean()
        .exec();

      if (!updatedCategory) {
        throw new NotFoundException(
          'Danh mục không còn tồn tại.',
        );
      }

      // ========================================
      // 6. RETURN RESULT
      // ========================================

      return {
        success: true,
        message: 'Cập nhật danh mục thành công.',
        data: updatedCategory,
      };
    } catch (error) {
      this.handleDatabaseError(
        error,
        'Không thể cập nhật danh mục.',
      );
    }
  }

  // ==========================================================
  // 4. (DELETE) DELETE CATEGORY
  // ==========================================================

  async deleteCategory(
    accessToken: string,
    id: string,
  ) {
    // ==========================================
    // 1. CHECK PERMISSION
    // ==========================================

    await this.checkPermission(
      accessToken,
      'category:delete',
    );

    this.validateCategoryId(id);

    try {
      // ========================================
      // 2. CHECK CATEGORY EXIST
      // ========================================

      const category = await this.categoryModel
        .findOne({ id })
        .lean()
        .exec();

      if (!category) {
        throw new NotFoundException(
          `Không tìm thấy danh mục có ID '${id}'.`,
        );
      }

      // ========================================
      // 3. CHECK RELATED PRODUCTS AND BRANDS
      // ========================================

      const [productCount, brandCount] =
        await Promise.all([
          this.productModel
            .countDocuments({
              categoryId: id,
            })
            .exec(),

          this.brandModel
            .countDocuments({
              categoryId: id,
            })
            .exec(),
        ]);

      if (productCount > 0 || brandCount > 0) {
        throw new ConflictException({
          message:
            'Không thể xóa danh mục đang được sử dụng.',
          productCount,
          brandCount,
        });
      }

      // ========================================
      // 4. DELETE CATEGORY
      // ========================================

      const deletedCategory = await this.categoryModel
        .findOneAndDelete({ id })
        .lean()
        .exec();

      if (!deletedCategory) {
        throw new NotFoundException(
          'Danh mục không còn tồn tại.',
        );
      }

      // ========================================
      // 5. RETURN RESULT
      // ========================================

      return {
        success: true,
        message: 'Xóa danh mục thành công.',
        deletedId: id,
        data: deletedCategory,
      };
    } catch (error) {
      this.handleDatabaseError(
        error,
        'Không thể xóa danh mục.',
      );
    }
  }
}