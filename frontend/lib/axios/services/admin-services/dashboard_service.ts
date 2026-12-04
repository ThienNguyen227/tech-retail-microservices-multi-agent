
import { adminAxios } from "../../admin-axios";

// ======================================================
// SERVICE URL
// ======================================================

// CALL DIRECT API
// const USER_SERVICE_URL = "http://localhost:3001/api/v1/admin-session/user-service";
// const CUSTOMER_SERVICE_URL = "http://localhost:3002/api/v1/admin-session/customer-service";
// const PRODUCT_SERVICE_URL = "http://localhost:3003/api/v1/admin-session/product-service";
// const INVENTORY_SERVICE_URL = "http://localhost:3006/api/v1/admin-session/inventory-service";
// const ORDER_SERVICE_URL = "http://localhost:3007/api/v1/admin-session/order-service";

// CALL THROUGH API GATEWAY (NGINX)
const USER_SERVICE_URL = "http://localhost/api/v1/admin-session/user-service";

const CUSTOMER_SERVICE_URL = "http://localhost/api/v1/admin-session/customer-service";

const PRODUCT_SERVICE_URL = "http://localhost/api/v1/admin-session/product-service";

const INVENTORY_SERVICE_URL = "http://localhost/api/v1/admin-session/inventory-service";

const ORDER_SERVICE_URL = "http://localhost/api/v1/admin-session/order-service";

// ======================================================
// 1. USER SERVICE DASHBOARD TYPES
// ======================================================

export type UserDashboardSummary = {
    totalUsers: number;
    totalEmployees: number;
    activeUsers: number;
    inactiveUsers: number;
    blockedUsers: number;
    newUsersThisMonth: number;
};

export type UserRegistrationGrowth = {
    year: number;
    month: number;
    label: string;
    total: number;
};

export type UserRoleDistribution = {
    role: string;
    total: number;
};

export type UserDashboardResponse = {
    success: boolean;
    message: string;

    data: {
        summary: UserDashboardSummary;

        charts: {
            registrationGrowth: UserRegistrationGrowth[];
            roleDistribution: UserRoleDistribution[];
        };

        generatedAt: string;
    };
};

// ======================================================
// 2. CUSTOMER SERVICE DASHBOARD TYPES
// ======================================================

export type CustomerDashboardSummary = {
    totalCustomers: number;
    activeCustomers: number;
    inactiveCustomers: number;
    blockedCustomers: number;
    newCustomersThisMonth: number;
};

export type CustomerGrowth = {
    year: number;
    month: number;
    label: string;
    total: number;
};

export type CustomerGenderCode =
    | "MALE"
    | "FEMALE"
    | "OTHER"
    | "UNKNOWN";

export type CustomerGenderDistribution = {
    gender: CustomerGenderCode;
    label: string;
    total: number;
};

export type CustomerDashboardResponse = {
    success: boolean;
    message: string;

    data: {
        summary: CustomerDashboardSummary;

        charts: {
            customerGrowth: CustomerGrowth[];
            genderDistribution: CustomerGenderDistribution[];
        };

        generatedAt: string;
    };
};

// ======================================================
// 3. PRODUCT SERVICE DASHBOARD TYPES
// ======================================================

export type ProductDashboardSummary = {
    totalProducts: number;
    totalVariants: number;
    totalBrands: number;
    totalCategories: number;
};

export type ProductCategoryDistribution = {
    categoryId: string;
    categoryName: string;
    total: number;
};

export type ProductBrandDistribution = {
    brandId: string;
    brandName: string;
    total: number;
};

export type ProductVariantDistribution = {
    categoryId: string;
    categoryName: string;
    total: number;
};

export type ProductDashboardResponse = {
    success: boolean;
    message: string;

    data: {
        summary: ProductDashboardSummary;

        charts: {
            categoryDistribution: ProductCategoryDistribution[];
            brandDistribution: ProductBrandDistribution[];
            variantDistribution: ProductVariantDistribution[];
        };

        generatedAt: string;
    };
};

// ======================================================
// 4. INVENTORY SERVICE DASHBOARD TYPES
// ======================================================

// 4.1. INVENTORY SUMMARY

export type InventoryDashboardSummary = {
    totalWarehouses: number;
    totalSkus: number;
    totalStockQuantity: number;
    availableSerials: number;
    reservedSerials: number;
    outOfStockSkus: number;
};

// 4.2. SERIAL STATUS DISTRIBUTION

export type InventorySerialStatusDistribution = {
    status: string;
    label: string;
    total: number;
};

// 4.3. MONTHLY STOCK MOVEMENT

export type InventoryStockMovement = {
    year: number;
    month: number;
    label: string;
    importQuantity: number;
    exportQuantity: number;
};

// 4.4. BRANCH STOCK DISTRIBUTION

export type InventoryBranchStockDistribution = {
    inventoryId: number;
    branchId: number;
    branchName: string;
    total: number;
};

// 4.5. LOW STOCK STATUS

export type InventoryLowStockStatus =
    | "OUT_OF_STOCK"
    | "LOW_STOCK";

