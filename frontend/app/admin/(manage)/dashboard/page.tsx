"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  AlertCircle, BarChart3, CalendarDays, CheckCircle2, ChevronRight,
  Clock, LayoutDashboard, LoaderCircle, LockKeyhole, PieChart,
  RefreshCw, UserRoundCheck, UserRoundMinus, UserRoundPlus,
  Users, Contact, X, Package, Layers, Tag, LayoutGrid,
  Warehouse, Boxes, PackageCheck, PackageX, ArrowDownUp, AlertTriangle,
  ShoppingBag, Banknote, Truck,
} from "lucide-react";
import {
  adminDashboardService,
  type UserDashboardResponse,
  type UserRegistrationGrowth,
  type UserRoleDistribution,
  type CustomerDashboardResponse,
  type CustomerGrowth,
  type CustomerGenderDistribution,
  type ProductDashboardResponse,
  type ProductCategoryDistribution,
  type ProductBrandDistribution,
  type ProductVariantDistribution,
  type InventoryDashboardResponse,
  type InventorySerialStatusDistribution,
  type InventoryStockMovement,
  type InventoryBranchStockDistribution,
  type InventoryLowStockAlert,
  type OrderDashboardResponse,
  type OrderGrowth,
  type OrderRevenueGrowth,
  type OrderStatusDistribution,
  type OrderDeliveryMethodDistribution,
  type OrderBestSellingProduct,
} from "@/lib/axios/services/admin-services/dashboard_service";

// ============================================================
// TYPES & CONSTANTS
// ============================================================

type UserDashboardData = UserDashboardResponse["data"];
type CustomerDashboardData = CustomerDashboardResponse["data"];
type ProductDashboardData = ProductDashboardResponse["data"];
type InventoryDashboardData = InventoryDashboardResponse["data"];
type OrderDashboardData = OrderDashboardResponse["data"];
type ToastData = { id: number; type: "success" | "error"; message: string };
const TOAST_DURATION = 5000;
const NUMBER = new Intl.NumberFormat("vi-VN");
const CARD = "min-w-0 rounded-2xl border border-slate-200 bg-white shadow-sm";
const BUTTON = "inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 shadow-sm transition-all hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-blue-600";
const ROLE_LABELS: Record<string, string> = {
  CUSTOMER: "Khách hàng", ADMIN: "Quản trị viên",
  MANAGER: "Quản lý", EMPLOYEE: "Nhân viên",
};
const ROLE_COLORS: Record<string, string> = {
  CUSTOMER: "#3b82f6", ADMIN: "#8b5cf6", MANAGER: "#f59e0b", EMPLOYEE: "#10b981",
};
const OTHER_COLORS = ["#64748b", "#0891b2", "#ec4899", "#a3a3a3"];

function errorMessage(error: unknown, service = "User Service") {
  const e = error as { response?: { status?: number; data?: { message?: unknown } }; message?: string } | null;
  const status = e?.response?.status;
  if (status === 401) return "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.";
  if (status === 403) return `Bạn không có quyền xem thống kê ${service}.`;
  if ([502, 503, 504].includes(status ?? 0) || e?.message === "Network Error") {
    return `Không thể kết nối đến ${service}.`;
  }
  const message = e?.response?.data?.message;
  if (typeof message === "string" && message.trim()) return message;
  if (Array.isArray(message)) {
    const text = message.filter((item): item is string => typeof item === "string").join(" · ");
    if (text) return text;
  }
  return e?.message || `Không thể tải thống kê ${service}.`;
}

function formatDate(value: string) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "—";
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short",
  }).format(date);
}

function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function validateResponse(response: UserDashboardResponse): UserDashboardData {
  const data = response?.data;
  const summary = data?.summary;
  const growth = data?.charts?.registrationGrowth;
  const roles = data?.charts?.roleDistribution;
  if (response?.success !== true || !summary || !Array.isArray(growth) || !Array.isArray(roles) ||
    ![summary.totalUsers, summary.totalEmployees, summary.activeUsers, summary.inactiveUsers,
      summary.blockedUsers, summary.newUsersThisMonth].every(isCount) ||
    !growth.every(item => item && Number.isInteger(item.year) && Number.isInteger(item.month) &&
      item.month >= 1 && item.month <= 12 && typeof item.label === "string" && isCount(item.total)) ||
    !roles.every(item => item && typeof item.role === "string" && isCount(item.total)) ||
    typeof data.generatedAt !== "string" || !Number.isFinite(Date.parse(data.generatedAt))) {
    throw new Error("Dữ liệu thống kê User Service không hợp lệ.");
  }
  return data;
}

function validateCustomerResponse(response: CustomerDashboardResponse): CustomerDashboardData {
  const data = response?.data;
  const summary = data?.summary;
  const growth = data?.charts?.customerGrowth;
  const genders = data?.charts?.genderDistribution;
  if (response?.success !== true || !summary || !Array.isArray(growth) || !Array.isArray(genders) ||
    ![summary.totalCustomers, summary.activeCustomers, summary.inactiveCustomers,
      summary.blockedCustomers, summary.newCustomersThisMonth].every(isCount) ||
    !growth.every(item => item && Number.isInteger(item.year) && Number.isInteger(item.month) &&
      item.month >= 1 && item.month <= 12 && typeof item.label === "string" && isCount(item.total)) ||
    !genders.every(item => item && ["MALE", "FEMALE", "OTHER", "UNKNOWN"].includes(item.gender) &&
      typeof item.label === "string" && isCount(item.total)) ||
    typeof data.generatedAt !== "string" || !Number.isFinite(Date.parse(data.generatedAt))) {
    throw new Error("Dữ liệu thống kê Customer Service không hợp lệ.");
  }
  return data;
}

function validateProductResponse(response: ProductDashboardResponse): ProductDashboardData {
  const data = response?.data;
  const summary = data?.summary;
  const categories = data?.charts?.categoryDistribution;
  const brands = data?.charts?.brandDistribution;
  const variants = data?.charts?.variantDistribution;
  const validCategory = (item: ProductCategoryDistribution) => item &&
    typeof item.categoryId === "string" && typeof item.categoryName === "string" && isCount(item.total);
  if (response?.success !== true || !summary ||
    ![summary.totalProducts, summary.totalVariants, summary.totalBrands, summary.totalCategories].every(isCount) ||
    !Array.isArray(categories) || !categories.every(validCategory) ||
    !Array.isArray(variants) || !variants.every(validCategory) ||
    !Array.isArray(brands) || !brands.every(item => item && typeof item.brandId === "string" &&
      typeof item.brandName === "string" && isCount(item.total)) ||
    typeof data.generatedAt !== "string" || !Number.isFinite(Date.parse(data.generatedAt))) {
    throw new Error("Dữ liệu thống kê Product Service không hợp lệ.");
  }
  return data;
}

function validateInventoryResponse(response: InventoryDashboardResponse): InventoryDashboardData {
  const data = response?.data;
  const summary = data?.summary;
  const serials = data?.charts?.serialStatusDistribution;
  const movements = data?.charts?.stockMovement;
  const branches = data?.charts?.branchStockDistribution;
  const alerts = data?.alerts?.lowStock;
  const isInteger = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value);
  const isId = (value: unknown): value is number => isCount(value) && value > 0;

  // Tồn kho có thể âm theo dữ liệu BE: giữ nguyên để phát hiện sai lệch.
  if (response?.success !== true || !summary ||
    ![summary.totalWarehouses, summary.totalSkus, summary.availableSerials,
      summary.reservedSerials, summary.outOfStockSkus].every(isCount) ||
    !isInteger(summary.totalStockQuantity) ||
    !Array.isArray(serials) || !serials.every(item => item &&
      typeof item.status === "string" && typeof item.label === "string" && isCount(item.total)) ||
    !Array.isArray(movements) || !movements.every(item => item && Number.isInteger(item.year) &&
      Number.isInteger(item.month) && item.month >= 1 && item.month <= 12 &&
      typeof item.label === "string" && isCount(item.importQuantity) && isCount(item.exportQuantity)) ||
    !Array.isArray(branches) || !branches.every(item => item && isId(item.inventoryId) &&
      isId(item.branchId) && typeof item.branchName === "string" && isInteger(item.total)) ||
    !alerts || !isCount(alerts.threshold) || !isCount(alerts.total) ||
    !Array.isArray(alerts.items) || alerts.items.length > alerts.total ||
    !alerts.items.every(item => item && isId(item.inventoryId) && isId(item.branchId) &&
      isId(item.inventorySkuId) && typeof item.sku === "string" && isInteger(item.quantity) &&
      item.quantity <= alerts.threshold &&
      ((item.status === "OUT_OF_STOCK" && item.quantity <= 0) ||
       (item.status === "LOW_STOCK" && item.quantity > 0))) ||
    typeof data.generatedAt !== "string" || !Number.isFinite(Date.parse(data.generatedAt))) {
    throw new Error("Dữ liệu thống kê Inventory Service không hợp lệ.");
  }
  return data;
}

// ============================================================
// TOAST — 5 GIÂY, ĐẾM NGƯỢC VÀ ĐÓNG THỦ CÔNG
// ============================================================

function ToastMessage({ toast, dismiss }: { toast: ToastData; dismiss: (id: number) => void }) {
  useEffect(() => {
    const timer = window.setTimeout(() => dismiss(toast.id), TOAST_DURATION);
    return () => window.clearTimeout(timer);
  }, [toast.id, dismiss]);
  const success = toast.type === "success";
  const Icon = success ? CheckCircle2 : AlertCircle;
  const color = success ? "text-emerald-600" : "text-rose-600";
  return createPortal(
    <div className="pointer-events-none fixed right-3 top-4 z-[9999] w-[calc(100%-1.5rem)] max-w-[390px] sm:right-6 sm:top-6">
      <div role={success ? "status" : "alert"} aria-atomic="true" className="dashboard-toast-in pointer-events-auto flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xl shadow-slate-900/10">
        <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${success ? "bg-emerald-50" : "bg-rose-50"} ${color}`}><Icon size={22} /></span>
        <div className="min-w-0 flex-1 pt-0.5">
          <p className={`text-sm font-bold ${color}`}>{success ? "Thành công" : "Thất bại"}</p>
          <p className="mt-1 max-h-40 overflow-y-auto break-words text-sm leading-5 text-slate-600">{toast.message}</p>
        </div>
        <button type="button" onClick={() => dismiss(toast.id)} aria-label="Đóng thông báo" className={`relative grid h-8 w-8 shrink-0 place-items-center rounded-full transition hover:bg-slate-100 ${color}`}>
          <svg viewBox="0 0 32 32" fill="none" aria-hidden="true" className="pointer-events-none absolute inset-0 -rotate-90">
            <circle cx="16" cy="16" r="13" stroke="currentColor" strokeWidth="2" opacity=".15" />
            <circle cx="16" cy="16" r="13" pathLength="100" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeDasharray="100 100" style={{ animation: `dashboard-toast-countdown ${TOAST_DURATION}ms linear forwards` }} />
          </svg>
          <X size={15} className="text-slate-500" />
        </button>
      </div>
    </div>, document.body,
  );
}

// ============================================================
// REUSABLE DASHBOARD COMPONENTS
// ============================================================

function StatCard({ title, value, description, icon, tone, loading }: {
  title: string; value?: number; description: string; icon: ReactNode; tone: string; loading: boolean;
}) {
  return (
    <article className={`${CARD} group flex h-full flex-col gap-4 p-5 transition-all duration-200 hover:border-blue-200 hover:shadow-md motion-safe:hover:-translate-y-1`}>
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-semibold leading-5 text-slate-600">{title}</p>
        <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl transition-transform motion-safe:group-hover:scale-110 ${tone}`}>{icon}</span>
      </div>
      {loading && value === undefined ? (
        <div role="status" aria-label="Đang tải" className="h-9 w-24 rounded-lg bg-slate-100 motion-safe:animate-pulse" />
      ) : (
        <p className="text-3xl font-bold tracking-tight text-slate-900 tabular-nums">{value === undefined ? "—" : NUMBER.format(value)}</p>
      )}
      <p className="mt-auto text-xs leading-5 text-slate-500">{description}</p>
    </article>
  );
}

