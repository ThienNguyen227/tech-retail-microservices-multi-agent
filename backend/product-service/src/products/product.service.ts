// import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
// import { InjectModel } from '@nestjs/mongoose';
// import { Model, Types } from 'mongoose';
// import { Product, ProductDocument } from './schemas/product.schema';
// import { Category, CategoryDocument } from './schemas/category.schema';
// import { Brand, BrandDocument } from './schemas/brand.schema';
// import { RedisService } from '../redis/redis.service';

// @Injectable()
// export class ProductService {
//   constructor
//   (
//     @InjectModel(Product.name) 
//     private readonly productModel: Model<ProductDocument>,

//     @InjectModel(Category.name)
//     private readonly categoryModel: Model<CategoryDocument>,

//     @InjectModel(Brand.name)
//     private readonly brandModel: Model<BrandDocument>,

//     private readonly redisService: RedisService,
//   ) {}

//   // 1. GET -> PRODUCT LIST + FILTER
//   async getProductListByCategorySlug(
//     categorySlug: string,
//     brandSlug?: string,
//     maxPrice?: string,
//     ram?: string,
//     storage?: string,
//     ssd?: string,
//   ): Promise<{ category: Category; products: Product[] }> {

//     // ==========================================
//     // 1. DEFINE TYPES
//     // ==========================================

//     type ProductVariant = {
//       sku: string;
//       slug: string;
//       price: number;
//       ram?: string | number;
//       storage?: string | number;
//       ssd?: string | number;
//       color?: string;
//       colorSlug?: string;
//       images?: string[];
//     };

//     type ProductWithVariants = Product & {
//       ram?: string | number;
//       ssd?: string | number;
//       variants?: ProductVariant[];
//     };

//     type ProductListCache = {
//       category: Category;
//       products: Product[];
//       brands: {
//         id: Product['brandId'];
//         slug: string;
//       }[];
//     };

//     // ==========================================
//     // 2. VALIDATE INPUT
//     // ==========================================

//     if (
//       typeof categorySlug !== 'string' ||
//       !categorySlug.trim()
//     ) {
//       throw new BadRequestException(
//         'Danh mục sản phẩm không được để trống',
//       );
//     }

//     categorySlug = categorySlug.trim();

//     const parseList = (value?: string): string[] => {
//       if (value === undefined) return [];

//       if (typeof value !== 'string') {
//         throw new BadRequestException(
//           'Tham số bộ lọc không hợp lệ',
//         );
//       }

//       return [
//         ...new Set(
//           value
//             .split(',')
//             .map((item) => item.trim())
//             .filter(Boolean),
//         ),
//       ];
//     };

//     const parseCapacityList = (
//       value?: string,
//     ): number[] => {
//       return parseList(value).map((item) => {
//         const amount = Number(item);

//         if (
//           !/^\d+$/.test(item) ||
//           !Number.isSafeInteger(amount) ||
//           amount <= 0
//         ) {
//           throw new BadRequestException(
//             `Dung lượng không hợp lệ: ${item}`,
//           );
//         }

//         return amount;
//       });
//     };

//     const selectedBrands = parseList(brandSlug);
//     const selectedRam = parseCapacityList(ram);
//     const selectedStorage = parseCapacityList(storage);
//     const selectedSsd = parseCapacityList(ssd);

//     let priceLimit: number | undefined;

//     if (maxPrice !== undefined) {
//       if (
//         typeof maxPrice !== 'string' ||
//         !/^\d+$/.test(maxPrice)
//       ) {
//         throw new BadRequestException(
//           'Giá tối đa không hợp lệ',
//         );
//       }

//       priceLimit = Number(maxPrice);

//       if (
//         !Number.isSafeInteger(priceLimit) ||
//         priceLimit < 0
//       ) {
//         throw new BadRequestException(
//           'Giá tối đa không hợp lệ',
//         );
//       }
//     }

//     // ==========================================
//     // 3. NORMALIZE CAPACITY
//     // ==========================================

//     // 16 GB       -> 16
//     // 256GB       -> 256
//     // 512 GB SSD  -> 512
//     // 1TB         -> 1024
//     // 2TB         -> 2048
//     // 6GB - 128GB -> 128

//     const normalizeCapacity = (
//       value: unknown,
//     ): number | null => {

