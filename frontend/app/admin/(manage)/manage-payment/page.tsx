"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent, ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  AlertCircle, ArrowLeftRight, CalendarDays, CheckCircle2, ChevronDown,
  ChevronLeft, ChevronRight, Clock, CreditCard, Eye, Hash, Info,
  LoaderCircle, ReceiptText, RefreshCw, Search, Settings2, ShoppingBag,
  UserRound, WalletCards, X,
} from "lucide-react";
import {
  adminPaymentService,
  type PaymentDetail,
  type PaymentListItem,
  type PaymentMethod,
  type PaymentMethodCode,
  type PaymentPagination,
  type PaymentStatusCode,
  type PaymentTransaction,
} from "@/lib/axios/services/admin-services/payment_service";

// ============================================================
// 1. TYPES & CONSTANTS
// ============================================================

type Query = {
  search: string;
  status: PaymentStatusCode | "";
  method: PaymentMethodCode | "";
  page: number;
  limit: number;
};
type ToastType = "success" | "error" | "info";
type ToastData = { id: number; type: ToastType; message: string };
type Notify = (type: ToastType, message: string) => void;
type ListResult =
  | { key: string; data: PaymentListItem[]; pagination: PaymentPagination; error?: never }
  | { key: string; error: string; data?: never; pagination?: never };
type CountResult = { total: number; paid: number; unpaid: number };

const INITIAL_QUERY: Query = { search: "", status: "", method: "", page: 1, limit: 10 };
const TOAST_DURATION = 5000;
const PAGE_SIZES = [10, 20, 50, 100];
const INPUT = "h-12 w-full rounded-xl border border-slate-300 bg-slate-50/70 text-sm text-slate-800 shadow-sm outline-none transition-all duration-200 placeholder:text-slate-400 hover:border-blue-300 hover:bg-white focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100 disabled:cursor-not-allowed disabled:opacity-50";
const BUTTON = "inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 shadow-sm transition-all duration-200 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40 disabled:active:scale-100";
const PRIMARY = "inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-blue-600 bg-blue-600 px-4 text-sm font-semibold text-white shadow-sm shadow-blue-600/15 transition-all duration-200 hover:bg-blue-700 hover:shadow-md active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40";
const ACTION = "inline-flex h-10 w-10 items-center justify-center rounded-xl border border-blue-200 bg-blue-50 text-blue-600 transition-all duration-200 hover:border-blue-300 hover:bg-blue-100 hover:shadow-sm active:scale-95 focus-visible:outline-2 focus-visible:outline-blue-600";

const STATUS_CONFIG = {
  UNPAID: { label: "Chưa thanh toán", style: "border-amber-200 bg-amber-50 text-amber-700", dot: "bg-amber-500" },
  PAID: { label: "Đã thanh toán", style: "border-emerald-200 bg-emerald-50 text-emerald-700", dot: "bg-emerald-500" },
} as const;
const TRANSACTION_CONFIG = {
  PENDING: { label: "Đang thực hiện", style: "border-amber-200 bg-amber-50 text-amber-700", dot: "bg-amber-500" },
  SUCCESS: { label: "Thành công", style: "border-emerald-200 bg-emerald-50 text-emerald-700", dot: "bg-emerald-500" },
  FAILED: { label: "Thất bại", style: "border-rose-200 bg-rose-50 text-rose-700", dot: "bg-rose-500" },
  CANCELLED: { label: "Đã hủy", style: "border-slate-200 bg-slate-100 text-slate-600", dot: "bg-slate-500" },
  EXPIRED: { label: "Hết hạn", style: "border-slate-200 bg-slate-100 text-slate-600", dot: "bg-slate-400" },
} as const;
const METHOD_CONFIG: Record<PaymentMethodCode, { label: string; style: string }> = {
  COD: { label: "Thanh toán khi nhận hàng", style: "border-slate-200 bg-slate-100 text-slate-700" },
  MOMO: { label: "MoMo", style: "border-pink-200 bg-pink-50 text-pink-700" },
  VNPAY: { label: "VNPAY", style: "border-blue-200 bg-blue-50 text-blue-700" },
};
const METHOD_CODES: PaymentMethodCode[] = ["COD", "MOMO", "VNPAY"];
const NUMBER = new Intl.NumberFormat("vi-VN");

// ============================================================
// 2. HELPERS
// ============================================================

