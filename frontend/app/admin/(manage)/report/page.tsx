"use client";

import { useEffect, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import {
  AlertCircle, BarChart3, CalendarDays, CheckCircle2, ChevronRight,
  Clock, LoaderCircle, RefreshCw, Package, Boxes, PackageCheck,
  PackageX, ArrowDownUp, AlertTriangle, ShoppingBag, Banknote,
  PieChart, Warehouse, LockKeyhole, Store, FileText, Search, ChevronLeft,
} from "lucide-react";
import { adminUserService } from "@/lib/axios/services/admin-services/user_service";
import { adminBranchService } from "@/lib/axios/services/admin-services/branch_service";
import {
  adminOrderReportService,
  type OrderReportResponse,
} from "@/lib/axios/services/admin-services/report/order_service";
import {
  adminInventoryReportService,
  type InventoryReportResponse,
  type InventoryReportStockStatus,
  type InventoryReportStockDetail,
} from "@/lib/axios/services/admin-services/report/inventory_service";
import ReportPrint from "../components/ReportPrint";

// ============================================================
// TYPES & CONSTANTS
// ============================================================

type OrderData = OrderReportResponse["data"];
type InventoryData = InventoryReportResponse["data"];
type Access = { role: "ADMIN" | "MANAGER"; branchId: number | null; permissions: string[] };
type Branch = { id: number; name: string };
type Filters = { branchId: number | null; startDate: string; endDate: string };
type Result<T> = { status: "loading" } | { status: "success"; data: T } | { status: "error"; message: string };
type Tab = "ALL" | "ORDER" | "INVENTORY";
type Distribution = { label: string; total: number; color: string };
type Series = { label: string; color: string; values: number[] };

const NUMBER = new Intl.NumberFormat("vi-VN");
const COMPACT = new Intl.NumberFormat("vi-VN", { notation: "compact", maximumFractionDigits: 1 });
const CARD = "min-w-0 rounded-2xl border border-slate-200 bg-white shadow-sm";
const BUTTON = "inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 shadow-sm transition-all hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-blue-600";
const INPUT = "h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50";
const ORDER_COLORS: Record<string, string> = {
  PENDING: "#f59e0b", CONFIRMED: "#8b5cf6", PROCESSING: "#6366f1",
  READY_FOR_PICKUP: "#0891b2", SHIPPING: "#3b82f6", DELIVERED: "#14b8a6",
  COMPLETED: "#10b981", CANCELLED: "#f43f5e", FAILED: "#dc2626",
};
const STOCK_COLORS: Record<string, string> = { IN_STOCK: "#10b981", LOW_STOCK: "#f59e0b", OUT_OF_STOCK: "#f43f5e" };
const STOCK_STATUS_LABELS: Record<InventoryReportStockStatus, string> = {
  IN_STOCK: "Còn hàng bình thường",
  LOW_STOCK: "Sắp hết hàng",
  OUT_OF_STOCK: "Hết hàng",
};
const STOCK_STATUS_STYLES: Record<InventoryReportStockStatus, string> = {
  IN_STOCK: "border-emerald-200 bg-emerald-50 text-emerald-700",
  LOW_STOCK: "border-amber-200 bg-amber-50 text-amber-700",
  OUT_OF_STOCK: "border-rose-200 bg-rose-50 text-rose-700",
};
const STOCK_PRIORITY: Record<InventoryReportStockStatus, number> = {
  OUT_OF_STOCK: 0, LOW_STOCK: 1, IN_STOCK: 2,
};
const DAY = 86400000;

function todayVietnam() {
  return new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
}
function initialFilters(): Filters {
  const today = todayVietnam();
  return { branchId: null, startDate: `${today.slice(0, 7)}-01`, endDate: today };
}
function formatDate(value: string) {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short",
  }).format(date) : "—";
}
function dayLabel(value: string) { return value.split("-").reverse().join("/"); }
function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}
function isBranchId(value: unknown): value is number { return isCount(value) && value > 0 && value <= 2147483647; }
function isMoney(value: unknown): value is string {
  return typeof value === "string" && /^\d+(\.\d+)?$/.test(value) && Number.isFinite(Number(value));
}
function money(value: string | undefined) {
  if (!isMoney(value)) return "—";
  const [whole, fraction] = value.split(".");
  const text = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${text}${fraction && /[1-9]/.test(fraction) ? `,${fraction.replace(/0+$/, "")}` : ""} đ`;
}
function count(value: number | undefined) { return value === undefined ? "—" : NUMBER.format(value); }
function errorMessage(error: unknown, service: string) {
  const e = error as { response?: { status?: number; data?: { message?: unknown } }; message?: string } | null;
  if (e?.response?.status === 401) return "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.";
  if (e?.response?.status === 403) return `Bạn không có quyền truy cập ${service}.`;
  if ([502, 503, 504].includes(e?.response?.status ?? 0) || e?.message === "Network Error") return `Không thể kết nối đến ${service}.`;
  const message = e?.response?.data?.message;
  if (typeof message === "string" && message.trim()) return message;
  if (Array.isArray(message)) return message.filter((item): item is string => typeof item === "string").join(" · ") || `Không thể tải ${service}.`;
  return e?.message || `Không thể tải ${service}.`;
}
function validateDates(filters: Filters) {
  const { startDate, endDate } = filters;
  if (![startDate, endDate].every(value => /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value)) return "Vui lòng chọn ngày bắt đầu và ngày kết thúc hợp lệ.";
  if (startDate > endDate) return "Ngày bắt đầu không được lớn hơn ngày kết thúc.";
  if (endDate > todayVietnam()) return "Ngày kết thúc không được vượt quá hôm nay.";
  if ((Date.parse(endDate) - Date.parse(startDate)) / DAY + 1 > 366) return "Khoảng thời gian báo cáo không được vượt quá 366 ngày.";
  return "";
}
function validateScope(filters: OrderData["filters"], requested: Filters) {
  return filters?.branchId === requested.branchId && filters.scope === (requested.branchId === null ? "ALL" : "BRANCH") && filters.startDate === requested.startDate && filters.endDate === requested.endDate;
}
function validateOrder(response: OrderReportResponse, filters: Filters): OrderData {
  const d = response?.data, s = d?.summary, c = d?.charts;
  if (response?.success !== true || !s || !c || !validateScope(d.filters, filters) ||
    !isMoney(s.totalRevenue) || !isMoney(s.averageOrderValue) ||
    ![s.revenueOrders, s.totalOrders, s.pendingOrders, s.processingOrders, s.completedOrders, s.cancelledOrders, s.failedOrders, s.totalProductsSold].every(isCount) ||
    !Number.isFinite(s.cancellationRate) || s.cancellationRate < 0 || s.cancellationRate > 100 ||
    !Array.isArray(c.dailyGrowth) || !c.dailyGrowth.every(i => i && typeof i.date === "string" && isCount(i.totalOrders) && isMoney(i.revenue)) ||
    !Array.isArray(c.statusDistribution) || !c.statusDistribution.every(i => i && typeof i.status === "string" && typeof i.label === "string" && isCount(i.total)) ||
    !Array.isArray(c.bestSellingProducts) || !c.bestSellingProducts.every(i => i && typeof i.sku === "string" && typeof i.productName === "string" && isCount(i.quantity)) || !Number.isFinite(Date.parse(d.generatedAt))) throw new Error("Dữ liệu báo cáo đơn hàng hoặc phạm vi báo cáo không hợp lệ.");
  return d;
}
function stockStatus(quantity: number, threshold: number): InventoryReportStockStatus {
  return quantity <= 0 ? "OUT_OF_STOCK" : quantity <= threshold ? "LOW_STOCK" : "IN_STOCK";
}

function validateStockDetails(data: InventoryData, filters: Filters): boolean {
  const items = data.stockDetails;
  if (!Array.isArray(items) || items.length !== data.summary.totalSkus) return false;
  const seen = new Set<number>();
  const threshold = data.filters.lowStockThreshold;
  let totalQuantity = 0, normal = 0, low = 0, out = 0;
  for (const item of items) {
    if (!item || !isBranchId(item.inventorySkuId) || seen.has(item.inventorySkuId) ||
        typeof item.sku !== "string" || !item.sku.trim() ||
        !Number.isSafeInteger(item.quantity) || item.status !== stockStatus(item.quantity, threshold) ||
        !Array.isArray(item.warehouses) || !item.warehouses.length) return false;
    seen.add(item.inventorySkuId);
    const warehouseIds = new Set<number>();
    let quantity = 0;
    for (const w of item.warehouses) {
      if (!w || !isBranchId(w.inventoryId) || !isBranchId(w.branchId) || warehouseIds.has(w.inventoryId) ||
          !Number.isSafeInteger(w.quantity) || w.status !== stockStatus(w.quantity, threshold) ||
          (filters.branchId !== null && w.branchId !== filters.branchId)) return false;
      warehouseIds.add(w.inventoryId);
      quantity += w.quantity;
    }
    if (!Number.isSafeInteger(quantity) || quantity !== item.quantity) return false;
    totalQuantity += item.quantity;
    if (item.status === "OUT_OF_STOCK") out++;
    else if (item.status === "LOW_STOCK") low++;
    else normal++;
  }
  return Number.isSafeInteger(totalQuantity) && totalQuantity === data.summary.totalStockQuantity &&
    normal === data.summary.normalStockSkus && low === data.summary.lowStockSkus &&
    out === data.summary.outOfStockSkus && normal + low === data.summary.inStockSkus;
}

function validateInventory(response: InventoryReportResponse, filters: Filters): InventoryData {
  const d = response?.data, s = d?.summary, c = d?.charts;
  if (response?.success !== true || !s || !c || !validateScope(d.filters, filters) ||
    !Number.isSafeInteger(s.totalStockQuantity) || !isCount(d.filters.lowStockThreshold) ||
    ![s.totalInventories, s.totalSkus, s.inStockSkus, s.normalStockSkus, s.lowStockSkus, s.outOfStockSkus, s.totalTransactions, s.totalImportQuantity, s.totalExportQuantity, s.totalTransferInQuantity, s.totalTransferOutQuantity, s.totalAdjustmentQuantity].every(isCount) ||
    !Array.isArray(c.stockStatusDistribution) || !c.stockStatusDistribution.every(i => i && typeof i.status === "string" && typeof i.label === "string" && isCount(i.total)) ||
    !Array.isArray(c.transactionDistribution) || !c.transactionDistribution.every(i => i && typeof i.type === "string" && typeof i.label === "string" && isCount(i.totalTransactions) && isCount(i.totalQuantity)) ||
    !Array.isArray(c.dailyGrowth) || !c.dailyGrowth.every(i => i && typeof i.date === "string" && [i.importQuantity, i.exportQuantity, i.transferInQuantity, i.transferOutQuantity, i.adjustmentQuantity].every(isCount)) || !Number.isFinite(Date.parse(d.generatedAt))) throw new Error("Dữ liệu báo cáo tồn kho hoặc phạm vi báo cáo không hợp lệ.");
  if (!validateStockDetails(d, filters)) throw new Error("Danh sách tồn kho SKU không hợp lệ. Vui lòng cập nhật Inventory-service và tải lại báo cáo.");
  return d;
}

// ============================================================
// REUSABLE COMPONENTS — Tailwind + Lucide + native SVG
// ============================================================

function StatCard({ title, value, description, icon, tone }: { title: string; value: string; description: string; icon: ReactNode; tone: string }) {
  return <article className={`${CARD} group flex h-full flex-col gap-3 p-5 transition-all hover:border-blue-200 hover:shadow-md motion-safe:hover:-translate-y-0.5`}>
    <div className="flex items-center justify-between gap-3"><p className="text-sm font-semibold text-slate-600">{title}</p><span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${tone}`}>{icon}</span></div>
    <p className="break-words text-2xl font-bold tracking-tight text-slate-900 tabular-nums sm:text-3xl">{value}</p>
    <p className="mt-auto text-xs leading-5 text-slate-500">{description}</p>
  </article>;
}
function ChartCard({ title, description, icon, children }: { title: string; description: string; icon: ReactNode; children: ReactNode }) {
  return <article className={`${CARD} flex h-full flex-col overflow-hidden`}>
    <div className="flex items-start gap-3 border-b border-slate-200 bg-blue-50/60 px-5 py-4"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-blue-100 bg-white text-blue-600">{icon}</span><div className="min-w-0"><h3 className="text-base font-semibold text-slate-800">{title}</h3><p className="mt-1 text-xs leading-5 text-slate-500">{description}</p></div></div>
    <div className="flex flex-1 flex-col p-4 sm:p-5">{children}</div>
  </article>;
}
function Placeholder({ loading = false, message = "Chưa có dữ liệu thống kê." }: { loading?: boolean; message?: string }) {
  return <div role="status" className={`${CARD} flex min-h-44 flex-col items-center justify-center gap-3 p-6 text-center text-sm text-slate-500`}>{loading ? <LoaderCircle size={28} className="animate-spin text-blue-500" /> : <BarChart3 size={30} className="text-slate-300" />}{loading ? "Đang tải báo cáo..." : message}</div>;
}
function ErrorPanel({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return <div role="alert" className="flex flex-wrap items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700"><AlertCircle size={19} className="mt-0.5 shrink-0" /><p className="min-w-0 flex-1 break-words font-medium">{message}</p>{onRetry && <button type="button" onClick={onRetry} className="font-semibold underline underline-offset-2">Thử lại</button>}</div>;
}
function SectionHeader({ title, description, icon, generatedAt }: { title: string; description: string; icon: ReactNode; generatedAt?: string }) {
  return <div className={`${CARD} flex flex-wrap items-center justify-between gap-4 p-5`}><div className="flex items-start gap-3"><span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-blue-100 bg-blue-50 text-blue-600">{icon}</span><div><h2 className="text-lg font-bold text-slate-800">{title}</h2><p className="mt-1 text-sm text-slate-500">{description}</p></div></div>{generatedAt && <p className="flex items-center gap-1.5 text-xs text-slate-500"><Clock size={13} />Cập nhật: {formatDate(generatedAt)}</p>}</div>;
}

// ============================================================
// CHARTS
// ============================================================

function TrendChart({ labels, series, mode = "line", currency = false }: { labels: string[]; series: Series[]; mode?: "line" | "bar"; currency?: boolean }) {
  if (!labels.length) return <Placeholder />;
  const maximum = Math.max(0, ...series.flatMap(s => s.values));
  const rawStep = Math.max(1, maximum / 4);
  const power = 10 ** Math.floor(Math.log10(rawStep));
  const step = Math.ceil(rawStep / power) * power;
  const yMax = step * 4;
  const left = 82, right = 24, top = 22, bottom = 230;
  const width = Math.max(680, left + right + labels.length * (mode === "bar" && series.length > 1 ? 66 : 42));
  const slot = (width - left - right) / labels.length;
  const x = (i: number) => left + (i + .5) * slot;
  const y = (v: number) => bottom - (v / yMax) * (bottom - top);
  const barWidth = Math.min(26, slot * .75 / Math.max(1, series.length));
  const valueLabel = (v: number) => `${NUMBER.format(v)}${currency ? " đ" : ""}`;
  return <div className="space-y-3">
    <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-slate-600">{series.map(s => <span key={s.label} className="inline-flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: s.color }} />{s.label}</span>)}</div>
    <div className="overflow-x-auto overscroll-x-contain" style={{ scrollbarWidth: "thin" }}><svg viewBox={`0 0 ${width} 275`} style={{ minWidth: width }} className="block h-auto w-full" role="img" aria-label={`Biểu đồ ${series.map(s => s.label).join(", ")} theo ngày`}>
      {Array.from({ length: 5 }, (_, i) => <g key={i}><line x1={left} x2={width - right} y1={y(step * i)} y2={y(step * i)} stroke={i ? "#e2e8f0" : "#cbd5e1"} strokeDasharray={i ? "4 4" : undefined} /><text x={left - 9} y={y(step * i) + 4} fontSize="11" textAnchor="end" fill="#64748b">{COMPACT.format(step * i)}{currency ? " đ" : ""}</text></g>)}
      {series.map((s, j) => <g key={s.label}>
        {mode === "line" && <polyline points={s.values.map((v, i) => `${x(i)},${y(v)}`).join(" ")} fill="none" stroke={s.color} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />}
        {s.values.map((v, i) => mode === "line" ? <circle key={i} cx={x(i)} cy={y(v)} r="3.5" fill="white" stroke={s.color} strokeWidth="2"><title>{dayLabel(labels[i])} · {s.label}: {valueLabel(v)}</title></circle> : <rect key={i} x={x(i) + (j - (series.length - 1) / 2) * barWidth - barWidth * .43} y={y(v)} width={barWidth * .86} height={bottom - y(v)} rx="2" fill={s.color}><title>{dayLabel(labels[i])} · {s.label}: {valueLabel(v)}</title></rect>)}
      </g>)}
      {labels.map((label, i) => <text key={`${label}-${i}`} x={x(i)} y={bottom + 20} textAnchor="middle" fill="#64748b" fontSize="10">{label.slice(8)}/{label.slice(5, 7)}</text>)}
    </svg></div>
    <details className="rounded-xl border border-slate-100 px-3 py-2 text-xs text-slate-600"><summary className="cursor-pointer font-semibold">Xem dữ liệu chi tiết theo ngày</summary><div className="mt-3 max-h-64 overflow-auto"><table className="w-full min-w-max text-left"><thead className="sticky top-0 bg-slate-50"><tr><th className="p-2">Ngày</th>{series.map(s => <th key={s.label} className="p-2 text-right">{s.label}</th>)}</tr></thead><tbody>{labels.map((label, i) => <tr key={`${label}-${i}`} className="border-t border-slate-100"><td className="p-2">{dayLabel(label)}</td>{series.map(s => <td key={s.label} className="p-2 text-right tabular-nums">{valueLabel(s.values[i])}</td>)}</tr>)}</tbody></table></div></details>
  </div>;
}
function DonutChart({ items, unit }: { items: Distribution[]; unit: string }) {
  if (!items.length) return <Placeholder />;
  const total = items.reduce((sum, i) => sum + i.total, 0);
  let offset = 0;
  const segments = items.map(i => { const length = total ? i.total / total * 100 : 0; const s = { ...i, length, offset }; offset += length; return s; });
  return <div className="flex flex-1 flex-col items-center justify-center gap-5">
    <svg viewBox="0 0 200 200" className="h-[185px] w-[185px] shrink-0" role="img" aria-label={`${unit}: ${items.map(i => `${i.label} ${i.total}`).join(", ")}`}><circle cx="100" cy="100" r="77" fill="none" stroke="#f1f5f9" strokeWidth="23" />{segments.filter(i => i.length > 0).map((i, j) => <circle key={`${i.label}-${j}`} cx="100" cy="100" r="77" fill="none" pathLength="100" stroke={i.color} strokeWidth="23" strokeDasharray={`${i.length} ${Math.max(0, 100 - i.length)}`} strokeDashoffset={-i.offset} transform="rotate(-90 100 100)"><title>{i.label}: {NUMBER.format(i.total)}</title></circle>)}<text x="100" y="97" textAnchor="middle" fill="#0f172a" fontSize="21" fontWeight="700">{NUMBER.format(total)}</text><text x="100" y="118" textAnchor="middle" fill="#64748b" fontSize="11">{unit}</text></svg>
    <div className="w-full space-y-2">{items.map((i, j) => <div key={`${i.label}-${j}`} className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/50 px-3 py-2.5"><span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: i.color }} /><span className="min-w-0 flex-1 break-words text-xs font-semibold text-slate-700">{i.label}</span><span className="text-sm font-bold tabular-nums text-slate-800">{NUMBER.format(i.total)}</span><span className="w-14 text-right text-xs tabular-nums text-slate-500">{(total ? i.total / total * 100 : 0).toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%</span></div>)}</div>
  </div>;
}

// ============================================================
// ORDER REPORT
// ============================================================

function OrderSection({ data }: { data: OrderData }) {
  const { summary: s, charts: c } = data;
  const dates = c.dailyGrowth.map(i => i.date);
  const best = [...c.bestSellingProducts].sort((a, b) => b.quantity - a.quantity).slice(0, 5);
  const maxSold = Math.max(1, ...best.map(i => i.quantity));
  return <section className="space-y-5">
    <SectionHeader title="Doanh thu & đơn hàng" description="Theo dõi kết quả kinh doanh trong kỳ báo cáo." icon={<ShoppingBag size={23} />} generatedAt={data.generatedAt} />
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard title="Tổng doanh thu" value={money(s.totalRevenue)} description="Đơn COMPLETED và PAID, gồm phí vận chuyển sau giảm giá" icon={<Banknote size={22} />} tone="bg-emerald-50 text-emerald-600" />
      <StatCard title="Giá trị đơn trung bình" value={money(s.averageOrderValue)} description={`Tính trên ${count(s.revenueOrders)} đơn đủ điều kiện doanh thu`} icon={<Banknote size={22} />} tone="bg-blue-50 text-blue-600" />
      <StatCard title="Tổng đơn hàng" value={count(s.totalOrders)} description="Tất cả đơn được tạo trong kỳ" icon={<ShoppingBag size={22} />} tone="bg-blue-50 text-blue-600" />
      <StatCard title="Sản phẩm bán ra" value={count(s.totalProductsSold)} description="Số lượng từ đơn hoàn thành và đã thanh toán" icon={<PackageCheck size={22} />} tone="bg-violet-50 text-violet-600" />
      <StatCard title="Chờ xác nhận" value={count(s.pendingOrders)} description="Trạng thái PENDING" icon={<Clock size={22} />} tone="bg-amber-50 text-amber-600" />
      <StatCard title="Đang xử lý" value={count(s.processingOrders)} description="Từ xác nhận đến đã giao, chưa hoàn thành" icon={<Package size={22} />} tone="bg-violet-50 text-violet-600" />
      <StatCard title="Hoàn thành" value={count(s.completedOrders)} description="Trạng thái COMPLETED" icon={<CheckCircle2 size={22} />} tone="bg-emerald-50 text-emerald-600" />
      <StatCard title="Đã hủy" value={count(s.cancelledOrders)} description={`Tỷ lệ hủy: ${NUMBER.format(s.cancellationRate)}%`} icon={<PackageX size={22} />} tone="bg-rose-50 text-rose-600" />
    </div>
    <ChartCard title="Doanh thu theo ngày" description="Tính theo ngày tạo đơn (UTC+7), với trạng thái hoàn thành và thanh toán hiện tại." icon={<Banknote size={20} />}><TrendChart labels={dates} series={[{ label: "Doanh thu", color: "#059669", values: c.dailyGrowth.map(i => Number(i.revenue)) }]} currency /></ChartCard>
    <ChartCard title="Đơn hàng theo ngày" description="Số đơn hàng được tạo theo từng ngày trong kỳ." icon={<BarChart3 size={20} />}><TrendChart labels={dates} series={[{ label: "Đơn hàng", color: "#3b82f6", values: c.dailyGrowth.map(i => i.totalOrders) }]} mode="bar" /></ChartCard>
    <div className="grid grid-cols-1 items-stretch gap-5 xl:grid-cols-2">
      <ChartCard title="Trạng thái đơn hàng" description={`Phân bố tất cả trạng thái hiện tại; ${count(s.failedOrders)} đơn thất bại.`} icon={<PieChart size={20} />}><DonutChart unit="Đơn hàng" items={c.statusDistribution.map(i => ({ label: i.label, total: i.total, color: ORDER_COLORS[i.status] || "#94a3b8" }))} /></ChartCard>
      <ChartCard title="Top 5 SKU bán chạy" description="Xếp theo số lượng bán từ đơn COMPLETED và PAID." icon={<BarChart3 size={20} />}>
        {!best.length ? <Placeholder /> : <div className="flex flex-1 flex-col justify-center gap-4">{best.map((i, index) => <div key={i.sku} className="rounded-xl border border-slate-100 p-3 hover:bg-blue-50/40"><div className="mb-2 flex items-start gap-3"><span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg text-sm font-bold ${index === 0 ? "bg-blue-100 text-blue-700" : "bg-slate-100 text-slate-600"}`}>{index + 1}</span><div className="min-w-0 flex-1"><p className="break-words text-sm font-semibold text-slate-800">{i.productName}</p><p className="break-all text-xs text-slate-500">{i.sku}</p></div><p className="shrink-0 text-sm font-bold text-slate-900">{count(i.quantity)}</p></div><div className="h-2.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-blue-500" style={{ width: `${i.quantity / maxSold * 100}%` }} /></div></div>)}</div>}
      </ChartCard>
    </div>
  </section>;
}

// ============================================================
// INVENTORY REPORT
// ============================================================

// ============================================================
// INVENTORY REPORT — SKU DETAILS
// ============================================================

function StockStatusBadge({ status }: { status: InventoryReportStockStatus }) {
  return <span className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold ${STOCK_STATUS_STYLES[status]}`}>
    <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: STOCK_COLORS[status] }} />
    {STOCK_STATUS_LABELS[status]}
  </span>;
}

function StockDetailsTable({ data, branchLabel }: { data: InventoryData; branchLabel: (id: number) => string }) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<InventoryReportStockStatus | "ALL">("ALL");
  const [warehouseId, setWarehouseId] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [expanded, setExpanded] = useState<number[]>([]);
  const allScope = data.filters.scope === "ALL";
  const warehouseMap = new Map<number, number>();
  for (const item of data.stockDetails) {
    for (const warehouse of item.warehouses) warehouseMap.set(warehouse.inventoryId, warehouse.branchId);
  }
  const warehouses = [...warehouseMap.entries()].sort((a, b) => a[0] - b[0]);
  const selectedWarehouse = allScope ? warehouseId : null;
  const keyword = search.trim().toLowerCase();
  // Không suy diễn SKU không có bản ghi tại kho là hết hàng.
  // Khi chọn kho, lọc theo số lượng và trạng thái của chính kho đó.
  const rows = data.stockDetails.flatMap((item) => {
    const warehouse = selectedWarehouse === null ? undefined : item.warehouses.find(w => w.inventoryId === selectedWarehouse);
    if (selectedWarehouse !== null && !warehouse) return [];
    return [{ item, quantity: warehouse?.quantity ?? item.quantity, status: warehouse?.status ?? item.status }];
  });
  const filtered = rows.filter(row => (status === "ALL" || row.status === status) && row.item.sku.toLowerCase().includes(keyword))
    .sort((a, b) => STOCK_PRIORITY[a.status] - STOCK_PRIORITY[b.status] || a.quantity - b.quantity || a.item.sku.localeCompare(b.item.sku));
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const offset = (currentPage - 1) * pageSize;
  const visible = filtered.slice(offset, offset + pageSize);
  const resetPage = () => { setPage(1); setExpanded([]); };
  const toggle = (item: InventoryReportStockDetail) => setExpanded(previous => previous.includes(item.inventorySkuId)
    ? previous.filter(id => id !== item.inventorySkuId) : [...previous, item.inventorySkuId]);
  const warehouseLabel = (inventoryId: number, branchId: number) => `Kho #${inventoryId} · ${branchLabel(branchId)}`;

  return <ChartCard title="Chi tiết tồn kho theo SKU" description="Tra cứu mã SKU, số lượng tồn hiện tại và tình trạng hàng hóa. Ưu tiên SKU hết hàng và sắp hết hàng." icon={<Boxes size={20} />}>
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {(["IN_STOCK", "LOW_STOCK", "OUT_OF_STOCK"] as const).map(value => <button type="button" key={value} aria-pressed={status === value} onClick={() => { setStatus(previous => previous === value ? "ALL" : value); resetPage(); }} className={`rounded-xl border p-3 text-left transition-colors ${status === value ? STOCK_STATUS_STYLES[value] + " ring-1 ring-current" : "border-slate-200 bg-slate-50/60 hover:bg-slate-100"}`}>
          <p className="text-xs font-semibold text-slate-600">{STOCK_STATUS_LABELS[value]}</p>
          <p className="mt-1 text-2xl font-bold tabular-nums" style={{ color: STOCK_COLORS[value] }}>{count(rows.filter(row => row.status === value).length)}</p>
          <p className="text-xs text-slate-500">SKU</p>
        </button>)}
      </div>
      <div className={`grid grid-cols-1 items-end gap-3 ${allScope ? "lg:grid-cols-[minmax(0,1.3fr)_1fr_1fr]" : "sm:grid-cols-2"}`}>
        <label className="space-y-1.5"><span className="block text-xs font-semibold text-slate-600">Tìm kiếm SKU</span><div className="relative"><Search size={16} className="pointer-events-none absolute left-3 top-3.5 text-slate-400" /><input className={`${INPUT} pl-9`} value={search} onChange={e => { setSearch(e.target.value); resetPage(); }} placeholder="Nhập mã SKU..." /></div></label>
        <label className="space-y-1.5"><span className="block text-xs font-semibold text-slate-600">Trạng thái</span><select className={INPUT} value={status} onChange={e => { setStatus(e.target.value as InventoryReportStockStatus | "ALL"); resetPage(); }}><option value="ALL">Tất cả trạng thái</option>{Object.entries(STOCK_STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        {allScope && <label className="space-y-1.5"><span className="block text-xs font-semibold text-slate-600">Kho hàng</span><select className={INPUT} value={warehouseId ?? "ALL"} onChange={e => { setWarehouseId(e.target.value === "ALL" ? null : Number(e.target.value)); resetPage(); }}><option value="ALL">Tổng hợp tất cả kho</option>{warehouses.map(([id, branchId]) => <option key={id} value={id}>{warehouseLabel(id, branchId)}</option>)}</select></label>}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500"><span>Hiển thị {count(filtered.length)} / {count(rows.length)} SKU · {selectedWarehouse === null ? "Tổng tồn trong phạm vi" : "Tồn tại kho đã chọn"}</span><button type="button" onClick={() => { setSearch(""); setStatus("ALL"); setWarehouseId(null); resetPage(); }} className="font-semibold text-blue-600 hover:underline">Xóa bộ lọc SKU</button></div>
      {!visible.length ? <Placeholder message="Không có SKU phù hợp với bộ lọc." /> : <div className="overflow-x-auto rounded-xl border border-slate-200">
        <table className="w-full min-w-[620px] text-left text-sm">
          <thead className="bg-slate-50 text-xs font-semibold text-slate-600"><tr><th className="w-14 px-4 py-3">STT</th><th className="px-4 py-3">Mã SKU</th><th className="px-4 py-3 text-right">Số lượng tồn</th><th className="px-4 py-3">Trạng thái</th>{allScope && <th className="px-4 py-3 text-right">Chi tiết kho</th>}</tr></thead>
          <tbody className="divide-y divide-slate-100">
            {visible.map(({ item, quantity, status: rowStatus }, index) => {
              const open = expanded.includes(item.inventorySkuId);
              return <StockDetailRows key={item.inventorySkuId} item={item} index={offset + index + 1} quantity={quantity} status={rowStatus} allScope={allScope} open={open} onToggle={() => toggle(item)} warehouseLabel={warehouseLabel} />;
            })}
          </tbody>
        </table>
      </div>}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
        <label className="flex items-center gap-2">Số dòng/trang<select className="h-9 rounded-lg border border-slate-300 bg-white px-2" value={pageSize} onChange={e => { setPageSize(Number(e.target.value)); resetPage(); }}>{[10, 20, 50].map(size => <option key={size} value={size}>{size}</option>)}</select></label>
        <div className="flex items-center gap-2"><button type="button" aria-label="Trang trước" disabled={currentPage <= 1} onClick={() => { setPage(currentPage - 1); setExpanded([]); }} className={`${BUTTON} h-9 px-2`}><ChevronLeft size={16} /></button><span className="tabular-nums">Trang {currentPage} / {totalPages}</span><button type="button" aria-label="Trang sau" disabled={currentPage >= totalPages} onClick={() => { setPage(currentPage + 1); setExpanded([]); }} className={`${BUTTON} h-9 px-2`}><ChevronRight size={16} /></button></div>
      </div>
      <p className="text-xs leading-5 text-slate-500">Tồn kho hiện tại, không phụ thuộc ngày báo cáo. Chỉ tính SKU đã có bản ghi tồn kho; SKU chưa được tạo tại kho không được xem là hết hàng. Ngưỡng sắp hết hàng: 1–{count(data.filters.lowStockThreshold)} đơn vị.</p>
    </div>
  </ChartCard>;
}

function StockDetailRows({ item, index, quantity, status, allScope, open, onToggle, warehouseLabel }: {
  item: InventoryReportStockDetail;
  index: number;
  quantity: number;
  status: InventoryReportStockStatus;
  allScope: boolean;
  open: boolean;
  onToggle: () => void;
  warehouseLabel: (inventoryId: number, branchId: number) => string;
}) {
  const detailsId = `sku-warehouse-${item.inventorySkuId}`;
  return <>
    <tr className="transition-colors hover:bg-blue-50/40"><td className="px-4 py-3 text-xs tabular-nums text-slate-500">{index}</td><td className="px-4 py-3 font-semibold text-slate-800"><span className="break-all">{item.sku}</span></td><td className="px-4 py-3 text-right font-bold tabular-nums text-slate-900">{count(quantity)}</td><td className="px-4 py-3"><StockStatusBadge status={status} /></td>{allScope && <td className="px-4 py-3 text-right"><button type="button" onClick={onToggle} aria-expanded={open} aria-controls={open ? detailsId : undefined} className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg px-2 py-1 text-xs font-semibold text-blue-600 hover:bg-blue-50"><ChevronRight size={15} className={`transition-transform ${open ? "rotate-90" : ""}`} />{item.warehouses.length} kho</button></td>}</tr>
    {allScope && open && <tr id={detailsId} className="bg-slate-50/70"><td colSpan={5} className="px-4 py-3"><div className="space-y-2 rounded-xl border border-slate-200 bg-white p-3"><p className="text-xs font-semibold text-slate-600">Tổng hợp: {count(item.quantity)} đơn vị · Chi tiết các kho có bản ghi tồn SKU</p>{item.warehouses.map(w => <div key={w.inventoryId} className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-2"><span className="min-w-0 flex-1 break-words text-xs font-medium text-slate-700">{warehouseLabel(w.inventoryId, w.branchId)}</span><span className="font-bold tabular-nums text-slate-800">{count(w.quantity)}</span><StockStatusBadge status={w.status} /></div>)}</div></td></tr>}
  </>;
}

function InventorySection({ data, branchLabel }: { data: InventoryData; branchLabel: (id: number) => string }) {
  const { summary: s, charts: c, filters: f } = data;
  return <section className="space-y-5 border-t border-slate-200 pt-6">
    <SectionHeader title="Tồn kho & giao dịch kho" description="Tồn kho hiện tại và các phiếu nhập, xuất, chuyển kho trong kỳ." icon={<Warehouse size={23} />} generatedAt={data.generatedAt} />
    <div className="flex items-start gap-2 rounded-xl border border-blue-100 bg-blue-50/60 p-3 text-xs leading-5 text-blue-800"><AlertCircle size={16} className="mt-0.5 shrink-0" /><p>Tồn kho là ảnh chụp hiện tại, không phải tồn kho tại ngày kết thúc. Sắp hết hàng: từ 1 đến {count(f.lowStockThreshold)} đơn vị mỗi SKU. {f.scope === "ALL" ? "Toàn chuỗi cộng tồn của cùng SKU tại mọi kho, kể cả kho trung tâm nếu có." : "Số liệu chỉ tính kho thuộc chi nhánh đang xem."}</p></div>
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard title="Tổng tồn kho" value={count(s.totalStockQuantity)} description={`${count(s.totalInventories)} kho trong phạm vi báo cáo`} icon={<Boxes size={22} />} tone="bg-blue-50 text-blue-600" />
      <StatCard title="Tổng SKU" value={count(s.totalSkus)} description="Các SKU có bản ghi tồn kho" icon={<Package size={22} />} tone="bg-violet-50 text-violet-600" />
      <StatCard title="SKU còn hàng" value={count(s.inStockSkus)} description={`Gồm ${count(s.lowStockSkus)} SKU sắp hết hàng`} icon={<PackageCheck size={22} />} tone="bg-emerald-50 text-emerald-600" />
      <StatCard title="SKU hết hàng" value={count(s.outOfStockSkus)} description="Số lượng tồn nhỏ hơn hoặc bằng 0" icon={<PackageX size={22} />} tone="bg-rose-50 text-rose-600" />
      <StatCard title="Nhập kho" value={count(s.totalImportQuantity)} description="Số lượng ghi nhận IMPORT trong kỳ" icon={<PackageCheck size={22} />} tone="bg-emerald-50 text-emerald-600" />
      <StatCard title="Xuất kho" value={count(s.totalExportQuantity)} description="Số lượng ghi nhận EXPORT trong kỳ" icon={<PackageX size={22} />} tone="bg-rose-50 text-rose-600" />
      <StatCard title="Chuyển vào" value={count(s.totalTransferInQuantity)} description="Số lượng ghi nhận TRANSFER_IN" icon={<ArrowDownUp size={22} />} tone="bg-cyan-50 text-cyan-600" />
      <StatCard title="Chuyển ra" value={count(s.totalTransferOutQuantity)} description="Số lượng ghi nhận TRANSFER_OUT" icon={<ArrowDownUp size={22} />} tone="bg-amber-50 text-amber-600" />
    </div>
    <StockDetailsTable data={data} branchLabel={branchLabel} />
    <div className="grid grid-cols-1 items-stretch gap-5 xl:grid-cols-2">
      <ChartCard title="Tình trạng tồn kho" description="Phân nhóm SKU theo số lượng tồn hiện tại, không trùng nhóm." icon={<PieChart size={20} />}><DonutChart unit="SKU" items={c.stockStatusDistribution.map(i => ({ label: i.label, total: i.total, color: STOCK_COLORS[i.status] || "#94a3b8" }))} /></ChartCard>
      <ChartCard title="Tổng hợp giao dịch kho" description="Số phiếu và khối lượng giao dịch theo từng loại." icon={<ArrowDownUp size={20} />}>
        <div className="mb-4 grid grid-cols-2 gap-3"><div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Tổng số phiếu</p><p className="mt-1 text-xl font-bold text-slate-900">{count(s.totalTransactions)}</p></div><div className="rounded-xl bg-amber-50 p-3"><p className="flex items-center gap-1 text-xs text-amber-700"><AlertTriangle size={13} />Điều chỉnh</p><p className="mt-1 text-xl font-bold text-slate-900">{count(s.totalAdjustmentQuantity)}</p></div></div>
        <div className="overflow-x-auto"><table className="w-full min-w-[320px] text-left text-sm"><thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="rounded-l-lg p-3">Loại giao dịch</th><th className="p-3 text-right">Số phiếu</th><th className="rounded-r-lg p-3 text-right">Số lượng</th></tr></thead><tbody>{c.transactionDistribution.map(i => <tr key={i.type} className="border-b border-slate-100"><td className="p-3 font-medium text-slate-700">{i.label}</td><td className="p-3 text-right tabular-nums">{count(i.totalTransactions)}</td><td className="p-3 text-right font-semibold tabular-nums">{count(i.totalQuantity)}</td></tr>)}</tbody></table></div>
        <p className="mt-3 text-xs leading-5 text-slate-500">Chuyển vào và chuyển ra là hai phía của điều chuyển nội bộ; không cộng vào nhập/xuất bên ngoài. Điều chỉnh là khối lượng, không phải thay đổi ròng.</p>
      </ChartCard>
    </div>
    <ChartCard title="Nhập xuất & chuyển kho theo ngày" description="Số lượng theo các phiếu ghi nhận trong kỳ (UTC+7), không phải lịch sử tồn kho." icon={<BarChart3 size={20} />}><TrendChart labels={c.dailyGrowth.map(i => i.date)} mode="bar" series={[
      { label: "Nhập kho", color: "#10b981", values: c.dailyGrowth.map(i => i.importQuantity) },
      { label: "Xuất kho", color: "#f43f5e", values: c.dailyGrowth.map(i => i.exportQuantity) },
      { label: "Chuyển vào", color: "#0ea5e9", values: c.dailyGrowth.map(i => i.transferInQuantity) },
      { label: "Chuyển ra", color: "#f59e0b", values: c.dailyGrowth.map(i => i.transferOutQuantity) },
      { label: "Điều chỉnh", color: "#8b5cf6", values: c.dailyGrowth.map(i => i.adjustmentQuantity) },
    ]} /></ChartCard>
  </section>;
}

// ============================================================
// REPORT DATA — independent requests, ignore stale responses
// ============================================================

function Reports({ access, filters, tab, branchName, branchLabel, dirty }: {
  access: Access;
  filters: Filters;
  tab: Tab;
  branchName: string;
  branchLabel: (id: number) => string;
  dirty: boolean;
}) {
  const [order, setOrder] = useState<Result<OrderData>>({ status: "loading" });
  const [inventory, setInventory] = useState<Result<InventoryData>>({ status: "loading" });
  const [orderRevision, setOrderRevision] = useState(0);
  const [inventoryRevision, setInventoryRevision] = useState(0);
  const canOrder = access.permissions.includes("order-report:read");
  const canInventory = access.permissions.includes("inventory-report:read");
  const { branchId, startDate, endDate } = filters;

  useEffect(() => {
    if (!canOrder) return;
    let ignore = false;
    void (async () => {
      try {
        const response = await adminOrderReportService.getReport({ branchId: branchId ?? undefined, startDate, endDate });
        const data = validateOrder(response, { branchId, startDate, endDate });
        if (!ignore) setOrder({ status: "success", data });
      } catch (error) { if (!ignore) setOrder({ status: "error", message: errorMessage(error, "Order Service") }); }
    })();
    return () => { ignore = true; };
  }, [canOrder, branchId, startDate, endDate, orderRevision]);
  useEffect(() => {
    if (!canInventory) return;
    let ignore = false;
    void (async () => {
      try {
        const response = await adminInventoryReportService.getReport({ branchId: branchId ?? undefined, startDate, endDate });
        const data = validateInventory(response, { branchId, startDate, endDate });
        if (!ignore) setInventory({ status: "success", data });
      } catch (error) { if (!ignore) setInventory({ status: "error", message: errorMessage(error, "Inventory Service") }); }
    })();
    return () => { ignore = true; };
  }, [canInventory, branchId, startDate, endDate, inventoryRevision]);
  // Chỉ xuất nhóm báo cáo đang chọn và đã được cấp quyền.
  // Tab Tổng quan yêu cầu tất cả nhóm được cấp quyền tải thành công.
  const includeOrder = canOrder && (tab === "ALL" || tab === "ORDER");
  const includeInventory = canInventory && (tab === "ALL" || tab === "INVENTORY");
  const printOrder = includeOrder && order.status === "success" ? order.data : null;
  const printInventory = includeInventory && inventory.status === "success" ? inventory.data : null;
  const ready = (includeOrder || includeInventory) &&
    (!includeOrder || printOrder !== null) &&
    (!includeInventory || printInventory !== null);
  const canExport = ready && !dirty;
  const loading = (includeOrder && order.status === "loading") ||
    (includeInventory && inventory.status === "loading");
  const printLabel = includeOrder && includeInventory
    ? "Doanh thu, đơn hàng và tồn kho"
    : includeOrder ? "Doanh thu và đơn hàng" : "Tồn kho và giao dịch kho";

  function exportPdf() {
    if (!canExport) return;
    // ReportPrint tạo portal vào document.body sau khi mount.
    // Không in toàn bộ giao diện nếu portal chưa sẵn sàng.
    if (!document.getElementById("smarthub-report-print")) {
      window.alert("Bản in chưa sẵn sàng. Vui lòng thử lại.");
      return;
    }
    window.print();
  }

  return <div className="space-y-6">
    <div className={`${CARD} flex flex-wrap items-center justify-between gap-3 p-4`}>
      <div className="min-w-0">
        <p className="text-sm font-bold text-slate-800">Xuất báo cáo PDF</p>
        <p className="mt-1 text-xs leading-5 text-slate-500">
          {dirty ? "Nhấn Xem báo cáo để áp dụng bộ lọc trước khi xuất PDF."
            : loading ? "Đang tải dữ liệu báo cáo..."
            : !ready ? "Cần tải thành công dữ liệu của nhóm báo cáo đang chọn."
            : `${printLabel} · Khổ A4 · In hoặc lưu thành PDF.`}
        </p>
      </div>
      <button
        type="button"
        disabled={!canExport}
        onClick={exportPdf}
        className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 text-sm font-semibold text-blue-700 shadow-sm transition-colors hover:border-blue-300 hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-blue-600"
      >
        <FileText size={17} />
        Xuất PDF
      </button>
    </div>
    {canExport && <ReportPrint
      branchName={branchName}
      filters={filters}
      order={printOrder}
      inventory={printInventory}
    />}
    {(tab === "ALL" || tab === "ORDER") && canOrder && (order.status === "loading" ? <Placeholder loading /> : order.status === "error" ? <ErrorPanel message={order.message} onRetry={() => { setOrder({ status: "loading" }); setOrderRevision(v => v + 1); }} /> : <OrderSection data={order.data} />)}
    {(tab === "ALL" || tab === "INVENTORY") && canInventory && (inventory.status === "loading" ? <Placeholder loading /> : inventory.status === "error" ? <ErrorPanel message={inventory.message} onRetry={() => { setInventory({ status: "loading" }); setInventoryRevision(v => v + 1); }} /> : <InventorySection data={inventory.data} branchLabel={branchLabel} />)}
  </div>;
}

// ============================================================
// PAGE — ADMIN / MANAGER
// ============================================================

export default function ReportPage() {
  const [access, setAccess] = useState<Result<Access>>({ status: "loading" });
  const [accessRevision, setAccessRevision] = useState(0);
  const [branches, setBranches] = useState<Result<Branch[]>>({ status: "loading" });
  const [branchRevision, setBranchRevision] = useState(0);
  const [draft, setDraft] = useState<Filters>(initialFilters);
  const [applied, setApplied] = useState<Filters>(initialFilters);
  const [filterError, setFilterError] = useState("");
  const [revision, setRevision] = useState(0);
  const [tab, setTab] = useState<Tab>("ALL");
  const auth = access.status === "success" ? access.data : null;
  const isAdmin = auth?.role === "ADMIN";
  const isManager = auth?.role === "MANAGER";

  useEffect(() => {
    let ignore = false;
    void (async () => {
      try {
        const user = await adminUserService.getMyPermissions();
        if (!Array.isArray(user?.roles) || !Array.isArray(user?.permissions)) throw new Error("Dữ liệu phân quyền không hợp lệ.");
        const role = user.roles.includes("ADMIN") ? "ADMIN" : user.roles.includes("MANAGER") ? "MANAGER" : null;
        if (!role) throw new Error("Chỉ ADMIN và MANAGER được xem báo cáo.");
        if (!user.permissions.includes("order-report:read") && !user.permissions.includes("inventory-report:read")) throw new Error("Bạn chưa được cấp quyền xem báo cáo.");
        const branchId = role === "MANAGER" ? user.employee_branch_id : null;
        if (role === "MANAGER" && !isBranchId(branchId)) throw new Error("Bạn chưa được phân công chi nhánh hợp lệ.");
        if (ignore) return;
        const filters = { ...initialFilters(), branchId };
        setDraft(filters); setApplied(filters); setTab("ALL"); setFilterError("");
        setAccess({ status: "success", data: { role, branchId, permissions: user.permissions } });
      } catch (error) { if (!ignore) setAccess({ status: "error", message: errorMessage(error, "User Service") }); }
    })();
    return () => { ignore = true; };
  }, [accessRevision]);

  useEffect(() => {
    if (!isAdmin) return;
    let ignore = false;
    void (async () => {
      try {
        const map = new Map<number, Branch>();
        let page = 1, totalPages = 1;
        do {
          const response = await adminBranchService.getBranchList(undefined, undefined, page, 100);
          if (ignore) return;
          if (response?.success !== true || !Array.isArray(response.data) || !isCount(response.pagination?.totalPages) || response.pagination.page !== page) throw new Error("Dữ liệu danh sách chi nhánh không hợp lệ.");
          for (const branch of response.data) {
            const id = Number(branch.branch_id);
            if (isBranchId(id) && typeof branch.branch_name === "string") map.set(id, { id, name: branch.branch_name.trim() || `Chi nhánh #${id}` });
          }
          totalPages = response.pagination.totalPages;
          page++;
        } while (page <= totalPages);
        if (!ignore) setBranches({ status: "success", data: [...map.values()] });
      } catch (error) { if (!ignore) setBranches({ status: "error", message: errorMessage(error, "Branch Service") }); }
    })();
    return () => { ignore = true; };
  }, [isAdmin, branchRevision]);

  const branchLabel = (id: number | null) => id === null ? "Toàn chuỗi cửa hàng" : (branches.status === "success" ? branches.data.find(i => i.id === id)?.name : undefined) || `Chi nhánh #${id}`;
  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!auth) return;
    const next = { ...draft, branchId: isManager ? auth.branchId : draft.branchId };
    const message = validateDates(next);
    if (message) { setFilterError(message); return; }
    setFilterError(""); setApplied(next); setRevision(v => v + 1);
  }
  function reset() {
    const next = { ...initialFilters(), branchId: isManager ? auth?.branchId ?? null : null };
    setDraft(next); setApplied(next); setFilterError(""); setRevision(v => v + 1);
  }
  const dirty = draft.branchId !== applied.branchId || draft.startDate !== applied.startDate || draft.endDate !== applied.endDate;
  const tabs: { value: Tab; label: string }[] = [{ value: "ALL", label: "Tổng quan" }];
  if (auth?.permissions.includes("order-report:read")) tabs.push({ value: "ORDER", label: "Doanh thu & đơn hàng" });
  if (auth?.permissions.includes("inventory-report:read")) tabs.push({ value: "INVENTORY", label: "Tồn kho" });

  return <section className="mx-auto w-full min-w-0 max-w-[1600px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
    <header className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-gradient-to-r from-white to-blue-50/60 p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-6">
      <div className="min-w-0"><div className="mb-3 flex items-center gap-1.5 text-xs font-medium text-slate-500"><span>Quản trị hệ thống</span><ChevronRight size={13} /><span className="text-blue-600">Báo cáo</span></div><div className="flex items-center gap-3"><span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-blue-200 bg-blue-50 text-blue-600"><BarChart3 size={24} /></span><div><h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Báo cáo kinh doanh</h1><p className="mt-1 text-sm leading-5 text-slate-500">Theo dõi doanh thu, đơn hàng và tình hình tồn kho.</p></div></div></div>
      <div className="inline-flex w-fit items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600"><CalendarDays size={16} className="text-blue-600" />Múi giờ Việt Nam (UTC+7)</div>
    </header>
    {access.status === "loading" && <Placeholder loading message="Đang xác minh quyền truy cập." />}
    {access.status === "error" && <ErrorPanel message={access.message} onRetry={() => { setAccess({ status: "loading" }); setBranches({ status: "loading" }); setAccessRevision(v => v + 1); }} />}
    {auth && <>
      <form onSubmit={apply} className={`${CARD} space-y-4 p-5`}>
        <div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="font-bold text-slate-800">Bộ lọc báo cáo</h2><p className="mt-1 text-xs text-slate-500">Chọn phạm vi và khoảng thời gian cần thống kê.</p></div><span className="inline-flex items-center gap-1.5 rounded-lg bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-700"><LockKeyhole size={13} />{isAdmin ? "Quản trị viên" : "Quản lý chi nhánh"}</span></div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-[minmax(0,1.4fr)_1fr_1fr_auto] xl:items-end">
          <label className="space-y-1.5"><span className="block text-xs font-semibold text-slate-600">Phạm vi</span>{isAdmin ? <select className={INPUT} value={draft.branchId ?? "ALL"} onChange={e => setDraft(v => ({ ...v, branchId: e.target.value === "ALL" ? null : Number(e.target.value) }))}><option value="ALL">Toàn chuỗi cửa hàng</option>{branches.status === "success" && branches.data.map(i => <option value={i.id} key={i.id}>{i.name}</option>)}</select> : <div className={`${INPUT} flex items-center gap-2 bg-slate-50`}><Store size={16} className="shrink-0 text-blue-600" /><span className="truncate">{branchLabel(auth.branchId)}</span></div>}</label>
          <label className="space-y-1.5"><span className="block text-xs font-semibold text-slate-600">Từ ngày</span><input className={INPUT} type="date" required max={todayVietnam()} value={draft.startDate} onChange={e => setDraft(v => ({ ...v, startDate: e.target.value }))} /></label>
          <label className="space-y-1.5"><span className="block text-xs font-semibold text-slate-600">Đến ngày</span><input className={INPUT} type="date" required max={todayVietnam()} value={draft.endDate} onChange={e => setDraft(v => ({ ...v, endDate: e.target.value }))} /></label>
          <div className="flex flex-wrap gap-2"><button type="submit" className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-blue-600"><BarChart3 size={16} />Xem báo cáo</button><button type="button" onClick={reset} className={`${BUTTON} h-11`}>Đặt lại</button></div>
        </div>
        {isAdmin && branches.status === "loading" && <p className="text-xs text-slate-500">Đang tải danh sách chi nhánh...</p>}
        {isAdmin && branches.status === "error" && <ErrorPanel message={branches.message} onRetry={() => { setBranches({ status: "loading" }); setBranchRevision(v => v + 1); }} />}
        {filterError && <ErrorPanel message={filterError} />}
        {dirty && <p className="text-xs font-medium text-amber-700">Bộ lọc đã thay đổi. Nhấn Xem báo cáo để áp dụng.</p>}
      </form>
      <div className={`${CARD} flex flex-wrap items-center justify-between gap-3 p-4`}><div><p className="text-sm font-bold text-slate-800">{branchLabel(applied.branchId)}</p><p className="mt-1 text-xs text-slate-500">Kỳ báo cáo: {dayLabel(applied.startDate)} – {dayLabel(applied.endDate)}</p></div><button type="button" className={BUTTON} onClick={() => setRevision(v => v + 1)}><RefreshCw size={16} />Làm mới</button></div>
      <nav aria-label="Nhóm báo cáo" className="flex flex-wrap gap-2">{tabs.map(i => <button type="button" key={i.value} aria-pressed={tab === i.value} onClick={() => setTab(i.value)} className={tab === i.value ? "rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm" : BUTTON}>{i.label}</button>)}</nav>
      <Reports
        key={`${applied.branchId}-${applied.startDate}-${applied.endDate}-${revision}`}
        access={auth}
        filters={applied}
        tab={tab}
        branchName={branchLabel(applied.branchId)}
        branchLabel={branchLabel}
        dirty={dirty}
      />
    </>}
  </section>;
}

