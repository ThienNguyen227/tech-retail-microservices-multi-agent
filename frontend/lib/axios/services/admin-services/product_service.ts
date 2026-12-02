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

  // 2. (GET) PRODUCT-DETAIL
  async getProductDetail(productId: string) {
    const response = await adminAxios.get(
      `${PRODUCT_SERVICE_URL}/product/${encodeURIComponent(productId)}`,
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

  // ======================================== BRAND MODULE ======================================== //

  // 1. (GET) BRAND-LIST
  async getBrandList(
    search?: string,
    categoryId?: string,
  ) {
    const response = await adminAxios.get(
      `${PRODUCT_SERVICE_URL}/brand-list`,
      {
        params: {
          ...(search?.trim() && { search: search.trim() }),
          ...(categoryId && { categoryId }),
        },
      },
    );

    return response.data;
  },

  // 2. (POST) CREATE BRAND
  async createBrand(payload: {
    id: string;
    name: string;
    slug: string;
    image: string;
    categoryId: string[];
  }) {
    const response = await adminAxios.post(
      `${PRODUCT_SERVICE_URL}/brand`,
      payload,
    );

    return response.data;
  },

  // 3. (PATCH) UPDATE BRAND
  async updateBrand(
    brandId: string,
    payload: {
      name?: string;
      slug?: string;
      image?: string;
      categoryId?: string[];
    },
  ) {
    const response = await adminAxios.patch(
      `${PRODUCT_SERVICE_URL}/brand/${encodeURIComponent(brandId)}`,
      payload,
    );

    return response.data;
  },

  // 4. (DELETE) DELETE BRAND
  async deleteBrand(brandId: string) {
    const response = await adminAxios.delete(
      `${PRODUCT_SERVICE_URL}/brand/${encodeURIComponent(brandId)}`,
    );

    return response.data;
  },

  // 5. (POST) UPLOAD BRAND IMAGE
  async uploadBrandImage(
    file: File,
    mode: "create" | "update",
  ) {
    const formData = new FormData();

    formData.append("file", file);

    const response = await adminAxios.post(
      `${PRODUCT_SERVICE_URL}/brand/image`,
      formData,
      {
        params: {
          mode,
        },
        headers: {
          "Content-Type": "multipart/form-data",
        },
      },
    );

    return response.data;
  },
};