function ChartCard({ title, description, icon, children }: {
  title: string; description: string; icon: ReactNode; children: ReactNode;
}) {
  return (
    <article className={`${CARD} flex h-full flex-col overflow-hidden transition-shadow hover:shadow-md`}>
      <div className="flex items-start gap-3 border-b border-slate-200 bg-blue-50/60 px-5 py-4">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-blue-100 bg-white text-blue-600">{icon}</span>
        <div className="min-w-0">
          <h3 className="text-base font-semibold text-slate-800">{title}</h3>
          <p className="mt-1 text-xs leading-5 text-slate-500">{description}</p>
        </div>
      </div>
      <div className="flex flex-1 flex-col p-4 sm:p-5">{children}</div>
    </article>
  );
}

function ChartPlaceholder({ loading, message = "Chưa có dữ liệu thống kê." }: { loading: boolean; message?: string }) {
  return <div className="flex min-h-[270px] flex-1 flex-col items-center justify-center gap-3 text-center text-sm text-slate-500">
    {loading ? <LoaderCircle size={28} className="animate-spin text-blue-500" /> : <BarChart3 size={32} className="text-slate-300" />}
    <p role="status">{loading ? "Đang tải biểu đồ..." : message}</p>
  </div>;
}

// ============================================================
// USER SERVICE — REGISTRATION GROWTH CHART
// Native SVG: không cần Recharts hoặc Chart.js.
// ============================================================

function RegistrationChart({ data, loading }: { data?: UserRegistrationGrowth[]; loading: boolean }) {
  if (!data?.length) return <ChartPlaceholder loading={loading} />;
  const points = [...data].sort((a, b) => a.year - b.year || a.month - b.month);
  const maxValue = Math.max(0, ...points.map(item => item.total));
  const rawStep = Math.max(1, maxValue / 4);
  const power = 10 ** Math.floor(Math.log10(rawStep));
  const step = Math.ceil(rawStep / power) * power;
  const yMax = step * 4;
  const left = 76, right = 20, top = 30, bottom = 232;
  const width = Math.max(720, left + right + points.length * 52);
  const height = 274;
  const slot = (width - left - right) / points.length;
  const barWidth = Math.min(28, slot * .56);
  const total = points.reduce((sum, item) => sum + item.total, 0);
  return <div className="flex flex-1 flex-col justify-center">
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <div><p className="text-xs text-slate-500">Tổng đăng ký trong kỳ</p><p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">{NUMBER.format(total)}</p></div>
      <span className="inline-flex items-center gap-2 text-xs font-medium text-slate-600"><span className="h-2.5 w-2.5 rounded-sm bg-blue-500" />Tài khoản mới</span>
    </div>
    <div className="overflow-x-auto overscroll-x-contain" style={{ scrollbarWidth: "thin" }}>
      <svg viewBox={`0 0 ${width} ${height}`} style={{ minWidth: `${width}px` }} className="block h-auto w-full" role="img" aria-label={`Biểu đồ tài khoản mới theo tháng: ${points.map(item => `${item.label}: ${NUMBER.format(item.total)}`).join("; ")}`}>
        {Array.from({ length: 5 }, (_, i) => {
          const value = step * i;
          const y = bottom - (value / yMax) * (bottom - top);
          return <g key={i}>
            <line x1={left} y1={y} x2={width - right} y2={y} stroke={i === 0 ? "#cbd5e1" : "#e2e8f0"} strokeDasharray={i === 0 ? undefined : "4 4"} />
            <text x={left - 9} y={y + 4} textAnchor="end" fontSize="11" fill="#64748b">{NUMBER.format(value)}</text>
          </g>;
        })}
        {points.map((item, i) => {
          const x = left + (i + .5) * slot;
          const barHeight = item.total / yMax * (bottom - top);
          return <g key={`${item.year}-${item.month}`} className="group">
            <title>{item.label}: {NUMBER.format(item.total)} tài khoản mới</title>
            <rect x={x - slot / 2 + 2} y={top - 8} width={slot - 4} height={bottom - top + 16} rx="7" fill="transparent" className="transition-colors group-hover:fill-blue-50" />
            <rect x={x - barWidth / 2} y={bottom - barHeight} width={barWidth} height={barHeight} rx={Math.min(5, barHeight / 2)} fill={i === points.length - 1 ? "#2563eb" : "#60a5fa"} className="transition-colors group-hover:fill-blue-600" />
            <text x={x} y={bottom - barHeight - 8} fontSize="11" fontWeight="600" fill="#334155" textAnchor="middle">{NUMBER.format(item.total)}</text>
            <text x={x} y={bottom + 19} fontSize="11" fill="#64748b" textAnchor="middle">{item.label}</text>
          </g>;
        })}
      </svg>
    </div>
    <p className="mt-2 text-xs leading-5 text-slate-500">Theo tháng, giờ Việt Nam. Tháng hiện tại chỉ tính đến thời điểm cập nhật.</p>
  </div>;
}

// ============================================================
// USER SERVICE — ROLE DISTRIBUTION CHART
// Tính tỷ lệ trên tổng lượt gán Role, không phải tổng tài khoản.
// ============================================================

