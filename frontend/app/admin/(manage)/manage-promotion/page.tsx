"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CheckCircle2, CircleAlert, Info, X, Plus, Tag, CalendarClock, FileText, CalendarDays, Ban, Hash, Percent, Layers, Settings2, Ticket, Wallet, Users, Clock, ChevronRight } from "lucide-react";
import type { FormEvent } from "react";
import { adminPromotionService } from "@/lib/axios/services/admin-services/promotion_service";

// ============================================================
// 1. TYPES
// ============================================================

type PromotionTypeCode = "DIRECT_DISCOUNT" | "COUPON";

type PromotionStatusCode =
  | "DRAFT"
  | "SCHEDULED"
  | "ACTIVE"
  | "EXPIRED"
  | "CANCELLED";

type DiscountTypeCode = "PERCENTAGE" | "FIXED_AMOUNT";

// Prisma Decimal được serialize thành chuỗi trong JSON.
type DecimalValue = string | number;

type PromotionDiscountType = {
  promotion_discount_type_id: number;
  promotion_discount_type_code: DiscountTypeCode;
  promotion_discount_type_name: string;
};

type PromotionSKU = {
  promotion_sku_id: number;
  promotion_sku_sku: string;
  promotion_sku_discount_value: DecimalValue;
  promotion_sku_promotion_id: number;
  promotion_sku_promotion_discount_type_id: number;
  promotion_discount_type: PromotionDiscountType;
};

type PromotionCoupon = {
  promotion_coupon_id: number;
  promotion_coupon_code: string;
  promotion_coupon_value: DecimalValue;
  promotion_coupon_min_order_value: DecimalValue;
  promotion_coupon_max_discount_value: DecimalValue | null;
  promotion_coupon_usage_limit: number;
  promotion_coupon_used_count: number;
  promotion_coupon_promotion_id: number;
  promotion_coupon_promotion_discount_type_id: number;
  promotion_discount_type: PromotionDiscountType;
};

type Promotion = {
  promotion_id: number;
  promotion_name: string;
  promotion_description: string;
  promotion_start_at: string;
  promotion_end_at: string;
  promotion_created_at: string;
  promotion_updated_at: string;
  promotion_promotion_type_id: number;
  promotion_status_id: number;

  promotion_type: {
    promotion_type_id: number;
    promotion_type_code: PromotionTypeCode;
    promotion_type_name: string;
  };

  promotion_status: {
    promotion_status_id: number;
    promotion_status_code: PromotionStatusCode;
    promotion_status_name: string;
  };

  promotion_skus: PromotionSKU[];
  promotion_coupons: PromotionCoupon[];

  _count: {
    promotion_skus: number;
    promotion_coupons: number;
  };
};

type CreatePromotionForm = {
  promotion_name: string;
  promotion_description: string;
  promotion_start_at: string;
  promotion_end_at: string;
  promotion_promotion_type_id: number | "";
};

type CreatePromotionResponse = {
  success: boolean;
  message: string;
  // API tạo chương trình hiện tại có thể chưa trả về hai mảng quan hệ.
  data: Omit<Promotion, "promotion_skus" | "promotion_coupons"> &
    Partial<Pick<Promotion, "promotion_skus" | "promotion_coupons">>;
};

type UpdatePromotionForm = Omit<
  CreatePromotionForm,
  "promotion_promotion_type_id"
>;

type UpdatePromotionResponse = {
  success: boolean;
  message: string;
  data: Promotion;
};

type EditPromotionState = {
  promotion: Promotion;
  initialForm: UpdatePromotionForm;
  fromDetail: boolean;
};

type AddSkuRow = {
  id: number;
  sku: string;
  discountTypeId: number | "";
  discountValue: string;
};

type AddPromotionSkusResponse = {
  success: boolean;
  message: string;
  addedCount: number;
  data: Promotion;
};

type EditSkuState = {
  promotionId: number;
  sku: PromotionSKU;
  discountTypeId: number | "";
  discountValue: string;
};

type UpdatePromotionSkuResponse = {
  success: boolean;
  message: string;
  data: Promotion;
};

type DeleteSkuState = {
  promotionId: number;
  sku: PromotionSKU;
};

type DeletePromotionSkuResponse = {
  success: boolean;
  message: string;
  deletedSkuId: number;
  deletedSku: string;
  data: Promotion;
};

type CouponForm = {
  code: string;
  discountTypeId: number | "";
  value: string;
  minOrder: string;
  maxDiscount: string;
  usageLimit: string;
};

type CouponDialogState =
  | { mode: "add"; promotionId: number }
  | { mode: "edit" | "delete"; promotionId: number; coupon: PromotionCoupon };

type CouponMutationResponse = {
  success: boolean;
  message: string;
  addedCouponId?: number;
  updatedCouponId?: number;
  deletedCouponId?: number;
  data: Promotion;
};

type LifecycleAction = "publish" | "cancel";

type LifecycleDialogState = {
  action: LifecycleAction;
  promotionId: number;
  fromDetail: boolean;
};

type LifecycleResponse = {
  success: boolean;
  message: string;
  previousStatus: PromotionStatusCode;
  newStatus: PromotionStatusCode;
  data: Promotion;
};

type PromotionListResponse = {
  success: boolean;
  message: string;
  total: number;
  data: Promotion[];
};

// ============================================================
// 2. CONSTANTS
// ============================================================

// Master Data theo schema: 1 = DIRECT_DISCOUNT, 2 = COUPON.
const PROMOTION_TYPE_OPTIONS = [
  { id: 1, label: "Giảm giá trực tiếp" },
  { id: 2, label: "Mã giảm giá" },
] as const;

// Master Data theo schema: 1 = PERCENTAGE, 2 = FIXED_AMOUNT.
const DISCOUNT_TYPE_OPTIONS = [
  { id: 1, label: "Giảm theo phần trăm (%)" },
  { id: 2, label: "Giảm số tiền cố định (VND)" },
] as const;
const MAX_SKU_ROWS = 500;
const MAX_COUPON_DECIMAL = 9999999999999.99;
const MAX_COUPON_USAGE = 2147483647;
const INITIAL_COUPON_FORM: CouponForm = {
  code: "", discountTypeId: "", value: "", minOrder: "0", maxDiscount: "", usageLimit: "",
};

const INITIAL_CREATE_FORM: CreatePromotionForm = {
  promotion_name: "",
  promotion_description: "",
  promotion_start_at: "",
  promotion_end_at: "",
  promotion_promotion_type_id: "",
};

const STATUS_CONFIG: Record<
  PromotionStatusCode,
  { label: string; className: string }
> = {
  DRAFT: {
    label: "Nháp",
    className: "bg-slate-100 text-slate-700",
  },

  SCHEDULED: {
    label: "Đã lên lịch",
    className: "bg-blue-100 text-blue-700",
  },

  ACTIVE: {
    label: "Đang diễn ra",
    className: "bg-emerald-100 text-emerald-700",
  },

  EXPIRED: {
    label: "Đã hết hạn",
    className: "bg-amber-100 text-amber-700",
  },

  CANCELLED: {
    label: "Đã hủy",
    className: "bg-red-100 text-red-700",
  },
};

const TYPE_CONFIG: Record<
  PromotionTypeCode,
  { label: string; className: string }
> = {
  DIRECT_DISCOUNT: {
    label: "Giảm giá trực tiếp",
    className: "bg-indigo-100 text-indigo-700",
  },

  COUPON: {
    label: "Mã giảm giá",
    className: "bg-purple-100 text-purple-700",
  },
};

// ============================================================
// 3. HELPER FUNCTIONS
// ============================================================

function formatDateTime(value: string) {
  if (!value) return "---";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "---";

  return date.toLocaleString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour12: false,
  });
}

// Chuyển ISO UTC từ Backend sang datetime-local theo giờ Việt Nam.
function toVietnamDateTimeInput(value: string) {
  const timestamp = new Date(value).getTime();
  if (!Number.isFinite(timestamp)) return "";
  return new Date(timestamp + 7 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 16);
}

function canEditPromotion(promotion: Promotion) {
  return ["DRAFT", "SCHEDULED"].includes(
    promotion.promotion_status.promotion_status_code,
  );
}

// Kiểm tra sơ bộ phía Frontend. Backend luôn quyết định trạng thái cuối cùng.
function getLifecycleError(promotion: Promotion, action: LifecycleAction, now = Date.now()): string {
  const status = promotion.promotion_status.promotion_status_code;
  const endAt = new Date(promotion.promotion_end_at).getTime();
  if (action === "cancel") {
    if (!["DRAFT", "SCHEDULED", "ACTIVE"].includes(status)) {
      return "Chỉ được hủy chương trình ở trạng thái Nháp, Đã lên lịch hoặc Đang diễn ra.";
    }
    if (status !== "DRAFT" && (!Number.isFinite(endAt) || endAt <= now)) {
      return "Chương trình đã hết thời gian áp dụng hoặc có thời gian kết thúc không hợp lệ. Không thể hủy.";
    }
    return "";
  }
  if (status !== "DRAFT") return "Chỉ được phát hành chương trình ở trạng thái Nháp.";
  const startAt = new Date(promotion.promotion_start_at).getTime();
  if (!Number.isFinite(startAt) || !Number.isFinite(endAt) || endAt <= startAt) {
    return "Thời gian bắt đầu và kết thúc không hợp lệ.";
  }
  if (endAt <= now) return "Chương trình đã hết thời gian áp dụng. Vui lòng chỉnh sửa thời gian trước khi phát hành.";
  const type = promotion.promotion_type.promotion_type_code;
  if (type === "DIRECT_DISCOUNT" && !(promotion._count.promotion_skus > 0)) {
    return "Cần thêm ít nhất một SKU trước khi phát hành.";
  }
  if (type === "COUPON" && !(promotion._count.promotion_coupons > 0)) {
    return "Cần thêm ít nhất một Coupon trước khi phát hành.";
  }
  if (type !== "DIRECT_DISCOUNT" && type !== "COUPON") return "Loại chương trình không được hỗ trợ.";
  return "";
}

