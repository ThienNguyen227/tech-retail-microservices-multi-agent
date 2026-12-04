"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Check,
  Info,
  ChevronDown,
  Power,
  Settings2,
  Search,
  Users,
  UserCheck,
  UserX,
  ChevronLeft,
  ChevronRight,
  Eye,
  RefreshCw,
  LoaderCircle,
  X,
  CalendarDays,
  Clock,
  UserRound,
  MapPin,
  MapPinned,
  CheckCircle2,
  Hash,
  VenusAndMars,
  AlertCircle,
  Pencil,
  Save,
} from "lucide-react";
import axios from "axios";
import { adminCustomerService } from "@/lib/axios/services/admin-services/customer_service";

interface CustomerAddress {
  customer_address_id: string;
  customer_address_customer_id: string;
  customer_address_line: string;
  customer_address_ward: string | null;
  customer_address_province: string | null;
  customer_address_default: boolean;
  customer_address_created_at: string;
  customer_address_updated_at: string;
}

interface Customer {
  customer_id: string;
  customer_user_id: string;
  customer_code: string;
  customer_full_name: string | null;
  customer_date_of_birth: string | null;
  customer_gender: string | null;
  customer_status: string;
  customer_created_at: string;
  customer_updated_at: string;
  addresses: CustomerAddress[];
}

interface UpdateCustomerListDto {
  customer_code?: string;
  customer_full_name?: string;
  customer_date_of_birth?: string;
  customer_gender?: string;
  customer_status?: "ACTIVE" | "INACTIVE" | "BLOCKED";
}

const PAGE_SIZE = 8;
const TOAST_DURATION = 5000;
type ToastType = "success" | "error" | "info";
type ToastData = { id: number; type: ToastType; message: string };

const INPUT_CLASS = "h-12 w-full min-w-0 rounded-xl border border-slate-300 bg-slate-50/70 px-4 text-sm text-slate-900 shadow-sm outline-none transition-all duration-200 placeholder:text-slate-400 hover:border-blue-400 hover:bg-white focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-500/10 disabled:cursor-not-allowed disabled:opacity-60";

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

function getStatusStyle(status: string) {
  switch (status) {
    case "ACTIVE":
      return "bg-emerald-50 text-emerald-700";
    case "INACTIVE":
      return "bg-amber-50 text-amber-700";
    case "BLOCKED":
      return "bg-rose-50 text-rose-700";
    default:
      return "bg-slate-100 text-slate-600";
  }
}

function getStatusLabel(status: string) {
  switch (status) {
    case "ACTIVE":
      return "Đang hoạt động";
    case "INACTIVE":
      return "Không hoạt động";
    case "BLOCKED":
      return "Đã khóa";
    default:
      return status || "Không xác định";
  }
}

function getGenderLabel(gender: string | null) {
  switch (gender) {
    case "MALE":
      return "Nam";
    case "FEMALE":
      return "Nữ";
    case "OTHER":
      return "Khác";
    default:
      return "—";
  }
}

function getAddressText(address: CustomerAddress) {
  return [
    address.customer_address_line,
    address.customer_address_ward,
    address.customer_address_province,
  ]
    .filter((part) => Boolean(part?.trim()))
    .join(", ");
}

