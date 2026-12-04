"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent, KeyboardEvent, ReactNode } from "react";
import { createPortal } from "react-dom";
import { AlertCircle, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, Clock, Eye, Info, Loader2, Mail, MapPin, Pencil, Phone, Plus, Power, RefreshCw, Save, Search, Settings2, Store, X } from "lucide-react";
import { adminBranchService } from "@/lib/axios/services/admin-services/branch_service";
import type {
  BranchStatus,
  DayOfWeek,
  CreateBranchDto,
  UpsertBranchAddressDto,
  BusinessHourItemDto,
} from "@/lib/axios/services/admin-services/branch_service";

// ============================================================
// TYPES & CONSTANTS
// ============================================================

type BranchAddress = UpsertBranchAddressDto & {
  branch_address_id: string;
  branch_id: string;
};

type BusinessHour = BusinessHourItemDto & {
  branch_business_hour_id: string;
  branch_id: string;
};

type Branch = CreateBranchDto & {
  branch_id: string;
  branch_status: BranchStatus;
  branch_created_at: string;
  branch_updated_at: string;
  address: BranchAddress | null;
  businessHours: BusinessHour[];
};

type Pagination = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

type BranchListResponse = {
  success: boolean;
  data: Branch[];
  pagination: Pagination;
};

type Query = {
  search: string;
  status: BranchStatus | "";
  page: number;
  limit: number;
};

type Mode = "create" | "detail" | "edit" | "address" | "hours" | "status";
type ModalState = { mode: "create"; branch?: undefined } | {
  mode: Exclude<Mode, "create">;
  branch: Branch;
};
type ToastType = "success" | "error" | "info";
type Notify = (type: ToastType, message: string) => void;
type Toast = { id: number; type: ToastType; message: string };
const TOAST_DURATION = 5000;

const DAYS: { value: DayOfWeek; label: string }[] = [
  { value: "MONDAY", label: "Thứ Hai" },
  { value: "TUESDAY", label: "Thứ Ba" },
  { value: "WEDNESDAY", label: "Thứ Tư" },
  { value: "THURSDAY", label: "Thứ Năm" },
  { value: "FRIDAY", label: "Thứ Sáu" },
  { value: "SATURDAY", label: "Thứ Bảy" },
  { value: "SUNDAY", label: "Chủ Nhật" },
];

const STATUS: Record<BranchStatus, { label: string; style: string; dot: string; description: string }> = {
  ACTIVE: {
    label: "Đang hoạt động",
    style: "border-emerald-200 bg-emerald-50 text-emerald-700",
    dot: "bg-emerald-500",
    description: "Chi nhánh có trạng thái đang hoạt động.",
  },
  INACTIVE: {
    label: "Tạm ngừng",
    style: "border-amber-200 bg-amber-50 text-amber-700",
    dot: "bg-amber-500",
    description: "Chi nhánh tạm ngừng hoạt động và có thể mở lại.",
  },
  CLOSED: {
    label: "Đã đóng cửa",
    style: "border-slate-200 bg-slate-100 text-slate-600",
    dot: "bg-slate-500",
    description: "Đánh dấu chi nhánh đã đóng cửa.",
  },
};

const STATUS_VALUES: BranchStatus[] = ["ACTIVE", "INACTIVE", "CLOSED"];
const INITIAL_QUERY: Query = { search: "", status: "", page: 1, limit: 10 };
const EMPTY_INFO: CreateBranchDto = {
  branch_code: "", branch_name: "", branch_phone: "", branch_email: "",
};
const EMPTY_ADDRESS: UpsertBranchAddressDto = {
  branch_address_address_line: "", branch_address_ward: "", branch_address_province: "",
};

const INPUT_CLASS = "h-12 w-full min-w-0 rounded-xl border border-slate-300 bg-slate-50/70 px-3.5 text-sm text-slate-800 shadow-sm outline-none transition-all duration-200 placeholder:text-slate-400 hover:border-blue-400 hover:bg-white focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-500/10 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:opacity-60 motion-reduce:transition-none";
const BUTTON_CLASS = "branch-ui-button inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 shadow-sm transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-40";
const PRIMARY_CLASS = "branch-ui-button inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-50";
const DETAIL_BUTTON = "branch-ui-button group inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 hover:border-blue-300 hover:bg-blue-100 focus-visible:outline-2 focus-visible:outline-blue-600";
const EDIT_BUTTON = "branch-ui-button group inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100 focus-visible:outline-2 focus-visible:outline-amber-500";
const STAT_CARDS = [
  { key: "total", status: undefined, label: "Tổng chi nhánh", icon: Store, color: "bg-blue-50 text-blue-600" },
  { key: "ACTIVE", status: "ACTIVE", label: "Đang hoạt động", icon: CheckCircle2, color: "bg-emerald-50 text-emerald-600" },
  { key: "INACTIVE", status: "INACTIVE", label: "Tạm ngừng", icon: Clock, color: "bg-amber-50 text-amber-600" },
  { key: "CLOSED", status: "CLOSED", label: "Đã đóng cửa", icon: Power, color: "bg-slate-100 text-slate-600" },
] as const;
type StatKey = (typeof STAT_CARDS)[number]["key"];
type StatValue = { status: "success"; total: number } | { status: "error"; message: string };
type StatsResult = { key: number; values: Partial<Record<StatKey, StatValue>> };

// ============================================================
// HELPERS
// ============================================================

function getErrorMessage(error: unknown, fallback: string): string {
  const e = error as { response?: { data?: { message?: unknown }; status?: number }; message?: string } | null;
  const message = e?.response?.data?.message;
  if (Array.isArray(message)) {
    const joined = message.filter((item): item is string => typeof item === "string").join(" · ");
    if (joined) return joined;
  }
  if (typeof message === "string" && message.trim()) return message;
  if (e?.response?.status === 401) return "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.";
  if (e?.response?.status === 403) return "Bạn không có quyền thực hiện chức năng này.";
  if (e?.response?.status === 404) return "Không tìm thấy chi nhánh hoặc API không khả dụng.";
  if (e?.response?.status === 502 || e?.response?.status === 503 || e?.response?.status === 504) {
    return "Không thể kết nối đến dịch vụ. Vui lòng thử lại.";
  }
  if (e?.message === "Network Error") return "Không thể kết nối đến Branch Service.";
  return e?.message || fallback;
}

function getInfo(branch?: Branch): CreateBranchDto {
  if (!branch) return { ...EMPTY_INFO };
  return {
    branch_code: branch.branch_code,
    branch_name: branch.branch_name,
    branch_phone: branch.branch_phone,
    branch_email: branch.branch_email,
  };
}

function getAddress(branch?: Branch): UpsertBranchAddressDto {
  const a = branch?.address;
  return a ? {
    branch_address_address_line: a.branch_address_address_line,
    branch_address_ward: a.branch_address_ward,
    branch_address_province: a.branch_address_province,
  } : { ...EMPTY_ADDRESS };
}

