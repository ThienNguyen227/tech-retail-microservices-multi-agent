import { CUSTOMER_URLS } from '@/constants/api';
import { customerAxios } from '@/lib/axios/customer-axios';

export const customerPromotionService = {
  // ======================================== PROMOTION MODULE =================================================//

  // 1. (GET) DIRECT DISCOUNT BY SKU
  async getDirectDiscount(sku: string) {
    const response = await customerAxios.get(
      `${CUSTOMER_URLS.promotion}/direct-discount`,
      {
        params: { sku },
      },
    );

    return response.data;
  },

  // 2. (POST) GET DIRECT DISCOUNTS BY MULTIPLE SKUS
  async getDirectDiscounts(skus: string[]) {
    const response = await customerAxios.post(
      `${CUSTOMER_URLS.promotion}/direct-discounts`,
      { skus },
    );

    return response.data;
  },

  // 3. (GET) GET ALL COUPONS
  async getAllCoupons() {
    const response = await customerAxios.get(
      `${CUSTOMER_URLS.promotion}/coupons`,
    );

    return response.data;
  },

  // 4. (GET) GET ALL ACTIVE PROMOTIONS
  async getAllPromotions() {
    const response = await customerAxios.get(
      `${CUSTOMER_URLS.promotion}/promotion-list`,
    );

    return response.data;
  },
};
