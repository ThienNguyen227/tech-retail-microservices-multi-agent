import { adminAxios } from "../../admin-axios";

// CALL DIRECT API
// const PRODUCT_SERVICE_URL = "http://localhost:3003/api/v1/admin-session/product-service";

// CALL THROUGH API GATEWAY (NGINX)
const PRODUCT_SERVICE_URL = "http://localhost/api/v1/admin-session/product-service";

// ======================================== TYPES ======================================== //

export type SpecificationValue =
  | string
  | number
  | boolean
  | string[]
  | null;

export type ProductSpecificationPayload = Record<
  string,
  SpecificationValue
>;

// CREATE PRODUCT VARIANT
export type CreateProductVariantPayload = {
  sku: string;
  slug: string;

  // PHONE & TABLET
  storage?: string;

  // LAPTOP
  ram?: string;
  ssd?: string;

  color: string;
  colorSlug: string;
  price: number;
  images: string[];
};

// UPDATE PRODUCT VARIANT
export type UpdateProductVariantPayload = {
  sku: string;
  price?: number;
  images?: string[];
};

// UPDATE PRODUCT
export type UpdateProductPayload = {
  // COMMON INFORMATION
  name?: string;
  slug?: string;
  brandId?: string;
  image?: string;

  // SUMMARY SPECIFICATIONS
  screenTech?: string | null;
  screenSize?: string | null;
  ram?: string | null;
  ssd?: string | null;

  // PRODUCT VARIANTS
  variants?: UpdateProductVariantPayload[];

  // PHONE SPECIFICATIONS
  specifications?: ProductSpecificationPayload;
  performanceAndStorage?: ProductSpecificationPayload;
  cameraAndScreen?: ProductSpecificationPayload;

  // LAPTOP SPECIFICATIONS
  processor?: ProductSpecificationPayload;
  graphics?: ProductSpecificationPayload;
  display?: ProductSpecificationPayload;
  connectivityAndExpansion?: ProductSpecificationPayload;
  dimensionsAndBattery?: ProductSpecificationPayload;

  // TABLET SPECIFICATIONS
  screen?: ProductSpecificationPayload;
  operatingSystemAndCpu?: ProductSpecificationPayload;
  rearCamera?: ProductSpecificationPayload;
  frontCamera?: ProductSpecificationPayload;

  // SHARED SPECIFICATIONS
  memoryAndStorage?: ProductSpecificationPayload;
  batteryAndCharge?: ProductSpecificationPayload;
  utilities?: ProductSpecificationPayload;
  connectivity?: ProductSpecificationPayload;
  designAndMaterials?: ProductSpecificationPayload;
};

// CREATE PRODUCT
export type CreateProductPayload = {
  // COMMON INFORMATION
  name: string;
  slug: string;
  categoryId: string;
  brandId: string;
  image: string;

  // SUMMARY SPECIFICATIONS
  screenTech?: string;
  screenSize?: string;
  ram?: string;
  ssd?: string;

  // PRODUCT VARIANTS
  variants: CreateProductVariantPayload[];

  // PHONE SPECIFICATIONS
  specifications?: ProductSpecificationPayload;
  performanceAndStorage?: ProductSpecificationPayload;
  cameraAndScreen?: ProductSpecificationPayload;

  // LAPTOP SPECIFICATIONS
  processor?: ProductSpecificationPayload;
  graphics?: ProductSpecificationPayload;
  display?: ProductSpecificationPayload;
  connectivityAndExpansion?: ProductSpecificationPayload;
  dimensionsAndBattery?: ProductSpecificationPayload;

  // TABLET SPECIFICATIONS
  screen?: ProductSpecificationPayload;
  operatingSystemAndCpu?: ProductSpecificationPayload;
  rearCamera?: ProductSpecificationPayload;
  frontCamera?: ProductSpecificationPayload;

  // SHARED SPECIFICATIONS
  memoryAndStorage?: ProductSpecificationPayload;
  batteryAndCharge?: ProductSpecificationPayload;
  utilities?: ProductSpecificationPayload;
  connectivity?: ProductSpecificationPayload;
  designAndMaterials?: ProductSpecificationPayload;
};

// UPLOAD PRODUCT IMAGE RESPONSE
export type UploadProductImageResponse = {
  success: boolean;
  message: string;
  data: {
    fileName: string;
    image: string;
    url: string;
    size: number;
    mimeType: string;
  };
};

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

  // ======================================== PRODUCT CREATE MODULE ======================================== //

  // 1. (POST) CREATE PRODUCT
  async createProduct(payload: CreateProductPayload) {
    const response = await adminAxios.post(
      `${PRODUCT_SERVICE_URL}/product`,
      payload,
    );

    return response.data;
  },

  // 2. (POST) UPLOAD NEW PRODUCT IMAGE
  async uploadNewProductImage(
    file: File,
  ): Promise<UploadProductImageResponse> {
    const formData = new FormData();

    formData.append("file", file);

    const response = await adminAxios.post<UploadProductImageResponse>(
      `${PRODUCT_SERVICE_URL}/product/image`,
      formData,
      {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      },
    );

    return response.data;
  },

  // ======================================== PRODUCT UPDATE MODULE ======================================== //

  // 1. (PATCH) UPDATE PRODUCT
  async updateProduct(
    productId: string,
    payload: UpdateProductPayload,
  ) {
    const response = await adminAxios.patch(
      `${PRODUCT_SERVICE_URL}/product/${encodeURIComponent(productId)}`,
      payload,
    );

    return response.data;
  },

  // 2. (POST) UPLOAD PRODUCT IMAGE
  async uploadProductImage(
    productId: string,
    file: File,
  ): Promise<UploadProductImageResponse> {
    const formData = new FormData();

    formData.append("file", file);

    const response = await adminAxios.post<UploadProductImageResponse>(
      `${PRODUCT_SERVICE_URL}/product/${encodeURIComponent(productId)}/image`,
      formData,
      {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      },
    );

    return response.data;
  },

  // ======================================== PRODUCT VARIANT MODULE ======================================== //

  // 1. (POST) CREATE PRODUCT VARIANT
  async createProductVariant(
    productId: string,
    payload: CreateProductVariantPayload,
  ) {
    const response = await adminAxios.post(
      `${PRODUCT_SERVICE_URL}/product/${encodeURIComponent(productId)}/variant`,
      payload,
    );

    return response.data;
  },

  // 2. (DELETE) DELETE PRODUCT VARIANT
  async deleteProductVariant(
    productId: string,
    sku: string,
  ) {
    const response = await adminAxios.delete(
      `${PRODUCT_SERVICE_URL}/product/${encodeURIComponent(productId)}/variant/${encodeURIComponent(sku)}`,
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