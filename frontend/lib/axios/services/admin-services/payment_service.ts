
import { adminAxios } from "../../admin-axios";

// CALL DIRECT API
// const PAYMENT_SERVICE_URL = "http://localhost:3009/api/v1/admin-session/payment-service";

// CALL THROUGH API GATEWAY (NGINX)
const PAYMENT_SERVICE_URL = "http://localhost/api/v1/admin-session/payment-service";

// ======================================================
// 1. TYPES
// ======================================================

export type DecimalValue = string | number;

export type PaymentStatusCode = "UNPAID" | "PAID";

export type PaymentMethodCode = "COD" | "MOMO" | "VNPAY";

export type PaymentTransactionStatusCode =
  | "PENDING"
  | "SUCCESS"
  | "FAILED"
  | "CANCELLED"
  | "EXPIRED";

// ======================================================
// 2. PAYMENT METHOD
// ======================================================

export type PaymentMethod = {
  payment_method_id: number;
  payment_method_code: PaymentMethodCode;
  payment_method_name: string;
  payment_method_status: boolean;
};

// ======================================================
// 3. PAYMENT STATUS
// ======================================================

export type PaymentStatus = {
  payment_status_id: number;
  payment_status_code: PaymentStatusCode;
  payment_status_name: string;
};

// ======================================================
// 4. PAYMENT TRANSACTION STATUS
// ======================================================

export type PaymentTransactionStatus = {
  payment_transaction_status_id: number;
  payment_transaction_status_code: PaymentTransactionStatusCode;
  payment_transaction_status_name: string;
};

// ======================================================
// 5. PAYMENT TRANSACTION
// ======================================================

export type PaymentTransaction = {
  payment_transaction_id: number;

  payment_transaction_transaction_code: string;

  payment_transaction_gateway_transaction_id: string | null;

  payment_transaction_gateway_response_code: string | null;

  payment_transaction_gateway_message: string | null;

  payment_transaction_created_at: string;

  payment_transaction_updated_at: string;

  payment_transaction_expired_at: string | null;

  payment_id: number;

  payment_transaction_status_id: number;

  payment_transaction_status: PaymentTransactionStatus;
};

// ======================================================
// 6. PAYMENT
// ======================================================

export type Payment = {
  payment_id: number;

  payment_order_id: number;

  payment_order_code: string;

  payment_user_id: number;

  payment_amount: DecimalValue;

  payment_currency: string;

  payment_created_at: string;

  payment_updated_at: string;

  payment_method_id: number;

  payment_status_id: number;

  payment_method: PaymentMethod;

  payment_status: PaymentStatus;
};

// ======================================================
// 7. PAYMENT LIST ITEM
// ======================================================

export type PaymentListItem = Payment & {
  _count: {
    payment_transaction: number;
  };
};

// ======================================================
// 8. PAYMENT DETAIL
// ======================================================

export type PaymentDetail = Payment & {
  payment_transaction: PaymentTransaction[];
};

// ======================================================
// 9. PAGINATION
// ======================================================

export type PaymentPagination = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

// ======================================================
// 10. GET PAYMENT LIST PARAMS
// ======================================================

export type GetPaymentListParams = {
  search?: string;
  status?: PaymentStatusCode;
  method?: PaymentMethodCode;
  page?: number;
  limit?: number;
};

// ======================================================
// 11. API RESPONSES
// ======================================================

export type GetPaymentListResponse = {
  success: boolean;
  message: string;
  data: PaymentListItem[];
  pagination: PaymentPagination;
};

export type GetPaymentDetailResponse = {
  success: boolean;
  message: string;
  data: PaymentDetail;
};

export type GetPaymentMethodListResponse = {
  success: boolean;
  message: string;
  total: number;
  data: PaymentMethod[];
};

// ======================================================
// 12. ADMIN PAYMENT SERVICE
// ======================================================

export const adminPaymentService = {

  // ========================================
  // PAYMENT_LIST MODULE
  // ========================================

  // 1. (GET) PAYMENT-LIST
  async getPaymentList(
    params: GetPaymentListParams = {},
    signal?: AbortSignal,
  ): Promise<GetPaymentListResponse> {

    const response =
      await adminAxios.get<GetPaymentListResponse>(
        `${PAYMENT_SERVICE_URL}/payment-list`,
        {
          params: {
            ...(params.search?.trim() && {
              search: params.search.trim(),
            }),

            ...(params.status && {
              status: params.status,
            }),

            ...(params.method && {
              method: params.method,
            }),

            page: params.page ?? 1,

            limit: params.limit ?? 10,
          },

          signal,
        },
      );

    return response.data;
  },

  // 2. (GET) PAYMENT-DETAIL
  async getPaymentDetail(
    paymentId: number,
    signal?: AbortSignal,
  ): Promise<GetPaymentDetailResponse> {

    const response =
      await adminAxios.get<GetPaymentDetailResponse>(
        `${PAYMENT_SERVICE_URL}/payment-detail/${paymentId}`,
        {
          signal,
        },
      );

    return response.data;
  },

  // ========================================
  // PAYMENT_METHOD MODULE
  // ========================================

  // 3. (GET) PAYMENT-METHOD-LIST
  async getPaymentMethodList(
    signal?: AbortSignal,
  ): Promise<GetPaymentMethodListResponse> {

    const response =
      await adminAxios.get<GetPaymentMethodListResponse>(
        `${PAYMENT_SERVICE_URL}/payment-method-list`,
        {
          signal,
        },
      );

    return response.data;
  },
};
