"use client";

import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
} from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import {
  ArrowLeft, CalendarDays, Check, ChevronDown, ChevronRight,
  CircleAlert, Eye, EyeOff, Info, LoaderCircle, LockKeyhole, Mail,
  MapPin, Phone, RotateCcw, Save, ShieldCheck, UserRound, UserRoundPlus,
  Users, X,
} from "lucide-react";
import { adminUserService } from "@/lib/axios/services/admin-services/user_service";

type Status = "ACTIVE" | "INACTIVE";
type EmployeeForm = {
  user_name: string;
  user_email: string;
  user_phone: string;
  user_password: string;
  confirm_password: string;
  role_name: string;
  user_status: Status;
  employee_full_name: string;
  employee_gender: string;
  employee_date_of_birth: string;
  employee_address: string;
  employee_status: Status;
};

const initialForm: EmployeeForm = {
  user_name: "",
  user_email: "",
  user_phone: "",
  user_password: "",
  confirm_password: "",
  role_name: "EMPLOYEE",
  user_status: "ACTIVE",
  employee_full_name: "",
  employee_gender: "",
  employee_date_of_birth: "",
  employee_address: "",
  employee_status: "ACTIVE",
};

type ToastType = "success" | "error" | "info";
type ToastData = { id: number; type: ToastType; message: string };
const TOAST_DURATION = 5000;

const inputClass =
  "employee-control block w-full min-w-0 rounded-xl border border-slate-300 bg-slate-50/80 px-4 text-sm font-medium text-slate-900 shadow-sm outline-none transition-all duration-200 placeholder:font-normal placeholder:text-slate-400 hover:border-blue-400 hover:bg-white focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-500/15 disabled:cursor-not-allowed disabled:opacity-60";