function RoleChart({ data, loading }: { data?: UserRoleDistribution[]; loading: boolean }) {
  if (!data?.length) return <ChartPlaceholder loading={loading} />;
  const roles = data.map((item, index) => ({ ...item, color: ROLE_COLORS[item.role] || OTHER_COLORS[index % OTHER_COLORS.length] }));
  const total = roles.reduce((sum, item) => sum + item.total, 0);
  let offset = 0;
  const segments = roles.map(item => {
    const length = total > 0 ? item.total / total * 100 : 0;
    const segment = { ...item, length, offset };
    offset += length;
    return segment;
  });
  return <div className="flex flex-1 flex-col items-center justify-center gap-5">
    <svg viewBox="0 0 200 200" className="mx-auto h-[185px] w-[185px] shrink-0" role="img" aria-label={`Tổng ${NUMBER.format(total)} lượt gán vai trò. ${roles.map(item => `${item.role}: ${item.total}`).join("; ")}`}>
      <circle cx="100" cy="100" r="77" fill="none" stroke="#f1f5f9" strokeWidth="23" />
      {segments.filter(item => item.length > 0).map(item => <circle key={item.role} cx="100" cy="100" r="77" fill="none" pathLength="100" stroke={item.color} strokeWidth="23" strokeDasharray={`${item.length} ${100 - item.length}`} strokeDashoffset={-item.offset} transform="rotate(-90 100 100)" className="transition-all hover:opacity-80"><title>{item.role}: {NUMBER.format(item.total)} ({item.length.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%)</title></circle>)}
      <text x="100" y="97" textAnchor="middle" fill="#0f172a" fontSize="23" fontWeight="700">{NUMBER.format(total)}</text>
      <text x="100" y="118" textAnchor="middle" fill="#64748b" fontSize="11">Lượt gán Role</text>
    </svg>
    <div className="w-full space-y-2">
      {roles.map(item => <div key={item.role} className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/50 px-3 py-2.5 transition-colors hover:border-blue-100 hover:bg-blue-50/50">
        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />
        <div className="min-w-0 flex-1"><p className="break-words text-xs font-semibold text-slate-700">{ROLE_LABELS[item.role] || item.role}</p><p className="mt-0.5 break-words text-[11px] text-slate-500">{item.role}</p></div>
        <span className="text-sm font-bold tabular-nums text-slate-800">{NUMBER.format(item.total)}</span>
        <span className="w-[54px] shrink-0 text-right text-xs tabular-nums text-slate-500">{(total ? item.total / total * 100 : 0).toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%</span>
      </div>)}
    </div>
    <p className="w-full text-xs leading-5 text-slate-500">Một tài khoản có thể được gán nhiều vai trò.</p>
  </div>;
}

// ============================================================
// USER SERVICE DASHBOARD SECTION
// Tách riêng để các Service khác có thể tải dữ liệu độc lập.
// ============================================================

function UserDashboardSection({ notify }: { notify: (type: ToastData["type"], message: string) => void }) {
  const [data, setData] = useState<UserDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const refresh = () => {
    setLoading(true);
    setError(null);
    setRevision(value => value + 1);
  };

  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      try {
        const response = await adminDashboardService.getUserDashboard(controller.signal);
        if (controller.signal.aborted) return;
        setData(validateResponse(response));
        setError(null);
        if (revision > 0) notify("success", "Đã cập nhật thống kê User Service.");
      } catch (error) {
        if (controller.signal.aborted) return;
        const message = errorMessage(error);
        setError(message);
        notify("error", message);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    void load();
    return () => controller.abort();
  }, [revision, notify]);

  const summary = data?.summary;
  return (
    <section aria-labelledby="user-dashboard-heading" className="space-y-5" aria-busy={loading}>
      <div className={`${CARD} flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between`}>
        <div className="flex items-start gap-3">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-blue-100 bg-blue-50 text-blue-600"><Users size={23} /></span>
          <div className="min-w-0">
            <h2 id="user-dashboard-heading" className="text-lg font-bold text-slate-800">Tài khoản &amp; nhân sự</h2>
            <p className="mt-1 text-sm leading-5 text-slate-500">Tổng quan người dùng, nhân viên và vai trò trong hệ thống.</p>
          </div>
        </div>
        <div className="flex flex-col items-start gap-2 sm:items-end">
          <button type="button" disabled={loading} onClick={refresh} className={BUTTON}><RefreshCw size={16} className={loading ? "animate-spin" : ""} />{loading ? "Đang cập nhật" : "Làm mới"}</button>
          {data && <p className="flex items-center gap-1.5 text-xs text-slate-500"><Clock size={13} />Cập nhật: {formatDate(data.generatedAt)}</p>}
        </div>
      </div>
      {error && <div role="alert" className="flex flex-wrap items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
        <AlertCircle size={19} className="mt-0.5 shrink-0" />
        <div className="min-w-0 flex-1 break-words"><p className="font-semibold">{error}</p>{data && <p className="mt-1 text-xs">Đang hiển thị dữ liệu từ lần cập nhật thành công gần nhất.</p>}</div>
        <button type="button" onClick={refresh} disabled={loading} className="font-semibold underline underline-offset-2 disabled:opacity-50">Thử lại</button>
      </div>}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        <StatCard title="Tổng tài khoản" value={summary?.totalUsers} description="Toàn bộ tài khoản hệ thống" icon={<Users size={22} />} tone="bg-blue-50 text-blue-600" loading={loading} />
        <StatCard title="Tổng nhân viên" value={summary?.totalEmployees} description="Tất cả hồ sơ nhân viên" icon={<Contact size={22} />} tone="bg-violet-50 text-violet-600" loading={loading} />
        <StatCard title="Đăng ký mới" value={summary?.newUsersThisMonth} description="Tài khoản mới trong tháng" icon={<UserRoundPlus size={22} />} tone="bg-cyan-50 text-cyan-600" loading={loading} />
        <StatCard title="Đang hoạt động" value={summary?.activeUsers} description="Trạng thái ACTIVE" icon={<UserRoundCheck size={22} />} tone="bg-emerald-50 text-emerald-600" loading={loading} />
        <StatCard title="Ngừng hoạt động" value={summary?.inactiveUsers} description="Trạng thái INACTIVE" icon={<UserRoundMinus size={22} />} tone="bg-amber-50 text-amber-600" loading={loading} />
        <StatCard title="Bị khóa" value={summary?.blockedUsers} description="Trạng thái BLOCKED" icon={<LockKeyhole size={22} />} tone="bg-rose-50 text-rose-600" loading={loading} />
      </div>
      <div className="grid grid-cols-1 items-stretch gap-5 xl:grid-cols-[minmax(0,1.85fr)_minmax(0,1fr)]">
        <ChartCard title="Tăng trưởng tài khoản" description="Số tài khoản đăng ký mới trong 12 tháng gần nhất" icon={<BarChart3 size={20} />}>
          <RegistrationChart data={data?.charts.registrationGrowth} loading={loading} />
        </ChartCard>
        <ChartCard title="Phân bố vai trò" description="Số lượt gán tài khoản theo từng Role" icon={<PieChart size={20} />}>
          <RoleChart data={data?.charts.roleDistribution} loading={loading} />
        </ChartCard>
      </div>
    </section>
  );
}

// ============================================================
// CUSTOMER SERVICE — GROWTH LINE CHART
// ============================================================

function CustomerGrowthChart({ data, loading }: { data?: CustomerGrowth[]; loading: boolean }) {
  if (!data?.length) return <ChartPlaceholder loading={loading} />;
  const points = [...data].sort((a, b) => a.year - b.year || a.month - b.month);
  const maxValue = Math.max(0, ...points.map(item => item.total));
  const rawStep = Math.max(1, maxValue / 4);
  const power = 10 ** Math.floor(Math.log10(rawStep));
  const step = Math.ceil(rawStep / power) * power;
  const yMax = step * 4;
  const left = 76, right = 24, top = 32, bottom = 232;
  const width = Math.max(720, left + right + points.length * 52);
  const height = 274;
  const slot = (width - left - right) / points.length;
  const coordinates = points.map((item, index) => ({
    ...item,
    x: left + (index + .5) * slot,
    y: bottom - item.total / yMax * (bottom - top),
  }));
  const line = coordinates.map((item, index) => `${index === 0 ? "M" : "L"} ${item.x} ${item.y}`).join(" ");
  const area = `${line} L ${coordinates[coordinates.length - 1].x} ${bottom} L ${coordinates[0].x} ${bottom} Z`;
  const total = points.reduce((sum, item) => sum + item.total, 0);
  return (
    <div className="flex flex-1 flex-col justify-center">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs text-slate-500">Tổng khách hàng mới trong kỳ</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">{NUMBER.format(total)}</p>
        </div>
        <span className="inline-flex items-center gap-2 text-xs font-medium text-slate-600"><span className="h-2.5 w-2.5 rounded-full bg-cyan-600" />Khách hàng mới</span>
      </div>
      <div className="overflow-x-auto overscroll-x-contain" style={{ scrollbarWidth: "thin" }}>
        <svg viewBox={`0 0 ${width} ${height}`} style={{ minWidth: `${width}px` }} className="block h-auto w-full" role="img" aria-label={`Biểu đồ khách hàng mới theo tháng: ${points.map(item => `${item.label}: ${NUMBER.format(item.total)}`).join("; ")}`}>
          <defs>
            <linearGradient id="customer-growth-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#06b6d4" stopOpacity=".19" />
              <stop offset="100%" stopColor="#06b6d4" stopOpacity=".02" />
            </linearGradient>
          </defs>
          {Array.from({ length: 5 }, (_, i) => {
            const value = step * i;
            const y = bottom - value / yMax * (bottom - top);
            return <g key={i}>
              <line x1={left} y1={y} x2={width - right} y2={y} stroke={i === 0 ? "#cbd5e1" : "#e2e8f0"} strokeDasharray={i === 0 ? undefined : "4 4"} />
              <text x={left - 9} y={y + 4} textAnchor="end" fontSize="11" fill="#64748b">{NUMBER.format(value)}</text>
            </g>;
          })}
          <path d={area} fill="url(#customer-growth-fill)" />
          <path d={line} fill="none" stroke="#0891b2" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
          {coordinates.map((item, index) => <g key={`${item.year}-${item.month}`} className="group">
            <title>{item.label}: {NUMBER.format(item.total)} khách hàng mới</title>
            <rect x={item.x - slot / 2 + 2} y={top - 9} width={slot - 4} height={bottom - top + 20} rx="7" fill="transparent" className="transition-colors group-hover:fill-cyan-50/50" />
            <line x1={item.x} y1={top} x2={item.x} y2={bottom} stroke="#67e8f9" strokeDasharray="4 4" className="opacity-0 transition-opacity group-hover:opacity-100" />
            <circle cx={item.x} cy={item.y} r="8" fill="#cffafe" className="opacity-0 transition-opacity group-hover:opacity-100" />
            <circle cx={item.x} cy={item.y} r={index === coordinates.length - 1 ? 5 : 4} fill="white" stroke="#0891b2" strokeWidth="2.5" />
            <text x={item.x} y={item.y - 12} fontSize="11" fontWeight="600" textAnchor="middle" fill="#334155">{NUMBER.format(item.total)}</text>
            <text x={item.x} y={bottom + 19} fontSize="11" fill="#64748b" textAnchor="middle">{item.label}</text>
          </g>)}
        </svg>
      </div>
      <p className="mt-2 text-xs leading-5 text-slate-500">Theo tháng, giờ Việt Nam. Tháng hiện tại chỉ tính đến thời điểm cập nhật.</p>
    </div>
  );
}

// ============================================================
// CUSTOMER SERVICE — GENDER DISTRIBUTION CHART
// ============================================================

const GENDER_COLORS: Record<CustomerGenderDistribution["gender"], string> = {
  MALE: "#3b82f6", FEMALE: "#ec4899", OTHER: "#8b5cf6", UNKNOWN: "#94a3b8",
};

function CustomerGenderChart({ data, loading }: { data?: CustomerGenderDistribution[]; loading: boolean }) {
  if (!data?.length) return <ChartPlaceholder loading={loading} />;
  const genders = data.map(item => ({ ...item, color: GENDER_COLORS[item.gender] }));
  const total = genders.reduce((sum, item) => sum + item.total, 0);
  let offset = 0;
  const segments = genders.map(item => {
    const length = total > 0 ? item.total / total * 100 : 0;
    const segment = { ...item, length, offset };
    offset += length;
    return segment;
  });
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-5">
      <svg viewBox="0 0 200 200" className="mx-auto h-[185px] w-[185px] shrink-0" role="img" aria-label={`Tổng ${NUMBER.format(total)} khách hàng. ${genders.map(item => `${item.label}: ${NUMBER.format(item.total)}`).join("; ")}`}>
        <circle cx="100" cy="100" r="77" fill="none" stroke="#f1f5f9" strokeWidth="23" />
        {segments.filter(item => item.length > 0).map(item => (
          <circle key={item.gender} cx="100" cy="100" r="77" fill="none" pathLength="100" stroke={item.color} strokeWidth="23" strokeDasharray={`${item.length} ${100 - item.length}`} strokeDashoffset={-item.offset} transform="rotate(-90 100 100)" className="transition-opacity hover:opacity-80">
            <title>{item.label}: {NUMBER.format(item.total)} ({item.length.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%)</title>
          </circle>
        ))}
        <text x="100" y="97" textAnchor="middle" fill="#0f172a" fontSize="23" fontWeight="700">{NUMBER.format(total)}</text>
        <text x="100" y="118" textAnchor="middle" fill="#64748b" fontSize="11">Khách hàng</text>
      </svg>
      <div className="w-full space-y-2">
        {genders.map(item => (
          <div key={item.gender} className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/50 px-3 py-2.5 transition-colors hover:border-blue-100 hover:bg-blue-50/50">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />
            <div className="min-w-0 flex-1"><p className="break-words text-xs font-semibold text-slate-700">{item.label}</p><p className="mt-0.5 text-[11px] text-slate-500">{item.gender}</p></div>
            <span className="text-sm font-bold tabular-nums text-slate-800">{NUMBER.format(item.total)}</span>
            <span className="w-[54px] shrink-0 text-right text-xs tabular-nums text-slate-500">{(total ? item.total / total * 100 : 0).toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%</span>
          </div>
        ))}
      </div>
      <p className="w-full text-xs leading-5 text-slate-500">Bao gồm cả khách hàng chưa cập nhật hoặc chưa xác định giới tính.</p>
    </div>
  );
}

// ============================================================
// CUSTOMER SERVICE DASHBOARD SECTION
// Tải độc lập với User Service.
// ============================================================

function CustomerDashboardSection({ notify }: { notify: (type: ToastData["type"], message: string) => void }) {
  const [data, setData] = useState<CustomerDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const refresh = () => {
    setLoading(true);
    setError(null);
    setRevision(value => value + 1);
  };

  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      try {
        const response = await adminDashboardService.getCustomerDashboard(controller.signal);
        if (controller.signal.aborted) return;
        setData(validateCustomerResponse(response));
        setError(null);
        if (revision > 0) notify("success", "Đã cập nhật thống kê Customer Service.");
      } catch (error) {
        if (controller.signal.aborted) return;
        const message = errorMessage(error, "Customer Service");
        setError(message);
        notify("error", message);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    void load();
    return () => controller.abort();
  }, [revision, notify]);

  const summary = data?.summary;
  return (
    <section aria-labelledby="customer-dashboard-heading" className="space-y-5 border-t border-slate-200 pt-6" aria-busy={loading}>
      <div className={`${CARD} flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between`}>
        <div className="flex items-start gap-3">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-blue-100 bg-blue-50 text-blue-600"><Users size={23} /></span>
          <div className="min-w-0">
            <h2 id="customer-dashboard-heading" className="text-lg font-bold text-slate-800">Thống kê khách hàng</h2>
            <p className="mt-1 text-sm leading-5 text-slate-500">Theo dõi số lượng, tăng trưởng và phân bố giới tính khách hàng.</p>
          </div>
        </div>
        <div className="flex flex-col items-start gap-2 sm:items-end">
          <button type="button" disabled={loading} onClick={refresh} className={BUTTON}><RefreshCw size={16} className={loading ? "animate-spin" : ""} />{loading ? "Đang cập nhật" : "Làm mới"}</button>
          {data && <p className="flex items-center gap-1.5 text-xs text-slate-500"><Clock size={13} />Cập nhật: {formatDate(data.generatedAt)}</p>}
        </div>
      </div>
      {error && <div role="alert" className="flex flex-wrap items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
        <AlertCircle size={19} className="mt-0.5 shrink-0" />
        <div className="min-w-0 flex-1 break-words"><p className="font-semibold">{error}</p>{data && <p className="mt-1 text-xs">Đang hiển thị dữ liệu từ lần cập nhật thành công gần nhất.</p>}</div>
        <button type="button" onClick={refresh} disabled={loading} className="font-semibold underline underline-offset-2 disabled:opacity-50">Thử lại</button>
      </div>}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-5">
        <StatCard title="Tổng khách hàng" value={summary?.totalCustomers} description="Toàn bộ hồ sơ khách hàng" icon={<Users size={22} />} tone="bg-blue-50 text-blue-600" loading={loading} />
        <StatCard title="Khách hàng mới" value={summary?.newCustomersThisMonth} description="Khách hàng mới trong tháng" icon={<UserRoundPlus size={22} />} tone="bg-cyan-50 text-cyan-600" loading={loading} />
        <StatCard title="Đang hoạt động" value={summary?.activeCustomers} description="Trạng thái ACTIVE" icon={<UserRoundCheck size={22} />} tone="bg-emerald-50 text-emerald-600" loading={loading} />
        <StatCard title="Ngừng hoạt động" value={summary?.inactiveCustomers} description="Trạng thái INACTIVE" icon={<UserRoundMinus size={22} />} tone="bg-amber-50 text-amber-600" loading={loading} />
        <StatCard title="Bị khóa" value={summary?.blockedCustomers} description="Trạng thái BLOCKED" icon={<LockKeyhole size={22} />} tone="bg-rose-50 text-rose-600" loading={loading} />
      </div>
      <div className="grid grid-cols-1 items-stretch gap-5 xl:grid-cols-[minmax(0,1.85fr)_minmax(0,1fr)]">
        <ChartCard title="Tăng trưởng khách hàng" description="Số khách hàng mới trong 12 tháng gần nhất" icon={<BarChart3 size={20} />}>
          <CustomerGrowthChart data={data?.charts.customerGrowth} loading={loading} />
        </ChartCard>
        <ChartCard title="Phân bố giới tính" description="Số lượng và tỷ lệ khách hàng theo giới tính" icon={<PieChart size={20} />}>
          <CustomerGenderChart data={data?.charts.genderDistribution} loading={loading} />
        </ChartCard>
      </div>
    </section>
  );
}

// ============================================================
// PRODUCT SERVICE — CATEGORY, BRAND & VARIANT CHARTS
// ============================================================

const PRODUCT_COLORS = ["#3b82f6", "#14b8a6", "#8b5cf6", "#f59e0b", "#ec4899", "#64748b"];

function ProductCategoryChart({ data, loading }: { data?: ProductCategoryDistribution[]; loading: boolean }) {
  if (!data?.length) return <ChartPlaceholder loading={loading} />;
  const categories = data.map((item, index) => ({ ...item, color: PRODUCT_COLORS[index % PRODUCT_COLORS.length] }));
  const total = categories.reduce((sum, item) => sum + item.total, 0);
  let offset = 0;
  const segments = categories.map(item => {
    const length = total ? item.total / total * 100 : 0;
    const segment = { ...item, length, offset };
    offset += length;
    return segment;
  });
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-5">
      <svg viewBox="0 0 200 200" className="mx-auto h-[185px] w-[185px] shrink-0" role="img" aria-label={`Phân bố ${NUMBER.format(total)} sản phẩm: ${categories.map(item => `${item.categoryName}: ${NUMBER.format(item.total)}`).join("; ")}`}>
        <circle cx="100" cy="100" r="77" fill="none" stroke="#f1f5f9" strokeWidth="23" />
        {segments.filter(item => item.length > 0).map(item => (
          <circle key={item.categoryId} cx="100" cy="100" r="77" fill="none" pathLength="100" stroke={item.color} strokeWidth="23" strokeDasharray={`${item.length} ${Math.max(0, 100 - item.length)}`} strokeDashoffset={-item.offset} transform="rotate(-90 100 100)" className="transition-opacity hover:opacity-75">
            <title>{item.categoryName}: {NUMBER.format(item.total)} ({item.length.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%)</title>
          </circle>
        ))}
        <text x="100" y="97" textAnchor="middle" fill="#0f172a" fontSize="23" fontWeight="700">{NUMBER.format(total)}</text>
        <text x="100" y="118" textAnchor="middle" fill="#64748b" fontSize="11">Sản phẩm</text>
      </svg>
      <div className="w-full space-y-2 overflow-y-auto max-h-[300px]" style={{ scrollbarWidth: "thin" }}>
        {categories.map(item => (
          <div key={item.categoryId} className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/50 px-3 py-2.5 transition-colors hover:border-blue-100 hover:bg-blue-50/50">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />
            <p className="min-w-0 flex-1 break-words text-xs font-semibold text-slate-700">{item.categoryName}</p>
            <span className="text-sm font-bold tabular-nums text-slate-800">{NUMBER.format(item.total)}</span>
            <span className="w-[54px] shrink-0 text-right text-xs tabular-nums text-slate-500">{(total ? item.total / total * 100 : 0).toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%</span>
          </div>
        ))}
      </div>
      <p className="w-full text-xs leading-5 text-slate-500">Các danh mục có sản phẩm trong danh sách hiện tại.</p>
    </div>
  );
}

function ProductBrandChart({ data, loading }: { data?: ProductBrandDistribution[]; loading: boolean }) {
  if (!data?.length) return <ChartPlaceholder loading={loading} />;
  const brands = [...data].sort((a, b) => b.total - a.total || a.brandName.localeCompare(b.brandName, "vi")).slice(0, 10);
  const max = Math.max(1, ...brands.map(item => item.total));
  return (
    <div className="flex flex-1 flex-col justify-center gap-3">
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
        <span className="rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">Top {brands.length} thương hiệu</span>
        <span className="text-xs text-slate-500">Đơn vị: sản phẩm</span>
      </div>
      <div className="space-y-2.5">
        {brands.map((item, index) => (
          <div key={item.brandId} className="group rounded-xl border border-transparent px-2 py-1.5 transition-colors hover:border-blue-100 hover:bg-blue-50/50" title={`${item.brandName}: ${NUMBER.format(item.total)} sản phẩm`}>
            <div className="mb-2 flex items-center gap-2.5">
              <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg text-xs font-bold tabular-nums ${index === 0 ? "bg-blue-100 text-blue-700" : "bg-slate-100 text-slate-500"}`}>{index + 1}</span>
              <span className="min-w-0 flex-1 break-words text-sm font-semibold text-slate-700">{item.brandName}</span>
              <span className="shrink-0 text-sm font-bold tabular-nums text-slate-900">{NUMBER.format(item.total)}</span>
            </div>
            <div className="h-2.5 overflow-hidden rounded-full bg-slate-100" role="img" aria-label={`${item.brandName}: ${NUMBER.format(item.total)} sản phẩm`}>
              <div className={`h-full rounded-full transition-colors group-hover:bg-blue-600 ${index === 0 ? "bg-blue-600" : "bg-blue-400"}`} style={{ width: `${item.total / max * 100}%` }} />
            </div>
          </div>
        ))}
      </div>
      <p className="text-xs leading-5 text-slate-500">Xếp hạng theo số sản phẩm, không phải số lượng bán ra.</p>
    </div>
  );
}

function ProductVariantChart({ data, loading }: { data?: ProductVariantDistribution[]; loading: boolean }) {
  if (!data?.length) return <ChartPlaceholder loading={loading} />;
  const categories = [...data].sort((a, b) => b.total - a.total || a.categoryName.localeCompare(b.categoryName, "vi"));
  const max = Math.max(0, ...categories.map(item => item.total));
  const rawStep = Math.max(1, max / 4);
  const power = 10 ** Math.floor(Math.log10(rawStep));
  const step = Math.ceil(rawStep / power) * power;
  const yMax = step * 4;
  const left = 78, right = 24, top = 30, bottom = 232;
  const width = Math.max(500, left + right + categories.length * 145);
  const slot = (width - left - right) / categories.length;
  const barWidth = Math.min(65, slot * .48);
  const total = categories.reduce((sum, item) => sum + item.total, 0);
  return (
    <div className="flex flex-1 flex-col justify-center">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div><p className="text-xs text-slate-500">Tổng biến thể theo danh mục</p><p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">{NUMBER.format(total)}</p></div>
        <span className="inline-flex items-center gap-2 text-xs font-medium text-slate-600"><span className="h-2.5 w-2.5 rounded-sm bg-violet-500" />Biến thể</span>
      </div>
      <div className="overflow-x-auto overscroll-x-contain" style={{ scrollbarWidth: "thin" }}>
        <svg viewBox={`0 0 ${width} 278`} style={{ minWidth: `${width}px` }} className="block h-auto w-full" role="img" aria-label={`Biến thể theo danh mục: ${categories.map(item => `${item.categoryName}: ${NUMBER.format(item.total)}`).join("; ")}`}>
          {Array.from({ length: 5 }, (_, index) => {
            const value = step * index;
            const y = bottom - value / yMax * (bottom - top);
            return <g key={index}>
              <line x1={left} y1={y} x2={width - right} y2={y} stroke={index === 0 ? "#cbd5e1" : "#e2e8f0"} strokeDasharray={index === 0 ? undefined : "4 4"} />
              <text x={left - 9} y={y + 4} textAnchor="end" fontSize="11" fill="#64748b">{NUMBER.format(value)}</text>
            </g>;
          })}
          {categories.map((item, index) => {
            const x = left + (index + .5) * slot;
            const h = item.total / yMax * (bottom - top);
            const label = item.categoryName.length > 19 ? `${item.categoryName.slice(0, 18)}…` : item.categoryName;
            return <g key={item.categoryId} className="group">
              <title>{item.categoryName}: {NUMBER.format(item.total)} biến thể</title>
              <rect x={x - slot / 2 + 3} y={top - 8} width={slot - 6} height={bottom - top + 16} rx="8" fill="transparent" className="transition-colors group-hover:fill-violet-50" />
              <rect x={x - barWidth / 2} y={bottom - h} width={barWidth} height={h} rx={Math.min(7, h / 2)} fill="#a78bfa" className="transition-colors group-hover:fill-violet-600" />
              <text x={x} y={bottom - h - 9} fontSize="12" fontWeight="600" fill="#334155" textAnchor="middle">{NUMBER.format(item.total)}</text>
              <text x={x} y={bottom + 22} fontSize="11" fill="#64748b" textAnchor="middle">{label}</text>
            </g>;
          })}
        </svg>
      </div>
      <p className="mt-2 text-xs leading-5 text-slate-500">Đếm các phần tử trong mảng variants, không phải số lượng tồn kho.</p>
    </div>
  );
}

// ============================================================
// PRODUCT SERVICE DASHBOARD SECTION
// ============================================================

function ProductDashboardSection({ notify }: { notify: (type: ToastData["type"], message: string) => void }) {
  const [data, setData] = useState<ProductDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const refresh = () => {
    setLoading(true);
    setError(null);
    setRevision(value => value + 1);
  };

  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      try {
        const response = await adminDashboardService.getProductDashboard(controller.signal);
        if (controller.signal.aborted) return;
        setData(validateProductResponse(response));
        setError(null);
        if (revision > 0) notify("success", "Đã cập nhật thống kê Product Service.");
      } catch (error) {
        if (controller.signal.aborted) return;
        const message = errorMessage(error, "Product Service");
        setError(message);
        notify("error", message);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    void load();
    return () => controller.abort();
  }, [revision, notify]);

  const summary = data?.summary;
  return (
    <section aria-labelledby="product-dashboard-heading" className="space-y-5 border-t border-slate-200 pt-6" aria-busy={loading}>
      <div className={`${CARD} flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between`}>
        <div className="flex items-start gap-3">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-blue-100 bg-blue-50 text-blue-600"><Package size={23} /></span>
          <div className="min-w-0">
            <h2 id="product-dashboard-heading" className="text-lg font-bold text-slate-800">Thống kê sản phẩm</h2>
            <p className="mt-1 text-sm leading-5 text-slate-500">Tổng quan danh mục, thương hiệu và biến thể sản phẩm.</p>
          </div>
        </div>
        <div className="flex flex-col items-start gap-2 sm:items-end">
          <button type="button" disabled={loading} onClick={refresh} className={BUTTON}><RefreshCw size={16} className={loading ? "animate-spin" : ""} />{loading ? "Đang cập nhật" : "Làm mới"}</button>
          {data && <p className="flex items-center gap-1.5 text-xs text-slate-500"><Clock size={13} />Cập nhật: {formatDate(data.generatedAt)}</p>}
        </div>
      </div>
      {error && <div role="alert" className="flex flex-wrap items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
        <AlertCircle size={19} className="mt-0.5 shrink-0" />
        <div className="min-w-0 flex-1 break-words"><p className="font-semibold">{error}</p>{data && <p className="mt-1 text-xs">Đang hiển thị dữ liệu từ lần cập nhật thành công gần nhất.</p>}</div>
        <button type="button" onClick={refresh} disabled={loading} className="font-semibold underline underline-offset-2 disabled:opacity-50">Thử lại</button>
      </div>}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard title="Tổng sản phẩm" value={summary?.totalProducts} description="Toàn bộ sản phẩm trong danh mục" icon={<Package size={22} />} tone="bg-blue-50 text-blue-600" loading={loading} />
        <StatCard title="Tổng biến thể" value={summary?.totalVariants} description="Số biến thể SKU trong danh mục" icon={<Layers size={22} />} tone="bg-violet-50 text-violet-600" loading={loading} />
        <StatCard title="Tổng thương hiệu" value={summary?.totalBrands} description="Toàn bộ thương hiệu" icon={<Tag size={22} />} tone="bg-emerald-50 text-emerald-600" loading={loading} />
        <StatCard title="Tổng danh mục" value={summary?.totalCategories} description="Các danh mục sản phẩm" icon={<LayoutGrid size={22} />} tone="bg-amber-50 text-amber-600" loading={loading} />
      </div>
      <div className="grid grid-cols-1 items-stretch gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.55fr)]">
        <ChartCard title="Phân bố sản phẩm theo danh mục" description="Số lượng và tỷ lệ sản phẩm theo danh mục" icon={<PieChart size={20} />}>
          <ProductCategoryChart data={data?.charts.categoryDistribution} loading={loading} />
        </ChartCard>
        <ChartCard title="Top 10 thương hiệu" description="Các thương hiệu có nhiều sản phẩm nhất" icon={<Tag size={20} />}>
          <ProductBrandChart data={data?.charts.brandDistribution} loading={loading} />
        </ChartCard>
        <div className="min-w-0 xl:col-span-2">
          <ChartCard title="Biến thể theo danh mục" description="Tổng số biến thể sản phẩm trong từng danh mục" icon={<BarChart3 size={20} />}>
            <ProductVariantChart data={data?.charts.variantDistribution} loading={loading} />
          </ChartCard>
        </div>
      </div>
    </section>
  );
}

// ============================================================
// INVENTORY SERVICE — SERIAL STATUS DISTRIBUTION
// ============================================================

const SERIAL_COLORS: Record<string, string> = {
  AVAILABLE: "#10b981", RESERVED: "#f59e0b", CANCELLED: "#94a3b8", SOLD: "#3b82f6",
};

function InventorySerialChart({ data, loading }: { data?: InventorySerialStatusDistribution[]; loading: boolean }) {
  if (!data?.length) return <ChartPlaceholder loading={loading} />;
  const serials = data.map((item, index) => ({
    ...item, color: SERIAL_COLORS[item.status] || OTHER_COLORS[index % OTHER_COLORS.length],
  }));
  const total = serials.reduce((sum, item) => sum + item.total, 0);
  let offset = 0;
  const segments = serials.map(item => {
    const length = total ? item.total / total * 100 : 0;
    const segment = { ...item, length, offset };
    offset += length;
    return segment;
  });
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-5">
      <svg viewBox="0 0 200 200" className="mx-auto h-[185px] w-[185px] shrink-0" role="img" aria-label={`Phân bố ${NUMBER.format(total)} serial: ${serials.map(item => `${item.label}: ${NUMBER.format(item.total)}`).join("; ")}`}>
        <circle cx="100" cy="100" r="77" fill="none" stroke="#f1f5f9" strokeWidth="23" />
        {segments.filter(item => item.length > 0).map(item => (
          <circle key={item.status} cx="100" cy="100" r="77" fill="none" pathLength="100" stroke={item.color} strokeWidth="23" strokeDasharray={`${item.length} ${Math.max(0, 100 - item.length)}`} strokeDashoffset={-item.offset} transform="rotate(-90 100 100)" className="transition-opacity hover:opacity-75">
            <title>{item.label}: {NUMBER.format(item.total)} ({item.length.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%)</title>
          </circle>
        ))}
        <text x="100" y="97" textAnchor="middle" fill="#0f172a" fontSize="23" fontWeight="700">{NUMBER.format(total)}</text>
        <text x="100" y="118" textAnchor="middle" fill="#64748b" fontSize="11">Tổng serial</text>
      </svg>
      <div className="w-full space-y-2">
        {serials.map(item => (
          <div key={item.status} className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/50 px-3 py-2.5 transition-colors hover:border-blue-100 hover:bg-blue-50/50">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />
            <div className="min-w-0 flex-1"><p className="break-words text-xs font-semibold text-slate-700">{item.label}</p><p className="mt-0.5 break-words text-[11px] text-slate-500">{item.status}</p></div>
            <span className="text-sm font-bold tabular-nums text-slate-800">{NUMBER.format(item.total)}</span>
            <span className="w-[54px] shrink-0 text-right text-xs tabular-nums text-slate-500">{(total ? item.total / total * 100 : 0).toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%</span>
          </div>
        ))}
      </div>
      <p className="w-full text-xs leading-5 text-slate-500">Bao gồm serial đã bán và đã hủy đặt; không phải tổng số lượng tồn kho hiện tại.</p>
    </div>
  );
}

// ============================================================
// INVENTORY SERVICE — MONTHLY IMPORT / EXPORT CHART
// ============================================================

function InventoryMovementChart({ data, loading }: { data?: InventoryStockMovement[]; loading: boolean }) {
  if (!data?.length) return <ChartPlaceholder loading={loading} />;
  const points = [...data].sort((a, b) => a.year - b.year || a.month - b.month);
  const totalImport = points.reduce((sum, item) => sum + item.importQuantity, 0);
  const totalExport = points.reduce((sum, item) => sum + item.exportQuantity, 0);
  const maxValue = Math.max(0, ...points.map(item => Math.max(item.importQuantity, item.exportQuantity)));
  const rawStep = Math.max(1, maxValue / 4);
  const power = 10 ** Math.floor(Math.log10(rawStep));
  const step = Math.ceil(rawStep / power) * power;
  const yMax = step * 4;
  const left = 80, right = 22, top = 34, bottom = 252;
  const width = Math.max(860, left + right + points.length * 68);
  const height = 294;
  const slot = (width - left - right) / points.length;
  const barWidth = Math.min(24, slot * .32);
  const gap = 5;
  return (
    <div className="flex flex-1 flex-col justify-center gap-4">
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl border border-emerald-100 bg-emerald-50/60 p-3 transition-colors hover:bg-emerald-50">
          <p className="flex items-center gap-2 text-xs font-semibold text-emerald-700"><span className="h-2.5 w-2.5 shrink-0 rounded-sm bg-emerald-500" />Tổng nhập kho trong kỳ</p>
          <p className="mt-2 break-words text-xl font-bold tabular-nums text-emerald-800 sm:text-2xl">{NUMBER.format(totalImport)}</p>
        </div>
        <div className="rounded-xl border border-blue-100 bg-blue-50/60 p-3 transition-colors hover:bg-blue-50">
          <p className="flex items-center gap-2 text-xs font-semibold text-blue-700"><span className="h-2.5 w-2.5 shrink-0 rounded-sm bg-blue-500" />Tổng xuất kho trong kỳ</p>
          <p className="mt-2 break-words text-xl font-bold tabular-nums text-blue-800 sm:text-2xl">{NUMBER.format(totalExport)}</p>
        </div>
      </div>
      <div className="overflow-x-auto overscroll-x-contain" style={{ scrollbarWidth: "thin" }}>
        <svg viewBox={`0 0 ${width} ${height}`} style={{ minWidth: `${width}px` }} className="block h-auto w-full" role="img" aria-label={`Nhập xuất kho theo tháng: ${points.map(item => `${item.label}: nhập ${NUMBER.format(item.importQuantity)}, xuất ${NUMBER.format(item.exportQuantity)}`).join("; ")}`}>
          {Array.from({ length: 5 }, (_, index) => {
            const value = step * index;
            const y = bottom - value / yMax * (bottom - top);
            return <g key={index}>
              <line x1={left} y1={y} x2={width - right} y2={y} stroke={index === 0 ? "#cbd5e1" : "#e2e8f0"} strokeDasharray={index === 0 ? undefined : "4 4"} />
              <text x={left - 9} y={y + 4} textAnchor="end" fontSize="11" fill="#64748b">{NUMBER.format(value)}</text>
            </g>;
          })}
          {points.map((item, index) => {
            const x = left + (index + .5) * slot;
            const inHeight = item.importQuantity / yMax * (bottom - top);
            const outHeight = item.exportQuantity / yMax * (bottom - top);
            return <g key={`${item.year}-${item.month}`} className="group">
              <title>{item.label}: nhập {NUMBER.format(item.importQuantity)}, xuất {NUMBER.format(item.exportQuantity)}</title>
              <rect x={x - slot / 2 + 2} y={top - 8} width={slot - 4} height={bottom - top + 16} rx="7" fill="transparent" className="transition-colors group-hover:fill-blue-50" />
              <rect x={x - gap / 2 - barWidth} y={bottom - inHeight} width={barWidth} height={inHeight} rx={Math.min(4, inHeight / 2)} fill="#34d399" className="transition-colors group-hover:fill-emerald-600" />
              <rect x={x + gap / 2} y={bottom - outHeight} width={barWidth} height={outHeight} rx={Math.min(4, outHeight / 2)} fill="#60a5fa" className="transition-colors group-hover:fill-blue-600" />
              <text x={x} y={bottom + 22} fontSize="11" fill="#64748b" textAnchor="middle">{item.label}</text>
            </g>;
          })}
        </svg>
      </div>
      <p className="text-xs leading-5 text-slate-500">Đơn vị: sản phẩm. Chỉ tính IMPORT và EXPORT, không tính chuyển kho nội bộ hoặc điều chỉnh tồn kho. Tháng hiện tại tính đến thời điểm cập nhật (UTC+7).</p>
    </div>
  );
}

// ============================================================
// INVENTORY SERVICE — STOCK DISTRIBUTION BY BRANCH
// Biểu đồ thanh ngang hỗ trợ cả số lượng tồn kho âm.
// ============================================================

function InventoryBranchChart({ data, loading }: { data?: InventoryBranchStockDistribution[]; loading: boolean }) {
  if (!data?.length) return <ChartPlaceholder loading={loading} message="Chưa có kho nào trong hệ thống." />;
  const branches = [...data].sort((a, b) => b.total - a.total || a.branchId - b.branchId);
  const min = Math.min(0, ...branches.map(item => item.total));
  const max = Math.max(0, ...branches.map(item => item.total));
  const range = max - min || 1;
  const zero = -min / range * 100;
  const total = branches.reduce((sum, item) => sum + item.total, 0);
  return (
    <div className="flex flex-1 flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><p className="text-xs text-slate-500">Tổng tồn kho theo chi nhánh</p><p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">{NUMBER.format(total)}</p></div>
        <span className="rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">{NUMBER.format(branches.length)} kho</span>
      </div>
      <div className="max-h-[360px] space-y-2 overflow-y-auto pr-1" style={{ scrollbarWidth: "thin" }}>
        {branches.map(item => (
          <div key={item.inventoryId} className="group rounded-xl border border-transparent px-2 py-2 transition-colors hover:border-blue-100 hover:bg-blue-50/50" title={`${item.branchName}: ${NUMBER.format(item.total)} sản phẩm`}>
            <div className="mb-2 flex items-center gap-2.5">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-blue-50 text-blue-600"><Warehouse size={16} /></span>
              <div className="min-w-0 flex-1"><p className="break-words text-sm font-semibold text-slate-700">{item.branchName}</p><p className="mt-0.5 text-[11px] text-slate-500">Kho #{item.inventoryId}</p></div>
              <span className={`shrink-0 text-sm font-bold tabular-nums ${item.total < 0 ? "text-rose-600" : "text-slate-900"}`}>{NUMBER.format(item.total)}</span>
            </div>
            <div className="relative h-2.5 overflow-hidden rounded-full bg-slate-100" role="img" aria-label={`${item.branchName}: ${NUMBER.format(item.total)} sản phẩm`}>
              <div className={`absolute inset-y-0 rounded-full transition-colors ${item.total < 0 ? "bg-rose-400 group-hover:bg-rose-500" : "bg-cyan-400 group-hover:bg-cyan-600"}`} style={{ left: `${item.total < 0 ? zero + item.total / range * 100 : zero}%`, width: `${Math.abs(item.total) / range * 100}%` }} />
              {min < 0 && max > 0 && <span className="absolute inset-y-0 w-px bg-slate-500" style={{ left: `${zero}%` }} />}
            </div>
          </div>
        ))}
      </div>
      <p className="mt-auto text-xs leading-5 text-slate-500">Đơn vị: sản phẩm. Tên chi nhánh lấy từ API Inventory Service; không cộng thêm số lượng serial. Giá trị âm (nếu có) được hiển thị bằng màu đỏ để dễ phát hiện sai lệch.</p>
    </div>
  );
}

// ============================================================
// INVENTORY SERVICE — LOW STOCK ALERT TABLE
// ============================================================

function InventoryLowStockTable({ data, loading }: { data?: InventoryLowStockAlert; loading: boolean }) {
  if (!data) return <ChartPlaceholder loading={loading} />;
  const items = [...data.items].sort((a, b) => a.quantity - b.quantity || a.inventoryId - b.inventoryId || a.inventorySkuId - b.inventorySkuId);
  const th = "whitespace-nowrap border-b-2 border-blue-200 bg-blue-50 px-4 py-3 text-left text-xs font-semibold text-slate-700";
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-100 bg-amber-50/60 p-3.5">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white text-amber-600"><AlertTriangle size={20} /></span>
          <div><p className="text-sm font-bold text-slate-800">{NUMBER.format(data.total)} bản ghi tồn kho cần theo dõi</p><p className="mt-1 text-xs text-slate-600">Ngưỡng cảnh báo: ≤ {NUMBER.format(data.threshold)} sản phẩm tại mỗi kho.</p></div>
        </div>
        <span className="rounded-lg border border-amber-200 bg-white px-3 py-1.5 text-xs font-semibold text-amber-700">Hiển thị {NUMBER.format(items.length)}/{NUMBER.format(data.total)}</span>
      </div>
      {items.length === 0 ? (
        <div className="flex min-h-[140px] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-200 p-5 text-center">
          {data.total === 0 ? <CheckCircle2 size={30} className="text-emerald-500" /> : <AlertCircle size={30} className="text-amber-500" />}
          <p className="text-sm font-medium text-slate-700">{data.total === 0 ? "Không có bản ghi tồn kho nào cần cảnh báo." : "API chưa trả về chi tiết bản ghi cảnh báo."}</p>
        </div>
      ) : (
        <div className="max-h-[430px] overflow-auto rounded-xl border border-slate-200" style={{ scrollbarWidth: "thin" }}>
          <table className="w-full min-w-[760px] border-separate border-spacing-0 text-left text-sm">
            <thead className="sticky top-0 z-10">
              <tr>
                <th scope="col" className={th}><span className="flex items-center gap-2"><Tag size={16} className="text-blue-600" />Mã SKU</span></th>
                <th scope="col" className={th}><span className="flex items-center gap-2"><Warehouse size={16} className="text-blue-600" />Kho</span></th>
                <th scope="col" className={th}><span className="flex items-center gap-2"><LayoutGrid size={16} className="text-blue-600" />Chi nhánh</span></th>
                <th scope="col" className={`${th} text-right`}><span className="flex items-center justify-end gap-2"><Boxes size={16} className="text-blue-600" />Tồn kho</span></th>
                <th scope="col" className={th}><span className="flex items-center gap-2"><AlertTriangle size={16} className="text-blue-600" />Trạng thái</span></th>
              </tr>
            </thead>
            <tbody>
              {items.map(item => {
                const out = item.status === "OUT_OF_STOCK";
                return <tr key={`${item.inventoryId}-${item.inventorySkuId}`} className="bg-white transition-colors even:bg-slate-50/60 hover:bg-blue-50/80 [&>td]:border-b [&>td]:border-slate-100 last:[&>td]:border-b-0">
                  <td className="max-w-[280px] break-words px-4 py-3.5 font-semibold text-slate-800">{item.sku}</td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-slate-600">#{item.inventoryId}</td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-slate-600">#{item.branchId}</td>
                  <td className={`px-4 py-3.5 text-right font-bold tabular-nums ${out ? "text-rose-600" : "text-amber-700"}`}>{NUMBER.format(item.quantity)}</td>
                  <td className="whitespace-nowrap px-4 py-3.5"><span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${out ? "border-rose-200 bg-rose-50 text-rose-700" : "border-amber-200 bg-amber-50 text-amber-700"}`}><span className={`h-1.5 w-1.5 rounded-full ${out ? "bg-rose-500" : "bg-amber-500"}`} />{out ? "Hết hàng" : "Sắp hết hàng"}</span></td>
                </tr>;
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-xs leading-5 text-slate-500">Cảnh báo dựa trên bản ghi tồn kho từng SKU tại từng kho, không phải số SKU hết hàng toàn hệ thống. {items.length < data.total ? "API chỉ trả về các bản ghi ưu tiên; còn cảnh báo khác chưa hiển thị." : "Đang hiển thị toàn bộ bản ghi cảnh báo do API trả về."}</p>
    </div>
  );
}

// ============================================================
// INVENTORY SERVICE DASHBOARD SECTION
// ============================================================

function InventoryDashboardSection({ notify }: { notify: (type: ToastData["type"], message: string) => void }) {
  const [data, setData] = useState<InventoryDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const refresh = () => {
    setLoading(true);
    setError(null);
    setRevision(value => value + 1);
  };

  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      try {
        const response = await adminDashboardService.getInventoryDashboard(controller.signal);
        if (controller.signal.aborted) return;
        setData(validateInventoryResponse(response));
        setError(null);
        if (revision > 0) notify("success", "Đã cập nhật thống kê Inventory Service.");
      } catch (error) {
        if (controller.signal.aborted) return;
        const message = errorMessage(error, "Inventory Service");
        setError(message);
        notify("error", message);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    void load();
    return () => controller.abort();
  }, [revision, notify]);

  const summary = data?.summary;
  return (
    <section aria-labelledby="inventory-dashboard-heading" className="space-y-5 border-t border-slate-200 pt-6" aria-busy={loading}>
      <div className={`${CARD} flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between`}>
        <div className="flex items-start gap-3">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-blue-100 bg-blue-50 text-blue-600"><Warehouse size={23} /></span>
          <div className="min-w-0">
            <h2 id="inventory-dashboard-heading" className="text-lg font-bold text-slate-800">Thống kê tồn kho</h2>
            <p className="mt-1 text-sm leading-5 text-slate-500">Theo dõi số lượng tồn kho, serial, hoạt động nhập xuất và cảnh báo thiếu hàng.</p>
          </div>
        </div>
        <div className="flex flex-col items-start gap-2 sm:items-end">
          <button type="button" disabled={loading} onClick={refresh} className={BUTTON}><RefreshCw size={16} className={loading ? "animate-spin" : ""} />{loading ? "Đang cập nhật" : "Làm mới"}</button>
          {data && <p className="flex items-center gap-1.5 text-xs text-slate-500"><Clock size={13} />Cập nhật: {formatDate(data.generatedAt)}</p>}
        </div>
      </div>
      {error && <div role="alert" className="flex flex-wrap items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
        <AlertCircle size={19} className="mt-0.5 shrink-0" />
        <div className="min-w-0 flex-1 break-words"><p className="font-semibold">{error}</p>{data && <p className="mt-1 text-xs">Đang hiển thị dữ liệu từ lần cập nhật thành công gần nhất.</p>}</div>
        <button type="button" onClick={refresh} disabled={loading} className="font-semibold underline underline-offset-2 disabled:opacity-50">Thử lại</button>
      </div>}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        <StatCard title="Tổng số kho" value={summary?.totalWarehouses} description="Kho hàng trong hệ thống" icon={<Warehouse size={22} />} tone="bg-blue-50 text-blue-600" loading={loading} />
        <StatCard title="Tổng SKU trong kho" value={summary?.totalSkus} description="Mã SKU đã đăng ký tại Inventory" icon={<Layers size={22} />} tone="bg-violet-50 text-violet-600" loading={loading} />
        <StatCard title="Tổng số lượng tồn kho" value={summary?.totalStockQuantity} description="Tổng số lượng từ InventoryStock" icon={<Boxes size={22} />} tone="bg-cyan-50 text-cyan-600" loading={loading} />
        <StatCard title="Serial có sẵn" value={summary?.availableSerials} description="Trạng thái AVAILABLE" icon={<PackageCheck size={22} />} tone="bg-emerald-50 text-emerald-600" loading={loading} />
        <StatCard title="Serial đang giữ hàng" value={summary?.reservedSerials} description="Trạng thái RESERVED" icon={<Package size={22} />} tone="bg-amber-50 text-amber-600" loading={loading} />
        <StatCard title="SKU hết hàng" value={summary?.outOfStockSkus} description="Hết hàng trên toàn hệ thống kho" icon={<PackageX size={22} />} tone="bg-rose-50 text-rose-600" loading={loading} />
      </div>
      <div className="grid grid-cols-1 items-stretch gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <ChartCard title="Hoạt động nhập xuất kho" description="Số lượng nhập và xuất trong 12 tháng gần nhất" icon={<ArrowDownUp size={20} />}>
          <InventoryMovementChart data={data?.charts.stockMovement} loading={loading} />
        </ChartCard>
        <ChartCard title="Phân bố trạng thái Serial" description="Số lượng và tỷ lệ serial theo trạng thái" icon={<PieChart size={20} />}>
          <InventorySerialChart data={data?.charts.serialStatusDistribution} loading={loading} />
        </ChartCard>
        <div className="min-w-0 xl:col-span-2">
          <ChartCard title="Tồn kho theo chi nhánh" description="Số lượng tồn kho tại từng kho trong hệ thống" icon={<BarChart3 size={20} />}>
            <InventoryBranchChart data={data?.charts.branchStockDistribution} loading={loading} />
          </ChartCard>
        </div>
        <div className="min-w-0 xl:col-span-2">
          <ChartCard title="Cảnh báo tồn kho thấp" description="Các bản ghi SKU hết hàng hoặc sắp hết hàng tại từng kho" icon={<AlertTriangle size={20} />}>
            <InventoryLowStockTable data={data?.alerts.lowStock} loading={loading} />
          </ChartCard>
        </div>
      </div>
    </section>
  );
}

// ============================================================
// ORDER SERVICE — RESPONSE VALIDATION & FORMATTERS
// ============================================================

function isOrderMoney(value: unknown): value is string {
  return typeof value === "string" && /^\d+(?:\.\d+)?$/.test(value) && Number.isFinite(Number(value));
}

function formatOrderMoney(value: string): string {
  // Giữ nguyên độ chính xác Decimal của BE khi hiển thị tiền.
  const [integer, fraction = ""] = value.split(".");
  const whole = integer.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const decimals = fraction.replace(/0+$/, "");
  return `${whole}${decimals ? `,${decimals}` : ""} ₫`;
}

function validateOrderResponse(response: OrderDashboardResponse): OrderDashboardData {
  const data = response?.data;
  const summary = data?.summary;
  const growth = data?.charts?.orderGrowth;
  const revenue = data?.charts?.revenueGrowth;
  const statuses = data?.charts?.statusDistribution;
  const delivery = data?.charts?.deliveryMethodDistribution;
  const products = data?.charts?.bestSellingProducts;
  const validMonth = (item: { year: number; month: number; label: string }) =>
    item && Number.isInteger(item.year) && Number.isInteger(item.month) &&
    item.month >= 1 && item.month <= 12 && typeof item.label === "string";

  if (response?.success !== true || !summary ||
    ![summary.totalOrders, summary.newOrdersThisMonth, summary.pendingOrders,
      summary.processingOrders, summary.completedOrders, summary.cancelledOrders,
      summary.failedOrders].every(isCount) || !isOrderMoney(summary.totalRevenue) ||
    !Array.isArray(growth) || !growth.every(item => validMonth(item) && isCount(item.total)) ||
    !Array.isArray(revenue) || !revenue.every(item => validMonth(item) && isOrderMoney(item.revenue)) ||
    !Array.isArray(statuses) || !statuses.every(item => item && typeof item.status === "string" &&
      typeof item.label === "string" && isCount(item.total)) ||
    !Array.isArray(delivery) || !delivery.every(item => item && typeof item.method === "string" &&
      typeof item.label === "string" && isCount(item.total)) ||
    !Array.isArray(products) || !products.every(item => item && typeof item.sku === "string" &&
      typeof item.productName === "string" && typeof item.productImage === "string" && isCount(item.quantity)) ||
    typeof data.generatedAt !== "string" || !Number.isFinite(Date.parse(data.generatedAt))) {
    throw new Error("Dữ liệu thống kê Order Service không hợp lệ.");
  }
  return data;
}

// ============================================================
// ORDER SERVICE — REVENUE CARD & MONTHLY CHARTS
// ============================================================

function OrderRevenueCard({ value, loading }: { value?: string; loading: boolean }) {
  return (
    <article className={`${CARD} group flex h-full flex-col gap-4 p-5 transition-all duration-200 hover:border-emerald-200 hover:shadow-md motion-safe:hover:-translate-y-1`}>
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-semibold leading-5 text-slate-600">Tổng doanh thu</p>
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-600 transition-transform motion-safe:group-hover:scale-110"><Banknote size={22} /></span>
      </div>
      {loading && value === undefined ? (
        <div role="status" aria-label="Đang tải" className="h-9 w-32 rounded-lg bg-slate-100 motion-safe:animate-pulse" />
      ) : (
        <p className="break-words text-2xl font-bold tracking-tight text-emerald-700 tabular-nums sm:text-3xl">{value === undefined ? "—" : formatOrderMoney(value)}</p>
      )}
      <p className="mt-auto text-xs leading-5 text-slate-500">Đơn hoàn thành và đã thanh toán, gồm phí vận chuyển</p>
    </article>
  );
}

const ORDER_COMPACT = new Intl.NumberFormat("vi-VN", { notation: "compact", maximumFractionDigits: 2 });

type OrderMonthlyPoint = { year: number; month: number; label: string; value: number; display: string };

function OrderMonthlyChart({ points, loading, mode }: {
  points?: OrderMonthlyPoint[]; loading: boolean; mode: "revenue" | "orders";
}) {
  if (!points?.length) return <ChartPlaceholder loading={loading} />;
  const revenue = mode === "revenue";
  const sorted = [...points].sort((a, b) => a.year - b.year || a.month - b.month);
  const max = Math.max(0, ...sorted.map(item => item.value));
  const rawStep = Math.max(1, max / 4);
  const power = 10 ** Math.floor(Math.log10(rawStep));
  const step = Math.ceil(rawStep / power) * power;
  const yMax = step * 4;
  const left = 92, right = 24, top = 32, bottom = 238;
  const width = Math.max(760, left + right + sorted.length * 64);
  const slot = (width - left - right) / sorted.length;
  const barWidth = Math.min(32, slot * .56);
  const coords = sorted.map((item, index) => ({ ...item,
    x: left + (index + .5) * slot,
    y: bottom - item.value / yMax * (bottom - top),
  }));
  const path = coords.map((item, index) => `${index === 0 ? "M" : "L"} ${item.x} ${item.y}`).join(" ");
  const area = `${path} L ${coords[coords.length - 1].x} ${bottom} L ${coords[0].x} ${bottom} Z`;
  const axisLabel = (value: number) => revenue ? ORDER_COMPACT.format(value) : NUMBER.format(value);
  const latest = sorted[sorted.length - 1];
  return (
    <div className="flex flex-1 flex-col justify-center">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs text-slate-500">{revenue ? "Doanh thu" : "Đơn hàng"} tháng {latest.label}</p>
          <p className={`mt-1 break-words text-2xl font-bold tabular-nums ${revenue ? "text-emerald-700" : "text-slate-900"}`}>{latest.display}</p>
        </div>
        <span className="inline-flex items-center gap-2 text-xs font-medium text-slate-600">
          <span className={`h-2.5 w-2.5 rounded-sm ${revenue ? "bg-emerald-500" : "bg-blue-500"}`} />
          {revenue ? "Doanh thu (VNĐ)" : "Số đơn hàng"}
        </span>
      </div>
      <div className="overflow-x-auto overscroll-x-contain" style={{ scrollbarWidth: "thin" }}>
        <svg viewBox={`0 0 ${width} 280`} style={{ minWidth: `${width}px` }} className="block h-auto w-full" role="img"
          aria-label={`${revenue ? "Doanh thu" : "Đơn hàng"} theo tháng: ${sorted.map(item => `${item.label}: ${item.display}`).join("; ")}`}>
          {Array.from({ length: 5 }, (_, index) => {
            const value = step * index;
            const y = bottom - value / yMax * (bottom - top);
            return <g key={index}>
              <line x1={left} y1={y} x2={width - right} y2={y} stroke={index === 0 ? "#cbd5e1" : "#e2e8f0"} strokeDasharray={index === 0 ? undefined : "4 4"} />
              <text x={left - 9} y={y + 4} textAnchor="end" fontSize="11" fill="#64748b">{axisLabel(value)}</text>
            </g>;
          })}
          {revenue && <>
            <path d={area} fill="#10b981" fillOpacity=".10" />
            <path d={path} fill="none" stroke="#059669" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
          </>}
          {coords.map((item, index) => (
            <g key={`${item.year}-${item.month}`} className="group">
              <title>{item.label}: {item.display}</title>
              <rect x={item.x - slot / 2 + 2} y={top - 8} width={slot - 4} height={bottom - top + 16} rx="7" fill="transparent" className="transition-colors group-hover:fill-slate-100/40" />
              {revenue ? <>
                <line x1={item.x} y1={top} x2={item.x} y2={bottom} stroke="#6ee7b7" strokeDasharray="4 4" className="opacity-0 group-hover:opacity-100" />
                <circle cx={item.x} cy={item.y} r="8" fill="#d1fae5" className="opacity-0 group-hover:opacity-100" />
                <circle cx={item.x} cy={item.y} r="4" fill="white" stroke="#059669" strokeWidth="2.5" />
              </> : <rect x={item.x - barWidth / 2} y={item.y} width={barWidth} height={bottom - item.y}
                rx={Math.min(5, (bottom - item.y) / 2)} fill={index === coords.length - 1 ? "#2563eb" : "#60a5fa"} className="transition-colors group-hover:fill-blue-600" />}
              <text x={item.x} y={item.y - 10} textAnchor="middle" fontSize="11" fontWeight="600" fill="#334155">{axisLabel(item.value)}</text>
              <text x={item.x} y={bottom + 21} textAnchor="middle" fontSize="11" fill="#64748b">{item.label}</text>
            </g>
          ))}
        </svg>
      </div>
      <p className="mt-2 text-xs leading-5 text-slate-500">{revenue ?
        "Theo tháng tạo đơn hàng (UTC+7), chỉ tính đơn COMPLETED và PAID. Không phải dòng tiền thực nhận theo tháng; số liệu có thể thay đổi khi đơn hoàn thành hoặc hoàn tiền." :
        "Tính toàn bộ đơn hàng theo tháng tạo (UTC+7). Tháng hiện tại tính đến thời điểm cập nhật."}</p>
    </div>
  );
}

function OrderGrowthChart({ data, loading }: { data?: OrderGrowth[]; loading: boolean }) {
  return <OrderMonthlyChart loading={loading} mode="orders" points={data?.map(item => ({ ...item, value: item.total, display: NUMBER.format(item.total) }))} />;
}

function OrderRevenueChart({ data, loading }: { data?: OrderRevenueGrowth[]; loading: boolean }) {
  // Chỉ chuyển Decimal sang number khi tính tọa độ SVG.
  return <OrderMonthlyChart loading={loading} mode="revenue" points={data?.map(item => ({ ...item, value: Number(item.revenue), display: formatOrderMoney(item.revenue) }))} />;
}

// ============================================================
// ORDER SERVICE — STATUS & DELIVERY DISTRIBUTION
// ============================================================

const ORDER_STATUS_COLORS: Record<string, string> = {
  PENDING: "#f59e0b", CONFIRMED: "#6366f1", PROCESSING: "#8b5cf6",
  READY_FOR_PICKUP: "#0891b2", SHIPPING: "#3b82f6", DELIVERED: "#14b8a6",
  COMPLETED: "#10b981", CANCELLED: "#94a3b8", FAILED: "#ef4444",
};
const ORDER_DELIVERY_COLORS: Record<string, string> = {
  HOME_DELIVERY: "#3b82f6", STORE_PICKUP: "#14b8a6",
};

type OrderDonutItem = { code: string; label: string; total: number; color: string };

function OrderDistributionChart({ data, loading }: { data?: OrderDonutItem[]; loading: boolean }) {
  if (!data?.length) return <ChartPlaceholder loading={loading} />;
  const total = data.reduce((sum, item) => sum + item.total, 0);
  let offset = 0;
  const segments = data.map(item => {
    const length = total ? item.total / total * 100 : 0;
    const segment = { ...item, length, offset };
    offset += length;
    return segment;
  });
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-5">
      <svg viewBox="0 0 200 200" className="mx-auto h-[185px] w-[185px] shrink-0" role="img" aria-label={`Tổng ${NUMBER.format(total)} đơn hàng: ${data.map(item => `${item.label}: ${NUMBER.format(item.total)}`).join("; ")}`}>
        <circle cx="100" cy="100" r="77" fill="none" stroke="#f1f5f9" strokeWidth="23" />
        {segments.filter(item => item.length > 0).map(item => (
          <circle key={item.code} cx="100" cy="100" r="77" fill="none" pathLength="100" stroke={item.color} strokeWidth="23" strokeDasharray={`${item.length} ${Math.max(0, 100 - item.length)}`} strokeDashoffset={-item.offset} transform="rotate(-90 100 100)" className="transition-opacity hover:opacity-75">
            <title>{item.label}: {NUMBER.format(item.total)} ({item.length.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%)</title>
          </circle>
        ))}
        <text x="100" y="97" textAnchor="middle" fill="#0f172a" fontSize="23" fontWeight="700">{NUMBER.format(total)}</text>
        <text x="100" y="118" textAnchor="middle" fill="#64748b" fontSize="11">Đơn hàng</text>
      </svg>
      <div className="w-full max-h-[340px] space-y-2 overflow-y-auto" style={{ scrollbarWidth: "thin" }}>
        {segments.map(item => (
          <div key={item.code} className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/50 px-3 py-2.5 transition-colors hover:border-blue-100 hover:bg-blue-50/50">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />
            <div className="min-w-0 flex-1"><p className="break-words text-xs font-semibold text-slate-700">{item.label}</p><p className="mt-0.5 break-words text-[11px] text-slate-500">{item.code}</p></div>
            <span className="text-sm font-bold tabular-nums text-slate-800">{NUMBER.format(item.total)}</span>
            <span className="w-[54px] shrink-0 text-right text-xs tabular-nums text-slate-500">{item.length.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function OrderStatusChart({ data, loading }: { data?: OrderStatusDistribution[]; loading: boolean }) {
  return <OrderDistributionChart loading={loading} data={data?.map((item, index) => ({ ...item, code: item.status, color: ORDER_STATUS_COLORS[item.status] || OTHER_COLORS[index % OTHER_COLORS.length] }))} />;
}

function OrderDeliveryChart({ data, loading }: { data?: OrderDeliveryMethodDistribution[]; loading: boolean }) {
  return <OrderDistributionChart loading={loading} data={data?.map((item, index) => ({ ...item, code: item.method, color: ORDER_DELIVERY_COLORS[item.method] || OTHER_COLORS[index % OTHER_COLORS.length] }))} />;
}

// ============================================================
// ORDER SERVICE — TOP 10 BEST SELLING SKU
// ============================================================

function orderProductImagePath(value: string): string | null {
  const path = value.trim();
  if (!path) return null;
  if (/^https?:\/\//i.test(path)) return path;
  if (/^[a-z][a-z\d+.-]*:/i.test(path) || path.startsWith("//")) return null;
  // Next.js public/product/... được phục vụ qua /product/...
  return `/${path.replace(/^\/+/, "").replace(/^public\//i, "")}`;
}

function OrderProductThumbnail({ image, name }: { image: string; name: string }) {
  const src = orderProductImagePath(image);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  return (
    <span className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-300">
      {src && failedSrc !== src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={name} loading="lazy" className="h-full w-full object-contain p-1" onError={() => setFailedSrc(src)} />
      ) : <Package size={22} aria-hidden="true" />}
    </span>
  );
}

function OrderBestSellingChart({ data, loading }: { data?: OrderBestSellingProduct[]; loading: boolean }) {
  if (!data?.length) return <ChartPlaceholder loading={loading} message="Chưa có SKU bán ra từ đơn hoàn thành và đã thanh toán." />;
  const products = [...data].sort((a, b) => b.quantity - a.quantity || a.sku.localeCompare(b.sku)).slice(0, 10);
  const max = Math.max(1, ...products.map(item => item.quantity));
  return (
    <div className="flex flex-1 flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">Top {products.length} SKU</span>
        <span className="text-xs text-slate-500">Đơn vị: sản phẩm đã bán</span>
      </div>
      <div className="max-h-[620px] space-y-2.5 overflow-y-auto pr-1" style={{ scrollbarWidth: "thin" }}>
        {products.map((item, index) => (
          <div key={item.sku} className="group flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/40 p-3 transition-colors hover:border-blue-100 hover:bg-blue-50/50" title={`${item.productName} · ${item.sku}: ${NUMBER.format(item.quantity)} sản phẩm`}>
            <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg text-xs font-bold tabular-nums ${index === 0 ? "bg-blue-100 text-blue-700" : "bg-slate-100 text-slate-500"}`}>{index + 1}</span>
            <OrderProductThumbnail image={item.productImage} name={item.productName} />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                <p className="min-w-0 flex-1 break-words text-sm font-semibold text-slate-700">{item.productName}</p>
                <p className="shrink-0 text-sm font-bold tabular-nums text-slate-900">{NUMBER.format(item.quantity)}</p>
              </div>
              <p className="mt-1 break-all text-[11px] text-slate-500">SKU: {item.sku}</p>
              <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-slate-200/70" role="img" aria-label={`${NUMBER.format(item.quantity)} sản phẩm đã bán`}>
                <div className={`h-full rounded-full transition-colors group-hover:bg-blue-600 ${index === 0 ? "bg-blue-600" : "bg-blue-400"}`} style={{ width: `${item.quantity / max * 100}%` }} />
              </div>
            </div>
          </div>
        ))}
      </div>
      <p className="text-xs leading-5 text-slate-500">Xếp hạng theo tổng số lượng đã bán của từng SKU trên toàn bộ lịch sử, chỉ tính đơn COMPLETED và PAID.</p>
    </div>
  );
}

// ============================================================
// ORDER SERVICE DASHBOARD SECTION
// ============================================================

function OrderDashboardSection({ notify }: { notify: (type: ToastData["type"], message: string) => void }) {
  const [data, setData] = useState<OrderDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const refresh = () => {
    setLoading(true);
    setError(null);
    setRevision(value => value + 1);
  };

  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      try {
        const response = await adminDashboardService.getOrderDashboard(controller.signal);
        if (controller.signal.aborted) return;
        setData(validateOrderResponse(response));
        setError(null);
        if (revision > 0) notify("success", "Đã cập nhật thống kê Order Service.");
      } catch (error) {
        if (controller.signal.aborted) return;
        const message = errorMessage(error, "Order Service");
        setError(message);
        notify("error", message);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    void load();
    return () => controller.abort();
  }, [revision, notify]);

  const summary = data?.summary;
  return (
    <section aria-labelledby="order-dashboard-heading" className="space-y-5 border-t border-slate-200 pt-6" aria-busy={loading}>
      <div className={`${CARD} flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between`}>
        <div className="flex items-start gap-3">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-blue-100 bg-blue-50 text-blue-600"><ShoppingBag size={23} /></span>
          <div className="min-w-0">
            <h2 id="order-dashboard-heading" className="text-lg font-bold text-slate-800">Thống kê đơn hàng &amp; doanh thu</h2>
            <p className="mt-1 text-sm leading-5 text-slate-500">Theo dõi tình hình bán hàng, xử lý đơn và các SKU bán chạy.</p>
          </div>
        </div>
        <div className="flex flex-col items-start gap-2 sm:items-end">
          <button type="button" disabled={loading} onClick={refresh} className={BUTTON}><RefreshCw size={16} className={loading ? "animate-spin" : ""} />{loading ? "Đang cập nhật" : "Làm mới"}</button>
          {data && <p className="flex items-center gap-1.5 text-xs text-slate-500"><Clock size={13} />Cập nhật: {formatDate(data.generatedAt)}</p>}
        </div>
      </div>
      {error && <div role="alert" className="flex flex-wrap items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
        <AlertCircle size={19} className="mt-0.5 shrink-0" />
        <div className="min-w-0 flex-1 break-words"><p className="font-semibold">{error}</p>{data && <p className="mt-1 text-xs">Đang hiển thị dữ liệu từ lần cập nhật thành công gần nhất.</p>}</div>
        <button type="button" onClick={refresh} disabled={loading} className="font-semibold underline underline-offset-2 disabled:opacity-50">Thử lại</button>
      </div>}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <OrderRevenueCard value={summary?.totalRevenue} loading={loading} />
        <StatCard title="Tổng đơn hàng" value={summary?.totalOrders} description="Toàn bộ đơn hàng trong hệ thống" icon={<ShoppingBag size={22} />} tone="bg-blue-50 text-blue-600" loading={loading} />
        <StatCard title="Đơn hàng mới" value={summary?.newOrdersThisMonth} description="Đơn hàng tạo trong tháng" icon={<CalendarDays size={22} />} tone="bg-cyan-50 text-cyan-600" loading={loading} />
        <StatCard title="Chờ xác nhận" value={summary?.pendingOrders} description="Trạng thái PENDING" icon={<Clock size={22} />} tone="bg-amber-50 text-amber-600" loading={loading} />
        <StatCard title="Đang xử lý" value={summary?.processingOrders} description="Từ xác nhận đến đã giao, chưa hoàn thành" icon={<Package size={22} />} tone="bg-violet-50 text-violet-600" loading={loading} />
        <StatCard title="Hoàn thành" value={summary?.completedOrders} description="Trạng thái COMPLETED" icon={<CheckCircle2 size={22} />} tone="bg-emerald-50 text-emerald-600" loading={loading} />
        <StatCard title="Đã hủy" value={summary?.cancelledOrders} description="Trạng thái CANCELLED" icon={<PackageX size={22} />} tone="bg-rose-50 text-rose-600" loading={loading} />
        <StatCard title="Thất bại" value={summary?.failedOrders} description="Trạng thái FAILED" icon={<AlertCircle size={22} />} tone="bg-red-50 text-red-600" loading={loading} />
      </div>
      <div className="grid grid-cols-1 items-stretch gap-5 xl:grid-cols-2">
        <div className="min-w-0 xl:col-span-2">
          <ChartCard title="Doanh thu theo tháng" description="Giá trị đơn hoàn thành và đã thanh toán, nhóm theo tháng tạo đơn trong 12 tháng gần nhất" icon={<Banknote size={20} />}>
            <OrderRevenueChart data={data?.charts.revenueGrowth} loading={loading} />
          </ChartCard>
        </div>
        <div className="min-w-0 xl:col-span-2">
          <ChartCard title="Tăng trưởng đơn hàng" description="Số đơn hàng được tạo trong 12 tháng gần nhất" icon={<BarChart3 size={20} />}>
            <OrderGrowthChart data={data?.charts.orderGrowth} loading={loading} />
          </ChartCard>
        </div>
        <ChartCard title="Phân bố trạng thái đơn hàng" description="Số lượng và tỷ lệ theo trạng thái xử lý" icon={<PieChart size={20} />}>
          <OrderStatusChart data={data?.charts.statusDistribution} loading={loading} />
        </ChartCard>
        <ChartCard title="Phương thức nhận hàng" description="Giao hàng tận nơi và nhận tại cửa hàng, tính mọi đơn hàng" icon={<Truck size={20} />}>
          <OrderDeliveryChart data={data?.charts.deliveryMethodDistribution} loading={loading} />
        </ChartCard>
        <div className="min-w-0 xl:col-span-2">
          <ChartCard title="Top 10 SKU bán chạy" description="Xếp hạng theo số lượng sản phẩm đã bán" icon={<BarChart3 size={20} />}>
            <OrderBestSellingChart data={data?.charts.bestSellingProducts} loading={loading} />
          </ChartCard>
        </div>
      </div>
    </section>
  );
}

// ============================================================
// DASHBOARD PAGE
// ============================================================

export default function DashBoardPage() {
  const [toast, setToast] = useState<ToastData | null>(null);
  const toastSequence = useRef(0);
  const notify = useCallback((type: ToastData["type"], message: string) => {
    setToast({ id: ++toastSequence.current, type, message });
  }, []);
  const dismiss = useCallback((id: number) => {
    setToast(current => current?.id === id ? null : current);
  }, []);

  return <>
    <section className="dashboard-page-in mx-auto w-full min-w-0 max-w-[1600px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <header className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-gradient-to-r from-white to-blue-50/60 p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="min-w-0">
          <div className="mb-3 flex items-center gap-1.5 text-xs font-medium text-slate-500"><span>Quản trị hệ thống</span><ChevronRight size={13} /><span className="text-blue-600">Dashboard</span></div>
          <div className="flex items-center gap-3">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-blue-200 bg-blue-50 text-blue-600"><LayoutDashboard size={24} /></span>
            <div><h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Tổng quan hệ thống</h1><p className="mt-1 text-sm leading-5 text-slate-500">Theo dõi các chỉ số hoạt động của hệ thống bán lẻ.</p></div>
          </div>
        </div>
        <div className="inline-flex w-fit items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600"><CalendarDays size={16} className="text-blue-600" />Múi giờ Việt Nam (UTC+7)</div>
      </header>

      {/* 1. USER SERVICE */}
      <UserDashboardSection notify={notify} />

      {/* 2. CUSTOMER SERVICE */}
      <CustomerDashboardSection notify={notify} />

      {/* 3. PRODUCT SERVICE */}
      <ProductDashboardSection notify={notify} />

      {/* 4. INVENTORY SERVICE */}
      <InventoryDashboardSection notify={notify} />

      {/* 5. ORDER SERVICE */}
      <OrderDashboardSection notify={notify} />

      {/* Các Service tiếp theo sẽ được bổ sung thành những section độc lập. */}
    </section>
    {toast && <ToastMessage key={toast.id} toast={toast} dismiss={dismiss} />}
    <style>{`
      .dashboard-page-in { animation: dashboard-page-enter 360ms ease-out; }
      .dashboard-toast-in { animation: dashboard-toast-enter 220ms ease-out; }
      @keyframes dashboard-page-enter { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
      @keyframes dashboard-toast-enter { from { opacity: 0; transform: translateX(12px); } to { opacity: 1; transform: none; } }
      @keyframes dashboard-toast-countdown { from { stroke-dashoffset: 0; } to { stroke-dashoffset: 100; } }
      @media (prefers-reduced-motion: reduce) { .dashboard-page-in, .dashboard-toast-in { animation: none; } }
    `}</style>
  </>;
}
