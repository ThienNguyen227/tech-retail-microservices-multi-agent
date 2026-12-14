import {
  Injectable,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';

import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';

import {
  Product,
  ProductDocument,
} from '../../../products/schemas/product.schema';

@Injectable()
export class GetProductVariantsService {
  constructor(
    @InjectModel(Product.name)
    private readonly productModel: Model<ProductDocument>,
  ) {}

  // 1. (GET) PRODUCT VARIANTS
  async getProductVariants(productNames: string[]) {

    // ==========================================
    // 1. VALIDATE PRODUCT NAMES
    // ==========================================
    if (
      !Array.isArray(productNames) ||
      productNames.length === 0
    ) {
      throw new BadRequestException(
        'Danh sách tên sản phẩm không được để trống',
      );
    }

    if (productNames.length > 20) {
      throw new BadRequestException(
        'Chỉ được tra cứu tối đa 20 sản phẩm mỗi lần',
      );
    }

    for (const name of productNames) {
      if (
        typeof name !== 'string' ||
        !name.trim() ||
        name.trim().length > 200
      ) {
        throw new BadRequestException(
          'Tên sản phẩm không hợp lệ',
        );
      }
    }

    // ==========================================
    // 2. NORMALIZE PRODUCT NAMES
    // ==========================================
    const collator = new Intl.Collator('en', {
      sensitivity: 'accent',
    });

    const uniqueNames: string[] = [];

    for (const name of productNames) {
      const normalizedName = name.trim();

      const exists = uniqueNames.some(
        (item) =>
          collator.compare(item, normalizedName) === 0,
      );

      if (!exists) {
        uniqueNames.push(normalizedName);
      }
    }

    // ==========================================
    // 3. QUERY PRODUCT VARIANTS
    // ==========================================
    const products = await this.productModel
      .find({
        name: {
          $in: uniqueNames,
        },
      })
      .collation({
        locale: 'en',
        strength: 2,
      })
      .select({
        _id: 1,
        name: 1,
        image: 1,

        'variants.sku': 1,
        'variants.slug': 1,
        'variants.storage': 1,
        'variants.ram': 1,
        'variants.ssd': 1,
        'variants.color': 1,
        'variants.price': 1,
        'variants.images': 1,
      })
      .lean()
      .exec();

    // ==========================================
    // 4. CHECK MATCHED PRODUCTS
    // ==========================================
    const notFoundProductNames: string[] = [];

    const matchedProducts: typeof products = [];

    for (const name of uniqueNames) {
      const matches = products.filter(
        (product) =>
          collator.compare(product.name, name) === 0,
      );

      if (matches.length === 0) {
        notFoundProductNames.push(name);
        continue;
      }

      if (matches.length > 1) {
        throw new ConflictException(
          `Có nhiều sản phẩm trùng tên: ${name}`,
        );
      }

      matchedProducts.push(matches[0]);
    }

    // ==========================================
    // 5. BUILD PRODUCT VARIANTS
    // ==========================================
    const result = matchedProducts.map((product) => ({
      productId: product._id.toString(),

      productName: product.name,

      variants: (product.variants ?? []).map((variant) => ({
        sku: variant.sku,

        variantSlug: variant.slug,

        // PHONE / TABLET
        ...(variant.storage
          ? { storage: variant.storage }
          : {}),

        // LAPTOP
        ...(variant.ram
          ? { ram: variant.ram }
          : {}),

        ...(variant.ssd
          ? { ssd: variant.ssd }
          : {}),

        // COMMON
        color: variant.color,

        price: variant.price,

        imageUrl:
          variant.images?.[0] ||
          product.image ||
          '',
      })),
    }));

    // ==========================================
    // 6. RETURN RESULT
    // ==========================================
    return {
      requestedCount: uniqueNames.length,
      foundCount: result.length,
      notFoundProductNames,
      products: result,
    };
  }
}