//       if (typeof value === 'number') {
//         return Number.isFinite(value) && value > 0
//           ? value
//           : null;
//       }

//       if (typeof value !== 'string') {
//         return null;
//       }

//       const normalized = value
//         .trim()
//         .toUpperCase()
//         .split(/\s*[-–]\s*/)
//         .pop()
//         ?.trim();

//       if (!normalized) return null;

//       const match = normalized.match(
//         /^(\d+(?:\.\d+)?)\s*(GB|TB)?(?:\s*SSD)?$/,
//       );

//       if (!match) return null;

//       const amount = Number(match[1]);
//       const unit = match[2];

//       if (!Number.isFinite(amount) || amount <= 0) {
//         return null;
//       }

//       return unit === 'TB'
//         ? amount * 1024
//         : amount;
//     };

//     // ==========================================
//     // 4. CACHE CONFIGURATION
//     // ==========================================

//     const cacheKey = `product:list:${categorySlug}`;
//     const TTL = 300;

//     let data: ProductListCache | null = null;

//     // ==========================================
//     // 5. GET DATA FROM REDIS
//     // ==========================================

//     try {
//       const cachedData =
//         await this.redisService.get(cacheKey);

//       if (cachedData) {
//         const parsedData = JSON.parse(
//           cachedData,
//         ) as ProductListCache;

//         if (
//           parsedData?.category &&
//           Array.isArray(parsedData.products) &&
//           Array.isArray(parsedData.brands)
//         ) {
//           data = parsedData;

//           console.log(`[CACHE HIT] ${cacheKey}`);
//         }
//       }
//     } catch {
//       console.warn(`[REDIS UNAVAILABLE] ${cacheKey}`);
//     }

//     // ==========================================
//     // 6. CACHE MISS -> QUERY MONGODB
//     // ==========================================

//     if (!data) {
//       console.log(`[CACHE MISS] ${cacheKey}`);

//       const category = await this.categoryModel
//         .findOne({
//           slug: categorySlug,
//         })
//         .lean()
//         .exec();

//       if (!category) {
//         throw new NotFoundException(
//           `Không tìm thấy danh mục có slug '${categorySlug}'`,
//         );
//       }

//       const [products, brands] = await Promise.all([

//         this.productModel
//           .find({
//             categoryId: category.id,
//           })
//           .select({
//             _id: 1,
//             image: 1,
//             name: 1,
//             slug: 1,
//             brandId: 1,
//             categoryId: 1,
//             screenTech: 1,
//             screenSize: 1,
//             ram: 1,
//             ssd: 1,
//             variants: 1,
//           })
//           .lean()
//           .exec(),

//         this.brandModel
//           .find({
//             categoryId: category.id,
//           })
//           .select('id slug -_id')
//           .lean()
//           .exec(),
//       ]);

//       data = {
//         category,
//         products,
//         brands,
//       };

//       // SAVE ORIGINAL DATA TO REDIS
//       try {
//         await this.redisService.set(
//           cacheKey,
//           JSON.stringify(data),
//           TTL,
//         );

//         console.log(`[CACHE SET] ${cacheKey}`);

//       } catch {
//         console.warn(`[CACHE SET FAILED] ${cacheKey}`);
//       }
//     }

//     // ==========================================
//     // 7. FILTER BY BRAND
//     // ==========================================

//     let products = data.products;

//     if (selectedBrands.length > 0) {

//       const matchedBrands = data.brands.filter(
//         (brand) => selectedBrands.includes(brand.slug),
//       );

//       if (matchedBrands.length !== selectedBrands.length) {
//         throw new NotFoundException(
//           'Một hoặc nhiều thương hiệu không tồn tại trong danh mục',
//         );
//       }

//       const brandIds = new Set(
//         matchedBrands.map(
//           (brand) => String(brand.id),
//         ),
//       );

//       products = products.filter(
//         (product) =>
//           brandIds.has(String(product.brandId)),
//       );
//     }

//     // ==========================================
//     // 8. DETERMINE CATEGORY
//     // ==========================================

//     const isPhone =
//       categorySlug === 'dien-thoai-di-dong';

//     const isLaptop =
//       categorySlug === 'may-tinh-xach-tay';

//     const isTablet =
//       categorySlug === 'may-tinh-bang';