function formatMoney(value: string | number, currency: string) {
  if (value == null || String(value).trim() === "") return "—";
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "—";
  try {
    return new Intl.NumberFormat("vi-VN", {
      style: "currency", currency: currency || "VND", maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${NUMBER.format(amount)} ${currency || ""}`.trim();
  }
}
function formatDate(value?: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "—";
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short",
  }).format(date);
}
function errorMessage(error: unknown, fallback: string) {
  const e = error as { response?: { status?: number; data?: { message?: unknown } }; message?: string } | null;
  const message = e?.response?.data?.message;
  if (Array.isArray(message)) {
    const joined = message.filter((item): item is string => typeof item === "string").join(" · ");
    if (joined) return joined;
  }
  if (typeof message === "string" && message.trim()) return message;
  if (e?.response?.status === 401) return "Phiên đăng nhập đã hết hạn.";
  if (e?.response?.status === 403) return "Bạn không có quyền truy cập thông tin này.";
  if (e?.response?.status === 404) return "Không tìm thấy thông tin thanh toán.";
  if (e?.message === "Network Error" || [502, 503, 504].includes(e?.response?.status ?? 0)) return "Không thể kết nối đến Payment Service.";
  return e?.message || fallback;
}
function validateList(response: Awaited<ReturnType<typeof adminPaymentService.getPaymentList>>, page: number, limit: number) {
  const pagination = response?.pagination;
  if (response?.success !== true || !Array.isArray(response.data) || !pagination ||
      pagination.page !== page || pagination.limit !== limit ||
      !Number.isSafeInteger(pagination.total) || pagination.total < 0 ||
      !Number.isSafeInteger(pagination.totalPages) || pagination.totalPages !== Math.ceil(pagination.total / limit)) {
    throw new Error(response?.message || "Dữ liệu danh sách thanh toán không hợp lệ.");
  }
  return response;
}

// ============================================================
// 3. UI COMPONENTS
// ============================================================

function ToastMessage({ toast, dismiss }: { toast: ToastData; dismiss: (id: number) => void }) {
  useEffect(() => {
    const timer = window.setTimeout(() => dismiss(toast.id), TOAST_DURATION);
    return () => window.clearTimeout(timer);
  }, [toast.id, dismiss]);
  const theme = {
    success: { title: "Thành công", icon: CheckCircle2, color: "text-emerald-600", bg: "bg-emerald-50" },
    error: { title: "Thất bại", icon: AlertCircle, color: "text-rose-600", bg: "bg-rose-50" },
    info: { title: "Thông báo", icon: Info, color: "text-blue-600", bg: "bg-blue-50" },
  }[toast.type];
  const Icon = theme.icon;
  return createPortal(
    <div className="pointer-events-none fixed right-3 top-4 z-[9999] w-[calc(100%-1.5rem)] max-w-[390px] sm:right-6 sm:top-6">
      <div role={toast.type === "error" ? "alert" : "status"} aria-atomic="true" className="payment-toast-in pointer-events-auto flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xl shadow-slate-900/10">
        <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${theme.bg} ${theme.color}`}><Icon size={22} /></span>
        <div className="min-w-0 flex-1 pt-0.5">
          <p className={`text-sm font-bold ${theme.color}`}>{theme.title}</p>
          <p className="mt-1 max-h-40 overflow-y-auto break-words text-sm leading-5 text-slate-600">{toast.message}</p>
        </div>
        <button type="button" aria-label="Đóng thông báo" onClick={() => dismiss(toast.id)} className={`relative grid h-8 w-8 shrink-0 place-items-center rounded-full transition hover:bg-slate-100 ${theme.color}`}>
          <svg viewBox="0 0 32 32" fill="none" className="pointer-events-none absolute inset-0 -rotate-90" aria-hidden="true">
            <circle cx="16" cy="16" r="13" stroke="currentColor" strokeWidth="2" opacity=".15" />
            <circle cx="16" cy="16" r="13" pathLength="100" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeDasharray="100 100" style={{ animation: `payment-toast-countdown ${TOAST_DURATION}ms linear forwards` }} />
          </svg>
          <X size={15} className="text-slate-500" />
        </button>
      </div>
    </div>, document.body,
  );
}

function StatusPill({ code, transaction = false, name }: { code: string; transaction?: boolean; name?: string }) {
  const config: Record<string, { label: string; style: string; dot: string }> = transaction ? TRANSACTION_CONFIG : STATUS_CONFIG;
  const item = Object.prototype.hasOwnProperty.call(config, code) ? config[code] : { label: name || code || "Không xác định", style: "border-slate-200 bg-slate-100 text-slate-600", dot: "bg-slate-400" };
  return <span className={`inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-xs font-semibold ${item.style}`}><span className={`h-1.5 w-1.5 shrink-0 rounded-full ${item.dot}`} />{item.label}</span>;
}
function MethodPill({ method }: { method?: PaymentMethod }) {
  const code = method?.payment_method_code;
  const config = code ? METHOD_CONFIG[code] : undefined;
  return <span className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${config?.style ?? "border-slate-200 bg-slate-50 text-slate-600"}`}><CreditCard size={14} />{code || "—"}</span>;
}
function TableHeading({ icon, children, center = false }: { icon: ReactNode; children: ReactNode; center?: boolean }) {
  return <th scope="col" className="border-b-2 border-r border-b-blue-200 border-r-blue-100 bg-blue-50 px-4 py-4 last:border-r-0">
    <div className={`flex items-center gap-2.5 ${center ? "justify-center" : ""}`}>
      <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-blue-200 bg-white text-blue-600">{icon}</span>
      <span className="text-sm font-semibold leading-5 text-slate-700">{children}</span>
    </div>
  </th>;
}
function StatCard({ title, value, description, icon, color, loading }: { title: string; value: number | null; description: string; icon: ReactNode; color: string; loading: boolean }) {
  return <article className="group min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-all duration-200 hover:border-blue-200 hover:shadow-md motion-safe:hover:-translate-y-0.5">
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0"><p className="text-sm font-medium text-slate-500">{title}</p>
        <div aria-live="polite" className="mt-2 text-3xl font-bold tracking-tight text-slate-900 tabular-nums">{loading ? <LoaderCircle aria-label="Đang tải" size={28} className="animate-spin text-slate-400" /> : value === null ? "—" : NUMBER.format(value)}</div>
        <p className="mt-2 text-xs leading-5 text-slate-500">{description}</p>
      </div>
      <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl transition-transform duration-200 motion-safe:group-hover:scale-110 ${color}`}>{icon}</span>
    </div>
  </article>;
}
function DetailRow({ icon, label, value }: { icon: ReactNode; label: string; value: ReactNode }) {
  return <div className="flex min-w-0 items-start gap-3 rounded-xl border border-slate-200 bg-white p-3.5 transition-all duration-200 hover:border-blue-200 hover:bg-blue-50/40">
    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-blue-50 text-blue-600">{icon}</span>
    <div className="min-w-0 flex-1"><p className="text-xs font-medium text-slate-500">{label}</p><div className="mt-1 break-words [overflow-wrap:anywhere] text-sm font-semibold leading-5 text-slate-800">{value ?? "—"}</div></div>
  </div>;
}
function ErrorNotice({ message, retry }: { message: string; retry: () => void }) {
  return <div role="alert" className="flex flex-wrap items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700"><AlertCircle size={19} className="mt-0.5 shrink-0" /><span className="min-w-0 flex-1 break-words">{message}</span><button type="button" onClick={retry} className="font-semibold underline underline-offset-2">Thử lại</button></div>;
}
function TransactionCard({ transaction, index }: { transaction: PaymentTransaction; index: number }) {
  return <article className="group rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition-all duration-200 hover:border-blue-200 hover:shadow-md">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="flex min-w-0 flex-1 items-start gap-3"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-600"><ArrowLeftRight size={19} /></span>
        <div className="min-w-0"><p className="text-xs text-slate-500">Giao dịch #{index + 1} · ID {transaction.payment_transaction_id}</p><p className="mt-1 break-all text-sm font-bold text-slate-800">{transaction.payment_transaction_transaction_code}</p></div>
      </div>
      <StatusPill transaction code={transaction.payment_transaction_status?.payment_transaction_status_code ?? ""} name={transaction.payment_transaction_status?.payment_transaction_status_name} />
    </div>
    <dl className="mt-4 grid gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3 sm:grid-cols-2">
      {[
        ["Mã giao dịch cổng thanh toán", transaction.payment_transaction_gateway_transaction_id || "—"],
        ["Mã phản hồi", transaction.payment_transaction_gateway_response_code || "—"],
        ["Thời gian tạo", formatDate(transaction.payment_transaction_created_at)],
        ["Cập nhật lần cuối", formatDate(transaction.payment_transaction_updated_at)],
        ["Thời gian hết hạn", formatDate(transaction.payment_transaction_expired_at)],
      ].map(([label, value]) => <div key={label} className="min-w-0"><dt className="text-xs text-slate-500">{label}</dt><dd className="mt-1 break-all text-sm font-medium text-slate-700">{value}</dd></div>)}
      <div className="min-w-0 sm:col-span-2"><dt className="text-xs text-slate-500">Thông báo từ cổng thanh toán</dt><dd className="mt-1 whitespace-pre-wrap break-words text-sm leading-6 text-slate-700">{transaction.payment_transaction_gateway_message || "—"}</dd></div>
    </dl>
  </article>;
}

