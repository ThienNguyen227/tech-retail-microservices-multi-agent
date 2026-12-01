"use client";

import { customerCustomerService } from "@/lib/axios/services/customer-services/customer_service";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  UserRound,
  ShieldCheck,
  ChevronRight,
  House,
  Pencil,
  Check,
  CheckCircle2,
  X,
  LoaderCircle,
  AlertCircle,
  RefreshCw,
  Hash,
  CalendarDays,
  Clock3,
  MapPin,
  Plus,
  Trash2,
  MapPinned,
  Star,
  Save,
  User,
  VenusAndMars,
} from "lucide-react";

type CustomerAddress = {
  customer_address_id: string;
  customer_address_line: string;
  customer_address_ward: string;
  customer_address_province: string;
  customer_address_default: boolean;
};

type CustomerProfile = {
  customer_id: string;
  customer_user_id: string;
  customer_code: string;
  customer_full_name: string | null;
  customer_date_of_birth: string | null;
  customer_gender: string | null;
  customer_status: string;
  customer_created_at?: string;
  customer_updated_at?: string;
  addresses: CustomerAddress[];
};

type CustomerInformationPayload = {
  customer_full_name: string;
  customer_date_of_birth: string;
  customer_gender: string;
};

type AddressPayload = {
  customer_address_line: string;
  customer_address_ward: string;
  customer_address_province: string;
  customer_address_default: boolean;
};

function formatDate(value?: string | null) {
  if (!value) return "Chưa cập nhật";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "Chưa cập nhật";

  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}