function fullAddress(address: BranchAddress | null | undefined): string {
  if (!address) return "Chưa cập nhật địa chỉ";
  return [address.branch_address_address_line, address.branch_address_ward, address.branch_address_province]
    .filter(Boolean).join(", ") || "Chưa cập nhật địa chỉ";
}

function makeWeek(hours: BusinessHourItemDto[] = []): BusinessHourItemDto[] {
  return DAYS.map(({ value }) => {
    const hour = hours.find((item) => item.branch_business_hour_day_of_week === value);
    return {
      branch_business_hour_day_of_week: value,
      branch_business_hour_is_closed: hour?.branch_business_hour_is_closed ?? true,
      branch_business_hour_open_time: hour && !hour.branch_business_hour_is_closed ? hour.branch_business_hour_open_time : null,
      branch_business_hour_close_time: hour && !hour.branch_business_hour_is_closed ? hour.branch_business_hour_close_time : null,
    };
  });
}

function timeSeconds(value: string): number {
  if (!/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(value)) return NaN;
  const [h, m, s = 0] = value.split(":").map(Number);
  return h * 3600 + m * 60 + s;
}

function formatTime(value: string | null | undefined): string {
  if (!value) return "—";
  return value.length === 8 && value.endsWith(":00") ? value.slice(0, 5) : value;
}

function formatDate(value: string): string {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "—";
  return new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh" }).format(date);
}

function numberLabel(value: number) { return value.toLocaleString("vi-VN"); }

// ============================================================
// UI COMPONENTS — LUCIDE REACT
// ============================================================

function StatusPill({ status }: { status: BranchStatus }) {
  const item = STATUS[status];
  return <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 py-1.5 text-xs font-semibold ${item.style}`}><span className={`h-1.5 w-1.5 rounded-full ${item.dot}`} />{item.label}</span>;
}

function Field({ label, children, required = false }: { label: string; children: ReactNode; required?: boolean }) {
  return <label className="group block min-w-0 space-y-2"><span className="block text-sm font-semibold text-slate-700 transition-colors group-focus-within:text-blue-600">{label}{required && <span className="ml-1 text-red-500">*</span>}</span>{children}</label>;
}

function ErrorNotice({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return <div role="alert" className="flex flex-wrap items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700"><AlertCircle className="mt-0.5 h-5 w-5" /><span className="min-w-0 flex-1 break-words">{message}</span>{onRetry && <button type="button" onClick={onRetry} className="font-medium underline underline-offset-2">Thử lại</button>}</div>;
}

function TableHeading({ icon, children, center = false, compact = false }: {
  icon?: ReactNode; children: ReactNode; center?: boolean; compact?: boolean;
}) {
  return (
    <th scope="col" className={`border-b-2 border-blue-200 border-r border-r-blue-100 bg-blue-50 py-3 text-[13px] font-semibold text-slate-700 last:border-r-0 ${compact ? "px-2" : "px-3"} ${center ? "text-center" : "text-left"}`}>
      <div className={`flex items-center gap-2 whitespace-nowrap ${center ? "justify-center" : ""}`}>
        {icon && <span aria-hidden="true" className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-blue-100 bg-white text-blue-600 shadow-sm">{icon}</span>}
        <span>{children}</span>
      </div>
    </th>
  );
}

const TOAST_STYLES = {
  success: { title: "Thành công", icon: CheckCircle2, iconClass: "bg-emerald-50 text-emerald-600", ring: "text-emerald-500" },
  error: { title: "Thất bại", icon: AlertCircle, iconClass: "bg-rose-50 text-rose-600", ring: "text-rose-500" },
  info: { title: "Thông báo", icon: Info, iconClass: "bg-blue-50 text-blue-600", ring: "text-blue-500" },
};

function ToastMessage({ toast, dismiss }: { toast: Toast; dismiss: (id: number) => void }) {
  useEffect(() => {
    const timer = window.setTimeout(() => dismiss(toast.id), TOAST_DURATION);
    return () => window.clearTimeout(timer);
  }, [toast.id, dismiss]);
  const style = TOAST_STYLES[toast.type];
  const ToastIcon = style.icon;
  return createPortal(
    <div className="pointer-events-none fixed right-3 top-4 z-[9999] w-[calc(100%_-_1.5rem)] max-w-[390px] sm:right-6 sm:top-6">
      <div role={toast.type === "error" ? "alert" : "status"} aria-atomic="true" className="branch-toast-enter pointer-events-auto flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xl shadow-slate-900/10">
        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${style.iconClass}`}><ToastIcon size={21} /></span>
        <div className="min-w-0 flex-1 py-0.5">
          <p className="text-sm font-semibold text-slate-900">{style.title}</p>
          <p className="mt-1 max-h-32 overflow-y-auto break-words text-sm leading-5 text-slate-600">{toast.message}</p>
        </div>
        <button type="button" aria-label="Đóng thông báo" title="Đóng thông báo" onClick={() => dismiss(toast.id)} className="relative grid h-8 w-8 shrink-0 place-items-center rounded-full text-slate-400 transition hover:bg-slate-50 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-blue-500">
          <svg aria-hidden="true" className={`pointer-events-none absolute inset-0 h-8 w-8 -rotate-90 ${style.ring}`} viewBox="0 0 32 32" fill="none">
            <circle cx="16" cy="16" r="13" stroke="currentColor" opacity=".15" strokeWidth="2" />
            <circle cx="16" cy="16" r="13" pathLength="100" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeDasharray="100 100" style={{ animation: `branch-toast-countdown ${TOAST_DURATION}ms linear forwards` }} />
          </svg>
          <X size={15} />
        </button>
      </div>
    </div>, document.body,
  );
}

// ============================================================
// MODAL: CREATE / DETAIL / EDIT / ADDRESS / HOURS / STATUS
// ============================================================

const MODE_META: Record<Mode, { title: string; subtitle: string; icon: typeof Store }> = {
  create: { title: "Thêm chi nhánh", subtitle: "Tạo thông tin cơ bản cho chi nhánh mới.", icon: Plus },
  detail: { title: "Chi tiết chi nhánh", subtitle: "Thông tin, địa chỉ và lịch hoạt động.", icon: Store },
  edit: { title: "Cập nhật thông tin", subtitle: "Chỉnh sửa thông tin chung của chi nhánh.", icon: Pencil },
  address: { title: "Địa chỉ chi nhánh", subtitle: "Thêm hoặc cập nhật địa chỉ của chi nhánh.", icon: MapPin },
  hours: { title: "Giờ hoạt động", subtitle: "Thiết lập lịch mở cửa trong 7 ngày của tuần.", icon: Clock },
  status: { title: "Cập nhật trạng thái", subtitle: "Thay đổi trạng thái hoạt động của chi nhánh.", icon: Settings2 },
};
const TABS: Exclude<Mode, "create">[] = ["detail", "edit", "address", "hours", "status"];
const TAB_LABELS: Record<Exclude<Mode, "create">, string> = { detail: "Chi tiết", edit: "Thông tin", address: "Địa chỉ", hours: "Giờ hoạt động", status: "Trạng thái" };

