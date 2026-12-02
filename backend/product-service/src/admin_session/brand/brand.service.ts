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

import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import type { Express } from 'express';
import type {} from 'multer';

import {
  Brand,
  BrandDocument,
} from '../../products/schemas/brand.schema';

import {
  Category,
  CategoryDocument,
} from '../../products/schemas/category.schema';

import {
  Product,
  ProductDocument,
} from '../../products/schemas/product.schema';

// ============================================================
// 1. TYPES
// ============================================================

type CreateBrandPayload = {
  id: string;
  name: string;
  slug: string;
  image: string;
  categoryId: string[];
};

type UpdateBrandPayload = {
  name?: string;
  slug?: string;
  image?: string;
  categoryId?: string[];
};

// ============================================================
// 2. SERVICE
// ============================================================

@Injectable()
export class BrandAdminService {
  constructor(
    @InjectModel(Brand.name)
    private readonly brandModel: Model<BrandDocument>,

    @InjectModel(Category.name)
    private readonly categoryModel: Model<CategoryDocument>,

    @InjectModel(Product.name)
    private readonly productModel: Model<ProductDocument>,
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
  // COMMON - VALIDATE BRAND ID
  // ==========================================================

  private validateBrandId(id: string): void {
    if (
      typeof id !== 'string' ||
      !/^[1-9]\d*$/.test(id) ||
      id.length > 30
    ) {
      throw new BadRequestException(
        'ID thương hiệu không hợp lệ.',
      );
    }
  }

  // ==========================================================
  // COMMON - VALIDATE CATEGORIES
  // ==========================================================

  private async validateCategories(
    categoryIds: string[],
  ): Promise<void> {
    if (!Array.isArray(categoryIds) || categoryIds.length === 0) {
      throw new BadRequestException(
        'Thương hiệu phải thuộc ít nhất một danh mục.',
      );
    }

    if (new Set(categoryIds).size !== categoryIds.length) {
      throw new BadRequestException(
        'Danh mục không được trùng lặp.',
      );
    }

    // GET ALL SELECTED CATEGORIES
    const categories = await this.categoryModel
      .find({
        id: {
          $in: categoryIds,
        },
      })
      .select({
        _id: 0,
        id: 1,
      })
      .lean()
      .exec();

    const existingIds = new Set(
      categories.map((category) => category.id),
    );

    const invalidCategoryIds = categoryIds.filter(
      (id) => !existingIds.has(id),
    );

    if (invalidCategoryIds.length > 0) {
      throw new BadRequestException({
        message: 'Một số danh mục không tồn tại.',
        invalidCategoryIds,
      });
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
          'ID thương hiệu đã tồn tại.',
        );
      }

      if (mongoError.keyPattern?.slug) {
        throw new ConflictException(
          'Slug thương hiệu đã tồn tại.',
        );
      }

      throw new ConflictException(
        'Thông tin thương hiệu đã tồn tại.',
      );
    }

    // MONGOOSE VALIDATION ERROR
    if (
      mongoError?.name === 'ValidationError' ||
      mongoError?.name === 'CastError'
    ) {
      throw new BadRequestException(
        'Dữ liệu thương hiệu không hợp lệ.',
      );
    }

    console.error('BRAND ADMIN ERROR:', error);

