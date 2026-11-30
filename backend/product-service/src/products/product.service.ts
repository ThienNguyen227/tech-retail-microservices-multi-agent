import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Product, ProductDocument } from './schemas/product.schema';
import { Category, CategoryDocument } from './schemas/category.schema';
import { Brand, BrandDocument } from './schemas/brand.schema';
import { RedisService } from '../redis/redis.service';

@Injectable()
export class ProductService {
  constructor
  (
    @InjectModel(Product.name) 
    private readonly productModel: Model<ProductDocument>,

    @InjectModel(Category.name)
    private readonly categoryModel: Model<CategoryDocument>,

    @InjectModel(Brand.name)
    private readonly brandModel: Model<BrandDocument>,

    private readonly redisService: RedisService,
  ) {}

  // // 1. GET -> product list by category slug 
  // async getProductListByCategorySlug(categorySlug: string, brandSlug?: string): Promise<{ category: Category; products: Product[] }> {
  //   const category = await this.categoryModel.findOne({ slug: categorySlug }).lean().exec();

  //   if (!category) {
  //     throw new NotFoundException(
  //       `Không tìm thấy danh mục có slug '${categorySlug}'`,
  //     );
  //   }

  //   const filter: any = {categoryId: category.id};

  //   // Nếu có brand thì lọc thêm brand
  //   if (brandSlug) {
  //     const brand = await this.brandModel.findOne({slug: brandSlug, categoryId: category.id}).lean().exec();

  //     if (!brand) {
  //       throw new NotFoundException(
  //         `Không tìm thấy thương hiệu có slug '${brandSlug}'`,
  //       );
  //     }

  //     filter.brandId = brand.id;
  //   }

  //   const products = await this.productModel.find(filter).lean().exec();

  //   return {
  //     category,
  //     products,
  //   };
  // }
  // 1. GET -> product list by category slug
  async getProductListByCategorySlug(
    categorySlug: string,
    brandSlug?: string,
  ): Promise<{ category: Category; products: Product[] }> {

    const cacheKey = `product:list:${categorySlug}`;
    const TTL = 300; // 5 phút

    type ProductListCache = {
      category: Category;
      products: Product[];
      brands: {
        id: Product['brandId'];
        slug: string;
      }[];
    };

    let data: ProductListCache | null = null;

    // 1. GET DATA FROM REDIS
    try {
      const cachedData = await this.redisService.get(cacheKey);

      if (cachedData !== null) {
        data = JSON.parse(cachedData);

        console.log(`[CACHE HIT] ${cacheKey}`);
      }
    } catch {
      console.warn(`[REDIS UNAVAILABLE] ${cacheKey}`);
    }

    // 2. CACHE MISS -> QUERY MONGODB
    if (!data) {
      console.log(`[CACHE MISS] ${cacheKey}`);

      const category = await this.categoryModel
        .findOne({ slug: categorySlug })
        .lean()
        .exec();

      if (!category) {
        throw new NotFoundException(
          `Không tìm thấy danh mục có slug '${categorySlug}'`,
        );
      }

      // Lấy toàn bộ sản phẩm và thương hiệu thuộc danh mục
      const [products, brands] = await Promise.all([
        this.productModel
          .find({ categoryId: category.id })
          .select({
            _id: 0,
            image: 1,
            name: 1,
            slug: 1,
            brandId: 1,
            categoryId: 1,
            screenTech: 1,
            screenSize: 1,
            variants: 1,
          })
          .lean()
          .exec(),

        this.brandModel
          .find({ categoryId: category.id })
          .select('id slug -_id')
          .lean()
          .exec(),
      ]);

      data = {
        category,
        products,
        brands,
      };

      // 3. SAVE DATA TO REDIS
      try {
        await this.redisService.set(
          cacheKey,
          JSON.stringify(data),
          TTL,
        );

        console.log(`[CACHE SET] ${cacheKey}`);
      } catch {
        console.warn(`[CACHE SET FAILED] ${cacheKey}`);
      }
    }

    // 4. FILTER BY BRAND
    if (brandSlug) {
      const brand = data.brands.find(
        (brand) => brand.slug === brandSlug,
      );

      if (!brand) {
        throw new NotFoundException(
          `Không tìm thấy thương hiệu có slug '${brandSlug}'`,
        );
      }

      return {
        category: data.category,
        products: data.products.filter(
          (product) => product.brandId === brand.id,
        ),
      };
    }

    // 5. RETURN ALL PRODUCTS BY CATEGORY
    return {
      category: data.category,
      products: data.products,
    };
  }