function BranchModal({ state, close, changeMode, onSaved, notify }: {
  state: ModalState;
  close: () => void;
  changeMode: (mode: Exclude<Mode, "create">, branch: Branch) => void;
  onSaved: () => void;
  notify: Notify;
}) {
  const { mode, branch } = state;
  const branchId = branch?.branch_id;
  const meta = MODE_META[mode];
  const ModalIcon = meta.icon;
  const [detail, setDetail] = useState<Branch | undefined>(branch);
  const [info, setInfo] = useState<CreateBranchDto>(() => getInfo(branch));
  const [address, setAddress] = useState<UpsertBranchAddressDto>(() => getAddress(branch));
  const [hours, setHours] = useState<BusinessHourItemDto[]>(() => makeWeek(branch?.businessHours));
  const [status, setStatus] = useState<BranchStatus>(branch?.branch_status ?? "ACTIVE");
  const [configured, setConfigured] = useState(false);
  const [loading, setLoading] = useState(mode !== "create");
  const [loadError, setLoadError] = useState("");
  const [formError, setFormError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const submitting = useRef(false);
  const panelRef = useRef<HTMLDivElement>(null);

  // Fetch fresh detail or business hours, depending on the active tab.
  useEffect(() => {
    if (mode === "create" || !branchId) return;
    let active = true;
    setLoading(true);
    setLoadError("");
    const load = async () => {
      try {
        if (mode === "hours") {
          const response = await adminBranchService.getBranchBusinessHours(branchId);
          if (!response?.success || response.data?.branch_id !== branchId || !Array.isArray(response.data?.businessHours)) throw new Error(response?.message || "Dữ liệu Branch Service trả về không hợp lệ.");
          if (!active) return;
          setHours(makeWeek(response.data.businessHours));
          setConfigured(response.data.is_configured === true);
        } else {
          const response = await adminBranchService.getBranchDetail(branchId);
          if (!response?.success || response.data?.branch_id !== branchId) throw new Error(response?.message || "Dữ liệu Branch Service trả về không hợp lệ.");
          if (!active) return;
          const data: Branch = response.data;
          setDetail(data);
          setInfo(getInfo(data));
          setAddress(getAddress(data));
          setStatus(data.branch_status);
        }
      } catch (error) {
        if (active) {
          const message = getErrorMessage(error, "Không thể tải thông tin chi nhánh.");
          setLoadError(message);
          notify("error", message);
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => { active = false; };
  }, [branchId, mode, attempt, notify]);

  // Restore focus and prevent background scrolling while the modal is open.
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panelRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      if (previous?.isConnected) previous.focus();
    };
  }, []);

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape" && !submitting.current) { event.preventDefault(); close(); return; }
    if (event.key !== "Tab") return;
    const elements = Array.from(panelRef.current?.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex="0"]') ?? [])
      .filter((element) => element.getClientRects().length > 0);
    if (!elements.length) { event.preventDefault(); return; }
    const first = elements[0], last = elements[elements.length - 1];
    if (event.shiftKey && (document.activeElement === first || document.activeElement === panelRef.current)) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && (document.activeElement === last || document.activeElement === panelRef.current)) { event.preventDefault(); first.focus(); }
  }

  function updateHour(day: DayOfWeek, patch: Partial<BusinessHourItemDto>) {
    setHours((previous) => previous.map((hour) => hour.branch_business_hour_day_of_week === day ? { ...hour, ...patch } : hour));
    setFormError("");
  }

  function toggleClosed(day: DayOfWeek, closed: boolean) {
    updateHour(day, {
      branch_business_hour_is_closed: closed,
      branch_business_hour_open_time: closed ? null : "08:00",
      branch_business_hour_close_time: closed ? null : "22:00",
    });
  }

  function applyExampleHours() {
    setHours(DAYS.map(({ value }) => ({
      branch_business_hour_day_of_week: value,
      branch_business_hour_is_closed: false,
      branch_business_hour_open_time: "08:00",
      branch_business_hour_close_time: "22:00",
    })));
    setFormError("");
  }

  function reportFormError(message: string) {
    setFormError(message);
    notify("error", message);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || loading || loadError || mode === "detail") return;
    setFormError("");

    const invalid = event.currentTarget.querySelector<HTMLInputElement>("input:invalid, select:invalid, textarea:invalid");
    if (invalid) {
      const label = invalid.getAttribute("aria-label") || invalid.closest("label")?.querySelector("span")?.textContent?.replace(/\*$/, "").trim() || "thông tin chi nhánh";
      invalid.focus();
      reportFormError(invalid.validity.typeMismatch ? "Email không hợp lệ." : `Vui lòng kiểm tra ${label.toLowerCase()}.`);
      return;
    }

    const cleanInfo = {
      branch_code: info.branch_code.trim(), branch_name: info.branch_name.trim(),
      branch_phone: info.branch_phone.trim(), branch_email: info.branch_email.trim(),
    };
    const cleanAddress = {
      branch_address_address_line: address.branch_address_address_line.trim(),
      branch_address_ward: address.branch_address_ward.trim(),
      branch_address_province: address.branch_address_province.trim(),
    };
    if ((mode === "create" || mode === "edit") && Object.values(cleanInfo).some((value) => !value)) {
      reportFormError("Vui lòng nhập đầy đủ thông tin chi nhánh."); return;
    }
    if (mode === "address" && Object.values(cleanAddress).some((value) => !value)) {
      reportFormError("Vui lòng nhập đầy đủ thông tin địa chỉ."); return;
    }
    if (mode !== "create" && !branchId) { reportFormError("ID chi nhánh không hợp lệ."); return; }
    const cleanHours = hours.map((hour) => ({ ...hour,
      branch_business_hour_open_time: hour.branch_business_hour_is_closed ? null : hour.branch_business_hour_open_time,
      branch_business_hour_close_time: hour.branch_business_hour_is_closed ? null : hour.branch_business_hour_close_time,
    }));
    if (mode === "hours") {
      for (const hour of cleanHours) {
        if (hour.branch_business_hour_is_closed) continue;
        const label = DAYS.find((day) => day.value === hour.branch_business_hour_day_of_week)?.label ?? "";
        const open = timeSeconds(hour.branch_business_hour_open_time ?? "");
        const closeTime = timeSeconds(hour.branch_business_hour_close_time ?? "");
        if (!Number.isFinite(open) || !Number.isFinite(closeTime) || open >= closeTime) {
          reportFormError(`${label}: Giờ đóng cửa phải lớn hơn giờ mở cửa và cả hai phải hợp lệ.`); return;
        }
      }
    }
    if (mode === "status" && status === detail?.branch_status) { reportFormError("Vui lòng chọn trạng thái khác trạng thái hiện tại."); return; }

    submitting.current = true;
    setSaving(true);
    try {
      let response: { success?: boolean; message?: string };
      switch (mode) {
        case "create": response = await adminBranchService.createBranch(cleanInfo); break;
        case "edit": response = await adminBranchService.updateBranch(branchId!, cleanInfo); break;
        case "address": response = await adminBranchService.upsertBranchAddress(branchId!, cleanAddress); break;
        case "hours": response = await adminBranchService.updateBranchBusinessHours(branchId!, { businessHours: cleanHours }); break;
        case "status": response = await adminBranchService.updateBranchStatus(branchId!, { branch_status: status }); break;
      }
      if (response?.success !== true) throw new Error(response?.message || "Dữ liệu Branch Service trả về không hợp lệ.");
      notify("success", response.message || "Lưu thông tin thành công.");
      onSaved();
    } catch (error) {
      const message = getErrorMessage(error, "Không thể lưu thông tin chi nhánh. Vui lòng thử lại.");
      setFormError(message);
      notify("error", message);
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  }

  const current = detail ?? branch;
  const readOnly = mode === "detail";
  const wide = mode === "detail" || mode === "hours";
  const canSave = !saving && !loading && !loadError && (mode !== "status" || status !== current?.branch_status);

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-slate-900/45 p-3 backdrop-blur-sm sm:p-6" onMouseDown={(event) => { if (event.target === event.currentTarget && !submitting.current) close(); }}>
      <div ref={panelRef} tabIndex={-1} onKeyDown={handleKeyDown} role="dialog" aria-modal="true" aria-labelledby="branch-modal-title" className={`branch-detail-dialog flex max-h-[calc(100dvh-2rem)] w-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl outline-none ${wide ? "max-w-6xl" : "max-w-2xl"}`}>
        <header className="flex shrink-0 items-start gap-3 border-b border-slate-200 bg-gradient-to-r from-white to-blue-50/60 px-5 py-4 sm:px-6">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600"><ModalIcon className="h-5 w-5" /></div>
          <div className="min-w-0 flex-1"><h2 id="branch-modal-title" className="text-lg font-semibold text-slate-900">{meta.title}</h2><p className="mt-0.5 text-sm text-slate-500">{meta.subtitle}</p>{current && <p className="mt-1 truncate text-xs font-medium text-blue-600">{current.branch_code} · {current.branch_name}</p>}</div>
          <button type="button" onClick={close} disabled={saving} aria-label="Đóng cửa sổ" className="branch-ui-button rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"><X className="h-5 w-5" /></button>
        </header>

        {mode !== "create" && current && <div className="flex shrink-0 gap-1 overflow-x-auto border-b border-slate-200 bg-white px-3 sm:px-6" aria-label="Chức năng chi nhánh">{TABS.map((tab) => <button key={tab} type="button" disabled={saving} aria-current={mode === tab ? "page" : undefined} onClick={() => { if (tab !== mode) changeMode(tab, current); }} className={`flex shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-3 py-3.5 text-sm font-medium transition disabled:opacity-50 ${mode === tab ? "border-blue-600 bg-blue-50/60 text-blue-600" : "border-transparent text-slate-500 hover:bg-blue-50/40 hover:text-blue-700"}`}>{(() => { const TabIcon = tab === "detail" ? Info : MODE_META[tab].icon; return <TabIcon className="h-4 w-4" />; })()}{TAB_LABELS[tab]}</button>)}</div>}

        <form noValidate onSubmit={submit} aria-busy={saving} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-slate-50 p-4 sm:p-6" style={{ scrollbarWidth: "thin", scrollbarGutter: "stable" }}>
            {loading ? <div role="status" className="flex min-h-48 items-center justify-center gap-3 text-sm text-slate-500"><Loader2 className="h-9 w-9 animate-spin text-blue-600" /> Đang tải thông tin...</div>
            : loadError ? <ErrorNotice message={loadError} onRetry={() => setAttempt((n) => n + 1)}/>
            : <div className="branch-detail-enter space-y-5">
              {formError && <ErrorNotice message={formError}/>}

              {(mode === "create" || mode === "edit") && <>
                <div className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-2">
                  <Field label="Mã chi nhánh" required><input className={INPUT_CLASS} required maxLength={50} value={info.branch_code} onChange={(e) => setInfo((p) => ({ ...p, branch_code: e.target.value }))} placeholder="VD: CN001" disabled={saving}/></Field>
                  <Field label="Tên chi nhánh" required><input className={INPUT_CLASS} required maxLength={100} value={info.branch_name} onChange={(e) => setInfo((p) => ({ ...p, branch_name: e.target.value }))} placeholder="VD: Chi nhánh Quận 7" disabled={saving}/></Field>
                  <Field label="Số điện thoại" required><input className={INPUT_CLASS} required type="tel" maxLength={20} value={info.branch_phone} onChange={(e) => setInfo((p) => ({ ...p, branch_phone: e.target.value }))} placeholder="Nhập số điện thoại" disabled={saving}/></Field>
                  <Field label="Email" required><input className={INPUT_CLASS} required type="email" maxLength={100} value={info.branch_email} onChange={(e) => setInfo((p) => ({ ...p, branch_email: e.target.value }))} placeholder="chinhanh@example.com" disabled={saving}/></Field>
                </div>
                {mode === "create" && <div className="rounded-xl border border-blue-100 bg-blue-50/60 p-3.5 text-sm leading-6 text-blue-800">Chi nhánh mới mặc định ở trạng thái đang hoạt động. Sau khi tạo, bạn có thể bổ sung địa chỉ và giờ hoạt động tại trang chi tiết.</div>}
              </>}

              {mode === "address" && <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
                <Field label="Số nhà, tên đường" required><input className={INPUT_CLASS} required maxLength={255} value={address.branch_address_address_line} onChange={(e) => setAddress((p) => ({ ...p, branch_address_address_line: e.target.value }))} placeholder="Nhập số nhà, tên đường" disabled={saving}/></Field>
                <div className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-2"><Field label="Phường / Xã" required><input className={INPUT_CLASS} required maxLength={100} value={address.branch_address_ward} onChange={(e) => setAddress((p) => ({ ...p, branch_address_ward: e.target.value }))} placeholder="Nhập phường / xã" disabled={saving}/></Field><Field label="Tỉnh / Thành phố" required><input className={INPUT_CLASS} required maxLength={100} value={address.branch_address_province} onChange={(e) => setAddress((p) => ({ ...p, branch_address_province: e.target.value }))} placeholder="Nhập tỉnh / thành phố" disabled={saving}/></Field></div>
                <div className="rounded-xl bg-slate-50 p-4"><p className="flex items-center gap-2 text-xs font-medium text-slate-500"><MapPin className="h-4 w-4" /> Xem trước địa chỉ</p><p className="mt-2 break-words text-sm text-slate-800">{Object.values(address).map((s) => s.trim()).filter(Boolean).join(", ") || "Chưa nhập địa chỉ"}</p></div>
              </div>}

              {mode === "hours" && <div className="space-y-4">
                {!configured && <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm leading-6 text-amber-800">Chi nhánh chưa có lịch đầy đủ. Các ngày chưa thiết lập được mặc định là ngày nghỉ trong biểu mẫu. Hãy kiểm tra cả 7 ngày trước khi lưu.</div>}
                <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm text-slate-500">Giờ địa phương · Mở và đóng cửa trong cùng một ngày</p><button type="button" className={BUTTON_CLASS} disabled={saving} onClick={applyExampleHours}><Clock className="h-4 w-4" /> Áp dụng 08:00 – 22:00 cả tuần</button></div>
                <div className="overflow-hidden rounded-xl border border-slate-200">
                  <div className="overflow-x-auto"><table className="w-full min-w-[570px] text-left text-sm"><thead className="bg-blue-50"><tr><TableHeading icon={<Clock size={16} />}>Ngày</TableHeading><TableHeading icon={<Power size={16} />}>Hoạt động</TableHeading><TableHeading icon={<Clock size={16} />}>Mở cửa</TableHeading><TableHeading icon={<Clock size={16} />}>Đóng cửa</TableHeading></tr></thead><tbody className="divide-y divide-slate-100">
                    {hours.map((hour, i) => { const day = hour.branch_business_hour_day_of_week; const closed = hour.branch_business_hour_is_closed; return <tr key={day} className={`transition-colors hover:bg-blue-50/70 ${closed ? "bg-slate-50/60" : "bg-white"}`}>
                      <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-700">{DAYS[i].label}</td>
                      <td className="px-4 py-3"><button type="button" role="switch" aria-checked={!closed} aria-label={`Hoạt động ${DAYS[i].label}`} disabled={saving} onClick={() => toggleClosed(day, !closed)} className="inline-flex items-center gap-2 whitespace-nowrap text-xs font-medium text-slate-600 disabled:opacity-50"><span className={`relative inline-flex h-5 w-9 rounded-full transition-colors ${closed ? "bg-slate-300" : "bg-emerald-500"}`}><span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform ${closed ? "translate-x-0.5" : "translate-x-[18px]"}`}/></span>{closed ? "Nghỉ" : "Mở cửa"}</button></td>
                      <td className="px-4 py-3"><input type="time" step={1} aria-label={`Giờ mở cửa ${DAYS[i].label}`} required={!closed} disabled={closed || saving} value={hour.branch_business_hour_open_time ?? ""} onChange={(e) => updateHour(day, { branch_business_hour_open_time: e.target.value || null })} className={`${INPUT_CLASS} min-w-[120px]`}/></td>
                      <td className="px-4 py-3"><input type="time" step={1} aria-label={`Giờ đóng cửa ${DAYS[i].label}`} required={!closed} disabled={closed || saving} value={hour.branch_business_hour_close_time ?? ""} onChange={(e) => updateHour(day, { branch_business_hour_close_time: e.target.value || null })} className={`${INPUT_CLASS} min-w-[120px]`}/></td>
                    </tr>; })}
                  </tbody></table></div>
                </div>
                <p className="text-xs text-slate-500">Lịch sẽ được lưu đồng thời cho cả 7 ngày. Ngày nghỉ không có giờ mở cửa hoặc đóng cửa.</p>
              </div>}

              {mode === "status" && current && <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">Trạng thái hiện tại: <StatusPill status={current.branch_status}/></div>
                <fieldset className="space-y-2"><legend className="mb-2 text-sm font-medium text-slate-700">Chọn trạng thái mới</legend>{STATUS_VALUES.map((value) => <label key={value} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition ${status === value ? "border-blue-400 bg-blue-50/50" : "border-slate-200 hover:border-blue-300 hover:bg-blue-50/40"}`}><input type="radio" name="branch_status" value={value} checked={status === value} disabled={saving} onChange={() => setStatus(value)} className="mt-1 h-4 w-4 accent-blue-600"/><span className="min-w-0 flex-1"><span className="block text-sm font-medium text-slate-800">{STATUS[value].label}</span><span className="mt-1 block text-xs leading-5 text-slate-500">{STATUS[value].description}</span></span></label>)}</fieldset>
              </div>}

              {mode === "detail" && current && <div className="space-y-4">
                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition-colors hover:border-blue-200 sm:p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><p className="text-xs font-medium tracking-wide text-slate-500">{current.branch_code}</p><h3 className="mt-1 break-words text-xl font-semibold text-slate-900">{current.branch_name}</h3></div><StatusPill status={current.branch_status}/></div><dl className="mt-5 grid gap-4 sm:grid-cols-2"><div><dt className="text-xs text-slate-500">Điện thoại</dt><dd className="mt-1 break-words text-sm text-slate-800">{current.branch_phone}</dd></div><div><dt className="text-xs text-slate-500">Email</dt><dd className="mt-1 break-all text-sm text-slate-800">{current.branch_email}</dd></div><div><dt className="text-xs text-slate-500">Ngày tạo</dt><dd className="mt-1 text-sm text-slate-800">{formatDate(current.branch_created_at)}</dd></div><div><dt className="text-xs text-slate-500">Cập nhật thông tin gần nhất</dt><dd className="mt-1 text-sm text-slate-800">{formatDate(current.branch_updated_at)}</dd></div></dl></div>
                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition-colors hover:border-blue-200 sm:p-5"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="flex items-center gap-2 text-sm font-semibold text-slate-800"><MapPin className="text-blue-500 h-5 w-5" /> Địa chỉ chi nhánh</h3><button type="button" onClick={() => changeMode("address", current)} className="text-sm font-medium text-blue-600 hover:text-blue-800">{current.address ? "Chỉnh sửa" : "Thêm địa chỉ"}</button></div><p className={`mt-3 break-words text-sm leading-6 ${current.address ? "text-slate-700" : "text-slate-400"}`}>{fullAddress(current.address)}</p></div>
                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition-colors hover:border-blue-200 sm:p-5"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="flex items-center gap-2 text-sm font-semibold text-slate-800"><Clock className="h-5 w-5 text-blue-500" /> Giờ hoạt động</h3><button type="button" onClick={() => changeMode("hours", current)} className="text-sm font-medium text-blue-600 hover:text-blue-800">Thiết lập lịch</button></div><div className="mt-3 divide-y divide-slate-100">{DAYS.map((day) => { const item = current.businessHours?.find((hour) => hour.branch_business_hour_day_of_week === day.value); return <div key={day.value} className="flex items-center justify-between gap-3 py-2.5 text-sm"><span className="text-slate-600">{day.label}</span>{!item ? <span className="text-xs text-slate-400">Chưa thiết lập</span> : item.branch_business_hour_is_closed ? <span className="text-xs font-medium text-red-600">Đóng cửa</span> : <span className="font-medium tabular-nums text-slate-700">{formatTime(item.branch_business_hour_open_time)} – {formatTime(item.branch_business_hour_close_time)}</span>}</div>; })}</div></div>
              </div>}
            </div>}
          </div>
          <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-slate-50/70 px-5 py-3 sm:px-6">
            <button type="button" className={BUTTON_CLASS} onClick={close} disabled={saving}>{readOnly ? "Đóng" : "Hủy"}</button>
            {!readOnly && <button type="submit" disabled={!canSave} className={PRIMARY_CLASS}>{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : mode === "create" ? <Plus className="h-4 w-4" /> : <Save className="h-4 w-4" />} {saving ? "Đang lưu..." : mode === "create" ? "Tạo chi nhánh" : mode === "status" ? "Xác nhận thay đổi" : "Lưu thay đổi"}</button>}
          </footer>
        </form>
      </div>
    </div>
  );
}

