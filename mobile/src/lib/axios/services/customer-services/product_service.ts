import { CUSTOMER_URLS } from '@/constants/api';
import { customerAxios } from '@/lib/axios/customer-axios';

export type ProductListFilters = {
  maxPrice?: string | number;
  ram?: string;
  storage?: string;
  ssd?: string;
};

export type SearchProduct = {
  _id: string;
  name: string;
  image?: string;
  variants: { slug: string; price: number }[];
};

export const customerProductService = {
  // ======================================== PRODUCT MODULE =================================================//

  // 1. (GET) PRODUCT LIST + FILTER
  async getProductList(
    category: string,
    brand?: string,
    filters: ProductListFilters = {},
  ) {
    const response = await customerAxios.get(
      `${CUSTOMER_URLS.product}/product-list`,
      {
        params: {
          category,
          ...(brand && { brand }),
          ...(filters.maxPrice !== undefined && filters.maxPrice !== '' && {
            maxPrice: filters.maxPrice,
          }),
          ...(filters.ram && { ram: filters.ram }),
          ...(filters.storage && { storage: filters.storage }),
          ...(filters.ssd && { ssd: filters.ssd }),
        },
      },
    );

    return response.data;
  },

  // 2. (GET) BRAND LIST
  async getBrandList(category: string) {
    const response = await customerAxios.get(
      `${CUSTOMER_URLS.product}/brand-list`,
      {
        params: {
          category,
        },
      },
    );

    return response.data;
  },

  // 3. (GET) PRODUCT DETAIL
  async getProductDetail(slug: string) {
    const response = await customerAxios.get(
      `${CUSTOMER_URLS.product}/product-detail`,
      {
        params: {
          name: slug,
        },
      },
    );

    return response.data;
  },

  // 4. (POST) COMPARE PHONES
  async comparePhones(ids: string[]) {
    const response = await customerAxios.post(
      `${CUSTOMER_URLS.product}/compare-phones`,
      {
        ids,
      },
    );

    return response.data;
  },

  // 5. (POST) COMPARE LAPTOPS
  async compareLaptops(ids: string[]) {
    const response = await customerAxios.post(
      `${CUSTOMER_URLS.product}/compare-laptops`,
      {
        ids,
      },
    );

    return response.data;
  },

  // 6. (POST) COMPARE TABLETS
  async compareTablets(ids: string[]) {
    const response = await customerAxios.post(
      `${CUSTOMER_URLS.product}/compare-tablets`,
      {
        ids,
      },
    );

    return response.data;
  },

  // 7. (GET) LATEST PRODUCTS BY CATEGORY
  async getLatestProducts(category: string, signal?: AbortSignal) {
    const response = await customerAxios.get(
      `${CUSTOMER_URLS.product}/latest-products`,
      { params: { category }, signal },
    );

    return response.data;
  },

  // 8. (GET) SEARCH PRODUCTS BY NAME
  async searchProducts(keyword: string, signal?: AbortSignal) {
    const response = await customerAxios.get<{ products: SearchProduct[] }>(
      `${CUSTOMER_URLS.product}/search-products`,
      { params: { keyword }, signal },
    );

    return response.data;
  },

  // 9. (GET) CATEGORY LIST
  async getCategoryList() {
    const response = await customerAxios.get(
      `${CUSTOMER_URLS.product}/category-list`,
    );

    return response.data;
  },
};
