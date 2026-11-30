"use client";

import { useEffect, useMemo, useState } from "react";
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

  _count: {
    promotion_skus: number;
    promotion_coupons: number;
  };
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

function getErrorMessage(error: unknown): string {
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

  return (
    err?.message ||
    "Không thể tải danh sách chương trình khuyến mãi."
  );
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

  // ==========================================================
  // 4.7. HANDLERS
  // ==========================================================

  function handleRefresh() {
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

  // CLOSE MODAL WITH ESC
  useEffect(() => {
    if (selectedPromotionId === null) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setSelectedPromotionId(null);
      }
    }

    window.addEventListener("keydown", handleKeyDown);

    const previousOverflow = document.body.style.overflow;

    document.body.style.overflow = "hidden";

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [selectedPromotionId]);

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
            type="button"
            disabled
            title="Chưa triển khai API tạo chương trình khuyến mãi"
            className="cursor-not-allowed rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white opacity-60"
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
                                disabled
                                title="Chưa triển khai API cập nhật"
                                className="cursor-not-allowed rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-400"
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
          6. PROMOTION DETAIL MODAL
      ================================================== */}

      {selectedPromotion && (
        <div
          onClick={handleCloseDetail}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="promotion-detail-title"
            onClick={(event) => event.stopPropagation()}
            className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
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

            <div className="space-y-6 overflow-y-auto p-6">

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
                <div className="rounded-xl border border-slate-200">

                  <div className="flex items-center justify-between gap-3 rounded-t-xl border-b border-slate-200 bg-slate-50 px-5 py-4">
                    <h3 className="font-semibold text-slate-800">
                      Danh sách SKU áp dụng
                    </h3>

                    <button
                      type="button"
                      disabled
                      title="Chưa triển khai API thêm SKU"
                      className="cursor-not-allowed rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white opacity-50"
                    >
                      + Thêm SKU
                    </button>
                  </div>

                  <div className="p-5">
                    <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-5">
                      <p className="text-sm font-medium text-indigo-600">
                        Tổng số SKU áp dụng
                      </p>

                      <p className="mt-2 text-3xl font-bold text-indigo-700">
                        {
                          selectedPromotion._count
                            .promotion_skus
                        }
                      </p>
                    </div>

                    <p className="mt-4 text-center text-sm text-slate-400">
                      {selectedPromotion._count.promotion_skus === 0
                        ? "Chưa có SKU nào được thêm vào chương trình."
                        : "Danh sách SKU chi tiết chưa được hỗ trợ bởi API hiện tại."}
                    </p>
                  </div>
                </div>
              )}

              {/* ==========================================
                  COUPON INFORMATION
              ========================================== */}

              {selectedPromotion.promotion_type
                .promotion_type_code === "COUPON" && (
                <div className="rounded-xl border border-slate-200">

                  <div className="flex items-center justify-between gap-3 rounded-t-xl border-b border-slate-200 bg-slate-50 px-5 py-4">
                    <h3 className="font-semibold text-slate-800">
                      Danh sách mã giảm giá
                    </h3>

                    <button
                      type="button"
                      disabled
                      title="Chưa triển khai API tạo coupon"
                      className="cursor-not-allowed rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white opacity-50"
                    >
                      + Thêm Coupon
                    </button>
                  </div>

                  <div className="p-5">
                    <div className="rounded-xl border border-purple-200 bg-purple-50 p-5">
                      <p className="text-sm font-medium text-purple-600">
                        Tổng số mã giảm giá
                      </p>

                      <p className="mt-2 text-3xl font-bold text-purple-700">
                        {
                          selectedPromotion._count
                            .promotion_coupons
                        }
                      </p>
                    </div>

                    <p className="mt-4 text-center text-sm text-slate-400">
                      {selectedPromotion._count
                        .promotion_coupons === 0
                        ? "Chưa có mã giảm giá nào trong chương trình."
                        : "Danh sách coupon chi tiết chưa được hỗ trợ bởi API hiện tại."}
                    </p>
                  </div>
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
                  disabled
                  title="Chưa triển khai API cập nhật chương trình"
                  className="cursor-not-allowed rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 opacity-50"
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