"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Info,
  Settings2,
  ChevronDown,
  Search,
  ShieldCheck,
  ShieldAlert,
  ShieldX,
  ChevronLeft,
  ChevronRight,
  Eye,
  RefreshCw,
  LoaderCircle,
  X,
  CalendarDays,
  Clock,
  Package,
  Hash,
  ClipboardList,
  CheckCircle2,
  AlertCircle,
  Barcode,
  ShoppingBag,
  Wrench,
  FileText,
  UserRound,
  ImageIcon,
  CirclePlus
} from "lucide-react";
import axios from "axios";
import { adminWarrantyService } from "@/lib/axios/services/admin-services/warranty_service";

// ======================================================
// INTERFACES
// ======================================================

interface WarrantyStatus {
  warranty_status_id: number;
  warranty_status_code: string;
  warranty_status_name: string;
}

interface WarrantyRequestType {
  warranty_request_type_id: number;
  warranty_request_type_code: string;
  warranty_request_type_name: string;
}

interface WarrantyRequestStatus {
  warranty_request_status_id: number;
  warranty_request_status_code: string;
  warranty_request_status_name: string;
}

interface WarrantyRequest {
  warranty_request_id: number;
  warranty_request_code: string;
  warranty_request_description: string;
  warranty_request_received_at: string | null;
  warranty_request_completed_at: string | null;
  warranty_request_created_at: string;
  warranty_request_updated_at: string;
  warranty_id: number;
  warranty_request_type_id: number;
  warranty_request_status_id: number;
  type: WarrantyRequestType;
  status: WarrantyRequestStatus;
}

interface Warranty {
  warranty_id: number;
  warranty_code: string;
  user_id: number;
  order_id: number;
  order_code: string;
  order_item_id: number;
  warranty_product_name: string | null;
  warranty_product_image: string | null;
  warranty_sku: string;
  warranty_serial_number: string | null;
  warranty_start_date: string;
  warranty_end_date: string;
  warranty_duration_months: number;
  warranty_created_at: string;
  warranty_updated_at: string;
  warranty_status_id: number;
  status: WarrantyStatus;
  requests: WarrantyRequest[];
}

interface WarrantyListResponse {
  success?: boolean;
  message?: string;
  total?: number;
  data?: Warranty[];
}

const PAGE_SIZE = 8;
const TOAST_DURATION = 5000;
type ToastData = { id: number; type: "success" | "error" | "info"; message: string };
const INPUT_CLASS = "h-12 w-full min-w-0 rounded-xl border border-slate-300 bg-slate-50/70 text-sm text-slate-800 shadow-sm outline-none transition-all duration-200 placeholder:text-slate-400 hover:border-blue-400 hover:bg-white focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-500/10 disabled:cursor-not-allowed disabled:opacity-60";

// ID trạng thái theo dữ liệu seed của Warranty Service.
const REQUEST_STATUS_IDS = {
  RECEIVED: 1,
  INSPECTING: 2,
  IN_REPAIR: 3,
  COMPLETED: 4,
  REJECTED: 5,
} as const;

type RequestStatusCode = keyof typeof REQUEST_STATUS_IDS;

// Đồng bộ quy tắc chuyển trạng thái với Backend.
const REQUEST_STATUS_TRANSITIONS: Record<string, RequestStatusCode[]> = {
  RECEIVED: ["INSPECTING", "REJECTED"],
  INSPECTING: ["IN_REPAIR", "COMPLETED", "REJECTED"],
  IN_REPAIR: ["COMPLETED"],
  COMPLETED: [],
  REJECTED: [],
};

function getAllowedRequestStatuses(request: WarrantyRequest): RequestStatusCode[] {
  return REQUEST_STATUS_TRANSITIONS[
    request.status?.warranty_request_status_code ?? ""
  ] ?? [];
}

// ======================================================
// HELPERS
// ======================================================

function normalizeWarrantyData(response: unknown): Warranty[] {
  if (Array.isArray(response)) {
    return response as Warranty[];
  }

  if (
    response &&
    typeof response === "object" &&
    "data" in response &&
    Array.isArray((response as WarrantyListResponse).data)
  ) {
    return (response as WarrantyListResponse).data ?? [];
  }

  return [];
}

