import { customerAxios } from "../../customer-axios";

// CALL DIRECT API
// const PAYMENT_SERVICE_URL = "http://localhost:3009/api/v1/customer-session/payment-service";

// CALL THROUGH API GATEWAY (NGINX)
const PAYMENT_SERVICE_URL = "http://localhost/api/v1/customer-session/payment-service";

export type CreatePaymentDto = {
  order_id: number;
  payment_method_id: number;
};

export type CreatePaymentResponse = {
  payment: {
    payment_id: number;
    order_id: number;
    order_code: string;
    amount: string | number;
    currency: string;
    method: string;
    status: string;
  };
  transaction: {
    transaction_id: number;
    transaction_code: string;
    status: string;
  };
  payUrl: string | null;
  message: string;
};

export type GetTransactionStatusResponse = {
  orderId: number;
  paymentId: number;
  transactionId: number;
  transactionCode: string;
  transactionStatus: "PENDING" | "SUCCESS" | "FAILED" | "EXPIRED" | "CANCELLED";
  paymentStatus: "UNPAID" | "PAID";
  paymentMethod: "COD" | "MOMO" | "VNPAY";
  amount: string | number;
  currency: string;
  expiredAt: string | null;
};

export const customerPaymentService = {
  // 1. (POST) CREATE PAYMENT
  async createPayment(
    data: CreatePaymentDto,
  ): Promise<CreatePaymentResponse> {
    const response = await customerAxios.post<CreatePaymentResponse>(
      `${PAYMENT_SERVICE_URL}/payment`,
      data,
    );
    return response.data;
  },

  // 2. (GET) TRANSACTION STATUS
  async getTransactionStatus(
    transactionCode: string,
    signal?: AbortSignal,
  ): Promise<GetTransactionStatusResponse> {
    const response = await customerAxios.get<GetTransactionStatusResponse>(
      `${PAYMENT_SERVICE_URL}/transaction-status`,
      {
        params: { transactionCode },
        signal,
      },
    );
    return response.data;
  },
};
