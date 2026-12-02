import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Product, ProductSchema } from '../../products/schemas/product.schema';
import { Category, CategorySchema } from '../../products/schemas/category.schema';
import { Brand, BrandSchema } from '../../products/schemas/brand.schema';
import { ProductUpdateAdminController } from './product_update.controller';
import { ProductUpdateAdminService } from './product_update.service';

@Module({
  imports: [MongooseModule.forFeature([
    { name: Product.name, schema: ProductSchema },
    { name: Category.name, schema: CategorySchema },
    { name: Brand.name, schema: BrandSchema },
  ])],
  controllers: [ProductUpdateAdminController],
  providers: [ProductUpdateAdminService],
})
export class ProductUpdateAdminModule {}