function formatDate(date?: string | null) {
  if (!date) return "—";

  const parsedDate = new Date(date);

  if (Number.isNaN(parsedDate.getTime())) return "—";

  return parsedDate.toLocaleDateString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function formatDateTime(date?: string | null) {
  if (!date) return "—";

  const parsedDate = new Date(date);

  if (Number.isNaN(parsedDate.getTime())) return "—";

  return parsedDate.toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getWarrantyStatusStyle(status: string) {
  switch (status) {
    case "ACTIVE":
      return "bg-emerald-50 text-emerald-700";

    case "EXPIRED":
      return "bg-rose-50 text-rose-700";

    default:
      return "bg-slate-100 text-slate-600";
  }
}

function getWarrantyStatusLabel(status: string) {
  switch (status) {
    case "ACTIVE":
      return "Đang bảo hành";

    case "EXPIRED":
      return "Đã hết hạn";

    default:
      return status || "Không xác định";
  }
}

function getRequestTypeStyle(type: string) {
  switch (type) {
    case "WARRANTY":
      return "bg-blue-50 text-blue-700";

    case "REPAIR":
      return "bg-violet-50 text-violet-700";

    default:
      return "bg-slate-100 text-slate-600";
  }
}

function getRequestTypeLabel(type: string) {
  switch (type) {
    case "WARRANTY":
      return "Bảo hành";

    case "REPAIR":
      return "Sửa chữa";

    default:
      return type || "Không xác định";
  }
}

function getRequestStatusStyle(status: string) {
  switch (status) {
    case "RECEIVED":
      return "bg-blue-50 text-blue-700";

    case "INSPECTING":
      return "bg-amber-50 text-amber-700";

    case "IN_REPAIR":
      return "bg-violet-50 text-violet-700";

    case "COMPLETED":
      return "bg-emerald-50 text-emerald-700";

    case "REJECTED":
      return "bg-rose-50 text-rose-700";

    default:
      return "bg-slate-100 text-slate-600";
  }
}

function getRequestStatusLabel(status: string) {
  switch (status) {
    case "RECEIVED":
      return "Đã tiếp nhận";

    case "INSPECTING":
      return "Đang kiểm tra";

    case "IN_REPAIR":
      return "Đang sửa chữa";

    case "COMPLETED":
      return "Đã hoàn thành";

    case "REJECTED":
      return "Đã từ chối";

    default:
      return status || "Không xác định";
  }
}

function extractErrorMessage(
  error: unknown,
  fallback: string,
): string {
  if (axios.isAxiosError(error)) {
    const message = error.response?.data?.message;

    if (Array.isArray(message)) {
      return message.join(", ");
    }

    if (typeof message === "string" && message.trim()) {
      return message;
    }
  }

  return fallback;
}

function getRemainingDays(endDate: string) {
  const end = new Date(endDate);
  const today = new Date();

  if (Number.isNaN(end.getTime())) return null;

  end.setHours(0, 0, 0, 0);
  today.setHours(0, 0, 0, 0);

  return Math.ceil(
    (end.getTime() - today.getTime()) / (1000 * 60 * 60 * 24),
  );
}

// ======================================================
// MAIN PAGE
// ======================================================

export default function ManageWarrantyPage() {
  const [warranties, setWarranties] = useState<Warranty[]>([]);
  const [statsWarranties, setStatsWarranties] = useState<Warranty[]>([]);

  const [keyword, setKeyword] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [currentPage, setCurrentPage] = useState(1);

  const [selectedWarranty, setSelectedWarranty] = useState<Warranty | null>(null);

  const [loading, setLoading] = useState(true);
  const [statsLoading, setStatsLoading] = useState(true);

  const [error, setError] = useState("");
  const [statsError, setStatsError] = useState("");

  const [refreshKey, setRefreshKey] = useState(0);

  // ======================================================
  // CREATE WARRANTY REQUEST MODAL
  // ======================================================
  const [showCreateRequestModal, setShowCreateRequestModal] = useState(false);

  const [requestType, setRequestType] = useState<"WARRANTY" | "REPAIR">("WARRANTY");

  const [requestDescription, setRequestDescription] = useState("");

  const [requestFormError, setRequestFormError] = useState("");

  const [toast, setToast] = useState<ToastData | null>(null);
  const toastId = useRef(0);
  const notify = useCallback((type: ToastData["type"], message: string) => {
    setToast({ id: ++toastId.current, type, message });
  }, []);
  const dismissToast = useCallback((id: number) => {
    setToast((current) => current?.id === id ? null : current);
  }, []);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // ======================================================
  // UPDATE WARRANTY REQUEST STATUS MODAL
  // ======================================================
  const [selectedRequest, setSelectedRequest] = useState<WarrantyRequest | null>(null);
  const [newRequestStatus, setNewRequestStatus] = useState<RequestStatusCode | "">("");
  const [updateRequestError, setUpdateRequestError] = useState("");
  const [isUpdatingRequest, setIsUpdatingRequest] = useState(false);

  const reportRequestFormError = useCallback((message: string) => {
    setRequestFormError(message);
    notify("error", message);
  }, [notify]);

  const reportUpdateRequestError = useCallback((message: string) => {
    setUpdateRequestError(message);
    notify("error", message);
  }, [notify]);

  const reportStatsError = useCallback((message: string) => {
    setStatsError(message);
    notify("error", message);
  }, [notify]);

  const reportError = useCallback((message: string) => {
    setError(message);
    notify("error", message);
  }, [notify]);

  function handleOpenUpdateRequest(request: WarrantyRequest) {
    if (getAllowedRequestStatuses(request).length === 0) return;

    setSelectedRequest(request);
    setNewRequestStatus("");
    setUpdateRequestError("");
  }

  function handleCloseUpdateRequest() {
    if (isUpdatingRequest) return;

    setSelectedRequest(null);
    setNewRequestStatus("");
    setUpdateRequestError("");
  }

  async function handleUpdateRequestSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (isUpdatingRequest || !selectedWarranty || !selectedRequest) return;

    setUpdateRequestError("");
    setToast(null);

    if (!newRequestStatus || !getAllowedRequestStatuses(selectedRequest).includes(newRequestStatus)) {
      reportUpdateRequestError("Vui lòng chọn trạng thái mới hợp lệ.");
      return;
    }

    const warrantyId = selectedWarranty.warranty_id;
    const requestId = selectedRequest.warranty_request_id;

    try {
      setIsUpdatingRequest(true);

      const response = await adminWarrantyService.updateWarrantyRequest(requestId, {
        warranty_request_status_id: REQUEST_STATUS_IDS[newRequestStatus],
      });

      const updatedRequest = response?.data as WarrantyRequest | undefined;

      if (!updatedRequest || updatedRequest.warranty_request_id !== requestId) {
        setRefreshKey((prev) => prev + 1);
        reportUpdateRequestError("Phản hồi API không hợp lệ. Vui lòng đóng cửa sổ và mở lại chi tiết để kiểm tra trạng thái.");
        return;
      }

      // Đồng bộ yêu cầu vừa cập nhật trong modal và danh sách hiện tại.
      function applyUpdatedRequest(warranty: Warranty): Warranty {
        if (warranty.warranty_id !== warrantyId) return warranty;

        return {
          ...warranty,
          requests: (warranty.requests ?? []).map((request) =>
            request.warranty_request_id === requestId
              ? { ...request, ...updatedRequest }
              : request,
          ),
        };
      }

      setSelectedWarranty((current) => current ? applyUpdatedRequest(current) : current);
      setWarranties((current) => current.map(applyUpdatedRequest));
      setStatsWarranties((current) => current.map(applyUpdatedRequest));

      setSelectedRequest(null);
      setNewRequestStatus("");
      notify("success", response?.message || "Cập nhật trạng thái yêu cầu bảo hành thành công!");
      setRefreshKey((prev) => prev + 1);
    } catch (error: unknown) {
      console.error("Update warranty request error:", error);
      reportUpdateRequestError(
        extractErrorMessage(error, "Không thể cập nhật trạng thái. Vui lòng thử lại."),
      );
    } finally {
      setIsUpdatingRequest(false);
    }
  }

  function handleOpenCreateRequest() {
    if (selectedWarranty?.status?.warranty_status_code !== "ACTIVE") return;

    setRequestType("WARRANTY");
    setRequestDescription("");
    setRequestFormError("");
    setShowCreateRequestModal(true);
  }

  function handleCloseCreateRequest() {
    setShowCreateRequestModal(false);
    setRequestFormError("");
  }


  async function handleCreateRequestSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setRequestFormError("");
    setToast(null);

    if (!selectedWarranty) {
      reportRequestFormError("Không tìm thấy thông tin phiếu bảo hành!");
      return;
    }

    if (!requestDescription.trim()) {
      reportRequestFormError("Vui lòng nhập mô tả tình trạng sản phẩm!");
      return;
    }

    const payload = {
      warranty_request_description: requestDescription.trim(),
      warranty_id: selectedWarranty.warranty_id,
      warranty_request_type_id: requestType === "WARRANTY" ? 1 : 2,
    };

    try {
      setIsSubmitting(true);

      // Gọi API tạo yêu cầu
      const response =
        await adminWarrantyService.createWarrantyRequest(payload);

      // Lấy yêu cầu vừa được tạo từ response backend
      const createdRequest = response?.data as WarrantyRequest;

      // Cập nhật lịch sử yêu cầu ngay trên Modal chi tiết
      if (createdRequest) {
        setSelectedWarranty((current) => {
          if (!current) return current;

          return {
            ...current,
            requests: [
              createdRequest,
              ...(current.requests ?? []),
            ],
          };
        });
      }

      // Đóng Modal tạo yêu cầu
      handleCloseCreateRequest();

      // Thông báo thành công
      notify("success", 
        response?.message || "Tạo yêu cầu bảo hành thành công!"
      );

      // Tải lại danh sách và thống kê
      setRefreshKey((prev) => prev + 1);

    } catch (error: unknown) {
      console.error("Create warranty request error:", error);

      reportRequestFormError(
        extractErrorMessage(
          error,
          "Không thể tạo yêu cầu. Vui lòng thử lại."
        )
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  // ======================================================
  // LOAD STATISTICS
  // ======================================================

  useEffect(() => {
    let cancelled = false;

    async function loadStatistics() {
      setStatsLoading(true);
      setStatsError("");

      try {
        const response =
          await adminWarrantyService.getWarrantyList();

        const data = normalizeWarrantyData(response);

        if (!cancelled) {
          setStatsWarranties(data);
        }
      } catch (err: unknown) {
        if (!cancelled) {
          reportStatsError(
            extractErrorMessage(
              err,
              "Không thể tải dữ liệu thống kê bảo hành.",
            ),
          );

          console.error("Get warranty statistics error:", err);
        }
      } finally {
        if (!cancelled) {
          setStatsLoading(false);
        }
      }
    }

    void loadStatistics();

    return () => {
      cancelled = true;
    };
  }, [refreshKey, reportStatsError]);

  // ======================================================
  // SEARCH AND FILTER
  // ======================================================

  useEffect(() => {
    let cancelled = false;

    const timer = setTimeout(async () => {
      setLoading(true);
      setError("");

      try {
        const response =
          await adminWarrantyService.getWarrantyList(
            keyword.trim() || undefined,
            statusFilter !== "ALL" ? statusFilter : undefined,
          );

        const data = normalizeWarrantyData(response);

        if (!cancelled) {
          setWarranties(data);
          setCurrentPage(1);
        }
      } catch (err: unknown) {
        if (!cancelled) {
          setWarranties([]);

          reportError(
            extractErrorMessage(
              err,
              "Không thể tải danh sách bảo hành.",
            ),
          );

          console.error("Get warranty list error:", err);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [keyword, statusFilter, refreshKey, reportError]);

  // ======================================================
  // CLOSE MODAL WITH ESCAPE
  // ======================================================

  useEffect(() => {
    if (!selectedWarranty) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      if (isUpdatingRequest || isSubmitting) return;

      if (selectedRequest) {
        setSelectedRequest(null);
        setNewRequestStatus("");
        setUpdateRequestError("");
      } else if (showCreateRequestModal) {
        setShowCreateRequestModal(false);
        setRequestFormError("");
      } else {
        setSelectedWarranty(null);
      }
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [selectedWarranty, selectedRequest, showCreateRequestModal, isUpdatingRequest, isSubmitting]);

  // ======================================================
  // PAGINATION
  // ======================================================

  const totalPages = Math.max(
    1,
    Math.ceil(warranties.length / PAGE_SIZE),
  );

  const safePage = Math.min(currentPage, totalPages);

  const paginatedWarranties = warranties.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  );

  // ======================================================
  // STATISTICS
  // ======================================================

  const activeCount = statsWarranties.filter(
    (warranty) => warranty.status?.warranty_status_code === "ACTIVE",
  ).length;

  const expiredCount = statsWarranties.filter(
    (warranty) => warranty.status?.warranty_status_code === "EXPIRED",
  ).length;

  // ======================================================
  // ACTIONS
  // ======================================================

  const resetFilters = useCallback(() => {
    setKeyword("");
    setStatusFilter("ALL");
    setCurrentPage(1);
  }, []);

  function retryLoad() {
    setRefreshKey((key) => key + 1);
  }

  function handleOpenDetail(warranty: Warranty) {
    setSelectedWarranty(warranty);
  }

  // ======================================================
  // RENDER
  // ======================================================

  return (
    <>
      <style>{`
        @keyframes warranty-page-in { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes warranty-dialog-in { from { opacity: 0; transform: translateY(10px) scale(.98); } to { opacity: 1; transform: translateY(0) scale(1); } }
        @keyframes warranty-toast-countdown { from { stroke-dashoffset: 0; } to { stroke-dashoffset: 100; } }
        @media (prefers-reduced-motion: no-preference) {
          .warranty-page-in { animation: warranty-page-in 350ms ease-out both; }
          .warranty-dialog-in { animation: warranty-dialog-in 220ms ease-out both; }
        }
      `}</style>
      {toast && <WarrantyToast key={toast.id} data={toast} onClose={dismissToast} />}
      <div className="min-h-full space-y-6 warranty-page-in">

        {/* PAGE HEADER */}

        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-2 text-sm text-slate-500">
              <span>Quản trị hệ thống</span>
              <ChevronRight size={14} />
              <span className="font-medium text-blue-600">
                Quản lý bảo hành
              </span>
            </div>

            <h1 className="mt-3 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
              Quản lý bảo hành
            </h1>

            <p className="mt-1 text-sm text-slate-500">
              Theo dõi thông tin bảo hành sản phẩm và lịch sử yêu cầu bảo hành, sửa chữa.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              resetFilters();
              retryLoad();
              notify("info", "Đã đặt lại bộ lọc.");
            }}
            className="group inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 shadow-sm transition-all hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 active:scale-[0.98]"
          >
            <RefreshCw size={16} className="motion-safe:transition-transform motion-safe:duration-500 motion-safe:group-hover:rotate-180" />
            Đặt lại bộ lọc
          </button>
        </div>

        {/* STATISTICS */}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">

          <StatCard
            title="Tổng bảo hành"
            value={statsWarranties.length}
            description="Tổng số bảo hành trong hệ thống"
            icon={<ShieldCheck size={23} />}
            color="blue"
            loading={statsLoading}
          />

          <StatCard
            title="Đang bảo hành"
            value={activeCount}
            description="Sản phẩm có trạng thái ACTIVE"
            icon={<ShieldCheck size={23} />}
            color="emerald"
            loading={statsLoading}
          />

          <StatCard
            title="Đã hết hạn"
            value={expiredCount}
            description="Sản phẩm có trạng thái EXPIRED"
            icon={<ShieldX size={23} />}
            color="rose"
            loading={statsLoading}
          />

        </div>

        {/* STATISTICS ERROR */}

        {statsError && (
          <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
            <AlertCircle
              size={20}
              className="mt-0.5 shrink-0 text-amber-600"
            />

            <div className="flex-1">
              <p className="text-sm font-medium text-amber-800">
                Không thể cập nhật thống kê
              </p>

              <p className="mt-1 text-sm text-amber-700">
                {statsError}
              </p>
            </div>

            <button
              type="button"
              onClick={retryLoad}
              className="text-sm font-semibold text-amber-800 hover:underline"
            >
              Thử lại
            </button>
          </div>
        )}

        {/* WARRANTY LIST */}

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">

          {/* SEARCH AND FILTER */}

          <div className="border-b border-slate-200 bg-gradient-to-r from-white to-slate-50 p-5">
            <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">

              <div>
                <h2 className="text-base font-bold text-slate-800">
                  Danh sách bảo hành
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  Tìm kiếm, lọc và xem thông tin chi tiết bảo hành sản phẩm.
                </p>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row">

                <div className="group relative min-w-0 sm:w-80">
                  <Search
                    size={18}
                    className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 transition-colors group-focus-within:text-blue-600"
                  />

                  <input
                    value={keyword}
                    onChange={(event) => setKeyword(event.target.value)}
                    placeholder="Mã BH, đơn hàng, SKU, serial..."
                    aria-label="Tìm kiếm bảo hành"
                    className={`${INPUT_CLASS} pl-11 pr-10`}
                  />
                  {keyword && <button type="button" aria-label="Xóa từ khóa" onClick={() => setKeyword("")} className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-200 hover:text-slate-700"><X size={16} /></button>}
                </div>

                <div className="group relative min-w-0 sm:w-56">
                <ShieldCheck size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 group-focus-within:text-blue-600" />
                <select
                  aria-label="Lọc theo trạng thái bảo hành"
                  value={statusFilter}
                  onChange={(event) => setStatusFilter(event.target.value)}
                  className={`${INPUT_CLASS} appearance-none pl-11 pr-9`}
                >
                  <option value="ALL">Tất cả trạng thái</option>
                  <option value="ACTIVE">Đang bảo hành</option>
                  <option value="EXPIRED">Đã hết hạn</option>
                </select>
                <ChevronDown size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 group-focus-within:text-blue-600" />
                </div>

              </div>
            </div>
          </div>

          {/* WARRANTY TABLE */}

          <div className="max-h-[65vh] overflow-auto overscroll-contain [scrollbar-color:#cbd5e1_transparent]" style={{ scrollbarWidth: "thin" }}>
            <table className="w-full min-w-[1280px] table-fixed border-separate border-spacing-0 text-left">
              <colgroup>
                <col className="w-[23%]" />
                <col className="w-[15%]" />
                <col className="w-[16%]" />
                <col className="w-[13%]" />
                <col className="w-[12%]" />
                <col className="w-[13%]" />
                <col className="w-[8%]" />
              </colgroup>

              <thead className="sticky top-0 z-10 bg-blue-50 text-slate-700">
                <tr>
                  <TableHeading icon={<Package size={16} />}>Sản phẩm</TableHeading>
                  <TableHeading icon={<ShieldCheck size={16} />}>Mã bảo hành</TableHeading>
                  <TableHeading icon={<ShoppingBag size={16} />}>Đơn hàng</TableHeading>
                  <TableHeading icon={<Barcode size={16} />}>Serial Number</TableHeading>
                  <TableHeading icon={<CalendarDays size={16} />}>Thời hạn</TableHeading>
                  <TableHeading icon={<Clock size={16} />}>Trạng thái</TableHeading>
                  <TableHeading icon={<Settings2 size={16} />} center>Thao tác</TableHeading>
                </tr>
              </thead>

              <tbody className="[&>tr>td]:border-b [&>tr>td]:border-slate-100 [&>tr:last-child>td]:border-b-0">

                {loading ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-16 text-center">
                      <LoaderCircle
                        className="mx-auto animate-spin text-blue-600"
                        size={28}
                      />

                      <p className="mt-3 text-sm text-slate-500">
                        Đang tải danh sách bảo hành...
                      </p>
                    </td>
                  </tr>
                ) : error ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-16 text-center">
                      <AlertCircle
                        size={26}
                        className="mx-auto text-rose-500"
                      />

                      <p className="mt-3 font-semibold text-rose-600">
                        {error}
                      </p>

                      <button
                        type="button"
                        onClick={retryLoad}
                        className="mt-3 text-sm font-semibold text-blue-600 hover:underline"
                      >
                        Thử tải lại
                      </button>
                    </td>
                  </tr>
                ) : paginatedWarranties.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-16 text-center">
                      <Search
                        size={26}
                        className="mx-auto text-slate-400"
                      />

                      <p className="mt-3 font-semibold text-slate-700">
                        Không tìm thấy thông tin bảo hành
                      </p>

                      <p className="mt-1 text-sm text-slate-500">
                        Thử thay đổi từ khóa hoặc điều kiện lọc.
                      </p>
                    </td>
                  </tr>
                ) : (
                  paginatedWarranties.map((warranty) => {
                    const status =
                      warranty.status?.warranty_status_code ?? "";

                    return (
                      <tr
                        key={warranty.warranty_id}
                        className="group bg-white transition-colors duration-200 even:bg-slate-50/60 hover:bg-blue-50/80 focus-within:bg-blue-50/80"
                      >

                        {/* PRODUCT */}

                        <td className="px-3 py-4 align-middle lg:px-4">
                          <div className="flex items-center gap-3">

                            <div className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5 transition-colors group-hover:border-blue-200">
                              {warranty.warranty_product_image ? (
                                <img
                                  src={`/product/phone/${warranty.warranty_product_image}`}
                                  alt={warranty.warranty_product_name || "Sản phẩm"}
                                  className="h-full w-full object-contain"
                                />
                              ) : (
                                <Package
                                  size={21}
                                  className="text-slate-400"
                                />
                              )}
                            </div>

                            <div className="min-w-0">
                              <p className="break-words text-sm font-semibold text-slate-800">
                                {warranty.warranty_product_name || "Chưa cập nhật tên sản phẩm"}
                              </p>

                              <p className="mt-1 break-all text-xs text-slate-500">
                                SKU: {warranty.warranty_sku}
                              </p>

                              <p className="mt-1 text-xs text-slate-400">
                                ID: {warranty.warranty_id}
                              </p>
                            </div>

                          </div>
                        </td>

                        {/* WARRANTY CODE */}

                        <td className="px-3 py-4 align-middle lg:px-4">
                          <p className="break-all text-sm font-semibold text-slate-800">
                            {warranty.warranty_code}
                          </p>

                          <p className="mt-1 text-xs text-slate-400">
                            {warranty.warranty_duration_months} tháng
                          </p>
                        </td>

                        {/* ORDER */}

                        <td className="px-3 py-4 align-middle lg:px-4">
                          <p className="break-all text-sm font-semibold text-slate-700">
                            {warranty.order_code}
                          </p>

                          <p className="mt-1 text-xs text-slate-400">
                            Order ID: {warranty.order_id}
                          </p>
                        </td>

                        {/* SERIAL */}

                        <td className="px-3 py-4 align-middle lg:px-4">
                          <p className="break-all text-sm font-medium text-slate-700">
                            {warranty.warranty_serial_number || "—"}
                          </p>
                        </td>

                        {/* WARRANTY PERIOD */}

                        <td className="px-3 py-4 align-middle lg:px-4">
                          <p className="text-sm text-slate-700">
                            {formatDate(warranty.warranty_start_date)}
                          </p>

                          <p className="mt-1 text-xs text-slate-400">
                            đến {formatDate(warranty.warranty_end_date)}
                          </p>
                        </td>

                        {/* STATUS */}

                        <td className="px-3 py-4 align-middle lg:px-4">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${getWarrantyStatusStyle(status)}`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                status === "ACTIVE"
                                  ? "bg-emerald-500"
                                  : status === "EXPIRED"
                                    ? "bg-rose-500"
                                    : "bg-slate-400"
                              }`}
                            />

                            {getWarrantyStatusLabel(status)}
                          </span>

                          <p className="mt-1 text-xs text-slate-400">
                            {warranty.requests?.length ?? 0} yêu cầu
                          </p>
                        </td>

                        {/* ACTION */}

                        <td className="px-2 py-4 text-center align-middle">
                          <button
                            type="button"
                            title="Xem chi tiết bảo hành"
                            aria-label={`Xem chi tiết ${warranty.warranty_code}`}
                            onClick={() => handleOpenDetail(warranty)}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-blue-100 bg-blue-50/70 text-blue-600 transition-all hover:border-blue-300 hover:bg-blue-100 active:scale-95 focus-visible:outline-2 focus-visible:outline-blue-500"
                          >
                            <Eye size={18} />
                          </button>
                        </td>

                      </tr>
                    );
                  })
                )}

              </tbody>
            </table>
          </div>

          {/* PAGINATION */}

          <div className="flex flex-col justify-between gap-3 border-t border-slate-200 bg-slate-50/60 px-5 py-4 sm:flex-row sm:items-center">

            <p className="text-sm text-slate-500">
              Hiển thị{" "}
              <span className="font-semibold text-slate-700">
                {warranties.length === 0
                  ? 0
                  : (safePage - 1) * PAGE_SIZE + 1}
                {" - "}
                {Math.min(safePage * PAGE_SIZE, warranties.length)}
              </span>{" "}
              trên{" "}
              <span className="font-semibold text-slate-700">
                {warranties.length}
              </span>{" "}
              bảo hành
            </p>

            <div className="flex items-center gap-2">

              <button
                type="button"
                disabled={safePage <= 1 || loading}
                onClick={() => setCurrentPage((page) => page - 1)}
                className="grid h-9 w-9 place-items-center rounded-lg border border-slate-200 text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronLeft size={17} />
              </button>

              <span className="min-w-20 text-center text-sm font-medium text-slate-600">
                Trang {safePage} / {totalPages}
              </span>

              <button
                type="button"
                disabled={safePage >= totalPages || loading}
                onClick={() => setCurrentPage((page) => page + 1)}
                className="grid h-9 w-9 place-items-center rounded-lg border border-slate-200 text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronRight size={17} />
              </button>

            </div>
          </div>

        </section>
      </div>

      {/* ================================================== */}
      {/* WARRANTY DETAIL MODAL */}
      {/* ================================================== */}

      {selectedWarranty && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setSelectedWarranty(null);
            }
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="warranty-detail-title"
            className="warranty-dialog-in w-full max-w-4xl overflow-hidden rounded-2xl border border-white/70 bg-white shadow-2xl"
          >

            {/* MODAL HEADER */}

            <div className="flex items-start justify-between border-b border-slate-200 bg-gradient-to-r from-white to-blue-50/70 px-6 py-5">
              <div>
                <h2
                  id="warranty-detail-title"
                  className="text-lg font-bold text-slate-800"
                >
                  Chi tiết bảo hành
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  Thông tin bảo hành sản phẩm và lịch sử yêu cầu liên quan.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setSelectedWarranty(null)}
                aria-label="Đóng cửa sổ"
                className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              >
                <X size={20} />
              </button>
            </div>

            {/* MODAL CONTENT */}

            <div className="max-h-[min(70vh,calc(100dvh-12rem))] space-y-6 overflow-y-auto overscroll-contain p-5 sm:p-6">

              {/* PRODUCT OVERVIEW */}

              <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:flex-row sm:items-center">

                <div className="grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-xl border border-slate-200 bg-white">
                  {selectedWarranty.warranty_product_image ? (
                    <img
                      src={
                        selectedWarranty.warranty_product_image
                            ? `/product/phone/${selectedWarranty.warranty_product_image}`
                            : "/images/no-image.png"
                        }
                      alt={selectedWarranty.warranty_product_name || "Sản phẩm"}
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <ImageIcon
                      size={30}
                      className="text-slate-300"
                    />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <h3 className="break-words text-base font-bold text-slate-800">
                    {selectedWarranty.warranty_product_name || "Chưa cập nhật tên sản phẩm"}
                  </h3>

                  <p className="mt-1 text-sm text-slate-500">
                    SKU: {selectedWarranty.warranty_sku}
                  </p>

                  <p className="mt-1 text-sm text-slate-500">
                    Mã bảo hành: {selectedWarranty.warranty_code}
                  </p>

                  <span
                    className={`mt-2 inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${getWarrantyStatusStyle(selectedWarranty.status?.warranty_status_code ?? "")}`}
                  >
                    {getWarrantyStatusLabel(
                      selectedWarranty.status?.warranty_status_code ?? "",
                    )}
                  </span>
                </div>

              </div>

              {/* WARRANTY INFORMATION */}

              <section>
                <h3 className="mb-4 border-b border-slate-100 pb-2 text-sm font-bold text-slate-700">
                  Thông tin bảo hành
                </h3>

                <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2">

                  <DetailRow
                    icon={<ShieldCheck size={18} />}
                    label="Mã bảo hành"
                    value={selectedWarranty.warranty_code}
                  />

                  <DetailRow
                    icon={<Hash size={18} />}
                    label="ID bảo hành"
                    value={String(selectedWarranty.warranty_id)}
                  />

                  <DetailRow
                    icon={<Package size={18} />}
                    label="Tên sản phẩm"
                    value={selectedWarranty.warranty_product_name || "Chưa cập nhật"}
                  />

                  <DetailRow
                    icon={<Barcode size={18} />}
                    label="SKU"
                    value={selectedWarranty.warranty_sku}
                  />

                  <DetailRow
                    icon={<Hash size={18} />}
                    label="Serial Number"
                    value={selectedWarranty.warranty_serial_number || "Chưa cập nhật"}
                  />

                  <DetailRow
                    icon={<Clock size={18} />}
                    label="Thời hạn bảo hành"
                    value={`${selectedWarranty.warranty_duration_months} tháng`}
                  />

                  <DetailRow
                    icon={<CalendarDays size={18} />}
                    label="Ngày bắt đầu"
                    value={formatDate(selectedWarranty.warranty_start_date)}
                  />

                  <DetailRow
                    icon={<CalendarDays size={18} />}
                    label="Ngày kết thúc"
                    value={formatDate(selectedWarranty.warranty_end_date)}
                  />

                  <DetailRow
                    icon={<ShoppingBag size={18} />}
                    label="Mã đơn hàng"
                    value={selectedWarranty.order_code}
                  />

                  <DetailRow
                    icon={<Hash size={18} />}
                    label="ID đơn hàng"
                    value={String(selectedWarranty.order_id)}
                  />

                  <DetailRow
                    icon={<Hash size={18} />}
                    label="ID chi tiết đơn hàng"
                    value={String(selectedWarranty.order_item_id)}
                  />

                  <DetailRow
                    icon={<UserRound size={18} />}
                    label="ID khách hàng"
                    value={String(selectedWarranty.user_id)}
                  />

                  <DetailRow
                    icon={<CalendarDays size={18} />}
                    label="Ngày tạo bảo hành"
                    value={formatDateTime(selectedWarranty.warranty_created_at)}
                  />

                  <DetailRow
                    icon={<Clock size={18} />}
                    label="Cập nhật lần cuối"
                    value={formatDateTime(selectedWarranty.warranty_updated_at)}
                  />

                </div>
              </section>

              {/* WARRANTY PERIOD INFORMATION */}

              <section>
                <h3 className="mb-4 border-b border-slate-100 pb-2 text-sm font-bold text-slate-700">
                  Tình trạng thời hạn bảo hành
                </h3>

                {(() => {
                  const remainingDays = getRemainingDays(
                    selectedWarranty.warranty_end_date,
                  );

                  const isActive =
                    selectedWarranty.status?.warranty_status_code === "ACTIVE";

                  return (
                    <div
                      className={`rounded-xl border p-4 ${
                        isActive
                          ? "border-emerald-200 bg-emerald-50/60"
                          : "border-rose-200 bg-rose-50/60"
                      }`}
                    >
                      <div className="flex items-start gap-3">

                        {isActive ? (
                          <ShieldCheck
                            size={22}
                            className="mt-0.5 shrink-0 text-emerald-600"
                          />
                        ) : (
                          <ShieldAlert
                            size={22}
                            className="mt-0.5 shrink-0 text-rose-600"
                          />
                        )}

                        <div>
                          <p
                            className={`text-sm font-bold ${
                              isActive
                                ? "text-emerald-800"
                                : "text-rose-800"
                            }`}
                          >
                            {isActive
                              ? "Bảo hành đang có hiệu lực"
                              : "Bảo hành đã hết hạn"}
                          </p>

                          <p
                            className={`mt-1 text-sm ${
                              isActive
                                ? "text-emerald-700"
                                : "text-rose-700"
                            }`}
                          >
                            {remainingDays === null
                              ? "Không xác định được thời hạn bảo hành."
                              : remainingDays > 0
                                ? `Còn ${remainingDays} ngày bảo hành theo ngày kết thúc.`
                                : remainingDays === 0
                                  ? "Ngày hôm nay là ngày kết thúc bảo hành."
                                  : `Đã qua ngày kết thúc bảo hành ${Math.abs(remainingDays)} ngày.`}
                          </p>
                        </div>

                      </div>
                    </div>
                  );
                })()}
              </section>

              {/* WARRANTY REQUEST HISTORY */}

              <section>
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-2">
                  <h3 className="flex items-center gap-2 text-sm font-bold text-slate-700">
                    <ClipboardList size={18} className="text-blue-600" />
                    Lịch sử yêu cầu bảo hành / sửa chữa
                  </h3>

                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">
                      {selectedWarranty.requests?.length ?? 0} yêu cầu
                    </span>

                    <button
                      type="button"
                      onClick={handleOpenCreateRequest}
                      disabled={selectedWarranty.status?.warranty_status_code !== "ACTIVE"}
                      className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white shadow-sm transition-all hover:bg-blue-700 hover:shadow-md active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <CirclePlus size={15} />
                      Thêm yêu cầu
                    </button>
  
                  </div>
                </div>

                {!selectedWarranty.requests ||
                selectedWarranty.requests.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center">

                    <FileText
                      size={20}
                      className="mx-auto text-slate-300"
                    />

                    <p className="mt-2 text-sm font-medium text-slate-600">
                      Chưa có yêu cầu bảo hành hoặc sửa chữa
                    </p>

                    <p className="mt-1 text-xs text-slate-400">
                      Các yêu cầu liên quan đến sản phẩm sẽ được hiển thị tại đây.
                    </p>

                  </div>
                ) : (
                  <div className="space-y-3">

                    {selectedWarranty.requests.map((request, index) => (
                      <div
                        key={request.warranty_request_id}
                        className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition-all hover:border-blue-200 hover:shadow-md"
                      >

                        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">

                          <div className="flex items-start gap-3">

                            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-600">
                              {request.type?.warranty_request_type_code === "REPAIR" ? (
                                <Wrench size={19} />
                              ) : (
                                <ShieldCheck size={19} />
                              )}
                            </div>

                            <div className="min-w-0">
                              <p className="break-all text-sm font-bold text-slate-800">
                                {request.warranty_request_code}
                              </p>

                              <p className="mt-1 text-xs text-slate-400">
                                Yêu cầu #{index + 1}
                              </p>

                              <div className="mt-2 flex flex-wrap gap-2">

                                <span
                                  className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${getRequestTypeStyle(request.type?.warranty_request_type_code ?? "")}`}
                                >
                                  {getRequestTypeLabel(
                                    request.type?.warranty_request_type_code ?? "",
                                  )}
                                </span>

                                <span
                                  className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${getRequestStatusStyle(request.status?.warranty_request_status_code ?? "")}`}
                                >
                                  {getRequestStatusLabel(
                                    request.status?.warranty_request_status_code ?? "",
                                  )}
                                </span>

                              </div>
                            </div>

                          </div>

                          <p className="shrink-0 text-xs text-slate-400">
                            {formatDateTime(request.warranty_request_created_at)}
                          </p>

                        </div>

                        {/* REQUEST DESCRIPTION */}

                        <div className="mt-4 rounded-lg bg-slate-50 p-3">
                          <p className="text-xs font-semibold text-slate-500">
                            Mô tả yêu cầu
                          </p>

                          <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-6 text-slate-700">
                            {request.warranty_request_description || "Không có mô tả"}
                          </p>
                        </div>

                        {/* REQUEST TIMELINE */}

                        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">

                          <div>
                            <p className="text-xs text-slate-400">
                              Ngày tiếp nhận
                            </p>

                            <p className="mt-1 text-sm font-medium text-slate-700">
                              {formatDateTime(request.warranty_request_received_at)}
                            </p>
                          </div>

                          <div>
                            <p className="text-xs text-slate-400">
                              Ngày hoàn thành
                            </p>

                            <p className="mt-1 text-sm font-medium text-slate-700">
                              {formatDateTime(request.warranty_request_completed_at)}
                            </p>
                          </div>

                        </div>

                        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
                          <p className="text-xs text-slate-400">
                            Cập nhật lần cuối: {formatDateTime(request.warranty_request_updated_at)}
                          </p>

                          {getAllowedRequestStatuses(request).length > 0 && (
                            <button
                              type="button"
                              onClick={() => handleOpenUpdateRequest(request)}
                              className="inline-flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 transition-all hover:border-blue-300 hover:bg-blue-100 active:scale-[0.98]"
                            >
                              <RefreshCw size={15} />
                              Cập nhật trạng thái
                            </button>
                          )}
                        </div>

                      </div>
                    ))}

                  </div>
                )}
              </section>

            </div>

            {/* MODAL FOOTER */}

            <div className="flex justify-end border-t border-slate-100 bg-slate-50 px-6 py-4">
              <button
                type="button"
                onClick={() => setSelectedWarranty(null)}
                className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-all hover:bg-blue-700 hover:shadow-md active:scale-[0.98]"
              >
                Đóng
              </button>
            </div>

          </section>
        </div>
      )}

      {/* ================================================== */}
      {/* CREATE WARRANTY REQUEST MODAL */}
      {/* ================================================== */}
      {showCreateRequestModal && selectedWarranty && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              handleCloseCreateRequest();
            }
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-warranty-request-title"
            className="warranty-dialog-in w-full max-w-xl overflow-hidden rounded-2xl border border-white/70 bg-white shadow-2xl"
          >
            {/* HEADER */}
            <div className="flex items-start justify-between border-b border-slate-200 bg-gradient-to-r from-white to-blue-50/70 px-6 py-5">
              <div>
                <div className="mb-2 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                  <FileText size={20} />
                </div>

                <h2
                  id="create-warranty-request-title"
                  className="text-lg font-bold text-slate-800"
                >
                  Tạo yêu cầu bảo hành / sửa chữa
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  Nhập thông tin yêu cầu cho sản phẩm đang được bảo hành.
                </p>
              </div>

              <button
                type="button"
                onClick={handleCloseCreateRequest}
                aria-label="Đóng cửa sổ"
                className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleCreateRequestSubmit}>
              <div className="max-h-[min(65vh,calc(100dvh-14rem))] space-y-5 overflow-y-auto overscroll-contain p-5 sm:p-6">

                {/* WARRANTY SUMMARY */}
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <p className="mb-3 text-xs font-bold uppercase tracking-wide text-slate-500">
                    Thông tin phiếu bảo hành
                  </p>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <p className="text-xs text-slate-400">Mã bảo hành</p>
                      <p className="mt-1 break-all text-sm font-semibold text-slate-800">
                        {selectedWarranty.warranty_code}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-slate-400">Sản phẩm</p>
                      <p className="mt-1 text-sm font-semibold text-slate-800">
                        {selectedWarranty.warranty_product_name || "Chưa cập nhật"}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-slate-400">SKU</p>
                      <p className="mt-1 break-all text-sm font-medium text-slate-700">
                        {selectedWarranty.warranty_sku}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-slate-400">Serial Number</p>
                      <p className="mt-1 break-all text-sm font-medium text-slate-700">
                        {selectedWarranty.warranty_serial_number || "—"}
                      </p>
                    </div>
                  </div>
                </div>

                {/* REQUEST TYPE */}
                <div>
                  <label
                    htmlFor="warranty-request-type"
                    className="mb-2 block text-sm font-semibold text-slate-700"
                  >
                    Loại yêu cầu <span className="text-rose-500">*</span>
                  </label>

                  <select
                    id="warranty-request-type"
                    value={requestType}
                    onChange={(event) =>
                      setRequestType(event.target.value as "WARRANTY" | "REPAIR")
                    }
                    className={`${INPUT_CLASS} px-3`}
                  >
                    <option value="WARRANTY">
                      Bảo hành sản phẩm
                    </option>

                    <option value="REPAIR">
                      Sửa chữa sản phẩm
                    </option>
                  </select>
                </div>

                {/* REQUEST DESCRIPTION */}
                <div>
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <label
                      htmlFor="warranty-request-description"
                      className="block text-sm font-semibold text-slate-700"
                    >
                      Mô tả tình trạng sản phẩm{" "}
                      <span className="text-rose-500">*</span>
                    </label>

                    <span className="text-xs text-slate-400">
                      {requestDescription.length}/500
                    </span>
                  </div>

                  <textarea
                    id="warranty-request-description"
                    value={requestDescription}
                    onChange={(event) => {
                      setRequestDescription(event.target.value);

                      if (requestFormError) {
                        setRequestFormError("");
                      }
                    }}
                    rows={4}
                    maxLength={500}
                    placeholder="Mô tả lỗi sản phẩm, tình trạng hiện tại hoặc vấn đề khách hàng phản ánh..."
                    className={`${INPUT_CLASS.replace("h-12 ", "")} min-h-[120px] resize-y px-3 py-3 leading-6`}
                  />

                  <p className="mt-1.5 text-xs text-slate-400">
                    Vui lòng mô tả rõ tình trạng để thuận tiện cho quá trình kiểm tra và xử lý.
                  </p>
                </div>

                {/* ERROR MESSAGE */}
                {requestFormError && (
                  <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                    <AlertCircle size={18} className="mt-0.5 shrink-0" />
                    <p>{requestFormError}</p>
                  </div>
                )}
              </div>

              {/* FOOTER */}
              <div className="flex flex-col-reverse gap-2 border-t border-slate-100 bg-slate-50 px-6 py-4 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={handleCloseCreateRequest}
                  className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-100"
                >
                  Hủy
                </button>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-all hover:bg-blue-700 hover:shadow-md active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isSubmitting ? (
                    <>
                      <LoaderCircle size={16} className="animate-spin" />
                      Đang tạo...
                    </>
                  ) : (
                    <>
                      <CirclePlus size={16} />
                      Tạo yêu cầu
                    </>
                  )}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {/* ================================================== */}
      {/* UPDATE WARRANTY REQUEST STATUS MODAL */}
      {/* ================================================== */}
      {selectedRequest && selectedWarranty && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) handleCloseUpdateRequest();
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="update-warranty-request-title"
            className="warranty-dialog-in w-full max-w-xl overflow-hidden rounded-2xl border border-white/70 bg-white shadow-2xl"
          >
            <div className="flex items-start justify-between border-b border-slate-200 bg-gradient-to-r from-white to-blue-50/70 px-6 py-5">
              <div>
                <div className="mb-2 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                  <RefreshCw size={20} />
                </div>
                <h2 id="update-warranty-request-title" className="text-lg font-bold text-slate-800">
                  Cập nhật trạng thái yêu cầu bảo hành
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Chọn trạng thái tiếp theo của yêu cầu bảo hành / sửa chữa.
                </p>
              </div>
              <button
                type="button"
                onClick={handleCloseUpdateRequest}
                disabled={isUpdatingRequest}
                aria-label="Đóng cửa sổ cập nhật trạng thái"
                className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleUpdateRequestSubmit}>
              <div className="max-h-[min(60vh,calc(100dvh-14rem))] space-y-5 overflow-y-auto overscroll-contain p-5 sm:p-6">
                <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div>
                    <p className="text-xs text-slate-500">Mã yêu cầu</p>
                    <p className="mt-1 break-all text-sm font-semibold text-slate-800">
                      {selectedRequest.warranty_request_code}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Sản phẩm</p>
                    <p className="mt-1 break-words text-sm font-medium text-slate-700">
                      {selectedWarranty.warranty_product_name || "Chưa cập nhật"}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Trạng thái hiện tại</p>
                    <span className={`mt-1 inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${getRequestStatusStyle(selectedRequest.status?.warranty_request_status_code ?? "")}`}>
                      {getRequestStatusLabel(selectedRequest.status?.warranty_request_status_code ?? "")}
                    </span>
                  </div>
                </div>

                <div>
                  <label htmlFor="new-warranty-request-status" className="mb-2 block text-sm font-semibold text-slate-700">
                    Trạng thái mới <span className="text-rose-500">*</span>
                  </label>
                  <select
                    id="new-warranty-request-status"
                    value={newRequestStatus}
                    disabled={isUpdatingRequest}
                    onChange={(event) => {
                      setNewRequestStatus(event.target.value as RequestStatusCode | "");
                      setUpdateRequestError("");
                    }}
                    className={`${INPUT_CLASS} px-3`}
                    required
                  >
                    <option value="">-- Chọn trạng thái --</option>
                    {getAllowedRequestStatuses(selectedRequest).map((status) => (
                      <option key={status} value={status}>
                        {getRequestStatusLabel(status)}
                      </option>
                    ))}
                  </select>
                  <p className="mt-1.5 text-xs text-slate-400">
                    Chỉ hiển thị các trạng thái được phép chuyển tiếp.
                  </p>
                </div>

                {(newRequestStatus === "COMPLETED" || newRequestStatus === "REJECTED") && (
                  <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                    <AlertCircle size={18} className="mt-0.5 shrink-0" />
                    <p>
                      {newRequestStatus === "COMPLETED"
                        ? "Yêu cầu sẽ được hoàn thành và hệ thống tự ghi nhận ngày hoàn thành."
                        : "Yêu cầu sẽ bị từ chối."}{" "}
                      Sau khi cập nhật, không thể chuyển sang trạng thái khác.
                    </p>
                  </div>
                )}

                {updateRequestError && (
                  <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
                    <AlertCircle size={18} className="mt-0.5 shrink-0" />
                    <p>{updateRequestError}</p>
                  </div>
                )}
              </div>

              <div className="flex flex-col-reverse gap-2 border-t border-slate-100 bg-slate-50 px-6 py-4 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={handleCloseUpdateRequest}
                  disabled={isUpdatingRequest}
                  className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 disabled:opacity-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isUpdatingRequest || !newRequestStatus}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-all hover:bg-blue-700 hover:shadow-md active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isUpdatingRequest ? (
                    <>
                      <LoaderCircle size={16} className="animate-spin" />
                      Đang cập nhật...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 size={16} />
                      Xác nhận cập nhật
                    </>
                  )}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  );
}

