import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Product, ProductSchema } from '../../products/schemas/product.schema';
import { Category, CategorySchema } from '../../products/schemas/category.schema';
import { ProductVariantAdminController } from './product_variant.controller';
import { ProductVariantAdminService } from './product_variant.service';

@Module({
  imports: [MongooseModule.forFeature([
    { name: Product.name, schema: ProductSchema },
    { name: Category.name, schema: CategorySchema },
  ])],
  controllers: [ProductVariantAdminController],
  providers: [ProductVariantAdminService],
})
export class ProductVariantAdminModule {}
