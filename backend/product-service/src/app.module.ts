import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { ProductModule } from './products/product.module';
import { RedisModule } from './redis/redis.module';

// AI_SESSION
import { SearchProductModule } from './ai_session/search_product/search_product.module';

import { GetPhoneDetailModule } from './ai_session/get_product_detail/get_phone_detail/get_phone_detail.module';
import { GetLaptopDetailModule } from './ai_session/get_product_detail/get_laptop_detail/get_laptop_detail.module';
import { GetTabletDetailModule } from './ai_session/get_product_detail/get_tablet_detail/get_tablet_detail.module';

import { ComparePhoneModule } from './ai_session/compare_product/compare_phone/compare_phone.module';
import { CompareLaptopModule } from './ai_session/compare_product/compare_laptop/compare_laptop.module';
import { CompareTabletModule } from './ai_session/compare_product/compare_tablet/compare_tablet.module';

import { GetProductPriceModule } from './ai_session/get_product_price/get_product_price.module';

// ADMIN-SESSION
import { CategoryAdminModule } from './admin_session/category/category.module';
import { ProductListAdminModule } from './admin_session/product_list/product_list.module';
import { BrandAdminModule } from './admin_session/brand/brand.module';
import { ProductDetailAdminModule } from './admin_session/product_detail/product_detail.module';
import { ProductUpdateAdminModule } from './admin_session/product_update/product_update.module';
import { ProductCreateAdminModule } from './admin_session/product_create/product_create.module';
import { ProductVariantAdminModule } from './admin_session/product_variant/product_variant.module';
import { DashboardAdminModule } from './admin_session/dashboard/dashboard.module';

// MULTI-AGENT
import { GetProductDetailModule } from './customer_session/multi-agent/get_product_detail/get_product_detail.module';
import { CompareProductModule } from './customer_session/multi-agent/compare_product/compare_product.module';
import { SearchProductMultiAgentModule } from './customer_session/multi-agent/search_product/search_product.module';
import { GetProductVariantsModule } from './customer_session/multi-agent/get_product_variants/get_product_variants.module';
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    MongooseModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => ({
        uri:
          configService.get<string>('DATABASE_URL') ||
          'mongodb://root:password@localhost:27017/product_service?authSource=admin',
      }),
      inject: [ConfigService],
    }),
    RedisModule,
    ProductModule,

    // AI_SESSION
    SearchProductModule,

    /// 2. GET PRODUCT DETAIL
    GetPhoneDetailModule,
    GetLaptopDetailModule,
    GetTabletDetailModule,

    /// 3. COMPARE PRODUCT
    ComparePhoneModule,
    CompareLaptopModule,
    CompareTabletModule,

    /// 4. 
    GetProductPriceModule,

    // ADMIN-SESSION
    CategoryAdminModule,
    BrandAdminModule,
    ProductListAdminModule,
    ProductDetailAdminModule,
    ProductUpdateAdminModule,
    ProductCreateAdminModule,
    ProductVariantAdminModule,
    DashboardAdminModule,

    // MULTI-AGENT
    GetProductDetailModule,
    CompareProductModule,
    SearchProductMultiAgentModule,
    GetProductVariantsModule,
  ],
})
export class AppModule {}