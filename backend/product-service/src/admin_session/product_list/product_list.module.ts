import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { ProductListController } from './product_list.controller';
import { ProductListService } from './product_list.service';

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

  controllers: [ProductListController],

  providers: [ProductListService],

  exports: [ProductListService],
})
export class ProductListAdminModule {}