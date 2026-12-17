const API_HOST = process.env.EXPO_PUBLIC_API_HOST;

if (!API_HOST) {
  throw new Error('EXPO_PUBLIC_API_HOST chưa được cấu hình.');
}

export const CUSTOMER_URLS = {
  user: `${API_HOST}/api/v1/customer-session/user-service`,
  customer: `${API_HOST}/api/v1/customer-session/customer-service`,
  product: `${API_HOST}/api/v1/customer-session/product-service`,
  order: `${API_HOST}/api/v1/customer-session/order-service`,
  cart: `${API_HOST}/api/v1/customer-session/cart-service`,
  inventory: `${API_HOST}/api/v1/customer-session/inventory-service`,
  branch: `${API_HOST}/api/v1/customer-session/branch-service`,
  warranty: `${API_HOST}/api/v1/customer-session/warranty-service`,
  promotion: `${API_HOST}/api/v1/customer-session/promotion-service`,
  payment: `${API_HOST}/api/v1/customer-session/payment-service`,
  aiMultiAgent: `${API_HOST}/api/v1/customer-session/ai-service-multi-agent`,
} as const;

export const AI_SERVICE_URL = `${API_HOST}:8000/api/v1/ai-service`;
export const FRONTEND_ASSET_URL = `${API_HOST}:3000`;