  // 2. GET -> brand list by category slug
  async getBrandListByCategorySlug(slug: string): Promise<{brands: Brand[];}>
  {
    const category = await this.categoryModel.findOne({ slug }).lean().exec();

    if (!category) {
      throw new NotFoundException(`Không tìm thấy danh mục có slug '${slug}'`);
    }
    const brands = await this.brandModel.find({ categoryId: category.id }).lean().exec(); 

    return {
      brands,
    };
  }

  // 3. GET -> product detail 
  async getProductDetailBySlug(slug: string): Promise<{product: Product, category: Category;}> {
    const product = await this.productModel.findOne({'variants.slug': slug}).lean().exec();

    if (!product) {
      throw new NotFoundException(`Không tìm thấy sản phẩm với slug '${slug}'`);
    }

    const category = await this.categoryModel.findOne({ id: product.categoryId }).lean().exec();

    if (!category) {
      throw new NotFoundException(
        `Không tìm thấy danh mục của sản phẩm`,
      );
    }

    return { 
      product,
      category,
    }
  }

  // 4. POST -> compare phones
  async comparePhones(ids: string[]) {
    // ----------------------------------------------------------
    // 1. VALIDATE INPUT
    // ----------------------------------------------------------

    if (!Array.isArray(ids)) {
      throw new BadRequestException(
        'Danh sách ID sản phẩm không hợp lệ',
      );
    }

    if (ids.length < 2 || ids.length > 3) {
      throw new BadRequestException(
        'Chỉ được so sánh từ 2 đến 3 điện thoại',
      );
    }

    // ----------------------------------------------------------
    // 2. VALIDATE MONGODB OBJECT ID
    // ----------------------------------------------------------

    const normalizedIds = ids.map((id) => {
      if (
        typeof id !== 'string' ||
        !Types.ObjectId.isValid(id.trim())
      ) {
        throw new BadRequestException(
          `Product ID '${id}' không hợp lệ`,
        );
      }

      return id.trim().toLowerCase();
    });

    // ----------------------------------------------------------
    // 3. CHECK DUPLICATE IDS
    // ----------------------------------------------------------

    if (
      new Set(normalizedIds).size !== normalizedIds.length
    ) {
      throw new BadRequestException(
        'Không thể so sánh cùng một sản phẩm nhiều lần',
      );
    }

    // ----------------------------------------------------------
    // 4. FIND PHONE CATEGORY
    // ----------------------------------------------------------

    const phoneCategory = await this.categoryModel
      .findOne({
        slug: 'dien-thoai-di-dong',
      })
      .lean()
      .exec();

    if (!phoneCategory) {
      throw new NotFoundException(
        'Không tìm thấy danh mục điện thoại di động',
      );
    }

    // ----------------------------------------------------------
    // 5. FIND PRODUCTS FROM MONGODB
    // ----------------------------------------------------------

    const objectIds = normalizedIds.map(
      (id) => new Types.ObjectId(id),
    );

    const products = await this.productModel
      .find({
        _id: {
          $in: objectIds,
        },
      })
      .lean()
      .exec();

    // ----------------------------------------------------------
    // 6. CHECK PRODUCTS EXIST
    // ----------------------------------------------------------

    if (products.length !== normalizedIds.length) {
      throw new NotFoundException(
        'Một hoặc nhiều sản phẩm không tồn tại',
      );
    }

    // ----------------------------------------------------------
    // 7. CHECK PHONE CATEGORY
    // ----------------------------------------------------------

    const phoneCategoryId = String(phoneCategory.id);

    for (const product of products) {
      if (String(product.categoryId) !== phoneCategoryId) {
        throw new BadRequestException(
          `Sản phẩm '${product.name}' không thuộc danh mục điện thoại`,
        );
      }
    }

    // ----------------------------------------------------------
    // 8. SORT PRODUCTS BY REQUESTED IDS
    // ----------------------------------------------------------

    const productMap = new Map(
      products.map(
        (product) => [
          String(product._id).toLowerCase(),
          product,
        ] as const,
      ),
    );

    const orderedProducts = normalizedIds.map((id) => {
      const product = productMap.get(id);

      if (!product) {
        throw new NotFoundException(
          `Không tìm thấy sản phẩm có ID '${id}'`,
        );
      }

      return product;
    });

    // ----------------------------------------------------------
    // 9. RETURN ALL PRODUCT DATA
    // ----------------------------------------------------------

    return {
      message: 'So sánh điện thoại thành công',
      count: orderedProducts.length,
      products: orderedProducts,
    };
  }