    throw new InternalServerErrorException(message);
  }

  // ==========================================================
  // 1. (GET) BRAND-LIST
  // ==========================================================

  async getBrandList(
    accessToken: string,
    search?: string,
    categoryId?: string,
  ) {
    // ==========================================
    // 1. CHECK PERMISSION
    // ==========================================

    await this.checkPermission(
      accessToken,
      'brand-list:read',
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

      const filter = {
        ...(escapedKeyword && {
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
          ],
        }),

        ...(categoryId && {
          categoryId,
        }),
      };

      // ========================================
      // 3. GET BRAND LIST
      // ========================================

      const brands = await this.brandModel
        .find(filter)
        .select({
          _id: 1,
          id: 1,
          name: 1,
          slug: 1,
          image: 1,
          categoryId: 1,
        })
        .sort({
          name: 1,
          id: 1,
        })
        .lean()
        .exec();

      // ========================================
      // 4. GET ALL RELATED CATEGORY IDS
      // ========================================

      const categoryIds = [
        ...new Set(
          brands.flatMap((brand) => brand.categoryId),
        ),
      ];

      // ========================================
      // 5. GET CATEGORY INFORMATION
      // ========================================

      const categories = await this.categoryModel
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
        .exec();

      const categoryMap = new Map(
        categories.map((category) => [
          category.id,
          category,
        ]),
      );

      // ========================================
      // 6. FORMAT BRAND DATA
      // ========================================

      const data = brands.map((brand) => ({
        _id: String(brand._id),
        id: brand.id,
        name: brand.name,
        slug: brand.slug,
        image: brand.image,
        categoryId: brand.categoryId,

        categories: brand.categoryId.map((id) => {
          const category = categoryMap.get(id);

          return {
            id,
            name: category?.name ?? null,
            slug: category?.slug ?? null,
          };
        }),
      }));

      // ========================================
      // 7. RETURN RESULT
      // ========================================

      return {
        success: true,
        message: 'Lấy danh sách thương hiệu thành công.',
        total: data.length,
        data,
      };
    } catch (error) {
      this.handleDatabaseError(
        error,
        'Không thể lấy danh sách thương hiệu.',
      );
    }
  }

  // ==========================================================
  // 2. (POST) CREATE BRAND
  // ==========================================================

  async createBrand(
    accessToken: string,
    payload: CreateBrandPayload,
  ) {
    // ==========================================
    // 1. CHECK PERMISSION
    // ==========================================

    await this.checkPermission(
      accessToken,
      'brand:create',
    );

    // ==========================================
    // 2. NORMALIZE INPUT
    // ==========================================

    const id = payload.id.trim();
    const name = payload.name.trim();
    const slug = payload.slug.trim();
    const image = payload.image.trim();
    const categoryId = payload.categoryId;

    this.validateBrandId(id);

    if (!name || !slug || !image) {
      throw new BadRequestException(
        'Thông tin thương hiệu không được để trống.',
      );
    }

    try {
      // ========================================
      // 3. VALIDATE CATEGORIES
      // ========================================

      await this.validateCategories(categoryId);

      // ========================================
      // 4. CHECK DUPLICATE BRAND
      // ========================================

      const [existingId, existingSlug] =
        await Promise.all([
          this.brandModel.exists({ id }).exec(),

          this.brandModel.exists({ slug }).exec(),
        ]);

      if (existingId) {
        throw new ConflictException(
          `ID thương hiệu '${id}' đã tồn tại.`,
        );
      }

      if (existingSlug) {
        throw new ConflictException(
          `Slug thương hiệu '${slug}' đã tồn tại.`,
        );
      }

      // ========================================
      // 5. CREATE BRAND
      // ========================================

      const brand = await this.brandModel.create({
        id,
        name,
        slug,
        image,
        categoryId,
      });

      // ========================================
      // 6. RETURN RESULT
      // ========================================

      return {
        success: true,
        message: 'Thêm thương hiệu thành công.',
        data: brand.toObject(),
      };
    } catch (error) {
      this.handleDatabaseError(
        error,
        'Không thể thêm thương hiệu.',
      );
    }
  }

  // ==========================================================
  // 3. (PATCH) UPDATE BRAND
  // ==========================================================

  async updateBrand(
    accessToken: string,
    id: string,
    payload: UpdateBrandPayload,
  ) {
    // ==========================================
    // 1. CHECK PERMISSION
    // ==========================================

    await this.checkPermission(
      accessToken,
      'brand:update',
    );

    this.validateBrandId(id);

    // ==========================================
    // 2. BUILD UPDATE DATA
    // ==========================================

    const updateData: UpdateBrandPayload = {};

    if (payload.name !== undefined) {
      updateData.name = payload.name.trim();
    }

    if (payload.slug !== undefined) {
      updateData.slug = payload.slug.trim();
    }

    if (payload.image !== undefined) {
      updateData.image = payload.image.trim();
    }

    if (payload.categoryId !== undefined) {
      updateData.categoryId = payload.categoryId;
    }

    if (Object.keys(updateData).length === 0) {
      throw new BadRequestException(
        'Không có thông tin cần cập nhật.',
      );
    }

    try {
      // ========================================
      // 3. CHECK BRAND EXIST
      // ========================================

      const existingBrand = await this.brandModel
        .findOne({ id })
        .lean()
        .exec();

      if (!existingBrand) {
        throw new NotFoundException(
          `Không tìm thấy thương hiệu có ID '${id}'.`,
        );
      }

      // ========================================
      // 4. CHECK DUPLICATE SLUG
      // ========================================

      if (
        updateData.slug !== undefined &&
        updateData.slug !== existingBrand.slug
      ) {
        const existingSlug = await this.brandModel
          .exists({
            slug: updateData.slug,
            id: {
              $ne: id,
            },
          })
          .exec();

        if (existingSlug) {
          throw new ConflictException(
            `Slug '${updateData.slug}' đã tồn tại.`,
          );
        }
      }

      // ========================================
      // 5. VALIDATE UPDATED CATEGORIES
      // ========================================

      if (updateData.categoryId !== undefined) {
        const newCategoryIds = updateData.categoryId;

        await this.validateCategories(newCategoryIds);

        // Các danh mục bị bỏ khỏi thương hiệu.
        const removedCategoryIds =
          existingBrand.categoryId.filter(
            (categoryId) =>
              !newCategoryIds.includes(categoryId),
          );

        if (removedCategoryIds.length > 0) {
          const productCount = await this.productModel
            .countDocuments({
              brandId: id,
              categoryId: {
                $in: removedCategoryIds,
              },
            })
            .exec();

          if (productCount > 0) {
            throw new ConflictException({
              message:
                'Không thể bỏ danh mục vì thương hiệu vẫn còn sản phẩm thuộc danh mục đó.',
              productCount,
              removedCategoryIds,
            });
          }
        }
      }

      // ========================================
      // 6. UPDATE BRAND
      // ========================================

      const updatedBrand = await this.brandModel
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

      if (!updatedBrand) {
        throw new NotFoundException(
          'Thương hiệu không còn tồn tại.',
        );
      }

      // ========================================
      // 7. RETURN RESULT
      // ========================================

      return {
        success: true,
        message: 'Cập nhật thương hiệu thành công.',
        data: updatedBrand,
      };
    } catch (error) {
      this.handleDatabaseError(
        error,
        'Không thể cập nhật thương hiệu.',
      );
    }
  }

  // ==========================================================
  // 4. (DELETE) DELETE BRAND
  // ==========================================================

  async deleteBrand(
    accessToken: string,
    id: string,
  ) {
    // ==========================================
    // 1. CHECK PERMISSION
    // ==========================================

    await this.checkPermission(
      accessToken,
      'brand:delete',
    );

    this.validateBrandId(id);

    try {
      // ========================================
      // 2. CHECK BRAND EXIST
      // ========================================

      const brand = await this.brandModel
        .findOne({ id })
        .lean()
        .exec();

      if (!brand) {
        throw new NotFoundException(
          `Không tìm thấy thương hiệu có ID '${id}'.`,
        );
      }

      // ========================================
      // 3. CHECK RELATED PRODUCTS
      // ========================================

      const productCount = await this.productModel
        .countDocuments({
          brandId: id,
        })
        .exec();

      if (productCount > 0) {
        throw new ConflictException({
          message:
            'Không thể xóa thương hiệu đang có sản phẩm liên kết.',
          productCount,
        });
      }

      // ========================================
      // 4. DELETE BRAND
      // ========================================

      const deletedBrand = await this.brandModel
        .findOneAndDelete({ id })
        .lean()
        .exec();

      if (!deletedBrand) {
        throw new NotFoundException(
          'Thương hiệu không còn tồn tại.',
        );
      }

      // ========================================
      // 5. RETURN RESULT
      // ========================================

      return {
        success: true,
        message: 'Xóa thương hiệu thành công.',
        deletedId: id,
        data: deletedBrand,
      };
    } catch (error) {
      this.handleDatabaseError(
        error,
        'Không thể xóa thương hiệu.',
      );
    }
  }

  // ==========================================================
  // 5. (POST) UPLOAD BRAND IMAGE
  // ==========================================================

  async uploadBrandImage(
    accessToken: string,
    file: Express.Multer.File,
    mode: string,
  ) {
    // ==========================================
    // 1. CHECK PERMISSION
    // ==========================================

    if (mode !== 'create' && mode !== 'update') {
      throw new BadRequestException(
        'Chế độ upload không hợp lệ.',
      );
    }

    await this.checkPermission(
      accessToken,
      mode === 'create' ? 'brand:create' : 'brand:update',
    );

    // ==========================================
    // 2. VALIDATE FILE
    // ==========================================

    if (!file || !file.buffer?.length) {
      throw new BadRequestException(
        'Vui lòng chọn hình ảnh thương hiệu.',
      );
    }

    const allowedMimeTypes = [
      'image/jpeg',
      'image/png',
      'image/webp',
    ];

    if (!allowedMimeTypes.includes(file.mimetype)) {
      throw new BadRequestException(
        'Chỉ hỗ trợ ảnh JPG, PNG và WebP.',
      );
    }

    const maxFileSize = 5 * 1024 * 1024;

    if (file.size > maxFileSize) {
      throw new BadRequestException(
        'Dung lượng hình ảnh không được vượt quá 5 MB.',
      );
    }

    // ==========================================
    // 3. VALIDATE ACTUAL FILE SIGNATURE
    // ==========================================

    const buffer = file.buffer;

    const isJpeg =
      buffer.subarray(0, 3).equals(
        Buffer.from([0xff, 0xd8, 0xff]),
      );

    const isPng =
      buffer.subarray(0, 8).equals(
        Buffer.from([
          0x89, 0x50, 0x4e, 0x47,
          0x0d, 0x0a, 0x1a, 0x0a,
        ]),
      );

    const isWebp =
      buffer.toString('ascii', 0, 4) === 'RIFF' &&
      buffer.toString('ascii', 8, 12) === 'WEBP';

    if (!isJpeg && !isPng && !isWebp) {
      throw new BadRequestException(
        'Nội dung file không phải hình ảnh hợp lệ.',
      );
    }

    // ==========================================
    // 4. PROCESS IMAGE
    // ==========================================

    let processedImage: Buffer;

    try {
      const image = sharp(buffer, {
        limitInputPixels: 16_000_000,
        failOn: 'error',
      });

      const metadata = await image.metadata();

      if (
        !metadata.format ||
        !['jpeg', 'png', 'webp'].includes(metadata.format) ||
        (metadata.pages ?? 1) > 1
      ) {
        throw new Error('Unsupported image format');
      }

      processedImage = await image
        .rotate()
        .resize({
          width: 512,
          height: 512,
          fit: 'inside',
          withoutEnlargement: true,
        })
        .webp({
          quality: 90,
        })
        .toBuffer();

    } catch {
      throw new BadRequestException(
        'Hình ảnh không hợp lệ hoặc không thể xử lý.',
      );
    }

    // ==========================================
    // 5. GENERATE FILE NAME
    // ==========================================

    const fileName = `${randomUUID()}.webp`;

    const uploadDirectory =
      process.env.BRAND_UPLOAD_DIR ||
      join(process.cwd(), 'uploads', 'brand');

    // ==========================================
    // 6. SAVE IMAGE
    // ==========================================

    try {
      await mkdir(uploadDirectory, {
        recursive: true,
      });

      await writeFile(
        join(uploadDirectory, fileName),
        processedImage,
        {
          flag: 'wx',
        },
      );

    } catch (error) {
      console.error(
        '[UPLOAD BRAND IMAGE ERROR]',
        error,
      );

      throw new InternalServerErrorException(
        'Không thể lưu hình ảnh thương hiệu.',
      );
    }

    // ==========================================
    // 7. RETURN RESULT
    // ==========================================

    return {
      success: true,
      message: 'Tải hình ảnh thương hiệu thành công.',
      data: {
        fileName,
        image: fileName,
        size: processedImage.length,
        mimeType: 'image/webp',
      },
    };
  }
}