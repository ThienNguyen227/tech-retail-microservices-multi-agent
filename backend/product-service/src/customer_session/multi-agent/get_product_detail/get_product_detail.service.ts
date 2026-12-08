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
export class GetProductDetailService {
  constructor(
    @InjectModel(Product.name)
    private readonly productModel: Model<ProductDocument>,
  ) {}

  // 1. Escape các ký tự đặc biệt trong Regex
  private escapeRegex(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  // 2. Các tiêu chí chung
  private readonly commonCriteria = [
    'all',
    'variants',
  ];

  // 3. Các tiêu chí riêng theo danh mục sản phẩm
  private readonly categoryCriteria: Record<string, string[]> = {
    // Điện thoại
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

    // Laptop
    '2': [
      'processor',
      'graphics',
      'memoryAndStorage',
      'display',
      'connectivityAndExpansion',
      'dimensionsAndBattery',
    ],

    // Tablet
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

  // 4. Lấy thông tin chi tiết sản phẩm
  async getProductDetail(
    productName: string,
    criteria?: string[],
  ) {
    // Kiểm tra tên sản phẩm
    if (
      typeof productName !== 'string' ||
      !productName.trim()
    ) {
      throw new BadRequestException(
        'Tên sản phẩm không được để trống',
      );
    }

    if (productName.trim().length > 200) {
      throw new BadRequestException(
        'Tên sản phẩm quá dài',
      );
    }

    // Truy vấn sản phẩm theo tên
    const products = await this.productModel
      .find({
        name: {
          $regex: `^${this.escapeRegex(productName.trim())}$`,
          $options: 'i',
        },
      })
      .collation({
        locale: 'en',
        strength: 2,
      })
      .limit(3)
      .lean()
      .exec();

    // Kiểm tra sản phẩm tồn tại
    if (products.length === 0) {
      throw new NotFoundException(
        `Không tìm thấy sản phẩm: ${productName}`,
      );
    }

    // Kiểm tra trùng tên sản phẩm
    if (products.length > 1) {
      throw new ConflictException(
        `Có nhiều sản phẩm trùng tên: ${productName}`,
      );
    }

    const product = products[0];

    // Xác định danh mục sản phẩm
    const categoryId = String(product.categoryId);

    // Danh sách tiêu chí hợp lệ
    const allowedCriteria = [
      ...this.commonCriteria,
      ...(this.categoryCriteria[categoryId] ?? []),
    ];

    // Chuẩn hóa criteria và loại bỏ trùng lặp
    const uniqueCriteria = [...new Set(criteria ?? [])];

    // Kiểm tra tiêu chí không hợp lệ
    const invalidCriteria = uniqueCriteria.filter(
      (field) => !allowedCriteria.includes(field),
    );

    if (invalidCriteria.length > 0) {
      throw new BadRequestException({
        message: 'Có tiêu chí không hợp lệ',
        invalidCriteria,
        allowedCriteria,
      });
    }

    // Không truyền criteria hoặc truyền all
    // thì trả về toàn bộ sản phẩm
    if (
      uniqueCriteria.length === 0 ||
      uniqueCriteria.includes('all')
    ) {
      return product;
    }

    // Chỉ trả về những thông tin được yêu cầu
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
  }
}