// 4.6. LOW STOCK ITEM

export type InventoryLowStockItem = {
    inventoryId: number;
    branchId: number;
    inventorySkuId: number;
    sku: string;
    quantity: number;
    status: InventoryLowStockStatus;
};

// 4.7. LOW STOCK ALERT

export type InventoryLowStockAlert = {
    threshold: number;
    total: number;
    items: InventoryLowStockItem[];
};

// 4.8. INVENTORY DASHBOARD RESPONSE

export type InventoryDashboardResponse = {
    success: boolean;
    message: string;

    data: {
        summary: InventoryDashboardSummary;

        charts: {
            serialStatusDistribution: InventorySerialStatusDistribution[];

            stockMovement: InventoryStockMovement[];

            branchStockDistribution: InventoryBranchStockDistribution[];
        };

        alerts: {
            lowStock: InventoryLowStockAlert;
        };

        generatedAt: string;
    };
};

// ======================================================
// 5. ORDER SERVICE DASHBOARD TYPES
// ======================================================

// 5.1. ORDER SUMMARY

export type OrderDashboardSummary = {
    totalOrders: number;
    newOrdersThisMonth: number;
    pendingOrders: number;
    processingOrders: number;
    completedOrders: number;
    cancelledOrders: number;
    failedOrders: number;
    totalRevenue: string;
};

// 5.2. MONTHLY ORDER GROWTH

export type OrderGrowth = {
    year: number;
    month: number;
    label: string;
    total: number;
};

// 5.3. MONTHLY REVENUE GROWTH

export type OrderRevenueGrowth = {
    year: number;
    month: number;
    label: string;
    revenue: string;
};

// 5.4. ORDER STATUS DISTRIBUTION

export type OrderStatusDistribution = {
    status: string;
    label: string;
    total: number;
};

// 5.5. DELIVERY METHOD DISTRIBUTION

export type OrderDeliveryMethodDistribution = {
    method: string;
    label: string;
    total: number;
};

// 5.6. BEST SELLING PRODUCT

export type OrderBestSellingProduct = {
    sku: string;
    productName: string;
    productImage: string;
    quantity: number;
};

// 5.7. ORDER DASHBOARD RESPONSE

export type OrderDashboardResponse = {
    success: boolean;
    message: string;

    data: {
        summary: OrderDashboardSummary;

        charts: {
            orderGrowth: OrderGrowth[];

            revenueGrowth: OrderRevenueGrowth[];

            statusDistribution: OrderStatusDistribution[];

            deliveryMethodDistribution: OrderDeliveryMethodDistribution[];

            bestSellingProducts: OrderBestSellingProduct[];
        };

        generatedAt: string;
    };
};

// ======================================================
// ADMIN DASHBOARD SERVICE
// ======================================================

export const adminDashboardService = {

    // ========================================
    // 1. USER SERVICE
    // ========================================

    // 1.1. (GET) USER DASHBOARD
    async getUserDashboard(
        signal?: AbortSignal,
    ): Promise<UserDashboardResponse> {

        const response = await adminAxios.get<UserDashboardResponse>(
            `${USER_SERVICE_URL}/dashboard`,
            {
                signal,
            },
        );

        return response.data;
    },

    // ========================================
    // 2. CUSTOMER SERVICE
    // ========================================

    // 2.1. (GET) CUSTOMER DASHBOARD
    async getCustomerDashboard(
        signal?: AbortSignal,
    ): Promise<CustomerDashboardResponse> {

        const response = await adminAxios.get<CustomerDashboardResponse>(
            `${CUSTOMER_SERVICE_URL}/dashboard`,
            {
                signal,
            },
        );

        return response.data;
    },

    // ========================================
    // 3. PRODUCT SERVICE
    // ========================================

    // 3.1. (GET) PRODUCT DASHBOARD
    async getProductDashboard(
        signal?: AbortSignal,
    ): Promise<ProductDashboardResponse> {

        const response = await adminAxios.get<ProductDashboardResponse>(
            `${PRODUCT_SERVICE_URL}/dashboard`,
            {
                signal,
            },
        );

        return response.data;
    },

    // ========================================
    // 4. INVENTORY SERVICE
    // ========================================

    // 4.1. (GET) INVENTORY DASHBOARD
    async getInventoryDashboard(
        signal?: AbortSignal,
    ): Promise<InventoryDashboardResponse> {

        const response = await adminAxios.get<InventoryDashboardResponse>(
            `${INVENTORY_SERVICE_URL}/dashboard`,
            {
                signal,
            },
        );

        return response.data;
    },

    // ========================================
    // 5. ORDER SERVICE
    // ========================================

    // 5.1. (GET) ORDER DASHBOARD
    async getOrderDashboard(
        signal?: AbortSignal,
    ): Promise<OrderDashboardResponse> {

        const response = await adminAxios.get<OrderDashboardResponse>(
            `${ORDER_SERVICE_URL}/dashboard`,
            {
                signal,
            },
        );

        return response.data;
    },

};