//     const filterByPrice =
//       priceLimit !== undefined;

//     const filterByRam =
//       (isPhone || isLaptop) &&
//       selectedRam.length > 0;

//     const filterByStorage =
//       (isPhone || isTablet) &&
//       selectedStorage.length > 0;

//     const filterBySsd =
//       isLaptop &&
//       selectedSsd.length > 0;

//     const hasVariantFilters =
//       filterByPrice ||
//       filterByRam ||
//       filterByStorage ||
//       filterBySsd;

//     // ==========================================
//     // 9. FILTER PRODUCT VARIANTS
//     // ==========================================

//     if (hasVariantFilters) {

//       products = products
//         .map((product) => {

//           const productSpecs =
//             product as ProductWithVariants;

//           const variants: ProductVariant[] =
//             Array.isArray(productSpecs.variants)
//               ? productSpecs.variants
//               : [];

//           const matchedVariants = variants.filter(
//             (variant: ProductVariant) => {

//               // ==========================
//               // 9.1. FILTER PRICE
//               // ==========================

//               if (priceLimit !== undefined) {

//                 const price = variant.price;

//                 if (
//                   typeof price !== 'number' ||
//                   !Number.isFinite(price) ||
//                   price < 0 ||
//                   price > priceLimit
//                 ) {
//                   return false;
//                 }
//               }

//               // ==========================
//               // 9.2. FILTER RAM
//               // ==========================

//               if (filterByRam) {

//                 const ramValue = normalizeCapacity(
//                   variant.ram ?? productSpecs.ram,
//                 );

//                 if (
//                   ramValue === null ||
//                   !selectedRam.includes(ramValue)
//                 ) {
//                   return false;
//                 }
//               }

//               // ==========================
//               // 9.3. FILTER STORAGE
//               // ==========================

//               if (filterByStorage) {

//                 const storageValue = normalizeCapacity(
//                   variant.storage,
//                 );

//                 if (
//                   storageValue === null ||
//                   !selectedStorage.includes(storageValue)
//                 ) {
//                   return false;
//                 }
//               }

//               // ==========================
//               // 9.4. FILTER SSD
//               // ==========================

//               if (filterBySsd) {

//                 const ssdValue = normalizeCapacity(
//                   variant.ssd ?? productSpecs.ssd,
//                 );

//                 if (
//                   ssdValue === null ||
//                   !selectedSsd.includes(ssdValue)
//                 ) {
//                   return false;
//                 }
//               }

//               return true;
//             },
//           );

//           return {
//             ...productSpecs,
//             variants: matchedVariants,
//           };
//         })

//         // REMOVE PRODUCTS WITHOUT MATCHING VARIANTS
//         .filter(
//           (product) => product.variants.length > 0,
//         );
//     }

//     // ==========================================
//     // 10. RETURN RESULT
//     // ==========================================

//     return {
//       category: data.category,
//       products,
//     };
//   }





//   // 2. GET -> brand list by category slug
//   async getBrandListByCategorySlug(slug: string): Promise<{brands: Brand[];}>
//   {
//     const category = await this.categoryModel.findOne({ slug }).lean().exec();

//     if (!category) {
//       throw new NotFoundException(`Không tìm thấy danh mục có slug '${slug}'`);
//     }
//     const brands = await this.brandModel.find({ categoryId: category.id }).lean().exec(); 

//     return {
//       brands,
//     };
//   }

//   // 3. GET -> product detail 
//   async getProductDetailBySlug(slug: string): Promise<{product: Product, category: Category;}> {
//     const product = await this.productModel.findOne({'variants.slug': slug}).lean().exec();

//     if (!product) {
//       throw new NotFoundException(`Không tìm thấy sản phẩm với slug '${slug}'`);
//     }

//     const category = await this.categoryModel.findOne({ id: product.categoryId }).lean().exec();

//     if (!category) {
//       throw new NotFoundException(
//         `Không tìm thấy danh mục của sản phẩm`,
//       );
//     }

//     return { 
//       product,
//       category,
//     }
//   }

//   // 4. POST -> compare phones
//   async comparePhones(ids: string[]) {
//     // ----------------------------------------------------------
//     // 1. VALIDATE INPUT
//     // ----------------------------------------------------------

//     if (!Array.isArray(ids)) {
//       throw new BadRequestException(
//         'Danh sách ID sản phẩm không hợp lệ',
//       );
//     }