const VND_FORMATTER = new Intl.NumberFormat("vi-VN", {
  style: "currency",
  currency: "VND",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

const NUMBER_FORMATTER = new Intl.NumberFormat("vi-VN", {
  maximumFractionDigits: 2,
});

function formatCurrency(value: DecimalValue | null | undefined) {
  if (value == null || value === "") return "---";
  const amount = Number(value);
  return Number.isFinite(amount) ? VND_FORMATTER.format(amount) : "---";
}

function formatDiscountValue(value: DecimalValue, type: DiscountTypeCode) {
  if (value == null || value === "") return "---";
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "---";
  if (type === "PERCENTAGE") return `${NUMBER_FORMATTER.format(amount)}%`;
  if (type === "FIXED_AMOUNT") return formatCurrency(value);
  return "---";
}

function getErrorMessage(
  error: unknown,
  fallback = "Không thể tải danh sách chương trình khuyến mãi.",
): string {
  const err = error as {
    response?: {
      data?: {
        message?: string | string[];
      };
    };
    message?: string;
  } | null;

  const message = err?.response?.data?.message;

  if (Array.isArray(message)) {
    return message.join(", ");
  }

  if (typeof message === "string") {
    return message;
  }

  return err?.message || fallback;
}

// ============================================================
// 4. MAIN PAGE
// ============================================================

export default function ManagePromotionPage() {
  // ==========================================================
  // 4.1. STATE
  // ==========================================================

  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [toast, setToast] = useState<PromotionToastData | null>(null);
  const toastId = useRef(0);
  const notify = useCallback((type: PromotionToastData["type"], message: string) => {
    if (message) setToast({ id: ++toastId.current, type, message });
  }, []);
  const dismissToast = useCallback((id: number) => {
    setToast((previous) => previous?.id === id ? null : previous);
  }, []);
  const setSuccessMessage = useCallback((message: string) => {
    if (message) notify("success", message);
    else setToast((previous) => previous?.type === "success" ? null : previous);
  }, [notify]);

  const [loading, setLoading] = useState(true);
  const [error, setErrorState] = useState("");
  const setError = useCallback((message: string) => {
    setErrorState(message);
    if (message) notify("error", message);
  }, [notify]);

  const [search, setSearch] = useState("");

  const [typeFilter, setTypeFilter] = useState<
    PromotionTypeCode | "ALL"
  >("ALL");

  const [statusFilter, setStatusFilter] = useState<
    PromotionStatusCode | "ALL"
  >("ALL");

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [reloadKey, setReloadKey] = useState(0);

  const [selectedPromotionId, setSelectedPromotionId] =
    useState<number | null>(null);

  // CREATE PROMOTION
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createForm, setCreateForm] =
    useState<CreatePromotionForm>({ ...INITIAL_CREATE_FORM });
  const [creating, setCreating] = useState(false);
  const [createError, setCreateErrorState] = useState("");
  const setCreateError = useCallback((message: string) => {
    setCreateErrorState(message);
    if (message) notify("error", message);
  }, [notify]);

  const creatingRef = useRef(false);
  const createButtonRef = useRef<HTMLButtonElement>(null);
  const createDialogRef = useRef<HTMLDivElement>(null);
  const createNameRef = useRef<HTMLInputElement>(null);

  // UPDATE PROMOTION
  const [editState, setEditState] = useState<EditPromotionState | null>(null);
  const [editForm, setEditForm] = useState<UpdatePromotionForm | null>(null);
  const [updating, setUpdating] = useState(false);
  const [updateError, setUpdateErrorState] = useState("");
  const setUpdateError = useCallback((message: string) => {
    setUpdateErrorState(message);
    if (message) notify("error", message);
  }, [notify]);
  const updatingRef = useRef(false);
  const editDialogRef = useRef<HTMLDivElement>(null);
  const editNameRef = useRef<HTMLInputElement>(null);
  const editTriggerRef = useRef<HTMLButtonElement | null>(null);
  const detailEditButtonRef = useRef<HTMLButtonElement>(null);

  // ADD PROMOTION SKUS
  const [addSkuPromotionId, setAddSkuPromotionId] = useState<number | null>(null);
  const [skuRows, setSkuRows] = useState<AddSkuRow[]>([]);
  const [addingSkus, setAddingSkus] = useState(false);
  const [addSkuError, setAddSkuErrorState] = useState("");
  const setAddSkuError = useCallback((message: string) => {
    setAddSkuErrorState(message);
    if (message) notify("error", message);
  }, [notify]);
  const addingSkusRef = useRef(false);
  const nextSkuRowId = useRef(1);
  const addSkuDialogRef = useRef<HTMLDivElement>(null);
  const addSkuButtonRef = useRef<HTMLButtonElement>(null);
  const firstSkuInputRef = useRef<HTMLInputElement>(null);

  // UPDATE PROMOTION SKU
  const [editSkuState, setEditSkuState] = useState<EditSkuState | null>(null);
  const [updatingSku, setUpdatingSku] = useState(false);
  const [updateSkuError, setUpdateSkuErrorState] = useState("");
  const setUpdateSkuError = useCallback((message: string) => {
    setUpdateSkuErrorState(message);
    if (message) notify("error", message);
  }, [notify]);
  const updatingSkuRef = useRef(false);
  const editSkuDialogRef = useRef<HTMLDivElement>(null);
  const editSkuTypeRef = useRef<HTMLSelectElement>(null);
  const restoreSkuFocusRef = useRef<number | null>(null);
  const detailBodyRef = useRef<HTMLDivElement>(null);
  const detailScrollRef = useRef(0);
  const editingSkuId = editSkuState?.sku.promotion_sku_id ?? null;

  // DELETE PROMOTION SKU
  const [deleteSkuState, setDeleteSkuState] = useState<DeleteSkuState | null>(null);
  const [deletingSku, setDeletingSku] = useState(false);
  const [deleteSkuError, setDeleteSkuErrorState] = useState("");
  const setDeleteSkuError = useCallback((message: string) => {
    setDeleteSkuErrorState(message);
    if (message) notify("error", message);
  }, [notify]);
  const [deleteSkuNeedsRefresh, setDeleteSkuNeedsRefresh] = useState(false);
  const deletingSkuRef = useRef(false);
  const deleteSkuDialogRef = useRef<HTMLDivElement>(null);
  const deleteSkuCancelRef = useRef<HTMLButtonElement>(null);
  const restoreDeleteSkuFocusRef = useRef<number | null>(null);
  const deletingSkuId = deleteSkuState?.sku.promotion_sku_id ?? null;

  // ADD / UPDATE / DELETE PROMOTION COUPON
  const [couponDialog, setCouponDialog] = useState<CouponDialogState | null>(null);
  const [couponForm, setCouponForm] = useState<CouponForm>({ ...INITIAL_COUPON_FORM });
  const [couponBusy, setCouponBusy] = useState(false);
  const [couponError, setCouponErrorState] = useState("");
  const setCouponError = useCallback((message: string) => {
    setCouponErrorState(message);
    if (message) notify("error", message);
  }, [notify]);
  const [couponNeedsRefresh, setCouponNeedsRefresh] = useState(false);
  const couponBusyRef = useRef(false);
  const couponDialogRef = useRef<HTMLDivElement>(null);
  const couponCodeRef = useRef<HTMLInputElement>(null);
  const couponCancelRef = useRef<HTMLButtonElement>(null);
  const restoreCouponFocusRef = useRef<string | null>(null);

  // PUBLISH / CANCEL PROMOTION
  const [lifecycleDialog, setLifecycleDialog] = useState<LifecycleDialogState | null>(null);
  const [lifecycleBusy, setLifecycleBusy] = useState(false);
  const [lifecycleError, setLifecycleErrorState] = useState("");
  const setLifecycleError = useCallback((message: string) => {
    setLifecycleErrorState(message);
    if (message) notify("error", message);
  }, [notify]);
  const [lifecycleNeedsRefresh, setLifecycleNeedsRefresh] = useState(false);
  const [lifecycleNow, setLifecycleNow] = useState(0);
  const lifecycleBusyRef = useRef(false);
  const lifecycleDialogRef = useRef<HTMLDivElement>(null);
  const lifecycleBackRef = useRef<HTMLButtonElement>(null);
  const lifecycleRestoreRef = useRef<{ id: string; promotionId: number; fromDetail: boolean } | null>(null);

  // ==========================================================
  // 4.2. FETCH PROMOTION LIST
  // ==========================================================

  useEffect(() => {
    let ignore = false;

    async function fetchPromotions() {
      setLoading(true);
      setError("");

      try {
        const response: PromotionListResponse =
          await adminPromotionService.getPromotionList();

        if (
          response.success !== true ||
          !Array.isArray(response.data)
        ) {
          throw new Error(
            response.message || "Dữ liệu khuyến mãi không hợp lệ.",
          );
        }

        if (!ignore) {
          setPromotions(response.data);
        }
      } catch (error) {
        if (!ignore) {
          setError(getErrorMessage(error));
          setPromotions([]);
        }
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }

    void fetchPromotions();

    return () => {
      ignore = true;
    };
  }, [reloadKey, setError]);

  // ==========================================================
  // 4.3. STATISTICS
  // ==========================================================

  const statistics = useMemo(() => {
    const result = {
      total: promotions.length,
      draft: 0,
      scheduled: 0,
      active: 0,
      expired: 0,
      cancelled: 0,
    };

    for (const promotion of promotions) {
      switch (promotion.promotion_status.promotion_status_code) {
        case "DRAFT":
          result.draft++;
          break;

        case "SCHEDULED":
          result.scheduled++;
          break;

        case "ACTIVE":
          result.active++;
          break;

        case "EXPIRED":
          result.expired++;
          break;

        case "CANCELLED":
          result.cancelled++;
          break;
      }
    }

    return result;
  }, [promotions]);

  const statisticCards = [
    {
      label: "Tổng chương trình",
      value: statistics.total,
      filter: "ALL",
      color: "text-slate-900",
      background: "bg-slate-100",
      border: "border-slate-200",
      shortName: "TC",
    },
    {
      label: "Đang diễn ra",
      value: statistics.active,
      filter: "ACTIVE",
      color: "text-emerald-600",
      background: "bg-emerald-100",
      border: "border-emerald-200",
      shortName: "HD",
    },
    {
      label: "Đã lên lịch",
      value: statistics.scheduled,
      filter: "SCHEDULED",
      color: "text-blue-600",
      background: "bg-blue-100",
      border: "border-blue-200",
      shortName: "LH",
    },
    {
      label: "Bản nháp",
      value: statistics.draft,
      filter: "DRAFT",
      color: "text-slate-600",
      background: "bg-slate-100",
      border: "border-slate-200",
      shortName: "BN",
    },
    {
      label: "Đã hết hạn",
      value: statistics.expired,
      filter: "EXPIRED",
      color: "text-amber-600",
      background: "bg-amber-100",
      border: "border-amber-200",
      shortName: "HH",
    },
    {
      label: "Đã hủy",
      value: statistics.cancelled,
      filter: "CANCELLED",
      color: "text-red-600",
      background: "bg-red-100",
      border: "border-red-200",
      shortName: "DH",
    },
  ] as const;

  // ==========================================================
  // 4.4. FILTER PROMOTIONS
  // ==========================================================

  const filteredPromotions = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    return promotions.filter((promotion) => {
      const matchesSearch =
        !keyword ||
        promotion.promotion_name.toLowerCase().includes(keyword) ||
        promotion.promotion_description
          .toLowerCase()
          .includes(keyword);

      const matchesType =
        typeFilter === "ALL" ||
        promotion.promotion_type.promotion_type_code === typeFilter;

      const matchesStatus =
        statusFilter === "ALL" ||
        promotion.promotion_status.promotion_status_code ===
          statusFilter;

      return matchesSearch && matchesType && matchesStatus;
    });
  }, [promotions, search, typeFilter, statusFilter]);

  // ==========================================================
  // 4.5. PAGINATION
  // ==========================================================

  const totalPages = Math.max(
    1,
    Math.ceil(filteredPromotions.length / pageSize),
  );

  const activePage = Math.min(currentPage, totalPages);

  const startIndex = (activePage - 1) * pageSize;

  const paginatedPromotions = filteredPromotions.slice(
    startIndex,
    startIndex + pageSize,
  );

  const pageNumbers = useMemo(() => {
    const start = Math.max(
      1,
      Math.min(activePage - 2, totalPages - 4),
    );

    const end = Math.min(totalPages, start + 4);

    return Array.from(
      { length: end - start + 1 },
      (_, index) => start + index,
    );
  }, [activePage, totalPages]);

  // ==========================================================
  // 4.6. SELECTED PROMOTION
  // ==========================================================

  const selectedPromotion = useMemo(() => {
    return (
      promotions.find(
        (promotion) =>
          promotion.promotion_id === selectedPromotionId,
      ) ?? null
    );
  }, [promotions, selectedPromotionId]);

  const lifecyclePromotion = lifecycleDialog
    ? promotions.find((item) => item.promotion_id === lifecycleDialog.promotionId) ?? null
    : null;
  const lifecycleBlock = lifecycleDialog
    ? lifecyclePromotion
      ? getLifecycleError(lifecyclePromotion, lifecycleDialog.action, lifecycleNow)
      : "Không tìm thấy chương trình. Vui lòng làm mới dữ liệu."
    : "";
  const lifecyclePredictedStatus = lifecycleDialog?.action === "cancel"
    ? "CANCELLED"
    : lifecyclePromotion && new Date(lifecyclePromotion.promotion_start_at).getTime() > lifecycleNow
      ? "SCHEDULED"
      : "ACTIVE";

  // Không gọi API chi tiết riêng: sử dụng quan hệ từ GET /promotion-list.
  // Kiểm tra mảng để phân biệt dữ liệu rỗng với Backend chưa được cập nhật.
  const selectedSkus = Array.isArray(selectedPromotion?.promotion_skus)
    ? selectedPromotion.promotion_skus
    : null;
  const selectedCoupons = Array.isArray(selectedPromotion?.promotion_coupons)
    ? selectedPromotion.promotion_coupons
    : null;

  // ==========================================================
  // 4.7. HANDLERS
  // ==========================================================

  function handleRefresh() {
    if (creatingRef.current || updatingRef.current || addingSkusRef.current || updatingSkuRef.current || deletingSkuRef.current || editState || showCreateModal || addSkuPromotionId !== null || editSkuState || deleteSkuState || couponDialog || couponBusyRef.current || lifecycleDialog || lifecycleBusyRef.current) return;
    setCurrentPage(1);
    setReloadKey((previous) => previous + 1);
  }

  function handleResetFilters() {
    setSearch("");
    setTypeFilter("ALL");
    setStatusFilter("ALL");
    setCurrentPage(1);
  }

  function handleViewDetail(promotion: Promotion) {
    setSelectedPromotionId(promotion.promotion_id);
  }

  function handleCloseDetail() {
    setSelectedPromotionId(null);
  }

  // OPEN CREATE PROMOTION MODAL
  function handleOpenCreate() {
    setCreateForm({ ...INITIAL_CREATE_FORM });
    setCreateError("");
    setSuccessMessage("");
    setSelectedPromotionId(null);
    setShowCreateModal(true);
  }

  function handleCloseCreate() {
    if (creatingRef.current) return;
    setShowCreateModal(false);
    setCreateError("");
  }

  function updateCreateForm<K extends keyof CreatePromotionForm>(
    field: K,
    value: CreatePromotionForm[K],
  ) {
    setCreateForm((previous) => ({ ...previous, [field]: value }));
    setCreateError("");
  }

  // SUBMIT CREATE PROMOTION
  async function handleCreatePromotion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (creatingRef.current) return;

    setCreateError("");

    const name = createForm.promotion_name.trim();
    const description = createForm.promotion_description.trim();
    const typeId = createForm.promotion_promotion_type_id;

    if (!name || !description) {
      setCreateError("Vui lòng nhập tên và mô tả chương trình khuyến mãi.");
      return;
    }

    if (typeof typeId !== "number" || !PROMOTION_TYPE_OPTIONS.some((type) => type.id === typeId)) {
      setCreateError("Vui lòng chọn loại chương trình khuyến mãi.");
      return;
    }

    if (!createForm.promotion_start_at || !createForm.promotion_end_at) {
      setCreateError("Vui lòng chọn thời gian bắt đầu và kết thúc.");
      return;
    }

    // datetime-local không chứa múi giờ. Form sử dụng giờ Việt Nam (UTC+7).
    const startAt = new Date(`${createForm.promotion_start_at}+07:00`);
    const endAt = new Date(`${createForm.promotion_end_at}+07:00`);

    if (!Number.isFinite(startAt.getTime()) || !Number.isFinite(endAt.getTime())) {
      setCreateError("Thời gian chương trình khuyến mãi không hợp lệ.");
      return;
    }

    if (endAt.getTime() <= startAt.getTime()) {
      setCreateError("Thời gian kết thúc phải lớn hơn thời gian bắt đầu.");
      return;
    }

    creatingRef.current = true;
    setCreating(true);

    try {
      const response: CreatePromotionResponse =
        await adminPromotionService.createPromotion({
          promotion_name: name,
          promotion_description: description,
          promotion_start_at: startAt.toISOString(),
          promotion_end_at: endAt.toISOString(),
          promotion_promotion_type_id: typeId,
        });

      if (response?.success !== true || !response.data ||
          !Number.isInteger(response.data.promotion_id)) {
        throw new Error(response?.message || "Không nhận được dữ liệu chương trình vừa tạo.");
      }

      // Cập nhật state ngay bằng dữ liệu Backend trả về, không reload trang.
      const createdPromotion: Promotion = {
        ...response.data,
        promotion_skus: response.data.promotion_skus ?? [],
        promotion_coupons: response.data.promotion_coupons ?? [],
      };
      setPromotions((previous) => [
        createdPromotion,
        ...previous.filter((item) => item.promotion_id !== createdPromotion.promotion_id),
      ]);

      // Đưa người dùng về trang đầu và bỏ bộ lọc để thấy chương trình vừa tạo.
      handleResetFilters();
      setShowCreateModal(false);
      setCreateForm({ ...INITIAL_CREATE_FORM });
      setSuccessMessage(response.message || "Tạo chương trình khuyến mãi thành công.");
    } catch (error) {
      setCreateError(getErrorMessage(error, "Không thể tạo chương trình khuyến mãi."));
    } finally {
      creatingRef.current = false;
      setCreating(false);
    }
  }

  // OPEN UPDATE PROMOTION MODAL
  function handleOpenEdit(
    promotion: Promotion,
    trigger: HTMLButtonElement,
    fromDetail = false,
  ) {
    if (loading || creatingRef.current || updatingRef.current || !canEditPromotion(promotion)) return;

    const initialForm: UpdatePromotionForm = {
      promotion_name: promotion.promotion_name,
      promotion_description: promotion.promotion_description,
      promotion_start_at: toVietnamDateTimeInput(promotion.promotion_start_at),
      promotion_end_at: toVietnamDateTimeInput(promotion.promotion_end_at),
    };

    editTriggerRef.current = trigger;
    setEditState({ promotion, initialForm, fromDetail });
    setEditForm({ ...initialForm });
    setUpdateError("");
    setSuccessMessage("");
  }

  function handleCloseEdit() {
    if (updatingRef.current) return;
    setEditState(null);
    setEditForm(null);
    setUpdateError("");
  }

  function updateEditForm<K extends keyof UpdatePromotionForm>(
    field: K,
    value: UpdatePromotionForm[K],
  ) {
    setEditForm((previous) => previous ? { ...previous, [field]: value } : previous);
    setUpdateError("");
  }

  // SUBMIT UPDATE PROMOTION
  async function handleUpdatePromotion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editState || !editForm || updatingRef.current) return;

    setUpdateError("");
    const { promotion, initialForm } = editState;
    const name = editForm.promotion_name.trim();
    const description = editForm.promotion_description.trim();

    if (!name || !description) {
      setUpdateError("Vui lòng nhập tên và mô tả chương trình khuyến mãi.");
      return;
    }
    if (!editForm.promotion_start_at || !editForm.promotion_end_at) {
      setUpdateError("Vui lòng chọn thời gian bắt đầu và kết thúc.");
      return;
    }

    // Giữ nguyên timestamp gốc nếu người dùng không sửa thời gian,
    // tránh làm mất giây/mili giây vì input chỉ hiển thị đến phút.
    const startChanged = editForm.promotion_start_at !== initialForm.promotion_start_at;
    const endChanged = editForm.promotion_end_at !== initialForm.promotion_end_at;
    const startAt = new Date(startChanged
      ? `${editForm.promotion_start_at}+07:00`
      : promotion.promotion_start_at);
    const endAt = new Date(endChanged
      ? `${editForm.promotion_end_at}+07:00`
      : promotion.promotion_end_at);

    if (!Number.isFinite(startAt.getTime()) || !Number.isFinite(endAt.getTime())) {
      setUpdateError("Thời gian chương trình khuyến mãi không hợp lệ.");
      return;
    }
    if (endAt.getTime() <= startAt.getTime()) {
      setUpdateError("Thời gian kết thúc phải lớn hơn thời gian bắt đầu.");
      return;
    }

    // PATCH chỉ gửi các trường đã thay đổi; không gửi loại hoặc trạng thái.
    const payload: Partial<UpdatePromotionForm> = {};
    if (name !== initialForm.promotion_name.trim()) payload.promotion_name = name;
    if (description !== initialForm.promotion_description.trim()) payload.promotion_description = description;
    if (startChanged) payload.promotion_start_at = startAt.toISOString();
    if (endChanged) payload.promotion_end_at = endAt.toISOString();

    if (Object.keys(payload).length === 0) {
      setUpdateError("Bạn chưa thay đổi thông tin nào.");
      return;
    }

    updatingRef.current = true;
    setUpdating(true);
    try {
      const response: UpdatePromotionResponse = await adminPromotionService.updatePromotion(
        promotion.promotion_id,
        payload,
      );

      if (response?.success !== true || !response.data ||
          response.data.promotion_id !== promotion.promotion_id) {
        throw new Error(response?.message || "Không nhận được dữ liệu chương trình vừa cập nhật.");
      }

      // API PATCH trả về đầy đủ quan hệ. Dự phòng khi response thiếu hai mảng.
      const updatedPromotion = response.data;
      setPromotions((previous) => previous.map((item) =>
        item.promotion_id === promotion.promotion_id
          ? {
              ...item,
              ...updatedPromotion,
              promotion_skus: updatedPromotion.promotion_skus ?? item.promotion_skus,
              promotion_coupons: updatedPromotion.promotion_coupons ?? item.promotion_coupons,
            }
          : item,
      ));

      // selectedPromotion được tính từ promotions nên modal chi tiết tự đồng bộ.
      // Nếu chỉnh sửa từ modal chi tiết, modal chi tiết sẽ hiện lại khi đóng form.
      setEditState(null);
      setEditForm(null);
      setSuccessMessage(response.message || "Cập nhật chương trình khuyến mãi thành công.");
    } catch (error) {
      setUpdateError(getErrorMessage(error, "Không thể cập nhật chương trình khuyến mãi."));
    } finally {
      updatingRef.current = false;
      setUpdating(false);
    }
  }

  // ==========================================================
  // ADD PROMOTION SKUS
  // ==========================================================

  function newSkuRow(): AddSkuRow {
    return { id: nextSkuRowId.current++, sku: "", discountTypeId: "", discountValue: "" };
  }

  function handleOpenAddSkus(promotion: Promotion) {
    if (loading || creatingRef.current || updatingRef.current || addingSkusRef.current ||
        !canEditPromotion(promotion) || promotion.promotion_type.promotion_type_code !== "DIRECT_DISCOUNT") return;
    setSelectedPromotionId(promotion.promotion_id);
    setSkuRows([newSkuRow()]);
    setAddSkuError("");
    setSuccessMessage("");
    setAddSkuPromotionId(promotion.promotion_id);
  }

  function handleCloseAddSkus() {
    if (addingSkusRef.current) return;
    setAddSkuPromotionId(null);
    setSkuRows([]);
    setAddSkuError("");
  }

  function handleAddSkuRow() {
    if (addingSkusRef.current || skuRows.length >= MAX_SKU_ROWS) return;
    const row = newSkuRow();
    setSkuRows((previous) => previous.length < MAX_SKU_ROWS ? [...previous, row] : previous);
    setAddSkuError("");
  }

  function handleRemoveSkuRow(id: number) {
    if (addingSkusRef.current) return;
    setSkuRows((previous) => previous.length > 1 ? previous.filter((row) => row.id !== id) : previous);
    setAddSkuError("");
  }

  function updateSkuRow<K extends keyof Omit<AddSkuRow, "id">>(id: number, field: K, value: AddSkuRow[K]) {
    if (addingSkusRef.current) return;
    setSkuRows((previous) => previous.map((row) => row.id === id ? { ...row, [field]: value } : row));
    setAddSkuError("");
  }

  async function handleAddPromotionSkus(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (addSkuPromotionId === null || addingSkusRef.current) return;
    setAddSkuError("");

    const promotion = promotions.find((item) => item.promotion_id === addSkuPromotionId);
    if (!promotion || !canEditPromotion(promotion) || promotion.promotion_type.promotion_type_code !== "DIRECT_DISCOUNT") {
      setAddSkuError("Chương trình không còn cho phép thêm SKU. Vui lòng đóng modal và làm mới dữ liệu.");
      return;
    }
    if (skuRows.length < 1 || skuRows.length > MAX_SKU_ROWS) {
      setAddSkuError("Danh sách phải chứa từ 1 đến 500 SKU.");
      return;
    }

    const existing = new Set((promotion.promotion_skus ?? []).map((item) => item.promotion_sku_sku));
    const seen = new Set<string>();
    const skus: {
      promotion_sku_sku: string;
      promotion_sku_discount_value: number;
      promotion_sku_promotion_discount_type_id: number;
    }[] = [];

    for (const [index, row] of skuRows.entries()) {
      const sku = row.sku.trim();
      const typeId = row.discountTypeId;
      const raw = row.discountValue.trim();
      const value = Number(raw);
      const prefix = `Dòng ${index + 1}: `;
      if (!sku) { setAddSkuError(prefix + "Vui lòng nhập SKU."); return; }
      if (seen.has(sku)) { setAddSkuError(prefix + `SKU ${sku} bị trùng trong danh sách.`); return; }
      if (existing.has(sku)) { setAddSkuError(prefix + `SKU ${sku} đã tồn tại trong chương trình.`); return; }
      if (typeof typeId !== "number" || !DISCOUNT_TYPE_OPTIONS.some((type) => type.id === typeId)) {
        setAddSkuError(prefix + "Vui lòng chọn loại giảm giá."); return;
      }
      if (!/^\d+(?:\.\d{1,2})?$/.test(raw) || !Number.isFinite(value) || value <= 0 || value > 9999999999999.99) {
        setAddSkuError(prefix + "Mức giảm phải lớn hơn 0, tối đa 9.999.999.999.999,99 và có không quá 2 chữ số thập phân."); return;
      }
      if (typeId === 1 && value > 100) { setAddSkuError(prefix + "Mức giảm phần trăm không được vượt quá 100%."); return; }
      seen.add(sku);
      skus.push({
        promotion_sku_sku: sku,
        promotion_sku_discount_value: value,
        promotion_sku_promotion_discount_type_id: typeId,
      });
    }

    addingSkusRef.current = true;
    setAddingSkus(true);
    try {
      const response: AddPromotionSkusResponse = await adminPromotionService.addPromotionSkus(addSkuPromotionId, { skus });
      if (response?.success !== true || response.data?.promotion_id !== addSkuPromotionId ||
          !Array.isArray(response.data.promotion_skus) || !Array.isArray(response.data.promotion_coupons) || !response.data._count) {
        throw new Error(response?.success === true
          ? "Backend báo đã thêm SKU nhưng dữ liệu trả về không đầy đủ. Hãy đóng modal và làm mới danh sách trước khi thử lại."
          : response?.message || "Không nhận được dữ liệu chương trình sau khi thêm SKU.");
      }

      // Thay thế đúng Promotion bằng dữ liệu Backend trả về.
      // selectedPromotion, selectedSkus và statistics tự cập nhật từ state này.
      const updatedPromotion = response.data;
      setPromotions((previous) => previous.map((item) => item.promotion_id === addSkuPromotionId ? updatedPromotion : item));
      setAddSkuPromotionId(null);
      setSkuRows([]);
      setSuccessMessage(response.message || `Thêm thành công ${response.addedCount ?? skus.length} SKU.`);
    } catch (error) {
      const data = (error as { response?: { data?: Record<string, unknown> } } | null)?.response?.data;
      const details = ["notFoundSkus", "duplicateSkus", "existingSkus"].flatMap((key) => {
        const value = data?.[key];
        return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
      });
      const message = getErrorMessage(error, "Không thể thêm SKU vào chương trình khuyến mãi.");
      setAddSkuError(details.length ? `${message} SKU: ${details.join(", ")}` : message);
    } finally {
      addingSkusRef.current = false;
      setAddingSkus(false);
    }
  }

  useEffect(() => {
    if (addSkuPromotionId === null) return;
    firstSkuInputRef.current?.focus();
    return () => { addSkuButtonRef.current?.focus(); };
  }, [addSkuPromotionId]);

  // ==========================================================
  // UPDATE PROMOTION SKU
  // ==========================================================

  function handleOpenEditSku(promotion: Promotion, sku: PromotionSKU) {
    if (loading || creatingRef.current || updatingRef.current ||
        addingSkusRef.current || updatingSkuRef.current || showCreateModal ||
        editState || addSkuPromotionId !== null || editSkuState || deleteSkuState || deletingSkuRef.current ||
        !canEditPromotion(promotion) ||
        promotion.promotion_type.promotion_type_code !== "DIRECT_DISCOUNT" ||
        sku.promotion_sku_promotion_id !== promotion.promotion_id) return;

    detailScrollRef.current = detailBodyRef.current?.scrollTop ?? 0;
    restoreSkuFocusRef.current = sku.promotion_sku_id;
    setSelectedPromotionId(promotion.promotion_id);
    setEditSkuState({
      promotionId: promotion.promotion_id,
      sku,
      discountTypeId: sku.promotion_sku_promotion_discount_type_id,
      discountValue: String(sku.promotion_sku_discount_value),
    });
    setUpdateSkuError("");
    setSuccessMessage("");
  }

  function handleCloseEditSku() {
    if (updatingSkuRef.current) return;
    setEditSkuState(null);
    setUpdateSkuError("");
  }

  async function handleUpdatePromotionSku(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editSkuState || updatingSkuRef.current) return;
    setUpdateSkuError("");

    const { promotionId, sku, discountTypeId, discountValue } = editSkuState;
    const promotion = promotions.find((item) => item.promotion_id === promotionId);
    const currentSku = promotion?.promotion_skus?.find(
      (item) => item.promotion_sku_id === sku.promotion_sku_id,
    );

    if (!promotion || !currentSku || !canEditPromotion(promotion) ||
        promotion.promotion_type.promotion_type_code !== "DIRECT_DISCOUNT") {
      setUpdateSkuError("SKU hoặc chương trình không còn cho phép chỉnh sửa. Vui lòng làm mới dữ liệu.");
      return;
    }

    if (typeof discountTypeId !== "number" ||
        !DISCOUNT_TYPE_OPTIONS.some((type) => type.id === discountTypeId)) {
      setUpdateSkuError("Vui lòng chọn loại giảm giá hợp lệ.");
      return;
    }

    const raw = discountValue.trim();
    const value = Number(raw);
    if (!/^\d+(?:\.\d{1,2})?$/.test(raw) || !Number.isFinite(value) ||
        value <= 0 || value > 9999999999999.99) {
      setUpdateSkuError("Mức giảm phải lớn hơn 0, tối đa 9.999.999.999.999,99 và có không quá 2 chữ số thập phân.");
      return;
    }
    if (discountTypeId === 1 && value > 100) {
      setUpdateSkuError("Mức giảm phần trăm không được vượt quá 100%.");
      return;
    }
    if (discountTypeId === sku.promotion_sku_promotion_discount_type_id &&
        value === Number(sku.promotion_sku_discount_value)) {
      setUpdateSkuError("Bạn chưa thay đổi thông tin giảm giá nào.");
      return;
    }

    updatingSkuRef.current = true;
    setUpdatingSku(true);
    try {
      // Gửi cả loại và mức giảm để hai giá trị luôn nhất quán.
      // skuId là promotion_sku_id, không phải mã SKU sản phẩm.
      const response: UpdatePromotionSkuResponse =
        await adminPromotionService.updatePromotionSku(sku.promotion_sku_id, {
          promotion_sku_discount_value: value,
          promotion_sku_promotion_discount_type_id: discountTypeId,
        });

      if (response?.success !== true) {
        throw new Error(response?.message || "Không thể cập nhật SKU khuyến mãi.");
      }
      const updatedPromotion = response.data;
      if (updatedPromotion?.promotion_id !== promotionId ||
          !Array.isArray(updatedPromotion.promotion_skus) ||
          !Array.isArray(updatedPromotion.promotion_coupons) ||
          !updatedPromotion._count || !updatedPromotion.promotion_type ||
          !updatedPromotion.promotion_status ||
          !updatedPromotion.promotion_skus.some((item) => item.promotion_sku_id === sku.promotion_sku_id)) {
        throw new Error("Backend báo cập nhật thành công nhưng dữ liệu trả về không đầy đủ. Vui lòng quay lại và làm mới danh sách trước khi thử lại.");
      }

      // Đồng bộ danh sách và modal chi tiết từ response, không reload trang.
      setPromotions((previous) => previous.map((item) =>
        item.promotion_id === promotionId ? updatedPromotion : item,
      ));
      setEditSkuState(null);
      setSuccessMessage(response.message || "Cập nhật SKU khuyến mãi thành công.");
    } catch (error) {
      setUpdateSkuError(getErrorMessage(error, "Không thể cập nhật SKU khuyến mãi."));
    } finally {
      updatingSkuRef.current = false;
      setUpdatingSku(false);
    }
  }

  // Focus modal sửa SKU, khi đóng khôi phục vị trí cuộn và focus dòng SKU.
  useEffect(() => {
    if (editingSkuId !== null) {
      editSkuTypeRef.current?.focus();
      return;
    }
    if (restoreSkuFocusRef.current !== null && selectedPromotionId !== null) {
      const skuId = restoreSkuFocusRef.current;
      restoreSkuFocusRef.current = null;
      if (detailBodyRef.current) detailBodyRef.current.scrollTop = detailScrollRef.current;
      const trigger = document.getElementById(`edit-promotion-sku-${skuId}`);
      (trigger ?? addSkuButtonRef.current ?? document.getElementById("close-promotion-detail"))?.focus({ preventScroll: true });
    }
  }, [editingSkuId, selectedPromotionId]);

  // ==========================================================
  // DELETE PROMOTION SKU
  // ==========================================================

  function handleOpenDeleteSku(promotion: Promotion, sku: PromotionSKU) {
    if (loading || creatingRef.current || updatingRef.current ||
        addingSkusRef.current || updatingSkuRef.current || deletingSkuRef.current ||
        showCreateModal || editState || addSkuPromotionId !== null || editSkuState || deleteSkuState ||
        !canEditPromotion(promotion) ||
        promotion.promotion_type.promotion_type_code !== "DIRECT_DISCOUNT" ||
        sku.promotion_sku_promotion_id !== promotion.promotion_id) return;

    detailScrollRef.current = detailBodyRef.current?.scrollTop ?? 0;
    restoreDeleteSkuFocusRef.current = sku.promotion_sku_id;
    setSelectedPromotionId(promotion.promotion_id);
    setDeleteSkuState({ promotionId: promotion.promotion_id, sku });
    setDeleteSkuError("");
    setDeleteSkuNeedsRefresh(false);
    setSuccessMessage("");
  }

  function handleCloseDeleteSku() {
    if (deletingSkuRef.current) return;
    if (deleteSkuNeedsRefresh) {
      setSelectedPromotionId(null);
      restoreDeleteSkuFocusRef.current = null;
      setLoading(true);
      setReloadKey((previous) => previous + 1);
    }
    setDeleteSkuState(null);
    setDeleteSkuError("");
    setDeleteSkuNeedsRefresh(false);
  }

  function handleRefreshAfterDeleteSku() {
    if (deletingSkuRef.current) return;
    handleCloseDeleteSku();
  }

  async function handleDeletePromotionSku(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!deleteSkuState || deletingSkuRef.current || deleteSkuNeedsRefresh) return;
    setDeleteSkuError("");

    const { promotionId, sku } = deleteSkuState;
    const skuId = sku.promotion_sku_id;
    const promotion = promotions.find((item) => item.promotion_id === promotionId);
    const currentSku = promotion?.promotion_skus?.find((item) => item.promotion_sku_id === skuId);

    if (!promotion || !currentSku || !canEditPromotion(promotion) ||
        promotion.promotion_type.promotion_type_code !== "DIRECT_DISCOUNT") {
      setDeleteSkuError("SKU hoặc chương trình không còn cho phép xóa. Vui lòng làm mới dữ liệu.");
      setDeleteSkuNeedsRefresh(true);
      return;
    }

    deletingSkuRef.current = true;
    setDeletingSku(true);
    try {
      // Chỉ gửi promotion_sku_id, không gửi mã SKU hoặc Request Body.
      const response: DeletePromotionSkuResponse =
        await adminPromotionService.deletePromotionSku(skuId);

      if (response?.success !== true) {
        throw new Error(response?.message || "Không thể xóa SKU khuyến mãi.");
      }

      const updatedPromotion = response.data;
      if (response.deletedSkuId !== skuId ||
          updatedPromotion?.promotion_id !== promotionId ||
          !Array.isArray(updatedPromotion.promotion_skus) ||
          !Array.isArray(updatedPromotion.promotion_coupons) ||
          !updatedPromotion._count || !updatedPromotion.promotion_type ||
          !updatedPromotion.promotion_status ||
          updatedPromotion.promotion_skus.some((item) => item.promotion_sku_id === skuId) ||
          updatedPromotion._count.promotion_skus !== updatedPromotion.promotion_skus.length) {
        // Không gửi DELETE lần nữa khi Backend đã báo thành công.
        setDeleteSkuNeedsRefresh(true);
        setDeleteSkuError("Backend báo xóa thành công nhưng dữ liệu trả về không đầy đủ. Vui lòng làm mới danh sách để đồng bộ dữ liệu.");
        return;
      }

      // Đồng bộ cả bảng chương trình, danh sách SKU và số lượng từ response.
      // selectedPromotion được suy ra từ promotions, không cần reload trang.
      setPromotions((previous) => previous.map((item) =>
        item.promotion_id === promotionId ? updatedPromotion : item,
      ));
      setDeleteSkuState(null);
      setDeleteSkuError("");
      setSuccessMessage(response.message || `Xóa SKU ${sku.promotion_sku_sku} thành công.`);
    } catch (error) {
      const status = (error as { response?: { status?: number } } | null)?.response?.status;
      setDeleteSkuError(getErrorMessage(error, "Không thể xóa SKU khuyến mãi."));
      // 404/409 hoặc mất kết nối: dữ liệu có thể đã thay đổi, kiểm tra lại trước khi thử.
      if (status === 404 || status === 409 || status === undefined || status >= 500) {
        setDeleteSkuNeedsRefresh(true);
      }
    } finally {
      deletingSkuRef.current = false;
      setDeletingSku(false);
    }
  }

  // Focus vào nút Quay lại để tránh vô tình xác nhận xóa.
  // Khi đóng modal, khôi phục vị trí cuộn và focus về chi tiết.
  useEffect(() => {
    if (deletingSkuId !== null) {
      deleteSkuCancelRef.current?.focus();
      return;
    }
    if (restoreDeleteSkuFocusRef.current !== null && selectedPromotionId !== null) {
      const skuId = restoreDeleteSkuFocusRef.current;
      restoreDeleteSkuFocusRef.current = null;
      if (detailBodyRef.current) detailBodyRef.current.scrollTop = detailScrollRef.current;
      const trigger = document.getElementById(`delete-promotion-sku-${skuId}`);
      (trigger ?? addSkuButtonRef.current ?? document.getElementById("close-promotion-detail"))?.focus({ preventScroll: true });
    }
  }, [deletingSkuId, selectedPromotionId]);

  // ==========================================================
  // ADD / UPDATE / DELETE PROMOTION COUPON
  // ==========================================================

  function handleOpenCoupon(promotion: Promotion, mode: "add" | "edit" | "delete", coupon?: PromotionCoupon) {
    if (loading || creatingRef.current || updatingRef.current || addingSkusRef.current ||
        updatingSkuRef.current || deletingSkuRef.current || couponBusyRef.current ||
        showCreateModal || editState || addSkuPromotionId !== null || editSkuState || deleteSkuState || couponDialog ||
        !canEditPromotion(promotion) || promotion.promotion_type.promotion_type_code !== "COUPON" ||
        !Array.isArray(promotion.promotion_coupons)) return;
    if (mode !== "add" && (!coupon || coupon.promotion_coupon_promotion_id !== promotion.promotion_id ||
        coupon.promotion_coupon_used_count !== 0)) return;

    detailScrollRef.current = detailBodyRef.current?.scrollTop ?? 0;
    restoreCouponFocusRef.current = mode === "add" ? "add-promotion-coupon" : `${mode}-promotion-coupon-${coupon!.promotion_coupon_id}`;
    setSelectedPromotionId(promotion.promotion_id);
    setCouponForm(mode !== "add" && coupon ? {
      code: coupon.promotion_coupon_code,
      discountTypeId: coupon.promotion_coupon_promotion_discount_type_id,
      value: String(coupon.promotion_coupon_value),
      minOrder: String(coupon.promotion_coupon_min_order_value),
      maxDiscount: coupon.promotion_coupon_max_discount_value === null ? "" : String(coupon.promotion_coupon_max_discount_value),
      usageLimit: String(coupon.promotion_coupon_usage_limit),
    } : { ...INITIAL_COUPON_FORM });
    setCouponError("");
    setCouponNeedsRefresh(false);
    setSuccessMessage("");
    if (mode === "add") setCouponDialog({ mode, promotionId: promotion.promotion_id });
    else if (coupon) setCouponDialog({ mode, promotionId: promotion.promotion_id, coupon });
  }

  function handleCloseCoupon() {
    if (couponBusyRef.current) return;
    if (couponNeedsRefresh) {
      setSelectedPromotionId(null);
      restoreCouponFocusRef.current = null;
      setLoading(true);
      setReloadKey((previous) => previous + 1);
    }
    setCouponDialog(null);
    setCouponError("");
    setCouponNeedsRefresh(false);
  }

  function updateCouponForm<K extends keyof CouponForm>(field: K, value: CouponForm[K]) {
    if (couponBusyRef.current || couponNeedsRefresh) return;
    setCouponForm((previous) => ({ ...previous, [field]: value }));
    setCouponError("");
  }

  async function handleSubmitCoupon(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!couponDialog || couponBusyRef.current || couponNeedsRefresh) return;
    setCouponError("");
    const { mode, promotionId } = couponDialog;
    const promotion = promotions.find((item) => item.promotion_id === promotionId);
    const original = couponDialog.mode === "add" ? null : couponDialog.coupon;
    const couponId = original?.promotion_coupon_id;
    const current = promotion?.promotion_coupons?.find((item) => item.promotion_coupon_id === couponId);
    if (!promotion || !canEditPromotion(promotion) || promotion.promotion_type.promotion_type_code !== "COUPON" ||
        !Array.isArray(promotion.promotion_coupons) || (mode !== "add" && (!current || current.promotion_coupon_used_count !== 0))) {
      setCouponError("Coupon hoặc chương trình không còn cho phép thao tác. Vui lòng làm mới dữ liệu.");
      setCouponNeedsRefresh(true);
      return;
    }

    const code = couponForm.code.trim();
    const typeId = couponForm.discountTypeId;
    const value = Number(couponForm.value.trim());
    const minOrder = Number(couponForm.minOrder.trim());
    const maxRaw = couponForm.maxDiscount.trim();
    const maxDiscount = maxRaw === "" ? null : Number(maxRaw);
    const usageLimit = Number(couponForm.usageLimit.trim());
    const decimalValid = (raw: string, allowZero = false) => {
      const number = Number(raw.trim());
      return /^\d+(?:\.\d{1,2})?$/.test(raw.trim()) && Number.isFinite(number) &&
        (allowZero ? number >= 0 : number > 0) && number <= MAX_COUPON_DECIMAL;
    };

    if (mode !== "delete") {
      if (!code) { setCouponError("Vui lòng nhập mã Coupon."); return; }
      if (promotions.some((item) => item.promotion_coupons?.some((entry) =>
          entry.promotion_coupon_code === code && entry.promotion_coupon_id !== couponId))) {
        setCouponError("Mã Coupon đã tồn tại trong hệ thống."); return;
      }
      if (typeof typeId !== "number" || !DISCOUNT_TYPE_OPTIONS.some((item) => item.id === typeId)) {
        setCouponError("Vui lòng chọn loại giảm giá."); return;
      }
      if (!decimalValid(couponForm.value)) { setCouponError("Mức giảm phải lớn hơn 0, tối đa 13 chữ số phần nguyên và 2 chữ số thập phân."); return; }
      if (typeId === 1 && value > 100) { setCouponError("Mức giảm phần trăm không được vượt quá 100%."); return; }
      if (!decimalValid(couponForm.minOrder, true)) { setCouponError("Giá trị đơn tối thiểu phải từ 0 trở lên, tối đa 13 chữ số phần nguyên và 2 chữ số thập phân."); return; }
      if (maxRaw !== "" && !decimalValid(maxRaw)) { setCouponError("Mức giảm tối đa phải lớn hơn 0 hoặc để trống nếu không giới hạn."); return; }
      if (!/^\d+$/.test(couponForm.usageLimit.trim()) || !Number.isInteger(usageLimit) || usageLimit < 1 || usageLimit > MAX_COUPON_USAGE) {
        setCouponError("Giới hạn sử dụng phải là số nguyên từ 1 đến 2.147.483.647."); return;
      }
      if (original && code === original.promotion_coupon_code && typeId === original.promotion_coupon_promotion_discount_type_id &&
          value === Number(original.promotion_coupon_value) && minOrder === Number(original.promotion_coupon_min_order_value) &&
          maxDiscount === (original.promotion_coupon_max_discount_value === null ? null : Number(original.promotion_coupon_max_discount_value)) &&
          usageLimit === original.promotion_coupon_usage_limit) {
        setCouponError("Bạn chưa thay đổi thông tin Coupon nào."); return;
      }
    }

    couponBusyRef.current = true;
    setCouponBusy(true);
    try {
      let response: CouponMutationResponse;
      if (mode === "delete") {
        response = await adminPromotionService.deletePromotionCoupon(couponId!);
      } else {
        // Gửi đầy đủ các trường có thể chỉnh sửa, không gửi used_count hay promotion_id.
        // null là bỏ giới hạn mức giảm tối đa.
        const payload = {
          promotion_coupon_code: code,
          promotion_coupon_value: value,
          promotion_coupon_min_order_value: minOrder,
          promotion_coupon_max_discount_value: maxDiscount,
          promotion_coupon_usage_limit: usageLimit,
          promotion_coupon_promotion_discount_type_id: Number(typeId),
        };
        response = mode === "add"
          ? await adminPromotionService.addPromotionCoupon(promotionId, payload)
          : await adminPromotionService.updatePromotionCoupon(couponId!, payload);
      }
      if (response?.success !== true) throw new Error(response?.message || "Không thể thực hiện thao tác Coupon.");
      const updated = response.data;
      if (updated?.promotion_id !== promotionId || !Array.isArray(updated.promotion_coupons) ||
          !Array.isArray(updated.promotion_skus) || !updated.promotion_type || !updated.promotion_status ||
          !updated._count || updated._count.promotion_coupons !== updated.promotion_coupons.length ||
          (mode === "delete" ? response.deletedCouponId !== couponId || updated.promotion_coupons.some((item) => item.promotion_coupon_id === couponId)
            : !updated.promotion_coupons.some((item) => item.promotion_coupon_id === (mode === "add" ? response.addedCouponId : couponId) && item.promotion_coupon_code === code))) {
        setCouponNeedsRefresh(true);
        setCouponError("Backend báo thành công nhưng dữ liệu trả về không đầy đủ. Vui lòng làm mới danh sách trước khi thử lại.");
        return;
      }
      setPromotions((previous) => previous.map((item) => item.promotion_id === promotionId ? updated : item));
      setCouponDialog(null);
      setCouponError("");
      setSuccessMessage(response.message || (mode === "add" ? "Thêm Coupon thành công." : mode === "edit" ? "Cập nhật Coupon thành công." : "Xóa Coupon thành công."));
    } catch (error) {
      const status = (error as { response?: { status?: number } } | null)?.response?.status;
      setCouponError(getErrorMessage(error, "Không thể thực hiện thao tác Coupon."));
      // Không lặp lại thao tác khi kết quả không chắc chắn; 409 của thêm/sửa có thể là mã trùng.
      if (status === undefined || status >= 500 || status === 404 || (mode === "delete" && status === 409)) setCouponNeedsRefresh(true);
    } finally {
      couponBusyRef.current = false;
      setCouponBusy(false);
    }
  }

  useEffect(() => {
    if (couponDialog) {
      if (couponDialog.mode === "delete") couponCancelRef.current?.focus();
      else couponCodeRef.current?.focus();
      return;
    }
    if (restoreCouponFocusRef.current && selectedPromotionId !== null) {
      if (detailBodyRef.current) detailBodyRef.current.scrollTop = detailScrollRef.current;
      const trigger = document.getElementById(restoreCouponFocusRef.current);
      restoreCouponFocusRef.current = null;
      (trigger ?? document.getElementById("add-promotion-coupon") ?? document.getElementById("close-promotion-detail"))?.focus({ preventScroll: true });
    }
  }, [couponDialog, selectedPromotionId]);

  // ==========================================================
  // PUBLISH / CANCEL PROMOTION
  // ==========================================================

  function handleOpenLifecycle(promotion: Promotion, action: LifecycleAction, fromDetail = false) {
    if (loading || creatingRef.current || updatingRef.current || addingSkusRef.current ||
        updatingSkuRef.current || deletingSkuRef.current || couponBusyRef.current || lifecycleBusyRef.current ||
        showCreateModal || editState || addSkuPromotionId !== null || editSkuState || deleteSkuState ||
        couponDialog || lifecycleDialog) return;
    const status = promotion.promotion_status.promotion_status_code;
    if (action === "publish" ? status !== "DRAFT" : !["DRAFT", "SCHEDULED", "ACTIVE"].includes(status)) return;

    if (fromDetail) detailScrollRef.current = detailBodyRef.current?.scrollTop ?? 0;
    lifecycleRestoreRef.current = {
      id: `${fromDetail ? "detail" : "table"}-${action}-promotion-${promotion.promotion_id}`,
      promotionId: promotion.promotion_id,
      fromDetail,
    };
    setLifecycleNow(Date.now());
    setLifecycleError("");
    setLifecycleNeedsRefresh(false);
    setSuccessMessage("");
    setLifecycleDialog({ action, promotionId: promotion.promotion_id, fromDetail });
  }

  function handleCloseLifecycle() {
    if (lifecycleBusyRef.current) return;
    if (lifecycleNeedsRefresh) {
      setSelectedPromotionId(null);
      lifecycleRestoreRef.current = null;
      setLoading(true);
      setReloadKey((previous) => previous + 1);
    }
    setLifecycleDialog(null);
    setLifecycleError("");
    setLifecycleNeedsRefresh(false);
  }

  async function handleSubmitLifecycle(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!lifecycleDialog || lifecycleBusyRef.current || lifecycleNeedsRefresh) return;
    setLifecycleError("");
    const { action, promotionId } = lifecycleDialog;
    const promotion = promotions.find((item) => item.promotion_id === promotionId);
    if (!promotion) {
      setLifecycleError("Chương trình không còn tồn tại. Vui lòng làm mới dữ liệu.");
      setLifecycleNeedsRefresh(true);
      return;
    }
    const now = Date.now();
    setLifecycleNow(now);
    const validationError = getLifecycleError(promotion, action, now);
    if (validationError) {
      setLifecycleError(validationError);
      return;
    }

    lifecycleBusyRef.current = true;
    setLifecycleBusy(true);
    try {
      // Không gửi Request Body. Backend xác định trạng thái bằng thời gian máy chủ.
      const response: LifecycleResponse = action === "publish"
        ? await adminPromotionService.publishPromotion(promotionId)
        : await adminPromotionService.cancelPromotion(promotionId);
      if (response?.success !== true) {
        setLifecycleError(response?.message || "Không thể cập nhật trạng thái chương trình.");
        setLifecycleNeedsRefresh(true);
        return;
      }
      const updated = response.data;
      const status = updated?.promotion_status?.promotion_status_code;
      const validStatus = action === "publish" ? status === "SCHEDULED" || status === "ACTIVE" : status === "CANCELLED";
      if (updated?.promotion_id !== promotionId || !validStatus || response.newStatus !== status ||
          !updated.promotion_type || !updated._count || !Array.isArray(updated.promotion_skus) ||
          !Array.isArray(updated.promotion_coupons) ||
          updated._count.promotion_skus !== updated.promotion_skus.length ||
          updated._count.promotion_coupons !== updated.promotion_coupons.length) {
        // Backend đã báo thành công: không gửi lại lệnh khi response thiếu dữ liệu.
        setLifecycleNeedsRefresh(true);
        setLifecycleError("Backend báo thành công nhưng dữ liệu trả về không đầy đủ hoặc không nhất quán. Vui lòng làm mới danh sách trước khi thao tác tiếp.");
        return;
      }
      setPromotions((previous) => previous.map((item) =>
        item.promotion_id === promotionId ? updated : item,
      ));
      // Giữ bộ lọc và modal chi tiết; trạng thái, thống kê, nút thao tác tự cập nhật.
      setLifecycleDialog(null);
      setLifecycleError("");
      setSuccessMessage(response.message || (action === "cancel"
        ? "Hủy chương trình khuyến mãi thành công."
        : status === "SCHEDULED" ? "Phát hành thành công. Chương trình đã được lên lịch." : "Phát hành thành công. Chương trình đang diễn ra."));
    } catch (error) {
      const status = (error as { response?: { status?: number } } | null)?.response?.status;
      setLifecycleError(getErrorMessage(error, "Không thể cập nhật trạng thái chương trình."));
      // Tránh gửi lại thao tác khi trạng thái đã đổi hoặc kết quả chưa chắc chắn.
      if (status === undefined || status >= 500 || status === 400 || status === 404 || status === 409) {
        setLifecycleNeedsRefresh(true);
      }
    } finally {
      lifecycleBusyRef.current = false;
      setLifecycleBusy(false);
    }
  }

  // Cập nhật dự kiến theo thời gian trình duyệt trong lúc mở modal xác nhận.
  useEffect(() => {
    if (!lifecycleDialog) return;
    const timer = window.setInterval(() => setLifecycleNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [lifecycleDialog]);

  useEffect(() => {
    if (lifecycleDialog) {
      lifecycleBackRef.current?.focus();
      return;
    }
    const restore = lifecycleRestoreRef.current;
    if (!restore) return;
    lifecycleRestoreRef.current = null;
    if (restore.fromDetail && detailBodyRef.current) detailBodyRef.current.scrollTop = detailScrollRef.current;
    const target = document.getElementById(restore.id) ?? (restore.fromDetail
      ? document.getElementById("close-promotion-detail")
      : document.getElementById(`table-detail-promotion-${restore.promotionId}`));
    (target ?? createButtonRef.current)?.focus({ preventScroll: true });
  }, [lifecycleDialog]);


  // FOCUS CREATE MODAL VÀ KHÔI PHỤC FOCUS KHI ĐÓNG
  useEffect(() => {
    if (!showCreateModal) return;
    const trigger = createButtonRef.current;
    createNameRef.current?.focus();
    return () => trigger?.focus();
  }, [showCreateModal]);

  // FOCUS UPDATE MODAL VÀ KHÔI PHỤC FOCUS KHI ĐÓNG
  useEffect(() => {
    if (!editState) return;
    const trigger = editTriggerRef.current;
    editNameRef.current?.focus();
    return () => {
      if (editState.fromDetail) {
        detailEditButtonRef.current?.focus();
      } else if (trigger?.isConnected) {
        trigger.focus();
      } else {
        createButtonRef.current?.focus();
      }
    };
  }, [editState]);

  // CLOSE MODALS WITH ESC / LOCK BODY SCROLL
  useEffect(() => {
    if (selectedPromotionId === null && !showCreateModal && !editState && addSkuPromotionId === null && editingSkuId === null && deletingSkuId === null && !couponDialog && !lifecycleDialog) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        if (lifecycleDialog) {
          if (!lifecycleBusyRef.current) {
            if (lifecycleNeedsRefresh) {
              setSelectedPromotionId(null);
              lifecycleRestoreRef.current = null;
              setLoading(true);
              setReloadKey((previous) => previous + 1);
            }
            setLifecycleDialog(null);
            setLifecycleError("");
            setLifecycleNeedsRefresh(false);
          }
        } else if (couponDialog) {
          if (!couponBusyRef.current) {
            if (couponNeedsRefresh) {
              setSelectedPromotionId(null);
              restoreCouponFocusRef.current = null;
              setLoading(true);
              setReloadKey((previous) => previous + 1);
            }
            setCouponDialog(null);
            setCouponError("");
            setCouponNeedsRefresh(false);
          }
        } else if (deletingSkuId !== null) {
          if (!deletingSkuRef.current) {
            if (deleteSkuNeedsRefresh) {
              setSelectedPromotionId(null);
              restoreDeleteSkuFocusRef.current = null;
              setLoading(true);
              setReloadKey((previous) => previous + 1);
            }
            setDeleteSkuState(null);
            setDeleteSkuError("");
            setDeleteSkuNeedsRefresh(false);
          }
        } else if (editingSkuId !== null) {
          if (!updatingSkuRef.current) {
            setEditSkuState(null);
            setUpdateSkuError("");
          }
        } else if (addSkuPromotionId !== null) {
          if (!addingSkusRef.current) {
            setAddSkuPromotionId(null);
            setSkuRows([]);
            setAddSkuError("");
          }
        } else if (editState) {
          if (!updatingRef.current) {
            setEditState(null);
            setEditForm(null);
            setUpdateError("");
          }
        } else if (showCreateModal) {
          if (!creatingRef.current) {
            setShowCreateModal(false);
            setCreateError("");
          }
        } else {
          setSelectedPromotionId(null);
        }
      }

      // Giữ Tab focus bên trong modal tạo hoặc chỉnh sửa chương trình.
      const dialog = lifecycleDialog ? lifecycleDialogRef.current : couponDialog ? couponDialogRef.current : deletingSkuId !== null ? deleteSkuDialogRef.current : editingSkuId !== null ? editSkuDialogRef.current : addSkuPromotionId !== null ? addSkuDialogRef.current : editState ? editDialogRef.current : showCreateModal ? createDialogRef.current : null;
      if (event.key === "Tab" && dialog) {
        const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(
          'button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), [tabindex="0"]',
        )).filter((element) => !element.matches(":disabled"));
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (!first || !last) {
          event.preventDefault();
          dialog.focus();
        } else if (!dialog.contains(document.activeElement)) {
          event.preventDefault();
          (event.shiftKey ? last : first).focus();
        } else if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [selectedPromotionId, showCreateModal, editState, addSkuPromotionId, editingSkuId, deletingSkuId, deleteSkuNeedsRefresh, couponDialog, couponNeedsRefresh, lifecycleDialog, lifecycleNeedsRefresh]);

  // ==========================================================
  // 5. RENDER
  // ==========================================================

  return (
    <div className="promotion-ui min-h-screen bg-slate-50 p-4 md:p-6">
      <style>{`
        .promotion-ui input:not([type="checkbox"]):not([type="radio"]):not(:disabled):not([readonly]),
        .promotion-ui select:not(:disabled), .promotion-ui textarea:not(:disabled):not([readonly]) {
          border-color: #cbd5e1; background-color: #f8fafc; border-radius: 12px;
          box-shadow: 0 1px 2px rgb(15 23 42 / 0.05); transition: background-color .2s, border-color .2s, box-shadow .2s;
        }
        .promotion-ui input:not([type="checkbox"]):not([type="radio"]):not(:disabled):not([readonly]), .promotion-ui select:not(:disabled) { min-height: 48px; }
        .promotion-ui input:not(:disabled):not([readonly]):hover, .promotion-ui select:not(:disabled):hover, .promotion-ui textarea:not(:disabled):not([readonly]):hover { border-color: #93c5fd; background-color: white; }
        .promotion-ui input:not(:disabled):not([readonly]):focus, .promotion-ui select:not(:disabled):focus, .promotion-ui textarea:not(:disabled):not([readonly]):focus { border-color: #3b82f6; background-color: white; box-shadow: 0 0 0 4px rgb(59 130 246 / .12); }
        .promotion-ui button:not(:disabled) { cursor: pointer; }
        .promotion-ui button:focus-visible { outline: 2px solid #60a5fa; outline-offset: 2px; }
        .promotion-ui button:not(:disabled):hover { filter: brightness(.99); }
        .promotion-ui label { transition: color .18s ease; }
        .promotion-ui div:focus-within > label { color: #2563eb; }
        @keyframes promotion-enter { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes promotion-toast-ring { from { stroke-dashoffset: 0; } to { stroke-dashoffset: 100; } }
        @media (prefers-reduced-motion: no-preference) {
          .promotion-page-in { animation: promotion-enter .32s ease-out both; }
          .promotion-dialog-in { animation: promotion-enter .22s ease-out both; }
          .promotion-toast-in { animation: promotion-enter .2s ease-out both; }
          .promotion-ui button { transition: background-color .18s, border-color .18s, color .18s, box-shadow .18s, transform .15s; }
          .promotion-ui button:not(:disabled):active { transform: scale(.98); }
        }
      `}</style>

      <div className="promotion-page-in mx-auto max-w-[1800px] space-y-6">

        {/* ================================================
            5.1. PAGE HEADER
        ================================================ */}

        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="mb-2 flex items-center gap-2 text-sm text-slate-500"><span>Quản trị hệ thống</span><span aria-hidden="true"><ChevronRight size={14} /></span><span className="font-medium text-blue-600">Quản lý khuyến mãi</span></div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
              Quản lý khuyến mãi
            </h1>

            <p className="mt-1 text-sm text-slate-500">
              Quản lý các chương trình giảm giá trực tiếp và
              mã giảm giá của hệ thống.
            </p>
          </div>

          <button
            ref={createButtonRef}
            type="button"
            onClick={handleOpenCreate}
            disabled={loading || Boolean(error) || creating}
            className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Plus size={18} /> Tạo chương trình
          </button>
        </div>

        {/* ================================================
            5.2. STATISTICS
        ================================================ */}

        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 2xl:grid-cols-6">
          {statisticCards.map((card) => (
            <button
              type="button"
              key={card.filter}
              onClick={() => {
                setStatusFilter(card.filter);
                setCurrentPage(1);
              }}
              className={`group rounded-2xl border bg-white p-4 text-left shadow-sm transition-all duration-200 hover:border-blue-300 hover:shadow-md motion-safe:hover:-translate-y-0.5 ${
                statusFilter === card.filter
                  ? "border-blue-300 ring-2 ring-blue-100"
                  : card.border
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500 xl:text-sm">
                  {card.label}
                </span>

                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-bold transition-transform motion-safe:group-hover:scale-110 ${card.background} ${card.color}`}
                >
                  {(() => { const Icon = PROMOTION_STAT_ICONS[card.filter]; return <Icon size={19} aria-hidden="true" />; })()}
                </span>
              </div>

              <p
                className={`mt-4 text-3xl font-bold tabular-nums tracking-tight ${card.color}`}
              >
                {loading || error ? "--" : card.value}
              </p>
            </button>
          ))}
        </div>

        {/* ================================================
            5.3. PROMOTION LIST
        ================================================ */}

        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">

          {/* LIST HEADER */}

          <div className="border-b border-slate-200 bg-gradient-to-r from-white to-slate-50 p-5">
            <h2 className="text-lg font-semibold text-slate-900">
              Danh sách chương trình khuyến mãi
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              Theo dõi và quản lý các chương trình khuyến mãi.
            </p>
          </div>

          {/* ==============================================
              SEARCH & FILTER
          ============================================== */}

          <div className="flex flex-col gap-3 border-b border-slate-200 p-5 xl:flex-row xl:items-center">

            {/* SEARCH */}

            <div className="group relative min-w-0 flex-1">
              <svg
                aria-hidden="true"
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={1.8}
                stroke="currentColor"
                className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400 transition-colors group-focus-within:text-blue-600"
              >
                <circle cx="11" cy="11" r="7" />
                <path
                  strokeLinecap="round"
                  d="m20 20-4-4"
                />
              </svg>

              <input
                type="text"
                aria-label="Tìm kiếm khuyến mãi"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Tìm kiếm chương trình khuyến mãi..."
                className="h-11 w-full rounded-lg border border-slate-300 bg-white pl-10 pr-10 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />
              {search && <button type="button" aria-label="Xóa từ khóa" onClick={() => { setSearch(""); setCurrentPage(1); }} className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-slate-400 hover:bg-blue-50 hover:text-blue-600"><X size={16} /></button>}
            </div>

            {/* TYPE FILTER */}

            <select
              aria-label="Lọc theo loại khuyến mãi"
              value={typeFilter}
              onChange={(event) => {
                setTypeFilter(
                  event.target.value as PromotionTypeCode | "ALL",
                );
                setCurrentPage(1);
              }}
              className="h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-700 outline-none focus:border-blue-500"
            >
              <option value="ALL">Tất cả loại khuyến mãi</option>
              <option value="DIRECT_DISCOUNT">
                Giảm giá trực tiếp
              </option>
              <option value="COUPON">Mã giảm giá</option>
            </select>

            {/* STATUS FILTER */}

            <select
              aria-label="Lọc theo trạng thái"
              value={statusFilter}
              onChange={(event) => {
                setStatusFilter(
                  event.target.value as PromotionStatusCode | "ALL",
                );
                setCurrentPage(1);
              }}
              className="h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-700 outline-none focus:border-blue-500"
            >
              <option value="ALL">Tất cả trạng thái</option>
              <option value="DRAFT">Nháp</option>
              <option value="SCHEDULED">Đã lên lịch</option>
              <option value="ACTIVE">Đang diễn ra</option>
              <option value="EXPIRED">Đã hết hạn</option>
              <option value="CANCELLED">Đã hủy</option>
            </select>

            {/* RESET FILTER */}

            <button
              type="button"
              onClick={() => { handleResetFilters(); notify("info", "Đã đặt lại bộ lọc."); }}
              className="h-11 rounded-lg border border-slate-300 px-4 text-sm font-medium text-slate-600 transition hover:bg-slate-50"
            >
              Đặt lại
            </button>

            {/* REFRESH BUTTON */}

            <button
              type="button"
              onClick={handleRefresh}
              disabled={loading}
              className="flex h-11 items-center justify-center gap-2 rounded-lg border border-slate-300 px-4 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <svg
                aria-hidden="true"
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={1.8}
                stroke="currentColor"
                className={`h-4 w-4 ${
                  loading ? "animate-spin" : ""
                }`}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M20 11a8 8 0 0 0-14-5L3 9m0 0V3m0 6h6m-5 4a8 8 0 0 0 14 5l3-3m0 0v6m0-6h-6"
                />
              </svg>

              Làm mới
            </button>
          </div>

          {/* RESULT INFORMATION */}

          <div className="flex items-center justify-between px-5 py-4">
            <p className="text-sm text-slate-500">
              Kết quả:{" "}
              <span className="font-semibold text-slate-900">
                {loading || error
                  ? "--"
                  : filteredPromotions.length}
              </span>{" "}
              chương trình
            </p>

            <select
              aria-label="Số dòng trên mỗi trang"
              value={pageSize}
              onChange={(event) => {
                setPageSize(Number(event.target.value));
                setCurrentPage(1);
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 outline-none"
            >
              <option value={10}>10 dòng / trang</option>
              <option value={20}>20 dòng / trang</option>
              <option value={50}>50 dòng / trang</option>
              <option value={100}>100 dòng / trang</option>
            </select>
          </div>

          {/* ==============================================
              LOADING STATE
          ============================================== */}

          {loading ? (
            <div
              role="status"
              className="flex min-h-[300px] flex-col items-center justify-center gap-4"
            >
              <div className="h-10 w-10 animate-spin rounded-full border-4 border-blue-100 border-t-blue-600" />

              <p className="text-sm text-slate-500">
                Đang tải danh sách khuyến mãi...
              </p>
            </div>
          ) : error ? (

            /* ERROR STATE */

            <div
              role="alert"
              className="flex min-h-[300px] flex-col items-center justify-center gap-3 px-5"
            >
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-red-100 text-2xl font-bold text-red-600">
                !
              </div>

              <h3 className="font-semibold text-slate-900">
                Không thể tải dữ liệu
              </h3>

              <p className="text-center text-sm text-red-600">
                {error}
              </p>

              <button
                type="button"
                onClick={handleRefresh}
                className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
              >
                Thử lại
              </button>
            </div>
          ) : filteredPromotions.length === 0 ? (

            /* EMPTY STATE */

            <div className="flex min-h-[300px] flex-col items-center justify-center gap-3 px-5">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-slate-100">
                <svg
                  aria-hidden="true"
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.5}
                  className="h-8 w-8 text-slate-400"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M4 4h9l8 8-9 9-8-8V4Z"
                  />
                  <circle cx="8.5" cy="8.5" r="1" />
                </svg>
              </div>

              <h3 className="font-semibold text-slate-900">
                Không tìm thấy chương trình khuyến mãi
              </h3>

              <p className="text-center text-sm text-slate-500">
                Chưa có dữ liệu hoặc không có kết quả phù hợp
                với bộ lọc hiện tại.
              </p>

              <button
                type="button"
                onClick={() => { handleResetFilters(); notify("info", "Đã đặt lại bộ lọc."); }}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Xóa bộ lọc
              </button>
            </div>
          ) : (

            /* ============================================
                PROMOTION TABLE
            ============================================ */

            <div className="overflow-x-auto overscroll-x-contain [scrollbar-color:#cbd5e1_transparent]">
              <table className="w-full min-w-[1540px] text-left text-sm">
                <thead className="border-y border-blue-200 bg-blue-50">
                  <tr className="text-sm font-semibold text-slate-700">
                    <th scope="col" className="border-b border-blue-200 px-5 py-4"><span className="flex items-center gap-2 whitespace-nowrap"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-blue-100 bg-white text-blue-600"><Hash size={15} aria-hidden="true" /></span><span className="text-[13px] font-semibold text-slate-700">ID</span></span></th>

                    <th scope="col" className="border-b border-blue-200 min-w-[250px] px-5 py-4"><span className="flex items-center gap-2 whitespace-nowrap"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-blue-100 bg-white text-blue-600"><Tag size={15} aria-hidden="true" /></span><span className="text-[13px] font-semibold text-slate-700">Chương trình khuyến mãi</span></span></th>

                    <th scope="col" className="border-b border-blue-200 px-5 py-4"><span className="flex items-center gap-2 whitespace-nowrap"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-blue-100 bg-white text-blue-600"><Layers size={15} aria-hidden="true" /></span><span className="text-[13px] font-semibold text-slate-700">Loại khuyến mãi</span></span></th>

                    <th scope="col" className="border-b border-blue-200 px-5 py-4"><span className="flex items-center gap-2 whitespace-nowrap"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-blue-100 bg-white text-blue-600"><CalendarClock size={15} aria-hidden="true" /></span><span className="text-[13px] font-semibold text-slate-700">Thời gian áp dụng</span></span></th>

                    <th scope="col" className="border-b border-blue-200 px-5 py-4"><span className="flex items-center gap-2 whitespace-nowrap"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-blue-100 bg-white text-blue-600"><Layers size={15} aria-hidden="true" /></span><span className="text-[13px] font-semibold text-slate-700">Phạm vi áp dụng</span></span></th>

                    <th scope="col" className="border-b border-blue-200 px-5 py-4"><span className="flex items-center gap-2 whitespace-nowrap"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-blue-100 bg-white text-blue-600"><Clock size={15} aria-hidden="true" /></span><span className="text-[13px] font-semibold text-slate-700">Trạng thái</span></span></th>

                    <th scope="col" className="border-b border-blue-200 px-5 py-4"><span className="flex items-center gap-2 whitespace-nowrap"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-blue-100 bg-white text-blue-600"><CalendarDays size={15} aria-hidden="true" /></span><span className="text-[13px] font-semibold text-slate-700">Ngày tạo</span></span></th>

                    <th scope="col" className="border-b border-blue-200 px-5 py-4 text-center"><span className="flex items-center gap-2 whitespace-nowrap justify-center"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-blue-100 bg-white text-blue-600"><Settings2 size={15} aria-hidden="true" /></span><span className="text-[13px] font-semibold text-slate-700">Thao tác</span></span></th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {paginatedPromotions.map((promotion) => {
                    const typeCode =
                      promotion.promotion_type.promotion_type_code;

                    const statusCode =
                      promotion.promotion_status.promotion_status_code;

                    const typeConfig = TYPE_CONFIG[typeCode];
                    const statusConfig = STATUS_CONFIG[statusCode];

                    return (
                      <tr
                        key={promotion.promotion_id}
                        className="group bg-white transition-colors duration-200 even:bg-slate-50/60 hover:bg-blue-50/80 focus-within:bg-blue-50/80"
                      >
                        {/* ID */}

                        <td className="whitespace-nowrap px-5 py-4 font-semibold text-slate-700">
                          #{promotion.promotion_id}
                        </td>

                        {/* NAME & DESCRIPTION */}

                        <td className="px-5 py-4">
                          <p className="font-semibold text-slate-900">
                            {promotion.promotion_name}
                          </p>

                          <p
                            title={promotion.promotion_description}
                            className="mt-1 max-w-[280px] truncate text-xs text-slate-500"
                          >
                            {promotion.promotion_description}
                          </p>
                        </td>

                        {/* PROMOTION TYPE */}

                        <td className="whitespace-nowrap px-5 py-4">
                          <span
                            className={`inline-flex rounded-md px-2.5 py-1.5 text-xs font-semibold ${
                              typeConfig?.className ||
                              "bg-slate-100 text-slate-700"
                            }`}
                          >
                            {typeConfig?.label ||
                              promotion.promotion_type
                                .promotion_type_name}
                          </span>
                        </td>

                        {/* START & END TIME */}

                        <td className="whitespace-nowrap px-5 py-4">
                          <div className="space-y-1 text-xs">
                            <p>
                              <span className="text-slate-400">
                                Từ:{" "}
                              </span>

                              <span className="font-medium text-slate-700">
                                {formatDateTime(
                                  promotion.promotion_start_at,
                                )}
                              </span>
                            </p>

                            <p>
                              <span className="text-slate-400">
                                Đến:{" "}
                              </span>

                              <span className="font-medium text-slate-700">
                                {formatDateTime(
                                  promotion.promotion_end_at,
                                )}
                              </span>
                            </p>
                          </div>
                        </td>

                        {/* SKU / COUPON COUNT */}

                        <td className="whitespace-nowrap px-5 py-4">
                          {typeCode === "DIRECT_DISCOUNT" ? (
                            <span className="font-medium text-slate-700">
                              {promotion._count.promotion_skus} SKU
                            </span>
                          ) : (
                            <span className="font-medium text-slate-700">
                              {promotion._count.promotion_coupons}{" "}
                              Coupon
                            </span>
                          )}
                        </td>

                        {/* STATUS */}

                        <td className="whitespace-nowrap px-5 py-4">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ${
                              statusConfig?.className ||
                              "bg-slate-100 text-slate-700"
                            }`}
                          >
                            <span className="h-1.5 w-1.5 rounded-full bg-current" />

                            {statusConfig?.label ||
                              promotion.promotion_status
                                .promotion_status_name}
                          </span>
                        </td>

                        {/* CREATED AT */}

                        <td className="whitespace-nowrap px-5 py-4 text-xs text-slate-600">
                          {formatDateTime(
                            promotion.promotion_created_at,
                          )}
                        </td>

                        {/* ACTIONS */}

                        <td className="px-5 py-4">
                          <div className="flex items-center justify-center gap-2">

                            <button
                              type="button"
                              id={`table-detail-promotion-${promotion.promotion_id}`}
                              onClick={() =>
                                handleViewDetail(promotion)
                              }
                              className="whitespace-nowrap rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 transition hover:bg-blue-100"
                            >
                              Chi tiết
                            </button>

                            {["DRAFT", "SCHEDULED"].includes(
                              statusCode,
                            ) && (
                              <button
                                type="button"
                                onClick={(event) => handleOpenEdit(promotion, event.currentTarget)}
                                disabled={loading || updating}
                                className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                Sửa
                              </button>
                            )}

                            {statusCode === "DRAFT" && (
                              <button type="button" id={`table-publish-promotion-${promotion.promotion_id}`}
                                onClick={() => handleOpenLifecycle(promotion, "publish")}
                                disabled={loading || lifecycleBusy}
                                className="whitespace-nowrap rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50">
                                Phát hành
                              </button>
                            )}
                            {["DRAFT", "SCHEDULED", "ACTIVE"].includes(statusCode) && (
                              <button type="button" id={`table-cancel-promotion-${promotion.promotion_id}`}
                                onClick={() => handleOpenLifecycle(promotion, "cancel")}
                                disabled={loading || lifecycleBusy}
                                className="whitespace-nowrap rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-50">
                                Hủy
                              </button>
                            )}

                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* ==============================================
              5.4. PAGINATION
          ============================================== */}

          {!loading && !error && filteredPromotions.length > 0 && (
            <div className="flex flex-col gap-4 border-t border-slate-200 p-5 md:flex-row md:items-center md:justify-between">

              <p className="text-sm text-slate-500">
                Hiển thị{" "}
                <span className="font-semibold text-slate-800">
                  {startIndex + 1}
                </span>{" "}
                đến{" "}
                <span className="font-semibold text-slate-800">
                  {Math.min(
                    startIndex + pageSize,
                    filteredPromotions.length,
                  )}
                </span>{" "}
                trong tổng số{" "}
                <span className="font-semibold text-slate-800">
                  {filteredPromotions.length}
                </span>{" "}
                chương trình
              </p>

              <div className="flex flex-wrap items-center gap-2">

                <button
                  type="button"
                  disabled={activePage === 1}
                  onClick={() =>
                    setCurrentPage(activePage - 1)
                  }
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-600 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Trước
                </button>

                {pageNumbers.map((page) => (
                  <button
                    type="button"
                    key={page}
                    aria-current={
                      activePage === page ? "page" : undefined
                    }
                    onClick={() => setCurrentPage(page)}
                    className={`min-w-9 rounded-lg border px-3 py-2 text-sm font-medium transition ${
                      activePage === page
                        ? "border-blue-600 bg-blue-600 text-white"
                        : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    {page}
                  </button>
                ))}

                <button
                  type="button"
                  disabled={activePage >= totalPages}
                  onClick={() =>
                    setCurrentPage(activePage + 1)
                  }
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-600 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Sau
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ==================================================
          6. CREATE PROMOTION MODAL
      ================================================== */}

      {showCreateModal && (
        <div
          onClick={handleCloseCreate}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
        >
          <div
            ref={createDialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-promotion-title"
            onClick={(event) => event.stopPropagation()}
            className="flex max-h-[90vh] w-full max-w-2xl promotion-dialog-in flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl outline-none"
          >
            <div className="flex items-center justify-between border-b border-slate-200 bg-gradient-to-r from-white to-blue-50/60 px-6 py-5">
              <div>
                <h2 id="create-promotion-title" className="text-xl font-bold text-slate-900">
                  Tạo chương trình khuyến mãi
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Nhập thông tin để tạo chương trình mới.
                </p>
              </div>
              <button
                type="button"
                aria-label="Đóng modal tạo khuyến mãi"
                disabled={creating}
                onClick={handleCloseCreate}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-2xl text-slate-500 transition hover:bg-slate-100 disabled:opacity-40"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleCreatePromotion} className="flex min-h-0 flex-1 flex-col" aria-busy={creating}>
              <div className="space-y-5 overflow-y-auto p-6">
                {createError && (
                  <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                    {createError}
                  </div>
                )}

                <fieldset disabled={creating} className="min-w-0 space-y-5 disabled:opacity-70">
                  <div>
                    <label htmlFor="promotion-name" className="mb-2 block text-sm font-semibold text-slate-700">
                      Tên chương trình <span className="text-red-500">*</span>
                    </label>
                    <input
                      ref={createNameRef}
                      id="promotion-name"
                      type="text"
                      required
                      value={createForm.promotion_name}
                      onChange={(event) => updateCreateForm("promotion_name", event.target.value)}
                      placeholder="VD: Khuyến mãi Giáng sinh 2026"
                      className="h-11 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                    />
                  </div>

                  <div>
                    <label htmlFor="promotion-description" className="mb-2 block text-sm font-semibold text-slate-700">
                      Mô tả chương trình <span className="text-red-500">*</span>
                    </label>
                    <textarea
                      id="promotion-description"
                      required
                      rows={4}
                      value={createForm.promotion_description}
                      onChange={(event) => updateCreateForm("promotion_description", event.target.value)}
                      placeholder="Nhập nội dung mô tả chương trình..."
                      className="w-full resize-y rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                    />
                  </div>

                  <div>
                    <label htmlFor="promotion-type" className="mb-2 block text-sm font-semibold text-slate-700">
                      Loại khuyến mãi <span className="text-red-500">*</span>
                    </label>
                    <select
                      id="promotion-type"
                      required
                      value={createForm.promotion_promotion_type_id}
                      onChange={(event) => updateCreateForm("promotion_promotion_type_id", event.target.value === "" ? "" : Number(event.target.value))}
                      className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                    >
                      <option value="">Chọn loại chương trình</option>
                      {PROMOTION_TYPE_OPTIONS.map((type) => (
                        <option key={type.id} value={type.id}>{type.label}</option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="min-w-0">
                      <label htmlFor="promotion-start" className="mb-2 block text-sm font-semibold text-slate-700">
                        Thời gian bắt đầu <span className="text-red-500">*</span>
                      </label>
                      <input
                        id="promotion-start"
                        type="datetime-local"
                        required
                        value={createForm.promotion_start_at}
                        onChange={(event) => updateCreateForm("promotion_start_at", event.target.value)}
                        className="h-11 w-full min-w-0 rounded-lg border border-slate-300 px-3 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                      />
                    </div>
                    <div className="min-w-0">
                      <label htmlFor="promotion-end" className="mb-2 block text-sm font-semibold text-slate-700">
                        Thời gian kết thúc <span className="text-red-500">*</span>
                      </label>
                      <input
                        id="promotion-end"
                        type="datetime-local"
                        required
                        min={createForm.promotion_start_at || undefined}
                        value={createForm.promotion_end_at}
                        onChange={(event) => updateCreateForm("promotion_end_at", event.target.value)}
                        className="h-11 w-full min-w-0 rounded-lg border border-slate-300 px-3 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                      />
                    </div>
                  </div>
                  <p className="text-xs text-slate-500">Thời gian được tính theo giờ Việt Nam (UTC+7).</p>
                </fieldset>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-sm font-medium text-slate-600">Trạng thái mặc định</span>
                    <span className="rounded-full bg-slate-200 px-3 py-1 text-xs font-semibold text-slate-700">Nháp (DRAFT)</span>
                  </div>
                  <p className="mt-2 text-sm leading-6 text-slate-500">
                    {createForm.promotion_promotion_type_id === 1
                      ? "Sau khi tạo, bạn có thể bổ sung SKU và mức giảm giá khi chức năng quản lý SKU được triển khai."
                      : createForm.promotion_promotion_type_id === 2
                        ? "Sau khi tạo, bạn có thể bổ sung mã coupon và điều kiện áp dụng khi chức năng quản lý coupon được triển khai."
                        : "Chương trình chưa được áp dụng cho khách hàng cho đến khi phát hành."}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4">
                <button
                  type="button"
                  disabled={creating}
                  onClick={handleCloseCreate}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {creating && <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />}
                  {creating ? "Đang tạo..." : "Tạo chương trình"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================================================
          UPDATE PROMOTION MODAL
      ================================================== */}

      {editState && editForm && (
        <div
          onClick={handleCloseEdit}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
        >
          <div
            ref={editDialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-promotion-title"
            onClick={(event) => event.stopPropagation()}
            className="flex max-h-[90vh] w-full max-w-2xl promotion-dialog-in flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl outline-none"
          >
            <div className="flex items-center justify-between border-b border-slate-200 bg-gradient-to-r from-white to-blue-50/60 px-6 py-5">
              <div>
                <h2 id="edit-promotion-title" className="text-xl font-bold text-slate-900">
                  Chỉnh sửa chương trình khuyến mãi
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Mã chương trình: #{editState.promotion.promotion_id}
                </p>
              </div>
              <button
                type="button"
                aria-label="Đóng modal chỉnh sửa khuyến mãi"
                disabled={updating}
                onClick={handleCloseEdit}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-2xl text-slate-500 transition hover:bg-slate-100 disabled:opacity-40"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleUpdatePromotion} className="flex min-h-0 flex-1 flex-col" aria-busy={updating}>
              <div className="space-y-5 overflow-y-auto p-6">
                {updateError && (
                  <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                    {updateError}
                  </div>
                )}

                <fieldset disabled={updating} className="min-w-0 space-y-5 disabled:opacity-70">
                  <div>
                    <label htmlFor="edit-promotion-name" className="mb-2 block text-sm font-semibold text-slate-700">
                      Tên chương trình <span className="text-red-500">*</span>
                    </label>
                    <input
                      ref={editNameRef}
                      id="edit-promotion-name"
                      type="text"
                      required
                      value={editForm.promotion_name}
                      onChange={(event) => updateEditForm("promotion_name", event.target.value)}
                      placeholder="VD: Khuyến mãi Giáng sinh 2026"
                      className="h-11 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                    />
                  </div>

                  <div>
                    <label htmlFor="edit-promotion-description" className="mb-2 block text-sm font-semibold text-slate-700">
                      Mô tả chương trình <span className="text-red-500">*</span>
                    </label>
                    <textarea
                      id="edit-promotion-description"
                      required
                      rows={4}
                      value={editForm.promotion_description}
                      onChange={(event) => updateEditForm("promotion_description", event.target.value)}
                      placeholder="Nhập nội dung mô tả chương trình..."
                      className="w-full resize-y rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                    />
                  </div>

                  <div>
                    <label htmlFor="edit-promotion-type" className="mb-2 block text-sm font-semibold text-slate-700">
                      Loại khuyến mãi
                    </label>
                    <input
                      id="edit-promotion-type"
                      type="text"
                      value={editState.promotion.promotion_type.promotion_type_name}
                      readOnly
                      className="h-11 w-full rounded-lg border border-slate-200 bg-slate-100 px-3 text-sm text-slate-600 outline-none"
                    />
                    <p className="mt-1.5 text-xs text-slate-500">
                      Không được thay đổi loại khuyến mãi sau khi tạo.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="min-w-0">
                      <label htmlFor="edit-promotion-start" className="mb-2 block text-sm font-semibold text-slate-700">
                        Thời gian bắt đầu <span className="text-red-500">*</span>
                      </label>
                      <input
                        id="edit-promotion-start"
                        type="datetime-local"
                        required
                        value={editForm.promotion_start_at}
                        onChange={(event) => updateEditForm("promotion_start_at", event.target.value)}
                        className="h-11 w-full min-w-0 rounded-lg border border-slate-300 px-3 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                      />
                    </div>
                    <div className="min-w-0">
                      <label htmlFor="edit-promotion-end" className="mb-2 block text-sm font-semibold text-slate-700">
                        Thời gian kết thúc <span className="text-red-500">*</span>
                      </label>
                      <input
                        id="edit-promotion-end"
                        type="datetime-local"
                        required
                        min={editForm.promotion_start_at || undefined}
                        value={editForm.promotion_end_at}
                        onChange={(event) => updateEditForm("promotion_end_at", event.target.value)}
                        className="h-11 w-full min-w-0 rounded-lg border border-slate-300 px-3 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                      />
                    </div>
                  </div>
                  <p className="text-xs text-slate-500">Thời gian được tính theo giờ Việt Nam (UTC+7).</p>
                </fieldset>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-sm font-medium text-slate-600">Trạng thái hiện tại</span>
                    <span className={`rounded-full px-3 py-1 text-xs font-semibold ${STATUS_CONFIG[editState.promotion.promotion_status.promotion_status_code]?.className || "bg-slate-100 text-slate-700"}`}>
                      {editState.promotion.promotion_status.promotion_status_name}
                    </span>
                  </div>
                  <p className="mt-2 text-sm leading-6 text-slate-500">
                    Chỉ cập nhật thông tin chung. Trạng thái và danh sách SKU/Coupon không thay đổi qua thao tác này.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4">
                <button
                  type="button"
                  disabled={updating}
                  onClick={handleCloseEdit}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  disabled={updating}
                  className="flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {updating && <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />}
                  {updating ? "Đang lưu..." : "Lưu thay đổi"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================================================
          ADD PROMOTION SKUS MODAL
      ================================================== */}
      {addSkuPromotionId !== null && selectedPromotion && (
        <div onClick={handleCloseAddSkus} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
          <div ref={addSkuDialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="add-skus-title"
            onClick={(event) => event.stopPropagation()}
            className="flex max-h-[90vh] w-full max-w-5xl promotion-dialog-in flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl outline-none">
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-gradient-to-r from-white to-blue-50/60 px-6 py-5">
              <div className="min-w-0">
                <h2 id="add-skus-title" className="text-xl font-bold text-slate-900">Thêm SKU khuyến mãi</h2>
                <p className="mt-1 break-words text-sm text-slate-500">#{selectedPromotion.promotion_id} — {selectedPromotion.promotion_name}</p>
              </div>
              <button type="button" aria-label="Đóng modal thêm SKU" disabled={addingSkus} onClick={handleCloseAddSkus}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-2xl text-slate-500 hover:bg-slate-100 disabled:opacity-40">×</button>
            </div>
            <form onSubmit={handleAddPromotionSkus} noValidate aria-busy={addingSkus} className="flex min-h-0 flex-1 flex-col">
              <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-6">
                <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-800">
                  Nhập mã SKU chính xác trong Product Service. Mỗi SKU có loại và mức giảm riêng. Có thể thêm tối đa 500 SKU mỗi lần; nếu một SKU không hợp lệ, toàn bộ yêu cầu sẽ bị từ chối.
                </div>
                {addSkuError && (
                  <div role="alert" className="break-words rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">{addSkuError}</div>
                )}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-semibold text-slate-900">Danh sách SKU cần thêm</h3>
                    <p className="mt-1 text-xs text-slate-500">{skuRows.length}/{MAX_SKU_ROWS} dòng · {selectedPromotion._count.promotion_skus} SKU đã có</p>
                  </div>
                  <button type="button" onClick={handleAddSkuRow} disabled={addingSkus || skuRows.length >= MAX_SKU_ROWS}
                    className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-50">+ Thêm dòng</button>
                </div>
                <fieldset disabled={addingSkus} className="min-w-0 space-y-3 disabled:opacity-70">
                  {skuRows.map((row, index) => (
                    <div key={row.id} className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2 lg:grid-cols-[32px_minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-end">
                      <span className="pb-2 text-sm font-semibold text-slate-500">#{index + 1}</span>
                      <div className="min-w-0">
                        <label htmlFor={`sku-code-${row.id}`} className="mb-2 block text-xs font-semibold text-slate-700">Mã SKU *</label>
                        <input ref={index === 0 ? firstSkuInputRef : undefined} id={`sku-code-${row.id}`} type="text" required
                          value={row.sku} onChange={(event) => updateSkuRow(row.id, "sku", event.target.value)} placeholder="Nhập mã SKU"
                          className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" />
                      </div>
                      <div className="min-w-0">
                        <label htmlFor={`sku-type-${row.id}`} className="mb-2 block text-xs font-semibold text-slate-700">Loại giảm giá *</label>
                        <select id={`sku-type-${row.id}`} required value={row.discountTypeId}
                          onChange={(event) => updateSkuRow(row.id, "discountTypeId", event.target.value === "" ? "" : Number(event.target.value))}
                          className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100">
                          <option value="">Chọn loại giảm</option>
                          {DISCOUNT_TYPE_OPTIONS.map((type) => <option key={type.id} value={type.id}>{type.label}</option>)}
                        </select>
                      </div>
                      <div className="min-w-0">
                        <label htmlFor={`sku-value-${row.id}`} className="mb-2 block text-xs font-semibold text-slate-700">Mức giảm {row.discountTypeId === 1 ? "(%)" : row.discountTypeId === 2 ? "(VND)" : ""} *</label>
                        <input id={`sku-value-${row.id}`} type="number" inputMode="decimal" step="0.01" min="0.01" max={row.discountTypeId === 1 ? 100 : 9999999999999.99} required
                          value={row.discountValue} onChange={(event) => updateSkuRow(row.id, "discountValue", event.target.value)}
                          placeholder={row.discountTypeId === 1 ? "10" : "2000000"}
                          className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" />
                      </div>
                      <button type="button" aria-label={`Xóa dòng ${index + 1}`} disabled={skuRows.length === 1 || addingSkus} onClick={() => handleRemoveSkuRow(row.id)}
                        className="h-11 rounded-lg border border-red-200 bg-white px-3 text-sm font-medium text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40">Xóa dòng</button>
                    </div>
                  ))}
                </fieldset>
                <button type="button" onClick={handleAddSkuRow} disabled={addingSkus || skuRows.length >= MAX_SKU_ROWS}
                  className="w-full rounded-lg border border-dashed border-slate-300 py-3 text-sm font-semibold text-blue-600 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-50">+ Thêm một SKU khác</button>
                <p className="text-xs leading-5 text-slate-500">Giảm phần trăm: lớn hơn 0 và tối đa 100%. Giảm cố định: nhập số tiền VND lớn hơn 0, không nhập dấu phân cách hàng nghìn.</p>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4">
                <button type="button" onClick={handleCloseAddSkus} disabled={addingSkus}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50">Quay lại chi tiết</button>
                <button type="submit" disabled={addingSkus}
                  className="flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60">
                  {addingSkus && <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />}
                  {addingSkus ? "Đang kiểm tra và thêm SKU..." : `Thêm ${skuRows.length} SKU`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================================================
          UPDATE PROMOTION SKU MODAL
      ================================================== */}
      {editSkuState && selectedPromotion && (
        <div onClick={handleCloseEditSku} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
          <div ref={editSkuDialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="edit-sku-title"
            onClick={(event) => event.stopPropagation()}
            className="flex max-h-[90vh] w-full max-w-lg promotion-dialog-in flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl outline-none">
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-gradient-to-r from-white to-blue-50/60 px-6 py-5">
              <div className="min-w-0">
                <h2 id="edit-sku-title" className="text-xl font-bold text-slate-900">Chỉnh sửa SKU khuyến mãi</h2>
                <p className="mt-1 break-words text-sm text-slate-500">#{selectedPromotion.promotion_id} — {selectedPromotion.promotion_name}</p>
              </div>
              <button type="button" aria-label="Đóng modal sửa SKU" disabled={updatingSku} onClick={handleCloseEditSku}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-2xl text-slate-500 hover:bg-slate-100 disabled:opacity-40">×</button>
            </div>

            <form onSubmit={handleUpdatePromotionSku} noValidate aria-busy={updatingSku} className="flex min-h-0 flex-1 flex-col">
              <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-6">
                {updateSkuError && (
                  <div role="alert" className="break-words rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">{updateSkuError}</div>
                )}
                <fieldset disabled={updatingSku} className="min-w-0 space-y-5 disabled:opacity-70">
                  <div>
                    <label htmlFor="edit-sku-code" className="mb-2 block text-sm font-semibold text-slate-700">Mã SKU</label>
                    <input id="edit-sku-code" type="text" value={editSkuState.sku.promotion_sku_sku} readOnly
                      className="h-11 w-full rounded-lg border border-slate-200 bg-slate-100 px-3 font-mono text-sm text-slate-600" />
                    <p className="mt-2 text-xs text-slate-500">Không được thay đổi mã SKU hoặc chương trình khuyến mãi.</p>
                  </div>
                  <div>
                    <label htmlFor="edit-sku-type" className="mb-2 block text-sm font-semibold text-slate-700">Loại giảm giá *</label>
                    <select ref={editSkuTypeRef} id="edit-sku-type" required value={editSkuState.discountTypeId}
                      onChange={(event) => {
                        const value = event.target.value;
                        setEditSkuState((previous) => previous ? { ...previous, discountTypeId: value === "" ? "" : Number(value) } : previous);
                        setUpdateSkuError("");
                      }}
                      className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100">
                      <option value="">Chọn loại giảm giá</option>
                      {DISCOUNT_TYPE_OPTIONS.map((type) => <option key={type.id} value={type.id}>{type.label}</option>)}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="edit-sku-value" className="mb-2 block text-sm font-semibold text-slate-700">Mức giảm {editSkuState.discountTypeId === 1 ? "(%)" : editSkuState.discountTypeId === 2 ? "(VND)" : ""} *</label>
                    <input id="edit-sku-value" type="number" inputMode="decimal" step="0.01" min="0.01"
                      max={editSkuState.discountTypeId === 1 ? 100 : 9999999999999.99} required value={editSkuState.discountValue}
                      onChange={(event) => {
                        const value = event.target.value;
                        setEditSkuState((previous) => previous ? { ...previous, discountValue: value } : previous);
                        setUpdateSkuError("");
                      }}
                      className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" />
                    <p className="mt-2 text-xs text-slate-500">{editSkuState.discountTypeId === 1 ? "Nhập giá trị lớn hơn 0 và không vượt quá 100%." : "Nhập số tiền lớn hơn 0, không dùng dấu phân cách hàng nghìn."}</p>
                  </div>
                </fieldset>

                <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
                  <div>
                    <p className="text-xs font-medium text-slate-500">Mức giảm hiện tại</p>
                    <p className="mt-2 break-words text-lg font-bold text-slate-700">{formatDiscountValue(editSkuState.sku.promotion_sku_discount_value, editSkuState.sku.promotion_discount_type.promotion_discount_type_code)}</p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-slate-500">Mức giảm sau cập nhật</p>
                    {editSkuState.discountTypeId !== "" && DISCOUNT_TYPE_OPTIONS.some((type) => type.id === editSkuState.discountTypeId) && /^\d+(?:\.\d{1,2})?$/.test(editSkuState.discountValue.trim()) && Number(editSkuState.discountValue) > 0 && Number(editSkuState.discountValue) <= (editSkuState.discountTypeId === 1 ? 100 : 9999999999999.99) ? (
                      <p className="mt-2 break-words text-lg font-bold text-emerald-700">{formatDiscountValue(editSkuState.discountValue, editSkuState.discountTypeId === 1 ? "PERCENTAGE" : "FIXED_AMOUNT")}</p>
                    ) : (
                      <p className="mt-2 text-sm font-medium text-red-600">Mức giảm chưa hợp lệ</p>
                    )}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4">
                <button type="button" onClick={handleCloseEditSku} disabled={updatingSku}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50">Quay lại chi tiết</button>
                <button type="submit" disabled={updatingSku}
                  className="flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60">
                  {updatingSku && <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />}
                  {updatingSku ? "Đang cập nhật..." : "Lưu thay đổi"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================================================
          DELETE PROMOTION SKU MODAL
      ================================================== */}
      {deleteSkuState && selectedPromotion && (
        <div onClick={handleCloseDeleteSku} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
          <div ref={deleteSkuDialogRef} tabIndex={-1} role="alertdialog" aria-modal="true"
            aria-labelledby="delete-sku-title" aria-describedby="delete-sku-description"
            onClick={(event) => event.stopPropagation()}
            className="flex max-h-[90vh] w-full max-w-lg promotion-dialog-in flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl outline-none">
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-gradient-to-r from-white to-blue-50/60 px-6 py-5">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-red-100 text-red-600">
                  <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} className="h-5 w-5">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M3 6h18M9 6V4h6v2M5 6l1 14h12l1-14M10 10v6m4-6v6" />
                  </svg>
                </div>
                <div className="min-w-0">
                  <h2 id="delete-sku-title" className="text-xl font-bold text-slate-900">Xác nhận xóa SKU</h2>
                  <p className="mt-1 break-words text-sm text-slate-500">#{selectedPromotion.promotion_id} — {selectedPromotion.promotion_name}</p>
                </div>
              </div>
              <button type="button" aria-label="Đóng modal xóa SKU" disabled={deletingSku} onClick={handleCloseDeleteSku}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-2xl text-slate-500 hover:bg-slate-100 disabled:opacity-40">×</button>
            </div>

            <form onSubmit={handleDeletePromotionSku} aria-busy={deletingSku} className="flex min-h-0 flex-1 flex-col">
              <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-6">
                <p id="delete-sku-description" className="text-sm leading-6 text-slate-700">
                  Bạn có chắc chắn muốn xóa SKU sau khỏi chương trình khuyến mãi không?
                </p>
                <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Mã SKU</p>
                    <p className="mt-1 break-all font-mono text-sm font-bold text-slate-900">{deleteSkuState.sku.promotion_sku_sku}</p>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <p className="text-xs font-medium text-slate-500">Loại giảm giá</p>
                      <p className="mt-1 text-sm font-semibold text-slate-700">{deleteSkuState.sku.promotion_discount_type.promotion_discount_type_name}</p>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-slate-500">Mức giảm hiện tại</p>
                      <p className="mt-1 break-words text-sm font-bold text-emerald-700">{formatDiscountValue(deleteSkuState.sku.promotion_sku_discount_value, deleteSkuState.sku.promotion_discount_type.promotion_discount_type_code)}</p>
                    </div>
                  </div>
                </div>
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm leading-6 text-amber-800">
                  Thao tác chỉ xóa SKU khỏi chương trình khuyến mãi, không xóa sản phẩm khỏi hệ thống.
                  {selectedPromotion._count.promotion_skus === 1 && (
                    <p className="mt-1 font-medium">Đây là SKU cuối cùng. Sau khi xóa, chương trình sẽ không còn SKU áp dụng.</p>
                  )}
                </div>
                {deleteSkuError && (
                  <div role="alert" className="break-words rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">{deleteSkuError}</div>
                )}
              </div>
              <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4">
                <button ref={deleteSkuCancelRef} type="button" onClick={handleCloseDeleteSku} disabled={deletingSku}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50">{deleteSkuNeedsRefresh ? "Đóng" : "Quay lại chi tiết"}</button>
                {deleteSkuNeedsRefresh ? (
                  <button type="button" onClick={handleRefreshAfterDeleteSku} disabled={deletingSku}
                    className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">Làm mới dữ liệu</button>
                ) : (
                  <button type="submit" disabled={deletingSku}
                    className="flex items-center justify-center gap-2 rounded-lg bg-red-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60">
                    {deletingSku && <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />}
                    {deletingSku ? "Đang xóa..." : "Xác nhận xóa"}
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================================================
          ADD / UPDATE / DELETE PROMOTION COUPON MODALS
      ================================================== */}
      {couponDialog && selectedPromotion && (
        <div onClick={handleCloseCoupon} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
          <div ref={couponDialogRef} tabIndex={-1} role={couponDialog.mode === "delete" ? "alertdialog" : "dialog"}
            aria-modal="true" aria-labelledby="coupon-dialog-title" onClick={(event) => event.stopPropagation()}
            className={`flex max-h-[90vh] w-full ${couponDialog.mode === "delete" ? "max-w-lg" : "max-w-2xl"} promotion-dialog-in flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl outline-none`}>
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-gradient-to-r from-white to-blue-50/60 px-6 py-5">
              <div className="min-w-0">
                <h2 id="coupon-dialog-title" className="text-xl font-bold text-slate-900">
                  {couponDialog.mode === "add" ? "Thêm Coupon" : couponDialog.mode === "edit" ? "Chỉnh sửa Coupon" : "Xác nhận xóa Coupon"}
                </h2>
                <p className="mt-1 break-words text-sm text-slate-500">#{selectedPromotion.promotion_id} — {selectedPromotion.promotion_name}</p>
              </div>
              <button type="button" aria-label="Đóng modal Coupon" onClick={handleCloseCoupon} disabled={couponBusy}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-2xl text-slate-500 hover:bg-slate-100 disabled:opacity-40">×</button>
            </div>
            <form noValidate onSubmit={handleSubmitCoupon} aria-busy={couponBusy} className="flex min-h-0 flex-1 flex-col">
              <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-6">
                {couponDialog.mode === "delete" ? (
                  <>
                    <p className="text-sm leading-6 text-slate-700">Bạn có chắc chắn muốn xóa mã giảm giá này khỏi chương trình không? Thao tác này không thể hoàn tác.</p>
                    <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
                      <div>
                        <p className="text-xs font-medium text-slate-500">Mã Coupon</p>
                        <p className="mt-1 break-all font-mono text-lg font-bold text-purple-700">{couponDialog.coupon.promotion_coupon_code}</p>
                      </div>
                      <div className="grid grid-cols-2 gap-4 text-sm">
                        <div><p className="text-xs text-slate-500">Mức giảm</p><p className="mt-1 font-semibold text-emerald-700">{formatDiscountValue(couponDialog.coupon.promotion_coupon_value, couponDialog.coupon.promotion_discount_type.promotion_discount_type_code)}</p></div>
                        <div><p className="text-xs text-slate-500">Đơn tối thiểu</p><p className="mt-1 font-semibold text-slate-700">{formatCurrency(couponDialog.coupon.promotion_coupon_min_order_value)}</p></div>
                        <div><p className="text-xs text-slate-500">Mức giảm tối đa</p><p className="mt-1 font-semibold text-slate-700">{couponDialog.coupon.promotion_coupon_max_discount_value === null ? "Không giới hạn" : formatCurrency(couponDialog.coupon.promotion_coupon_max_discount_value)}</p></div>
                        <div><p className="text-xs text-slate-500">Lượt sử dụng</p><p className="mt-1 font-semibold text-slate-700">{couponDialog.coupon.promotion_coupon_used_count} / {couponDialog.coupon.promotion_coupon_usage_limit}</p></div>
                      </div>
                    </div>
                    {selectedPromotion._count.promotion_coupons === 1 && (
                      <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">Đây là Coupon cuối cùng. Sau khi xóa, chương trình sẽ không còn mã giảm giá.</div>
                    )}
                  </>
                ) : (
                  <>
                    <p className="text-sm text-slate-500">{couponDialog.mode === "add" ? "Tạo một mã giảm giá mới cho chương trình." : "Thay đổi mã và điều kiện áp dụng của Coupon chưa được sử dụng."}</p>
                    <fieldset disabled={couponBusy || couponNeedsRefresh} className="space-y-4 disabled:opacity-70">
                      <div>
                        <label htmlFor="coupon-code" className="mb-2 block text-sm font-semibold text-slate-700">Mã Coupon <span className="text-red-500">*</span></label>
                        <input ref={couponCodeRef} id="coupon-code" type="text" autoComplete="off" required value={couponForm.code}
                          onChange={(event) => updateCouponForm("code", event.target.value)} placeholder="Ví dụ: NOEL2026"
                          className="h-11 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" />
                        <p className="mt-1 text-xs text-slate-500">Mã phải duy nhất trong hệ thống. Giữ nguyên chữ hoa/thường.</p>
                      </div>
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                          <label htmlFor="coupon-discount-type" className="mb-2 block text-sm font-semibold text-slate-700">Loại giảm giá <span className="text-red-500">*</span></label>
                          <select id="coupon-discount-type" required value={couponForm.discountTypeId}
                            onChange={(event) => updateCouponForm("discountTypeId", event.target.value === "" ? "" : Number(event.target.value))}
                            className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-blue-500">
                            <option value="">Chọn loại giảm giá</option>
                            {DISCOUNT_TYPE_OPTIONS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
                          </select>
                        </div>
                        <div>
                          <label htmlFor="coupon-value" className="mb-2 block text-sm font-semibold text-slate-700">Mức giảm {couponForm.discountTypeId === 1 ? "(%)" : couponForm.discountTypeId === 2 ? "(VND)" : ""} <span className="text-red-500">*</span></label>
                          <input id="coupon-value" type="number" min="0.01" max={couponForm.discountTypeId === 1 ? 100 : MAX_COUPON_DECIMAL} step="0.01" required value={couponForm.value}
                            onChange={(event) => updateCouponForm("value", event.target.value)} placeholder={couponForm.discountTypeId === 1 ? "10" : "500000"}
                            className="h-11 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" />
                        </div>
                        <div>
                          <label htmlFor="coupon-min-order" className="mb-2 block text-sm font-semibold text-slate-700">Đơn hàng tối thiểu (VND) <span className="text-red-500">*</span></label>
                          <input id="coupon-min-order" type="number" min="0" max={MAX_COUPON_DECIMAL} step="0.01" required value={couponForm.minOrder}
                            onChange={(event) => updateCouponForm("minOrder", event.target.value)} placeholder="0"
                            className="h-11 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" />
                          <p className="mt-1 text-xs text-slate-500">0 nếu không yêu cầu giá trị đơn tối thiểu.</p>
                        </div>
                        <div>
                          <label htmlFor="coupon-max-discount" className="mb-2 block text-sm font-semibold text-slate-700">Mức giảm tối đa (VND)</label>
                          <input id="coupon-max-discount" type="number" min="0.01" max={MAX_COUPON_DECIMAL} step="0.01" value={couponForm.maxDiscount}
                            onChange={(event) => updateCouponForm("maxDiscount", event.target.value)} placeholder="Không giới hạn"
                            className="h-11 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" />
                          <p className="mt-1 text-xs text-slate-500">Để trống để bỏ giới hạn mức giảm tối đa.</p>
                        </div>
                        <div>
                          <label htmlFor="coupon-usage-limit" className="mb-2 block text-sm font-semibold text-slate-700">Giới hạn lượt sử dụng <span className="text-red-500">*</span></label>
                          <input id="coupon-usage-limit" type="number" min="1" max={MAX_COUPON_USAGE} step="1" required value={couponForm.usageLimit}
                            onChange={(event) => updateCouponForm("usageLimit", event.target.value)} placeholder="100"
                            className="h-11 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" />
                        </div>
                        <div>
                          <label htmlFor="coupon-used-count" className="mb-2 block text-sm font-semibold text-slate-700">Số lượt đã sử dụng</label>
                          <input id="coupon-used-count" type="text" readOnly value={couponDialog.mode === "edit" ? couponDialog.coupon.promotion_coupon_used_count : 0}
                            className="h-11 w-full rounded-lg border border-slate-200 bg-slate-100 px-3 text-sm text-slate-500" />
                          <p className="mt-1 text-xs text-slate-500">Hệ thống tự cập nhật, không thể chỉnh sửa.</p>
                        </div>
                      </div>
                    </fieldset>
                    <div className="rounded-xl border border-purple-200 bg-purple-50 p-4">
                      <p className="text-xs font-semibold uppercase tracking-wide text-purple-600">Xem trước mã giảm giá</p>
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                        <p className="break-all font-mono font-bold text-purple-800">{couponForm.code.trim() || "MÃ COUPON"}</p>
                        <p className="text-xl font-bold text-emerald-700">{couponForm.discountTypeId !== "" && couponForm.value.trim() !== "" && Number.isFinite(Number(couponForm.value)) && Number(couponForm.value) > 0 && (couponForm.discountTypeId !== 1 || Number(couponForm.value) <= 100) ? formatDiscountValue(couponForm.value, couponForm.discountTypeId === 1 ? "PERCENTAGE" : "FIXED_AMOUNT") : "---"}</p>
                      </div>
                      <p className="mt-2 text-xs leading-5 text-purple-700">Đơn tối thiểu: {formatCurrency(couponForm.minOrder)} · Giảm tối đa: {couponForm.maxDiscount.trim() === "" ? "Không giới hạn" : formatCurrency(couponForm.maxDiscount)}</p>
                    </div>
                  </>
                )}
                {couponError && <div role="alert" className="break-words rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">{couponError}</div>}
              </div>
              <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4">
                <button ref={couponCancelRef} type="button" onClick={handleCloseCoupon} disabled={couponBusy}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50">{couponNeedsRefresh ? "Đóng" : "Quay lại chi tiết"}</button>
                {couponNeedsRefresh ? (
                  <button type="button" onClick={handleCloseCoupon} disabled={couponBusy} className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">Làm mới dữ liệu</button>
                ) : (
                  <button type="submit" disabled={couponBusy}
                    className={`flex items-center justify-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60 ${couponDialog.mode === "delete" ? "bg-red-600 hover:bg-red-700" : "bg-blue-600 hover:bg-blue-700"}`}>
                    {couponBusy && <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />}
                    {couponBusy ? "Đang xử lý..." : couponDialog.mode === "add" ? "Thêm Coupon" : couponDialog.mode === "edit" ? "Lưu thay đổi" : "Xác nhận xóa"}
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PUBLISH / CANCEL PROMOTION CONFIRMATION MODAL */}
      {lifecycleDialog && (
        <div onClick={handleCloseLifecycle} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
          <div ref={lifecycleDialogRef} tabIndex={-1} role="alertdialog" aria-modal="true"
            aria-labelledby="lifecycle-dialog-title" aria-describedby="lifecycle-dialog-description"
            onClick={(event) => event.stopPropagation()}
            className="flex max-h-[90vh] w-full max-w-xl promotion-dialog-in flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl outline-none">
            <div className="flex items-center gap-4 border-b border-slate-200 bg-gradient-to-r from-white to-blue-50/60 px-6 py-5">
              <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full ${lifecycleDialog.action === "publish" ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700"}`}>
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} className="h-6 w-6" strokeLinecap="round" strokeLinejoin="round">
                  {lifecycleDialog.action === "publish" ? <><path d="m22 2-7 20-4-9-9-4 20-7Z"/><path d="M22 2 11 13"/></> : <><circle cx="12" cy="12" r="9"/><path d="m6 6 12 12"/></>}
                </svg>
              </div>
              <div className="min-w-0 flex-1">
                <h2 id="lifecycle-dialog-title" className="text-lg font-bold text-slate-900">
                  {lifecycleDialog.action === "publish" ? "Xác nhận phát hành chương trình" : "Xác nhận hủy chương trình"}
                </h2>
                <p className="mt-1 break-words text-sm text-slate-500">#{lifecycleDialog.promotionId} — {lifecyclePromotion?.promotion_name ?? "Không tìm thấy chương trình"}</p>
              </div>
              <button type="button" aria-label="Đóng xác nhận" onClick={handleCloseLifecycle} disabled={lifecycleBusy}
                className="rounded-lg px-3 py-1 text-2xl text-slate-400 hover:bg-slate-100 disabled:opacity-50">×</button>
            </div>
            <form onSubmit={handleSubmitLifecycle} className="flex min-h-0 flex-1 flex-col">
              <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-6">
                <p id="lifecycle-dialog-description" className="text-sm leading-relaxed text-slate-600">
                  {lifecycleDialog.action === "publish"
                    ? "Bạn có chắc chắn muốn phát hành chương trình khuyến mãi này? Hệ thống sẽ xác định trạng thái dựa trên thời gian áp dụng."
                    : "Bạn có chắc chắn muốn hủy chương trình khuyến mãi này? Chương trình sẽ không còn được áp dụng cho các đơn hàng mới."}
                </p>
                {lifecyclePromotion && (
                  <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <div className="grid grid-cols-2 gap-4 text-sm">
                      <div><p className="text-xs text-slate-500">Loại chương trình</p><p className="mt-1 font-semibold text-slate-800">{TYPE_CONFIG[lifecyclePromotion.promotion_type.promotion_type_code]?.label ?? lifecyclePromotion.promotion_type.promotion_type_name}</p></div>
                      <div><p className="text-xs text-slate-500">Phạm vi áp dụng</p><p className="mt-1 font-semibold text-slate-800">{lifecyclePromotion.promotion_type.promotion_type_code === "DIRECT_DISCOUNT" ? `${lifecyclePromotion._count.promotion_skus} SKU` : `${lifecyclePromotion._count.promotion_coupons} Coupon`}</p></div>
                      <div><p className="text-xs text-slate-500">Thời gian bắt đầu</p><p className="mt-1 font-medium text-slate-800">{formatDateTime(lifecyclePromotion.promotion_start_at)}</p></div>
                      <div><p className="text-xs text-slate-500">Thời gian kết thúc</p><p className="mt-1 font-medium text-slate-800">{formatDateTime(lifecyclePromotion.promotion_end_at)}</p></div>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 pt-4">
                      <div><p className="mb-1 text-xs text-slate-500">Trạng thái hiện tại</p><span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${STATUS_CONFIG[lifecyclePromotion.promotion_status.promotion_status_code].className}`}>{STATUS_CONFIG[lifecyclePromotion.promotion_status.promotion_status_code].label}</span></div>
                      <span aria-hidden="true" className="mt-4 text-slate-400">→</span>
                      <div><p className="mb-1 text-xs text-slate-500">Trạng thái dự kiến</p>{lifecycleBlock || lifecycleNeedsRefresh ? <span className="text-xs font-medium text-slate-500">Chưa thể xác định</span> : <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${STATUS_CONFIG[lifecyclePredictedStatus].className}`}>{STATUS_CONFIG[lifecyclePredictedStatus].label}</span>}</div>
                    </div>
                  </div>
                )}
                {lifecycleDialog.action === "cancel" ? (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm leading-relaxed text-amber-800">
                    Không thể phát hành lại chương trình đã hủy. Dữ liệu SKU, Coupon và các đơn hàng đã áp dụng khuyến mãi được giữ nguyên để tra cứu lịch sử.
                  </div>
                ) : (
                  <p className="text-xs leading-relaxed text-slate-500">Trạng thái hiển thị chỉ là dự kiến theo thời gian hiện tại của trình duyệt. Backend sẽ xác định trạng thái chính thức khi xác nhận.</p>
                )}
                {(lifecycleError || lifecycleBlock) && (
                  <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                    {lifecycleError || lifecycleBlock}
                    {lifecycleNeedsRefresh && <p className="mt-1">Vui lòng làm mới danh sách để kiểm tra trạng thái mới nhất.</p>}
                  </div>
                )}
              </div>
              <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4">
                <button ref={lifecycleBackRef} type="button" onClick={handleCloseLifecycle} disabled={lifecycleBusy}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50">
                  {lifecycleNeedsRefresh ? "Làm mới danh sách" : lifecycleDialog.fromDetail ? "Quay lại chi tiết" : "Quay lại danh sách"}
                </button>
                <button type="submit" disabled={lifecycleBusy || lifecycleNeedsRefresh || Boolean(lifecycleBlock)}
                  className={`flex items-center justify-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50 ${lifecycleDialog.action === "publish" ? "bg-emerald-600 hover:bg-emerald-700" : "bg-red-600 hover:bg-red-700"}`}>
                  {lifecycleBusy && <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-white/50 border-t-white"/>}
                  {lifecycleBusy ? "Đang xử lý..." : lifecycleDialog.action === "publish" ? "Xác nhận phát hành" : "Xác nhận hủy"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {toast && <PromotionToast key={toast.id} data={toast} onClose={dismissToast} />}

      {/* ==================================================
          7. PROMOTION DETAIL MODAL
      ================================================== */}

      {selectedPromotion && !editState && addSkuPromotionId === null && !editSkuState && !deleteSkuState && !couponDialog && !lifecycleDialog && (
        <div
          onClick={handleCloseDetail}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="promotion-detail-title"
            onClick={(event) => event.stopPropagation()}
            className="flex max-h-[90vh] w-full max-w-6xl promotion-dialog-in flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
          >

            {/* MODAL HEADER */}

            <div className="flex items-center justify-between border-b border-slate-200 bg-gradient-to-r from-white to-blue-50/60 px-6 py-5">
              <div>
                <h2
                  id="promotion-detail-title"
                  className="text-xl font-bold text-slate-900"
                >
                  Chi tiết chương trình khuyến mãi
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  Mã chương trình: #
                  {selectedPromotion.promotion_id}
                </p>
              </div>

              <button
                type="button"
                id="close-promotion-detail"
                aria-label="Đóng chi tiết"
                onClick={handleCloseDetail}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-2xl text-slate-500 transition hover:bg-slate-100"
              >
                ×
              </button>
            </div>

            {/* MODAL BODY */}

            <div ref={detailBodyRef} className="min-h-0 flex-1 space-y-6 overflow-y-auto p-6">

              {/* PROMOTION INFORMATION */}

              <div className="rounded-xl border border-slate-200">
                <div className="rounded-t-xl border-b border-slate-200 bg-slate-50 px-5 py-4">
                  <h3 className="font-semibold text-slate-800">
                    Thông tin chương trình
                  </h3>
                </div>

                <div className="grid grid-cols-1 gap-6 p-5 md:grid-cols-2">

                  <div className="md:col-span-2">
                    <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                      Tên chương trình
                    </p>

                    <p className="mt-2 text-lg font-bold text-slate-900">
                      {selectedPromotion.promotion_name}
                    </p>
                  </div>

                  <div className="md:col-span-2">
                    <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                      Mô tả
                    </p>

                    <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-700">
                      {selectedPromotion.promotion_description ||
                        "Không có mô tả."}
                    </p>
                  </div>

                  <div>
                    <p className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-400">
                      Loại khuyến mãi
                    </p>

                    <span
                      className={`inline-flex rounded-md px-3 py-1.5 text-xs font-semibold ${
                        TYPE_CONFIG[
                          selectedPromotion.promotion_type
                            .promotion_type_code
                        ]?.className ||
                        "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {
                        selectedPromotion.promotion_type
                          .promotion_type_name
                      }
                    </span>
                  </div>

                  <div>
                    <p className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-400">
                      Trạng thái
                    </p>

                    <span
                      className={`inline-flex rounded-full px-3 py-1.5 text-xs font-semibold ${
                        STATUS_CONFIG[
                          selectedPromotion.promotion_status
                            .promotion_status_code
                        ]?.className ||
                        "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {
                        selectedPromotion.promotion_status
                          .promotion_status_name
                      }
                    </span>
                  </div>

                  <div>
                    <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                      Thời gian bắt đầu
                    </p>

                    <p className="mt-2 text-sm font-semibold text-slate-700">
                      {formatDateTime(
                        selectedPromotion.promotion_start_at,
                      )}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                      Thời gian kết thúc
                    </p>

                    <p className="mt-2 text-sm font-semibold text-slate-700">
                      {formatDateTime(
                        selectedPromotion.promotion_end_at,
                      )}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                      Ngày tạo
                    </p>

                    <p className="mt-2 text-sm font-medium text-slate-700">
                      {formatDateTime(
                        selectedPromotion.promotion_created_at,
                      )}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                      Cập nhật lần cuối
                    </p>

                    <p className="mt-2 text-sm font-medium text-slate-700">
                      {formatDateTime(
                        selectedPromotion.promotion_updated_at,
                      )}
                    </p>
                  </div>
                </div>
              </div>

              {/* ==========================================
                  DIRECT DISCOUNT INFORMATION
              ========================================== */}

              {selectedPromotion.promotion_type
                .promotion_type_code === "DIRECT_DISCOUNT" && (
                <div className="overflow-hidden rounded-xl border border-slate-200">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-4">
                    <div>
                      <h3 className="font-semibold text-slate-800">
                        Danh sách SKU áp dụng
                      </h3>
                      <p className="mt-1 text-xs text-slate-500">
                        {selectedPromotion._count.promotion_skus} SKU trong chương trình
                      </p>
                    </div>
                    {canEditPromotion(selectedPromotion) && (
                      <button
                        ref={addSkuButtonRef}
                        type="button"
                        onClick={() => handleOpenAddSkus(selectedPromotion)}
                        disabled={loading || addingSkus || selectedSkus === null}
                        className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        + Thêm SKU
                      </button>
                    )}
                  </div>

                  {selectedSkus === null ? (
                    <div role="alert" className="m-5 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                      API chưa trả về danh sách SKU. Vui lòng cập nhật Promotion Service và làm mới dữ liệu.
                    </div>
                  ) : selectedSkus.length === 0 ? (
                    <div className="flex min-h-[150px] flex-col items-center justify-center gap-2 p-5 text-center">
                      <p className="font-medium text-slate-700">Chưa có SKU áp dụng</p>
                      <p className="text-sm text-slate-500">Chương trình chưa có sản phẩm được thêm vào.</p>
                    </div>
                  ) : (
                    <div className="overflow-x-auto overscroll-x-contain [scrollbar-color:#cbd5e1_transparent]">
                      <table className="w-full min-w-[720px] text-left text-sm">
                        <thead className="border-b border-blue-200 bg-blue-50 text-sm font-semibold text-slate-700">
                          <tr>
                            <th scope="col" className="border-b border-blue-200 px-5 py-3"><span className="flex items-center gap-2 whitespace-nowrap"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-blue-100 bg-white text-blue-600"><Hash size={15} aria-hidden="true" /></span><span className="text-[13px] font-semibold text-slate-700">STT</span></span></th>
                            <th scope="col" className="border-b border-blue-200 px-5 py-3"><span className="flex items-center gap-2 whitespace-nowrap"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-blue-100 bg-white text-blue-600"><Hash size={15} aria-hidden="true" /></span><span className="text-[13px] font-semibold text-slate-700">SKU</span></span></th>
                            <th scope="col" className="border-b border-blue-200 px-5 py-3"><span className="flex items-center gap-2 whitespace-nowrap"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-blue-100 bg-white text-blue-600"><Percent size={15} aria-hidden="true" /></span><span className="text-[13px] font-semibold text-slate-700">Loại giảm giá</span></span></th>
                            <th scope="col" className="border-b border-blue-200 px-5 py-3 text-right"><span className="flex items-center gap-2 whitespace-nowrap justify-end"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-blue-100 bg-white text-blue-600"><Wallet size={15} aria-hidden="true" /></span><span className="text-[13px] font-semibold text-slate-700">Mức giảm</span></span></th>
                            {canEditPromotion(selectedPromotion) && (
                              <th scope="col" className="border-b border-blue-200 px-5 py-3 text-center"><span className="flex items-center gap-2 whitespace-nowrap justify-center"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-blue-100 bg-white text-blue-600"><Settings2 size={15} aria-hidden="true" /></span><span className="text-[13px] font-semibold text-slate-700">Thao tác</span></span></th>
                            )}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {selectedSkus.map((sku, index) => (
                            <tr key={sku.promotion_sku_id} className="bg-white transition-colors even:bg-slate-50/60 hover:bg-blue-50/80 focus-within:bg-blue-50/80">
                              <td className="px-5 py-4 text-slate-500">{index + 1}</td>
                              <td className="px-5 py-4 font-mono text-xs font-semibold text-slate-800">
                                {sku.promotion_sku_sku}
                              </td>
                              <td className="whitespace-nowrap px-5 py-4">
                                <span className="rounded-md bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700">
                                  {sku.promotion_discount_type.promotion_discount_type_name}
                                </span>
                              </td>
                              <td className="whitespace-nowrap px-5 py-4 text-right font-semibold text-emerald-700">
                                {formatDiscountValue(
                                  sku.promotion_sku_discount_value,
                                  sku.promotion_discount_type.promotion_discount_type_code,
                                )}
                              </td>
                              {canEditPromotion(selectedPromotion) && (
                                <td className="whitespace-nowrap px-5 py-4 text-center">
                                  <div className="flex items-center justify-center gap-2">
                                    <button id={`edit-promotion-sku-${sku.promotion_sku_id}`} type="button"
                                      aria-label={`Chỉnh sửa SKU ${sku.promotion_sku_sku}`}
                                      onClick={() => handleOpenEditSku(selectedPromotion, sku)}
                                      disabled={loading || updatingSku || deletingSku}
                                      className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 transition hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-50">
                                      Chỉnh sửa
                                    </button>
                                    <button id={`delete-promotion-sku-${sku.promotion_sku_id}`} type="button"
                                      aria-label={`Xóa SKU ${sku.promotion_sku_sku}`}
                                      onClick={() => handleOpenDeleteSku(selectedPromotion, sku)}
                                      disabled={loading || updatingSku || deletingSku}
                                      className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 transition hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-50">
                                      Xóa
                                    </button>
                                  </div>
                                </td>
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* ==========================================
                  COUPON INFORMATION
              ========================================== */}

              {selectedPromotion.promotion_type
                .promotion_type_code === "COUPON" && (
                <div className="overflow-hidden rounded-xl border border-slate-200">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-4">
                    <div>
                      <h3 className="font-semibold text-slate-800">
                        Danh sách mã giảm giá
                      </h3>
                      <p className="mt-1 text-xs text-slate-500">
                        {selectedPromotion._count.promotion_coupons} mã trong chương trình
                      </p>
                    </div>
                    {canEditPromotion(selectedPromotion) && (
                      <button id="add-promotion-coupon" type="button"
                        onClick={() => handleOpenCoupon(selectedPromotion, "add")}
                        disabled={loading || selectedCoupons === null || couponBusy}
                        className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50">
                        + Thêm Coupon
                      </button>
                    )}
                  </div>

                  {selectedCoupons === null ? (
                    <div role="alert" className="m-5 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                      API chưa trả về danh sách Coupon. Vui lòng cập nhật Promotion Service và làm mới dữ liệu.
                    </div>
                  ) : selectedCoupons.length === 0 ? (
                    <div className="flex min-h-[150px] flex-col items-center justify-center gap-2 p-5 text-center">
                      <p className="font-medium text-slate-700">Chưa có mã giảm giá</p>
                      <p className="text-sm text-slate-500">Chương trình chưa có mã coupon được thêm vào.</p>
                    </div>
                  ) : (
                    <div className="overflow-x-auto overscroll-x-contain [scrollbar-color:#cbd5e1_transparent]">
                      <table className="w-full min-w-[1120px] text-left text-sm">
                        <thead className="border-b border-blue-200 bg-blue-50 text-sm font-semibold text-slate-700">
                          <tr>
                            <th scope="col" className="border-b border-blue-200 px-4 py-3"><span className="flex items-center gap-2 whitespace-nowrap"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-blue-100 bg-white text-blue-600"><Ticket size={15} aria-hidden="true" /></span><span className="text-[13px] font-semibold text-slate-700">Mã Coupon</span></span></th>
                            <th scope="col" className="border-b border-blue-200 px-4 py-3"><span className="flex items-center gap-2 whitespace-nowrap"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-blue-100 bg-white text-blue-600"><Percent size={15} aria-hidden="true" /></span><span className="text-[13px] font-semibold text-slate-700">Loại giảm giá</span></span></th>
                            <th scope="col" className="border-b border-blue-200 px-4 py-3 text-right"><span className="flex items-center gap-2 whitespace-nowrap justify-end"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-blue-100 bg-white text-blue-600"><Wallet size={15} aria-hidden="true" /></span><span className="text-[13px] font-semibold text-slate-700">Mức giảm</span></span></th>
                            <th scope="col" className="border-b border-blue-200 px-4 py-3 text-right"><span className="flex items-center gap-2 whitespace-nowrap justify-end"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-blue-100 bg-white text-blue-600"><Wallet size={15} aria-hidden="true" /></span><span className="text-[13px] font-semibold text-slate-700">Đơn tối thiểu</span></span></th>
                            <th scope="col" className="border-b border-blue-200 px-4 py-3 text-right"><span className="flex items-center gap-2 whitespace-nowrap justify-end"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-blue-100 bg-white text-blue-600"><Wallet size={15} aria-hidden="true" /></span><span className="text-[13px] font-semibold text-slate-700">Giảm tối đa</span></span></th>
                            <th scope="col" className="border-b border-blue-200 min-w-[150px] px-4 py-3"><span className="flex items-center gap-2 whitespace-nowrap"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-blue-100 bg-white text-blue-600"><Users size={15} aria-hidden="true" /></span><span className="text-[13px] font-semibold text-slate-700">Lượt sử dụng</span></span></th>
                            <th scope="col" className="border-b border-blue-200 px-4 py-3 text-center"><span className="flex items-center gap-2 whitespace-nowrap justify-center"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-blue-100 bg-white text-blue-600"><Settings2 size={15} aria-hidden="true" /></span><span className="text-[13px] font-semibold text-slate-700">Thao tác</span></span></th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {selectedCoupons.map((coupon) => {
                            const used = coupon.promotion_coupon_used_count;
                            const limit = coupon.promotion_coupon_usage_limit;
                            const remaining = Math.max(0, limit - used);
                            const exhausted = used >= limit;
                            const usagePercent = limit > 0
                              ? Math.min(100, Math.max(0, (used / limit) * 100))
                              : 0;

                            return (
                              <tr key={coupon.promotion_coupon_id} className="bg-white transition-colors even:bg-slate-50/60 hover:bg-blue-50/80 focus-within:bg-blue-50/80">
                                <td className="px-4 py-4">
                                  <span className="break-all rounded-md bg-purple-50 px-2.5 py-1.5 font-mono text-xs font-bold text-purple-700">
                                    {coupon.promotion_coupon_code}
                                  </span>
                                </td>
                                <td className="whitespace-nowrap px-4 py-4 text-slate-600">
                                  {coupon.promotion_discount_type.promotion_discount_type_name}
                                </td>
                                <td className="whitespace-nowrap px-4 py-4 text-right font-semibold text-emerald-700">
                                  {formatDiscountValue(
                                    coupon.promotion_coupon_value,
                                    coupon.promotion_discount_type.promotion_discount_type_code,
                                  )}
                                </td>
                                <td className="whitespace-nowrap px-4 py-4 text-right text-slate-700">
                                  {formatCurrency(coupon.promotion_coupon_min_order_value)}
                                </td>
                                <td className="whitespace-nowrap px-4 py-4 text-right text-slate-700">
                                  {coupon.promotion_coupon_max_discount_value === null
                                    ? <span className="text-xs text-slate-500">Không giới hạn</span>
                                    : formatCurrency(coupon.promotion_coupon_max_discount_value)}
                                </td>
                                <td className="px-4 py-4">
                                  <div className="flex items-center justify-between gap-2 text-xs">
                                    <span className="font-semibold text-slate-700">
                                      {NUMBER_FORMATTER.format(used)} / {NUMBER_FORMATTER.format(limit)}
                                    </span>
                                  </div>
                                  <div
                                    role="progressbar"
                                    aria-label={`Lượt sử dụng mã ${coupon.promotion_coupon_code}`}
                                    aria-valuemin={0}
                                    aria-valuemax={100}
                                    aria-valuenow={Math.round(usagePercent)}
                                    aria-valuetext={`${used} trên ${limit} lượt`}
                                    className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100"
                                  >
                                    <div
                                      className={`h-full rounded-full ${exhausted ? "bg-red-500" : "bg-emerald-500"}`}
                                      style={{ width: `${usagePercent}%` }}
                                    />
                                  </div>
                                  <p className={`mt-1.5 text-xs ${exhausted ? "font-medium text-red-600" : "text-slate-500"}`}>
                                    {exhausted ? "Hết lượt sử dụng" : `Còn ${NUMBER_FORMATTER.format(remaining)} lượt`}
                                  </p>
                                </td>
                                <td className="whitespace-nowrap px-4 py-4 text-center">
                                  {canEditPromotion(selectedPromotion) && used === 0 ? (
                                    <div className="flex items-center justify-center gap-2">
                                      <button id={`edit-promotion-coupon-${coupon.promotion_coupon_id}`} type="button"
                                        onClick={() => handleOpenCoupon(selectedPromotion, "edit", coupon)} disabled={couponBusy || loading}
                                        className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-50">Sửa</button>
                                      <button id={`delete-promotion-coupon-${coupon.promotion_coupon_id}`} type="button"
                                        onClick={() => handleOpenCoupon(selectedPromotion, "delete", coupon)} disabled={couponBusy || loading}
                                        className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50">Xóa</button>
                                    </div>
                                  ) : <span className="text-xs text-slate-400">{used > 0 ? "Đã sử dụng" : "Chỉ xem"}</span>}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

            </div>

            {/* ============================================
                MODAL FOOTER
            ============================================ */}

            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4">

              {["DRAFT", "SCHEDULED", "ACTIVE"].includes(
                selectedPromotion.promotion_status
                  .promotion_status_code,
              ) && (
                <button
                  type="button"
                  id={`detail-cancel-promotion-${selectedPromotion.promotion_id}`}
                  onClick={() => handleOpenLifecycle(selectedPromotion, "cancel", true)}
                  disabled={loading || lifecycleBusy}
                  className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-700 transition hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Hủy chương trình
                </button>
              )}

              {["DRAFT", "SCHEDULED"].includes(
                selectedPromotion.promotion_status
                  .promotion_status_code,
              ) && (
                <button
                  type="button"
                  ref={detailEditButtonRef}
                  onClick={(event) => handleOpenEdit(selectedPromotion, event.currentTarget, true)}
                  disabled={loading || updating}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Chỉnh sửa
                </button>
              )}

              {selectedPromotion.promotion_status
                .promotion_status_code === "DRAFT" && (
                <button
                  type="button"
                  id={`detail-publish-promotion-${selectedPromotion.promotion_id}`}
                  onClick={() => handleOpenLifecycle(selectedPromotion, "publish", true)}
                  disabled={loading || lifecycleBusy}
                  className="rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Phát hành
                </button>
              )}

              <button
                type="button"
                onClick={handleCloseDetail}
                className="rounded-lg bg-slate-800 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-900"
              >
                Đóng
              </button>

            </div>
          </div>
        </div>
      )}
    </div>
  );
}


const PROMOTION_STAT_ICONS = { ALL: Tag, ACTIVE: CheckCircle2, SCHEDULED: CalendarClock, DRAFT: FileText, EXPIRED: Clock, CANCELLED: Ban };
const TOAST_DURATION = 5000;
type PromotionToastData = { id: number; type: "success" | "error" | "info"; message: string };
const PROMOTION_TOAST_STYLES = {
  success: { title: "Thành công", icon: CheckCircle2, iconClass: "bg-emerald-50 text-emerald-600", ringClass: "text-emerald-500" },
  error: { title: "Thất bại", icon: CircleAlert, iconClass: "bg-rose-50 text-rose-600", ringClass: "text-rose-500" },
  info: { title: "Thông báo", icon: Info, iconClass: "bg-blue-50 text-blue-600", ringClass: "text-blue-500" },
};
function PromotionToast({ data, onClose }: { data: PromotionToastData; onClose: (id: number) => void }) {
  useEffect(() => {
    const timer = window.setTimeout(() => onClose(data.id), TOAST_DURATION);
    return () => window.clearTimeout(timer);
  }, [data.id, onClose]);
  const style = PROMOTION_TOAST_STYLES[data.type];
  const Icon = style.icon;
  return createPortal(
    <div className="pointer-events-none fixed right-3 top-4 z-[9999] w-[calc(100%_-_1.5rem)] max-w-[390px] sm:right-6 sm:top-6">
      <div role={data.type === "error" ? "alert" : "status"} aria-atomic="true" className="promotion-toast-in pointer-events-auto flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xl shadow-slate-900/10">
        <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${style.iconClass}`}><Icon size={21} /></div>
        <div className="min-w-0 flex-1 py-0.5"><p className="text-sm font-semibold text-slate-900">{style.title}</p><p className="mt-1 max-h-32 overflow-y-auto break-words text-sm leading-5 text-slate-600">{data.message}</p></div>
        <button type="button" aria-label="Đóng thông báo" title="Đóng thông báo" onClick={() => onClose(data.id)} className="relative grid h-8 w-8 shrink-0 place-items-center rounded-full text-slate-400 transition hover:bg-slate-50 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-blue-500">
          <svg viewBox="0 0 32 32" className={`pointer-events-none absolute inset-0 h-8 w-8 -rotate-90 ${style.ringClass}`} aria-hidden="true">
            <circle cx="16" cy="16" r="13" fill="none" stroke="currentColor" strokeWidth="2" opacity="0.15" />
            <circle cx="16" cy="16" r="13" pathLength="100" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeDasharray="100 100" style={{ animation: `promotion-toast-ring ${TOAST_DURATION}ms linear forwards` }} />
          </svg><X size={15} />
        </button>
      </div>
    </div>, document.body,
  );
}
