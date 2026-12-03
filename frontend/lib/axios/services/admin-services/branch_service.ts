import { adminAxios } from "../../admin-axios";

// CALL DIRECT API
// const BRANCH_SERVICE_URL = "http://localhost:3005/api/v1/admin-session/branch-service";

// CALL THROUGH API GATEWAY (NGINX)
const BRANCH_SERVICE_URL = "http://localhost/api/v1/admin-session/branch-service";

// ========================================
// TYPES
// ========================================

export type BranchStatus =
  | "ACTIVE"
  | "INACTIVE"
  | "CLOSED";

export type DayOfWeek =
  | "MONDAY"
  | "TUESDAY"
  | "WEDNESDAY"
  | "THURSDAY"
  | "FRIDAY"
  | "SATURDAY"
  | "SUNDAY";

// ========================================
// DTO: CREATE BRANCH
// ========================================

export type CreateBranchDto = {
  branch_code: string;
  branch_name: string;
  branch_phone: string;
  branch_email: string;
};

// ========================================
// DTO: UPDATE BRANCH
// ========================================

export type UpdateBranchDto = Partial<CreateBranchDto>;

// ========================================
// DTO: UPDATE BRANCH STATUS
// ========================================

export type UpdateBranchStatusDto = {
  branch_status: BranchStatus;
};

// ========================================
// DTO: UPSERT BRANCH ADDRESS
// ========================================

export type UpsertBranchAddressDto = {
  branch_address_address_line: string;
  branch_address_ward: string;
  branch_address_province: string;
};

// ========================================
// DTO: BUSINESS HOUR ITEM
// ========================================

export type BusinessHourItemDto = {
  branch_business_hour_day_of_week: DayOfWeek;
  branch_business_hour_open_time: string | null;
  branch_business_hour_close_time: string | null;
  branch_business_hour_is_closed: boolean;
};

// ========================================
// DTO: UPDATE BUSINESS HOURS
// ========================================

export type UpdateBranchBusinessHoursDto = {
  businessHours: BusinessHourItemDto[];
};

// ========================================
// ADMIN BRANCH SERVICE
// ========================================

export const adminBranchService = {
  // ======================================== BRANCH_MANAGEMENT MODULE =================================================//

  // 1. (GET) BRANCH LIST
  async getBranchList(
    search?: string,
    status?: BranchStatus,
    page: number = 1,
    limit: number = 20,
  ) {
    const response = await adminAxios.get(
      `${BRANCH_SERVICE_URL}/branch-list`,
      {
        params: {
          ...(search?.trim() && {
            search: search.trim(),
          }),
          ...(status && { status }),
          page,
          limit,
        },
      },
    );

    return response.data;
  },

  // 2. (GET) BRANCH DETAIL
  async getBranchDetail(branchId: string) {
    const response = await adminAxios.get(
      `${BRANCH_SERVICE_URL}/branch-detail/${encodeURIComponent(branchId)}`,
    );

    return response.data;
  },

  // 3. (POST) CREATE BRANCH
  async createBranch(dto: CreateBranchDto) {
    const response = await adminAxios.post(
      `${BRANCH_SERVICE_URL}/branch`,
      dto,
    );

    return response.data;
  },

  // 4. (PATCH) UPDATE BRANCH
  async updateBranch(
    branchId: string,
    dto: UpdateBranchDto,
  ) {
    const response = await adminAxios.patch(
      `${BRANCH_SERVICE_URL}/branch/${encodeURIComponent(branchId)}`,
      dto,
    );

    return response.data;
  },

  // 5. (PATCH) UPDATE BRANCH STATUS
  async updateBranchStatus(
    branchId: string,
    dto: UpdateBranchStatusDto,
  ) {
    const response = await adminAxios.patch(
      `${BRANCH_SERVICE_URL}/branch/${encodeURIComponent(branchId)}/status`,
      dto,
    );

    return response.data;
  },

  // ======================================== BRANCH_ADDRESS MODULE =================================================//

  // 1. (PUT) CREATE OR UPDATE BRANCH ADDRESS
  async upsertBranchAddress(
    branchId: string,
    dto: UpsertBranchAddressDto,
  ) {
    const response = await adminAxios.put(
      `${BRANCH_SERVICE_URL}/branch/${encodeURIComponent(branchId)}/address`,
      dto,
    );

    return response.data;
  },

  // ======================================== BRANCH_BUSINESS_HOUR MODULE =================================================//

  // 1. (GET) BRANCH BUSINESS HOURS
  async getBranchBusinessHours(branchId: string) {
    const response = await adminAxios.get(
      `${BRANCH_SERVICE_URL}/branch/${encodeURIComponent(branchId)}/business-hours`,
    );

    return response.data;
  },

  // 2. (PUT) UPDATE BRANCH BUSINESS HOURS
  async updateBranchBusinessHours(
    branchId: string,
    dto: UpdateBranchBusinessHoursDto,
  ) {
    const response = await adminAxios.put(
      `${BRANCH_SERVICE_URL}/branch/${encodeURIComponent(branchId)}/business-hours`,
      dto,
    );

    return response.data;
  },
};