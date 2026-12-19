import { adminAxios } from "../../../admin-axios";

// CALL DIRECT API
// const ORDER_SERVICE_URL = "http://localhost:3007/api/v1/admin-session/order-service";

// CALL THROUGH API GATEWAY (NGINX)
const ORDER_SERVICE_URL = "http://localhost/api/v1/admin-session/order-service";

// ======================================== TYPES ======================================== //

export interface OrderReportFilters {
  branchId?: number;
  startDate?: string;
  endDate?: string;
}

export interface OrderReportSummary {
  totalRevenue: string;
  averageOrderValue: string;
  revenueOrders: number;
  totalOrders: number;
  pendingOrders: number;
  processingOrders: number;
  completedOrders: number;
  cancelledOrders: number;
  failedOrders: number;
  cancellationRate: number;
  totalProductsSold: number;
}

export interface OrderReportDailyGrowth {
  date: string;
  totalOrders: number;
  revenue: string;
}

export interface OrderReportStatusDistribution {
  status: string;
  label: string;
  total: number;
}

export interface OrderReportBestSellingProduct {
  sku: string;
  productName: string;
  productImage: string;
  quantity: number;
}

export interface OrderReportResponse {
  success: boolean;
  message: string;

  data: {
    filters: {
      scope: "ALL" | "BRANCH";
      branchId: number | null;
      startDate: string;
      endDate: string;
    };

    summary: OrderReportSummary;

    charts: {
      dailyGrowth: OrderReportDailyGrowth[];
      statusDistribution: OrderReportStatusDistribution[];
      bestSellingProducts: OrderReportBestSellingProduct[];
    };

    generatedAt: string;
  };
}

// ======================================== REPORT SERVICE ======================================== //

export const adminOrderReportService = {
  // 1. (GET) ORDER REPORT
  async getReport(
    filters: OrderReportFilters = {},
  ): Promise<OrderReportResponse> {
    const response = await adminAxios.get<OrderReportResponse>(
      `${ORDER_SERVICE_URL}/report`,
      {
        params: {
          ...(filters.branchId !== undefined && {
            branchId: filters.branchId,
          }),

          ...(filters.startDate && {
            startDate: filters.startDate,
          }),

          ...(filters.endDate && {
            endDate: filters.endDate,
          }),
        },
      },
    );

    return response.data;
  },
};