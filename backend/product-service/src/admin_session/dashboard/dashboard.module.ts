import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';

import {
  Product,
  ProductSchema,
} from '../../products/schemas/product.schema';

import {
  Brand,
  BrandSchema,
} from '../../products/schemas/brand.schema';

import {
  Category,
  CategorySchema,
} from '../../products/schemas/category.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      {
        name: Product.name,
        schema: ProductSchema,
      },

      {
        name: Brand.name,
        schema: BrandSchema,
      },

      {
        name: Category.name,
        schema: CategorySchema,
      },
    ]),
  ],

  controllers: [
    DashboardController,
  ],

  providers: [
    DashboardService,
  ],

  exports: [
    DashboardService,
  ],
})
export class DashboardAdminModule {}