// ============================================================
// PAGE: BRANCH MANAGEMENT
// ============================================================

export default function BranchManagementPage() {
  const [filters, setFilters] = useState({ search: "", status: "" as BranchStatus | "" });
  const [query, setQuery] = useState<Query>({ ...INITIAL_QUERY });
  const [reload, setReload] = useState(0);
  const [statsReload, setStatsReload] = useState(0);
  const [result, setResult] = useState<{ key: string; status: "success"; response: BranchListResponse } | { key: string; status: "error"; message: string } | null>(null);
  const [statsResult, setStatsResult] = useState<StatsResult | null>(null);
  const [modal, setModal] = useState<ModalState | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const toastId = useRef(0);
  const { search, status, page, limit } = query;
  const requestKey = JSON.stringify([search, status, page, limit, reload]);
  const current = result?.key === requestKey ? result : null;
  const response = current?.status === "success" ? current.response : null;
  const branches = response?.data ?? [];
  const loading = !current;
  const error = current?.status === "error" ? current.message : "";
  const total = response?.pagination.total ?? 0;
  const totalPages = response?.pagination.totalPages ?? 0;
  const stats = statsResult?.key === statsReload ? statsResult.values : undefined;
  const hasFilters = Boolean(search || status);
  const startIndex = (page - 1) * limit;

  const notify = useCallback<Notify>((type, message) => {
    setToast({ id: ++toastId.current, type, message });
  }, []);
  const dismissToast = useCallback((id: number) => setToast((previous) => previous?.id === id ? null : previous), []);
  const refresh = useCallback(() => { setReload((n) => n + 1); setStatsReload((n) => n + 1); }, []);

  // Server-side filtering and pagination. Ignore responses from older queries.
  useEffect(() => {
    let ignore = false;
    async function load() {
      try {
        const data = await adminBranchService.getBranchList(search || undefined, status || undefined, page, limit);
        if (data?.success !== true || !Array.isArray(data.data) ||
            !Number.isSafeInteger(data.pagination?.total) || data.pagination.total < 0 ||
            !Number.isSafeInteger(data.pagination?.totalPages) || data.pagination.totalPages < 0 ||
            data.pagination.page !== page || data.pagination.limit !== limit) {
          throw new Error(data?.message || "Dữ liệu danh sách chi nhánh không hợp lệ.");
        }
        if (ignore) return;
        const lastPage = Math.max(1, data.pagination.totalPages);
        if (page > lastPage) {
          setQuery((previous) => ({ ...previous, page: lastPage }));
          return;
        }
        setResult({ key: requestKey, status: "success", response: data as BranchListResponse });
      } catch (err) {
        if (!ignore) {
          const message = getErrorMessage(err, "Không thể tải danh sách chi nhánh.");
          setResult({ key: requestKey, status: "error", message });
          notify("error", message);
        }
      }
    }
    void load();
    return () => { ignore = true; };
  }, [search, status, page, limit, requestKey, notify]);

  // Thống kê toàn hệ thống, không phụ thuộc trang hoặc bộ lọc.
  // Dùng lại branch-list, mỗi truy vấn chỉ cần 1 bản ghi và pagination.total.
  useEffect(() => {
    let ignore = false;
    async function fetchCount(card: (typeof STAT_CARDS)[number]) {
      let value: StatValue;
      try {
        const data = await adminBranchService.getBranchList(undefined, card.status, 1, 1);
        const count = data?.pagination?.total;
        if (data?.success !== true || !Number.isSafeInteger(count) || count < 0) {
          throw new Error(data?.message || "Dữ liệu thống kê không hợp lệ.");
        }
        value = { status: "success", total: count };
      } catch (err) {
        value = { status: "error", message: getErrorMessage(err, "Không thể tải thống kê.") };
      }
      if (!ignore) setStatsResult((previous) => ({ key: statsReload, values: { ...(previous?.key === statsReload ? previous.values : {}), [card.key]: value } }));
    }
    for (const card of STAT_CARDS) void fetchCount(card);
    return () => { ignore = true; };
  }, [statsReload]);

  const pageNumbers = useMemo(() => {
    const start = Math.max(1, Math.min(page - 2, totalPages - 4));
    const end = Math.min(totalPages, start + 4);
    return Array.from({ length: Math.max(0, end - start + 1) }, (_, index) => start + index);
  }, [page, totalPages]);

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setQuery((previous) => ({ ...previous, search: filters.search.trim(), status: filters.status, page: 1 }));
    setReload((n) => n + 1);
  }
  function resetFilters() {
    setFilters({ search: "", status: "" });
    setQuery((previous) => ({ ...previous, search: "", status: "", page: 1 }));
    setReload((n) => n + 1);
    notify("info", "Đã đặt lại bộ lọc.");
  }
  function changePage(nextPage: number) {
    if (loading || error || nextPage < 1 || nextPage > totalPages || nextPage === page) return;
    setQuery((previous) => ({ ...previous, page: nextPage }));
  }
  const changeMode = (mode: Exclude<Mode, "create">, branch: Branch) => setModal({ mode, branch });
  const onSaved = () => { setModal(null); refresh(); };

  return (
    <div className="min-h-screen bg-slate-50 p-4 md:p-6">
      <div className="branch-page-enter mx-auto max-w-[1800px] space-y-6">
        {/* PAGE HEADER — đồng bộ Product Management */}
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div><h1 className="text-2xl font-bold tracking-tight text-slate-900">Quản lý chi nhánh</h1><p className="mt-1 text-sm text-slate-500">Theo dõi thông tin, địa chỉ, trạng thái và giờ hoạt động của các chi nhánh trong hệ thống.</p></div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={refresh} disabled={loading} className={BUTTON_CLASS}><RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Làm mới</button>
            <button type="button" onClick={() => setModal({ mode: "create" })} className={PRIMARY_CLASS}><Plus className="h-4 w-4" /> Thêm chi nhánh</button>
          </div>
        </div>

        {/* GLOBAL STATISTICS */}
        <section aria-label="Thống kê chi nhánh toàn hệ thống" className="space-y-3">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {STAT_CARDS.map((card) => {
              const StatIcon = card.icon;
              const value = stats?.[card.key];
              return <article key={card.key} className="group min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-all duration-200 hover:border-blue-200 hover:shadow-md motion-safe:hover:-translate-y-0.5">
                <div className="flex items-center justify-between gap-3"><div className="min-w-0"><p className="text-sm font-medium text-slate-500">{card.label}</p><p aria-live="polite" className="mt-2 text-3xl font-bold tabular-nums tracking-tight text-slate-900">{!value ? <Loader2 aria-label="Đang tải" className="h-7 w-7 animate-spin text-slate-400" /> : value.status === "success" ? numberLabel(value.total) : "—"}</p><p className="mt-1 text-xs text-slate-500">{value?.status === "error" ? "Không tải được số liệu" : "Chi nhánh trong hệ thống"}</p></div><span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl transition-transform duration-200 motion-safe:group-hover:scale-110 ${card.color}`}><StatIcon className="h-6 w-6" aria-hidden="true" /></span></div>
                {value?.status === "error" && <p role="alert" className="mt-3 break-words text-xs text-red-600">{value.message}</p>}
              </article>;
            })}
          </div>
          {STAT_CARDS.some((card) => stats?.[card.key]?.status === "error") && <button type="button" onClick={() => setStatsReload((n) => n + 1)} className={`${BUTTON_CLASS} h-9 text-xs`}><RefreshCw className="h-4 w-4" /> Tải lại thống kê</button>}
          {hasFilters && <p className="text-sm text-slate-500">Chi nhánh phù hợp bộ lọc: <span className="font-semibold tabular-nums text-slate-800">{response ? numberLabel(total) : "—"}</span></p>}
        </section>

        {/* BRANCH LIST */}
        <section aria-labelledby="branch-list-heading" className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-200 bg-gradient-to-r from-white to-slate-50 p-5"><h2 id="branch-list-heading" className="text-lg font-semibold text-slate-900">Danh sách chi nhánh</h2><p className="mt-1 text-sm text-slate-500">Tìm kiếm và lọc chi nhánh theo trạng thái hoạt động.</p></div>
          <form onSubmit={handleSearch} className="grid gap-3 border-b border-slate-100 bg-slate-50/40 p-5 md:grid-cols-2 xl:grid-cols-[minmax(220px,1.4fr)_minmax(180px,0.85fr)_auto] xl:items-end">
            <label className="group block min-w-0"><span className="mb-1.5 block text-sm font-semibold text-slate-700 transition-colors group-focus-within:text-blue-600">Tìm kiếm</span><div className="relative"><Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-500 transition-colors group-focus-within:text-blue-600" /><input type="search" maxLength={100} value={filters.search} onChange={(event) => setFilters((previous) => ({ ...previous, search: event.target.value }))} placeholder="Mã chi nhánh, tên, địa chỉ..." className={`${INPUT_CLASS} pl-10`} /></div></label>
            <label className="group block min-w-0"><span className="mb-1.5 block text-sm font-semibold text-slate-700 transition-colors group-focus-within:text-blue-600">Trạng thái</span><div className="relative"><select value={filters.status} onChange={(event) => setFilters((previous) => ({ ...previous, status: event.target.value as BranchStatus | "" }))} className={`${INPUT_CLASS} appearance-none pr-9`}><option value="">Tất cả trạng thái</option>{STATUS_VALUES.map((value) => <option key={value} value={value}>{STATUS[value].label}</option>)}</select><ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500 transition-colors group-focus-within:text-blue-600" /></div></label>
            <div className="flex gap-2 md:justify-end"><button type="submit" className={`${PRIMARY_CLASS} flex-1 md:flex-none`}>Áp dụng</button><button type="button" onClick={resetFilters} className={`${BUTTON_CLASS} flex-1 md:flex-none`}>Đặt lại</button></div>
          </form>
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
            <div aria-live="polite"><p className="text-sm text-slate-500">Kết quả: <span className="font-semibold text-slate-900">{response ? numberLabel(total) : "—"}</span> chi nhánh</p>{hasFilters && <p className="mt-1 text-xs text-slate-500">{[search && `Từ khóa: ${search}`, status && STATUS[status].label].filter(Boolean).join(" · ")}</p>}</div>
            <select aria-label="Số chi nhánh trên mỗi trang" value={limit} onChange={(event) => setQuery((previous) => ({ ...previous, limit: Number(event.target.value), page: 1 }))} className="rounded-xl border border-slate-300 bg-slate-50/70 px-3 py-2.5 text-sm font-medium text-slate-700 shadow-sm outline-none transition hover:border-blue-400 hover:bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10">{[10,20,50,100].map((size) => <option key={size} value={size}>{size} dòng / trang</option>)}</select>
          </div>
          {loading ? <div role="status" className="flex min-h-[300px] flex-col items-center justify-center gap-4 px-5"><Loader2 className="h-10 w-10 animate-spin text-blue-600" /><p className="text-sm text-slate-500">Đang tải danh sách chi nhánh...</p></div>
          : error ? <div role="alert" className="flex min-h-[300px] flex-col items-center justify-center gap-3 px-5 text-center"><span className="grid h-14 w-14 place-items-center rounded-full bg-red-50 text-red-600"><AlertCircle className="h-7 w-7" /></span><h3 className="font-semibold text-slate-900">Không thể tải dữ liệu</h3><p className="max-w-lg text-sm text-red-600">{error}</p><button type="button" onClick={refresh} className={PRIMARY_CLASS}>Thử lại</button></div>
          : !branches.length ? <div className="flex min-h-[300px] flex-col items-center justify-center gap-3 px-5 text-center"><span className="grid h-16 w-16 place-items-center rounded-full bg-slate-100 text-slate-400"><Store className="h-8 w-8" /></span><h3 className="font-semibold text-slate-900">Không tìm thấy chi nhánh</h3><p className="text-sm text-slate-500">{hasFilters ? "Không có chi nhánh phù hợp với bộ lọc hiện tại." : "Chưa có chi nhánh trong hệ thống."}</p>{hasFilters && <button type="button" onClick={resetFilters} className={BUTTON_CLASS}>Xóa bộ lọc</button>}</div>
          : <div className="max-h-[65vh] overflow-auto overscroll-contain" style={{ scrollbarWidth: "thin" }}>
            <table className="w-full min-w-[1060px] table-fixed border-separate border-spacing-0 text-left text-sm">
              <colgroup>
                <col className="w-[56px]" />
                <col className="w-[23%]" />
                <col className="w-[21%]" />
                <col />
                <col className="w-[164px]" />
                <col className="w-[118px]" />
              </colgroup>
              <thead className="sticky top-0 z-10 bg-blue-50">
                <tr>
                  <TableHeading center compact>STT</TableHeading>
                  <TableHeading icon={<Store size={16} />}>Chi nhánh</TableHeading>
                  <TableHeading icon={<Phone size={16} />}>Liên hệ</TableHeading>
                  <TableHeading icon={<MapPin size={16} />}>Địa chỉ</TableHeading>
                  <TableHeading icon={<Power size={16} />} center>Trạng thái</TableHeading>
                  <TableHeading icon={<Settings2 size={16} />} center compact>Thao tác</TableHeading>
                </tr>
              </thead>
              <tbody className="[&>tr>td]:border-b [&>tr>td]:border-slate-100 [&>tr:last-child>td]:border-b-0">
                {branches.map((branch, index) => <tr key={branch.branch_id} className="group bg-white transition-colors duration-200 even:bg-slate-50/60 hover:bg-blue-50/80 focus-within:bg-blue-50/80">
                  <td className="px-2 py-3.5 text-center align-middle text-sm tabular-nums text-slate-500">{startIndex + index + 1}</td>
                  <td className="px-3 py-3.5 align-middle lg:px-4"><div className="flex min-w-0 items-center gap-2.5"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-blue-100 bg-blue-50 text-blue-600 transition-colors group-hover:bg-blue-100"><Store className="h-5 w-5" /></span><div className="min-w-0"><p className="[overflow-wrap:anywhere] font-semibold leading-5 text-slate-900">{branch.branch_name}</p><p className="mt-1 [overflow-wrap:anywhere] text-xs text-slate-500">{branch.branch_code}</p></div></div></td>
                  <td className="px-3 py-3.5 align-middle lg:px-4"><div className="space-y-1.5"><p className="flex items-start gap-2 text-sm text-slate-700"><Phone className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" /><span className="min-w-0 [overflow-wrap:anywhere]">{branch.branch_phone}</span></p><p className="flex items-start gap-2 text-xs text-slate-500"><Mail className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" /><span className="min-w-0 [overflow-wrap:anywhere]">{branch.branch_email}</span></p></div></td>
                  <td className="px-3 py-3.5 align-middle lg:px-4"><p className={`flex items-start gap-2 leading-5 ${branch.address ? "text-slate-700" : "text-slate-400"}`}><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" /><span className="min-w-0 [overflow-wrap:anywhere]">{fullAddress(branch.address)}</span></p><p className="ml-6 mt-1 text-xs leading-4 text-slate-500">{branch.businessHours?.length === 7 ? "Đã thiết lập giờ hoạt động" : "Chưa có lịch đầy đủ"}</p></td>
                  <td className="px-2 py-3.5 text-center align-middle"><button type="button" onClick={() => changeMode("status", branch)} title="Cập nhật trạng thái" aria-label={`Cập nhật trạng thái ${branch.branch_name}`} className="branch-ui-button rounded-md focus-visible:outline-2 focus-visible:outline-blue-600"><StatusPill status={branch.branch_status}/></button></td>
                  <td className="px-2 py-3.5 text-center align-middle"><div className="flex items-center justify-center gap-2"><button type="button" aria-label={`Xem chi tiết ${branch.branch_name}`} onClick={() => changeMode("detail", branch)} title="Xem chi tiết" className={`${DETAIL_BUTTON} !h-9 !w-9 !p-0`}><Eye className="h-4 w-4 motion-safe:transition-transform motion-safe:group-hover:scale-110" /></button><button type="button" aria-label={`Chỉnh sửa ${branch.branch_name}`} onClick={() => changeMode("edit", branch)} title="Chỉnh sửa" className={`${EDIT_BUTTON} !h-9 !w-9 !p-0`}><Pencil className="h-4 w-4" /></button></div></td>
                </tr>)}
              </tbody>
            </table>
          </div>}
          {response && total > 0 && <div className="flex flex-col gap-4 border-t border-slate-200 p-5 md:flex-row md:items-center md:justify-between"><p className="text-sm text-slate-500">Hiển thị <span className="font-semibold text-slate-800">{numberLabel(branches.length ? startIndex + 1 : 0)}–{numberLabel(branches.length ? startIndex + branches.length : 0)}</span> trong tổng số <span className="font-semibold text-slate-800">{numberLabel(total)}</span> chi nhánh</p><nav aria-label="Phân trang chi nhánh" className="flex flex-wrap items-center gap-2"><button type="button" disabled={page <= 1} onClick={() => changePage(page - 1)} className="flex h-9 items-center gap-1 rounded-lg border border-slate-300 px-3 text-sm text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"><ChevronLeft className="h-4 w-4" />Trước</button>{pageNumbers.map((number) => <button type="button" key={number} aria-label={`Trang ${number}`} aria-current={page === number ? "page" : undefined} onClick={() => changePage(number)} className={`h-9 min-w-9 rounded-lg border px-3 text-sm font-medium transition ${page === number ? "border-blue-600 bg-blue-600 text-white" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"}`}>{number}</button>)}<button type="button" disabled={page >= totalPages} onClick={() => changePage(page + 1)} className="flex h-9 items-center gap-1 rounded-lg border border-slate-300 px-3 text-sm text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40">Sau<ChevronRight className="h-4 w-4" /></button></nav></div>}
        </section>
      </div>

      {modal && <BranchModal key={`${modal.mode}:${modal.branch?.branch_id ?? "new"}`} state={modal} close={() => setModal(null)} changeMode={changeMode} onSaved={onSaved} notify={notify}/>}
      {toast && <ToastMessage key={toast.id} toast={toast} dismiss={dismissToast}/>}
      <style>{`
        .branch-ui-button { cursor: pointer; transition: background-color 180ms ease, border-color 180ms ease, box-shadow 180ms ease, color 180ms ease, transform 160ms ease; }
        .branch-ui-button:disabled { cursor: not-allowed; }
        .branch-ui-button:not(:disabled):hover { transform: translateY(-1px); }
        .branch-ui-button:not(:disabled):active { transform: scale(0.96); }
        .branch-detail-dialog { animation: branch-detail-modal-in 220ms ease-out; }
        .branch-detail-enter { animation: branch-detail-fade-in 200ms ease-out; }
        .branch-page-enter { animation: branch-detail-modal-in 300ms ease-out; }
        .branch-toast-enter { animation: branch-toast-in 220ms ease-out; }
        @keyframes branch-toast-in { from { opacity: 0; transform: translateX(12px); } to { opacity: 1; transform: translateX(0); } }
        @keyframes branch-toast-countdown { from { stroke-dashoffset: 0; } to { stroke-dashoffset: 100; } }
        @keyframes branch-detail-modal-in { from { opacity: 0; transform: translateY(10px) scale(0.98); } to { opacity: 1; transform: none; } }
        @keyframes branch-detail-fade-in { from { opacity: 0; } to { opacity: 1; } }
        @media (prefers-reduced-motion: reduce) { .branch-ui-button { transition: none; } .branch-ui-button:not(:disabled):hover, .branch-ui-button:not(:disabled):active { transform: none; } .branch-detail-dialog, .branch-detail-enter, .branch-page-enter, .branch-toast-enter { animation: none; } }
      `}</style>
    </div>
  );
}
