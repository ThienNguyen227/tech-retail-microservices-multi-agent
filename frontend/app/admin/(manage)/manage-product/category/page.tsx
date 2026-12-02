"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import {
  ArrowLeft, CheckCircle2, ChevronRight, FolderOpen, Folders,
  Loader2, Pencil, Plus, RefreshCw, Search, Trash2,
  AlertCircle, AlertTriangle, X,
} from "lucide-react";
import { adminProductService } from "@/lib/axios/services/admin-services/product_service";

// ============================================================
// 1. TYPES
// ============================================================

type Category = {
  _id: string;
  id: string;
  name: string;
  slug: string;
  description: string;
};

type CategoryListResponse = {
  success: boolean;
  message: string;
  total: number;
  data: Category[];
};

type CategoryMutationResponse = {
  success: boolean;
  message: string;
  data: Category;
  deletedId?: string;
};

type CategoryForm = Pick<Category, "id" | "name" | "slug" | "description">;
type ModalState =
  | { mode: "create" }
  | { mode: "edit"; category: Category }
  | { mode: "delete"; category: Category };
type Toast = { type: "success" | "error"; message: string; createdAt: number };
type ListResult =
  | { key: string; data: CategoryListResponse; error?: never }
  | { key: string; data?: never; error: string };

// ============================================================
// 2. CONSTANTS & HELPERS
// ============================================================

const EMPTY_FORM: CategoryForm = { id: "", name: "", slug: "", description: "" };
const PROTECTED_SLUGS = new Set(["dien-thoai-di-dong", "may-tinh-xach-tay", "may-tinh-bang"]);
const NUMBER_FORMATTER = new Intl.NumberFormat("vi-VN");
const TOAST_DURATION_MS = 4500;
const INPUT_CLASS = "h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none transition-colors duration-200 placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500";
const BUTTON_CLASS = "category-ui-button inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:border-slate-300 hover:bg-slate-50 hover:shadow-sm focus-visible:outline-2 focus-visible:outline-blue-500 disabled:cursor-not-allowed disabled:opacity-50";
const PRIMARY_CLASS = "category-ui-button inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 hover:shadow-md hover:shadow-blue-600/20 focus-visible:outline-2 focus-visible:outline-blue-500 disabled:cursor-not-allowed disabled:opacity-50";
const DANGER_CLASS = "category-ui-button inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-red-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-red-700 hover:shadow-md hover:shadow-red-600/20 focus-visible:outline-2 focus-visible:outline-red-500 disabled:cursor-not-allowed disabled:opacity-50";

function makeSlug(value: string) {
  return value.toLowerCase().normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function getErrorMessage(error: unknown, fallback: string) {
  const err = error as {
    response?: { status?: number; data?: { message?: string | string[]; productCount?: number; brandCount?: number } };
    message?: string;
  } | null;
  const status = err?.response?.status;
  const data = err?.response?.data;
  const raw = data?.message;
  const message = Array.isArray(raw) ? raw.join(", ") : typeof raw === "string" ? raw : "";
  if (status === 409 && (typeof data?.productCount === "number" || typeof data?.brandCount === "number")) {
    return `${message || "Danh mục đang được sử dụng."} (${NUMBER_FORMATTER.format(data?.productCount ?? 0)} sản phẩm, ${NUMBER_FORMATTER.format(data?.brandCount ?? 0)} thương hiệu).`;
  }
  if (message) return message;
  if (status === 401) return "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.";
  if (status === 403) return "Bạn không có quyền thực hiện chức năng này.";
  if (status === 404) return "Không tìm thấy danh mục.";
  if (status === 409) return "Dữ liệu bị trùng hoặc danh mục đang được sử dụng.";
  if (status === 502 || status === 503 || status === 504 || err?.message === "Network Error") return "Không thể kết nối đến dịch vụ. Vui lòng thử lại.";
  return err?.message || fallback;
}

function validateForm(form: CategoryForm, mode: "create" | "edit") {
  if (mode === "create" && (!/^[1-9]\d*$/.test(form.id) || form.id.length > 30)) return "ID phải là chuỗi số nguyên dương, tối đa 30 ký tự.";
  if (!form.name || form.name.length > 200) return "Tên danh mục bắt buộc, tối đa 200 ký tự.";
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(form.slug) || form.slug.length > 200) return "Slug chỉ gồm chữ thường không dấu, số và dấu gạch ngang, tối đa 200 ký tự.";
  if (!form.description || form.description.length > 2000) return "Mô tả bắt buộc, tối đa 2.000 ký tự.";
  return "";
}