//     if (ids.length < 2 || ids.length > 3) {
//       throw new BadRequestException(
//         'Chỉ được so sánh từ 2 đến 3 điện thoại',
//       );
//     }

//     // ----------------------------------------------------------
//     // 2. VALIDATE MONGODB OBJECT ID
//     // ----------------------------------------------------------

//     const normalizedIds = ids.map((id) => {
//       if (
//         typeof id !== 'string' ||
//         !Types.ObjectId.isValid(id.trim())
//       ) {
//         throw new BadRequestException(
//           `Product ID '${id}' không hợp lệ`,
//         );
//       }

//       return id.trim().toLowerCase();
//     });

//     // ----------------------------------------------------------
//     // 3. CHECK DUPLICATE IDS
//     // ----------------------------------------------------------

//     if (
//       new Set(normalizedIds).size !== normalizedIds.length
//     ) {
//       throw new BadRequestException(
//         'Không thể so sánh cùng một sản phẩm nhiều lần',
//       );
//     }

//     // ----------------------------------------------------------
//     // 4. FIND PHONE CATEGORY
//     // ----------------------------------------------------------

//     const phoneCategory = await this.categoryModel
//       .findOne({
//         slug: 'dien-thoai-di-dong',
//       })
//       .lean()
//       .exec();

//     if (!phoneCategory) {
//       throw new NotFoundException(
//         'Không tìm thấy danh mục điện thoại di động',
//       );
//     }

//     // ----------------------------------------------------------
//     // 5. FIND PRODUCTS FROM MONGODB
//     // ----------------------------------------------------------

//     const objectIds = normalizedIds.map(
//       (id) => new Types.ObjectId(id),
//     );

//     const products = await this.productModel
//       .find({
//         _id: {
//           $in: objectIds,
//         },
//       })
//       .lean()
//       .exec();

//     // ----------------------------------------------------------
//     // 6. CHECK PRODUCTS EXIST
//     // ----------------------------------------------------------

//     if (products.length !== normalizedIds.length) {
//       throw new NotFoundException(
//         'Một hoặc nhiều sản phẩm không tồn tại',
//       );
//     }

//     // ----------------------------------------------------------
//     // 7. CHECK PHONE CATEGORY
//     // ----------------------------------------------------------

//     const phoneCategoryId = String(phoneCategory.id);

//     for (const product of products) {
//       if (String(product.categoryId) !== phoneCategoryId) {
//         throw new BadRequestException(
//           `Sản phẩm '${product.name}' không thuộc danh mục điện thoại`,
//         );
//       }
//     }

//     // ----------------------------------------------------------
//     // 8. SORT PRODUCTS BY REQUESTED IDS
//     // ----------------------------------------------------------

//     const productMap = new Map(
//       products.map(
//         (product) => [
//           String(product._id).toLowerCase(),
//           product,
//         ] as const,
//       ),
//     );

//     const orderedProducts = normalizedIds.map((id) => {
//       const product = productMap.get(id);

//       if (!product) {
//         throw new NotFoundException(
//           `Không tìm thấy sản phẩm có ID '${id}'`,
//         );
//       }

//       return product;
//     });

//     // ----------------------------------------------------------
//     // 9. RETURN ALL PRODUCT DATA
//     // ----------------------------------------------------------

//     return {
//       message: 'So sánh điện thoại thành công',
//       count: orderedProducts.length,
//       products: orderedProducts,
//     };
//   }

//   // 5. POST - campare laptops
//   async compareLaptops(ids: string[]) {
//     // ----------------------------------------------------------
//     // 1. VALIDATE INPUT
//     // ----------------------------------------------------------

//     if (!Array.isArray(ids)) {
//       throw new BadRequestException(
//         'Danh sách ID sản phẩm không hợp lệ',
//       );
//     }

//     if (ids.length < 2 || ids.length > 3) {
//       throw new BadRequestException(
//         'Chỉ được so sánh từ 2 đến 3 laptop',
//       );
//     }

//     // ----------------------------------------------------------
//     // 2. VALIDATE MONGODB OBJECT ID
//     // ----------------------------------------------------------