// ============================================================
// 4. PAYMENT DETAIL MODAL (READ ONLY)
// ============================================================

function PaymentDetailModal({ paymentId, close, notify }: { paymentId: number; close: () => void; notify: Notify }) {
  const [detail, setDetail] = useState<PaymentDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const panel = useRef<HTMLDivElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true); setError(""); setDetail(null);
      try {
        const response = await adminPaymentService.getPaymentDetail(paymentId, controller.signal);
        if (controller.signal.aborted) return;
        if (response?.success !== true || response.data?.payment_id !== paymentId || !Array.isArray(response.data.payment_transaction)) throw new Error(response?.message || "Dữ liệu chi tiết thanh toán không hợp lệ.");
        setDetail(response.data);
      } catch (err) {
        if (controller.signal.aborted) return;
        const message = errorMessage(err, "Không thể tải chi tiết thanh toán.");
        setError(message); notify("error", message);
      } finally { if (!controller.signal.aborted) setLoading(false); }
    }
    void load();
    return () => controller.abort();
  }, [paymentId, attempt, notify]);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButton.current?.focus();
    return () => { document.body.style.overflow = overflow; if (previous?.isConnected) previous.focus({ preventScroll: true }); };
  }, []);
  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") { event.preventDefault(); close(); return; }
    if (event.key !== "Tab") return;
    const items = Array.from(panel.current?.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], [tabindex="0"]') ?? []).filter((item) => item.getClientRects().length > 0);
    if (!items.length) { event.preventDefault(); return; }
    const first = items[0], last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  }
  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/45 p-3 backdrop-blur-sm sm:p-6" onMouseDown={(event) => { if (event.target === event.currentTarget) close(); }}>
      <div ref={panel} role="dialog" aria-modal="true" aria-labelledby="payment-detail-title" onKeyDown={handleKeyDown} className="payment-dialog-in flex max-h-[calc(100dvh-2rem)] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <header className="flex shrink-0 items-start gap-3 border-b border-blue-100 bg-gradient-to-r from-blue-50 to-white px-5 py-5 sm:px-6">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-blue-200 bg-white text-blue-600"><ReceiptText size={22} /></span>
          <div className="min-w-0 flex-1"><h2 id="payment-detail-title" className="text-lg font-bold text-slate-900">Chi tiết thanh toán</h2><p className="mt-1 text-sm text-slate-500">Thông tin thanh toán và lịch sử giao dịch</p>{detail && <p className="mt-1 break-all text-xs font-semibold text-blue-600">{detail.payment_order_code}</p>}</div>
          <button ref={closeButton} type="button" onClick={close} aria-label="Đóng cửa sổ" className="rounded-xl p-2 text-slate-400 transition hover:bg-white hover:text-slate-800"><X size={21} /></button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-slate-50 p-4 sm:p-6" style={{ scrollbarWidth: "thin" }}>
          {loading ? <div role="status" className="flex min-h-52 flex-col items-center justify-center gap-3 text-sm text-slate-500"><LoaderCircle size={32} className="animate-spin text-blue-600" />Đang tải chi tiết thanh toán...</div>
          : error ? <ErrorNotice message={error} retry={() => setAttempt((n) => n + 1)} />
          : detail && <div className="space-y-5">
            <section className="rounded-2xl border border-blue-100 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-sm font-medium text-slate-500">Số tiền thanh toán</p><p className="mt-2 break-all text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{formatMoney(detail.payment_amount, detail.payment_currency)}</p><p className="mt-2 text-xs text-slate-500">Đơn vị tiền tệ: {detail.payment_currency}</p></div><div className="flex flex-wrap gap-2"><MethodPill method={detail.payment_method} /><StatusPill code={detail.payment_status?.payment_status_code ?? ""} name={detail.payment_status?.payment_status_name} /></div></div>
            </section>
            <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
              <h3 className="mb-4 flex items-center gap-2 text-sm font-bold text-slate-800"><ReceiptText size={18} className="text-blue-600" />Thông tin thanh toán</h3>
              <div className="grid gap-3 sm:grid-cols-2">
                <DetailRow icon={<Hash size={17} />} label="ID thanh toán" value={detail.payment_id} />
                <DetailRow icon={<ShoppingBag size={17} />} label="Mã đơn hàng" value={detail.payment_order_code} />
                <DetailRow icon={<Hash size={17} />} label="ID đơn hàng" value={detail.payment_order_id} />
                <DetailRow icon={<UserRound size={17} />} label="ID khách hàng" value={detail.payment_user_id} />
                <DetailRow icon={<CreditCard size={17} />} label="Phương thức thanh toán" value={detail.payment_method?.payment_method_name || detail.payment_method?.payment_method_code || "—"} />
                <DetailRow icon={<CheckCircle2 size={17} />} label="Trạng thái thanh toán" value={<StatusPill code={detail.payment_status?.payment_status_code ?? ""} name={detail.payment_status?.payment_status_name} />} />
                <DetailRow icon={<CalendarDays size={17} />} label="Ngày tạo" value={formatDate(detail.payment_created_at)} />
                <DetailRow icon={<Clock size={17} />} label="Cập nhật lần cuối" value={formatDate(detail.payment_updated_at)} />
              </div>
            </section>
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="flex items-center gap-2 text-base font-bold text-slate-800"><ArrowLeftRight size={19} className="text-blue-600" />Lịch sử giao dịch</h3><span className="rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">{detail.payment_transaction.length} giao dịch</span></div>
              {detail.payment_transaction.length === 0 ? <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500"><ReceiptText className="mx-auto mb-3 text-slate-300" size={28} />Chưa có giao dịch thanh toán.</div> : detail.payment_transaction.map((transaction, index) => <TransactionCard key={transaction.payment_transaction_id} transaction={transaction} index={index} />)}
            </section>
          </div>}
        </div>
        <footer className="flex shrink-0 justify-end gap-2 border-t border-slate-200 bg-white px-5 py-4"><button type="button" className={BUTTON} disabled={loading} onClick={() => setAttempt((n) => n + 1)}><RefreshCw size={16} />Làm mới</button><button type="button" className={PRIMARY} onClick={close}>Đóng</button></footer>
      </div>
    </div>, document.body,
  );
}

