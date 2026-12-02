import { adminAxios } from "../../admin-axios";

// CALL DIRECT API
// const PRODUCT_SERVICE_URL = "http://localhost:3003/api/v1/admin-session/product-service";

// CALL THROUGH API GATEWAY (NGINX)
const PRODUCT_SERVICE_URL = "http://localhost/api/v1/admin-session/product-service";

export const adminProductService = {

  // ======================================== PRODUCT LIST MODULE ======================================== //

  // 1. (GET) PRODUCT-LIST
  async getProductList(
    search?: string,
    categoryId?: string,
    brandId?: string,
    page: number = 1,
    pageSize: number = 10,
  ) {
    const response = await adminAxios.get(
      `${PRODUCT_SERVICE_URL}/product-list`,
      {
        params: {
          ...(search?.trim() && { search: search.trim() }),
          ...(categoryId && { categoryId }),
          ...(brandId && { brandId }),
          page,
          pageSize,
        },
      },
    );

    return response.data;
  },

  // ======================================== CATEGORY MODULE ======================================== //

  // 1. (GET) CATEGORY-LIST
  async getCategoryList(search?: string) {
    const response = await adminAxios.get(
      `${PRODUCT_SERVICE_URL}/category-list`,
      {
        params: {
          ...(search?.trim() && { search: search.trim() }),
        },
      },
    );

    return response.data;
  },

  // 2. (POST) CREATE CATEGORY
  async createCategory(payload: {
    id: string;
    name: string;
    slug: string;
    description: string;
  }) {
    const response = await adminAxios.post(
      `${PRODUCT_SERVICE_URL}/category`,
      payload,
    );

    return response.data;
  },

  // 3. (PATCH) UPDATE CATEGORY
  async updateCategory(
    categoryId: string,
    payload: {
      name?: string;
      slug?: string;
      description?: string;
    },
  ) {
    const response = await adminAxios.patch(
      `${PRODUCT_SERVICE_URL}/category/${encodeURIComponent(categoryId)}`,
      payload,
    );

    return response.data;
  },

  // 4. (DELETE) DELETE CATEGORY
  async deleteCategory(categoryId: string) {
    const response = await adminAxios.delete(
      `${PRODUCT_SERVICE_URL}/category/${encodeURIComponent(categoryId)}`,
    );

    return response.data;
  },
};