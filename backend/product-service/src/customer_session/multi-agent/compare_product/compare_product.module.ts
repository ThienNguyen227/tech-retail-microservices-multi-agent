import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { CompareProductController } from './compare_product.controller';
import { CompareProductService } from './compare_product.service';

import {
  Product,
  ProductSchema,
} from '../../../products/schemas/product.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      {
        name: Product.name,
        schema: ProductSchema,
      },
    ]),
  ],
  controllers: [CompareProductController],
  providers: [CompareProductService],
  exports: [CompareProductService],
})
export class CompareProductModule {}