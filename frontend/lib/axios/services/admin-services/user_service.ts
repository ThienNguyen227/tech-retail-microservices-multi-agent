import { adminAxios } from "../../admin-axios";

// CALL DIRECT API
// const USER_SERVICE_URL = "http://localhost:3001/api/v1/admin-session/user-service";

// CALL THROUGH API GATEWAY (NGINX)
const USER_SERVICE_URL = "http://localhost/api/v1/admin-session/user-service";

export type MyPermissionResponse = {
    user_id: string;
    roles: string[];
    employee_branch_id: number | null;
    permissions: string[];
};

export type BranchEmployee = {
    employee_id: string;
    employee_code: string;
    employee_full_name: string;
    employee_gender: string;
    employee_status: string;
    employee_branch_id: number;
    employee_created_at: string;
    user: {
        user_id: string;
        user_name: string;
        user_email: string;
        user_phone: string;
        user_status: string;
        roles: string[];
    };
};

export type BranchEmployeeListResponse = {
    employee_branch_id: number;
    data: BranchEmployee[];
};

export const adminUserService = {
    // 1. GET PROFILE
    async getProfile() {
        const response = await adminAxios.get(`${USER_SERVICE_URL}/profile`);
        return response.data;
    },

    // 2. UPDATE PROFILE
    async updateProfile(data: {user_name?: string; user_phone?: string;}) {
        const response = await adminAxios.patch(`${USER_SERVICE_URL}/profile`, data);
        return response.data;
    },

    // 3. GET USER LIST - SEARCH & FILTER
    async getUserList(params?: {search?: string; role?: string; status?: string;}) {
        const response = await adminAxios.get(`${USER_SERVICE_URL}/user-list`, {params});
        return response.data;
    },

    // 4. UPDATE USER STATUS - KHÓA / MỞ KHÓA TÀI KHOẢN
    async updateUserStatus(data: {targetUserId: string; status: "ACTIVE" | "INACTIVE" | "BLOCKED";}) {
        const response = await adminAxios.patch(`${USER_SERVICE_URL}/status`, data);
        return response.data;
    },

    // 5. CREATE EMPLOYEE
    async createEmployee(data: {
        user_name: string;
        user_email: string;
        user_phone: string;
        user_password: string;
        user_status: string;
        role_name: string;
        employee_full_name: string;
        employee_gender: string;
        employee_date_of_birth: string;
        employee_address: string;
        employee_status: string;
    }) {
        const response = await adminAxios.post(`${USER_SERVICE_URL}/employee`, data);
        return response.data;
    },

    // 6. LOGOUT ADMIN
    async logout() {
        const sessionId = sessionStorage.getItem("adminSessionId");
        const response = await adminAxios.post(`${USER_SERVICE_URL}/logout`, { session_id: sessionId });
        return response.data;
    },

    // 7. UPDATE USER - CẬP NHẬT THÔNG TIN VÀ VAI TRÒ TÀI KHOẢN
    async updateUser(data: {
        targetUserId: string;
        user_name: string;
        user_email: string;
        user_phone: string;
        roles: string[];
    }) {
        const response = await adminAxios.patch(`${USER_SERVICE_URL}/user`, data);
        return response.data;
    },

    // ========================================= EMPLOYEE ========================================================//

    // 8. (GET) EMPLOYEE-LIST FOR ROLE: ADMIN
    async getEmployeeList(params?: {search?: string; role?: string; gender?: string; status?: string; branchId?: number;}) {
        const response = await adminAxios.get(`${USER_SERVICE_URL}/employee-list`, { params });
        return response.data;
    },

    // 9. (PATCH) EMPLOYEE-LIST FOR ROLE: ADMIN
    async updateEmployee(employeeId: string, data: {
        employee_code?: string;
        employee_full_name?: string;
        employee_gender?: string;
        employee_date_of_birth?: string;
        employee_address?: string;
        employee_status?: string;
        employee_branch_id?: number | null;
        roles?: string[];
    }) {
        const response = await adminAxios.patch(`${USER_SERVICE_URL}/employee-list/${encodeURIComponent(employeeId)}`, data);
        return response.data;
    },

    // 10. (GET) EMPLOYEE-INFORMATION FOR ROLE: EMPLOYEE AND MANAGER
    async getEmployeeInformation() {
        const response = await adminAxios.get(`${USER_SERVICE_URL}/employee-information`);
        return response.data;
    },

    // 11. (PATCH) EMPLOYEE-INFORMATION FOR ROLE: EMPLOYEE AND MANAGER
    async updateEmployeeInformation(data: {
        employee_full_name?: string;
        employee_gender?: string;
        employee_date_of_birth?: string;
        employee_address?: string;
    }) {
        const response = await adminAxios.patch(`${USER_SERVICE_URL}/employee-information`, data);
        return response.data;
    },

    // 12. (GET) MY PERMISSIONS
    async getMyPermissions(): Promise<MyPermissionResponse> {
        const response = await adminAxios.get<MyPermissionResponse>(
            `${USER_SERVICE_URL}/my-permissions`
        );
        return response.data;
    },

    // 13. (GET) BRANCH EMPLOYEE LIST FOR ROLE: MANAGER
    async getBranchEmployeeList(signal?: AbortSignal): Promise<BranchEmployeeListResponse> {
        const response = await adminAxios.get<BranchEmployeeListResponse>(
            `${USER_SERVICE_URL}/branch-employee-list`,
            { signal }
        );
        return response.data;
    },
};