//     const normalizedIds = ids.map((id) => {
//       if (
//         typeof id !== 'string' ||
//         !Types.ObjectId.isValid(id.trim())
//       ) {
//         throw new BadRequestException(
//           `Product ID '${id}' không hợp lệ`,
//         );
//       }

//       return id.trim().toLowerCase();
//     });

//     // ----------------------------------------------------------
//     // 3. CHECK DUPLICATE IDS
//     // ----------------------------------------------------------

//     if (
//       new Set(normalizedIds).size !== normalizedIds.length
//     ) {
//       throw new BadRequestException(
//         'Không thể so sánh cùng một sản phẩm nhiều lần',
//       );
//     }

//     // ----------------------------------------------------------
//     // 4. FIND LAPTOP CATEGORY
//     // ----------------------------------------------------------

//     const laptopCategory = await this.categoryModel
//       .findOne({
//         slug: 'may-tinh-xach-tay',
//       })
//       .lean()
//       .exec();

//     if (!laptopCategory) {
//       throw new NotFoundException(
//         'Không tìm thấy danh mục máy tính xách tay',
//       );
//     }

//     // ----------------------------------------------------------
//     // 5. FIND PRODUCTS FROM MONGODB
//     // ----------------------------------------------------------

//     const objectIds = normalizedIds.map(
//       (id) => new Types.ObjectId(id),
//     );

//     const products = await this.productModel
//       .find({
//         _id: {
//           $in: objectIds,
//         },
//       })
//       .lean()
//       .exec();

//     // ----------------------------------------------------------
//     // 6. CHECK PRODUCTS EXIST
//     // ----------------------------------------------------------

//     if (products.length !== normalizedIds.length) {
//       throw new NotFoundException(
//         'Một hoặc nhiều sản phẩm không tồn tại',
//       );
//     }

//     // ----------------------------------------------------------
//     // 7. CHECK LAPTOP CATEGORY
//     // ----------------------------------------------------------

//     const laptopCategoryId = String(laptopCategory.id);

//     for (const product of products) {
//       if (String(product.categoryId) !== laptopCategoryId) {
//         throw new BadRequestException(
//           `Sản phẩm '${product.name}' không thuộc danh mục máy tính xách tay`,
//         );
//       }
//     }

//     // ----------------------------------------------------------
//     // 8. SORT PRODUCTS BY REQUESTED IDS
//     // ----------------------------------------------------------

//     const productMap = new Map(
//       products.map(
//         (product) => [
//           String(product._id).toLowerCase(),
//           product,
//         ] as const,
//       ),
//     );

//     const orderedProducts = normalizedIds.map((id) => {
//       const product = productMap.get(id);

//       if (!product) {
//         throw new NotFoundException(
//           `Không tìm thấy sản phẩm có ID '${id}'`,
//         );
//       }

//       return product;
//     });

//     // ----------------------------------------------------------
//     // 9. RETURN ALL PRODUCT DATA
//     // ----------------------------------------------------------

//     return {
//       message: 'So sánh laptop thành công',
//       count: orderedProducts.length,
//       products: orderedProducts,
//     };
//   }

//   // 6. POST - compare tablets
//   async compareTablets(ids: string[]) {
//     // ----------------------------------------------------------
//     // 1. VALIDATE INPUT
//     // ----------------------------------------------------------

//     if (!Array.isArray(ids)) {
//       throw new BadRequestException(
//         'Danh sách ID sản phẩm không hợp lệ',
//       );
//     }

//     if (ids.length < 2 || ids.length > 3) {
//       throw new BadRequestException(
//         'Chỉ được so sánh từ 2 đến 3 máy tính bảng',
//       );
//     }

//     // ----------------------------------------------------------
//     // 2. VALIDATE MONGODB OBJECT ID
//     // ----------------------------------------------------------

//     const normalizedIds = ids.map((id) => {
//       if (
//         typeof id !== 'string' ||
//         !Types.ObjectId.isValid(id.trim())
//       ) {
//         throw new BadRequestException(
//           `Product ID '${id}' không hợp lệ`,
//         );
//       }

//       return id.trim().toLowerCase();
//     });

//     // ----------------------------------------------------------
//     // 3. CHECK DUPLICATE IDS
//     // ----------------------------------------------------------

//     if (
//       new Set(normalizedIds).size !== normalizedIds.length
//     ) {
//       throw new BadRequestException(
//         'Không thể so sánh cùng một sản phẩm nhiều lần',
//       );
//     }

