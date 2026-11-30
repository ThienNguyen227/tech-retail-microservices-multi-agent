"use client";

import { useEffect, useMemo, useRef, useState } from "react";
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

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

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
  const [createError, setCreateError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const creatingRef = useRef(false);
  const createButtonRef = useRef<HTMLButtonElement>(null);
  const createDialogRef = useRef<HTMLDivElement>(null);
  const createNameRef = useRef<HTMLInputElement>(null);

  // UPDATE PROMOTION
  const [editState, setEditState] = useState<EditPromotionState | null>(null);
  const [editForm, setEditForm] = useState<UpdatePromotionForm | null>(null);
  const [updating, setUpdating] = useState(false);
  const [updateError, setUpdateError] = useState("");
  const updatingRef = useRef(false);
  const editDialogRef = useRef<HTMLDivElement>(null);
  const editNameRef = useRef<HTMLInputElement>(null);
  const editTriggerRef = useRef<HTMLButtonElement | null>(null);
  const detailEditButtonRef = useRef<HTMLButtonElement>(null);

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
  }, [reloadKey]);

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
    if (creatingRef.current || updatingRef.current || editState || showCreateModal) return;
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

  // TỰ ĐỘNG ẨN THÔNG BÁO THÀNH CÔNG
  useEffect(() => {
    if (!successMessage) return;
    const timeout = window.setTimeout(() => setSuccessMessage(""), 5000);
    return () => window.clearTimeout(timeout);
  }, [successMessage]);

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
    if (selectedPromotionId === null && !showCreateModal && !editState) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        if (editState) {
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
      const dialog = editState ? editDialogRef.current : showCreateModal ? createDialogRef.current : null;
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
  }, [selectedPromotionId, showCreateModal, editState]);

  // ==========================================================
  // 5. RENDER
  // ==========================================================

  return (
    <div className="min-h-screen bg-slate-50 p-4 md:p-6">
      <div className="mx-auto max-w-[1800px] space-y-6">

        {/* ================================================
            5.1. PAGE HEADER
        ================================================ */}

        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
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
            className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            + Tạo chương trình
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
              className={`rounded-xl border bg-white p-4 text-left shadow-sm transition hover:shadow-md ${
                statusFilter === card.filter
                  ? "border-blue-500 ring-1 ring-blue-500"
                  : card.border
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500 xl:text-sm">
                  {card.label}
                </span>

                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${card.background} ${card.color}`}
                >
                  {card.shortName}
                </span>
              </div>

              <p
                className={`mt-4 text-3xl font-bold ${card.color}`}
              >
                {loading || error ? "--" : card.value}
              </p>
            </button>
          ))}
        </div>

        {/* ================================================
            5.3. PROMOTION LIST
        ================================================ */}

        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">

          {/* LIST HEADER */}

          <div className="border-b border-slate-200 p-5">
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

            <div className="relative flex-1">
              <svg
                aria-hidden="true"
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={1.8}
                stroke="currentColor"
                className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400"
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
                className="h-11 w-full rounded-lg border border-slate-300 bg-white pl-10 pr-4 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />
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
              onClick={handleResetFilters}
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
                onClick={handleResetFilters}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Xóa bộ lọc
              </button>
            </div>
          ) : (

            /* ============================================
                PROMOTION TABLE
            ============================================ */

            <div className="overflow-x-auto">
              <table className="w-full min-w-[1250px] text-left text-sm">
                <thead className="border-y border-slate-200 bg-slate-50">
                  <tr className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <th className="px-5 py-4">ID</th>

                    <th className="min-w-[250px] px-5 py-4">
                      Chương trình khuyến mãi
                    </th>

                    <th className="px-5 py-4">Loại khuyến mãi</th>

                    <th className="px-5 py-4">Thời gian áp dụng</th>

                    <th className="px-5 py-4">Phạm vi áp dụng</th>

                    <th className="px-5 py-4">Trạng thái</th>

                    <th className="px-5 py-4">Ngày tạo</th>

                    <th className="px-5 py-4 text-center">
                      Thao tác
                    </th>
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
                        className="transition hover:bg-slate-50"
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
        >
          <div
            ref={createDialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-promotion-title"
            onClick={(event) => event.stopPropagation()}
            className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl outline-none"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-5">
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
        >
          <div
            ref={editDialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-promotion-title"
            onClick={(event) => event.stopPropagation()}
            className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl outline-none"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-5">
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

      {/* SUCCESS TOAST */}
      {successMessage && (
        <div role="status" className="fixed right-4 top-4 z-[60] flex max-w-[calc(100%-2rem)] items-start gap-3 rounded-xl border border-emerald-200 bg-white p-4 shadow-xl sm:max-w-md">
          <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-100 font-bold text-emerald-700">✓</span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-emerald-700">Thành công</p>
            <p className="mt-1 break-words text-sm text-slate-600">{successMessage}</p>
          </div>
          <button type="button" aria-label="Đóng thông báo" onClick={() => setSuccessMessage("")} className="text-xl leading-none text-slate-400 hover:text-slate-700">×</button>
        </div>
      )}

      {/* ==================================================
          7. PROMOTION DETAIL MODAL
      ================================================== */}

      {selectedPromotion && !editState && (
        <div
          onClick={handleCloseDetail}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="promotion-detail-title"
            onClick={(event) => event.stopPropagation()}
            className="flex max-h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
          >

            {/* MODAL HEADER */}

            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-5">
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
                aria-label="Đóng chi tiết"
                onClick={handleCloseDetail}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-2xl text-slate-500 transition hover:bg-slate-100"
              >
                ×
              </button>
            </div>

            {/* MODAL BODY */}

            <div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-6">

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
                    <button
                      type="button"
                      disabled
                      title="Chưa triển khai API thêm SKU"
                      className="cursor-not-allowed rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white opacity-50"
                    >
                      + Thêm SKU
                    </button>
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
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[640px] text-left text-sm">
                        <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                          <tr>
                            <th scope="col" className="px-5 py-3">STT</th>
                            <th scope="col" className="px-5 py-3">SKU</th>
                            <th scope="col" className="px-5 py-3">Loại giảm giá</th>
                            <th scope="col" className="px-5 py-3 text-right">Mức giảm</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {selectedSkus.map((sku, index) => (
                            <tr key={sku.promotion_sku_id} className="hover:bg-slate-50">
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
                    <button
                      type="button"
                      disabled
                      title="Chưa triển khai API tạo coupon"
                      className="cursor-not-allowed rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white opacity-50"
                    >
                      + Thêm Coupon
                    </button>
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
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[960px] text-left text-sm">
                        <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                          <tr>
                            <th scope="col" className="px-4 py-3">Mã Coupon</th>
                            <th scope="col" className="px-4 py-3">Loại giảm giá</th>
                            <th scope="col" className="px-4 py-3 text-right">Mức giảm</th>
                            <th scope="col" className="px-4 py-3 text-right">Đơn tối thiểu</th>
                            <th scope="col" className="px-4 py-3 text-right">Giảm tối đa</th>
                            <th scope="col" className="min-w-[150px] px-4 py-3">Lượt sử dụng</th>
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
                              <tr key={coupon.promotion_coupon_id} className="hover:bg-slate-50">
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
                  disabled
                  title="Chưa triển khai API hủy chương trình"
                  className="cursor-not-allowed rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-600 opacity-50"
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
                  disabled
                  title="Chưa triển khai API phát hành"
                  className="cursor-not-allowed rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white opacity-50"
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