// ============================================================
// 3. SHARED COMPONENTS
// ============================================================

// Native dialog hỗ trợ focus trap, Escape và khôi phục focus.
function Modal({ title, description, busy, onClose, children, toast, onDismissToast }: {
  title: string; description: string; busy: boolean;
  onClose: () => void; children: ReactNode; toast: Toast | null; onDismissToast: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog?.showModal();
    return () => {
      dialog?.close();
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog ref={ref} aria-labelledby="category-modal-title" aria-describedby="category-modal-description"
      onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}
      className="category-ui-dialog fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-xl max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-900/45 backdrop:backdrop-blur-sm">
      <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-5">
        <div>
          <h2 id="category-modal-title" className="text-lg font-semibold">{title}</h2>
          <p id="category-modal-description" className="mt-1 text-sm text-slate-500">{description}</p>
        </div>
        <button type="button" onClick={onClose} disabled={busy} aria-label="Đóng modal" className="category-ui-button rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-blue-500 disabled:opacity-40"><X className="h-5 w-5" /></button>
      </div>
      {children}
      {toast && <ToastNotice toast={toast} onDismiss={onDismissToast} />}
    </dialog>
  );
}

function ToastNotice({ toast, onDismiss }: { toast: Toast; onDismiss: () => void }) {
  const progressRef = useRef<SVGCircleElement>(null);
  const isSuccess = toast.type === "success";

  // Vòng tròn chạy đúng một vòng, đồng bộ với thời gian tự đóng toast.
  // Nếu toast chuyển từ modal ra ngoài, tiếp tục từ thời điểm cũ.
  useEffect(() => {
    const circle = progressRef.current;
    if (!circle) return;

    const elapsed = Math.min(
      TOAST_DURATION_MS,
      Math.max(0, Date.now() - toast.createdAt),
    );
    const animation = circle.animate(
      [{ strokeDashoffset: 100 }, { strokeDashoffset: 0 }],
      { duration: TOAST_DURATION_MS, easing: "linear", fill: "both" },
    );
    animation.currentTime = elapsed;

    return () => animation.cancel();
  }, [toast]);

  return (
    <div role={toast.type === "error" ? "alert" : "status"} className={`category-ui-toast fixed right-4 top-5 z-[100] flex w-[calc(100%-2rem)] max-w-sm items-start gap-3 rounded-2xl border border-l-4 bg-white p-4 shadow-xl sm:right-6 ${toast.type === "success" ? "border-emerald-100 border-l-emerald-500" : "border-red-100 border-l-red-500"}`}>
      {toast.type === "success" ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" /> : <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />}
      <div className="min-w-0 flex-1"><p className="text-sm font-semibold text-slate-900">{toast.type === "success" ? "Thành công" : "Thất bại"}</p><p className="mt-1 break-words text-sm text-slate-600">{toast.message}</p></div>
      <button
        type="button"
        aria-label="Đóng thông báo"
        title="Đóng thông báo"
        onClick={onDismiss}
        className={`category-ui-button relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-blue-500 ${isSuccess ? "text-emerald-600 hover:bg-emerald-50" : "text-red-600 hover:bg-red-50"}`}
      >
        <svg aria-hidden="true" viewBox="0 0 36 36" fill="none" className="pointer-events-none absolute inset-0 h-full w-full">
          <circle cx="18" cy="18" r="15" stroke="currentColor" strokeWidth="2.5" opacity={0.15} />
          <circle
            ref={progressRef}
            cx="18"
            cy="18"
            r="15"
            pathLength={100}
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeDasharray="100"
            strokeDashoffset="100"
            transform="rotate(-90 18 18)"
          />
        </svg>
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

function Field({ label, required, children }: { label: string; required?: boolean; children: ReactNode }) {
  return <label className="block space-y-1.5"><span className="block text-sm font-medium text-slate-700">{label}{required && <span className="ml-1 text-red-500">*</span>}</span>{children}</label>;
}

// ============================================================
// 4. MAIN PAGE
// ============================================================

export default function ManageCategoryPage() {
  // 4.1. STATE
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [result, setResult] = useState<ListResult | null>(null);
  const [modal, setModal] = useState<ModalState | null>(null);
  const [form, setForm] = useState<CategoryForm>({ ...EMPTY_FORM });
  const [slugEdited, setSlugEdited] = useState(false);
  const [busy, setBusy] = useState(false);
  const [modalError, setModalError] = useState("");
  const [toast, setToast] = useState<Toast | null>(null);
  const busyRef = useRef(false);
  const requestKey = JSON.stringify([search, reloadKey]);
  const currentResult = result?.key === requestKey ? result : null;
  const loading = currentResult === null;
  const listError = currentResult?.error ?? "";
  const response = currentResult?.data;
  const categories = response?.data ?? [];
  const total = response?.total ?? 0;
  const protectedSlug = modal?.mode === "edit" && PROTECTED_SLUGS.has(modal.category.slug);

  // 4.2. FETCH CATEGORY LIST
  useEffect(() => {
    let ignore = false;
    async function fetchCategories() {
      try {
        const data: CategoryListResponse = await adminProductService.getCategoryList(search || undefined);
        if (data?.success !== true || !Array.isArray(data.data) || !Number.isSafeInteger(data.total) || data.total < 0) {
          throw new Error(data?.success === false ? data.message || "Không thể tải danh mục." : "Dữ liệu danh mục trả về không hợp lệ.");
        }
        if (!ignore) setResult({ key: requestKey, data });
      } catch (error) {
        if (!ignore) setResult({ key: requestKey, error: getErrorMessage(error, "Không thể tải danh sách danh mục.") });
      }
    }
    void fetchCategories();
    return () => { ignore = true; };
  }, [search, requestKey]);

  // 4.3. TOAST AUTO DISMISS
  useEffect(() => {
    if (!toast) return;
    const remaining = Math.max(0, TOAST_DURATION_MS - (Date.now() - toast.createdAt));
    const timer = window.setTimeout(() => {
      setToast((current) => current === toast ? null : current);
    }, remaining);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // 4.4. HANDLERS
  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSearch(searchInput.trim());
    setReloadKey((previous) => previous + 1);
  }

  function handleResetSearch() {
    setSearchInput("");
    setSearch("");
    setReloadKey((previous) => previous + 1);
  }

  function openCreate() {
    if (busyRef.current) return;
    setForm({ ...EMPTY_FORM });
    setSlugEdited(false);
    setModalError("");
    setToast(null);
    setModal({ mode: "create" });
  }

  function openEdit(category: Category) {
    if (busyRef.current) return;
    setForm({ id: category.id, name: category.name, slug: category.slug, description: category.description });
    setSlugEdited(true);
    setModalError("");
    setToast(null);
    setModal({ mode: "edit", category });
  }

  function openDelete(category: Category) {
    if (busyRef.current) return;
    setModalError("");
    setToast(null);
    setModal({ mode: "delete", category });
  }

  function closeModal() {
    if (busyRef.current) return;
    setModal(null);
    setModalError("");
  }

  function updateForm(field: keyof CategoryForm, value: string) {
    if (busyRef.current) return;
    setModalError("");
    if (field === "slug") setSlugEdited(true);
    setForm((previous) => ({ ...previous, [field]: value,
      ...(field === "name" && modal?.mode === "create" && !slugEdited ? { slug: makeSlug(value).slice(0, 200).replace(/-+$/, "") } : {}),
    }));
  }

  // 4.5. CREATE / UPDATE CATEGORY
  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!modal || modal.mode === "delete" || busyRef.current) return;
    const payload = { id: form.id.trim(), name: form.name.trim(), slug: form.slug.trim(), description: form.description.trim() };
    const validationError = validateForm(payload, modal.mode);
    if (validationError) { setModalError(validationError); return; }

    const changes: Partial<Omit<CategoryForm, "id">> = {};
    if (modal.mode === "edit") {
      if (payload.name !== modal.category.name) changes.name = payload.name;
      if (!protectedSlug && payload.slug !== modal.category.slug) changes.slug = payload.slug;
      if (payload.description !== modal.category.description) changes.description = payload.description;
      if (!Object.keys(changes).length) { setModalError("Bạn chưa thay đổi thông tin nào."); return; }
    }

    busyRef.current = true;
    setBusy(true);
    setModalError("");
    setToast(null);
    try {
      const data: CategoryMutationResponse = modal.mode === "create"
        ? await adminProductService.createCategory(payload)
        : await adminProductService.updateCategory(modal.category.id, changes);
      if (data?.success !== true) throw new Error(data?.message || "Không thể lưu danh mục.");
      // Backend báo thành công: không gửi lại mutation kể cả response thiếu data.
      setModal(null);
      setToast({ type: "success", createdAt: Date.now(), message: data.message || (modal.mode === "create" ? "Thêm danh mục thành công." : "Cập nhật danh mục thành công.") });
      if (modal.mode === "create") { setSearch(""); setSearchInput(""); }
      setReloadKey((previous) => previous + 1);
    } catch (error) {
      const message = getErrorMessage(error, "Không thể lưu danh mục.");
      setModalError(message);
      setToast({ type: "error", createdAt: Date.now(), message });
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  // 4.6. DELETE CATEGORY
  async function handleDelete(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (modal?.mode !== "delete" || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setModalError("");
    setToast(null);
    try {
      const data: CategoryMutationResponse = await adminProductService.deleteCategory(modal.category.id);
      if (data?.success !== true) throw new Error(data?.message || "Không thể xóa danh mục.");
      setModal(null);
      setToast({ type: "success", createdAt: Date.now(), message: data.message || "Xóa danh mục thành công." });
      setReloadKey((previous) => previous + 1);
    } catch (error) {
      const message = getErrorMessage(error, "Không thể xóa danh mục.");
      setModalError(message);
      setToast({ type: "error", createdAt: Date.now(), message });
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  // ============================================================
  // 5. PAGE UI
  // ============================================================
  return (
    <div className="min-h-screen bg-slate-50 p-4 md:p-6">
      <div className="category-ui-enter mx-auto max-w-[1800px] space-y-5">
        {/* 5.1. BREADCRUMB & HEADER */}
        <nav aria-label="Điều hướng" className="flex flex-wrap items-center gap-2 text-sm text-slate-500">
          <Link href="/admin/manage-product" className="group inline-flex items-center gap-1.5 transition-colors hover:text-blue-600 focus-visible:outline-2 focus-visible:outline-blue-500"><ArrowLeft className="h-4 w-4 motion-safe:transition-transform motion-safe:group-hover:-translate-x-0.5" />Quản lý sản phẩm</Link>
          <ChevronRight className="h-4 w-4 text-slate-300" />
          <span aria-current="page" className="font-medium text-slate-800">Danh mục</span>
        </nav>
        <header className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white px-5 py-5 shadow-sm sm:flex-row sm:items-center sm:justify-between md:px-6">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Quản lý danh mục sản phẩm</h1>
            <p className="mt-1 text-sm text-slate-500">Tổ chức và quản lý các nhóm sản phẩm trong hệ thống.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={loading || busy} onClick={() => setReloadKey((previous) => previous + 1)} className={BUTTON_CLASS}><RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />Làm mới</button>
            <button type="button" onClick={openCreate} disabled={busy} className={`${PRIMARY_CLASS} group`}><Plus className="h-4 w-4 motion-safe:transition-transform motion-safe:group-hover:rotate-90" />Thêm danh mục</button>
          </div>
        </header>

        {/* 5.2. STATISTICS: chỉ giữ một box tổng số */}
        <div className="group flex w-full max-w-xs items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition-shadow hover:shadow-md">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 motion-safe:transition-transform motion-safe:group-hover:scale-105"><Folders className="h-6 w-6" /></div>
          <div><p className="text-sm font-medium text-slate-500">{search ? "Danh mục phù hợp" : "Tổng danh mục"}</p><p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">{response ? NUMBER_FORMATTER.format(total) : "—"}</p></div>
        </div>

        {/* 5.3. CATEGORY LIST */}
        <section aria-labelledby="category-list-heading" className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col gap-4 border-b border-slate-200 p-5 lg:flex-row lg:items-center lg:justify-between">
            <div><h2 id="category-list-heading" className="text-lg font-semibold text-slate-900">Danh sách danh mục</h2><p className="mt-1 text-sm text-slate-500">Tìm kiếm theo tên, ID, slug hoặc mô tả.</p></div>
            <form onSubmit={handleSearch} className="flex flex-wrap items-center gap-2">
              <div className="group relative min-w-[180px] flex-1 lg:w-72"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 transition-colors group-focus-within:text-blue-600" /><input type="search" aria-label="Tìm kiếm danh mục" value={searchInput} maxLength={200} onChange={(event) => setSearchInput(event.target.value)} placeholder="Tìm kiếm danh mục..." className={`${INPUT_CLASS.replace("h-11 ", "h-10 ")} pl-9`} /></div>
              <button type="submit" className={PRIMARY_CLASS}>Tìm kiếm</button>
              {(search || searchInput) && <button type="button" onClick={handleResetSearch} className={BUTTON_CLASS}>Đặt lại</button>}
            </form>
          </div>
          {search && <div className="border-b border-slate-100 px-5 py-3 text-sm text-slate-500">Kết quả cho: <span className="font-medium text-slate-800 break-words">{search}</span></div>}
          {loading ? (
            <div role="status" className="flex min-h-[280px] flex-col items-center justify-center gap-3 p-5 text-sm text-slate-500"><Loader2 className="h-8 w-8 animate-spin text-blue-600" />Đang tải danh sách danh mục...</div>
          ) : listError ? (
            <div role="alert" className="flex min-h-[280px] flex-col items-center justify-center gap-3 p-5 text-center"><AlertCircle className="h-10 w-10 text-red-500" /><h3 className="font-semibold text-slate-900">Không thể tải dữ liệu</h3><p className="max-w-lg text-sm text-slate-600">{listError}</p><button type="button" onClick={() => setReloadKey((previous) => previous + 1)} className={BUTTON_CLASS}>Thử lại</button></div>
          ) : categories.length === 0 ? (
            <div className="flex min-h-[280px] flex-col items-center justify-center gap-3 p-5 text-center"><FolderOpen className="h-12 w-12 text-slate-300" /><h3 className="font-semibold text-slate-900">Không tìm thấy danh mục</h3><p className="text-sm text-slate-500">{search ? "Không có danh mục phù hợp với từ khóa." : "Chưa có danh mục trong hệ thống."}</p><button type="button" onClick={search ? handleResetSearch : openCreate} className={BUTTON_CLASS}>{search ? "Xóa tìm kiếm" : "Thêm danh mục"}</button></div>
          ) : (
            <div className="category-ui-scroll max-h-[65vh] overflow-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="sticky top-0 z-10 bg-blue-100 text-sm font-bold uppercase tracking-wide text-blue-950">
                  <tr className="[&>th]:border-b-2 [&>th]:border-blue-200">
                    <th scope="col" className="w-16 px-5 py-4">STT</th>
                    <th scope="col" className="min-w-[220px] whitespace-nowrap px-5 py-4">Tên danh mục</th>
                    <th scope="col" className="px-5 py-4">Slug</th>
                    <th scope="col" className="min-w-[200px] px-5 py-4">Mô tả</th>
                    <th scope="col" className="w-32 whitespace-nowrap px-5 py-4 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="category-ui-enter divide-y divide-slate-100">
                  {categories.map((category, index) => (
                    <tr key={category.id} className="group transition-colors duration-200 hover:bg-blue-50/50 focus-within:bg-blue-50/50">
                      <td className="px-5 py-4 tabular-nums text-slate-500">{index + 1}</td>
                      <td className="px-5 py-4"><div className="flex items-center gap-3"><div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 transition-colors group-hover:bg-blue-100 motion-safe:transition-transform motion-safe:group-hover:scale-105"><FolderOpen className="h-5 w-5" /></div><span className="break-words font-medium text-slate-900">{category.name}</span></div></td>
                      <td className="px-5 py-4"><span className="inline-block break-all rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-slate-600">{category.slug}</span></td>
                      <td className="max-w-sm whitespace-pre-wrap break-words px-5 py-4 leading-6 text-slate-600">{category.description || "—"}</td>
                      <td className="px-5 py-4"><div className="flex justify-end gap-2">
                        <button type="button" aria-label={`Chỉnh sửa ${category.name}`} title="Chỉnh sửa" onClick={() => openEdit(category)} className="category-ui-button category-ui-action flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 hover:border-blue-200 hover:bg-blue-50 hover:text-blue-600 hover:shadow-sm focus-visible:outline-2 focus-visible:outline-blue-500"><Pencil className="h-4 w-4" /></button>
                        <button type="button" aria-label={`Xóa ${category.name}`} title="Xóa" onClick={() => openDelete(category)} className="category-ui-button category-ui-action flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600 hover:shadow-sm focus-visible:outline-2 focus-visible:outline-red-500"><Trash2 className="h-4 w-4" /></button>
                      </div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {response && <div className="border-t border-slate-200 px-5 py-4 text-sm text-slate-500">Hiển thị <span className="font-semibold text-slate-800">{NUMBER_FORMATTER.format(categories.length)}</span> danh mục</div>}
        </section>
      </div>

      {/* 5.4. CREATE / EDIT MODAL */}
      {modal && modal.mode !== "delete" && (
        <Modal key={modal.mode} title={modal.mode === "create" ? "Thêm danh mục" : "Chỉnh sửa danh mục"} description={modal.mode === "create" ? "Nhập thông tin danh mục sản phẩm mới." : "Cập nhật thông tin của danh mục đã chọn."} busy={busy} onClose={closeModal} toast={toast} onDismissToast={() => setToast(null)}>
          <form onSubmit={handleSave}>
            <div className="space-y-4 px-6 py-5">
              <Field label="ID danh mục" required><input value={form.id} onChange={(event) => updateForm("id", event.target.value)} disabled={busy || modal.mode === "edit"} inputMode="numeric" maxLength={30} required placeholder="Ví dụ: 4" className={INPUT_CLASS} /><span className="block text-xs text-slate-500">ID là chuỗi số duy nhất và không thể thay đổi sau khi tạo.</span></Field>
              <Field label="Tên danh mục" required><input value={form.name} onChange={(event) => updateForm("name", event.target.value)} disabled={busy} maxLength={200} required placeholder="Ví dụ: Đồng hồ thông minh" className={INPUT_CLASS} /></Field>
              <Field label="Slug" required><input value={form.slug} onChange={(event) => updateForm("slug", event.target.value)} disabled={busy || protectedSlug} maxLength={200} required placeholder="dong-ho-thong-minh" className={INPUT_CLASS} /><span className="block text-xs text-slate-500">{protectedSlug ? "Slug danh mục hệ thống được bảo vệ và không thể chỉnh sửa." : "Chữ thường không dấu, số và dấu gạch ngang."}</span></Field>
              <Field label="Mô tả" required><textarea value={form.description} onChange={(event) => updateForm("description", event.target.value)} disabled={busy} rows={4} maxLength={2000} required placeholder="Mô tả ngắn về danh mục sản phẩm..." className={`${INPUT_CLASS.replace("h-11 ", "")} min-h-24 resize-y py-3`} /><span className="block text-right text-xs tabular-nums text-slate-400">{form.description.length}/2000</span></Field>
              {modalError && <div role="alert" className="flex items-start gap-2 rounded-lg border border-red-100 bg-red-50 p-3 text-sm text-red-700"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{modalError}</div>}
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-6 py-4"><button type="button" onClick={closeModal} disabled={busy} className={BUTTON_CLASS}>Hủy bỏ</button><button type="submit" disabled={busy} className={PRIMARY_CLASS}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}{busy ? "Đang lưu..." : modal.mode === "create" ? "Thêm danh mục" : "Lưu thay đổi"}</button></div>
          </form>
        </Modal>
      )}

      {/* 5.5. DELETE CONFIRMATION MODAL */}
      {modal?.mode === "delete" && (
        <Modal key="delete" title="Xóa danh mục" description="Xác nhận trước khi thực hiện thao tác xóa." busy={busy} onClose={closeModal} toast={toast} onDismissToast={() => setToast(null)}>
          <form onSubmit={handleDelete}>
            <div className="space-y-4 px-6 py-5">
              <div className="flex items-start gap-3"><div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-600"><AlertTriangle className="h-5 w-5" /></div><div><p className="text-sm text-slate-700">Bạn có chắc chắn muốn xóa danh mục <strong className="text-slate-900">{modal.category.name}</strong>?</p><p className="mt-1 text-xs text-slate-500">ID: {modal.category.id} · {modal.category.slug}</p></div></div>
              <div className="rounded-lg border border-amber-100 bg-amber-50 p-3 text-sm leading-6 text-amber-800">Không thể hoàn tác sau khi xóa. Backend sẽ từ chối nếu danh mục còn liên kết với sản phẩm hoặc thương hiệu.</div>
              {modalError && <div role="alert" className="flex items-start gap-2 rounded-lg border border-red-100 bg-red-50 p-3 text-sm text-red-700"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{modalError}</div>}
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-6 py-4"><button type="button" autoFocus onClick={closeModal} disabled={busy} className={BUTTON_CLASS}>Quay lại</button><button type="submit" disabled={busy} className={DANGER_CLASS}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}{busy ? "Đang xóa..." : "Xác nhận xóa"}</button></div>
          </form>
        </Modal>
      )}

      {/* Hiệu ứng cục bộ, không cần thêm thư viện animation. */}
      <style>{`
        .category-ui-button {
          cursor: pointer;
          transition: background-color 180ms ease, color 180ms ease,
            border-color 180ms ease, box-shadow 180ms ease, transform 160ms ease;
        }
        .category-ui-button:disabled { cursor: not-allowed; }
        .category-ui-button:not(:disabled):hover { transform: translateY(-1px); }
        .category-ui-button:not(:disabled):active { transform: scale(0.96); }
        .category-ui-action svg { transition: transform 180ms ease; }
        .category-ui-action:hover svg { transform: scale(1.12); }
        .category-ui-enter { animation: category-ui-enter 260ms ease-out; }
        .category-ui-dialog[open] { animation: category-ui-modal-in 220ms ease-out; }
        .category-ui-dialog[open]::backdrop { animation: category-ui-backdrop-in 180ms ease-out; }
        .category-ui-toast { animation: category-ui-toast-in 240ms ease-out; }
        .category-ui-scroll { scrollbar-width: thin; scrollbar-color: #cbd5e1 #f8fafc; }
        @keyframes category-ui-enter {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes category-ui-modal-in {
          from { opacity: 0; transform: translateY(12px) scale(0.98); }
          to { opacity: 1; transform: none; }
        }
        @keyframes category-ui-backdrop-in {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes category-ui-toast-in {
          from { opacity: 0; transform: translateX(18px); }
          to { opacity: 1; transform: none; }
        }
        @media (prefers-reduced-motion: reduce) {
          .category-ui-button, .category-ui-action svg { transition: none; }
          .category-ui-button:not(:disabled):hover,
          .category-ui-button:not(:disabled):active,
          .category-ui-action:hover svg { transform: none; }
          .category-ui-enter, .category-ui-dialog[open],
          .category-ui-dialog[open]::backdrop, .category-ui-toast { animation: none; }
        }
      `}</style>

      {/* 5.6. TOAST: top-right. Lỗi mutation cũng hiển thị trong modal. */}
      {toast && !modal && <ToastNotice toast={toast} onDismiss={() => setToast(null)} />}
    </div>
  );
}