function localDate(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function yesterday() {
  const date = new Date();
  date.setDate(date.getDate() - 1);
  return localDate(date);
}

export default function CreateEmployeePage() {
  const [form, setForm] = useState<EmployeeForm>(initialForm);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<ToastData | null>(null);
  const toastId = useRef(0);
  const submitting = useRef(false);

  function notify(type: ToastType, message: string) {
    setToast({ id: ++toastId.current, type, message });
  }

  function handleChange<K extends keyof EmployeeForm>(field: K, value: EmployeeForm[K]) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  function clearForm() {
    setForm(initialForm);
    setShowPassword(false);
    setShowConfirmPassword(false);
  }

  function handleReset() {
    if (submitting.current) return;
    clearForm();
    notify("info", "Đã làm mới biểu mẫu.");
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting.current) return;
    setToast(null);

    // Giữ các ràng buộc HTML; hiển thị lỗi bằng toast thay vì tooltip trình duyệt.
    const invalidField = e.currentTarget.querySelector<
      HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
    >("input:invalid, select:invalid, textarea:invalid");
    if (invalidField) {
      const label = invalidField.dataset.label || "trường thông tin";
      let message = `Vui lòng kiểm tra ${label.toLowerCase()}.`;
      if (invalidField.validity.valueMissing) {
        message = `Vui lòng nhập hoặc chọn ${label.toLowerCase()}.`;
      } else if (invalidField.validity.typeMismatch) {
        message = "Địa chỉ email không hợp lệ.";
      } else if (invalidField.validity.tooShort && invalidField.name === "user_password") {
        message = "Mật khẩu phải có ít nhất 8 ký tự.";
      } else if (invalidField.validity.rangeOverflow && invalidField.name === "employee_date_of_birth") {
        message = "Ngày sinh phải nhỏ hơn ngày hiện tại.";
      }
      invalidField.focus();
      notify("error", message);
      return;
    }

    if (form.user_password.length < 8) {
      notify("error", "Mật khẩu phải có ít nhất 8 ký tự.");
      return;
    }
    if (form.user_password !== form.confirm_password) {
      document.getElementById("confirm_password")?.focus();
      notify("error", "Mật khẩu xác nhận không khớp.");
      return;
    }
    if (!form.employee_date_of_birth) {
      notify("error", "Vui lòng chọn ngày sinh nhân viên.");
      return;
    }
    if (form.employee_date_of_birth >= localDate(new Date())) {
      notify("error", "Ngày sinh phải nhỏ hơn ngày hiện tại.");
      return;
    }

    submitting.current = true;
    setLoading(true);
    try {
      // Giữ nguyên API và payload của Backend.
      const payload = {
        user_name: form.user_name.trim(),
        user_email: form.user_email.trim(),
        user_phone: form.user_phone.trim(),
        user_password: form.user_password,
        user_status: form.user_status,
        role_name: form.role_name,
        employee_full_name: form.employee_full_name.trim(),
        employee_gender: form.employee_gender,
        employee_date_of_birth: form.employee_date_of_birth,
        employee_address: form.employee_address.trim(),
        employee_status: form.employee_status,
      };
      const response = await adminUserService.createEmployee(payload);
      notify("success", response.message || "Tạo nhân viên thành công.");
      clearForm();
    } catch (err: unknown) {
      const error = err as { response?: { data?: { message?: string | string[] } } };
      const message = error.response?.data?.message;
      notify("error", Array.isArray(message) ? message.join(", ") : message || "Không thể tạo nhân viên. Vui lòng thử lại.");
    } finally {
      submitting.current = false;
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-5 sm:px-6 sm:py-7 lg:px-8">
      <style>{`
        @keyframes employee-form-enter {
          from { opacity: 0; transform: translateY(10px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .employee-enter { animation: employee-form-enter 380ms cubic-bezier(.22,1,.36,1) both; }
        .employee-enter-later { animation-delay: 90ms; }
        .employee-control[data-filled="true"] { background-color: #fff; border-color: #94a3b8; }
        .employee-control[data-filled="true"]:hover { border-color: #60a5fa; }
        .employee-control[data-filled="true"]:focus { border-color: #3b82f6; }
        @media (prefers-reduced-motion: reduce) {
          .employee-enter { animation: none; }
          .employee-control { transition: none; }
        }
      `}</style>
      {toast && <Toast key={toast.id} data={toast} onClose={(id) => setToast((prev) => prev?.id === id ? null : prev)} />}

      <div className="mx-auto max-w-7xl">
        <nav aria-label="Đường dẫn" className="mb-5 flex flex-wrap items-center gap-1.5 text-xs font-medium text-slate-500 sm:text-sm">
          <Link href="/admin/dashboard" className="transition hover:text-blue-600">Tổng quan</Link>
          <ChevronRight size={14} className="text-slate-300" />
          <Link href="/admin/manage-account" className="transition hover:text-blue-600">Quản lý tài khoản</Link>
          <ChevronRight size={14} className="text-slate-300" />
          <span aria-current="page" className="text-slate-800">Tạo nhân viên</span>
        </nav>

        <header className="employee-enter mb-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-blue-200 bg-gradient-to-br from-blue-50 to-indigo-100 text-blue-700 shadow-sm sm:h-14 sm:w-14">
              <UserRoundPlus size={25} strokeWidth={1.8} />
            </div>
            <div>
              <h1 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">Tạo tài khoản nhân viên</h1>
              <p className="mt-1 text-sm leading-5 text-slate-500">Thiết lập tài khoản đăng nhập và hồ sơ nhân viên mới.</p>
            </div>
          </div>
          <Link href="/admin/manage-account" className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-600 shadow-sm transition hover:border-slate-300 hover:bg-slate-50">
            <ArrowLeft size={16} /> Quay lại
          </Link>
        </header>

        <form onSubmit={handleSubmit} noValidate aria-busy={loading}>
          <fieldset disabled={loading} className="m-0 min-w-0 border-0 p-0">
            <div className="grid grid-cols-1 items-stretch gap-5 xl:grid-cols-2 xl:gap-6">
              <Section icon={<ShieldCheck size={21} strokeWidth={1.8} />} title="Thông tin tài khoản" description="Thông tin đăng nhập và phân quyền" tone="blue" status={<StatusField title="Trạng thái tài khoản" value={form.user_status} onChange={(value) => handleChange("user_status", value)} activeDescription="Tài khoản có thể đăng nhập hệ thống." inactiveDescription="Tài khoản không thể đăng nhập." />}>
                <Field id="user_name" label="Tên tài khoản" icon={<UserRound size={17} />} required maxLength={50} autoComplete="username" placeholder="Nhập tên tài khoản" value={form.user_name} onChange={(e) => handleChange("user_name", e.target.value)} />

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Field id="user_email" label="Email" icon={<Mail size={17} />} required type="email" maxLength={255} autoComplete="email" placeholder="example@email.com" value={form.user_email} onChange={(e) => handleChange("user_email", e.target.value)} />
                  <Field id="user_phone" label="Số điện thoại" icon={<Phone size={17} />} required type="tel" maxLength={20} autoComplete="tel" placeholder="Nhập số điện thoại" value={form.user_phone} onChange={(e) => handleChange("user_phone", e.target.value)} />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Field id="user_password" label="Mật khẩu" icon={<LockKeyhole size={17} />} required type={showPassword ? "text" : "password"} minLength={8} autoComplete="new-password" placeholder="Tối thiểu 8 ký tự" value={form.user_password} onChange={(e) => handleChange("user_password", e.target.value)} trailing={<PasswordToggle visible={showPassword} onToggle={() => setShowPassword((prev) => !prev)} />} />
                  <Field id="confirm_password" label="Xác nhận mật khẩu" icon={<LockKeyhole size={17} />} required type={showConfirmPassword ? "text" : "password"} autoComplete="new-password" placeholder="Nhập lại mật khẩu" value={form.confirm_password} onChange={(e) => handleChange("confirm_password", e.target.value)} trailing={<PasswordToggle visible={showConfirmPassword} onToggle={() => setShowConfirmPassword((prev) => !prev)} />} />
                </div>
                <p className="-mt-2 text-xs leading-5 text-slate-500">Nên sử dụng chữ hoa, chữ thường, số và ký tự đặc biệt.</p>

                <div className="border-t border-slate-100 pt-4">
                  <SelectField id="role_name" label="Vai trò" icon={<ShieldCheck size={17} />} required value={form.role_name} onChange={(e) => handleChange("role_name", e.target.value)}>
                    <option value="EMPLOYEE">Nhân viên (EMPLOYEE)</option>
                    <option value="MANAGER">Quản lý (MANAGER)</option>
                  </SelectField>
                  <p className="mt-2 text-xs leading-5 text-slate-500">Vai trò quyết định quyền truy cập của tài khoản.</p>
                </div>
              </Section>

              <Section icon={<Users size={21} strokeWidth={1.8} />} title="Thông tin nhân viên" description="Thông tin cá nhân và hồ sơ công việc" tone="indigo" status={<StatusField title="Trạng thái nhân viên" value={form.employee_status} onChange={(value) => handleChange("employee_status", value)} activeDescription="Hồ sơ nhân viên đang hoạt động." inactiveDescription="Hồ sơ nhân viên đã ngừng hoạt động." />}>
                <Field id="employee_full_name" label="Họ và tên" icon={<UserRound size={17} />} required maxLength={100} autoComplete="name" placeholder="Nhập họ và tên" value={form.employee_full_name} onChange={(e) => handleChange("employee_full_name", e.target.value)} />

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <SelectField id="employee_gender" label="Giới tính" icon={<UserRound size={17} />} required value={form.employee_gender} onChange={(e) => handleChange("employee_gender", e.target.value)}>
                    <option value="">Chọn giới tính</option>
                    <option value="MALE">Nam</option>
                    <option value="FEMALE">Nữ</option>
                    <option value="OTHER">Khác</option>
                  </SelectField>
                  <Field id="employee_date_of_birth" label="Ngày sinh" icon={<CalendarDays size={17} />} required type="date" max={yesterday()} autoComplete="bday" value={form.employee_date_of_birth} onChange={(e) => handleChange("employee_date_of_birth", e.target.value)} />
                </div>

                <div className="group flex min-h-0 flex-col xl:flex-1">
                  <FieldLabel id="employee_address" required>Địa chỉ</FieldLabel>
                  <div className="relative flex min-h-0 flex-1 flex-col">
                    <MapPin size={18} className="pointer-events-none absolute left-4 top-4 z-10 text-slate-500 transition-colors group-focus-within:text-blue-600" />
                    <textarea id="employee_address" name="employee_address" data-label="Địa chỉ" required maxLength={255} rows={4} autoComplete="street-address" data-filled={Boolean(form.employee_address.trim())} className={`${inputClass} min-h-[136px] flex-1 resize-y py-3.5 pl-11 leading-6`} placeholder="Nhập địa chỉ thường trú" value={form.employee_address} onChange={(e) => handleChange("employee_address", e.target.value)} />
                  </div>
                  <p className="mt-2 text-right text-xs tabular-nums text-slate-500">{form.employee_address.length}/255</p>
                </div>

              </Section>
            </div>
          </fieldset>

          <footer className="employee-enter employee-enter-later mt-6 flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <p className="text-xs leading-5 text-slate-500">Các trường có dấu <span className="font-semibold text-red-500">*</span> là bắt buộc.</p>
            <div className="flex flex-col-reverse gap-2.5 sm:flex-row">
              <button type="button" onClick={handleReset} disabled={loading} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 text-sm font-medium text-slate-600 transition hover:border-slate-300 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50">
                <RotateCcw size={16} /> Làm mới
              </button>
              <button type="submit" disabled={loading} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 text-sm font-semibold text-white shadow-md shadow-blue-600/20 transition-all duration-200 hover:bg-blue-700 hover:shadow-lg hover:shadow-blue-600/25 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60">
                {loading ? <LoaderCircle size={18} className="animate-spin" /> : <Save size={17} />}
                {loading ? "Đang xử lý..." : "Tạo tài khoản"}
              </button>
            </div>
          </footer>
        </form>
      </div>
    </div>
  );
}

function Section({ icon, title, description, children, tone, status }: {
  icon: ReactNode;
  title: string;
  description: string;
  children: ReactNode;
  tone: "blue" | "indigo";
  status: ReactNode;
}) {
  const account = tone === "blue";
  return (
    <section className={`employee-enter flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-shadow duration-300 hover:shadow-md ${account ? "" : "employee-enter-later"}`}>
      <div className={`flex min-h-[88px] shrink-0 items-center gap-3.5 border-b px-5 py-4 sm:px-6 ${account ? "border-blue-100 bg-gradient-to-r from-blue-50 to-white" : "border-indigo-100 bg-gradient-to-r from-indigo-50 to-white"}`}>
        <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border shadow-sm ${account ? "border-blue-200 bg-white text-blue-600" : "border-indigo-200 bg-white text-indigo-600"}`}>{icon}</div>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold tracking-tight text-slate-900 sm:text-lg">{title}</h2>
          <p className="mt-0.5 text-xs leading-5 text-slate-500">{description}</p>
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-5 p-5 sm:p-6">{children}</div>
      <div className="shrink-0 border-t border-slate-100 px-5 py-5 sm:px-6">{status}</div>
    </section>
  );
}

function FieldLabel({ id, required, children }: { id: string; required?: boolean; children: ReactNode }) {
  return <label htmlFor={id} className="mb-2 block text-sm font-semibold text-slate-700 transition-colors group-focus-within:text-blue-700">{children}{required && <span aria-hidden="true" className="ml-1 text-red-500">*</span>}</label>;
}

type FieldProps = InputHTMLAttributes<HTMLInputElement> & { id: string; label: string; icon?: ReactNode; trailing?: ReactNode };
function Field({ id, label, icon, trailing, required, className, ...props }: FieldProps) {
  return (
    <div className="group min-w-0">
      <FieldLabel id={id} required={required}>{label}</FieldLabel>
      <div className="relative">
        {icon && <span className="pointer-events-none absolute inset-y-0 left-4 z-10 flex items-center text-slate-500 transition-colors group-focus-within:text-blue-600">{icon}</span>}
        <input {...props} id={id} name={id} data-label={label} data-filled={Boolean(props.value)} required={required} className={`${inputClass} h-12 ${icon ? "pl-11" : ""} ${trailing ? "pr-12" : ""} ${className || ""}`} />
        {trailing && <div className="absolute inset-y-0 right-1.5 flex items-center">{trailing}</div>}
      </div>
    </div>
  );
}

type SelectFieldProps = SelectHTMLAttributes<HTMLSelectElement> & { id: string; label: string; icon?: ReactNode; children: ReactNode };
function SelectField({ id, label, icon, required, children, className, ...props }: SelectFieldProps) {
  return (
    <div className="group min-w-0">
      <FieldLabel id={id} required={required}>{label}</FieldLabel>
      <div className="relative">
        {icon && <span className="pointer-events-none absolute inset-y-0 left-4 z-10 flex items-center text-slate-500 transition-colors group-focus-within:text-blue-600">{icon}</span>}
        <select {...props} id={id} name={id} data-label={label} data-filled={Boolean(props.value)} required={required} className={`${inputClass} h-12 appearance-none pr-10 ${icon ? "pl-11" : ""} ${className || ""}`}>{children}</select>
        <ChevronDown size={16} className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-slate-500 transition-colors group-focus-within:text-blue-600" />
      </div>
    </div>
  );
}

function PasswordToggle({ visible, onToggle }: { visible: boolean; onToggle: () => void }) {
  return <button type="button" onClick={onToggle} aria-label={visible ? "Ẩn mật khẩu" : "Hiện mật khẩu"} aria-pressed={visible} className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition hover:bg-blue-50 hover:text-blue-700 focus-visible:outline-2 focus-visible:outline-blue-500">{visible ? <EyeOff size={17} /> : <Eye size={17} />}</button>;
}

function StatusField({ title, value, onChange, activeDescription, inactiveDescription }: { title: string; value: Status; onChange: (value: Status) => void; activeDescription: string; inactiveDescription: string }) {
  const active = value === "ACTIVE";
  return (
    <div>
      <p className="mb-2 text-sm font-semibold text-slate-700">{title}</p>
      <button type="button" role="switch" aria-checked={active} aria-label={title} onClick={() => onChange(active ? "INACTIVE" : "ACTIVE")} className={`flex min-h-[84px] w-full items-center justify-between gap-3 rounded-xl border p-3.5 text-left transition-all duration-200 focus-visible:outline-2 focus-visible:outline-blue-500 disabled:cursor-not-allowed ${active ? "border-emerald-200 bg-emerald-50/60 hover:border-emerald-400" : "border-slate-300 bg-slate-50 hover:border-slate-400"}`}>
        <div className="min-w-0">
          <span className={`flex items-center gap-2 text-sm font-medium ${active ? "text-emerald-700" : "text-slate-600"}`}><span className={`h-2 w-2 shrink-0 rounded-full ${active ? "bg-emerald-500" : "bg-slate-400"}`} />{active ? "Đang hoạt động" : "Đã vô hiệu hóa"}</span>
          <span className="mt-1 block text-xs leading-5 text-slate-500">{active ? activeDescription : inactiveDescription}</span>
        </div>
        <span aria-hidden="true" className={`relative h-6 w-11 shrink-0 rounded-full transition-colors duration-200 ${active ? "bg-emerald-600" : "bg-slate-300"}`}><span className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200 ${active ? "translate-x-5" : "translate-x-0"}`} /></span>
      </button>
    </div>
  );
}

