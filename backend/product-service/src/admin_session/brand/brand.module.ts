import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { BrandAdminController } from './brand.controller';
import { BrandAdminService } from './brand.service';

import {
  Brand,
  BrandSchema,
} from '../../products/schemas/brand.schema';

import {
  Category,
  CategorySchema,
} from '../../products/schemas/category.schema';

import {
  Product,
  ProductSchema,
} from '../../products/schemas/product.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      {
        name: Brand.name,
        schema: BrandSchema,
      },
      {
        name: Category.name,
        schema: CategorySchema,
      },
      {
        name: Product.name,
        schema: ProductSchema,
      },
    ]),
  ],

  controllers: [BrandAdminController],

  providers: [BrandAdminService],

  exports: [BrandAdminService],
})
export class BrandAdminModule {}