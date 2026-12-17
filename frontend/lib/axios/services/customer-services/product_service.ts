import { customerAxios } from "../../customer-axios";

// CALL DIRECT API
// const PRODUCT_SERVICE_URL = "http://localhost:3003/api/v1/customer-session/product-service";

// CALL THROUGH API GATEWAY (NGINX)
const PRODUCT_SERVICE_URL = "http://localhost/api/v1/customer-session/product-service";

export type ProductListFilters = {
  maxPrice?: string | number;
  ram?: string;
  storage?: string;
  ssd?: string;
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
      `${PRODUCT_SERVICE_URL}/product-list`,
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
      `${PRODUCT_SERVICE_URL}/brand-list`,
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
      `${PRODUCT_SERVICE_URL}/product-detail`,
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
      `${PRODUCT_SERVICE_URL}/compare-phones`,
      {
        ids,
      },
    );

    return response.data;
  },

  // 5. (POST) COMPARE LAPTOPS
  async compareLaptops(ids: string[]) {
    const response = await customerAxios.post(
      `${PRODUCT_SERVICE_URL}/compare-laptops`,
      {
        ids,
      },
    );

    return response.data;
  },

  // 6. (POST) COMPARE TABLETS
  async compareTablets(ids: string[]) {
    const response = await customerAxios.post(
      `${PRODUCT_SERVICE_URL}/compare-tablets`,
      {
        ids,
      },
    );

    return response.data;
  },

  // 7. (GET) LATEST PRODUCTS BY CATEGORY
  async getLatestProducts(category: string) {
    const response = await customerAxios.get(
      `${PRODUCT_SERVICE_URL}/latest-products`,
      {
        params: {
          category,
        },
      },
    );

    return response.data;
  },

  // 8. (GET) SEARCH PRODUCTS BY NAME
  async searchProducts(keyword: string) {
    const response = await customerAxios.get(
      `${PRODUCT_SERVICE_URL}/search-products`,
      {
        params: {
          keyword,
        },
      },
    );

    return response.data;
  },

  // 9. (GET) CATEGORY LIST
  async getCategoryList() {
    const response = await customerAxios.get(
      `${PRODUCT_SERVICE_URL}/category-list`,
    );

    return response.data;
  },
};