//     // ----------------------------------------------------------
//     // 4. FIND TABLET CATEGORY
//     // ----------------------------------------------------------

//     const tabletCategory = await this.categoryModel
//       .findOne({
//         slug: 'may-tinh-bang',
//       })
//       .lean()
//       .exec();

//     if (!tabletCategory) {
//       throw new NotFoundException(
//         'Không tìm thấy danh mục máy tính bảng',
//       );
//     }

//     // ----------------------------------------------------------
//     // 5. FIND PRODUCTS FROM MONGODB
//     // ----------------------------------------------------------

//     const objectIds = normalizedIds.map(
//       (id) => new Types.ObjectId(id),
//     );

//     const products = await this.productModel
//       .find({
//         _id: {
//           $in: objectIds,
//         },
//       })
//       .lean()
//       .exec();

//     // ----------------------------------------------------------
//     // 6. CHECK PRODUCTS EXIST
//     // ----------------------------------------------------------

//     if (products.length !== normalizedIds.length) {
//       throw new NotFoundException(
//         'Một hoặc nhiều sản phẩm không tồn tại',
//       );
//     }

//     // ----------------------------------------------------------
//     // 7. CHECK TABLET CATEGORY
//     // ----------------------------------------------------------

//     const tabletCategoryId = String(tabletCategory.id);

//     for (const product of products) {
//       if (String(product.categoryId) !== tabletCategoryId) {
//         throw new BadRequestException(
//           `Sản phẩm '${product.name}' không thuộc danh mục máy tính bảng`,
//         );
//       }
//     }

//     // ----------------------------------------------------------
//     // 8. SORT PRODUCTS BY REQUESTED IDS
//     // ----------------------------------------------------------

//     const productMap = new Map(
//       products.map(
//         (product) => [
//           String(product._id).toLowerCase(),
//           product,
//         ] as const,
//       ),
//     );

//     const orderedProducts = normalizedIds.map((id) => {
//       const product = productMap.get(id);

//       if (!product) {
//         throw new NotFoundException(
//           `Không tìm thấy sản phẩm có ID '${id}'`,
//         );
//       }

//       return product;
//     });

//     // ----------------------------------------------------------
//     // 9. RETURN ALL PRODUCT DATA
//     // ----------------------------------------------------------

//     return {
//       message: 'So sánh máy tính bảng thành công',
//       count: orderedProducts.length,
//       products: orderedProducts,
//     };
//   }
// }

