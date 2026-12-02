import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { ProductDetailAdminController } from './product_detail.controller';
import { ProductDetailAdminService } from './product_detail.service';

import {
  Product,
  ProductSchema,
} from '../../products/schemas/product.schema';

import {
  Category,
  CategorySchema,
} from '../../products/schemas/category.schema';

import {
  Brand,
  BrandSchema,
} from '../../products/schemas/brand.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      {
        name: Product.name,
        schema: ProductSchema,
      },
      {
        name: Category.name,
        schema: CategorySchema,
      },
      {
        name: Brand.name,
        schema: BrandSchema,
      },
    ]),
  ],

  controllers: [ProductDetailAdminController],

  providers: [ProductDetailAdminService],

  exports: [ProductDetailAdminService],
})
export class ProductDetailAdminModule {}