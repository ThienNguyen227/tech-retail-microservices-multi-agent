import { Controller, Get, HttpStatus, Param, Post, Query, Body } from '@nestjs/common';
import { ProductService } from './product.service';

@Controller('api/v1/customer-session/product-service')
export class ProductController 
{
  constructor(private readonly productService: ProductService) {}

  // 1.
  // GET http://localhost:3003/api/v1/products?category=slug
  // @Get('product-list')
  // async getProductListByCategorySlug(@Query('category') categorySlug: string, @Query('brand') brandSlug?: string) {
  //   return this.productService.getProductListByCategorySlug(categorySlug, brandSlug);
  // }
  // 1. GET -> PRODUCT LIST + FILTER
  @Get('product-list')
  async getProductListByCategorySlug(
    @Query('category') categorySlug: string,
    @Query('brand') brandSlug?: string,
    @Query('maxPrice') maxPrice?: string,
    @Query('ram') ram?: string,
    @Query('storage') storage?: string,
    @Query('ssd') ssd?: string,
  ) {
    return this.productService.getProductListByCategorySlug(
      categorySlug,
      brandSlug,
      maxPrice,
      ram,
      storage,
      ssd,
    );
  }

  // 2.
  // GET http://localhost:3003/api/v1/products/brands?category=slug
  @Get('brand-list')
  async getBrandListByCategorySlug(@Query('category') slug: string) {
    return this.productService.getBrandListByCategorySlug(slug);
  }

  // 3.
  // GET http://localhost:3003/api/v1/products/product-detail?name=slug
  @Get('product-detail')
  async getProductDetailBySlug(@Query('name') slug:string){
    return this.productService.getProductDetailBySlug(slug);
  }

  // 4.
  @Post('compare-phones')
  async comparePhones(@Body() body: {ids: string[]}) {
    return this.productService.comparePhones(body.ids);
  }
  
  // 5. POST -> compare laptops
  @Post('compare-laptops')
  async compareLaptops(@Body() body: { ids: string[] }) {
    return this.productService.compareLaptops(body.ids);
  }

  // 6. POST -> compare tablets
  @Post('compare-tablets')
  async compareTablets(@Body() body: { ids: string[] }) {
    return this.productService.compareTablets(body.ids);
  }

  // 7. GET -> latest product
  @Get('latest-products')
  async getLatestProductsByCategorySlug(
    @Query('category') categorySlug: string,
  ) {
    return this.productService.getLatestProductsByCategorySlug(
      categorySlug,
    );
  }

  // 8. GET -> SEARCH PRODUCTS BY NAME
  @Get('search-products')
  async searchProducts(
    @Query('keyword') keyword: string,
  ) {
    return this.productService.searchProducts(keyword);
  }

  // 9. (GET) CATEGORY LIST
  @Get('category-list')
  async getCategoryList() {
    return this.productService.getCategoryList();
  }
}