import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Product, ProductDocument, ProductVariant } from './schemas/product.schema';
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

  // 1. GET -> PRODUCT LIST + FILTER
  async getProductListByCategorySlug(
    categorySlug: string,
    brandSlug?: string,
    maxPrice?: string,
    ram?: string,
    storage?: string,
    ssd?: string,
  ): Promise<{ category: Category; products: Product[] }> {

    // ==========================================
    // 1. DEFINE TYPES
    // ==========================================

    type ProductListCache = {
      category: Category;
      products: Product[];
      brands: {
        id: Product['brandId'];
        slug: string;
      }[];
    };

    // ==========================================
    // 2. VALIDATE INPUT
    // ==========================================

    if (
      typeof categorySlug !== 'string' ||
      !categorySlug.trim()
    ) {
      throw new BadRequestException(
        'Danh mục sản phẩm không được để trống',
      );
    }

    categorySlug = categorySlug.trim();

    const parseList = (value?: string): string[] => {
      if (value === undefined) return [];

      if (typeof value !== 'string') {
        throw new BadRequestException(
          'Tham số bộ lọc không hợp lệ',
        );
      }

      return [
        ...new Set(
          value
            .split(',')
            .map((item) => item.trim())
            .filter(Boolean),
        ),
      ];
    };

    const parseCapacityList = (
      value?: string,
    ): number[] => {
      return parseList(value).map((item) => {
        const amount = Number(item);

        if (
          !/^\d+$/.test(item) ||
          !Number.isSafeInteger(amount) ||
          amount <= 0
        ) {
          throw new BadRequestException(
            `Dung lượng không hợp lệ: ${item}`,
          );
        }

        return amount;
      });
    };

    const selectedBrands = parseList(brandSlug);
    const selectedRam = parseCapacityList(ram);
    const selectedStorage = parseCapacityList(storage);
    const selectedSsd = parseCapacityList(ssd);

    let priceLimit: number | undefined;

    if (maxPrice !== undefined) {
      if (
        typeof maxPrice !== 'string' ||
        !/^\d+$/.test(maxPrice)
      ) {
        throw new BadRequestException(
          'Giá tối đa không hợp lệ',
        );
      }

      priceLimit = Number(maxPrice);

      if (
        !Number.isSafeInteger(priceLimit) ||
        priceLimit < 0
      ) {
        throw new BadRequestException(
          'Giá tối đa không hợp lệ',
        );
      }
    }

    // ==========================================
    // 3. NORMALIZE CAPACITY
    // ==========================================

    // 16 GB       -> 16
    // 256GB       -> 256
    // 512 GB SSD  -> 512
    // 1TB         -> 1024
    // 2TB         -> 2048
    // 6GB - 128GB -> 128

    const normalizeCapacity = (
      value: unknown,
    ): number | null => {

      if (typeof value === 'number') {
        return Number.isFinite(value) && value > 0
          ? value
          : null;
      }

      if (typeof value !== 'string') {
        return null;
      }

      const normalized = value
        .trim()
        .toUpperCase()
        .split(/\s*[-–]\s*/)
        .pop()
        ?.trim();

      if (!normalized) return null;

      const match = normalized.match(
        /^(\d+(?:\.\d+)?)\s*(GB|TB)?(?:\s*SSD)?$/,
      );

      if (!match) return null;

      const amount = Number(match[1]);
      const unit = match[2];

      if (!Number.isFinite(amount) || amount <= 0) {
        return null;
      }

      return unit === 'TB'
        ? amount * 1024
        : amount;
    };

    // ==========================================
    // 4. CACHE CONFIGURATION
    // ==========================================

    const cacheKey = `product:list:${categorySlug}`;
    const TTL = 300;

    let data: ProductListCache | null = null;

    // ==========================================
    // 5. GET DATA FROM REDIS
    // ==========================================

    try {
      const cachedData =
        await this.redisService.get(cacheKey);

      if (cachedData) {
        const parsedData = JSON.parse(
          cachedData,
        ) as ProductListCache;

        if (
          parsedData?.category &&
          Array.isArray(parsedData.products) &&
          Array.isArray(parsedData.brands)
        ) {
          data = parsedData;

          console.log(`[CACHE HIT] ${cacheKey}`);
        }
      }
    } catch {
      console.warn(`[REDIS UNAVAILABLE] ${cacheKey}`);
    }

    // ==========================================
    // 6. CACHE MISS -> QUERY MONGODB
    // ==========================================

    if (!data) {
      console.log(`[CACHE MISS] ${cacheKey}`);

      const category = await this.categoryModel
        .findOne({
          slug: categorySlug,
        })
        .lean()
        .exec();

      if (!category) {
        throw new NotFoundException(
          `Không tìm thấy danh mục có slug '${categorySlug}'`,
        );
      }

      const [products, brands] = await Promise.all([

        this.productModel
          .find({
            categoryId: category.id,
          })
          .select({
            _id: 1,
            image: 1,
            name: 1,
            slug: 1,
            brandId: 1,
            categoryId: 1,
            screenTech: 1,
            screenSize: 1,
            ram: 1,
            ssd: 1,
            variants: 1,
          })
          .lean()
          .exec(),

        this.brandModel
          .find({
            categoryId: category.id,
          })
          .select('id slug -_id')
          .lean()
          .exec(),
      ]);

      data = {
        category,
        products,
        brands,
      };

      // SAVE ORIGINAL DATA TO REDIS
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

    // ==========================================
    // 7. FILTER BY BRAND
    // ==========================================

    let products = data.products;

    if (selectedBrands.length > 0) {

      const matchedBrands = data.brands.filter(
        (brand) => selectedBrands.includes(brand.slug),
      );

      if (matchedBrands.length !== selectedBrands.length) {
        throw new NotFoundException(
          'Một hoặc nhiều thương hiệu không tồn tại trong danh mục',
        );
      }

      const brandIds = new Set(
        matchedBrands.map(
          (brand) => String(brand.id),
        ),
      );

      products = products.filter(
        (product) =>
          brandIds.has(String(product.brandId)),
      );
    }

    // ==========================================
    // 8. DETERMINE CATEGORY
    // ==========================================

    const isPhone =
      categorySlug === 'dien-thoai-di-dong';

    const isLaptop =
      categorySlug === 'may-tinh-xach-tay';

    const isTablet =
      categorySlug === 'may-tinh-bang';

    const filterByPrice =
      priceLimit !== undefined;

    const filterByRam =
      (isPhone || isLaptop) &&
      selectedRam.length > 0;

    const filterByStorage =
      (isPhone || isTablet) &&
      selectedStorage.length > 0;

    const filterBySsd =
      isLaptop &&
      selectedSsd.length > 0;

    const hasVariantFilters =
      filterByPrice ||
      filterByRam ||
      filterByStorage ||
      filterBySsd;

    // ==========================================
    // 9. FILTER PRODUCT VARIANTS
    // ==========================================

    if (hasVariantFilters) {

      products = products
        .map((product) => {

          const variants: ProductVariant[] =
            Array.isArray(product.variants)
              ? product.variants
              : [];

          const matchedVariants = variants.filter(
            (variant: ProductVariant) => {

              // ==========================
              // 9.1. FILTER PRICE
              // ==========================

              if (priceLimit !== undefined) {

                const price = variant.price;

                if (
                  typeof price !== 'number' ||
                  !Number.isFinite(price) ||
                  price < 0 ||
                  price > priceLimit
                ) {
                  return false;
                }
              }

              // ==========================
              // 9.2. FILTER RAM
              // ==========================

              if (filterByRam) {

                const ramValue = normalizeCapacity(
                  variant.ram ?? product.ram,
                );

                if (
                  ramValue === null ||
                  !selectedRam.includes(ramValue)
                ) {
                  return false;
                }
              }

              // ==========================
              // 9.3. FILTER STORAGE
              // ==========================

              if (filterByStorage) {

                const storageValue = normalizeCapacity(
                  variant.storage,
                );

                if (
                  storageValue === null ||
                  !selectedStorage.includes(storageValue)
                ) {
                  return false;
                }
              }

              // ==========================
              // 9.4. FILTER SSD
              // ==========================

              if (filterBySsd) {

                const ssdValue = normalizeCapacity(
                  variant.ssd ?? product.ssd,
                );

                if (
                  ssdValue === null ||
                  !selectedSsd.includes(ssdValue)
                ) {
                  return false;
                }
              }

              return true;
            },
          );

          return {
            ...product,
            variants: matchedVariants,
          };
        })

        // REMOVE PRODUCTS WITHOUT MATCHING VARIANTS
        .filter(
          (product) => product.variants.length > 0,
        );
    }

    // ==========================================
    // 10. RETURN RESULT
    // ==========================================

    return {
      category: data.category,
      products,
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

  // 7. GET -> latest product
  async getLatestProductsByCategorySlug(
    categorySlug: string,
  ): Promise<{
    category: Category;
    products: Product[];
  }> {

    // ==========================================
    // 1. VALIDATE INPUT
    // ==========================================

    if (
      typeof categorySlug !== 'string' ||
      !categorySlug.trim()
    ) {
      throw new BadRequestException(
        'Danh mục sản phẩm không được để trống',
      );
    }

    categorySlug = categorySlug.trim();

    // ==========================================
    // 2. FIND CATEGORY
    // ==========================================

    const category = await this.categoryModel
      .findOne({
        slug: categorySlug,
      })
      .lean()
      .exec();

    if (!category) {
      throw new NotFoundException(
        `Không tìm thấy danh mục có slug '${categorySlug}'`,
      );
    }

    // ==========================================
    // 3. GET LATEST 10 PRODUCTS
    // ==========================================

    const products = await this.productModel
      .find({
        categoryId: category.id,
      })
      .sort({
        _id: -1,
      })
      .limit(10)
      .select({
        _id: 1,
        image: 1,
        name: 1,
        slug: 1,
        brandId: 1,
        categoryId: 1,
        screenTech: 1,
        screenSize: 1,
        ram: 1,
        ssd: 1,
        variants: 1,
      })
      .lean()
      .exec();

    // ==========================================
    // 4. RETURN RESULT
    // ==========================================

    return {
      category,
      products,
    };
  }
}
