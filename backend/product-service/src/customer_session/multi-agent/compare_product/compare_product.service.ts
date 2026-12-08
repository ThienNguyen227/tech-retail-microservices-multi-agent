import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';

import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';

import {
  Product,
  ProductDocument,
} from '../../../products/schemas/product.schema';

@Injectable()
export class CompareProductService {
  constructor(
    @InjectModel(Product.name)
    private readonly productModel: Model<ProductDocument>,
  ) {}

  // 1. ESCAPE REGEX
  private escapeRegex(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  // 2. COMMON CRITERIA
  private readonly commonCriteria = [
    'all',
    'variants',
  ];

  // 3. CATEGORY CRITERIA
  private readonly categoryCriteria: Record<string, string[]> = {
    // PHONE
    '1': [
      'screenTech',
      'screenSize',
      'specifications',
      'performanceAndStorage',
      'cameraAndScreen',
      'batteryAndCharge',
      'utilities',
      'connectivity',
      'designAndMaterials',
    ],

    // LAPTOP
    '2': [
      'processor',
      'graphics',
      'memoryAndStorage',
      'display',
      'connectivityAndExpansion',
      'dimensionsAndBattery',
    ],

    // TABLET
    '3': [
      'screenTech',
      'screenSize',
      'screen',
      'operatingSystemAndCpu',
      'memoryAndStorage',
      'rearCamera',
      'frontCamera',
      'connectivity',
      'utilities',
      'batteryAndCharge',
      'designAndMaterials',
    ],
  };

  // ==================== COMPARE PRODUCTS ====================
  async compareProducts(
    products: string[],
    criteria?: string[],
  ) {
    // 1. VALIDATE PRODUCT QUANTITY
    if (
      !Array.isArray(products) ||
      products.length < 2 ||
      products.length > 5
    ) {
      throw new BadRequestException(
        'Số lượng sản phẩm cần so sánh phải từ 2 đến 5',
      );
    }

    // 2. NORMALIZE PRODUCT NAMES
    const normalizedProducts = products.map((name) =>
      typeof name === 'string' ? name.trim() : '',
    );

    if (
      normalizedProducts.some(
        (name) => !name || name.length > 200,
      )
    ) {
      throw new BadRequestException(
        'Tên sản phẩm phải từ 1 đến 200 ký tự',
      );
    }

    // 3. CHECK DUPLICATE PRODUCT NAMES
    const uniqueNames = new Set(
      normalizedProducts.map((name) =>
        name.toLowerCase(),
      ),
    );

    if (uniqueNames.size !== normalizedProducts.length) {
      throw new BadRequestException(
        'Danh sách không được chứa sản phẩm trùng tên',
      );
    }

    // 4. QUERY PRODUCTS
    const queryResults = await Promise.all(
      normalizedProducts.map((name) =>
        this.productModel
          .find({
            name: {
              $regex: `^${this.escapeRegex(name)}$`,
              $options: 'i',
            },
          })
          .collation({
            locale: 'en',
            strength: 2,
          })
          .limit(2)
          .lean()
          .exec(),
      ),
    );

    // 5. CHECK MISSING PRODUCTS
    const missingProducts = normalizedProducts.filter(
      (_, index) => queryResults[index].length === 0,
    );

    if (missingProducts.length > 0) {
      throw new NotFoundException({
        message: 'Không tìm thấy sản phẩm',
        missingProducts,
      });
    }

    // 6. CHECK AMBIGUOUS PRODUCTS
    const ambiguousProducts = normalizedProducts.filter(
      (_, index) => queryResults[index].length > 1,
    );

    if (ambiguousProducts.length > 0) {
      throw new ConflictException({
        message: 'Có nhiều sản phẩm trùng tên',
        ambiguousProducts,
      });
    }

    // 7. GET PRODUCTS
    const foundProducts = queryResults.map(
      (result) => result[0],
    );

    // Kiểm tra nhiều tên đầu vào có trỏ đến cùng document không
    const uniqueProductIds = new Set(
      foundProducts.map((product) => String(product._id)),
    );

    if (uniqueProductIds.size !== foundProducts.length) {
      throw new BadRequestException(
        'Không được so sánh một sản phẩm với chính nó',
      );
    }

    // 8. CHECK PRODUCT CATEGORY
    const categoryId = String(
      foundProducts[0].categoryId,
    );

    const isSameCategory = foundProducts.every(
      (product) =>
        String(product.categoryId) === categoryId,
    );

    if (!isSameCategory) {
      throw new BadRequestException(
        'Chỉ được so sánh các sản phẩm cùng danh mục',
      );
    }

    // 9. CHECK SUPPORTED CATEGORY
    if (!['1', '2', '3'].includes(categoryId)) {
      throw new BadRequestException(
        'Danh mục sản phẩm chưa được hỗ trợ so sánh',
      );
    }

    // 10. GET ALLOWED CRITERIA
    const allowedCriteria = [
      ...this.commonCriteria,
      ...this.categoryCriteria[categoryId],
    ];

    // 11. NORMALIZE CRITERIA
    const uniqueCriteria = [
      ...new Set(criteria ?? []),
    ];

    // 12. VALIDATE CRITERIA
    const invalidCriteria = uniqueCriteria.filter(
      (field) => !allowedCriteria.includes(field),
    );

    if (invalidCriteria.length > 0) {
      throw new BadRequestException({
        message: 'Có tiêu chí so sánh không hợp lệ',
        invalidCriteria,
        allowedCriteria,
      });
    }

    // 13. RETURN ALL PRODUCT INFORMATION
    if (
      uniqueCriteria.length === 0 ||
      uniqueCriteria.includes('all')
    ) {
      return {
        count: foundProducts.length,
        data: foundProducts,
      };
    }

    // 14. FILTER PRODUCT INFORMATION
    const data = foundProducts.map((product) => {
      const productData = product as unknown as Record<
        string,
        unknown
      >;

      const result: Record<string, unknown> = {
        _id: product._id,
        name: product.name,
        categoryId: product.categoryId,
      };

      for (const field of uniqueCriteria) {
        result[field] = productData[field];
      }

      return result;
    });

    // 15. RETURN RESPONSE
    return {
      count: data.length,
      data,
    };
  }
}