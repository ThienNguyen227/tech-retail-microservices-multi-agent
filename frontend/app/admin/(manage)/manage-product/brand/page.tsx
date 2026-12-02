"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { ChangeEvent, DragEvent, FormEvent, ReactNode } from "react";
import {
  ArrowLeft, CheckCircle2, ChevronRight, ImageOff, Tags, Tag, Check,
  Loader2, Pencil, Plus, RefreshCw, Search, Trash2,
  AlertCircle, AlertTriangle, X, UploadCloud, ImagePlus,
} from "lucide-react";
import { adminProductService } from "@/lib/axios/services/admin-services/product_service";

// ============================================================
// 1. TYPES
// ============================================================

type Brand = {
  _id: string;
  id: string;
  name: string;
  slug: string;
  image: string;
  categoryId: string[];
  categories: { id: string; name: string | null; slug: string | null }[];
};

type CategoryOption = { id: string; name: string; slug: string };
type CategoryResult =
  | { key: number; data: CategoryOption[]; error?: never }
  | { key: number; data?: never; error: string };

type BrandListResponse = {
  success: boolean;
  message: string;
  total: number;
  data: Brand[];
};

type BrandMutationResponse = {
  success: boolean;
  message: string;
  data: Brand;
  deletedId?: string;
};

type BrandForm = Pick<Brand, "id" | "name" | "slug" | "image" | "categoryId">;
type PendingImage = { file: File; previewUrl: string; uploadedPath?: string };
type BrandImageUploadResponse = {
  success: boolean;
  message?: string;
  data?: { image?: string };
};
type ModalState =
  | { mode: "create" }
  | { mode: "edit"; brand: Brand }
  | { mode: "delete"; brand: Brand };
type Toast = { type: "success" | "error"; message: string; createdAt: number };
type ListResult =
  | { key: string; data: BrandListResponse; error?: never }
  | { key: string; data?: never; error: string };

// ============================================================
// 2. CONSTANTS & HELPERS
// ============================================================

const EMPTY_FORM: BrandForm = { id: "", name: "", slug: "", image: "", categoryId: [] };
// File trong public/brand được truy cập qua /brand, không có tiền tố /public.
const BRAND_IMAGE_BASE = (process.env.NEXT_PUBLIC_BRAND_IMAGE_BASE_URL || "/brand").replace(/\/+$/, "");
// Ảnh upload được NGINX phục vụ qua /uploads/brand/, khác origin Next.js.
const BRAND_UPLOAD_ORIGIN = (process.env.NEXT_PUBLIC_BRAND_UPLOAD_ORIGIN || "http://localhost").replace(/\/+$/, "");
const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const NUMBER_FORMATTER = new Intl.NumberFormat("vi-VN");
const TOAST_DURATION_MS = 4500;
const INPUT_CLASS = "h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none transition-colors duration-200 placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500";
const BUTTON_CLASS = "brand-ui-button inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:border-slate-300 hover:bg-slate-50 hover:shadow-sm focus-visible:outline-2 focus-visible:outline-blue-500 disabled:cursor-not-allowed disabled:opacity-50";
const PRIMARY_CLASS = "brand-ui-button inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 hover:shadow-md hover:shadow-blue-600/20 focus-visible:outline-2 focus-visible:outline-blue-500 disabled:cursor-not-allowed disabled:opacity-50";
const DANGER_CLASS = "brand-ui-button inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-red-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-red-700 hover:shadow-md hover:shadow-red-600/20 focus-visible:outline-2 focus-visible:outline-red-500 disabled:cursor-not-allowed disabled:opacity-50";

function makeSlug(value: string) {
  return value.toLowerCase().normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function getErrorMessage(error: unknown, fallback: string) {
  const err = error as {
    response?: { status?: number; data?: { message?: string | string[]; productCount?: number; invalidCategoryIds?: string[]; removedCategoryIds?: string[] } };
    message?: string;
  } | null;
  const status = err?.response?.status;
  const data = err?.response?.data;
  const raw = data?.message;
  const message = Array.isArray(raw) ? raw.join(", ") : typeof raw === "string" ? raw : "";
  if (status === 409 && typeof data?.productCount === "number") {
    return `${message || "Thương hiệu đang được sử dụng."} (${NUMBER_FORMATTER.format(data.productCount)} sản phẩm).`;
  }
  if (Array.isArray(data?.invalidCategoryIds) && data.invalidCategoryIds.length) {
    return `${message || "Danh mục không tồn tại."} ID: ${data.invalidCategoryIds.join(", ")}.`;
  }
  if (status === 413) return "Ảnh vượt quá giới hạn dung lượng cho phép (5 MB).";
  if (message) return message;
  if (status === 401) return "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.";
  if (status === 403) return "Bạn không có quyền thực hiện chức năng này.";
  if (status === 404) return "Không tìm thấy thương hiệu.";
  if (status === 409) return "Dữ liệu bị trùng hoặc thương hiệu đang được sử dụng.";
  if (status === 502 || status === 503 || status === 504 || err?.message === "Network Error") return "Không thể kết nối đến dịch vụ. Vui lòng thử lại.";
  return err?.message || fallback;
}

function validateForm(form: BrandForm, mode: "create" | "edit", hasPendingImage: boolean) {
  if (mode === "create" && (!/^[1-9]\d*$/.test(form.id) || form.id.length > 30)) return "ID phải là chuỗi số nguyên dương, tối đa 30 ký tự.";
  if (!form.name || form.name.length > 200) return "Tên thương hiệu bắt buộc, tối đa 200 ký tự.";
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(form.slug) || form.slug.length > 200) return "Slug chỉ gồm chữ thường không dấu, số và dấu gạch ngang, tối đa 200 ký tự.";
  if (!hasPendingImage && (!form.image || form.image.length > 1000)) return "Vui lòng chọn hình ảnh thương hiệu.";
  if (!form.categoryId.length) return "Vui lòng chọn ít nhất một danh mục.";
  if (new Set(form.categoryId).size !== form.categoryId.length || form.categoryId.some((id) => !/^[1-9]\d*$/.test(id) || id.length > 30)) return "Danh mục không hợp lệ.";
  return "";
}