// ======================================================
// DETAIL ROW COMPONENT
// ======================================================

function DetailRow({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="flex min-w-0 items-start gap-3 rounded-xl border border-slate-100 bg-slate-50/60 p-3 transition-colors hover:border-blue-200 hover:bg-blue-50/40">

      <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white text-blue-600 shadow-sm">
        {icon}
      </div>

      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-slate-500">
          {label}
        </p>

        <p className="mt-1 break-words text-sm font-semibold text-slate-800">
          {value || "—"}
        </p>
      </div>

    </div>
  );
}

// ======================================================
// STAT CARD COMPONENT
// ======================================================

function StatCard({
  title,
  value,
  description,
  icon,
  color,
  loading,
}: {
  title: string;
  value: number;
  description: string;
  icon: React.ReactNode;
  color: "blue" | "emerald" | "rose";
  loading: boolean;
}) {
  const styles = {
    blue: {
      icon: "bg-blue-50 text-blue-600",
      value: "text-slate-800",
    },
    emerald: {
      icon: "bg-emerald-50 text-emerald-600",
      value: "text-emerald-600",
    },
    rose: {
      icon: "bg-rose-50 text-rose-600",
      value: "text-rose-600",
    },
  };

  return (
    <div className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-all duration-200 hover:border-blue-200 hover:shadow-md motion-safe:hover:-translate-y-0.5">

      <div className="flex items-center justify-between gap-3">

        <div>
          <p className="text-sm font-medium text-slate-500">
            {title}
          </p>

          {loading ? (
            <LoaderCircle
              size={24}
              className="mt-3 animate-spin text-slate-400"
            />
          ) : (
            <p className={`mt-2 text-3xl font-bold ${styles[color].value}`}>
              {value}
            </p>
          )}
        </div>

        <div
          className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl transition-transform duration-200 motion-safe:group-hover:scale-110 ${styles[color].icon}`}
        >
          {icon}
        </div>

      </div>

      <p className="mt-3 text-xs text-slate-400">
        {description}
      </p>

    </div>
  );
}


function TableHeading({ icon, children, center = false }: { icon: React.ReactNode; children: React.ReactNode; center?: boolean }) {
  return (
    <th scope="col" className={`border-b-2 border-b-blue-200 border-r border-r-blue-100 px-3 py-3.5 last:border-r-0 ${center ? "text-center" : "text-left"}`}>
      <div className={`flex items-center gap-2 ${center ? "justify-center" : ""}`}>
        <span aria-hidden="true" className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-blue-100 bg-white text-blue-600 shadow-sm">{icon}</span>
        <span className="text-[13px] font-semibold leading-5 text-slate-700">{children}</span>
      </div>
    </th>
  );
}

function WarrantyToast({ data, onClose }: { data: ToastData; onClose: (id: number) => void }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => setVisible(true));
    const timer = window.setTimeout(() => onClose(data.id), TOAST_DURATION);
    return () => { window.cancelAnimationFrame(frame); window.clearTimeout(timer); };
  }, [data.id, onClose]);
  const styles = {
    success: { title: "Thành công", icon: CheckCircle2, iconClass: "bg-emerald-50 text-emerald-600", ring: "text-emerald-500" },
    error: { title: "Thất bại", icon: AlertCircle, iconClass: "bg-rose-50 text-rose-600", ring: "text-rose-500" },
    info: { title: "Thông báo", icon: Info, iconClass: "bg-blue-50 text-blue-600", ring: "text-blue-500" },
  } as const;
  const style = styles[data.type];
  const Icon = style.icon;
  return createPortal(
    <div className="pointer-events-none fixed right-3 top-4 z-[9999] w-[calc(100%_-_1.5rem)] max-w-[390px] sm:right-6 sm:top-6">
      <div role={data.type === "error" ? "alert" : "status"} aria-atomic="true" className={`pointer-events-auto flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xl shadow-slate-900/10 transition-all duration-200 motion-reduce:transition-none ${visible ? "translate-x-0 opacity-100" : "translate-x-3 opacity-0"}`}>
        <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${style.iconClass}`}><Icon size={21} /></div>
        <div className="min-w-0 flex-1 py-0.5">
          <p className="text-sm font-semibold text-slate-900">{style.title}</p>
          <p className="mt-1 max-h-32 overflow-y-auto break-words text-sm leading-5 text-slate-600">{data.message}</p>
        </div>
        <button type="button" aria-label="Đóng thông báo" title="Đóng thông báo" onClick={() => onClose(data.id)} className="relative grid h-8 w-8 shrink-0 place-items-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-blue-500">
          <svg aria-hidden="true" viewBox="0 0 32 32" className={`pointer-events-none absolute inset-0 h-8 w-8 -rotate-90 ${style.ring}`}>
            <circle cx="16" cy="16" r="13" fill="none" stroke="currentColor" strokeWidth="2" opacity=".15" />
            <circle cx="16" cy="16" r="13" pathLength="100" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeDasharray="100 100" style={{ animation: `warranty-toast-countdown ${TOAST_DURATION}ms linear forwards` }} />
          </svg>
          <X size={15} />
        </button>
      </div>
    </div>, document.body,
  );
}
