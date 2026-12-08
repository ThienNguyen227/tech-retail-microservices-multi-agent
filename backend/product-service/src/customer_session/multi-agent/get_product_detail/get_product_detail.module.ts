import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { GetProductDetailController } from './get_product_detail.controller';
import { GetProductDetailService } from './get_product_detail.service';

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
  controllers: [GetProductDetailController],
  providers: [GetProductDetailService],
  exports: [GetProductDetailService],
})
export class GetProductDetailModule {}