function getToday() {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function getStatus(status: string) {
  switch (status) {
    case "ACTIVE":
      return {
        label: "Đang hoạt động",
        className: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
        dot: "bg-emerald-500",
      };

    case "INACTIVE":
      return {
        label: "Không hoạt động",
        className: "bg-slate-100 text-slate-600 ring-slate-500/20",
        dot: "bg-slate-400",
      };

    case "LOCKED":
    case "BLOCKED":
      return {
        label: "Đã khóa",
        className: "bg-red-50 text-red-700 ring-red-600/20",
        dot: "bg-red-500",
      };

    default:
      return {
        label: status || "Chưa xác định",
        className: "bg-slate-100 text-slate-600 ring-slate-500/20",
        dot: "bg-slate-400",
      };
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
      return "Chưa cập nhật";
  }
}

type CustomerToastData = {
  kind: "success" | "error";
  title: string;
  message: string;
};

const CUSTOMER_TOAST_DURATION = { success: 5000, error: 8000 } as const;

function CustomerToast({ toast, onClose }: {
  toast: CustomerToastData;
  onClose: () => void;
}) {
  const success = toast.kind === "success";
  const Icon = success ? CheckCircle2 : AlertCircle;
  const accent = success ? "bg-emerald-500" : "bg-rose-500";
  const duration = CUSTOMER_TOAST_DURATION[toast.kind];

  if (typeof document === "undefined") return null;

  return createPortal(
    <div className="pointer-events-none fixed inset-x-3 top-4 z-[120] sm:left-auto sm:right-6 sm:top-6 sm:w-[390px] [color-scheme:light]">
      <style>{`
        @keyframes customerToastEnter {
          from { opacity: 0; transform: translateX(14px) translateY(-6px); }
          to { opacity: 1; transform: translateX(0) translateY(0); }
        }
        @keyframes customerToastProgress {
          from { stroke-dashoffset: 0; }
          to { stroke-dashoffset: 100; }
        }
        @media (prefers-reduced-motion: no-preference) {
          .customer-toast-enter { animation: customerToastEnter 240ms ease-out both; }
          .customer-toast-progress { animation-name: customerToastProgress; animation-timing-function: linear; animation-fill-mode: forwards; }
        }
      `}</style>
      <div className={`customer-toast-enter pointer-events-auto relative overflow-hidden rounded-2xl border bg-white text-slate-800 shadow-[0_12px_36px_rgba(15,23,42,0.13)] ${success ? "border-emerald-100" : "border-rose-100"}`}>
        <div className={`absolute inset-y-0 left-0 w-1 ${accent}`} aria-hidden="true" />
        <div className="flex items-start gap-3 p-4 pl-5">
          <div className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${success ? "bg-emerald-50 text-emerald-600" : "bg-rose-50 text-rose-600"}`}>
            <Icon size={23} strokeWidth={1.8} aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1" role={success ? "status" : "alert"}>
            <p className="text-sm font-semibold leading-5 text-slate-800">{toast.title}</p>
            <p className="mt-1 whitespace-pre-line break-words text-sm leading-relaxed text-slate-600">{toast.message}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng thông báo"
            className="relative -mr-1 -mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
          >
            {/* Vòng tròn đếm ngược bao quanh nút đóng. */}
            <svg
              viewBox="0 0 36 36"
              className="pointer-events-none absolute inset-0 h-full w-full"
              fill="none"
              aria-hidden="true"
            >
              <circle
                cx="18"
                cy="18"
                r="15"
                strokeWidth="2.5"
                stroke="currentColor"
                className={success ? "text-emerald-100" : "text-rose-100"}
              />
              <circle
                cx="18"
                cy="18"
                r="15"
                pathLength={100}
                strokeDasharray="100 100"
                strokeDashoffset={0}
                strokeWidth="2.5"
                strokeLinecap="round"
                stroke="currentColor"
                transform="rotate(-90 18 18)"
                className={`customer-toast-progress ${success ? "text-emerald-500" : "text-rose-500"}`}
                style={{ animationDuration: `${duration}ms` }}
              />
            </svg>
            <X size={15} aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

function getErrorMessage(error: unknown, fallback: string): string {
  const err = error as {
    code?: string;
    message?: string;
    response?: { status?: number; data?: { message?: unknown } | string };
  } | null;
  const status = err?.response?.status;
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return "Thiết bị đang mất kết nối mạng. Vui lòng kiểm tra Internet và thử lại.";
  }
  if (err?.code === "ECONNABORTED" || err?.code === "ETIMEDOUT" || status === 408 || status === 504) {
    return "Customer Service phản hồi quá thời gian. Vui lòng tải lại dữ liệu trước khi thử thao tác lại.";
  }
  if (err?.code === "ERR_NETWORK" || err?.message === "Network Error" || status === 502 || status === 503) {
    return "Không thể kết nối đến Customer Service. Dịch vụ hoặc API Gateway có thể đang gián đoạn. Vui lòng thử lại sau.";
  }
  const data = err?.response?.data;
  const message = typeof data === "string" ? data : data?.message;
  if (Array.isArray(message)) {
    const details = message.filter((item): item is string => typeof item === "string" && Boolean(item.trim()));
    if (details.length) return details.join("\n");
  }
  if (typeof message === "string" && message.trim() && !/^\s*</.test(message)) return message;
  return fallback;
}

function isUnauthorized(error: unknown) {
  const err = error as {
    response?: {
      status?: number;
    };
  };

  return err?.response?.status === 401;
}

function InfoItem({
  icon,
  label,
  value,
}: {
  icon: ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="flex min-w-0 gap-4 border-b border-slate-100 p-5 last:border-b-0 sm:p-6 [&:nth-child(odd)]:sm:border-r [&:nth-last-child(-n+2)]:sm:border-b-0">
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
        {icon}
      </div>

      <div className="min-w-0 flex-1 self-center">
        <p className="text-xs font-medium text-slate-500">{label}</p>
        <p className="mt-1 break-words text-sm font-semibold leading-6 text-slate-800">
          {value || "Chưa cập nhật"}
        </p>
      </div>
    </div>
  );
}

function ErrorMessage({ message, announce = true }: { message: string; announce?: boolean }) {
  return (
    <div
      role={announce ? "alert" : undefined}
      className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
    >
      <AlertCircle size={18} className="mt-0.5 shrink-0" />
      <p className="whitespace-pre-line">{message}</p>
    </div>
  );
}

function ModalActions({
  onCancel,
  onSave,
  saving,
  saveLabel,
}: {
  onCancel: () => void;
  onSave: () => void;
  saving: boolean;
  saveLabel: string;
}) {
  return (
    <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:justify-end">
      <button
        type="button"
        onClick={onCancel}
        disabled={saving}
        className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <X size={17} />
        Hủy bỏ
      </button>

      <button
        type="button"
        onClick={onSave}
        disabled={saving}
        className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-teal-600 to-cyan-600 px-5 text-sm font-semibold text-white shadow-lg shadow-teal-600/20 transition hover:shadow-xl disabled:cursor-not-allowed disabled:opacity-60"
      >
        {saving ? (
          <>
            <LoaderCircle size={17} className="animate-spin" />
            Đang lưu...
          </>
        ) : (
          <>
            <Check size={17} />
            {saveLabel}
          </>
        )}
      </button>
    </div>
  );
}

function AddressFields({
  line,
  setLine,
  ward,
  setWard,
  province,
  setProvince,
  isDefault,
  setIsDefault,
  disabled,
  idPrefix,
}: {
  line: string;
  setLine: (value: string) => void;
  ward: string;
  setWard: (value: string) => void;
  province: string;
  setProvince: (value: string) => void;
  isDefault: boolean;
  setIsDefault: (value: boolean) => void;
  disabled: boolean;
  idPrefix: string;
}) {
  const inputClass =
    "h-12 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-teal-500 focus:bg-white focus:ring-4 focus:ring-teal-500/10 disabled:opacity-60";

  return (
    <>
      <div>
        <label
          htmlFor={`${idPrefix}-line`}
          className="mb-2 block text-sm font-semibold text-slate-700"
        >
          Địa chỉ <span className="text-red-500">*</span>
        </label>

        <div className="relative">
          <MapPin
            size={18}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            id={`${idPrefix}-line`}
            value={line}
            onChange={(event) => setLine(event.target.value)}
            maxLength={255}
            required
            disabled={disabled}
            placeholder="Số nhà, tên đường..."
            className={`${inputClass} pl-11`}
          />
        </div>
      </div>

      <div>
        <label
          htmlFor={`${idPrefix}-ward`}
          className="mb-2 block text-sm font-semibold text-slate-700"
        >
          Phường / Xã <span className="text-red-500">*</span>
        </label>
        <input
          id={`${idPrefix}-ward`}
          value={ward}
          onChange={(event) => setWard(event.target.value)}
          maxLength={100}
          required
          disabled={disabled}
          placeholder="Nhập phường / xã"
          className={inputClass}
        />
      </div>

      <div>
        <label
          htmlFor={`${idPrefix}-province`}
          className="mb-2 block text-sm font-semibold text-slate-700"
        >
          Tỉnh / Thành phố <span className="text-red-500">*</span>
        </label>
        <input
          id={`${idPrefix}-province`}
          value={province}
          onChange={(event) => setProvince(event.target.value)}
          maxLength={100}
          required
          disabled={disabled}
          placeholder="Nhập tỉnh / thành phố"
          className={inputClass}
        />
      </div>

      <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 p-4 transition hover:border-teal-200 hover:bg-teal-50/50">
        <input
          type="checkbox"
          checked={isDefault}
          onChange={(event) => setIsDefault(event.target.checked)}
          disabled={disabled}
          className="mt-0.5 h-4 w-4 accent-teal-600"
        />

        <span className="flex-1">
          <span className="flex items-center gap-2 text-sm font-semibold text-slate-800">
            <Star size={15} className="text-teal-600" />
            Đặt làm địa chỉ mặc định
          </span>
          <span className="mt-1 block text-xs leading-5 text-slate-500">
            Địa chỉ này sẽ được ưu tiên khi chọn nơi nhận hàng.
          </span>
        </span>
      </label>
    </>
  );
}

function DeleteAddressModal({
  address,
  deleting,
  onCancel,
  onConfirm,
}: {
  address: CustomerAddress;
  deleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    cancelRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) {
        previousFocus.focus();
      }
    };
  }, []);

  useEffect(() => {
    if (deleting) panelRef.current?.focus();
  }, [deleting]);

  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      className="customer-delete-overlay fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-slate-950/45 p-4 backdrop-blur-[2px] [color-scheme:light] sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !deleting) onCancel();
      }}
    >
      <style>{`
        @keyframes customerDeleteFade {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes customerDeleteEnter {
          from { opacity: 0; transform: translateY(8px) scale(.97); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        @media (prefers-reduced-motion: no-preference) {
          .customer-delete-overlay { animation: customerDeleteFade 160ms ease-out both; }
          .customer-delete-panel { animation: customerDeleteEnter 220ms ease-out both; }
        }
      `}</style>
      <div
        ref={panelRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="delete-address-title"
        aria-describedby="delete-address-description"
        aria-busy={deleting}
        tabIndex={-1}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            if (!deleting) onCancel();
          }
          if (event.key !== "Tab") return;
          const buttons = panelRef.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)");
          if (!buttons?.length) {
            event.preventDefault();
            return;
          }
          const first = buttons[0];
          const last = buttons[buttons.length - 1];
          const current = document.activeElement;
          if (event.shiftKey && (current === first || current === panelRef.current)) {
            event.preventDefault();
            last.focus();
          } else if (!event.shiftKey && current === last) {
            event.preventDefault();
            first.focus();
          }
        }}
        className="customer-delete-panel my-auto max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-white/70 bg-white text-slate-800 shadow-2xl outline-none"
      >
        <div className="flex items-start gap-3 border-b border-rose-100 bg-gradient-to-r from-rose-50 to-white p-5 sm:p-6">
          <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white text-rose-600 shadow-sm ring-1 ring-rose-100">
            <Trash2 size={23} strokeWidth={1.8} aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 id="delete-address-title" className="text-lg font-semibold text-slate-800">
              Xác nhận xóa địa chỉ
            </h2>
            <p id="delete-address-description" className="mt-1 text-sm leading-relaxed text-slate-600">
              Bạn có chắc chắn muốn xóa địa chỉ nhận hàng này không?
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={deleting}
            aria-label="Đóng xác nhận xóa"
            className="-mr-1 rounded-lg p-2 text-slate-500 transition hover:bg-white hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <div className="space-y-4 p-5 sm:p-6">
          <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <MapPin size={19} className="mt-0.5 shrink-0 text-teal-700" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="break-words text-sm font-semibold text-slate-800">{address.customer_address_line}</p>
              <p className="mt-1 break-words text-sm leading-5 text-slate-600">{address.customer_address_ward}, {address.customer_address_province}</p>
              {address.customer_address_default && (
                <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-teal-50 px-2 py-1 text-xs font-medium text-teal-700">
                  <Star size={12} aria-hidden="true" /> Mặc định
                </span>
              )}
            </div>
          </div>
          <div className="flex items-start gap-2 text-sm leading-relaxed text-slate-600">
            <AlertCircle size={17} className="mt-0.5 shrink-0 text-rose-500" aria-hidden="true" />
            <p>Địa chỉ sẽ được xóa khỏi danh sách nhận hàng. Bạn không thể hoàn tác thao tác này.</p>
          </div>
          <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
            <button
              ref={cancelRef}
              type="button"
              onClick={onCancel}
              disabled={deleting}
              className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Hủy bỏ
            </button>
            <button
              type="button"
              onClick={onConfirm}
              disabled={deleting}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {deleting ? <LoaderCircle size={17} className="animate-spin" aria-hidden="true" /> : <Trash2 size={17} aria-hidden="true" />}
              {deleting ? "Đang xóa..." : "Xác nhận xóa"}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

export default function CustomerInformationPage() {
  const router = useRouter();

  const [profile, setProfile] = useState<CustomerProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState<CustomerToastData | null>(null);
  const [toastVersion, setToastVersion] = useState(0);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), CUSTOMER_TOAST_DURATION[toast.kind]);
    return () => window.clearTimeout(timer);
  }, [toast, toastVersion]);

  function showToast(nextToast: CustomerToastData) {
    setToastVersion((version) => version + 1);
    setToast(nextToast);
  }

  // Chỉnh sửa hồ sơ
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editError, setEditError] = useState("");
  const [formName, setFormName] = useState("");
  const [formDateOfBirth, setFormDateOfBirth] = useState("");
  const [formGender, setFormGender] = useState("");

  // Chỉnh sửa địa chỉ
  const [editingAddress, setEditingAddress] =
    useState<CustomerAddress | null>(null);
  const [savingAddress, setSavingAddress] = useState(false);
  const [addressEditError, setAddressEditError] = useState("");
  const [formAddressLine, setFormAddressLine] = useState("");
  const [formAddressWard, setFormAddressWard] = useState("");
  const [formAddressProvince, setFormAddressProvince] = useState("");
  const [formAddressDefault, setFormAddressDefault] = useState(false);

  // Thêm địa chỉ
  const [addingAddress, setAddingAddress] = useState(false);
  const [savingNewAddress, setSavingNewAddress] = useState(false);
  const [addAddressError, setAddAddressError] = useState("");
  const [newAddressLine, setNewAddressLine] = useState("");
  const [newAddressWard, setNewAddressWard] = useState("");
  const [newAddressProvince, setNewAddressProvince] = useState("");
  const [newAddressDefault, setNewAddressDefault] = useState(false);

  // Xóa địa chỉ
  const [deleteTarget, setDeleteTarget] = useState<CustomerAddress | null>(null);
  const deleteLock = useRef(false);
  const [deletingAddressId, setDeletingAddressId] = useState<string | null>(
    null,
  );

  const handleUnauthorized = useCallback(() => {
    localStorage.removeItem("accessToken");
    sessionStorage.removeItem("accessToken");
    router.replace("/customer/login");
  }, [router]);

  // GET: CUSTOMER INFORMATION
  const loadCustomerInformation = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response =
        await customerCustomerService.getCustomerInformation();

      const result = response?.data ?? response;
      const customer =
        result?.data && !Array.isArray(result.data)
          ? result.data
          : result;

      if (!customer || !customer.customer_id) {
        throw new Error("Dữ liệu khách hàng trả về không hợp lệ.");
      }

      setProfile({
        ...customer,
        addresses: Array.isArray(customer.addresses)
          ? customer.addresses
          : [],
      });
      return true;
    } catch (err: unknown) {
      if (isUnauthorized(err)) {
        handleUnauthorized();
        return false;
      }

      setError(
        getErrorMessage(
          err,
          "Không thể tải thông tin khách hàng. Vui lòng thử lại.",
        ),
      );
      return false;
    } finally {
      setLoading(false);
    }
  }, [handleUnauthorized]);

  useEffect(() => {
    void loadCustomerInformation();
  }, [loadCustomerInformation]);

  // PATCH: CUSTOMER INFORMATION
  function startEditing() {
    if (!profile) return;

    setFormName(profile.customer_full_name ?? "");
    setFormDateOfBirth(
      profile.customer_date_of_birth
        ? profile.customer_date_of_birth.slice(0, 10)
        : "",
    );
    setFormGender(profile.customer_gender ?? "");
    setEditError("");
    setToast(null);
    setEditing(true);
  }

  function closeEditing() {
    if (saving) return;
    setEditing(false);
    setEditError("");
  }

  async function saveCustomerProfile() {
    if (!profile || saving) return;

    const name = formName.trim();
    const today = getToday();

    if (!name) {
      setEditError("Họ và tên không được để trống.");
      showToast({ kind: "error", title: "Thông tin chưa hợp lệ", message: "Họ và tên không được để trống." });
      return;
    }

    if (name.length > 100) {
      setEditError("Họ và tên không được vượt quá 100 ký tự.");
      showToast({ kind: "error", title: "Thông tin chưa hợp lệ", message: "Họ và tên không được vượt quá 100 ký tự." });
      return;
    }

    if (!formDateOfBirth) {
      setEditError("Vui lòng chọn ngày sinh.");
      showToast({ kind: "error", title: "Thông tin chưa hợp lệ", message: "Vui lòng chọn ngày sinh." });
      return;
    }

    if (formDateOfBirth > today) {
      setEditError("Ngày sinh không được lớn hơn ngày hiện tại.");
      showToast({ kind: "error", title: "Thông tin chưa hợp lệ", message: "Ngày sinh không được lớn hơn ngày hiện tại." });
      return;
    }

    if (!["MALE", "FEMALE", "OTHER"].includes(formGender)) {
      setEditError("Vui lòng chọn giới tính.");
      showToast({ kind: "error", title: "Thông tin chưa hợp lệ", message: "Vui lòng chọn giới tính." });
      return;
    }

    const payload: CustomerInformationPayload = {
      customer_full_name: name,
      customer_date_of_birth: formDateOfBirth,
      customer_gender: formGender,
    };

    setSaving(true);
    setEditError("");
    setToast(null);

    try {
      const response =
        await customerCustomerService.updateCustomerInformation(payload);

      const result = response?.data ?? response;
      const updatedCustomer = result?.data ?? result;

      setProfile((current) => {
        if (!current) return current;

        return {
          ...current,
          customer_full_name:
            updatedCustomer?.customer_full_name ?? payload.customer_full_name,
          customer_date_of_birth:
            updatedCustomer?.customer_date_of_birth ??
            payload.customer_date_of_birth,
          customer_gender:
            updatedCustomer?.customer_gender ?? payload.customer_gender,
        };
      });

      setEditing(false);
      showToast({
        kind: "success",
        title: "Cập nhật thành công!",
        message: typeof result?.message === "string" && result.message.trim()
          ? result.message : "Thông tin khách hàng của bạn đã được lưu.",
      });
    } catch (err: unknown) {
      if (isUnauthorized(err)) {
        handleUnauthorized();
        return;
      }

      const message = getErrorMessage(err, "Không thể cập nhật thông tin khách hàng. Vui lòng thử lại.");
      setEditError(message);
      showToast({ kind: "error", title: "Không thể cập nhật hồ sơ", message });
    } finally {
      setSaving(false);
    }
  }

  // PATCH: CUSTOMER ADDRESS
  function startEditingAddress(address: CustomerAddress) {
    setEditingAddress(address);
    setFormAddressLine(address.customer_address_line);
    setFormAddressWard(address.customer_address_ward);
    setFormAddressProvince(address.customer_address_province);
    setFormAddressDefault(address.customer_address_default);
    setAddressEditError("");
    setToast(null);
  }

  function closeAddressEditing() {
    if (savingAddress) return;
    setEditingAddress(null);
    setAddressEditError("");
  }

  async function saveAddress() {
    if (!editingAddress || savingAddress) return;

    const line = formAddressLine.trim();
    const ward = formAddressWard.trim();
    const province = formAddressProvince.trim();

    if (!line || !ward || !province) {
      setAddressEditError(
        "Vui lòng nhập đầy đủ địa chỉ, phường/xã và tỉnh/thành phố.",
      );
      showToast({ kind: "error", title: "Thông tin chưa hợp lệ", message: "Vui lòng nhập đầy đủ địa chỉ, phường/xã và tỉnh/thành phố." });
      return;
    }

    const payload: AddressPayload = {
      customer_address_line: line,
      customer_address_ward: ward,
      customer_address_province: province,
      customer_address_default: formAddressDefault,
    };

    setSavingAddress(true);
    setAddressEditError("");
    setToast(null);

    try {
      await customerCustomerService.updateCustomerAddress(
        editingAddress.customer_address_id,
        payload,
      );

      // Tải lại dữ liệu từ backend để đồng bộ trạng thái mặc định.
      const refreshed = await loadCustomerInformation();

      setEditingAddress(null);
      showToast({
        kind: "success",
        title: "Cập nhật địa chỉ thành công!",
        message: refreshed
          ? "Danh sách địa chỉ nhận hàng đã được cập nhật."
          : "Thao tác đã thành công, nhưng chưa tải lại được danh sách địa chỉ. Vui lòng nhấn Thử lại.",
      });
    } catch (err: unknown) {
      if (isUnauthorized(err)) {
        handleUnauthorized();
        return;
      }

      const message = getErrorMessage(err, "Không thể cập nhật địa chỉ.");
      setAddressEditError(message);
      showToast({ kind: "error", title: "Không thể cập nhật địa chỉ", message });
    } finally {
      setSavingAddress(false);
    }
  }

  // POST: CUSTOMER ADDRESS
  function startAddingAddress() {
    setNewAddressLine("");
    setNewAddressWard("");
    setNewAddressProvince("");
    setNewAddressDefault(
      !profile?.addresses.some(
        (address) => address.customer_address_default,
      ),
    );
    setAddAddressError("");
    setToast(null);
    setAddingAddress(true);
  }

  function closeAddingAddress() {
    if (savingNewAddress) return;
    setAddingAddress(false);
    setAddAddressError("");
  }

  async function saveNewAddress() {
    if (!profile || savingNewAddress) return;

    const line = newAddressLine.trim();
    const ward = newAddressWard.trim();
    const province = newAddressProvince.trim();

    if (!line || !ward || !province) {
      setAddAddressError(
        "Vui lòng nhập đầy đủ địa chỉ, phường/xã và tỉnh/thành phố.",
      );
      showToast({ kind: "error", title: "Thông tin chưa hợp lệ", message: "Vui lòng nhập đầy đủ địa chỉ, phường/xã và tỉnh/thành phố." });
      return;
    }

    const payload: AddressPayload = {
      customer_address_line: line,
      customer_address_ward: ward,
      customer_address_province: province,
      customer_address_default: newAddressDefault,
    };

    setSavingNewAddress(true);
    setAddAddressError("");
    setToast(null);

    try {
      // Backend xác định khách hàng thông qua JWT.
      // Không truyền profile.customer_id vào API.
      await customerCustomerService.createCustomerAddress(payload);

      setAddingAddress(false);
      const refreshed = await loadCustomerInformation();
      showToast({
        kind: "success",
        title: "Thêm địa chỉ thành công!",
        message: refreshed
          ? "Danh sách địa chỉ nhận hàng đã được cập nhật."
          : "Thao tác đã thành công, nhưng chưa tải lại được danh sách địa chỉ. Vui lòng nhấn Thử lại.",
      });
    } catch (err: unknown) {
      if (isUnauthorized(err)) {
        handleUnauthorized();
        return;
      }

      const message = getErrorMessage(err, "Không thể thêm địa chỉ.");
      setAddAddressError(message);
      showToast({ kind: "error", title: "Không thể thêm địa chỉ", message });
    } finally {
      setSavingNewAddress(false);
    }
  }

  // DELETE: CUSTOMER ADDRESS
  function openDeleteConfirmation(address: CustomerAddress) {
    if (deleteLock.current || deletingAddressId) return;
    setDeleteTarget(address);
  }

  function closeDeleteConfirmation() {
    if (deleteLock.current) return;
    setDeleteTarget(null);
  }

  async function deleteAddress() {
    if (!deleteTarget || deleteLock.current || deletingAddressId) return;

    const address = deleteTarget;
    deleteLock.current = true;
    setDeletingAddressId(address.customer_address_id);
    setToast(null);

    try {
      await customerCustomerService.deleteCustomerAddress(
        address.customer_address_id,
      );

      const refreshed = await loadCustomerInformation();
      showToast({
        kind: "success",
        title: "Xóa địa chỉ thành công!",
        message: refreshed
          ? "Danh sách địa chỉ nhận hàng đã được cập nhật."
          : "Thao tác đã thành công, nhưng chưa tải lại được danh sách địa chỉ. Vui lòng nhấn Thử lại.",
      });
    } catch (err: unknown) {
      if (isUnauthorized(err)) {
        handleUnauthorized();
        return;
      }

      showToast({
        kind: "error",
        title: "Không thể xóa địa chỉ",
        message: getErrorMessage(err, "Không thể xóa địa chỉ. Vui lòng thử lại."),
      });
    } finally {
      deleteLock.current = false;
      setDeletingAddressId(null);
      setDeleteTarget(null);
    }
  }

  const status = profile ? getStatus(profile.customer_status) : null;

  return (
    <main className="min-h-screen bg-[#f6f8fb] pb-12">
      {toast && <CustomerToast key={toastVersion} toast={toast} onClose={() => setToast(null)} />}
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        {/* Breadcrumb */}
        <nav
          aria-label="Breadcrumb"
          className="mb-6 flex flex-wrap items-center gap-2 text-sm"
        >
          <Link
            href="/"
            className="flex items-center gap-1.5 text-slate-500 transition hover:text-teal-700"
          >
            <House size={16} />
            <span>Trang chủ</span>
          </Link>

          <ChevronRight size={15} className="text-slate-400" />

          <span className="font-semibold text-slate-800">
            Thông tin khách hàng
          </span>
        </nav>

        {/* Page heading */}
        <div className="mb-8">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-600 text-white shadow-lg shadow-teal-600/20">
              <ShieldCheck size={25} />
            </div>

            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                Thông tin khách hàng
              </h1>
              <p className="mt-1 text-sm text-slate-500">
                Quản lý hồ sơ cá nhân và địa chỉ nhận hàng của bạn.
              </p>
            </div>
          </div>
        </div>

        <div className="grid items-start gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
          {/* Sidebar */}
          <aside className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 px-5 py-5">
              <p className="text-xs font-bold uppercase tracking-widest text-slate-400">
                Tài khoản của tôi
              </p>
              <p className="mt-2 font-semibold text-slate-800">
                Trung tâm tài khoản
              </p>
            </div>

            <nav className="space-y-1 p-3">
              <Link
                href="/customer/profile/account-information"
                className="flex items-center gap-3 rounded-xl px-4 py-3.5 text-sm font-medium text-slate-600 transition hover:bg-slate-50 hover:text-teal-700"
              >
                <UserRound size={19} />
                <span>Thông tin tài khoản</span>
                <ChevronRight size={16} className="ml-auto text-slate-400" />
              </Link>

              <Link
                href="/customer/profile/customer-information"
                className="flex items-center gap-3 rounded-xl bg-teal-50 px-4 py-3.5 text-sm font-semibold text-teal-800 ring-1 ring-inset ring-teal-100"
              >
                <ShieldCheck size={19} />
                <span>Thông tin khách hàng</span>
                <ChevronRight size={16} className="ml-auto" />
              </Link>
            </nav>

            <div className="mx-4 border-t border-slate-100" />

            <div className="p-4">
              <div className="rounded-xl bg-gradient-to-br from-teal-50 to-cyan-50 p-4">
                <div className="mb-2 flex items-center gap-2 text-slate-700">
                  <MapPinned size={17} className="text-teal-600" />
                  <span className="text-sm font-semibold">
                    Địa chỉ nhận hàng
                  </span>
                </div>
                <p className="text-xs leading-5 text-slate-500">
                  Cập nhật địa chỉ chính xác để thuận tiện cho việc giao hàng.
                </p>
              </div>
            </div>
          </aside>

          {/* Main content */}
          <section className="min-w-0 space-y-6">
            {loading && (
              <div className="flex min-h-80 flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white">
                <LoaderCircle
                  size={36}
                  className="animate-spin text-teal-600"
                />
                <p className="mt-4 text-sm font-medium text-slate-500">
                  Đang tải thông tin khách hàng...
                </p>
              </div>
            )}

            {!loading && error && (
              <div className="rounded-2xl border border-red-200 bg-white p-6 sm:p-8">
                <div className="flex items-start gap-3">
                  <AlertCircle
                    size={22}
                    className="mt-0.5 shrink-0 text-red-500"
                  />
                  <div className="min-w-0 flex-1">
                    <h2 className="font-semibold text-slate-900">
                      Không thể tải thông tin
                    </h2>
                    <p className="mt-1 whitespace-pre-line text-sm text-slate-500">
                      {error}
                    </p>
                    <button
                      type="button"
                      onClick={() => void loadCustomerInformation()}
                      className="mt-4 inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-700"
                    >
                      <RefreshCw size={16} />
                      Thử lại
                    </button>
                  </div>
                </div>
              </div>
            )}

            {!loading && !error && profile && (
              <>
                {/* Customer banner */}
                <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-teal-700 via-teal-600 to-cyan-600 p-6 text-white shadow-lg shadow-teal-900/10 sm:p-8">
                  <div className="pointer-events-none absolute -right-12 -top-20 h-64 w-64 rounded-full border-[32px] border-white/10" />
                  <div className="pointer-events-none absolute -bottom-24 right-36 h-48 w-48 rounded-full bg-white/5" />

                  <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center">
                    <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl border border-white/30 bg-white/15 shadow-inner backdrop-blur">
                      <UserRound size={38} />
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-teal-50">
                        Hồ sơ khách hàng
                      </p>
                      <h2 className="mt-1 break-words text-2xl font-bold sm:text-3xl">
                        {profile.customer_full_name ||
                          "Chưa cập nhật họ và tên"}
                      </h2>

                      <div className="mt-3 flex flex-wrap items-center gap-3">
                        <span
                          className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ring-inset ${status?.className}`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${status?.dot}`}
                          />
                          {status?.label}
                        </span>

                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-white/90">
                          <Hash size={14} />
                          Mã khách hàng: {profile.customer_code}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={startEditing}
                      className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-4 py-3 text-sm font-bold text-teal-800 shadow-sm transition hover:-translate-y-0.5 hover:bg-teal-50 hover:shadow-md"
                    >
                      <Pencil size={16} />
                      Chỉnh sửa
                    </button>
                  </div>
                </div>

                {/* Customer details */}
                <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                  <div className="flex flex-col gap-2 border-b border-slate-100 px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-7">
                    <div>
                      <h2 className="text-lg font-bold text-slate-900">
                        Chi tiết khách hàng
                      </h2>
                      <p className="mt-1 text-sm text-slate-500">
                        Thông tin cá nhân trong hồ sơ khách hàng của bạn.
                      </p>
                    </div>
                    <span className="w-fit rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-600">
                      Hồ sơ cá nhân
                    </span>
                  </div>

                  <div className="grid gap-0 sm:grid-cols-2">
                    <InfoItem
                      icon={<Hash size={19} />}
                      label="Mã khách hàng"
                      value={profile.customer_code}
                    />
                    <InfoItem
                      icon={<User size={19} />}
                      label="Họ và tên khách hàng"
                      value={profile.customer_full_name || ""}
                    />
                    <InfoItem
                      icon={<CalendarDays size={19} />}
                      label="Ngày sinh"
                      value={formatDate(profile.customer_date_of_birth)}
                    />
                    <InfoItem
                      icon={<VenusAndMars size={19} />}
                      label="Giới tính"
                      value={getGenderLabel(profile.customer_gender)}
                    />
                    <InfoItem
                      icon={<ShieldCheck size={19} />}
                      label="Trạng thái"
                      value={status?.label || ""}
                    />
                    <InfoItem
                      icon={<Clock3 size={19} />}
                      label="Cập nhật lần cuối"
                      value={formatDate(profile.customer_updated_at)}
                    />
                  </div>
                </div>

                {/* Addresses */}
                <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                  <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-7">
                    <div>
                      <h2 className="text-lg font-bold text-slate-900">
                        Địa chỉ nhận hàng
                      </h2>
                      <p className="mt-1 text-sm text-slate-500">
                        Quản lý các địa chỉ giao hàng của bạn.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={startAddingAddress}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-teal-700"
                    >
                      <Plus size={17} />
                      Thêm địa chỉ
                    </button>
                  </div>

                  <div className="p-5 sm:p-7">
                    {profile.addresses.length > 0 ? (
                      <div className="space-y-4">
                        {profile.addresses.map((address) => (
                          <div
                            key={address.customer_address_id}
                            className="rounded-2xl border border-slate-200 bg-slate-50/70 p-5 transition hover:border-teal-200 hover:bg-teal-50/30"
                          >
                            <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                                <MapPin size={22} />
                              </div>

                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <p className="break-words text-sm font-semibold leading-6 text-slate-800">
                                    {address.customer_address_line}
                                  </p>

                                  {address.customer_address_default && (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-700 ring-1 ring-inset ring-teal-600/15">
                                      <Star size={12} />
                                      Mặc định
                                    </span>
                                  )}
                                </div>

                                <p className="mt-2 text-sm leading-6 text-slate-500">
                                  {address.customer_address_ward},{" "}
                                  {address.customer_address_province}
                                </p>
                                <p className="mt-2 text-xs text-slate-400">
                                  Mã địa chỉ: {address.customer_address_id}
                                </p>
                              </div>

                              <div className="flex shrink-0 flex-wrap gap-2">
                                <button
                                  type="button"
                                  onClick={() => startEditingAddress(address)}
                                  disabled={
                                    deletingAddressId ===
                                    address.customer_address_id
                                  }
                                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-600 transition hover:border-teal-200 hover:bg-teal-50 hover:text-teal-700 disabled:opacity-50"
                                >
                                  <Pencil size={15} />
                                  Sửa
                                </button>

                                <button
                                  type="button"
                                  onClick={() => openDeleteConfirmation(address)}
                                  disabled={deletingAddressId !== null}
                                  className="inline-flex items-center gap-1.5 rounded-xl border border-red-100 bg-white px-3 py-2.5 text-sm font-semibold text-red-600 transition hover:bg-red-50 disabled:opacity-50"
                                >
                                  {deletingAddressId ===
                                  address.customer_address_id ? (
                                    <LoaderCircle
                                      size={15}
                                      className="animate-spin"
                                    />
                                  ) : (
                                    <Trash2 size={15} />
                                  )}
                                  {deletingAddressId ===
                                  address.customer_address_id
                                    ? "Đang xóa"
                                    : "Xóa"}
                                </button>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 px-6 py-12 text-center">
                        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-teal-50 text-teal-600">
                          <MapPinned size={30} />
                        </div>
                        <h3 className="mt-4 font-semibold text-slate-800">
                          Chưa có địa chỉ nhận hàng
                        </h3>
                        <p className="mt-2 max-w-sm text-sm leading-6 text-slate-500">
                          Thêm địa chỉ để thuận tiện hơn khi đặt mua sản phẩm.
                        </p>
                        <button
                          type="button"
                          onClick={startAddingAddress}
                          className="mt-5 inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-teal-700"
                        >
                          <Plus size={17} />
                          Thêm địa chỉ đầu tiên
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </>
            )}
          </section>
        </div>
      </div>

      {/* Modal xác nhận xóa địa chỉ */}
      {deleteTarget && (
        <DeleteAddressModal
          address={deleteTarget}
          deleting={deletingAddressId !== null}
          onCancel={closeDeleteConfirmation}
          onConfirm={() => void deleteAddress()}
        />
      )}

      {/* Modal chỉnh sửa thông tin khách hàng */}
      {editing && profile && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto p-4 sm:p-6"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeEditing();
          }}
        >
          <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-sm" />

          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-customer-title"
            className="relative z-10 my-auto w-full max-w-lg animate-in fade-in zoom-in-95 duration-200"
          >
            <div className="overflow-hidden rounded-3xl border border-white/70 bg-white shadow-2xl shadow-slate-950/20">
              <div className="relative overflow-hidden bg-gradient-to-br from-teal-700 via-teal-600 to-cyan-600 px-6 py-6 text-white sm:px-8">
                <div className="pointer-events-none absolute -right-8 -top-16 h-44 w-44 rounded-full border-[24px] border-white/10" />

                <div className="relative flex items-start justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-white/20 bg-white/15">
                      <Pencil size={22} />
                    </div>
                    <div>
                      <p className="mb-1 text-xs font-semibold uppercase tracking-widest text-teal-100">
                        Hồ sơ cá nhân
                      </p>
                      <h2
                        id="edit-customer-title"
                        className="text-xl font-bold sm:text-2xl"
                      >
                        Chỉnh sửa thông tin
                      </h2>
                      <p className="mt-1 text-sm text-teal-50">
                        Cập nhật hồ sơ khách hàng của bạn.
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={closeEditing}
                    disabled={saving}
                    aria-label="Đóng cửa sổ"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-white/10 transition hover:bg-white/20 disabled:opacity-50"
                  >
                    <X size={19} />
                  </button>
                </div>
              </div>

              <form
                className="space-y-5 px-6 py-6 sm:px-8"
                onSubmit={(event) => {
                  event.preventDefault();
                  void saveCustomerProfile();
                }}
              >
                <div className="rounded-2xl border border-teal-100 bg-teal-50/70 p-4">
                  <p className="text-xs font-medium text-slate-500">
                    Mã khách hàng
                  </p>
                  <p className="mt-1 font-semibold text-slate-800">
                    {profile.customer_code}
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="customer-full-name"
                    className="mb-2 block text-sm font-semibold text-slate-700"
                  >
                    Họ và tên <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <UserRound
                      size={18}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                    />
                    <input
                      id="customer-full-name"
                      autoFocus
                      value={formName}
                      onChange={(event) => setFormName(event.target.value)}
                      maxLength={100}
                      required
                      disabled={saving}
                      placeholder="Nhập họ và tên"
                      className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50 pl-11 pr-4 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-teal-500 focus:bg-white focus:ring-4 focus:ring-teal-500/10 disabled:opacity-60"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="customer-date-of-birth"
                    className="mb-2 block text-sm font-semibold text-slate-700"
                  >
                    Ngày sinh <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <CalendarDays
                      size={18}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                    />
                    <input
                      id="customer-date-of-birth"
                      type="date"
                      value={formDateOfBirth}
                      max={getToday()}
                      onChange={(event) =>
                        setFormDateOfBirth(event.target.value)
                      }
                      required
                      disabled={saving}
                      className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50 pl-11 pr-4 text-sm text-slate-800 outline-none transition focus:border-teal-500 focus:bg-white focus:ring-4 focus:ring-teal-500/10 disabled:opacity-60"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="customer-gender"
                    className="mb-2 block text-sm font-semibold text-slate-700"
                  >
                    Giới tính <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <VenusAndMars
                      size={18}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                    />
                    <select
                      id="customer-gender"
                      value={formGender}
                      onChange={(event) => setFormGender(event.target.value)}
                      required
                      disabled={saving}
                      className="h-12 w-full appearance-none rounded-xl border border-slate-200 bg-slate-50 pl-11 pr-4 text-sm text-slate-800 outline-none transition focus:border-teal-500 focus:bg-white focus:ring-4 focus:ring-teal-500/10 disabled:opacity-60"
                    >
                      <option value="">-- Chọn giới tính --</option>
                      <option value="MALE">Nam</option>
                      <option value="FEMALE">Nữ</option>
                      <option value="OTHER">Khác</option>
                    </select>
                  </div>
                </div>

                {editError && <ErrorMessage message={editError} announce={toast?.kind !== "error"} />}

                <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    onClick={closeEditing}
                    disabled={saving}
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
                  >
                    <X size={17} />
                    Hủy bỏ
                  </button>

                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-teal-600 to-cyan-600 px-5 text-sm font-semibold text-white shadow-lg shadow-teal-600/20 transition hover:shadow-xl disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {saving ? (
                      <>
                        <LoaderCircle
                          size={17}
                          className="animate-spin"
                        />
                        Đang lưu...
                      </>
                    ) : (
                      <>
                        <Save size={17} />
                        Lưu thay đổi
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Modal chỉnh sửa địa chỉ */}
      {editingAddress && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto p-4 sm:p-6"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeAddressEditing();
          }}
        >
          <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-sm" />

          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-address-title"
            className="relative z-10 my-auto w-full max-w-lg"
          >
            <div className="overflow-hidden rounded-3xl border border-white/70 bg-white shadow-2xl">
              <div className="bg-gradient-to-br from-teal-700 via-teal-600 to-cyan-600 px-6 py-6 text-white sm:px-8">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/20 bg-white/15">
                      <MapPin size={22} />
                    </div>
                    <div>
                      <h2
                        id="edit-address-title"
                        className="text-xl font-bold"
                      >
                        Chỉnh sửa địa chỉ
                      </h2>
                      <p className="mt-1 text-sm text-teal-50">
                        Cập nhật địa chỉ nhận hàng của bạn.
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={closeAddressEditing}
                    disabled={savingAddress}
                    aria-label="Đóng cửa sổ"
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/20 bg-white/10 transition hover:bg-white/20 disabled:opacity-50"
                  >
                    <X size={19} />
                  </button>
                </div>
              </div>

              <form
                className="space-y-5 px-6 py-6 sm:px-8"
                onSubmit={(event) => {
                  event.preventDefault();
                  void saveAddress();
                }}
              >
                <AddressFields
                  line={formAddressLine}
                  setLine={setFormAddressLine}
                  ward={formAddressWard}
                  setWard={setFormAddressWard}
                  province={formAddressProvince}
                  setProvince={setFormAddressProvince}
                  isDefault={formAddressDefault}
                  setIsDefault={setFormAddressDefault}
                  disabled={savingAddress}
                  idPrefix="edit-address"
                />

                {addressEditError && (
                  <ErrorMessage message={addressEditError} announce={toast?.kind !== "error"} />
                )}

                <ModalActions
                  onCancel={closeAddressEditing}
                  onSave={() => void saveAddress()}
                  saving={savingAddress}
                  saveLabel="Lưu thay đổi"
                />
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Modal thêm địa chỉ */}
      {addingAddress && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto p-4 sm:p-6"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeAddingAddress();
          }}
        >
          <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-sm" />

          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-address-title"
            className="relative z-10 my-auto w-full max-w-lg"
          >
            <div className="overflow-hidden rounded-3xl border border-white/70 bg-white shadow-2xl">
              <div className="bg-gradient-to-br from-teal-700 via-teal-600 to-cyan-600 px-6 py-6 text-white sm:px-8">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/20 bg-white/15">
                      <Plus size={22} />
                    </div>
                    <div>
                      <h2
                        id="add-address-title"
                        className="text-xl font-bold"
                      >
                        Thêm địa chỉ nhận hàng
                      </h2>
                      <p className="mt-1 text-sm text-teal-50">
                        Nhập đầy đủ thông tin địa chỉ mới.
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={closeAddingAddress}
                    disabled={savingNewAddress}
                    aria-label="Đóng cửa sổ"
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/20 bg-white/10 transition hover:bg-white/20 disabled:opacity-50"
                  >
                    <X size={19} />
                  </button>
                </div>
              </div>

              <form
                className="space-y-5 px-6 py-6 sm:px-8"
                onSubmit={(event) => {
                  event.preventDefault();
                  void saveNewAddress();
                }}
              >
                <AddressFields
                  line={newAddressLine}
                  setLine={setNewAddressLine}
                  ward={newAddressWard}
                  setWard={setNewAddressWard}
                  province={newAddressProvince}
                  setProvince={setNewAddressProvince}
                  isDefault={newAddressDefault}
                  setIsDefault={setNewAddressDefault}
                  disabled={savingNewAddress}
                  idPrefix="new-address"
                />

                {addAddressError && (
                  <ErrorMessage message={addAddressError} announce={toast?.kind !== "error"} />
                )}

                <ModalActions
                  onCancel={closeAddingAddress}
                  onSave={() => void saveNewAddress()}
                  saving={savingNewAddress}
                  saveLabel="Thêm địa chỉ"
                />
              </form>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
