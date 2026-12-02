import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { CategoryAdminController } from './category.controller';
import { CategoryAdminService } from './category.service';

import {
  Category,
  CategorySchema,
} from '../../products/schemas/category.schema';

import {
  Product,
  ProductSchema,
} from '../../products/schemas/product.schema';

import {
  Brand,
  BrandSchema,
} from '../../products/schemas/brand.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      {
        name: Category.name,
        schema: CategorySchema,
      },
      {
        name: Product.name,
        schema: ProductSchema,
      },
      {
        name: Brand.name,
        schema: BrandSchema,
      },
    ]),
  ],

  controllers: [CategoryAdminController],

  providers: [CategoryAdminService],

  exports: [CategoryAdminService],
})
export class CategoryAdminModule {}