  // 5. POST - campare laptops
  async compareLaptops(ids: string[]) {
    // ----------------------------------------------------------
    // 1. VALIDATE INPUT
    // ----------------------------------------------------------

    if (!Array.isArray(ids)) {
      throw new BadRequestException(
        'Danh sách ID sản phẩm không hợp lệ',
      );
    }

    if (ids.length < 2 || ids.length > 3) {
      throw new BadRequestException(
        'Chỉ được so sánh từ 2 đến 3 laptop',
      );
    }

    // ----------------------------------------------------------
    // 2. VALIDATE MONGODB OBJECT ID
    // ----------------------------------------------------------

    const normalizedIds = ids.map((id) => {
      if (
        typeof id !== 'string' ||
        !Types.ObjectId.isValid(id.trim())
      ) {
        throw new BadRequestException(
          `Product ID '${id}' không hợp lệ`,
        );
      }

      return id.trim().toLowerCase();
    });

    // ----------------------------------------------------------
    // 3. CHECK DUPLICATE IDS
    // ----------------------------------------------------------

    if (
      new Set(normalizedIds).size !== normalizedIds.length
    ) {
      throw new BadRequestException(
        'Không thể so sánh cùng một sản phẩm nhiều lần',
      );
    }

    // ----------------------------------------------------------
    // 4. FIND LAPTOP CATEGORY
    // ----------------------------------------------------------

    const laptopCategory = await this.categoryModel
      .findOne({
        slug: 'may-tinh-xach-tay',
      })
      .lean()
      .exec();

    if (!laptopCategory) {
      throw new NotFoundException(
        'Không tìm thấy danh mục máy tính xách tay',
      );
    }

    // ----------------------------------------------------------
    // 5. FIND PRODUCTS FROM MONGODB
    // ----------------------------------------------------------

    const objectIds = normalizedIds.map(
      (id) => new Types.ObjectId(id),
    );

    const products = await this.productModel
      .find({
        _id: {
          $in: objectIds,
        },
      })
      .lean()
      .exec();

    // ----------------------------------------------------------
    // 6. CHECK PRODUCTS EXIST
    // ----------------------------------------------------------

    if (products.length !== normalizedIds.length) {
      throw new NotFoundException(
        'Một hoặc nhiều sản phẩm không tồn tại',
      );
    }

    // ----------------------------------------------------------
    // 7. CHECK LAPTOP CATEGORY
    // ----------------------------------------------------------

    const laptopCategoryId = String(laptopCategory.id);

    for (const product of products) {
      if (String(product.categoryId) !== laptopCategoryId) {
        throw new BadRequestException(
          `Sản phẩm '${product.name}' không thuộc danh mục máy tính xách tay`,
        );
      }
    }

    // ----------------------------------------------------------
    // 8. SORT PRODUCTS BY REQUESTED IDS
    // ----------------------------------------------------------

    const productMap = new Map(
      products.map(
        (product) => [
          String(product._id).toLowerCase(),
          product,
        ] as const,
      ),
    );

    const orderedProducts = normalizedIds.map((id) => {
      const product = productMap.get(id);

      if (!product) {
        throw new NotFoundException(
          `Không tìm thấy sản phẩm có ID '${id}'`,
        );
      }

      return product;
    });

    // ----------------------------------------------------------
    // 9. RETURN ALL PRODUCT DATA
    // ----------------------------------------------------------

    return {
      message: 'So sánh laptop thành công',
      count: orderedProducts.length,
      products: orderedProducts,
    };
  }