// ============================================================
// 5. MAIN PAGE
// ============================================================

export default function ManagePaymentPage() {
  const [keyword, setKeyword] = useState("");
  const [query, setQuery] = useState<Query>({ ...INITIAL_QUERY });
  const [reload, setReload] = useState(0);
  const [list, setList] = useState<ListResult | null>(null);
  const [counts, setCounts] = useState<CountResult | null>(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const [statsError, setStatsError] = useState("");
  const [methods, setMethods] = useState<PaymentMethod[]>([]);
  const [methodsLoading, setMethodsLoading] = useState(true);
  const [methodsError, setMethodsError] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [toast, setToast] = useState<ToastData | null>(null);
  const toastId = useRef(0);
  const refreshNotice = useRef(false);
  const notify = useCallback<Notify>((type, message) => setToast({ id: ++toastId.current, type, message }), []);
  const dismiss = useCallback((id: number) => setToast((current) => current?.id === id ? null : current), []);
  const { search, status, method, page, limit } = query;
  const requestKey = JSON.stringify([search, status, method, page, limit, reload]);
  const current = list?.key === requestKey ? list : null;
  const loading = !current;
  const rows = current?.data ?? [];
  const pagination = current?.pagination;
  const total = pagination?.total ?? 0;
  const totalPages = pagination?.totalPages ?? 0;
  const hasFilters = Boolean(keyword || status || method);

  // Debounce only the search term. Filter and page changes take effect immediately.
  useEffect(() => {
    const next = keyword.trim();
    if (next === search) return;
    const timer = window.setTimeout(() => setQuery((previous) => ({ ...previous, search: next, page: 1 })), 300);
    return () => window.clearTimeout(timer);
  }, [keyword, search]);

  // 1. GET PAYMENT LIST — server-side pagination and filtering.
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = validateList(await adminPaymentService.getPaymentList({ search: search || undefined, status: status || undefined, method: method || undefined, page, limit }, controller.signal), page, limit);
        if (controller.signal.aborted) return;
        const last = Math.max(1, response.pagination.totalPages);
        if (page > last) { setQuery((previous) => ({ ...previous, page: last })); return; }
        setList({ key: requestKey, data: response.data, pagination: response.pagination });
        if (refreshNotice.current) { refreshNotice.current = false; notify("success", "Đã làm mới danh sách thanh toán."); }
      } catch (err) {
        if (controller.signal.aborted) return;
        refreshNotice.current = false;
        const message = errorMessage(err, "Không thể tải danh sách thanh toán.");
        setList({ key: requestKey, error: message }); notify("error", message);
      }
    }
    void load();
    return () => controller.abort();
  }, [search, status, method, page, limit, requestKey, notify]);

  // Global statistics: use existing payment-list pagination.total, not current-page length.
  // Only one row per request; do not download all records or call a new API.
  useEffect(() => {
    const controller = new AbortController();
    async function loadCounts() {
      setStatsLoading(true); setStatsError("");
      try {
        const responses = await Promise.all([
          adminPaymentService.getPaymentList({ page: 1, limit: 1 }, controller.signal),
          adminPaymentService.getPaymentList({ status: "PAID", page: 1, limit: 1 }, controller.signal),
          adminPaymentService.getPaymentList({ status: "UNPAID", page: 1, limit: 1 }, controller.signal),
        ]);
        if (controller.signal.aborted) return;
        const [all, paid, unpaid] = responses.map((response) => validateList(response, 1, 1).pagination.total);
        setCounts({ total: all, paid, unpaid });
      } catch (err) {
        if (!controller.signal.aborted) { setCounts(null); setStatsError(errorMessage(err, "Không thể tải thống kê thanh toán.")); }
      } finally { if (!controller.signal.aborted) setStatsLoading(false); }
    }
    void loadCounts();
    return () => controller.abort();
  }, [reload]);

  // 2. GET PAYMENT METHOD LIST — load once and on manual refresh.
  useEffect(() => {
    const controller = new AbortController();
    async function loadMethods() {
      setMethodsLoading(true); setMethodsError("");
      try {
        const response = await adminPaymentService.getPaymentMethodList(controller.signal);
        if (controller.signal.aborted) return;
        if (response?.success !== true || !Array.isArray(response.data)) throw new Error(response?.message || "Dữ liệu phương thức thanh toán không hợp lệ.");
        setMethods(response.data);
      } catch (err) {
        if (!controller.signal.aborted) { setMethods([]); setMethodsError(errorMessage(err, "Không thể tải phương thức thanh toán.")); }
      } finally { if (!controller.signal.aborted) setMethodsLoading(false); }
    }
    void loadMethods();
    return () => controller.abort();
  }, [reload]);

  const pageNumbers = useMemo(() => {
    const start = Math.max(1, Math.min(page - 2, totalPages - 4));
    const end = Math.min(totalPages, start + 4);
    return Array.from({ length: Math.max(0, end - start + 1) }, (_, i) => start + i);
  }, [page, totalPages]);
  const methodOptions = methodsLoading || methodsError ? METHOD_CODES.map((code) => ({ code, label: METHOD_CONFIG[code].label })) : methods.filter((item) => METHOD_CODES.includes(item.payment_method_code)).map((item) => ({ code: item.payment_method_code, label: item.payment_method_name || METHOD_CONFIG[item.payment_method_code].label }));
  function resetFilters() {
    setKeyword(""); setQuery((previous) => ({ ...previous, search: "", status: "", method: "", page: 1 }));
    notify("info", "Đã đặt lại bộ lọc.");
  }
  function refresh() { refreshNotice.current = true; setReload((n) => n + 1); }
  function changePage(next: number) {
    if (loading || current?.error || next === page || next < 1 || next > totalPages) return;
    setQuery((previous) => ({ ...previous, page: next }));
  }

  // ==========================================================
  // 6. RENDER
  // ==========================================================
  return <>
    <main className="payment-page-in min-h-full space-y-6 text-slate-800">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="min-w-0"><div className="flex items-center gap-2 text-sm text-slate-500"><span>Quản trị hệ thống</span><ChevronRight size={14} /><span className="font-medium text-blue-600">Quản lý thanh toán</span></div>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900">Quản lý thanh toán</h1><p className="mt-1 text-sm leading-6 text-slate-500">Theo dõi thanh toán, phương thức và lịch sử giao dịch của các đơn hàng.</p></div>
        <div className="flex flex-wrap gap-2"><button type="button" onClick={refresh} disabled={loading || statsLoading || methodsLoading} className={BUTTON}><RefreshCw size={16} className={loading ? "animate-spin" : ""} />Làm mới</button></div>
      </header>

      {/* GLOBAL STATISTICS */}
      <section aria-label="Thống kê thanh toán" className="space-y-3">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <StatCard title="Tổng thanh toán" value={counts?.total ?? null} description="Tổng số bản ghi thanh toán trong hệ thống" icon={<WalletCards size={24} />} color="bg-blue-50 text-blue-600" loading={statsLoading} />
          <StatCard title="Đã thanh toán" value={counts?.paid ?? null} description="Thanh toán có trạng thái PAID" icon={<CheckCircle2 size={24} />} color="bg-emerald-50 text-emerald-600" loading={statsLoading} />
          <StatCard title="Chưa thanh toán" value={counts?.unpaid ?? null} description="Thanh toán có trạng thái UNPAID" icon={<Clock size={24} />} color="bg-amber-50 text-amber-600" loading={statsLoading} />
        </div>
        {statsError && <ErrorNotice message={statsError} retry={refresh} />}
      </section>

      {/* PAYMENT METHODS (READ ONLY) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><h2 className="flex items-center gap-2 text-base font-bold text-slate-800"><CreditCard size={19} className="text-blue-600" />Phương thức thanh toán</h2>{!methodsLoading && !methodsError && <span className="text-xs text-slate-500">{methods.length} phương thức</span>}</div>
        {methodsLoading ? <div role="status" className="flex items-center gap-2 py-3 text-sm text-slate-500"><LoaderCircle size={18} className="animate-spin text-blue-600" />Đang tải phương thức thanh toán...</div> : methodsError ? <ErrorNotice message={methodsError} retry={refresh} /> : methods.length === 0 ? <p className="text-sm text-slate-500">Chưa có phương thức thanh toán.</p> : <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{methods.map((item) => <article key={item.payment_method_id} className="group flex min-w-0 items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 transition-all duration-200 hover:border-blue-200 hover:bg-white hover:shadow-sm"><span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl border ${METHOD_CONFIG[item.payment_method_code]?.style ?? "border-slate-200 bg-white text-slate-600"}`}><CreditCard size={20} /></span><div className="min-w-0 flex-1"><p className="break-words text-sm font-bold text-slate-800">{item.payment_method_code}</p><p className="mt-1 break-words text-xs text-slate-500">{item.payment_method_name}</p></div><span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-1 text-xs font-medium ${item.payment_method_status ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-slate-200 bg-slate-100 text-slate-500"}`}><span className={`h-1.5 w-1.5 rounded-full ${item.payment_method_status ? "bg-emerald-500" : "bg-slate-400"}`} />{item.payment_method_status ? "Hoạt động" : "Tạm tắt"}</span></article>)}</div>}
      </section>

      {/* PAYMENT LIST */}
      <section aria-labelledby="payment-list-heading" className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 p-5"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 id="payment-list-heading" className="text-lg font-bold text-slate-900">Danh sách thanh toán</h2><p className="mt-1 text-sm text-slate-500">Tìm kiếm và lọc các bản ghi thanh toán theo đơn hàng.</p></div><button type="button" onClick={resetFilters} className={BUTTON}><RefreshCw size={15} />Đặt lại bộ lọc</button></div>
          <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-[minmax(220px,1.5fr)_minmax(180px,1fr)_minmax(180px,1fr)]">
            <div className="group"><label htmlFor="payment-search" className="mb-2 block text-sm font-semibold text-slate-700 transition group-focus-within:text-blue-600">Tìm kiếm</label><div className="relative"><Search size={19} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 transition group-focus-within:text-blue-600" /><input id="payment-search" value={keyword} maxLength={100} onChange={(e) => setKeyword(e.target.value)} placeholder="Mã đơn hàng, ID thanh toán, ID khách hàng..." className={`${INPUT} pl-11 pr-10`} />{keyword && <button type="button" aria-label="Xóa từ khóa" onClick={() => setKeyword("")} className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700"><X size={16} /></button>}</div></div>
            <div className="group"><label htmlFor="payment-status" className="mb-2 block text-sm font-semibold text-slate-700 transition group-focus-within:text-blue-600">Trạng thái thanh toán</label><div className="relative"><CheckCircle2 size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-blue-600" /><select id="payment-status" value={status} onChange={(e) => setQuery((previous) => ({ ...previous, search: keyword.trim(), status: e.target.value as Query["status"], page: 1 }))} className={`${INPUT} appearance-none pl-11 pr-9`}><option value="">Tất cả trạng thái</option><option value="PAID">Đã thanh toán</option><option value="UNPAID">Chưa thanh toán</option></select><ChevronDown size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" /></div></div>
            <div className="group"><label htmlFor="payment-method" className="mb-2 block text-sm font-semibold text-slate-700 transition group-focus-within:text-blue-600">Phương thức</label><div className="relative"><CreditCard size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-blue-600" /><select id="payment-method" value={method} onChange={(e) => setQuery((previous) => ({ ...previous, search: keyword.trim(), method: e.target.value as Query["method"], page: 1 }))} className={`${INPUT} appearance-none pl-11 pr-9`}><option value="">Tất cả phương thức</option>{methodOptions.map((item) => <option key={item.code} value={item.code}>{item.code} · {item.label}</option>)}</select><ChevronDown size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" /></div></div>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"><p aria-live="polite" className="text-sm text-slate-500">Kết quả: <span className="font-bold text-slate-800 tabular-nums">{pagination ? NUMBER.format(total) : "—"}</span> thanh toán</p><div className="flex items-center gap-2"><label htmlFor="payment-page-size" className="text-xs text-slate-500">Hiển thị</label><select id="payment-page-size" value={limit} onChange={(e) => setQuery((previous) => ({ ...previous, page: 1, limit: Number(e.target.value) }))} className="h-9 rounded-lg border border-slate-300 bg-white px-2 text-sm text-slate-700 outline-none hover:border-blue-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-100">{PAGE_SIZES.map((size) => <option key={size} value={size}>{size} dòng / trang</option>)}</select></div></div>
        <div className="max-h-[65vh] overflow-auto overscroll-contain" style={{ scrollbarWidth: "thin" }}>
          <table className="w-full min-w-[1320px] table-fixed border-separate border-spacing-0 text-left text-sm">
            <colgroup><col style={{ width: "7%" }} /><col style={{ width: "20%" }} /><col style={{ width: "11%" }} /><col style={{ width: "14%" }} /><col style={{ width: "13%" }} /><col style={{ width: "14%" }} /><col style={{ width: "11%" }} /><col style={{ width: "10%" }} /></colgroup>
            <thead className="sticky top-0 z-10"><tr><TableHeading icon={<Hash size={16} />}>ID</TableHeading><TableHeading icon={<ShoppingBag size={16} />}>Đơn hàng</TableHeading><TableHeading icon={<UserRound size={16} />}>Khách hàng</TableHeading><TableHeading icon={<WalletCards size={16} />}>Số tiền</TableHeading><TableHeading icon={<CreditCard size={16} />}>Phương thức</TableHeading><TableHeading icon={<CheckCircle2 size={16} />}>Trạng thái</TableHeading><TableHeading icon={<ArrowLeftRight size={16} />}>Giao dịch</TableHeading><TableHeading center icon={<Settings2 size={16} />}>Thao tác</TableHeading></tr></thead>
            <tbody className="[&_td]:border-b [&_td]:border-slate-100">
              {loading ? <tr><td colSpan={8} className="px-5 py-16 text-center"><LoaderCircle size={30} className="mx-auto animate-spin text-blue-600" /><p role="status" className="mt-3 text-sm text-slate-500">Đang tải danh sách thanh toán...</p></td></tr> : current?.error ? <tr><td colSpan={8} className="px-5 py-16 text-center"><AlertCircle size={28} className="mx-auto text-rose-500" /><p role="alert" className="mt-3 text-sm font-medium text-rose-700">{current.error}</p><button type="button" className={`${BUTTON} mt-4`} onClick={refresh}><RefreshCw size={16} />Thử lại</button></td></tr> : rows.length === 0 ? <tr><td colSpan={8} className="px-5 py-16 text-center"><ReceiptText size={30} className="mx-auto text-slate-300" /><p className="mt-3 font-semibold text-slate-800">Không tìm thấy thanh toán</p><p className="mt-1 text-sm text-slate-500">{hasFilters ? "Thử thay đổi từ khóa hoặc bộ lọc." : "Chưa có dữ liệu thanh toán."}</p>{hasFilters && <button type="button" onClick={resetFilters} className={`${BUTTON} mt-4`}>Xóa bộ lọc</button>}</td></tr> : rows.map((payment) => <tr key={payment.payment_id} className="group bg-white transition-colors duration-200 even:bg-slate-50/60 hover:bg-blue-50/80 focus-within:bg-blue-50/80">
                <td className="px-4 py-4 font-semibold tabular-nums text-slate-700">#{payment.payment_id}</td>
                <td className="px-4 py-4"><div className="flex min-w-0 items-center gap-2.5"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-blue-100 bg-blue-50 text-blue-600 transition-transform motion-safe:group-hover:scale-105"><ReceiptText size={19} /></span><div className="min-w-0"><p className="break-all font-semibold text-slate-800">{payment.payment_order_code}</p><p className="mt-1 text-xs text-slate-500">ID đơn: {payment.payment_order_id}</p><p className="mt-1 text-xs text-slate-500">{formatDate(payment.payment_created_at)}</p></div></div></td>
                <td className="px-4 py-4 font-medium tabular-nums text-slate-700">#{payment.payment_user_id}</td>
                <td className="px-4 py-4"><p className="break-words font-bold tabular-nums text-slate-900">{formatMoney(payment.payment_amount, payment.payment_currency)}</p><p className="mt-1 text-xs text-slate-500">{payment.payment_currency}</p></td>
                <td className="px-4 py-4"><MethodPill method={payment.payment_method} /><p className="mt-1 break-words text-xs text-slate-500">{payment.payment_method?.payment_method_name || "—"}</p></td>
                <td className="px-4 py-4"><StatusPill code={payment.payment_status?.payment_status_code ?? ""} name={payment.payment_status?.payment_status_name} /></td>
                <td className="px-4 py-4"><span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700"><ArrowLeftRight size={14} className="text-blue-600" />{payment._count?.payment_transaction ?? "—"} giao dịch</span></td>
                <td className="px-3 py-4 text-center"><button type="button" className={ACTION} title="Xem chi tiết thanh toán" aria-label={`Xem chi tiết thanh toán ${payment.payment_id}`} onClick={() => setSelectedId(payment.payment_id)}><Eye size={19} /></button></td>
              </tr>)}
            </tbody>
          </table>
        </div>
        {pagination && <div className="flex flex-col gap-3 border-t border-slate-200 bg-slate-50/40 px-5 py-4 md:flex-row md:items-center md:justify-between"><p className="text-sm text-slate-500">Hiển thị <span className="font-semibold text-slate-800 tabular-nums">{rows.length ? NUMBER.format((page - 1) * limit + 1) : 0}–{rows.length ? NUMBER.format((page - 1) * limit + rows.length) : 0}</span> trên <span className="font-semibold text-slate-800">{NUMBER.format(total)}</span> thanh toán</p><nav aria-label="Phân trang thanh toán" className="flex flex-wrap items-center gap-2"><button type="button" aria-label="Trang trước" disabled={page <= 1 || loading} className={`${BUTTON} !h-9 !px-3`} onClick={() => changePage(page - 1)}><ChevronLeft size={16} />Trước</button>{pageNumbers.map((number) => <button type="button" key={number} aria-current={page === number ? "page" : undefined} onClick={() => changePage(number)} className={`h-9 min-w-9 rounded-lg border px-2 text-sm font-semibold transition active:scale-95 ${page === number ? "border-blue-600 bg-blue-600 text-white shadow-sm" : "border-slate-300 bg-white text-slate-700 hover:border-blue-300 hover:bg-blue-50"}`}>{number}</button>)}<button type="button" aria-label="Trang sau" disabled={page >= totalPages || loading} className={`${BUTTON} !h-9 !px-3`} onClick={() => changePage(page + 1)}>Sau<ChevronRight size={16} /></button></nav></div>}
      </section>
    </main>
    {selectedId !== null && <PaymentDetailModal key={selectedId} paymentId={selectedId} close={() => setSelectedId(null)} notify={notify} />}
    {toast && <ToastMessage key={toast.id} toast={toast} dismiss={dismiss} />}
    <style>{`
      .payment-page-in { animation: payment-page-enter 360ms ease-out; }
      .payment-dialog-in { animation: payment-dialog-enter 220ms ease-out; }
      .payment-toast-in { animation: payment-toast-enter 220ms ease-out; }
      @keyframes payment-page-enter { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
      @keyframes payment-dialog-enter { from { opacity: 0; transform: translateY(10px) scale(.98); } to { opacity: 1; transform: none; } }
      @keyframes payment-toast-enter { from { opacity: 0; transform: translateX(12px); } to { opacity: 1; transform: none; } }
      @keyframes payment-toast-countdown { from { stroke-dashoffset: 0; } to { stroke-dashoffset: 100; } }
      @media (prefers-reduced-motion: reduce) { .payment-page-in, .payment-dialog-in, .payment-toast-in { animation: none; } }
    `}</style>
  </>;
}