// Toast độc lập: tự đóng sau 5 giây, không cần cài thêm thư viện.
const toastStyles = {
  success: { title: "Thành công", icon: Check, iconClass: "bg-emerald-50 text-emerald-600", ringClass: "text-emerald-500" },
  error: { title: "Thất bại", icon: CircleAlert, iconClass: "bg-red-50 text-red-600", ringClass: "text-red-500" },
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
      <style>{`
        @keyframes employee-toast-countdown {
          from { stroke-dashoffset: 0; }
          to { stroke-dashoffset: 100; }
        }
      `}</style>
      <div role={data.type === "error" ? "alert" : "status"} aria-atomic="true" className={`pointer-events-auto flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xl shadow-slate-900/10 transition-all duration-200 motion-reduce:transition-none ${visible ? "translate-x-0 opacity-100" : "translate-x-3 opacity-0"}`}>
        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${style.iconClass}`}><Icon size={21} strokeWidth={2} /></div>
        <div className="min-w-0 flex-1 py-0.5">
          <p className="text-sm font-semibold text-slate-900">{style.title}</p>
          <p className="mt-1 max-h-32 overflow-y-auto break-words text-sm leading-5 text-slate-600">{data.message}</p>
        </div>
        <button type="button" aria-label="Đóng thông báo" title="Đóng thông báo" onClick={() => onClose(data.id)} className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-50 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-blue-500">
          <svg viewBox="0 0 32 32" className={`pointer-events-none absolute inset-0 h-8 w-8 -rotate-90 ${style.ringClass}`} aria-hidden="true">
            <circle cx="16" cy="16" r="13" fill="none" stroke="currentColor" strokeWidth="2" opacity="0.15" />
            <circle cx="16" cy="16" r="13" pathLength="100" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeDasharray="100 100" style={{ animation: `employee-toast-countdown ${TOAST_DURATION}ms linear forwards` }} />
          </svg>
          <X size={15} />
        </button>
      </div>
    </div>, document.body,
  );
}