  // 6. POST - compare tablets
  async compareTablets(ids: string[]) {
    // ----------------------------------------------------------
    // 1. VALIDATE INPUT
    // ----------------------------------------------------------

    if (!Array.isArray(ids)) {
      throw new BadRequestException(
        'Danh sách ID sản phẩm không hợp lệ',
      );
    }

    if (ids.length < 2 || ids.length > 3) {
      throw new BadRequestException(
        'Chỉ được so sánh từ 2 đến 3 máy tính bảng',
      );
    }

    // ----------------------------------------------------------
    // 2. VALIDATE MONGODB OBJECT ID
    // ----------------------------------------------------------

    const normalizedIds = ids.map((id) => {
      if (
        typeof id !== 'string' ||
        !Types.ObjectId.isValid(id.trim())
      ) {
        throw new BadRequestException(
          `Product ID '${id}' không hợp lệ`,
        );
      }

      return id.trim().toLowerCase();
    });

    // ----------------------------------------------------------
    // 3. CHECK DUPLICATE IDS
    // ----------------------------------------------------------

    if (
      new Set(normalizedIds).size !== normalizedIds.length
    ) {
      throw new BadRequestException(
        'Không thể so sánh cùng một sản phẩm nhiều lần',
      );
    }

    // ----------------------------------------------------------
    // 4. FIND TABLET CATEGORY
    // ----------------------------------------------------------

    const tabletCategory = await this.categoryModel
      .findOne({
        slug: 'may-tinh-bang',
      })
      .lean()
      .exec();

    if (!tabletCategory) {
      throw new NotFoundException(
        'Không tìm thấy danh mục máy tính bảng',
      );
    }

    // ----------------------------------------------------------
    // 5. FIND PRODUCTS FROM MONGODB
    // ----------------------------------------------------------

    const objectIds = normalizedIds.map(
      (id) => new Types.ObjectId(id),
    );

    const products = await this.productModel
      .find({
        _id: {
          $in: objectIds,
        },
      })
      .lean()
      .exec();

    // ----------------------------------------------------------
    // 6. CHECK PRODUCTS EXIST
    // ----------------------------------------------------------

    if (products.length !== normalizedIds.length) {
      throw new NotFoundException(
        'Một hoặc nhiều sản phẩm không tồn tại',
      );
    }

    // ----------------------------------------------------------
    // 7. CHECK TABLET CATEGORY
    // ----------------------------------------------------------

    const tabletCategoryId = String(tabletCategory.id);

    for (const product of products) {
      if (String(product.categoryId) !== tabletCategoryId) {
        throw new BadRequestException(
          `Sản phẩm '${product.name}' không thuộc danh mục máy tính bảng`,
        );
      }
    }

    // ----------------------------------------------------------
    // 8. SORT PRODUCTS BY REQUESTED IDS
    // ----------------------------------------------------------

    const productMap = new Map(
      products.map(
        (product) => [
          String(product._id).toLowerCase(),
          product,
        ] as const,
      ),
    );

    const orderedProducts = normalizedIds.map((id) => {
      const product = productMap.get(id);

      if (!product) {
        throw new NotFoundException(
          `Không tìm thấy sản phẩm có ID '${id}'`,
        );
      }

      return product;
    });

    // ----------------------------------------------------------
    // 9. RETURN ALL PRODUCT DATA
    // ----------------------------------------------------------

    return {
      message: 'So sánh máy tính bảng thành công',
      count: orderedProducts.length,
      products: orderedProducts,
    };
  }
}