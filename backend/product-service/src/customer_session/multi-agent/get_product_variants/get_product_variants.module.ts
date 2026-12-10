import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import {
  Product,
  ProductSchema,
} from '../../../products/schemas/product.schema';

import { GetProductVariantsController } from './get_product_variants.controller';
import { GetProductVariantsService } from './get_product_variants.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      {
        name: Product.name,
        schema: ProductSchema,
      },
    ]),
  ],

  controllers: [GetProductVariantsController],

  providers: [GetProductVariantsService],
})
export class GetProductVariantsModule {}