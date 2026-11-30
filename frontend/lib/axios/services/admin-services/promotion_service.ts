import { adminAxios } from "../../admin-axios";

// CALL DIRECT API
// const PROMOTION_SERVICE_URL = "http://localhost:3008/api/v1/admin-session/promotion-service";

// CALL THROUGH API GATEWAY (NGINX)
const PROMOTION_SERVICE_URL =
  "http://localhost/api/v1/admin-session/promotion-service";

export const adminPromotionService = {
  // ======================================== PROMOTION MODULE =================================================//

  // 1. (GET) PROMOTION-LIST
  async getPromotionList(
    search?: string,
    type?: string,
    status?: string,
  ) {
    const response = await adminAxios.get(
      `${PROMOTION_SERVICE_URL}/promotion-list`,
      {
        params: {
          ...(search?.trim() && { search: search.trim() }),
          ...(type && { type }),
          ...(status && { status }),
        },
      },
    );

    return response.data;
  },

  // 2. (POST) CREATE PROMOTION
  async createPromotion(payload: {
    promotion_name: string;
    promotion_description: string;
    promotion_start_at: string;
    promotion_end_at: string;
    promotion_promotion_type_id: number;
  }) {
    const response = await adminAxios.post(
      `${PROMOTION_SERVICE_URL}/promotion`,
      payload,
    );

    return response.data;
  },

  // 3. (PATCH) UPDATE PROMOTION
  async updatePromotion(
    promotionId: number,
    payload: {
      promotion_name?: string;
      promotion_description?: string;
      promotion_start_at?: string;
      promotion_end_at?: string;
    },
  ) {
    const response = await adminAxios.patch(
      `${PROMOTION_SERVICE_URL}/promotion/${promotionId}`,
      payload,
    );

    return response.data;
  },

  // 4. (POST) ADD PROMOTION SKUS
  async addPromotionSkus(
    promotionId: number,
    payload: {
      skus: {
        promotion_sku_sku: string;
        promotion_sku_discount_value: number;
        promotion_sku_promotion_discount_type_id: number;
      }[];
    },
  ) {
    const response = await adminAxios.post(
      `${PROMOTION_SERVICE_URL}/promotion/${promotionId}/skus`,
      payload,
    );

    return response.data;
  },

  // 5. (PATCH) UPDATE PROMOTION SKU
  async updatePromotionSku(
    skuId: number,
    payload: {
      promotion_sku_discount_value?: number;
      promotion_sku_promotion_discount_type_id?: number;
    },
  ) {
    const response = await adminAxios.patch(
      `${PROMOTION_SERVICE_URL}/promotion-sku/${skuId}`,
      payload,
    );

    return response.data;
  },

  // 6. (DELETE) DELETE PROMOTION SKU
  async deletePromotionSku(skuId: number) {
    const response = await adminAxios.delete(
      `${PROMOTION_SERVICE_URL}/promotion-sku/${skuId}`,
    );

    return response.data;
  },
};