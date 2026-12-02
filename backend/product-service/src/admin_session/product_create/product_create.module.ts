import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Product, ProductSchema } from '../../products/schemas/product.schema';
import { Category, CategorySchema } from '../../products/schemas/category.schema';
import { Brand, BrandSchema } from '../../products/schemas/brand.schema';
import { ProductCreateAdminController } from './product_create.controller';
import { ProductCreateAdminService } from './product_create.service';

@Module({
  imports: [MongooseModule.forFeature([
    { name: Product.name, schema: ProductSchema },
    { name: Category.name, schema: CategorySchema },
    { name: Brand.name, schema: BrandSchema },
  ])],
  controllers: [ProductCreateAdminController],
  providers: [ProductCreateAdminService],
})
export class ProductCreateAdminModule {}