// ============================================================
// 3. SHARED COMPONENTS
// ============================================================

function getBrandImageSrc(image: string) {
  const value = image.trim();
  if (!value) return "";
  if (value.startsWith("/uploads/brand/")) return `${BRAND_UPLOAD_ORIGIN}${value}`;
  if (/^https?:\/\//i.test(value) || (value.startsWith("/") && !value.startsWith("//"))) return value;
  if (value.includes(":") || value.split("/").some((part) => part === "..")) return "";
  return `${BRAND_IMAGE_BASE}/${value.split("/").map(encodeURIComponent).join("/")}`;
}

function BrandLogo({ image, name, large = false, previewSrc }: { image: string; name: string; large?: boolean; previewSrc?: string }) {
  const src = previewSrc || getBrandImageSrc(image || "");
  const [failedSrc, setFailedSrc] = useState("");
  return (
    <div className={`flex shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white p-2 ${large ? "h-20 w-28" : "h-12 w-20"}`}>
      {!src || failedSrc === src ? (
        <ImageOff aria-label="Không có hình ảnh" className="h-5 w-5 text-slate-300" />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={`Logo ${name || "thương hiệu"}`} loading="lazy" decoding="async" onError={() => setFailedSrc(src)} className="h-full w-full object-contain" />
      )}
    </div>
  );
}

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
    <dialog ref={ref} aria-labelledby="brand-modal-title" aria-describedby="brand-modal-description"
      onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}
      className="brand-ui-dialog fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-2xl max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-900/45 backdrop:backdrop-blur-sm">
      <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-5">
        <div>
          <h2 id="brand-modal-title" className="text-lg font-semibold">{title}</h2>
          <p id="brand-modal-description" className="mt-1 text-sm text-slate-500">{description}</p>
        </div>
        <button type="button" onClick={onClose} disabled={busy} aria-label="Đóng modal" className="brand-ui-button rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-blue-500 disabled:opacity-40"><X className="h-5 w-5" /></button>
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
    <div role={toast.type === "error" ? "alert" : "status"} className={`brand-ui-toast fixed right-4 top-5 z-[100] flex w-[calc(100%-2rem)] max-w-sm items-start gap-3 rounded-2xl border border-l-4 bg-white p-4 shadow-xl sm:right-6 ${toast.type === "success" ? "border-emerald-100 border-l-emerald-500" : "border-red-100 border-l-red-500"}`}>
      {toast.type === "success" ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" /> : <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />}
      <div className="min-w-0 flex-1"><p className="text-sm font-semibold text-slate-900">{toast.type === "success" ? "Thành công" : "Thất bại"}</p><p className="mt-1 break-words text-sm text-slate-600">{toast.message}</p></div>
      <button
        type="button"
        aria-label="Đóng thông báo"
        title="Đóng thông báo"
        onClick={onDismiss}
        className={`brand-ui-button relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-blue-500 ${isSuccess ? "text-emerald-600 hover:bg-emerald-50" : "text-red-600 hover:bg-red-50"}`}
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

export default function ManageBrandPage() {
  // 4.1. STATE
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [categoryInput, setCategoryInput] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [categoryReload, setCategoryReload] = useState(0);
  const [categoryResult, setCategoryResult] = useState<CategoryResult | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [result, setResult] = useState<ListResult | null>(null);
  const [modal, setModal] = useState<ModalState | null>(null);
  const [form, setForm] = useState<BrandForm>({ ...EMPTY_FORM });
  const [slugEdited, setSlugEdited] = useState(false);
  const [pendingImage, setPendingImage] = useState<PendingImage | null>(null);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewUrl = pendingImage?.previewUrl;

  // Giải phóng URL xem trước khi đổi ảnh, đóng modal hoặc rời trang.
  useEffect(() => {
    if (!previewUrl) return;
    return () => URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);
  const [busy, setBusy] = useState(false);
  const [modalError, setModalError] = useState("");
  const [toast, setToast] = useState<Toast | null>(null);
  const busyRef = useRef(false);
  const requestKey = JSON.stringify([search, categoryFilter, reloadKey]);
  const currentResult = result?.key === requestKey ? result : null;
  const loading = currentResult === null;
  const listError = currentResult?.error ?? "";
  const response = currentResult?.data;
  const brands = response?.data ?? [];
  const total = response?.total ?? 0;
  const currentCategories = categoryResult?.key === categoryReload ? categoryResult : null;
  const categoryLoading = currentCategories === null;
  const categoryError = currentCategories?.error ?? "";
  const categoryOptions = currentCategories?.data ?? [];
  const categoryNames = new Map(categoryOptions.map((item) => [item.id, item.name]));
  const hasFilters = Boolean(search || categoryFilter);

  // Lấy danh mục độc lập để bộ lọc và modal có đầy đủ lựa chọn.
  useEffect(() => {
    let ignore = false;
    async function fetchCategoryOptions() {
      try {
        const data: { success: boolean; message: string; data: CategoryOption[] } = await adminProductService.getCategoryList();
        if (data?.success !== true || !Array.isArray(data.data)) throw new Error(data?.message || "Dữ liệu danh mục không hợp lệ.");
        if (!ignore) setCategoryResult({ key: categoryReload, data: data.data });
      } catch (error) {
        if (!ignore) setCategoryResult({ key: categoryReload, error: getErrorMessage(error, "Không thể tải danh sách danh mục.") });
      }
    }
    void fetchCategoryOptions();
    return () => { ignore = true; };
  }, [categoryReload]);

  // 4.2. FETCH BRAND LIST
  useEffect(() => {
    let ignore = false;
    async function fetchBrands() {
      try {
        const data: BrandListResponse = await adminProductService.getBrandList(search || undefined, categoryFilter || undefined);
        if (data?.success !== true || !Array.isArray(data.data) || !Number.isSafeInteger(data.total) || data.total < 0) {
          throw new Error(data?.success === false ? data.message || "Không thể tải thương hiệu." : "Dữ liệu thương hiệu trả về không hợp lệ.");
        }
        if (!ignore) setResult({ key: requestKey, data });
      } catch (error) {
        if (!ignore) setResult({ key: requestKey, error: getErrorMessage(error, "Không thể tải danh sách thương hiệu.") });
      }
    }
    void fetchBrands();
    return () => { ignore = true; };
  }, [search, categoryFilter, requestKey]);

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
    setCategoryFilter(categoryInput);
    setReloadKey((previous) => previous + 1);
  }

  function handleResetSearch() {
    setSearchInput("");
    setSearch("");
    setCategoryInput("");
    setCategoryFilter("");
    setReloadKey((previous) => previous + 1);
  }

  // 4.4.1. IMAGE SELECTION
  function resetImageSelection() {
    setPendingImage(null);
    setDragging(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function selectImage(file?: File) {
    if (!file || busyRef.current) return;
    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      setModalError("Chỉ hỗ trợ ảnh PNG, JPG, JPEG và WebP.");
      return;
    }
    if (file.size === 0 || file.size > MAX_IMAGE_SIZE) {
      setModalError("Ảnh phải có dung lượng lớn hơn 0 và không vượt quá 5 MB.");
      return;
    }
    setModalError("");
    setPendingImage({ file, previewUrl: URL.createObjectURL(file) });
  }

  function handleImageChange(event: ChangeEvent<HTMLInputElement>) {
    selectImage(event.target.files?.[0]);
    // Cho phép chọn lại cùng một file.
    event.target.value = "";
  }

  function handleImageDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    if (busyRef.current) return;
    if (event.dataTransfer.files.length !== 1) {
      setModalError("Vui lòng chọn đúng một hình ảnh.");
      return;
    }
    selectImage(event.dataTransfer.files[0]);
  }

  function openCreate() {
    if (busyRef.current) return;
    resetImageSelection();
    setForm({ ...EMPTY_FORM });
    setSlugEdited(false);
    setModalError("");
    setToast(null);
    setModal({ mode: "create" });
  }

  function openEdit(brand: Brand) {
    if (busyRef.current) return;
    resetImageSelection();
    setForm({ id: brand.id, name: brand.name, slug: brand.slug, image: brand.image, categoryId: [...brand.categoryId] });
    setSlugEdited(true);
    setModalError("");
    setToast(null);
    setModal({ mode: "edit", brand });
  }

  function openDelete(brand: Brand) {
    if (busyRef.current) return;
    setModalError("");
    setToast(null);
    setModal({ mode: "delete", brand });
  }

  function closeModal() {
    if (busyRef.current) return;
    resetImageSelection();
    setModal(null);
    setModalError("");
  }

  function updateForm(field: Exclude<keyof BrandForm, "categoryId">, value: string) {
    if (busyRef.current) return;
    setModalError("");
    if (field === "slug") setSlugEdited(true);
    setForm((previous) => ({ ...previous, [field]: value,
      ...(field === "name" && modal?.mode === "create" && !slugEdited ? { slug: makeSlug(value).slice(0, 200).replace(/-+$/, "") } : {}),
    }));
  }

  function toggleCategory(id: string) {
    if (busyRef.current) return;
    setModalError("");
    setForm((previous) => ({ ...previous, categoryId: previous.categoryId.includes(id)
      ? previous.categoryId.filter((value) => value !== id)
      : [...previous.categoryId, id] }));
  }

  // 4.5. CREATE / UPDATE BRAND
  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!modal || modal.mode === "delete" || busyRef.current) return;
    const payload = { id: form.id.trim(), name: form.name.trim(), slug: form.slug.trim(), image: form.image.trim(), categoryId: [...form.categoryId] };
    if (categoryLoading || categoryError) { setModalError("Cần tải danh sách danh mục trước khi lưu."); return; }
    const validationError = validateForm(payload, modal.mode, Boolean(pendingImage));
    if (validationError) { setModalError(validationError); return; }
    if (payload.categoryId.some((id) => !categoryNames.has(id))) { setModalError("Vui lòng bỏ chọn danh mục không còn tồn tại."); return; }

    const changes: Partial<Omit<BrandForm, "id">> = {};
    if (modal.mode === "edit") {
      if (payload.name !== modal.brand.name) changes.name = payload.name;
      if (payload.slug !== modal.brand.slug) changes.slug = payload.slug;
      if (payload.image !== modal.brand.image) changes.image = payload.image;
      if (payload.categoryId.length !== modal.brand.categoryId.length || payload.categoryId.some((id) => !modal.brand.categoryId.includes(id))) changes.categoryId = payload.categoryId;
      if (!Object.keys(changes).length && !pendingImage) { setModalError("Bạn chưa thay đổi thông tin nào."); return; }
    }

    busyRef.current = true;
    setBusy(true);
    setModalError("");
    setToast(null);
    try {
      // Upload trước, chỉ gọi CRUD nếu upload thành công.
      if (pendingImage) {
        let imagePath = pendingImage.uploadedPath;
        if (!imagePath) {
          setUploading(true);
          const uploaded: BrandImageUploadResponse = await adminProductService.uploadBrandImage(
            pendingImage.file,
            modal.mode === "create" ? "create" : "update",
          );
          const path = uploaded?.data?.image;
          if (uploaded?.success !== true || typeof path !== "string" || !path.trim() || path.length > 1000) {
            throw new Error(uploaded?.message || "Không thể tải hình ảnh thương hiệu lên.");
          }
          imagePath = path;
          // Nếu CRUD thất bại, lần thử lại dùng ảnh đã upload thay vì upload trùng.
          setPendingImage((current) => current?.file === pendingImage.file
            ? { ...current, uploadedPath: path }
            : current);
          setUploading(false);
        }
        payload.image = imagePath;
        if (modal.mode === "edit") changes.image = imagePath;
      }

      const data: BrandMutationResponse = modal.mode === "create"
        ? await adminProductService.createBrand(payload)
        : await adminProductService.updateBrand(modal.brand.id, changes);
      if (data?.success !== true) throw new Error(data?.message || "Không thể lưu thương hiệu.");
      // Backend báo thành công: không gửi lại mutation kể cả response thiếu data.
      resetImageSelection();
      setModal(null);
      setToast({ type: "success", createdAt: Date.now(), message: data.message || (modal.mode === "create" ? "Thêm thương hiệu thành công." : "Cập nhật thương hiệu thành công.") });
      if (modal.mode === "create") { setSearch(""); setSearchInput(""); setCategoryFilter(""); setCategoryInput(""); }
      setReloadKey((previous) => previous + 1);
    } catch (error) {
      const message = getErrorMessage(error, "Không thể lưu thương hiệu.");
      setModalError(message);
      setToast({ type: "error", createdAt: Date.now(), message });
    } finally {
      setUploading(false);
      busyRef.current = false;
      setBusy(false);
    }
  }

  // 4.6. DELETE BRAND
  async function handleDelete(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (modal?.mode !== "delete" || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setModalError("");
    setToast(null);
    try {
      const data: BrandMutationResponse = await adminProductService.deleteBrand(modal.brand.id);
      if (data?.success !== true) throw new Error(data?.message || "Không thể xóa thương hiệu.");
      setModal(null);
      setToast({ type: "success", createdAt: Date.now(), message: data.message || "Xóa thương hiệu thành công." });
      setReloadKey((previous) => previous + 1);
    } catch (error) {
      const message = getErrorMessage(error, "Không thể xóa thương hiệu.");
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
      <div className="brand-ui-enter mx-auto max-w-[1800px] space-y-5">
        {/* 5.1. BREADCRUMB & HEADER */}
        <nav aria-label="Điều hướng" className="flex flex-wrap items-center gap-2 text-sm text-slate-500">
          <Link href="/admin/manage-product" className="group inline-flex items-center gap-1.5 transition-colors hover:text-blue-600 focus-visible:outline-2 focus-visible:outline-blue-500"><ArrowLeft className="h-4 w-4 motion-safe:transition-transform motion-safe:group-hover:-translate-x-0.5" />Quản lý sản phẩm</Link>
          <ChevronRight className="h-4 w-4 text-slate-300" />
          <span aria-current="page" className="font-medium text-slate-800">Thương hiệu</span>
        </nav>
        <header className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white px-5 py-5 shadow-sm sm:flex-row sm:items-center sm:justify-between md:px-6">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Quản lý thương hiệu sản phẩm</h1>
            <p className="mt-1 text-sm text-slate-500">Quản lý logo, thông tin thương hiệu và danh mục sản phẩm liên kết.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={loading || busy} onClick={() => { setReloadKey((previous) => previous + 1); setCategoryReload((previous) => previous + 1); }} className={BUTTON_CLASS}><RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />Làm mới</button>
            <button type="button" onClick={openCreate} disabled={busy} className={`${PRIMARY_CLASS} group`}><Plus className="h-4 w-4 motion-safe:transition-transform motion-safe:group-hover:rotate-90" />Thêm thương hiệu</button>
          </div>
        </header>

        {/* 5.2. STATISTICS: chỉ giữ một box tổng số */}
        <div className="group flex w-full max-w-xs items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition-shadow hover:shadow-md">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 motion-safe:transition-transform motion-safe:group-hover:scale-105"><Tags className="h-6 w-6" /></div>
          <div><p className="text-sm font-medium text-slate-500">{hasFilters ? "Thương hiệu phù hợp" : "Tổng thương hiệu"}</p><p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">{response ? NUMBER_FORMATTER.format(total) : "—"}</p></div>
        </div>

        {/* 5.3. BRAND LIST */}
        <section aria-labelledby="brand-list-heading" className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col gap-4 border-b border-slate-200 p-5 lg:flex-row lg:items-center lg:justify-between">
            <div><h2 id="brand-list-heading" className="text-lg font-semibold text-slate-900">Danh sách thương hiệu</h2><p className="mt-1 text-sm text-slate-500">Tìm kiếm theo tên, slug hoặc lọc theo danh mục.</p></div>
            <form onSubmit={handleSearch} className="flex flex-wrap items-center gap-2">
              <div className="group relative min-w-[180px] flex-1 lg:w-72"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 transition-colors group-focus-within:text-blue-600" /><input type="search" aria-label="Tìm kiếm thương hiệu" value={searchInput} maxLength={200} onChange={(event) => setSearchInput(event.target.value)} placeholder="Tìm kiếm thương hiệu..." className={`${INPUT_CLASS.replace("h-11 ", "h-10 ")} pl-9`} /></div>
              <select aria-label="Lọc theo danh mục" value={categoryInput} disabled={categoryLoading || Boolean(categoryError)} onChange={(event) => setCategoryInput(event.target.value)} className={`${INPUT_CLASS.replace("h-11 ", "h-10 ")} w-full min-w-[180px] sm:w-auto`}>
                <option value="">{categoryLoading ? "Đang tải danh mục..." : "Tất cả danh mục"}</option>
                {categoryInput && !categoryOptions.some((item) => item.id === categoryInput) && <option value={categoryInput}>Danh mục #{categoryInput}</option>}
                {categoryOptions.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
              <button type="submit" className={PRIMARY_CLASS}>Tìm kiếm</button>
              {(hasFilters || searchInput || categoryInput) && <button type="button" onClick={handleResetSearch} className={BUTTON_CLASS}>Đặt lại</button>}
            </form>
          </div>
          {categoryError && <div role="alert" className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-100 bg-amber-50 px-5 py-3 text-sm text-amber-800"><span>Không thể tải danh mục: {categoryError}</span><button type="button" onClick={() => setCategoryReload((value) => value + 1)} className={BUTTON_CLASS}>Thử lại</button></div>}
          {hasFilters && <div className="border-b border-slate-100 px-5 py-3 text-sm text-slate-500">Bộ lọc: <span className="font-medium text-slate-800 break-words">{[search && `Từ khóa: ${search}`, categoryFilter && (categoryNames.get(categoryFilter) ?? `Danh mục #${categoryFilter}`)].filter(Boolean).join(" · ")}</span></div>}
          {loading ? (
            <div role="status" className="flex min-h-[280px] flex-col items-center justify-center gap-3 p-5 text-sm text-slate-500"><Loader2 className="h-8 w-8 animate-spin text-blue-600" />Đang tải danh sách thương hiệu...</div>
          ) : listError ? (
            <div role="alert" className="flex min-h-[280px] flex-col items-center justify-center gap-3 p-5 text-center"><AlertCircle className="h-10 w-10 text-red-500" /><h3 className="font-semibold text-slate-900">Không thể tải dữ liệu</h3><p className="max-w-lg text-sm text-slate-600">{listError}</p><button type="button" onClick={() => setReloadKey((previous) => previous + 1)} className={BUTTON_CLASS}>Thử lại</button></div>
          ) : brands.length === 0 ? (
            <div className="flex min-h-[280px] flex-col items-center justify-center gap-3 p-5 text-center"><Tag className="h-12 w-12 text-slate-300" /><h3 className="font-semibold text-slate-900">Không tìm thấy thương hiệu</h3><p className="text-sm text-slate-500">{hasFilters ? "Không có thương hiệu phù hợp với bộ lọc." : "Chưa có thương hiệu trong hệ thống."}</p><button type="button" onClick={hasFilters ? handleResetSearch : openCreate} className={BUTTON_CLASS}>{hasFilters ? "Xóa bộ lọc" : "Thêm thương hiệu"}</button></div>
          ) : (
            <div className="brand-ui-scroll max-h-[65vh] overflow-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="sticky top-0 z-10 bg-blue-100 text-sm font-bold uppercase tracking-wide text-blue-950">
                  <tr className="[&>th]:border-b-2 [&>th]:border-blue-200">
                    <th scope="col" className="w-16 px-5 py-4">STT</th>
                    <th scope="col" className="min-w-[220px] whitespace-nowrap px-5 py-4">Tên thương hiệu</th>
                    <th scope="col" className="px-5 py-4">Slug</th>
                    <th scope="col" className="min-w-[200px] px-5 py-4">Danh mục liên kết</th>
                    <th scope="col" className="w-32 whitespace-nowrap px-5 py-4 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="brand-ui-enter divide-y divide-slate-100">
                  {brands.map((brand, index) => (
                    <tr key={brand.id} className="group transition-colors duration-200 hover:bg-blue-50/50 focus-within:bg-blue-50/50">
                      <td className="px-5 py-4 tabular-nums text-slate-500">{index + 1}</td>
                      <td className="px-5 py-4"><div className="flex items-center gap-3"><BrandLogo image={brand.image} name={brand.name} /><span className="break-words font-medium text-slate-900">{brand.name}</span></div></td>
                      <td className="px-5 py-4"><span className="inline-block break-all rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-slate-600">{brand.slug}</span></td>
                      <td className="max-w-sm px-5 py-4"><div className="flex flex-wrap gap-1.5">{brand.categoryId.length ? brand.categoryId.map((id) => <span key={id} className="rounded-lg border border-blue-100 bg-blue-50 px-2.5 py-1.5 text-xs font-medium text-blue-700">{brand.categories?.find((item) => item.id === id)?.name ?? categoryNames.get(id) ?? `Danh mục #${id}`}</span>) : <span className="text-slate-400">—</span>}</div></td>
                      <td className="px-5 py-4"><div className="flex justify-end gap-2">
                        <button type="button" aria-label={`Chỉnh sửa ${brand.name}`} title="Chỉnh sửa" onClick={() => openEdit(brand)} className="brand-ui-button brand-ui-action flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 hover:border-blue-200 hover:bg-blue-50 hover:text-blue-600 hover:shadow-sm focus-visible:outline-2 focus-visible:outline-blue-500"><Pencil className="h-4 w-4" /></button>
                        <button type="button" aria-label={`Xóa ${brand.name}`} title="Xóa" onClick={() => openDelete(brand)} className="brand-ui-button brand-ui-action flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600 hover:shadow-sm focus-visible:outline-2 focus-visible:outline-red-500"><Trash2 className="h-4 w-4" /></button>
                      </div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {response && <div className="border-t border-slate-200 px-5 py-4 text-sm text-slate-500">Hiển thị <span className="font-semibold text-slate-800">{NUMBER_FORMATTER.format(brands.length)}</span> thương hiệu</div>}
        </section>
      </div>

      {/* 5.4. CREATE / EDIT MODAL */}
      {modal && modal.mode !== "delete" && (
        <Modal key={modal.mode} title={modal.mode === "create" ? "Thêm thương hiệu" : "Chỉnh sửa thương hiệu"} description={modal.mode === "create" ? "Nhập thông tin thương hiệu sản phẩm mới." : "Cập nhật thông tin của thương hiệu đã chọn."} busy={busy} onClose={closeModal} toast={toast} onDismissToast={() => setToast(null)}>
          <form onSubmit={handleSave}>
            <div className="space-y-4 px-6 py-5">
              <Field label="ID thương hiệu" required><input value={form.id} onChange={(event) => updateForm("id", event.target.value)} disabled={busy || modal.mode === "edit"} inputMode="numeric" maxLength={30} required placeholder="Ví dụ: 4" className={INPUT_CLASS} /><span className="block text-xs text-slate-500">ID là chuỗi số duy nhất và không thể thay đổi sau khi tạo.</span></Field>
              <Field label="Tên thương hiệu" required><input value={form.name} onChange={(event) => updateForm("name", event.target.value)} disabled={busy} maxLength={200} required placeholder="Ví dụ: Samsung" className={INPUT_CLASS} /></Field>
              <Field label="Slug" required><input value={form.slug} onChange={(event) => updateForm("slug", event.target.value)} disabled={busy} maxLength={200} required placeholder="samsung" className={INPUT_CLASS} /><span className="block text-xs text-slate-500">Chữ thường không dấu, số và dấu gạch ngang.</span></Field>
              {/* UPLOAD BRAND IMAGE */}
              <div className="space-y-2">
                <label htmlFor="brand-image-file" className="block text-sm font-medium text-slate-700">Hình ảnh thương hiệu <span className="text-red-500">*</span></label>
                <input id="brand-image-file" ref={fileInputRef} type="file" accept="image/png,image/jpeg,image/webp" onChange={handleImageChange} disabled={busy} className="hidden" />
                <div
                  onDragOver={(event) => { event.preventDefault(); if (!busy) { event.dataTransfer.dropEffect = "copy"; setDragging(true); } }}
                  onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false); }}
                  onDrop={handleImageDrop}
                  className={`rounded-2xl border-2 border-dashed p-4 transition-colors ${dragging && !busy ? "border-blue-500 bg-blue-50" : "border-slate-200 bg-slate-50/70 hover:border-blue-300"}`}
                >
                  {pendingImage || form.image ? (
                    <div className="flex flex-wrap items-center gap-4">
                      <BrandLogo image={form.image} previewSrc={previewUrl} name={form.name} large />
                      <div className="min-w-0 flex-1 space-y-2">
                        <p className="break-all text-sm font-semibold text-slate-800">{pendingImage?.file.name || "Logo hiện tại"}</p>
                        <p className="text-xs text-slate-500">{pendingImage ? `${NUMBER_FORMATTER.format(Math.ceil(pendingImage.file.size / 1024))} KB · ${pendingImage.uploadedPath ? "Đã upload, chờ lưu" : "Sẽ tải lên khi lưu"}` : "Giữ nguyên nếu không chọn ảnh mới."}</p>
                        <div className="flex flex-wrap gap-2">
                          <button type="button" onClick={() => fileInputRef.current?.click()} disabled={busy} className={BUTTON_CLASS}><ImagePlus className="h-4 w-4 text-blue-600" />Đổi ảnh</button>
                          {pendingImage && <button type="button" onClick={() => { resetImageSelection(); setModalError(""); }} disabled={busy} className={BUTTON_CLASS}><X className="h-4 w-4" />Bỏ ảnh mới</button>}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-2 py-4 text-center">
                      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-100 text-blue-600"><UploadCloud className="h-6 w-6" /></div>
                      <p className="text-sm font-semibold text-slate-800">Kéo thả logo vào đây</p>
                      <p className="text-xs text-slate-500">Hoặc chọn hình ảnh từ máy tính</p>
                      <button type="button" onClick={() => fileInputRef.current?.click()} disabled={busy} className={PRIMARY_CLASS}><ImagePlus className="h-4 w-4" />Chọn ảnh</button>
                    </div>
                  )}
                  <p className="mt-3 text-xs text-slate-500">PNG, JPG, JPEG, WebP · Tối đa 5 MB</p>
                  {uploading && <div role="status" className="mt-3 flex items-center gap-2 rounded-xl bg-blue-50 p-3 text-sm font-medium text-blue-700"><Loader2 className="h-4 w-4 animate-spin" />Đang tải hình ảnh lên...</div>}
                </div>
              </div>
              <fieldset disabled={busy || categoryLoading || Boolean(categoryError)} className="space-y-2">
                <legend className="text-sm font-medium text-slate-700">Danh mục sản phẩm <span className="text-red-500">*</span></legend>
                <p className="text-xs text-slate-500">Có thể chọn nhiều danh mục · Đã chọn {form.categoryId.length}</p>
                {categoryLoading ? <div className="flex items-center gap-2 py-3 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" />Đang tải danh mục...</div> : categoryError ? <p className="text-sm text-red-600">{categoryError}</p> : (
                  <div className="brand-ui-scroll grid max-h-48 gap-2 overflow-y-auto sm:grid-cols-2">
                    {[...categoryOptions, ...form.categoryId.filter((id) => !categoryOptions.some((item) => item.id === id)).map((id) => ({ id, name: `Danh mục #${id} (không tìm thấy)`, slug: "" }))].map((item) => {
                      const selected = form.categoryId.includes(item.id);
                      return <label key={item.id} className={`flex cursor-pointer items-center gap-2 rounded-xl border p-3 text-sm transition-colors focus-within:ring-2 focus-within:ring-blue-200 ${selected ? "border-blue-300 bg-blue-50 text-blue-800" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"}`}>
                        <input type="checkbox" checked={selected} onChange={() => toggleCategory(item.id)} className="sr-only" />
                        <span aria-hidden="true" className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${selected ? "border-blue-600 bg-blue-600 text-white" : "border-slate-300 bg-white"}`}>{selected && <Check className="h-3.5 w-3.5" />}</span>
                        <span className="break-words">{item.name}</span>
                      </label>;
                    })}
                    {!categoryOptions.length && !form.categoryId.length && <p className="text-sm text-slate-500 sm:col-span-2">Chưa có danh mục. Vui lòng tạo danh mục trước.</p>}
                  </div>
                )}
              </fieldset>
              {categoryError && <button type="button" onClick={() => setCategoryReload((value) => value + 1)} className={BUTTON_CLASS}>Tải lại danh mục</button>}
              {modalError && <div role="alert" className="flex items-start gap-2 rounded-lg border border-red-100 bg-red-50 p-3 text-sm text-red-700"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{modalError}</div>}
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-6 py-4"><button type="button" onClick={closeModal} disabled={busy} className={BUTTON_CLASS}>Hủy bỏ</button><button type="submit" disabled={busy || categoryLoading || Boolean(categoryError)} className={PRIMARY_CLASS}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}{uploading ? "Đang upload ảnh..." : busy ? "Đang lưu..." : modal.mode === "create" ? "Thêm thương hiệu" : "Lưu thay đổi"}</button></div>
          </form>
        </Modal>
      )}

      {/* 5.5. DELETE CONFIRMATION MODAL */}
      {modal?.mode === "delete" && (
        <Modal key="delete" title="Xóa thương hiệu" description="Xác nhận trước khi thực hiện thao tác xóa." busy={busy} onClose={closeModal} toast={toast} onDismissToast={() => setToast(null)}>
          <form onSubmit={handleDelete}>
            <div className="space-y-4 px-6 py-5">
              <div className="flex items-start gap-3"><div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-600"><AlertTriangle className="h-5 w-5" /></div><div><p className="text-sm text-slate-700">Bạn có chắc chắn muốn xóa thương hiệu <strong className="text-slate-900">{modal.brand.name}</strong>?</p><p className="mt-1 text-xs text-slate-500">ID: {modal.brand.id} · {modal.brand.slug}</p></div></div>
              <div className="rounded-lg border border-amber-100 bg-amber-50 p-3 text-sm leading-6 text-amber-800">Không thể hoàn tác sau khi xóa. Backend sẽ từ chối nếu thương hiệu còn sản phẩm liên kết.</div>
              {modalError && <div role="alert" className="flex items-start gap-2 rounded-lg border border-red-100 bg-red-50 p-3 text-sm text-red-700"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{modalError}</div>}
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-6 py-4"><button type="button" autoFocus onClick={closeModal} disabled={busy} className={BUTTON_CLASS}>Quay lại</button><button type="submit" disabled={busy} className={DANGER_CLASS}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}{busy ? "Đang xóa..." : "Xác nhận xóa"}</button></div>
          </form>
        </Modal>
      )}

      {/* Hiệu ứng cục bộ, không cần thêm thư viện animation. */}
      <style>{`
        .brand-ui-button {
          cursor: pointer;
          transition: background-color 180ms ease, color 180ms ease,
            border-color 180ms ease, box-shadow 180ms ease, transform 160ms ease;
        }
        .brand-ui-button:disabled { cursor: not-allowed; }
        .brand-ui-button:not(:disabled):hover { transform: translateY(-1px); }
        .brand-ui-button:not(:disabled):active { transform: scale(0.96); }
        .brand-ui-action svg { transition: transform 180ms ease; }
        .brand-ui-action:hover svg { transform: scale(1.12); }
        .brand-ui-enter { animation: brand-ui-enter 260ms ease-out; }
        .brand-ui-dialog[open] { animation: brand-ui-modal-in 220ms ease-out; }
        .brand-ui-dialog[open]::backdrop { animation: brand-ui-backdrop-in 180ms ease-out; }
        .brand-ui-toast { animation: brand-ui-toast-in 240ms ease-out; }
        .brand-ui-scroll { scrollbar-width: thin; scrollbar-color: #cbd5e1 #f8fafc; }
        @keyframes brand-ui-enter {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes brand-ui-modal-in {
          from { opacity: 0; transform: translateY(12px) scale(0.98); }
          to { opacity: 1; transform: none; }
        }
        @keyframes brand-ui-backdrop-in {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes brand-ui-toast-in {
          from { opacity: 0; transform: translateX(18px); }
          to { opacity: 1; transform: none; }
        }
        @media (prefers-reduced-motion: reduce) {
          .brand-ui-button, .brand-ui-action svg { transition: none; }
          .brand-ui-button:not(:disabled):hover,
          .brand-ui-button:not(:disabled):active,
          .brand-ui-action:hover svg { transform: none; }
          .brand-ui-enter, .brand-ui-dialog[open],
          .brand-ui-dialog[open]::backdrop, .brand-ui-toast { animation: none; }
        }
      `}</style>

      {/* 5.6. TOAST: top-right. Lỗi mutation cũng hiển thị trong modal. */}
      {toast && !modal && <ToastNotice toast={toast} onDismiss={() => setToast(null)} />}
    </div>
  );
}
