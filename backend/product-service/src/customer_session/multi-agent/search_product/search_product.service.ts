import {
  Injectable,
  BadRequestException,
} from '@nestjs/common';

import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';

import {
  Product,
  ProductDocument,
} from '../../../products/schemas/product.schema';

import {
  Category,
  CategoryDocument,
} from '../../../products/schemas/category.schema';

import {
  Brand,
  BrandDocument,
} from '../../../products/schemas/brand.schema';


interface SearchProductParams {
  keyword?: string;
  brand?: string;
  category?: string;
  storage?: string;
  color?: string;
  min_price?: string;
  max_price?: string;
  limit?: string;
}


@Injectable()
export class SearchProductService {
  constructor(
    @InjectModel(Product.name)
    private readonly productModel: Model<ProductDocument>,

    @InjectModel(Category.name)
    private readonly categoryModel: Model<CategoryDocument>,

    @InjectModel(Brand.name)
    private readonly brandModel: Model<BrandDocument>,
  ) {}


  // ==================== 1. ESCAPE REGEX ====================
  private escapeRegex(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }


  // ==================== 2. CREATE REGEX ====================
  private createRegex(value: string): RegExp {
    return new RegExp(
      this.escapeRegex(value.trim()),
      'i',
    );
  }


  // ==================== 3. SEARCH PRODUCTS ====================
  async searchProducts(params: SearchProductParams) {

    const {
      keyword,
      brand,
      category,
      storage,
      color,
      min_price,
      max_price,
      limit,
    } = params;


    // 1. VALIDATE INPUT
    for (const [key, value] of Object.entries(params)) {
      if (
        value !== undefined &&
        (
          typeof value !== 'string' ||
          value.length > 200
        )
      ) {
        throw new BadRequestException(
          `Tham số ${key} không hợp lệ`,
        );
      }
    }


    // 2. VALIDATE PRICE
    const minPrice =
      min_price !== undefined
        ? Number(min_price)
        : undefined;

    const maxPrice =
      max_price !== undefined
        ? Number(max_price)
        : undefined;

    if (
      (min_price !== undefined && !min_price.trim()) ||
      (max_price !== undefined && !max_price.trim()) ||
      (minPrice !== undefined &&
        (!Number.isFinite(minPrice) || minPrice < 0)) ||
      (maxPrice !== undefined &&
        (!Number.isFinite(maxPrice) || maxPrice < 0))
    ) {
      throw new BadRequestException(
        'Khoảng giá không hợp lệ',
      );
    }

    if (
      minPrice !== undefined &&
      maxPrice !== undefined &&
      minPrice > maxPrice
    ) {
      throw new BadRequestException(
        'Giá tối thiểu không được lớn hơn giá tối đa',
      );
    }


    // 3. VALIDATE LIMIT
    const resultLimit =
      limit !== undefined ? Number(limit) : 10;

    if (
      !Number.isInteger(resultLimit) ||
      resultLimit < 1 ||
      resultLimit > 100
    ) {
      throw new BadRequestException(
        'limit phải là số nguyên từ 1 đến 100',
      );
    }


    // 4. BUILD PRODUCT FILTER
    const filter: Record<string, any> = {};


    // 5. SEARCH BY KEYWORD
    if (keyword?.trim()) {
      const keywordRegex = this.createRegex(keyword);

      filter.$or = [
        { name: keywordRegex },
        { slug: keywordRegex },
        { 'variants.sku': keywordRegex },
      ];
    }


    // 6. SEARCH BY BRAND
    if (brand?.trim()) {
      const brands = await this.brandModel
        .find({
          name: this.createRegex(brand),
        })
        .lean()
        .exec();

      if (brands.length === 0) {
        return {
          total: 0,
          products: [],
        };
      }

      const brandIds = brands.map((item: any) =>
        String(item.id ?? item._id),
      );

      filter.brandId = {
        $in: brandIds,
      };
    }


    // 7. SEARCH BY CATEGORY
    if (category?.trim()) {
      const categories = await this.categoryModel
        .find({
          name: this.createRegex(category),
        })
        .lean()
        .exec();

      if (categories.length === 0) {
        return {
          total: 0,
          products: [],
        };
      }

      const categoryIds = categories.map((item: any) =>
        String(item.id ?? item._id),
      );

      filter.categoryId = {
        $in: categoryIds,
      };
    }


    // 8. BUILD VARIANT FILTER
    const variantFilter: Record<string, any> = {};

    const storageRegex = storage?.trim()
      ? this.createRegex(storage)
      : undefined;

    const colorRegex = color?.trim()
      ? this.createRegex(color)
      : undefined;


    // 8.1. FILTER BY STORAGE
    if (storageRegex) {
      variantFilter.storage = storageRegex;
    }


    // 8.2. FILTER BY COLOR
    if (colorRegex) {
      variantFilter.color = colorRegex;
    }


    // 8.3. FILTER BY PRICE
    if (
      minPrice !== undefined ||
      maxPrice !== undefined
    ) {
      variantFilter.price = {};

      if (minPrice !== undefined) {
        variantFilter.price.$gte = minPrice;
      }

      if (maxPrice !== undefined) {
        variantFilter.price.$lte = maxPrice;
      }
    }


    // 8.4. APPLY VARIANT FILTER
    if (Object.keys(variantFilter).length > 0) {
      filter.variants = {
        $elemMatch: variantFilter,
      };
    }


    // 9. QUERY PRODUCTS
    const products = await this.productModel
      .find(filter)
      .select({
        _id: 0,
        name: 1,
        slug: 1,
        brandId: 1,
        categoryId: 1,
        screenTech: 1,
        screenSize: 1,
        'variants.sku': 1,
        'variants.storage': 1,
        'variants.color': 1,
        'variants.price': 1,
      })
      .limit(resultLimit)
      .lean()
      .exec();


    // 10. FILTER MATCHING VARIANTS
    const result = products.map((product: any) => {

      const variants = (product.variants ?? [])
        .filter((variant: any) => {

          if (
            storageRegex &&
            !storageRegex.test(variant.storage ?? '')
          ) {
            return false;
          }

          if (
            colorRegex &&
            !colorRegex.test(variant.color ?? '')
          ) {
            return false;
          }

          if (
            (minPrice !== undefined ||
              maxPrice !== undefined) &&
            (
              typeof variant.price !== 'number' ||
              !Number.isFinite(variant.price)
            )
          ) {
            return false;
          }

          if (
            minPrice !== undefined &&
            variant.price < minPrice
          ) {
            return false;
          }

          if (
            maxPrice !== undefined &&
            variant.price > maxPrice
          ) {
            return false;
          }

          return true;
        })
        .map((variant: any) => ({
          sku: variant.sku,
          storage: variant.storage,
          color: variant.color,
          price: variant.price,
        }));

      return {
        name: product.name,
        slug: product.slug,
        brandId: product.brandId,
        categoryId: product.categoryId,
        screenTech: product.screenTech,
        screenSize: product.screenSize,
        variants,
      };
    });


    // 11. RETURN RESPONSE
    return {
      total: result.length,
      products: result,
    };
  }
}