function getInitial(name: string | null) {
  return name?.trim().charAt(0).toUpperCase() || "K";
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

export default function ManageCustomerPage() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [statsCustomers, setStatsCustomers] = useState<Customer[]>([]);
  const [keyword, setKeyword] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [loading, setLoading] = useState(true);
  const [statsLoading, setStatsLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState<ToastData | null>(null);
  const toastId = useRef(0);
  const notify = useCallback((type: ToastType, message: string) => {
    setToast({ id: ++toastId.current, type, message });
  }, []);
  const dismissToast = useCallback((id: number) => {
    setToast((previous) => previous?.id === id ? null : previous);
  }, []);
  const [statsError, setStatsError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  // 2. (PATCH) CUSTOMER-LIST
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [editForm, setEditForm] = useState<UpdateCustomerListDto>({
    customer_code: "",
    customer_full_name: "",
    customer_date_of_birth: "",
    customer_gender: "MALE",
    customer_status: "ACTIVE",
  });

  const [saving, setSaving] = useState(false);

  function handleOpenEditModal(customer: Customer) {
    setEditingCustomer(customer);

    setEditForm({
      customer_code: customer.customer_code,
      customer_full_name: customer.customer_full_name ?? "",
      customer_date_of_birth: customer.customer_date_of_birth?.slice(0, 10) ?? "",
      customer_gender: customer.customer_gender ?? "MALE",
      customer_status: customer.customer_status as | "ACTIVE" | "INACTIVE" | "BLOCKED",
    });

  }

  async function handleUpdateCustomer(
    event: React.FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    if (!editingCustomer || saving) return;

    const invalid = event.currentTarget.querySelector<HTMLInputElement | HTMLSelectElement>("input:invalid, select:invalid");
    if (invalid) {
      const label = invalid.dataset.label || "thông tin khách hàng";
      const message = invalid.validity.rangeOverflow
        ? "Ngày sinh không được lớn hơn ngày hiện tại."
        : invalid.validity.valueMissing
          ? `Vui lòng nhập hoặc chọn ${label}.`
          : `Vui lòng kiểm tra ${label}.`;
      invalid.focus();
      notify("error", message);
      return;
    }

    const customerCode = editForm.customer_code?.trim() ?? "";
    const customerName = editForm.customer_full_name?.trim() ?? "";

    if (!customerCode || !customerName) {
      notify("error", "Mã khách hàng và họ tên không được để trống.");
      return;
    }

    if (!editForm.customer_date_of_birth) {
      notify("error", "Vui lòng chọn ngày sinh.");
      return;
    }

    if (!editForm.customer_gender) {
      notify("error", "Vui lòng chọn giới tính.");
      return;
    }

    setSaving(true);

    try {
      await adminCustomerService.updateCustomer(
        editingCustomer.customer_id,
        {
          ...editForm,
          customer_code: customerCode,
          customer_full_name: customerName,
        },
      );
      notify("success", "Cập nhật thông tin khách hàng thành công!");
      setEditingCustomer(null);
      setRefreshKey((key) => key + 1);
    } catch (err: unknown) {
      notify("error", extractErrorMessage(err, "Không thể cập nhật thông tin khách hàng."));
    } finally {
      setSaving(false);
    }
  }

  // Lấy dữ liệu tổng để thống kê
  useEffect(() => {
    let cancelled = false;

    async function loadStatistics() {
      setStatsLoading(true);
      setStatsError("");

      try {
        const data: Customer[] =
          await adminCustomerService.getCustomerList();

        if (!cancelled) {
          setStatsCustomers(Array.isArray(data) ? data : []);
        }
      } catch (err: unknown) {
        if (!cancelled) {
          const message = extractErrorMessage(err, "Không thể tải dữ liệu thống kê khách hàng.");
          setStatsError(message);
          notify("error", message);
          console.error("Get customer statistics error:", err);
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
  }, [refreshKey, notify]);

  // Tìm kiếm và lọc khách hàng bằng API backend
  useEffect(() => {
    let cancelled = false;

    const timer = setTimeout(async () => {
      setLoading(true);
      setError("");

      try {
        const params: {
          search?: string;
          status?: string;
        } = {};

        if (keyword.trim()) {
          params.search = keyword.trim();
        }

        if (statusFilter !== "ALL") {
          params.status = statusFilter;
        }

        const data: Customer[] =
          await adminCustomerService.getCustomerList(params);

        if (!cancelled) {
          setCustomers(Array.isArray(data) ? data : []);
          setCurrentPage(1);
        }
      } catch (err: unknown) {
        if (!cancelled) {
          setCustomers([]);
          const message = extractErrorMessage(err, "Không thể tải danh sách khách hàng.");
          setError(message);
          notify("error", message);

          console.error("Get customer list error:", err);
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
  }, [keyword, statusFilter, refreshKey, notify]);

  // Đóng modal bằng phím Escape
  useEffect(() => {
    if (!selectedCustomer) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setSelectedCustomer(null);
      }
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [selectedCustomer]);

  const totalPages = Math.max(
    1,
    Math.ceil(customers.length / PAGE_SIZE),
  );

  const safePage = Math.min(currentPage, totalPages);

  const paginatedCustomers = customers.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  );

  const activeCount = statsCustomers.filter(
    (customer) => customer.customer_status === "ACTIVE",
  ).length;

  const inactiveCount = statsCustomers.filter(
    (customer) => customer.customer_status !== "ACTIVE",
  ).length;

  const resetFilters = useCallback(() => {
    setKeyword("");
    setStatusFilter("ALL");
    setCurrentPage(1);
  }, []);

  function retryLoad() {
    setRefreshKey((key) => key + 1);
  }

  return (
    <>
      <style>{`
        @keyframes customer-page-in { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes customer-dialog-in { from { opacity: 0; transform: translateY(8px) scale(.98); } to { opacity: 1; transform: translateY(0) scale(1); } }
        @keyframes customer-toast-countdown { from { stroke-dashoffset: 0; } to { stroke-dashoffset: 100; } }
        @media (prefers-reduced-motion: no-preference) {
          .customer-page-in { animation: customer-page-in .35s ease-out both; }
          .customer-dialog-in { animation: customer-dialog-in .2s ease-out both; }
        }
      `}</style>
      {toast && <Toast key={toast.id} data={toast} onClose={dismissToast} />}
      <div className="min-h-full space-y-6 customer-page-in">
        {/* Tiêu đề trang */}
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-2 text-sm text-slate-500">
              <span>Quản trị hệ thống</span>
              <ChevronRight size={14} />
              <span className="font-medium text-blue-600">
                Quản lý khách hàng
              </span>
            </div>

            <h1 className="mt-3 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
              Quản lý khách hàng
            </h1>

            <p className="mt-1 text-sm text-slate-500">
              Theo dõi thông tin khách hàng và địa chỉ giao hàng trong hệ thống.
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
            <RefreshCw size={16} className="transition-transform duration-500 group-hover:rotate-180 motion-reduce:transform-none" />
            Đặt lại bộ lọc
          </button>
        </div>

        {/* Thống kê */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <StatCard
            title="Tổng khách hàng"
            value={statsCustomers.length}
            description="Tổng số khách hàng trong hệ thống"
            icon={<Users size={23} />}
            color="blue"
            loading={statsLoading}
          />

          <StatCard
            title="Đang hoạt động"
            value={activeCount}
            description="Khách hàng có trạng thái ACTIVE"
            icon={<UserCheck size={23} />}
            color="emerald"
            loading={statsLoading}
          />

          <StatCard
            title="Không hoạt động"
            value={inactiveCount}
            description="Khách hàng không có trạng thái ACTIVE"
            icon={<UserX size={23} />}
            color="rose"
            loading={statsLoading}
          />
        </div>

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

        {/* Danh sách khách hàng */}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-200 bg-gradient-to-r from-white to-slate-50 p-5">
            <div className="flex flex-col gap-5">
              <div>
                <h2 className="text-base font-bold text-slate-800">
                  Danh sách khách hàng
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Tìm kiếm, lọc và xem thông tin chi tiết khách hàng.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                <div className="group relative">
                  <Search
                    size={18}
                    className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 transition-colors group-focus-within:text-blue-600"
                  />
                  <input
                    value={keyword}
                    onChange={(event) => setKeyword(event.target.value)}
                    placeholder="Mã khách hàng hoặc họ tên..."
                    aria-label="Tìm kiếm khách hàng"
                    className={`${INPUT_CLASS} pl-11 pr-10`}
                  />
                  {keyword && <button type="button" aria-label="Xóa từ khóa" onClick={() => setKeyword("")} className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-200 hover:text-slate-700"><X size={16} /></button>}
                </div>

                <div className="group relative">
                <Power size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 group-focus-within:text-blue-600" />
                <select
                  aria-label="Lọc theo trạng thái"
                  value={statusFilter}
                  onChange={(event) => setStatusFilter(event.target.value)}
                  className={`${INPUT_CLASS} appearance-none pl-11 pr-10`}
                >
                  <option value="ALL">Tất cả trạng thái</option>
                  <option value="ACTIVE">Đang hoạt động</option>
                  <option value="INACTIVE">Không hoạt động</option>
                  <option value="BLOCKED">Đã khóa</option>
                </select>
                <ChevronDown size={16} className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-slate-500 group-focus-within:text-blue-600" />
                </div>
              </div>
            </div>
          </div>

          {/* Bảng khách hàng */}
          <div className="overflow-x-auto overscroll-x-contain [scrollbar-color:#cbd5e1_transparent]">
            <table className="w-full min-w-[1200px] table-fixed border-separate border-spacing-0 text-left">
              <colgroup>
                <col className="w-[22%]" />
                <col className="w-[10%]" />
                <col className="w-[11%]" />
                <col className="w-[21%]" />
                <col className="w-[13%]" />
                <col className="w-[13%]" />
                <col className="w-[10%]" />
              </colgroup>
              <thead className="bg-blue-50">
                <tr>
                  <TableHeading icon={<UserRound size={16} />}>Khách hàng</TableHeading>
                  <TableHeading icon={<VenusAndMars size={16} />}>Giới tính</TableHeading>
                  <TableHeading icon={<CalendarDays size={16} />}>Ngày sinh</TableHeading>
                  <TableHeading icon={<MapPin size={16} />}>Địa chỉ</TableHeading>
                  <TableHeading icon={<Clock size={16} />}>Ngày tạo</TableHeading>
                  <TableHeading icon={<Power size={16} />}>Trạng thái</TableHeading>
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
                        Đang tải danh sách khách hàng...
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
                ) : paginatedCustomers.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-16 text-center">
                      <Search
                        size={26}
                        className="mx-auto text-slate-400"
                      />
                      <p className="mt-3 font-semibold text-slate-700">
                        Không tìm thấy khách hàng
                      </p>
                      <p className="mt-1 text-sm text-slate-500">
                        Thử thay đổi từ khóa hoặc điều kiện lọc.
                      </p>
                    </td>
                  </tr>
                ) : (
                  paginatedCustomers.map((customer) => {
                    const defaultAddress =
                      customer.addresses?.find(
                        (address) => address.customer_address_default,
                      ) ?? customer.addresses?.[0];

                    return (
                      <tr
                        key={customer.customer_id}
                        className="group bg-white transition-colors duration-200 even:bg-slate-50/60 hover:bg-blue-50/80"
                      >
                        <td className="px-3 py-4 pl-5 align-middle">
                          <div className="flex items-center gap-3">
                            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-blue-100 bg-blue-50 text-sm font-semibold text-blue-700 transition-colors group-hover:bg-blue-100">
                              {getInitial(customer.customer_full_name)}
                            </div>

                            <div className="min-w-0">
                              <p className="break-words font-semibold text-slate-800">
                                {customer.customer_full_name || "Chưa cập nhật"}
                              </p>
                              <p className="mt-1 break-words text-sm text-slate-500">
                                {customer.customer_code}
                              </p>
                              <p className="mt-1 break-all text-xs text-slate-400">
                                ID: {customer.customer_id}
                              </p>
                            </div>
                          </div>
                        </td>

                        <td className="px-3 py-4 align-middle text-sm text-slate-600">
                          {getGenderLabel(customer.customer_gender)}
                        </td>

                        <td className="px-3 py-4 align-middle text-sm tabular-nums text-slate-600">
                          {formatDate(customer.customer_date_of_birth)}
                        </td>

                        <td className="px-3 py-4 align-middle">
                          {defaultAddress ? (
                            <div className="flex items-start gap-2">
                              <MapPin
                                size={16}
                                className="mt-0.5 shrink-0 text-slate-400"
                              />
                              <div className="min-w-0">
                                <p className="line-clamp-2 text-sm text-slate-600">
                                  {getAddressText(defaultAddress) || "Chưa cập nhật"}
                                </p>
                                <p className="mt-1 break-all text-xs text-slate-400">
                                  {customer.addresses.length} địa chỉ
                                </p>
                              </div>
                            </div>
                          ) : (
                            <span className="text-sm text-slate-400">
                              Chưa có địa chỉ
                            </span>
                          )}
                        </td>

                        <td className="px-3 py-4 align-middle text-sm tabular-nums text-slate-600">
                          {formatDateTime(customer.customer_created_at)}
                        </td>

                        <td className="px-3 py-4 align-middle">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${getStatusStyle(customer.customer_status)}`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                customer.customer_status === "ACTIVE"
                                  ? "bg-emerald-500"
                                  : customer.customer_status === "INACTIVE"
                                    ? "bg-amber-500"
                                    : customer.customer_status === "BLOCKED"
                                      ? "bg-rose-500"
                                      : "bg-slate-400"
                              }`}
                            />
                            {getStatusLabel(customer.customer_status)}
                          </span>
                        </td>
                        <td className="px-3 py-4 align-middle">
  <div className="flex items-center justify-center gap-1.5">
    <button
      type="button"
      title="Chỉnh sửa khách hàng"
      aria-label={`Chỉnh sửa ${customer.customer_full_name || customer.customer_code}`}
      onClick={() => handleOpenEditModal(customer)}
      className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-amber-100 bg-amber-50/60 text-amber-600 transition-all hover:border-amber-200 hover:bg-amber-100 active:scale-95"
    >
      <Pencil size={18} />
    </button>

    <button
      type="button"
      title="Xem chi tiết khách hàng"
      aria-label={`Xem chi tiết ${customer.customer_full_name || customer.customer_code}`}
      onClick={() => setSelectedCustomer(customer)}
      className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-blue-100 bg-blue-50/60 text-blue-600 transition-all hover:border-blue-200 hover:bg-blue-100 active:scale-95"
    >
      <Eye size={18} />
    </button>
  </div>
</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Phân trang */}
          <div className="flex flex-col justify-between gap-3 border-t border-slate-200 bg-slate-50/60 px-5 py-4 sm:flex-row sm:items-center">
            <p className="text-sm text-slate-500">
              Hiển thị{" "}
              <span className="font-semibold text-slate-700">
                {customers.length === 0
                  ? 0
                  : (safePage - 1) * PAGE_SIZE + 1}
                {" - "}
                {Math.min(safePage * PAGE_SIZE, customers.length)}
              </span>{" "}
              trên{" "}
              <span className="font-semibold text-slate-700">
                {customers.length}
              </span>{" "}
              khách hàng
            </p>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1 || loading}
                onClick={() => setCurrentPage((page) => page - 1)}
                className="grid h-9 w-9 place-items-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-600 disabled:cursor-not-allowed disabled:opacity-40"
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
                className="grid h-9 w-9 place-items-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-600 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronRight size={17} />
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Modal chi tiết khách hàng */}
      {selectedCustomer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setSelectedCustomer(null);
            }
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="customer-detail-title"
            className="customer-dialog-in flex max-h-[calc(100dvh-2rem)] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/70 bg-white shadow-2xl"
          >
            {/* Header */}
            <div className="flex shrink-0 items-start justify-between border-b border-slate-200 bg-gradient-to-r from-white to-blue-50/60 px-6 py-5">
              <div>
                <h2
                  id="customer-detail-title"
                  className="text-lg font-bold text-slate-800"
                >
                  Chi tiết khách hàng
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Thông tin cá nhân và địa chỉ khách hàng.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setSelectedCustomer(null)}
                aria-label="Đóng cửa sổ"
                className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              >
                <X size={20} />
              </button>
            </div>

            {/* Nội dung */}
            <div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-6">
              {/* Thông tin tổng quan */}
              <div className="flex items-center gap-4">
                <div className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-blue-50 text-2xl font-bold text-blue-600">
                  {getInitial(selectedCustomer.customer_full_name)}
                </div>

                <div className="min-w-0 flex-1">
                  <h3 className="break-words text-lg font-bold text-slate-800">
                    {selectedCustomer.customer_full_name || "Chưa cập nhật họ tên"}
                  </h3>

                  <p className="mt-1 text-sm text-slate-500">
                    Mã khách hàng: {selectedCustomer.customer_code}
                  </p>

                  <span
                    className={`mt-2 inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${getStatusStyle(selectedCustomer.customer_status)}`}
                  >
                    {getStatusLabel(selectedCustomer.customer_status)}
                  </span>
                </div>
              </div>

              {/* Thông tin cá nhân */}
              <section>
                <h3 className="mb-4 border-b border-slate-100 pb-2 text-sm font-bold text-slate-700">
                  Thông tin cá nhân
                </h3>

                <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2">
                  <DetailRow
                    icon={<UserRound size={18} />}
                    label="Họ và tên"
                    value={selectedCustomer.customer_full_name || "Chưa cập nhật"}
                  />

                  <DetailRow
                    icon={<Hash size={18} />}
                    label="Mã khách hàng"
                    value={selectedCustomer.customer_code}
                  />

                  <DetailRow
                    icon={<UserRound size={18} />}
                    label="ID khách hàng"
                    value={selectedCustomer.customer_id}
                  />

                  <DetailRow
                    icon={<Hash size={18} />}
                    label="ID tài khoản người dùng"
                    value={selectedCustomer.customer_user_id}
                  />

                  <DetailRow
                    icon={<VenusAndMars size={18} />}
                    label="Giới tính"
                    value={getGenderLabel(selectedCustomer.customer_gender)}
                  />

                  <DetailRow
                    icon={<CalendarDays size={18} />}
                    label="Ngày sinh"
                    value={formatDate(selectedCustomer.customer_date_of_birth)}
                  />

                  <DetailRow
                    icon={<CalendarDays size={18} />}
                    label="Ngày tạo hồ sơ"
                    value={formatDateTime(selectedCustomer.customer_created_at)}
                  />

                  <DetailRow
                    icon={<Clock size={18} />}
                    label="Cập nhật lần cuối"
                    value={formatDateTime(selectedCustomer.customer_updated_at)}
                  />
                </div>
              </section>

              {/* Danh sách địa chỉ */}
              <section>
                <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-2">
                  <h3 className="flex items-center gap-2 text-sm font-bold text-slate-700">
                    <MapPinned size={18} className="text-blue-600" />
                    Địa chỉ khách hàng
                  </h3>

                  <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">
                    {selectedCustomer.addresses?.length ?? 0} địa chỉ
                  </span>
                </div>

                {!selectedCustomer.addresses ||
                selectedCustomer.addresses.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center">
                    <MapPin
                      size={26}
                      className="mx-auto text-slate-300"
                    />
                    <p className="mt-2 text-sm font-medium text-slate-600">
                      Khách hàng chưa có địa chỉ
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      Chưa có thông tin địa chỉ được lưu trong hệ thống.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {selectedCustomer.addresses.map((address, index) => (
                      <div
                        key={address.customer_address_id}
                        className={`rounded-xl border p-4 transition-all hover:border-blue-300 hover:shadow-sm ${
                          address.customer_address_default
                            ? "border-blue-200 bg-blue-50/50"
                            : "border-slate-200 bg-white"
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <div
                            className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${
                              address.customer_address_default
                                ? "bg-blue-100 text-blue-600"
                                : "bg-slate-100 text-slate-500"
                            }`}
                          >
                            <MapPin size={19} />
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-sm font-bold text-slate-800">
                                Địa chỉ {index + 1}
                              </p>

                              {address.customer_address_default && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2 py-1 text-xs font-semibold text-blue-700">
                                  <CheckCircle2 size={12} />
                                  Mặc định
                                </span>
                              )}
                            </div>

                            <p className="mt-2 break-words text-sm leading-6 text-slate-700">
                              {getAddressText(address) || "Chưa cập nhật địa chỉ"}
                            </p>

                            <p className="mt-2 text-xs text-slate-400">
                              Mã địa chỉ: {address.customer_address_id}
                            </p>

                            <p className="mt-1 text-xs text-slate-400">
                              Ngày tạo: {formatDateTime(address.customer_address_created_at)}
                            </p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>

            {/* Footer */}
            <div className="flex shrink-0 justify-end border-t border-slate-100 bg-slate-50 px-6 py-4">
              <button
                type="button"
                onClick={() => setSelectedCustomer(null)}
                className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700"
              >
                Đóng
              </button>
            </div>
          </section>
        </div>
      )}

      {/* Modal chỉnh sửa khách hàng */}
{editingCustomer && (
  <div
    className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
    onMouseDown={(event) => {
      if (event.target === event.currentTarget && !saving) {
        setEditingCustomer(null);
      }
    }}
  >
    <section
      role="dialog"
      aria-modal="true"
      aria-labelledby="customer-edit-title"
      className="customer-dialog-in flex max-h-[calc(100dvh-2rem)] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-white/70 bg-white shadow-2xl"
    >
      {/* Header */}
      <div className="flex shrink-0 items-start justify-between border-b border-slate-200 bg-gradient-to-r from-white to-blue-50/60 px-6 py-5">
        <div>
          <h2
            id="customer-edit-title"
            className="text-lg font-bold text-slate-800"
          >
            Chỉnh sửa khách hàng
          </h2>

          <p className="mt-1 text-sm text-slate-500">
            Cập nhật thông tin khách hàng trong hệ thống.
          </p>
        </div>

        <button
          type="button"
          disabled={saving}
          onClick={() => setEditingCustomer(null)}
          aria-label="Đóng modal chỉnh sửa"
          className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
        >
          <X size={20} />
        </button>
      </div>

      {/* Form */}
      <form noValidate onSubmit={handleUpdateCustomer} aria-busy={saving} className="flex min-h-0 flex-1 flex-col">
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-6">
          {/* Mã khách hàng */}
          <div className="group">
            <label
              htmlFor="customer_code"
              className="mb-2 block text-sm font-semibold text-slate-700 transition-colors group-focus-within:text-blue-600"
            >
              Mã khách hàng <span className="text-rose-500">*</span>
            </label>

            <div className="relative">
              <Hash size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 transition-colors group-focus-within:text-blue-600" />
              <input
              id="customer_code"
              data-label="mã khách hàng"
              disabled={saving}
              type="text"
              required
              maxLength={50}
              value={editForm.customer_code ?? ""}
              onChange={(event) =>
                setEditForm((prev) => ({
                  ...prev,
                  customer_code: event.target.value,
                }))
              }
              className={`${INPUT_CLASS} pl-11`}
              placeholder="Nhập mã khách hàng"
            />
            </div>
          </div>

          {/* Họ tên */}
          <div className="group">
            <label
              htmlFor="customer_full_name"
              className="mb-2 block text-sm font-semibold text-slate-700 transition-colors group-focus-within:text-blue-600"
            >
              Họ và tên <span className="text-rose-500">*</span>
            </label>

            <div className="relative">
              <UserRound size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 transition-colors group-focus-within:text-blue-600" />
              <input
              id="customer_full_name"
              data-label="họ và tên"
              disabled={saving}
              type="text"
              required
              maxLength={100}
              value={editForm.customer_full_name ?? ""}
              onChange={(event) =>
                setEditForm((prev) => ({
                  ...prev,
                  customer_full_name: event.target.value,
                }))
              }
              className={`${INPUT_CLASS} pl-11`}
              placeholder="Nhập họ và tên"
            />
            </div>
          </div>

          {/* Ngày sinh */}
          <div className="group">
            <label
              htmlFor="customer_date_of_birth"
              className="mb-2 block text-sm font-semibold text-slate-700 transition-colors group-focus-within:text-blue-600"
            >
              Ngày sinh <span className="text-rose-500">*</span>
            </label>

            <div className="relative">
              <CalendarDays size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 transition-colors group-focus-within:text-blue-600" />
              <input
              id="customer_date_of_birth"
              data-label="ngày sinh"
              disabled={saving}
              type="date"
              required
              max={new Date().toISOString().slice(0, 10)}
              value={editForm.customer_date_of_birth ?? ""}
              onChange={(event) =>
                setEditForm((prev) => ({
                  ...prev,
                  customer_date_of_birth: event.target.value,
                }))
              }
              className={`${INPUT_CLASS} pl-11`}
            />
            </div>
          </div>

          {/* Giới tính */}
          <div className="group">
            <label
              htmlFor="customer_gender"
              className="mb-2 block text-sm font-semibold text-slate-700 transition-colors group-focus-within:text-blue-600"
            >
              Giới tính <span className="text-rose-500">*</span>
            </label>

            <div className="relative">
              <VenusAndMars size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 transition-colors group-focus-within:text-blue-600" />
              <select
              id="customer_gender"
              data-label="giới tính"
              disabled={saving}
              required
              value={editForm.customer_gender ?? ""}
              onChange={(event) =>
                setEditForm((prev) => ({
                  ...prev,
                  customer_gender: event.target.value,
                }))
              }
              className={`${INPUT_CLASS} pl-11 appearance-none pr-10`}
            >
              <option value="MALE">Nam</option>
              <option value="FEMALE">Nữ</option>
              <option value="OTHER">Khác</option>
            </select>
              <ChevronDown size={16} className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-slate-500 group-focus-within:text-blue-600" />
            </div>
          </div>

          {/* Trạng thái */}
          <div className="group">
            <label
              htmlFor="customer_status"
              className="mb-2 block text-sm font-semibold text-slate-700 transition-colors group-focus-within:text-blue-600"
            >
              Trạng thái <span className="text-rose-500">*</span>
            </label>

            <div className="relative">
              <Power size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 transition-colors group-focus-within:text-blue-600" />
              <select
              id="customer_status"
              data-label="trạng thái"
              disabled={saving}
              required
              value={editForm.customer_status ?? ""}
              onChange={(event) =>
                setEditForm((prev) => ({
                  ...prev,
                  customer_status: event.target.value as
                    | "ACTIVE"
                    | "INACTIVE"
                    | "BLOCKED",
                }))
              }
              className={`${INPUT_CLASS} pl-11 appearance-none pr-10`}
            >
              <option value="ACTIVE">Đang hoạt động</option>
              <option value="INACTIVE">Không hoạt động</option>
              <option value="BLOCKED">Đã khóa</option>
            </select>
              <ChevronDown size={16} className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-slate-500 group-focus-within:text-blue-600" />
            </div>
          </div>
        </div>

        

        {/* Footer */}
        <div className="flex shrink-0 flex-col-reverse gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4 sm:flex-row sm:justify-end">
          <button
            type="button"
            disabled={saving}
            onClick={() => setEditingCustomer(null)}
            className="inline-flex h-11 items-center justify-center rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-600 transition hover:border-blue-300 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Hủy
          </button>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 text-sm font-semibold text-white shadow-sm transition-all hover:bg-blue-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving ? (
              <>
                <LoaderCircle size={16} className="animate-spin" />
                Đang lưu...
              </>
            ) : (
              <>
                <Save size={16} />
                Lưu thay đổi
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
    <div className="flex min-w-0 items-start gap-3 rounded-xl border border-slate-100 bg-slate-50/60 p-3 transition-colors hover:border-blue-100 hover:bg-blue-50/40">
      <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white text-slate-500 shadow-sm">{icon}</div>

      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-slate-500">{label}</p>
        <p className="mt-1 break-words text-sm font-semibold text-slate-800">
          {value || "—"}
        </p>
      </div>
    </div>
  );
}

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
    <div className="group relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-all duration-200 hover:border-blue-200 hover:shadow-md motion-safe:hover:-translate-y-0.5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-slate-500">{title}</p>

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

      <p className="mt-3 text-xs text-slate-400">{description}</p>
    </div>
  );
}

function TableHeading({
  icon,
  children,
  center = false,
}: {
  icon: React.ReactNode;
  children: React.ReactNode;
  center?: boolean;
}) {
  return (
    <th
      scope="col"
      className={`border-b-2 border-b-blue-200 border-r border-r-blue-100 px-3 py-4 last:border-r-0 first:pl-5 ${center ? "text-center" : "text-left"}`}
    >
      <div className={`flex items-center gap-2 whitespace-nowrap ${center ? "justify-center" : ""}`}>
        <span aria-hidden="true" className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-blue-200 bg-white text-blue-600">
          {icon}
        </span>
        <span className="text-[13px] font-semibold tracking-normal text-slate-700">
          {children}
        </span>
      </div>
    </th>
  );
}

// Toast: tự đóng sau 5 giây, có nút X và vòng tròn đếm ngược.
const toastStyles = {
  success: { title: "Thành công", icon: Check, iconClass: "bg-emerald-50 text-emerald-600", ringClass: "text-emerald-500" },
  error: { title: "Thất bại", icon: AlertCircle, iconClass: "bg-red-50 text-red-600", ringClass: "text-red-500" },
  info: { title: "Thông báo", icon: Info, iconClass: "bg-blue-50 text-blue-600", ringClass: "text-blue-500" },
};

function Toast({ data, onClose }: { data: ToastData; onClose: (id: number) => void }) {
  const [visible, setVisible] = useState(false);
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; }, [onClose]);
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => setVisible(true));
    const timer = window.setTimeout(() => closeRef.current(data.id), TOAST_DURATION);
    return () => { window.cancelAnimationFrame(frame); window.clearTimeout(timer); };
  }, [data.id]);

  const style = toastStyles[data.type];
  const Icon = style.icon;
  return createPortal(
    <div className="pointer-events-none fixed right-3 top-4 z-[9999] w-[calc(100%_-_1.5rem)] max-w-[390px] sm:right-6 sm:top-6">

      <div role={data.type === "error" ? "alert" : "status"} aria-atomic="true" className={`pointer-events-auto flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xl shadow-slate-900/10 transition-all duration-200 motion-reduce:transition-none ${visible ? "translate-x-0 opacity-100" : "translate-x-3 opacity-0"}`}>
        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${style.iconClass}`}><Icon size={21} strokeWidth={2} /></div>
        <div className="min-w-0 flex-1 py-0.5">
          <p className="text-sm font-semibold text-slate-900">{style.title}</p>
          <p className="mt-1 max-h-32 overflow-y-auto break-words text-sm leading-5 text-slate-600">{data.message}</p>
        </div>
        <button type="button" aria-label="Đóng thông báo" title="Đóng thông báo" onClick={() => onClose(data.id)} className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-50 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-blue-500">
          <svg viewBox="0 0 32 32" className={`pointer-events-none absolute inset-0 h-8 w-8 -rotate-90 ${style.ringClass}`} aria-hidden="true">
            <circle cx="16" cy="16" r="13" fill="none" stroke="currentColor" strokeWidth="2" opacity="0.15" />
            <circle cx="16" cy="16" r="13" pathLength="100" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeDasharray="100 100" style={{ animation: `customer-toast-countdown ${TOAST_DURATION}ms linear forwards` }} />
          </svg>
          <X size={15} />
        </button>
      </div>
    </div>, document.body,
  );
}
