"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { Eye, X, Package, Info, Layers3, Settings2, Search, Loader2, AlertCircle, ChevronDown, BatteryCharging, Cable, Camera, Cpu, Laptop, MemoryStick, Monitor, Shield, Smartphone, Wifi, Pencil, UploadCloud, Trash2, Save, CheckCircle2, Plus } from "lucide-react";
import { adminProductService } from "@/lib/axios/services/admin-services/product_service";
import type { CreateProductVariantPayload, UpdateProductPayload, UpdateProductVariantPayload, SpecificationValue as SpecificationPayloadValue } from "@/lib/axios/services/admin-services/product_service";

// ============================================================
// 1. TYPES
// ============================================================

type Product = {
  _id: string;
  name: string;
  slug: string;
  image: string;
  categoryId: string;
  categoryName: string | null;
  categorySlug: string | null;
  brandId: string;
  brandName: string | null;
  brandSlug: string | null;
  screenTech?: string;
  screenSize?: string;
  ram?: string;
  ssd?: string;
  variantCount: number;
  minPrice: number | null;
  maxPrice: number | null;
};

type ProductListResponse = {
  success: boolean;
  message: string;
  total: number;
  pagination: {
    currentPage: number;
    pageSize: number;
    totalProducts: number;
    totalPages: number;
  };
  data: Product[];
};

type CategoryOption = { id: string; name: string; slug: string };
type BrandOption = { id: string; name: string; slug: string; categoryId: string[] };
type OptionResult<T> =
  | { key: number; status: "success"; data: T[] }
  | { key: number; status: "error"; message: string };

type Filters = { search: string; categoryId: string; brandId: string };
type Query = Filters & { page: number; pageSize: number };
type LoadState =
  | { key: string; status: "success"; response: ProductListResponse }
  | { key: string; status: "error"; message: string };

// ============================================================
// 2. CONSTANTS
// ============================================================

const EMPTY_FILTERS: Filters = { search: "", categoryId: "", brandId: "" };

// Thống kê toàn hệ thống, không phụ thuộc bộ lọc hoặc trang đang xem.
// ID danh mục tương ứng với getProductKind() hiện tại.
const PRODUCT_STAT_CARDS = [
  { key: "total", label: "Tổng sản phẩm", categoryId: undefined, icon: Package, color: "bg-blue-50 text-blue-600" },
  { key: "phone", label: "Điện thoại", categoryId: "1", icon: Smartphone, color: "bg-indigo-50 text-indigo-600" },
  { key: "laptop", label: "Laptop", categoryId: "2", icon: Laptop, color: "bg-violet-50 text-violet-600" },
  { key: "tablet", label: "Tablet", categoryId: "3", icon: Monitor, color: "bg-teal-50 text-teal-600" },
] as const;

type ProductStatKey = (typeof PRODUCT_STAT_CARDS)[number]["key"];
type ProductStatResult =
  | { status: "success"; total: number }
  | { status: "error"; message: string };
type ProductStatsState = {
  key: number;
  values: Partial<Record<ProductStatKey, ProductStatResult>>;
};


// Chỉ quy định màu hiển thị; danh sách danh mục được lấy từ API.
const CATEGORY_COLORS: Record<string, string> = {
  "dien-thoai-di-dong": "bg-blue-50 text-blue-700",
  "may-tinh-xach-tay": "bg-indigo-50 text-indigo-700",
  "may-tinh-bang": "bg-teal-50 text-teal-700",
};

// Điều chỉnh theo thư mục hình ảnh thực tế của frontend.
const PRODUCT_IMAGE_BASE = (
  process.env.NEXT_PUBLIC_PRODUCT_IMAGE_BASE_URL || "/product"
).replace(/\/+$/, "");

const NUMBER_FORMATTER = new Intl.NumberFormat("vi-VN");
const VND_FORMATTER = new Intl.NumberFormat("vi-VN", {
  style: "currency",
  currency: "VND",
  maximumFractionDigits: 0,
});

const INPUT_CLASS = "h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-700 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100";
const BUTTON_CLASS = "product-ui-button inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40";
const PRIMARY_CLASS = "product-ui-button inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50";

// ============================================================
// 3. HELPERS & SHARED COMPONENTS
// ============================================================

function formatNumber(value: number) {
  return NUMBER_FORMATTER.format(value);
}

function formatCurrency(value: number | null) {
  return typeof value === "number" && Number.isFinite(value)
    ? VND_FORMATTER.format(value)
    : "—";
}

function getErrorMessage(error: unknown, fallback = "Không thể tải danh sách sản phẩm.") {
  const err = error as {
    response?: { status?: number; data?: { message?: string | string[] } };
    message?: string;
  } | null;
  const message = err?.response?.data?.message;
  if (Array.isArray(message)) return message.join(", ");
  if (typeof message === "string" && message.trim()) return message;
  if (err?.response?.status === 401) return "Phiên đăng nhập đã hết hạn.";
  if (err?.response?.status === 403) return "Bạn không có quyền truy cập dữ liệu này.";
  if (!err?.response && err?.message === "Network Error") return "Không thể kết nối đến Product Service.";
  return err?.message || fallback;
}

function getProductKind(product: Pick<Product, "categorySlug" | "categoryId">): ProductKind {
  const slug = product.categorySlug;
  if (slug === "dien-thoai-di-dong") return "phone";
  if (slug === "may-tinh-xach-tay") return "laptop";
  if (slug === "may-tinh-bang") return "tablet";
  if (product.categoryId === "1") return "phone";
  if (product.categoryId === "2") return "laptop";
  if (product.categoryId === "3") return "tablet";
  return "other";
}

type ProductKind = "phone" | "laptop" | "tablet" | "other";

function getImageSources(image: string, kind: ProductKind): string[] {
  const value = image?.trim();
  if (!value) return [];
  if (/^https?:\/\//i.test(value) || (value.startsWith("/") && !value.startsWith("//"))) return [value];
  if (value.includes(":") || value.includes("\\") || value.split("/").some((part) => part === ".." || part === ".")) return [];
  const path = value.split("/").map(encodeURIComponent).join("/");
  if (kind === "other" || value.includes("/")) return [`${PRODUCT_IMAGE_BASE}/${path}`];
  return [`${PRODUCT_IMAGE_BASE}/${kind}/${path}`, `${PRODUCT_IMAGE_BASE}/${path}`];
}

function ProductImage({ image, name, kind = "other", className = "h-16 w-16" }: { image: string; name: string; kind?: ProductKind; className?: string }) {
  const sources = getImageSources(image, kind);
  const [failedSources, setFailedSources] = useState<string[]>([]);
  const src = sources.find((candidate) => !failedSources.includes(candidate));
  return (
    <div className={`flex shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5 ${className}`}>
      {!src ? (
        <svg aria-label="Không có hình ảnh" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} className="h-7 w-7 text-slate-300">
          <rect x="3" y="3" width="18" height="18" rx="3" />
          <circle cx="8.5" cy="8.5" r="1.5" />
          <path d="m3 17 5-5 4 4 4-5 5 6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={src} src={src} alt={name} loading="lazy" decoding="async" onError={() => setFailedSources((previous) => [...previous, src])} className="h-full w-full object-contain" />
      )}
    </div>
  );
}

function Icon({ name, className = "h-5 w-5" }: { name: "search" | "refresh" | "box" | "brand" | "chevron-left" | "chevron-right"; className?: string }) {
  const paths = {
    search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></>,
    refresh: <path d="M20 11a8 8 0 0 0-14-5L3 9m0 0V3m0 6h6m-5 4a8 8 0 0 0 14 5l3-3m0 0v6m0-6h-6" />,
    box: <><path d="m12 3 9 5v8l-9 5-9-5V8l9-5Z" /><path d="m3 8 9 5 9-5M12 13v8M7.5 5.5l9 5" /></>,
    brand: <><path d="M3 4h9l9 9-8 8-10-10V4Z" /><circle cx="7.5" cy="8" r="1" /></>,
    "chevron-left": <path d="m15 18-6-6 6-6" />,
    "chevron-right": <path d="m9 18 6-6-6-6" />,
  };
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" className={className}>{paths[name]}</svg>;
}

// ============================================================
// 3.1. PRODUCT DETAIL - SPECIFICATIONS & VARIANTS
// ============================================================

const SPEC_GROUPS = [
  ["specifications", "Thông số tổng quan"],
  ["performanceAndStorage", "Hiệu năng và lưu trữ"],
  ["cameraAndScreen", "Camera và màn hình"],
  ["processor", "Bộ vi xử lý"],
  ["graphics", "Đồ họa"],
  ["display", "Màn hình"],
  ["connectivityAndExpansion", "Kết nối và mở rộng"],
  ["dimensionsAndBattery", "Kích thước và pin"],
  ["screen", "Màn hình"],
  ["operatingSystemAndCpu", "Hệ điều hành và CPU"],
  ["rearCamera", "Camera sau"],
  ["frontCamera", "Camera trước"],
  ["memoryAndStorage", "Bộ nhớ và lưu trữ"],
  ["batteryAndCharge", "Pin và sạc"],
  ["utilities", "Tiện ích"],
  ["connectivity", "Kết nối"],
  ["designAndMaterials", "Thiết kế và chất liệu"],
] as const;

type SpecGroup = (typeof SPEC_GROUPS)[number][0];
type ProductVariant = {
  sku: string;
  slug: string;
  storage?: string;
  ram?: string;
  ssd?: string;
  color: string;
  colorSlug: string;
  price: number;
  images: string[];
};
type ProductDetail = Product & {
  category?: (CategoryOption & { description?: string }) | null;
  brand?: (BrandOption & { image?: string }) | null;
  variants: ProductVariant[];
} & Partial<Record<SpecGroup, Record<string, unknown> | null>>;

type DetailResult =
  | { key: number; status: "success"; data: ProductDetail }
  | { key: number; status: "error"; message: string };
type DetailTab = "overview" | "variants" | "specifications";

const SPEC_LABELS: Record<string, string> = {
  chip: "Chip xử lý", ram: "RAM", storage: "Dung lượng lưu trữ", ssd: "SSD",
  rearCamera: "Camera sau", frontCamera: "Camera trước", battery: "Pin",
  os: "Hệ điều hành", operatingSystem: "Hệ điều hành", cpu: "CPU", cpuSpeed: "Tốc độ CPU",
  gpu: "GPU", internalStorage: "Bộ nhớ trong", usableStorage: "Bộ nhớ khả dụng",
  contactsStorage: "Danh bạ", rearCameraResolution: "Độ phân giải camera sau",
  rearVideoRecording: "Quay video camera sau", rearFlashlight: "Đèn flash sau",
  rearCameraFeatures: "Tính năng camera sau", frontCameraResolution: "Độ phân giải camera trước",
  frontCameraFeatures: "Tính năng camera trước", screenTechnology: "Công nghệ màn hình",
  screenTech: "Công nghệ màn hình", screenResolution: "Độ phân giải màn hình", screenSize: "Kích thước màn hình",
  refreshRate: "Tần số quét", maxBrightness: "Độ sáng tối đa", touchScreenGlass: "Kính màn hình",
  cpuTechnology: "Công nghệ CPU", cpuCores: "Số nhân CPU", cpuThreads: "Số luồng CPU",
  graphicsCard: "Card đồ họa", resolution: "Độ phân giải", panelType: "Tấm nền", colorCoverage: "Độ phủ màu",
  ports: "Cổng kết nối", wirelessConnectivity: "Kết nối không dây", memoryCardSlot: "Khe thẻ nhớ",
  webcam: "Webcam", keyboardBacklight: "Đèn bàn phím", security: "Bảo mật", audioTechnology: "Công nghệ âm thanh",
  cooling: "Tản nhiệt", releaseYear: "Năm ra mắt", dimensions: "Kích thước", weight: "Khối lượng",
  material: "Chất liệu", materials: "Chất liệu", ramType: "Loại RAM", ramBusSpeed: "Tốc độ bus RAM",
  maxRamCapacity: "RAM tối đa", randomAccessMemory: "RAM", externalMemoryCard: "Thẻ nhớ ngoài",
  batteryType: "Loại pin", maxChargingPower: "Công suất sạc tối đa", batteryLife: "Thời lượng pin",
  batteryFeatures: "Tính năng pin", batteryCapacity: "Dung lượng pin", batteryTechnology: "Công nghệ pin",
  chargerIncluded: "Bộ sạc đi kèm", waterResistance: "Kháng nước", audioRecording: "Ghi âm",
  advancedSecurity: "Bảo mật nâng cao", supportedVideoFormats: "Định dạng video hỗ trợ",
  supportedAudioFormats: "Định dạng âm thanh hỗ trợ", specialFeatures: "Tính năng đặc biệt", radio: "Radio",
  mobileNetwork: "Mạng di động", simType: "Loại SIM", voiceCallSupport: "Hỗ trợ gọi điện",
  wifi: "Wi-Fi", gps: "GPS", bluetooth: "Bluetooth", connectorPort: "Cổng sạc / kết nối",
  headphoneJack: "Jack tai nghe", otherConnectivity: "Kết nối khác", designType: "Kiểu thiết kế",
  releaseDate: "Ngày ra mắt", rearFlash: "Đèn flash",
};

function specLabel(key: string) {
  return SPEC_LABELS[key] ?? key.replace(/([a-z0-9])([A-Z])/g, "$1 $2");
}

function isPresent(value: unknown): boolean {
  return value !== undefined && value !== null && value !== "" &&
    (!Array.isArray(value) || value.length > 0);
}

const HIDDEN_SPEC_FIELDS = new Set(["_id", "__v", "id", "productId", "categoryId", "brandId", "variantId"]);

function SpecValue({ value }: { value: unknown }) {
  if (!isPresent(value)) return <span className="text-slate-400">—</span>;
  if (typeof value === "boolean") return <span>{value ? "Có" : "Không"}</span>;
  if (Array.isArray(value)) return (
    <ul className="space-y-1">
      {value.map((item, index) => <li key={index} className="flex items-start gap-2"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-400" /><div className="min-w-0"><SpecValue value={item} /></div></li>)}
    </ul>
  );
  if (typeof value === "object" && value !== null) return (
    <dl className="space-y-2">
      {Object.entries(value).filter(([key, item]) => !HIDDEN_SPEC_FIELDS.has(key) && isPresent(item)).map(([key, item]) => (
        <div key={key} className="break-words"><dt className="text-xs font-medium text-slate-500">{specLabel(key)}</dt><dd className="mt-0.5"><SpecValue value={item} /></dd></div>
      ))}
    </dl>
  );
  return <span className="whitespace-pre-wrap break-words">{String(value)}</span>;
}

function DetailField({ label, value }: { label: string; value: unknown }) {
  return <div className="min-w-0 rounded-xl border border-slate-100 bg-slate-50/70 p-3.5"><dt className="text-xs font-medium text-slate-500">{label}</dt><dd className="mt-1.5 break-words text-sm font-medium text-slate-800"><SpecValue value={value} /></dd></div>;
}

// Xem nhiều hình ảnh mà không gửi thêm request đến API chi tiết.
function ProductGallery({ images, name, kind, compact = false }: { images: string[]; name: string; kind: ProductKind; compact?: boolean }) {
  const validImages = [...new Set(images.filter((image) => typeof image === "string" && Boolean(image.trim())))];
  const [selectedImage, setSelectedImage] = useState("");
  const activeImage = validImages.includes(selectedImage) ? selectedImage : validImages[0] ?? "";
  return (
    <div className="min-w-0 space-y-2.5">
      <ProductImage kind={kind} image={activeImage} name={name} className={compact ? "h-36 w-full" : "h-64 w-full sm:h-72"} />
      {validImages.length > 1 && <div className="flex gap-2 overflow-x-auto pb-2" aria-label="Hình ảnh sản phẩm">
        {validImages.map((image, index) => (
          <button key={image} type="button" title={`Xem ảnh ${index + 1}`} aria-label={`Xem ảnh ${index + 1} của ${name}`} aria-pressed={activeImage === image} onClick={() => setSelectedImage(image)} className={`shrink-0 rounded-xl border-2 p-0.5 transition hover:border-blue-400 focus-visible:outline-2 focus-visible:outline-blue-600 ${activeImage === image ? "border-blue-500 bg-blue-50" : "border-transparent"}`}>
            <ProductImage kind={kind} image={image} name={`${name} - ảnh ${index + 1}`} className="h-14 w-14" />
          </button>
        ))}
      </div>}
      <p className="text-xs text-slate-500">{validImages.length ? `${formatNumber(validImages.length)} hình ảnh` : "Chưa có hình ảnh"}</p>
    </div>
  );
}

function ProductOverview({ product }: { product: ProductDetail }) {
  return (
    <div className="space-y-5">
      <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)]">
        <div className="rounded-2xl border border-slate-200 bg-white p-4"><ProductGallery kind={getProductKind(product)} name={product.name} images={[product.image]} /></div>
        <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-center gap-2"><span className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${CATEGORY_COLORS[product.categorySlug ?? ""] ?? "bg-slate-100 text-slate-700"}`}>{product.categoryName ?? product.category?.name ?? "Chưa xác định danh mục"}</span><span className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600">{product.brandName ?? product.brand?.name ?? "Chưa xác định thương hiệu"}</span></div>
          <h3 className="mt-3 break-words text-xl font-bold tracking-tight text-slate-900">{product.name}</h3>
          <p className="mt-1 break-all text-sm text-slate-500">{product.slug}</p>
          <div className="mt-4 rounded-xl border border-blue-100 bg-blue-50/70 p-4">
            <p className="text-xs font-medium text-blue-800">Khoảng giá bán</p>
            <p className="mt-1 text-xl font-bold tabular-nums text-blue-900">{formatCurrency(product.minPrice)}</p>
            {product.maxPrice != null && product.maxPrice !== product.minPrice && <p className="mt-1 text-sm text-blue-800">đến {formatCurrency(product.maxPrice)}</p>}
            <p className="mt-2 text-xs text-blue-800">{formatNumber(product.variants.length)} biến thể sản phẩm</p>
          </div>
          <dl className="mt-4 grid gap-2.5 sm:grid-cols-2">
            <DetailField label="Danh mục" value={product.categoryName ?? product.category?.name ?? "Chưa xác định danh mục"} />
            <DetailField label="Thương hiệu" value={product.brandName ?? product.brand?.name ?? "Chưa xác định thương hiệu"} />
            {(["screenTech", "screenSize", "ram", "ssd"] as const).filter((key) => isPresent(product[key])).map((key) => <DetailField key={key} label={specLabel(key)} value={product[key]} />)}
          </dl>
        </div>
      </div>
      {product.category?.description && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h3 className="mb-2 font-semibold text-slate-900">Mô tả danh mục</h3>
          <p className="text-sm leading-6 text-slate-600">{product.category.description}</p>
        </section>
      )}
    </div>
  );
}

function ProductVariants({ product }: { product: ProductDetail }) {
  const [keyword, setKeyword] = useState("");
  const normalized = keyword.trim().toLocaleLowerCase("vi");
  const variants = product.variants.filter((item) => !normalized || [item.sku, item.color, item.storage, item.ram, item.ssd, item.slug].some((value) => value?.toLocaleLowerCase("vi").includes(normalized)));
  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div><h3 className="font-semibold text-slate-900">Danh sách biến thể</h3><p className="mt-1 text-sm text-slate-500">Hiển thị {formatNumber(variants.length)}/{formatNumber(product.variants.length)} biến thể</p></div>
        <div className="relative sm:w-72"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input aria-label="Tìm biến thể" type="search" value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder="SKU, màu sắc, RAM..." className={`${INPUT_CLASS} pl-9`} /></div>
      </div>
      {!variants.length ? <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">{product.variants.length ? "Không tìm thấy biến thể phù hợp." : "Sản phẩm chưa có biến thể."}</div> : (
        <div className="grid gap-4 lg:grid-cols-2">
          {variants.map((variant, index) => (
            <article key={`${variant.sku}-${index}`} className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition-shadow hover:shadow-md">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3"><div className="min-w-0 flex-1"><p className="break-words font-semibold text-slate-900">{[variant.color, variant.storage, variant.ram, variant.ssd].filter(Boolean).join(" · ") || "Biến thể sản phẩm"}</p><p className="mt-1 break-all font-mono text-xs text-slate-500">{variant.sku}</p></div><span className="rounded-lg bg-blue-50 px-3 py-1.5 text-sm font-bold tabular-nums text-blue-700">{formatCurrency(variant.price)}</span></div>
              <div className="mt-4 grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                <ProductGallery kind={getProductKind(product)} key={variant.sku} name={`${product.name} - ${variant.color}`} images={Array.isArray(variant.images) ? variant.images : []} compact />
                <dl className="space-y-2"><DetailField label="Màu sắc" value={variant.color} />{(["storage", "ram", "ssd"] as const).filter((key) => isPresent(variant[key])).map((key) => <DetailField key={key} label={specLabel(key)} value={variant[key]} />)}<DetailField label="Slug màu" value={variant.colorSlug} /></dl>
              </div>
              <div className="mt-3"><dl><DetailField label="Slug biến thể" value={variant.slug} /></dl></div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

// Cấu trúc nhóm và thứ tự thuộc tính theo 3 component Customer ProductDetail.
type SpecRowDefinition = readonly [field: string, label: string];
type SpecSectionDefinition = {
  key: SpecGroup;
  title: string;
  subtitle: string;
  icon: typeof Settings2;
  rows: readonly SpecRowDefinition[];
};

const CATEGORY_SPEC_SECTIONS: Record<Exclude<ProductKind, "other">, SpecSectionDefinition[]> = {
  phone: [
    { key: "performanceAndStorage", title: "Cấu hình & Bộ nhớ", subtitle: "Hệ điều hành, chip và dung lượng", icon: Cpu, rows: [
      ["os", "Hệ điều hành"],
      ["cpu", "CPU"],
      ["cpuSpeed", "Tốc độ CPU"],
      ["gpu", "GPU"],
      ["ram", "RAM"],
      ["internalStorage", "Bộ nhớ trong"],
      ["usableStorage", "Bộ nhớ khả dụng"],
      ["contactsStorage", "Lưu danh bạ"],
    ] },
    { key: "cameraAndScreen", title: "Camera & Màn hình", subtitle: "Hiển thị và khả năng chụp ảnh", icon: Camera, rows: [
      ["rearCameraResolution", "Camera sau"],
      ["frontCameraResolution", "Camera trước"],
      ["screenTechnology", "Công nghệ màn hình"],
      ["screenResolution", "Độ phân giải"],
      ["screenSize", "Kích thước màn hình"],
      ["refreshRate", "Tần số quét"],
      ["maxBrightness", "Độ sáng tối đa"],
      ["touchScreenGlass", "Mặt kính"],
      ["rearCameraFeatures", "Tính năng camera sau"],
      ["rearVideoRecording", "Quay phim camera sau"],
      ["frontCameraFeatures", "Tính năng camera trước"],
    ] },
    { key: "batteryAndCharge", title: "Pin & Sạc", subtitle: "Dung lượng pin và công nghệ sạc", icon: BatteryCharging, rows: [
      ["batteryLife", "Dung lượng pin"],
      ["batteryType", "Loại pin"],
      ["maxChargingPower", "Công suất sạc tối đa"],
      ["batteryFeatures", "Công nghệ pin"],
    ] },
    { key: "utilities", title: "Tiện ích", subtitle: "Bảo mật và tính năng bổ sung", icon: Shield, rows: [
      ["advancedSecurity", "Bảo mật nâng cao"],
      ["waterResistance", "Chống nước"],
      ["specialFeatures", "Tính năng đặc biệt"],
      ["audioRecording", "Ghi âm"],
      ["supportedVideoFormats", "Định dạng video"],
      ["supportedAudioFormats", "Định dạng âm thanh"],
    ] },
    { key: "connectivity", title: "Kết nối", subtitle: "Mạng di động và cổng kết nối", icon: Wifi, rows: [
      ["mobileNetwork", "Mạng di động"],
      ["simType", "SIM"],
      ["bluetooth", "Bluetooth"],
      ["connectorPort", "Cổng kết nối"],
      ["headphoneJack", "Jack tai nghe"],
      ["otherConnectivity", "Kết nối khác"],
      ["wifi", "Wi-Fi"],
      ["gps", "GPS"],
    ] },
    { key: "designAndMaterials", title: "Thiết kế & Chất liệu", subtitle: "Ngoại hình và thông tin sản phẩm", icon: Smartphone, rows: [
      ["designType", "Kiểu thiết kế"],
      ["materials", "Chất liệu"],
      ["dimensions", "Kích thước"],
      ["weight", "Trọng lượng"],
      ["releaseDate", "Ngày ra mắt"],
    ] },
  ],
  laptop: [
    { key: "processor", title: "Bộ xử lý", subtitle: "Thông tin CPU và hiệu năng", icon: Cpu, rows: [
      ["cpuTechnology", "Công nghệ CPU"],
      ["cpuCores", "Số nhân"],
      ["cpuThreads", "Số luồng"],
      ["cpuSpeed", "Tốc độ CPU"],
    ] },
    { key: "graphics", title: "Đồ họa GPU", subtitle: "Card đồ họa tích hợp hoặc rời", icon: Monitor, rows: [
      ["graphicsCard", "Card màn hình"],
    ] },
    { key: "memoryAndStorage", title: "Bộ nhớ RAM - Ổ cứng", subtitle: "Dung lượng và khả năng nâng cấp", icon: MemoryStick, rows: [
      ["ram", "RAM"],
      ["ramType", "Loại RAM"],
      ["ramBusSpeed", "Tốc độ Bus RAM"],
      ["maxRamCapacity", "Hỗ trợ RAM tối đa"],
      ["storage", "Ổ cứng"],
    ] },
    { key: "display", title: "Màn hình", subtitle: "Kích thước, độ phân giải và hiển thị", icon: Laptop, rows: [
      ["screenSize", "Kích thước màn hình"],
      ["resolution", "Độ phân giải"],
      ["panelType", "Tấm nền"],
      ["refreshRate", "Tần số quét"],
      ["colorCoverage", "Độ phủ màu"],
      ["screenTechnology", "Công nghệ màn hình"],
    ] },
    { key: "connectivityAndExpansion", title: "Cổng kết nối - Tính năng mở rộng", subtitle: "Cổng giao tiếp và tiện ích", icon: Cable, rows: [
      ["ports", "Cổng giao tiếp"],
      ["wirelessConnectivity", "Kết nối không dây"],
      ["memoryCardSlot", "Khe đọc thẻ nhớ"],
      ["webcam", "Webcam"],
      ["keyboardBacklight", "Đèn bàn phím"],
      ["security", "Bảo mật"],
      ["audioTechnology", "Công nghệ âm thanh"],
      ["cooling", "Hệ thống tản nhiệt"],
    ] },
    { key: "dimensionsAndBattery", title: "Kích thước - Khối lượng - Pin", subtitle: "Thiết kế, pin và hệ điều hành", icon: BatteryCharging, rows: [
      ["battery", "Pin"],
      ["operatingSystem", "Hệ điều hành"],
      ["releaseYear", "Năm ra mắt"],
      ["dimensions", "Kích thước"],
      ["weight", "Trọng lượng"],
      ["material", "Chất liệu"],
    ] },
  ],
  tablet: [
    { key: "screen", title: "Màn hình", subtitle: "Kích thước và công nghệ hiển thị", icon: Monitor, rows: [
      ["screenTechnology", "Công nghệ màn hình"],
      ["screenSize", "Kích thước màn hình"],
    ] },
    { key: "operatingSystemAndCpu", title: "Hệ điều hành và CPU", subtitle: "Nền tảng xử lý và đồ họa", icon: Cpu, rows: [
      ["operatingSystem", "Hệ điều hành"],
      ["cpu", "CPU"],
      ["cpuSpeed", "Tốc độ CPU"],
      ["gpu", "GPU"],
    ] },
    { key: "memoryAndStorage", title: "Bộ nhớ và lưu trữ", subtitle: "Dung lượng và khả năng mở rộng", icon: MemoryStick, rows: [
      ["randomAccessMemory", "RAM"],
      ["storage", "Bộ nhớ trong"],
      ["usableStorage", "Dung lượng khả dụng"],
      ["externalMemoryCard", "Thẻ nhớ ngoài"],
    ] },
    { key: "rearCamera", title: "Camera sau", subtitle: "Chụp ảnh và quay video", icon: Camera, rows: [
      ["rearCameraResolution", "Độ phân giải"],
      ["rearVideoRecording", "Quay video"],
      ["rearCameraFeatures", "Tính năng camera"],
      ["rearFlash", "Đèn flash"],
    ] },
    { key: "frontCamera", title: "Camera trước", subtitle: "Camera selfie và gọi video", icon: Camera, rows: [
      ["frontCameraResolution", "Độ phân giải"],
      ["frontCameraFeatures", "Tính năng camera"],
    ] },
    { key: "batteryAndCharge", title: "Pin và sạc", subtitle: "Dung lượng pin và công nghệ sạc", icon: BatteryCharging, rows: [
      ["batteryCapacity", "Dung lượng pin"],
      ["batteryType", "Loại pin"],
      ["batteryTechnology", "Công nghệ pin"],
      ["maxChargingPower", "Công suất sạc tối đa"],
      ["chargerIncluded", "Củ sạc đi kèm"],
    ] },
    { key: "connectivity", title: "Kết nối", subtitle: "Mạng di động và cổng giao tiếp", icon: Cable, rows: [
      ["mobileNetwork", "Mạng di động"],
      ["simType", "Loại SIM"],
      ["voiceCallSupport", "Hỗ trợ nghe gọi"],
      ["wifi", "Wi-Fi"],
      ["gps", "Định vị GPS"],
      ["bluetooth", "Bluetooth"],
      ["connectorPort", "Cổng kết nối"],
      ["headphoneJack", "Jack tai nghe"],
      ["otherConnectivity", "Kết nối khác"],
    ] },
    { key: "utilities", title: "Tiện ích", subtitle: "Tính năng bổ sung", icon: Laptop, rows: [
      ["specialFeatures", "Tính năng đặc biệt"],
      ["waterResistance", "Kháng nước, bụi"],
      ["audioRecording", "Ghi âm"],
      ["radio", "Radio"],
    ] },
    { key: "designAndMaterials", title: "Thiết kế và chất liệu", subtitle: "Kích thước, khối lượng và thời điểm ra mắt", icon: Laptop, rows: [
      ["materials", "Chất liệu"],
      ["dimensions", "Kích thước"],
      ["weight", "Khối lượng"],
      ["releaseDate", "Thời điểm ra mắt"],
    ] },
  ],
};

type ResolvedSpecRow = { key: string; label: string; value: unknown };
type ResolvedSpecSection = Omit<SpecSectionDefinition, "rows"> & { rows: ResolvedSpecRow[] };

function resolveSpecSections(product: ProductDetail, kind: ProductKind): ResolvedSpecSection[] {
  const definitions = kind === "other" ? [] : CATEGORY_SPEC_SECTIONS[kind];
  const included = new Set(definitions.map((section) => section.key));
  // Không bỏ sót các nhóm bổ sung được API trả về, kể cả danh mục mới.
  const fallback: SpecSectionDefinition[] = SPEC_GROUPS.filter(([key]) => !included.has(key)).map(([key, title]) => ({ key, title, subtitle: "Thông tin bổ sung", icon: Settings2, rows: [] }));
  return [...definitions, ...fallback].flatMap((section) => {
    const group = product[section.key];
    const values: Record<string, unknown> = group && typeof group === "object" && !Array.isArray(group) ? group : {};
    const used = new Set(section.rows.map(([key]) => key));
    const rows: ResolvedSpecRow[] = section.rows.map(([key, label]) => {
      let value = values[key];
      if (section.key === "screen" || section.key === "cameraAndScreen") {
        if (!isPresent(value) && key === "screenTechnology") value = product.screenTech;
        if (!isPresent(value) && key === "screenSize") value = product.screenSize;
      }
      // Chỉ sử dụng thông số cấp sản phẩm, không ghi đè bằng dữ liệu biến thể.
      if (section.key === "display" && key === "screenSize" && !isPresent(value)) value = product.screenSize;
      if (kind === "laptop" && section.key === "memoryAndStorage") {
        if (key === "ram" && !isPresent(value)) value = product.ram;
        if (key === "storage" && !isPresent(value)) value = product.ssd;
      }
      return { key, label, value };
    });
    // Giữ các trường mở rộng từ MongoDB, kể cả Boolean false và số 0.
    for (const [key, value] of Object.entries(values)) {
      if (!HIDDEN_SPEC_FIELDS.has(key) && !used.has(key)) rows.push({ key, label: specLabel(key), value });
    }
    const presentRows = rows.filter(({ value }) => isPresent(value));
    return presentRows.length ? [{ ...section, rows: presentRows }] : [];
  });
}

function SpecificationValue({ value }: { value: unknown }) {
  if (Array.isArray(value) && value.every((item) => typeof item === "string" || typeof item === "number" || typeof item === "boolean")) {
    return <div className="flex flex-wrap gap-1.5">{value.filter(isPresent).map((item, index) => <span key={index} className="rounded-lg border border-blue-100 bg-blue-50/70 px-2.5 py-1 text-xs font-medium leading-5 text-blue-800">{typeof item === "boolean" ? item ? "Có" : "Không" : String(item)}</span>)}</div>;
  }
  return <SpecValue value={value} />;
}

function SpecificationSection({ section, open, onToggle }: { section: ResolvedSpecSection; open: boolean; onToggle: () => void }) {
  const SectionIcon = section.icon;
  return (
    <section className={`min-w-0 overflow-hidden rounded-2xl border bg-white transition-shadow duration-200 ${open ? "border-blue-200 shadow-sm" : "border-slate-200 hover:border-blue-200 hover:shadow-sm"}`}>
      <button type="button" aria-expanded={open} aria-controls={`product-spec-${section.key}`} onClick={onToggle} className={`flex w-full items-center gap-3 px-4 py-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-blue-500 ${open ? "bg-blue-50/60" : "hover:bg-slate-50"}`}>
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-blue-100 text-blue-700"><SectionIcon className="h-5 w-5" /></span>
        <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-slate-900">{section.title}</span><span className="mt-1 block text-xs leading-5 text-slate-500">{section.subtitle}</span></span>
        <span className="shrink-0 text-xs tabular-nums text-slate-500">{section.rows.length}</span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-slate-500 motion-safe:transition-transform ${open ? "rotate-180 text-blue-600" : ""}`} />
      </button>
      <div id={`product-spec-${section.key}`} hidden={!open}>
        <dl className="divide-y divide-slate-100 border-t border-slate-100 px-4">
          {section.rows.map(({ key, label, value }) => (
            <div key={key} className="grid gap-2 py-3 text-sm sm:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] sm:gap-3">
              <dt className="min-w-0 break-words leading-6 text-slate-500">{label}</dt>
              <dd className="min-w-0 break-words font-medium leading-6 text-slate-800"><SpecificationValue value={value} /></dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

function ProductSpecifications({ product }: { product: ProductDetail }) {
  const kind = getProductKind({ categorySlug: product.categorySlug ?? product.category?.slug ?? null, categoryId: product.categoryId });
  const sections = resolveSpecSections(product, kind);
  const [openKeys, setOpenKeys] = useState<string[] | null>(null);
  const expanded = openKeys ?? (sections.length ? [sections[0].key] : []);
  const summary = (["screenTech", "screenSize", "ram", "ssd"] as const).filter((key) => isPresent(product[key]));
  const typeName = { phone: "Điện thoại", laptop: "Laptop", tablet: "Máy tính bảng", other: product.categoryName ?? "Sản phẩm" }[kind];
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h3 className="text-lg font-semibold text-slate-900">Thông số kỹ thuật</h3><p className="mt-1 text-sm text-slate-500">{typeName} · {sections.length} nhóm thông số chung của sản phẩm</p></div>
        {!!sections.length && <div className="flex flex-wrap gap-2"><button type="button" className={BUTTON_CLASS} onClick={() => setOpenKeys(sections.map((item) => item.key))}>Mở tất cả</button><button type="button" className={BUTTON_CLASS} onClick={() => setOpenKeys([])}>Thu gọn</button></div>}
      </div>
      {!!sections.length && <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">{sections.map((section) => <SpecificationSection key={section.key} section={section} open={expanded.includes(section.key)} onToggle={() => setOpenKeys(expanded.includes(section.key) ? expanded.filter((key) => key !== section.key) : [...expanded, section.key])} />)}</div>}
      {!sections.length && !!summary.length && <section className="rounded-2xl border border-slate-200 bg-white p-4"><h4 className="mb-3 font-semibold text-slate-900">Thông số cơ bản</h4><dl className="grid gap-3 sm:grid-cols-2">{summary.map((key) => <DetailField key={key} label={specLabel(key)} value={product[key]} />)}</dl></section>}
      {!sections.length && !summary.length && <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">Chưa có thông số kỹ thuật cho sản phẩm này.</div>}
    </div>
  );
}

// ============================================================
// 3.2. PRODUCT DETAIL MODAL - LAZY LOADING
// ============================================================

function ProductDetailModal({ product, onClose }: { product: Product; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [tab, setTab] = useState<DetailTab>("overview");
  const [reload, setReload] = useState(0);
  const [result, setResult] = useState<DetailResult | null>(null);
  const current = result?.key === reload ? result : null;
  const detail = current?.status === "success" ? current.data : null;
  const id = product._id;

  useEffect(() => {
    const dialog = dialogRef.current;
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (dialog && !dialog.open) dialog.showModal();
    return () => {
      if (dialog?.open) dialog.close();
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    let ignore = false;
    async function fetchDetail() {
      try {
        const response = await adminProductService.getProductDetail(id);
        if (response?.success !== true || !response.data || response.data._id !== id || !Array.isArray(response.data.variants)) {
          throw new Error(response?.success === false ? response.message || "Không thể tải chi tiết sản phẩm." : "Dữ liệu chi tiết sản phẩm không hợp lệ.");
        }
        if (!ignore) setResult({ key: reload, status: "success", data: response.data as ProductDetail });
      } catch (error) {
        if (!ignore) setResult({ key: reload, status: "error", message: getErrorMessage(error, "Không thể tải chi tiết sản phẩm.") });
      }
    }
    void fetchDetail();
    return () => { ignore = true; };
  }, [id, reload]);

  const tabs = [
    { id: "overview" as const, label: "Thông tin chung", icon: Info },
    { id: "variants" as const, label: "Biến thể", icon: Layers3 },
    { id: "specifications" as const, label: "Thông số kỹ thuật", icon: Settings2 },
  ];

  return (
    <dialog ref={dialogRef} aria-labelledby="product-detail-title" onCancel={(event) => { event.preventDefault(); onClose(); }} className="product-detail-dialog fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-6xl overflow-hidden rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-900/45 backdrop:backdrop-blur-sm">
      <div className="flex max-h-[calc(100dvh-2rem)] flex-col">
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-200 bg-white px-5 py-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3"><span className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 sm:flex"><Package className="h-5 w-5" /></span><div className="min-w-0"><h2 id="product-detail-title" className="text-lg font-semibold tracking-tight">Chi tiết sản phẩm</h2><p className="mt-1 break-words text-sm text-slate-500">{detail?.name ?? product.name}</p></div></div>
          <button autoFocus type="button" onClick={onClose} aria-label="Đóng chi tiết sản phẩm" title="Đóng" className="product-ui-button shrink-0 rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-2 focus-visible:outline-blue-500"><X className="h-5 w-5" /></button>
        </header>
        {detail && <nav aria-label="Nội dung chi tiết sản phẩm" className="flex shrink-0 gap-1 overflow-x-auto border-b border-slate-200 bg-white px-3 sm:px-6">
          {tabs.map(({ id: value, label, icon: TabIcon }) => <button key={value} type="button" aria-pressed={tab === value} onClick={() => setTab(value)} className={`flex shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-3 py-3.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-blue-500 ${tab === value ? "border-blue-600 text-blue-700" : "border-transparent text-slate-500 hover:bg-slate-50 hover:text-slate-800"}`}><TabIcon className="h-4 w-4" />{label}{value === "variants" && <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-xs tabular-nums">{formatNumber(detail.variants.length)}</span>}</button>)}
        </nav>}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-slate-50 p-4 sm:p-6" style={{ scrollbarWidth: "thin" }}>
          {!current ? <div role="status" className="flex min-h-72 flex-col items-center justify-center gap-3 text-sm text-slate-500"><Loader2 className="h-9 w-9 animate-spin text-blue-600" />Đang tải chi tiết sản phẩm...</div> : current.status === "error" ? <div role="alert" className="flex min-h-72 flex-col items-center justify-center gap-3 text-center"><AlertCircle className="h-10 w-10 text-red-500" /><h3 className="font-semibold text-slate-900">Không thể tải chi tiết sản phẩm</h3><p className="max-w-lg text-sm text-slate-600">{current.message}</p><button type="button" onClick={() => setReload((value) => value + 1)} className={PRIMARY_CLASS}>Thử lại</button></div> : <div key={tab} className="product-detail-enter">
            {tab === "overview" ? <ProductOverview product={current.data} /> : tab === "variants" ? <ProductVariants product={current.data} /> : <ProductSpecifications product={current.data} />}
          </div>}
        </div>
        <footer className="flex shrink-0 items-center justify-end gap-2 border-t border-slate-200 bg-white px-5 py-3 sm:px-6"><button type="button" onClick={onClose} className={BUTTON_CLASS}>Đóng</button></footer>
      </div>
    </dialog>
  );
}

// ============================================================
// 3.3. PRODUCT UPDATE - VALIDATION & DRAFT
// ============================================================

type EditRule = "string" | "strings" | "integer" | "boolean" | "stringOrStrings";
type GroupRules = Record<string, EditRule>;
const editStrings = (...fields: string[]): GroupRules => Object.fromEntries(fields.map((field) => [field, "string" as const]));
const editArrays = (...fields: string[]): GroupRules => Object.fromEntries(fields.map((field) => [field, "strings" as const]));
// Đồng bộ whitelist và kiểu dữ liệu với product_update.validation.ts.
const EDIT_COMMON = {
  specifications: editStrings('chip', 'ram', 'storage', 'rearCamera', 'frontCamera', 'battery'),
  connectivity: {
    ...editStrings('mobileNetwork', 'simType', 'voiceCallSupport', 'bluetooth', 'connectorPort', 'headphoneJack', 'otherConnectivity'),
    ...editArrays('wifi', 'gps'),
  },
  designAndMaterials: editStrings('designType', 'materials', 'dimensions', 'weight', 'releaseDate'),
};
const EDIT_SPEC_RULES: Record<Exclude<ProductKind, "other">, Partial<Record<SpecGroup, GroupRules>>> = {
  phone: {
    ...EDIT_COMMON,
    performanceAndStorage: editStrings('os', 'cpu', 'cpuSpeed', 'gpu', 'ram', 'internalStorage', 'usableStorage', 'contactsStorage'),
    cameraAndScreen: {
      ...editStrings('rearCameraResolution', 'frontCameraResolution', 'screenTechnology', 'screenResolution', 'screenSize', 'refreshRate', 'maxBrightness', 'touchScreenGlass'),
      ...editArrays('rearVideoRecording', 'rearCameraFeatures', 'frontCameraFeatures'),
      rearFlashlight: 'boolean',
    },
    batteryAndCharge: { ...editStrings('batteryType', 'maxChargingPower', 'batteryLife'), ...editArrays('batteryFeatures') },
    utilities: {
      ...editStrings('waterResistance', 'advancedSecurity'),
      ...editArrays('supportedVideoFormats', 'supportedAudioFormats', 'specialFeatures'),
      audioRecording: 'stringOrStrings',
    },
  },
  laptop: {
    specifications: EDIT_COMMON.specifications,
    processor: { ...editStrings('cpuTechnology', 'cpuSpeed'), cpuCores: 'integer', cpuThreads: 'integer' },
    graphics: editStrings('graphicsCard'),
    memoryAndStorage: editStrings('ram', 'ramType', 'ramBusSpeed', 'maxRamCapacity', 'storage'),
    display: { ...editStrings('screenSize', 'resolution', 'panelType', 'refreshRate', 'colorCoverage'), ...editArrays('screenTechnology') },
    connectivityAndExpansion: {
      ...editStrings('memoryCardSlot', 'webcam', 'keyboardBacklight', 'security', 'cooling'),
      ...editArrays('ports', 'wirelessConnectivity', 'audioTechnology'),
    },
    dimensionsAndBattery: {
      ...editStrings('battery', 'operatingSystem', 'dimensions', 'weight', 'material'), releaseYear: 'integer',
    },
  },
  tablet: {
    ...EDIT_COMMON,
    screen: editStrings('screenTechnology', 'screenSize'),
    operatingSystemAndCpu: editStrings('operatingSystem', 'cpu', 'cpuSpeed', 'gpu'),
    memoryAndStorage: editStrings('randomAccessMemory', 'usableStorage', 'externalMemoryCard', 'storage'),
    rearCamera: editArrays('rearVideoRecording', 'rearCameraFeatures'),
    frontCamera: editStrings('frontCameraFeatures'),
    batteryAndCharge: editStrings('batteryType', 'maxChargingPower', 'batteryCapacity', 'batteryTechnology', 'chargerIncluded'),
    utilities: { ...editStrings('waterResistance', 'radio'), ...editArrays('specialFeatures'), audioRecording: 'stringOrStrings' },
  },
};

type EditableKind = Exclude<ProductKind, "other">;
type SummaryField = "screenTech" | "screenSize" | "ram" | "ssd";
type DraftImage = { key: string; type: "stored"; name: string } | { key: string; type: "new"; file: File; preview: string };
type DraftVariant = { price: string; images: DraftImage[] };
type SpecInput = { text: string; mode: Exclude<EditRule, "stringOrStrings"> };
type EditSpecField = { group: SpecGroup; field: string; label: string; rule: EditRule };
type EditSpecSection = { key: SpecGroup; title: string; icon: typeof Settings2; fields: EditSpecField[] };
type ProductDraft = {
  name: string;
  slug: string;
  brandId: string;
  cover: DraftImage;
  summary: Record<SummaryField, string>;
  specs: Partial<Record<string, SpecInput>>;
  variants: DraftVariant[];
};
const MAX_PRODUCT_IMAGE_SIZE = 5 * 1024 * 1024;
const PRODUCT_IMAGE_MIMES = new Set(["image/png", "image/jpeg", "image/webp"]);
const SUMMARY_FIELDS: Record<EditableKind, SummaryField[]> = { phone: ["screenTech", "screenSize"], laptop: ["ram", "ssd"], tablet: ["screenTech", "screenSize"] };
const EDIT_LABEL_CLASS = "mb-1.5 block text-sm font-medium text-slate-700";
const TEXTAREA_CLASS = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm leading-6 text-slate-700 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100";

function storedImage(name: string, index: number): DraftImage {
  return { key: `stored-${index}`, type: "stored", name };
}

function makeProductDraft(product: ProductDetail): ProductDraft {
  return {
    name: product.name,
    slug: product.slug,
    brandId: product.brandId,
    cover: storedImage(product.image, 0),
    summary: { screenTech: product.screenTech ?? "", screenSize: product.screenSize ?? "", ram: product.ram ?? "", ssd: product.ssd ?? "" },
    specs: {},
    variants: product.variants.map((variant) => ({ price: String(variant.price ?? ""), images: (Array.isArray(variant.images) ? variant.images : []).map(storedImage) })),
  };
}

function getEditableSections(kind: EditableKind): EditSpecSection[] {
  const rules = EDIT_SPEC_RULES[kind];
  const definitions = CATEGORY_SPEC_SECTIONS[kind];
  const ordered = [...definitions.map((section) => section.key), ...SPEC_GROUPS.map(([key]) => key)];
  return [...new Set(ordered)].flatMap((key) => {
    const fields = rules[key];
    if (!fields) return [];
    const definition = definitions.find((item) => item.key === key);
    const keys = [...new Set([...(definition?.rows.map(([field]) => field) ?? []), ...Object.keys(fields)])];
    return [{ key, title: definition?.title ?? SPEC_GROUPS.find(([group]) => group === key)?.[1] ?? key, icon: definition?.icon ?? Settings2,
      fields: keys.filter((field) => Object.prototype.hasOwnProperty.call(fields, field)).map((field) => ({ group: key, field, label: definition?.rows.find(([name]) => name === field)?.[1] ?? specLabel(field), rule: fields[field] })) }];
  });
}

function initialSpecInput(value: unknown, rule: EditRule): SpecInput {
  const mode = rule === "stringOrStrings" ? (Array.isArray(value) ? "strings" : "string") : rule;
  const text = value == null ? "" : Array.isArray(value) ? value.join("\n") : String(value);
  return { mode, text };
}

function parseEditSpec(input: SpecInput, label: string): SpecificationPayloadValue {
  const value = input.text.trim();
  if (!value) return null; // Backend $unset chỉ đối với trường tùy chọn đã chỉnh sửa.
  if (input.mode === "boolean") {
    if (value === "true" || value === "false") return value === "true";
    throw new Error(`${label}: vui lòng chọn Có hoặc Không.`);
  }
  if (input.mode === "integer") return parseNonnegativeInteger(value, label);
  if (input.mode === "strings") {
    const items = input.text.split(/\r?\n/).map((item) => item.trim()).filter(Boolean);
    if (items.length > 200 || items.some((item) => item.length > 2000)) throw new Error(`${label}: tối đa 200 dòng, mỗi dòng không quá 2.000 ký tự.`);
    return items;
  }
  if (value.length > 2000) throw new Error(`${label}: tối đa 2.000 ký tự.`);
  return value;
}

function parseNonnegativeInteger(value: string, label: string): number {
  const number = Number(value);
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(number) || number < 0) throw new Error(`${label} phải là số nguyên không âm hợp lệ.`);
  return number;
}

function sameDraftImages(draft: DraftImage[], original: string[]): boolean {
  return draft.length === original.length && draft.every((item, index) => item.type === "stored" && item.name === original[index]);
}

// Chuẩn bị PATCH trước khi upload, chỉ gửi trường đã thay đổi.
function buildProductUpdatePlan(product: ProductDetail, draft: ProductDraft, kind: EditableKind, brands: BrandOption[]) {
  const payload: UpdateProductPayload = {};
  const name = draft.name.trim();
  const slug = draft.slug.trim();
  if (draft.name !== product.name) {
    if (!name || name.length > 250) throw new Error("Tên sản phẩm phải có từ 1 đến 250 ký tự.");
    if (name !== product.name) payload.name = name;
  }
  if (draft.slug !== product.slug) {
    if (slug.length > 250 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new Error("Slug chỉ gồm chữ thường, số và dấu gạch ngang, tối đa 250 ký tự.");
    if (slug !== product.slug) payload.slug = slug;
  }
  if (draft.brandId !== product.brandId) {
    if (!brands.some((brand) => brand.id === draft.brandId && brand.categoryId.includes(product.categoryId))) throw new Error("Vui lòng chọn thương hiệu thuộc danh mục sản phẩm.");
    payload.brandId = draft.brandId;
  }
  for (const field of SUMMARY_FIELDS[kind]) {
    const original = product[field] ?? "";
    const value = draft.summary[field];
    if (value === original) continue;
    if (value.trim().length > 250) throw new Error(`${specLabel(field)}: tối đa 250 ký tự.`);
    if (value.trim() !== original) payload[field] = value.trim() || null;
  }
  for (const section of getEditableSections(kind)) {
    for (const field of section.fields) {
      const edited = draft.specs[`${field.group}.${field.field}`];
      if (!edited) continue;
      const original = product[field.group]?.[field.field];
      const initial = initialSpecInput(original, field.rule);
      if (edited.text === initial.text && edited.mode === initial.mode) continue;
      const value = parseEditSpec(edited, `${section.title} · ${field.label}`);
      if (JSON.stringify(value) === JSON.stringify(original) || (value === null && !isPresent(original))) continue;
      const group = payload[field.group] ?? {};
      group[field.field] = value;
      payload[field.group] = group;
    }
  }
  const variantJobs: { patch: UpdateProductVariantPayload; images?: DraftImage[] }[] = [];
  for (const [index, original] of product.variants.entries()) {
    const edited = draft.variants[index];
    if (!edited) continue;
    const patch: UpdateProductVariantPayload = { sku: original.sku };
    const oldImages = Array.isArray(original.images) ? original.images : [];
    const imagesChanged = !sameDraftImages(edited.images, oldImages);
    if (edited.price !== String(original.price ?? "")) {
      const price = parseNonnegativeInteger(edited.price.trim(), `Giá SKU ${original.sku}`);
      if (price !== original.price) patch.price = price;
    }
    if (!imagesChanged && patch.price === undefined) continue;
    if (!original.sku || product.variants.filter((item) => item.sku === original.sku).length !== 1) throw new Error("SKU bị trùng hoặc không hợp lệ. Không thể cập nhật biến thể này.");
    if (imagesChanged && (!edited.images.length || edited.images.length > 20)) throw new Error(`SKU ${original.sku} cần từ 1 đến 20 ảnh.`);
    variantJobs.push({ patch, images: imagesChanged ? edited.images : undefined });
  }
  if (variantJobs.length > 200) throw new Error("Chỉ cập nhật tối đa 200 biến thể trong một lần lưu.");
  const cover = draft.cover.type === "new" ? draft.cover : undefined;
  if (!cover && !variantJobs.length && !Object.keys(payload).length) throw new Error("Chưa có thông tin thay đổi.");
  return { payload, cover, variantJobs };
}

// ============================================================
// 3.4. UPDATE UI - IMAGE INPUTS & SPECIFICATION EDITOR
// ============================================================

function DraftImagePreview({ image, kind, name, className }: { image: DraftImage; kind: ProductKind; name: string; className: string }) {
  if (image.type === "stored") return <ProductImage image={image.name} name={name} kind={kind} className={className} />;
  return <div className={`flex items-center justify-center overflow-hidden rounded-xl border border-blue-200 bg-white p-2 ${className}`}>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src={image.preview} alt={name} className="h-full w-full object-contain" />
  </div>;
}

function ImagePicker({ label, multiple = false, disabled, onFiles, compact = false }: { label: string; multiple?: boolean; disabled?: boolean; onFiles: (files: File[]) => void; compact?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  return <>
    <input ref={ref} type="file" accept="image/png,image/jpeg,image/webp" multiple={multiple} disabled={disabled} className="hidden" onChange={(event) => { const files = Array.from(event.currentTarget.files ?? []); event.currentTarget.value = ""; if (files.length) onFiles(files); }} />
    <button type="button" disabled={disabled} onClick={() => ref.current?.click()} className={compact ? "product-ui-button inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 hover:border-blue-300 hover:text-blue-700 disabled:opacity-50" : `${BUTTON_CLASS} border-dashed border-blue-300 text-blue-700 hover:bg-blue-50`}><UploadCloud className="h-4 w-4" />{label}</button>
  </>;
}

function EditSpecInput({ field, input, onChange }: { field: EditSpecField; input: SpecInput; onChange: (value: SpecInput) => void }) {
  const label = `${field.label}`;
  const id = `edit-spec-${field.group}-${field.field}`;
  return <div className="min-w-0">
    <label className={EDIT_LABEL_CLASS} htmlFor={id}>{label}</label>
    {field.rule === "stringOrStrings" && <select aria-label={`Kiểu dữ liệu ${label}`} className={`${INPUT_CLASS} mb-2`} value={input.mode} onChange={(event) => onChange({ ...input, mode: event.target.value === "strings" ? "strings" : "string" })}><option value="string">Văn bản</option><option value="strings">Danh sách (mỗi dòng một giá trị)</option></select>}
    {input.mode === "boolean" ? <select id={id} value={input.text} onChange={(event) => onChange({ ...input, text: event.target.value })} className={INPUT_CLASS}><option value="">Chưa có thông tin</option><option value="true">Có</option><option value="false">Không</option></select> :
      input.mode === "integer" ? <input id={id} type="text" inputMode="numeric" value={input.text} onChange={(event) => onChange({ ...input, text: event.target.value })} placeholder="Nhập số nguyên" className={INPUT_CLASS} /> :
      <textarea id={id} rows={input.mode === "strings" ? 4 : 2} value={input.text} onChange={(event) => onChange({ ...input, text: event.target.value })} placeholder={input.mode === "strings" ? "Mỗi dòng một giá trị" : "Chưa có thông tin"} className={TEXTAREA_CLASS} />}
    {input.mode === "strings" && <p className="mt-1 text-xs text-slate-500">Mỗi dòng tương ứng với một giá trị.</p>}
  </div>;
}

function ProductSpecificationEditor({ product, kind, values, onChange }: { product: ProductDetail; kind: EditableKind; values: ProductDraft["specs"]; onChange: (key: string, value: SpecInput) => void }) {
  const sections = getEditableSections(kind);
  const [openKeys, setOpenKeys] = useState<SpecGroup[]>([sections[0].key]);
  return <div className="space-y-4">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-semibold text-slate-900">Thông số kỹ thuật chung</h3><p className="mt-1 text-sm text-slate-500">Chỉnh sửa theo từng nhóm. Xóa nội dung của trường tùy chọn để bỏ thông số đó.</p></div><div className="flex gap-2"><button type="button" className={BUTTON_CLASS} onClick={() => setOpenKeys(sections.map((section) => section.key))}>Mở tất cả</button><button type="button" className={BUTTON_CLASS} onClick={() => setOpenKeys([])}>Thu gọn</button></div></div>
    <div className="grid items-start gap-4 md:grid-cols-2">{sections.map((section) => {
      const SectionIcon = section.icon;
      const open = openKeys.includes(section.key);
      const changed = section.fields.filter((field) => values[`${field.group}.${field.field}`] !== undefined).length;
      return <section key={section.key} className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <button type="button" aria-expanded={open} aria-controls={`edit-group-${section.key}`} onClick={() => setOpenKeys((old) => old.includes(section.key) ? old.filter((key) => key !== section.key) : [...old, section.key])} className={`flex w-full items-center gap-3 px-4 py-4 text-left transition-colors ${open ? "bg-blue-50/70" : "hover:bg-slate-50"}`}><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-blue-100 text-blue-700"><SectionIcon className="h-5 w-5" /></span><span className="flex-1 text-sm font-semibold text-slate-900">{section.title}{changed > 0 && <span className="mt-1 block text-xs font-normal text-blue-700">Đã thao tác {changed} trường</span>}</span><ChevronDown className={`h-4 w-4 text-slate-500 transition-transform ${open ? "rotate-180" : ""}`} /></button>
        {open && <div id={`edit-group-${section.key}`} className="space-y-4 border-t border-slate-100 p-4">{section.fields.map((field) => { const key = `${field.group}.${field.field}`; return <EditSpecInput key={key} field={field} input={values[key] ?? initialSpecInput(product[field.group]?.[field.field], field.rule)} onChange={(value) => onChange(key, value)} />; })}</div>}
      </section>;
    })}</div>
    <p className="rounded-xl border border-slate-200 bg-white p-3 text-xs leading-5 text-slate-500">Chỉ các thuộc tính được API cập nhật hỗ trợ mới có thể chỉnh sửa. Các thông số mở rộng khác được giữ nguyên và vẫn hiển thị trong chế độ xem chi tiết.</p>
  </div>;
}

function ProductToast({ message, onClose, error = false, insideDialog = false }: { message: string; onClose: () => void; error?: boolean; insideDialog?: boolean }) {
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; }, [onClose]);
  useEffect(() => { const timer = window.setTimeout(() => closeRef.current(), 4500); return () => window.clearTimeout(timer); }, [message]);
  const ToastIcon = error ? AlertCircle : CheckCircle2;
  return <div role={error ? "alert" : "status"} className={`${insideDialog ? "absolute" : "fixed"} right-4 top-4 z-[100] flex w-[calc(100%-2rem)] max-w-sm items-start gap-3 rounded-xl border bg-white p-4 shadow-xl ${error ? "border-red-200" : "border-emerald-200"}`}><ToastIcon className={`mt-0.5 h-5 w-5 shrink-0 ${error ? "text-red-600" : "text-emerald-600"}`} /><div className="min-w-0 flex-1"><p className="text-sm font-semibold text-slate-900">{error ? "Không thể lưu" : "Thành công"}</p><p className="mt-1 break-words text-sm text-slate-600">{message}</p></div><button type="button" aria-label="Đóng thông báo" onClick={onClose} className="relative grid h-8 w-8 shrink-0 place-items-center text-slate-500 hover:text-slate-900"><svg className="pointer-events-none absolute inset-0 h-8 w-8 -rotate-90" viewBox="0 0 36 36" fill="none"><circle cx="18" cy="18" r="15" stroke="currentColor" opacity=".16" strokeWidth="2"/><circle cx="18" cy="18" r="15" pathLength="100" stroke="currentColor" strokeWidth="2" strokeDasharray="100" className="product-toast-progress" /></svg><X className="h-4 w-4" /></button></div>;
}

// ============================================================
// 3.5. EDIT FORM - LAZY UPLOAD, PATCH & RETRY
// ============================================================

// ============================================================
// 3.5.1. CREATE / DELETE VARIANT - IMMEDIATE API ACTIONS
// ============================================================

type NewVariantDraft = {
  sku: string; slug: string; color: string; colorSlug: string;
  storage: string; ram: string; ssd: string; price: string;
  images: DraftImage[];
};

function emptyVariantDraft(): NewVariantDraft {
  return { sku: "", slug: "", color: "", colorSlug: "", storage: "", ram: "", ssd: "", price: "", images: [] };
}

function variantSlug(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

function buildNewVariant(product: ProductDetail, kind: EditableKind, draft: NewVariantDraft): CreateProductVariantPayload {
  function required(value: string, label: string, max = 250) {
    const trimmed = value.trim();
    if (!trimmed || trimmed.length > max) throw new Error(`${label} phải có từ 1 đến ${max} ký tự.`);
    return trimmed;
  }
  function validSlug(value: string, label: string) {
    const slug = required(value, label);
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new Error(`${label} chỉ gồm chữ thường, số và dấu gạch ngang.`);
    return slug;
  }
  if (product.variants.length >= 200) throw new Error("Sản phẩm chỉ hỗ trợ tối đa 200 biến thể.");
  const sku = required(draft.sku, "SKU", 200);
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(sku)) throw new Error("SKU chỉ chứa chữ, số, dấu chấm, gạch ngang hoặc gạch dưới.");
  const slug = validSlug(draft.slug, "Slug biến thể");
  if (product.variants.some((item) => item.sku === sku || item.slug === slug)) throw new Error("SKU hoặc slug biến thể đã tồn tại trong sản phẩm.");
  if (draft.images.length < 1 || draft.images.length > 20) throw new Error("Biến thể cần từ 1 đến 20 ảnh.");
  return {
    sku, slug, color: required(draft.color, "Màu sắc"), colorSlug: validSlug(draft.colorSlug, "Slug màu"),
    price: parseNonnegativeInteger(draft.price.trim(), "Giá bán"), images: [],
    ...(kind === "laptop" ? { ram: required(draft.ram, "RAM"), ssd: required(draft.ssd, "SSD") } : { storage: required(draft.storage, "Dung lượng lưu trữ") }),
  };
}

// Đồng bộ theo SKU, không dựa vào index cũ sau khi $push / $pull.
// Giữ lại giá và ảnh đang chỉnh sửa của các SKU còn tồn tại.
function reconcileVariantDrafts(previous: ProductDetail, next: ProductDetail, draft: ProductDraft): ProductDraft {
  const previousBySku = new Map(previous.variants.map((variant, index) => [variant.sku, { variant, edited: draft.variants[index] }]));
  const fresh = makeProductDraft(next);
  return {
    ...draft,
    variants: next.variants.map((variant, index) => {
      const prior = previousBySku.get(variant.sku);
      const nextDraft = fresh.variants[index];
      if (!prior?.edited) return nextDraft;
      return {
        price: prior.edited.price !== String(prior.variant.price ?? "") ? prior.edited.price : nextDraft.price,
        images: !sameDraftImages(prior.edited.images, Array.isArray(prior.variant.images) ? prior.variant.images : []) ? prior.edited.images : nextDraft.images,
      };
    }),
  };
}

function NewVariantEditor({ product, kind, value, onChange, onFiles, onRemove, onCancel, onCreate, busy }: {
  product: ProductDetail; kind: EditableKind; value: NewVariantDraft;
  onChange: (patch: Partial<NewVariantDraft>) => void; onFiles: (files: File[]) => void;
  onRemove: (index: number) => void; onCancel: () => void; onCreate: () => void; busy: boolean;
}) {
  function generateIdentifiers() {
    const colorSlug = variantSlug(value.color);
    const config = kind === "laptop" ? [value.ram, value.ssd] : [value.storage];
    const slug = variantSlug([product.slug, ...config, colorSlug].join("-"));
    onChange({ colorSlug, slug, sku: slug.toUpperCase() });
  }
  const fields: { key: "color" | "colorSlug" | "sku" | "slug" | "storage" | "ram" | "ssd" | "price"; label: string; placeholder: string; max: number }[] = [
    { key: "color", label: "Màu sắc", placeholder: "Bạc", max: 250 },
    ...(kind === "laptop" ? [{ key: "ram" as const, label: "RAM", placeholder: "16GB", max: 250 }, { key: "ssd" as const, label: "SSD", placeholder: "512GB", max: 250 }] : [{ key: "storage" as const, label: "Dung lượng lưu trữ", placeholder: "256GB", max: 250 }]),
    { key: "price", label: "Giá bán (VNĐ)", placeholder: "19990000", max: 16 },
    { key: "colorSlug", label: "Slug màu", placeholder: "bac", max: 250 },
    { key: "sku", label: "SKU", placeholder: "MODEL-256GB-BAC", max: 200 },
    { key: "slug", label: "Slug biến thể", placeholder: "model-256gb-bac", max: 250 },
  ];
  return <section className="space-y-4 rounded-2xl border border-blue-200 bg-white p-4 shadow-sm sm:p-5" aria-labelledby="new-variant-title">
    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
      <div><h3 id="new-variant-title" className="flex items-center gap-2 font-semibold text-blue-800"><Plus className="h-5 w-5" />Thêm biến thể mới</h3><p className="mt-1 text-sm text-slate-500">Nhập cấu hình, giá bán và hình ảnh cho SKU mới.</p></div>
      <button type="button" disabled={busy} onClick={generateIdentifiers} className={BUTTON_CLASS}>Tạo SKU & slug</button>
    </div>
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{fields.map(({ key, label, placeholder, max }) => <label key={key} className="block min-w-0"><span className={EDIT_LABEL_CLASS}>{label} <span className="text-red-500">*</span></span><input type="text" inputMode={key === "price" ? "numeric" : undefined} maxLength={max} value={value[key]} onChange={(event) => onChange({ [key]: event.target.value })} placeholder={placeholder} className={INPUT_CLASS} /></label>)}</div>
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4"><div><h4 className="text-sm font-semibold text-slate-800">Hình ảnh ({value.images.length}/20)</h4><p className="mt-1 text-xs text-slate-500">PNG, JPEG, WebP · tối đa 5 MB mỗi ảnh.</p></div><ImagePicker label="Chọn ảnh biến thể" multiple disabled={busy || value.images.length >= 20} onFiles={onFiles} /></div>
    {value.images.length ? <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{value.images.map((image, index) => <div key={image.key} className="min-w-0 space-y-2 rounded-xl border border-slate-200 p-2"><DraftImagePreview image={image} name={`${product.name} - ảnh ${index + 1}`} kind={kind} className="h-28 w-full sm:h-36" /><div className="flex items-center justify-between gap-2"><span className="truncate text-xs text-slate-500">{image.type === "new" ? image.file.name : image.name}</span><button type="button" disabled={busy} aria-label={`Bỏ ảnh ${index + 1}`} onClick={() => onRemove(index)} className="rounded-lg p-2 text-red-600 hover:bg-red-50"><Trash2 className="h-4 w-4" /></button></div></div>)}</div> : <p className="rounded-xl border border-dashed border-slate-200 p-5 text-center text-sm text-slate-500">Chưa chọn ảnh biến thể.</p>}
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4"><p className="max-w-md text-xs leading-5 text-slate-500">Biến thể được thêm ngay khi xác nhận. Các chỉnh sửa khác vẫn chờ Lưu thay đổi.</p><div className="flex flex-wrap gap-2"><button type="button" disabled={busy} className={BUTTON_CLASS} onClick={onCancel}>Hủy thêm</button><button type="button" disabled={busy} onClick={onCreate} className={PRIMARY_CLASS}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}Thêm biến thể</button></div></div>
  </section>;
}

function ProductEditForm({ product: initialProduct, kind, brands, discard, setDiscard, onBusyChange, onClose, onSaved, onVariantsChanged }: { product: ProductDetail; kind: EditableKind; brands: BrandOption[]; discard: boolean; setDiscard: (value: boolean) => void; onBusyChange: (busy: boolean) => void; onClose: () => void; onSaved: (message: string) => void; onVariantsChanged: () => void }) {
  const [product, setProduct] = useState(initialProduct);
  const [draft, setDraft] = useState(() => makeProductDraft(initialProduct));
  const [newVariant, setNewVariant] = useState<NewVariantDraft | null>(null);
  const [deleteSku, setDeleteSku] = useState<string | null>(null);
  const variantActionOpen = newVariant !== null || deleteSku !== null;
  const variantActionRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (variantActionOpen) variantActionRef.current?.scrollIntoView({ block: "nearest", behavior: "auto" });
  }, [variantActionOpen]);
  const [tab, setTab] = useState<DetailTab>("overview");
  const [keyword, setKeyword] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [toast, setToast] = useState<{ message: string; key: number; error?: boolean } | null>(null);
  const busyRef = useRef(false);
  const serial = useRef(0);
  const previewUrls = useRef(new Set<string>());
  const uploadedFiles = useRef(new Map<File, string>());
  const compatibleBrands = brands.filter((brand) => brand.categoryId.includes(product.categoryId));

  useEffect(() => {
    const urls = previewUrls.current;
    const uploads = uploadedFiles.current;
    return () => { urls.forEach((url) => URL.revokeObjectURL(url)); urls.clear(); uploads.clear(); };
  }, []);

  function reportError(message: string) {
    setError(message);
    setToast({ message, key: ++serial.current, error: true });
  }

  function makeNewImages(files: File[]): DraftImage[] {
    for (const file of files) {
      if (!PRODUCT_IMAGE_MIMES.has(file.type)) throw new Error("Chỉ hỗ trợ ảnh PNG, JPEG và WebP.");
      if (!file.size || file.size > MAX_PRODUCT_IMAGE_SIZE) throw new Error(`Ảnh ${file.name} phải có dung lượng từ 1 byte đến 5 MB.`);
    }
    return files.map((file) => {
      const preview = URL.createObjectURL(file);
      previewUrls.current.add(preview);
      return { key: `new-${++serial.current}`, type: "new" as const, file, preview };
    });
  }

  function releaseImage(image: DraftImage) {
    if (image.type === "new") { URL.revokeObjectURL(image.preview); previewUrls.current.delete(image.preview); uploadedFiles.current.delete(image.file); }
  }

  function changeCover(files: File[]) {
    if (busyRef.current || !files.length) return;
    try { const [cover] = makeNewImages(files.slice(0, 1)); releaseImage(draft.cover); setDraft((old) => ({ ...old, cover })); setError(""); } catch (err) { reportError(getErrorMessage(err)); }
  }

  function resetCover() {
    if (busyRef.current) return;
    releaseImage(draft.cover);
    setDraft((old) => ({ ...old, cover: storedImage(product.image, 0) }));
  }

  function updateVariant(index: number, patch: Partial<DraftVariant>) {
    if (busyRef.current) return;
    setDraft((old) => ({ ...old, variants: old.variants.map((item, i) => i === index ? { ...item, ...patch } : item) }));
  }

  function changeVariantImages(index: number, files: File[], replaceIndex?: number) {
    if (busyRef.current || !files.length) return;
    const current = draft.variants[index].images;
    if (replaceIndex === undefined && current.length + files.length > 20) { reportError("Mỗi biến thể được lưu tối đa 20 ảnh."); return; }
    try {
      const added = makeNewImages(replaceIndex === undefined ? files : files.slice(0, 1));
      if (replaceIndex !== undefined) {
        const previous = current[replaceIndex];
        if (previous) releaseImage(previous);
        updateVariant(index, { images: current.map((image, i) => i === replaceIndex ? added[0] : image) });
      } else updateVariant(index, { images: [...current, ...added] });
      setError("");
    } catch (err) { reportError(getErrorMessage(err)); }
  }

  function removeVariantImage(index: number, imageIndex: number) {
    if (busyRef.current) return;
    const images = draft.variants[index].images;
    if (images.length <= 1) { reportError("Mỗi biến thể phải còn ít nhất một ảnh. Hãy thay thế ảnh thay vì xóa."); return; }
    releaseImage(images[imageIndex]);
    updateVariant(index, { images: images.filter((_, i) => i !== imageIndex) });
  }

  function cancelNewVariant() {
    if (busyRef.current) return;
    newVariant?.images.forEach(releaseImage);
    setNewVariant(null);
    setError("");
  }

  function addNewVariantImages(files: File[]) {
    if (busyRef.current || !newVariant) return;
    if (newVariant.images.length + files.length > 20) { reportError("Mỗi biến thể được lưu tối đa 20 ảnh."); return; }
    try {
      const added = makeNewImages(files);
      setNewVariant((old) => old ? { ...old, images: [...old.images, ...added] } : old);
      setError("");
    } catch (err) { reportError(getErrorMessage(err)); }
  }

  function removeNewVariantImage(index: number) {
    if (busyRef.current || !newVariant) return;
    const image = newVariant.images[index];
    if (image) releaseImage(image);
    setNewVariant((old) => old ? { ...old, images: old.images.filter((_, i) => i !== index) } : old);
  }

  // API trả về snapshot mới, không thay thế các trường thông tin chung đang chỉnh sửa.
  async function applyVariantResult(data: unknown, message: string, deletedSku?: string) {
    function readVariants(value: unknown): ProductVariant[] | null {
      if (!value || typeof value !== "object") return null;
      const row = value as Partial<ProductDetail>;
      if (row._id !== product._id || !Array.isArray(row.variants) || !row.variants.length) return null;
      if (!row.variants.every((item) => item && typeof item.sku === "string" && item.sku && Number.isSafeInteger(item.price) && item.price >= 0 && Array.isArray(item.images) && item.images.every((image) => typeof image === "string"))) return null;
      if (new Set(row.variants.map((item) => item.sku)).size !== row.variants.length) return null;
      return row.variants;
    }
    let variants = readVariants(data);
    if (!variants) {
      // Tương thích nếu response chỉ trả message thay vì danh sách biến thể.
      try {
        const detail = await adminProductService.getProductDetail(product._id);
        variants = detail?.success === true ? readVariants(detail.data) : null;
      } catch { /* API thao tác đã thành công, chỉ lỗi đồng bộ. */ }
    }
    onVariantsChanged();
    if (!variants) {
      // Không cho phép tiếp tục sửa theo index cũ khi dữ liệu không đồng bộ.
      onSaved(`${message} Không thể đồng bộ chi tiết; vui lòng mở lại sản phẩm. Các chỉnh sửa khác chưa được lưu.`);
      return;
    }
    const prices = variants.map((item) => item.price);
    const next = { ...product, variants, variantCount: variants.length, minPrice: Math.min(...prices), maxPrice: Math.max(...prices) };
    const nextDraft = reconcileVariantDrafts(product, next, draft);
    // Giải phóng preview không còn được dùng sau khi xóa hoặc đồng bộ.
    const retained = new Set(nextDraft.variants.flatMap((item) => item.images));
    draft.variants.forEach((item) => item.images.forEach((image) => { if (!retained.has(image)) releaseImage(image); }));
    if (deletedSku) setDeleteSku(null);
    setProduct(next);
    setDraft(nextDraft);
    setToast({ message, key: ++serial.current });
  }

  async function handleCreateVariant() {
    if (busyRef.current || !newVariant || deleteSku || discard) return;
    setError(""); setToast(null);
    let payload: CreateProductVariantPayload;
    try { payload = buildNewVariant(product, kind, newVariant); }
    catch (err) { reportError(getErrorMessage(err, "Dữ liệu biến thể không hợp lệ.")); return; }
    busyRef.current = true; onBusyChange(true); setBusy(true);
    try {
      for (const image of newVariant.images) {
        if (image.type === "stored") { payload.images.push(image.name); continue; }
        const cached = uploadedFiles.current.get(image.file);
        if (cached) { payload.images.push(cached); continue; }
        setProgress(`Đang tải ảnh ${payload.images.length + 1}/${newVariant.images.length}...`);
        const response = await adminProductService.uploadProductImage(product._id, image.file);
        const fileName = response?.data?.fileName;
        if (response?.success !== true || typeof fileName !== "string" || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,180}\.webp$/i.test(fileName)) throw new Error(response?.message || "API upload không trả về tên ảnh hợp lệ.");
        uploadedFiles.current.set(image.file, fileName);
        payload.images.push(fileName);
      }
      setProgress("Đang thêm biến thể...");
      const response = await adminProductService.createProductVariant(product._id, payload);
      if (response?.success !== true) throw new Error(response?.message || "Không thể thêm biến thể.");
      newVariant.images.forEach(releaseImage);
      setNewVariant(null);
      setKeyword("");
      await applyVariantResult(response.data, response.message || "Thêm biến thể thành công.");
    } catch (err) { reportError(getErrorMessage(err, "Không thể thêm biến thể.")); }
    finally { busyRef.current = false; onBusyChange(false); setBusy(false); setProgress(""); }
  }

  async function handleDeleteVariant() {
    if (busyRef.current || !deleteSku || newVariant || discard) return;
    if (product.variants.length <= 1) { reportError("Không thể xóa biến thể cuối cùng của sản phẩm."); return; }
    if (product.variants.filter((item) => item.sku === deleteSku).length !== 1) { reportError("SKU không tồn tại hoặc bị trùng. Vui lòng mở lại sản phẩm."); return; }
    setError(""); setToast(null);
    busyRef.current = true; onBusyChange(true); setBusy(true); setProgress("Đang xóa biến thể...");
    try {
      const response = await adminProductService.deleteProductVariant(product._id, deleteSku);
      if (response?.success !== true) throw new Error(response?.message || "Không thể xóa biến thể.");
      await applyVariantResult(response.data, response.message || "Xóa biến thể thành công.", deleteSku);
    } catch (err) { reportError(getErrorMessage(err, "Không thể xóa biến thể.")); }
    finally { busyRef.current = false; onBusyChange(false); setBusy(false); setProgress(""); }
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busyRef.current || variantActionOpen) return;
    setError(""); setToast(null); setDiscard(false);
    let plan: ReturnType<typeof buildProductUpdatePlan>;
    try { plan = buildProductUpdatePlan(product, draft, kind, compatibleBrands); } catch (err) { reportError(getErrorMessage(err, "Dữ liệu cập nhật không hợp lệ.")); return; }
    busyRef.current = true; onBusyChange(true); setBusy(true);
    const files = new Set<File>();
    if (plan.cover) files.add(plan.cover.file);
    for (const job of plan.variantJobs) for (const image of job.images ?? []) if (image.type === "new") files.add(image.file);
    const remaining = [...files].filter((file) => !uploadedFiles.current.has(file)).length;
    let done = 0;
    let savedMessage = "";
    try {
      async function resolveImage(image: DraftImage): Promise<string> {
        if (image.type === "stored") return image.name;
        const cached = uploadedFiles.current.get(image.file);
        if (cached) return cached;
        setProgress(`Đang tải ảnh ${done + 1}/${remaining}...`);
        const response = await adminProductService.uploadProductImage(product._id, image.file);
        const fileName = response?.data?.fileName;
        if (response?.success !== true || typeof fileName !== "string" || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,180}\.webp$/i.test(fileName)) throw new Error(response?.message || "API upload không trả về tên ảnh hợp lệ.");
        uploadedFiles.current.set(image.file, fileName); done += 1;
        return fileName;
      }
      if (plan.cover) plan.payload.image = await resolveImage(plan.cover);
      for (const job of plan.variantJobs) {
        if (job.images) {
          const images: string[] = [];
          for (const image of job.images) images.push(await resolveImage(image));
          job.patch.images = images;
        }
      }
      if (plan.variantJobs.length) plan.payload.variants = plan.variantJobs.map((job) => job.patch);
      setProgress("Đang lưu thông tin sản phẩm...");
      const response = await adminProductService.updateProduct(product._id, plan.payload);
      if (response?.success !== true) throw new Error(response?.message || "Không thể cập nhật sản phẩm.");
      savedMessage = response.message || "Cập nhật sản phẩm thành công.";
    } catch (err) {
      reportError(getErrorMessage(err, "Không thể cập nhật sản phẩm."));
    } finally {
      busyRef.current = false; setBusy(false); onBusyChange(false); setProgress("");
    }
    if (savedMessage) onSaved(savedMessage);
  }

  const tabs = [{ id: "overview" as const, label: "Thông tin chung", icon: Info }, { id: "variants" as const, label: "Biến thể", icon: Layers3 }, { id: "specifications" as const, label: "Thông số kỹ thuật", icon: Settings2 }];
  const normalized = keyword.trim().toLocaleLowerCase("vi");
  const visibleVariants = product.variants.map((variant, index) => ({ variant, index })).filter(({ variant }) => !normalized || [variant.sku, variant.color, variant.storage, variant.ram, variant.ssd].some((value) => value?.toLocaleLowerCase("vi").includes(normalized)));
  return <form onSubmit={handleSave} noValidate className="flex min-h-0 flex-1 flex-col overflow-hidden">
    {toast && <ProductToast key={toast.key} message={toast.message} error={toast.error} insideDialog onClose={() => setToast(null)} />}
    <nav aria-label="Chỉnh sửa sản phẩm" className="flex shrink-0 gap-1 overflow-x-auto border-b border-slate-200 bg-white px-3 sm:px-6">{tabs.map(({ id, label, icon: TabIcon }) => <button key={id} type="button" disabled={busy || variantActionOpen} aria-pressed={tab === id} onClick={() => setTab(id)} className={`flex shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-3 py-3.5 text-sm font-medium transition-colors disabled:opacity-60 ${tab === id ? "border-blue-600 text-blue-700" : "border-transparent text-slate-500 hover:bg-slate-50"}`}><TabIcon className="h-4 w-4" />{label}{id === "variants" && <span className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">{product.variants.length}</span>}</button>)}</nav>
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-slate-50 p-4 sm:p-6" style={{ scrollbarWidth: "thin" }}>
      <fieldset disabled={busy} className="min-w-0 space-y-4 disabled:opacity-70">
        {tab === "overview" && <div className="product-detail-enter grid items-start gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5"><div><h3 className="font-semibold text-slate-900">Ảnh đại diện</h3><p className="mt-1 text-xs text-slate-500">PNG, JPEG, WebP · tối đa 5 MB</p></div><DraftImagePreview image={draft.cover} kind={kind} name={product.name} className="h-60 w-full" /><div className="flex flex-wrap gap-2"><ImagePicker label="Chọn ảnh mới" disabled={busy} onFiles={changeCover} />{draft.cover.type === "new" && <button type="button" className={BUTTON_CLASS} onClick={resetCover}>Dùng ảnh cũ</button>}</div>{draft.cover.type === "new" && <p className="break-all text-xs text-blue-700">Ảnh mới: {draft.cover.file.name} · sẽ upload khi lưu.</p>}</section>
          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5"><h3 className="font-semibold text-slate-900">Thông tin sản phẩm</h3><label className="block"><span className={EDIT_LABEL_CLASS}>Tên sản phẩm</span><input value={draft.name} maxLength={250} onChange={(event) => setDraft((old) => ({ ...old, name: event.target.value }))} className={INPUT_CLASS} /></label><label className="block"><span className={EDIT_LABEL_CLASS}>Slug</span><input value={draft.slug} maxLength={250} onChange={(event) => setDraft((old) => ({ ...old, slug: event.target.value }))} className={INPUT_CLASS} /><span className="mt-1 block text-xs text-slate-500">Thay đổi slug có thể ảnh hưởng đến đường dẫn sản phẩm cũ.</span></label><div className="grid gap-3 sm:grid-cols-2"><label className="block"><span className={EDIT_LABEL_CLASS}>Danh mục</span><input readOnly value={product.categoryName ?? product.category?.name ?? "Chưa xác định"} className={`${INPUT_CLASS} bg-slate-100`} /></label><label className="block"><span className={EDIT_LABEL_CLASS}>Thương hiệu</span><select value={draft.brandId} onChange={(event) => setDraft((old) => ({ ...old, brandId: event.target.value }))} disabled={!compatibleBrands.length || busy} className={`${INPUT_CLASS} disabled:bg-slate-100`}>{!compatibleBrands.some((item) => item.id === product.brandId) && <option value={product.brandId}>{product.brandName ?? product.brand?.name ?? "Thương hiệu hiện tại"}</option>}{compatibleBrands.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>{!compatibleBrands.length && <span className="mt-1 block text-xs text-slate-500">Không có danh sách thương hiệu phù hợp; giữ nguyên thương hiệu.</span>}</label></div><div className="grid gap-3 sm:grid-cols-2">{SUMMARY_FIELDS[kind].map((field) => <label key={field} className="block"><span className={EDIT_LABEL_CLASS}>{specLabel(field)}</span><input maxLength={250} value={draft.summary[field]} onChange={(event) => setDraft((old) => ({ ...old, summary: { ...old.summary, [field]: event.target.value } }))} placeholder="Chưa có thông tin" className={INPUT_CLASS} /></label>)}</div></section>
        </div>}
        {tab === "variants" && <div className="product-detail-enter space-y-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-semibold text-slate-900">Quản lý biến thể</h3><p className="mt-1 text-sm text-slate-500">{product.variants.length} biến thể · {formatCurrency(product.minPrice)}{product.maxPrice !== product.minPrice ? ` – ${formatCurrency(product.maxPrice)}` : ""}</p></div><div className="flex w-full flex-wrap gap-2 sm:w-auto"><input type="search" aria-label="Tìm kiếm biến thể" value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder="Tìm SKU, màu sắc, RAM..." className={`${INPUT_CLASS} sm:w-60`} /><button type="button" className={PRIMARY_CLASS} disabled={busy || variantActionOpen || discard || product.variants.length >= 200} onClick={() => { setNewVariant(emptyVariantDraft()); setError(""); setToast(null); }}><Plus className="h-4 w-4" />Thêm biến thể</button></div></div>
          {variantActionOpen && <div ref={variantActionRef} className="space-y-3">
          {newVariant && <NewVariantEditor product={product} kind={kind} value={newVariant} busy={busy} onChange={(patch) => setNewVariant((old) => old ? { ...old, ...patch } : old)} onFiles={addNewVariantImages} onRemove={removeNewVariantImage} onCancel={cancelNewVariant} onCreate={() => void handleCreateVariant()} />}
          {deleteSku && <section className="space-y-3 rounded-2xl border border-red-200 bg-white p-4" role="alert"><div className="flex items-start gap-3"><AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" /><div><h4 className="font-semibold text-red-800">Xác nhận xóa biến thể</h4><p className="mt-1 break-all text-sm text-slate-700">SKU: {deleteSku}</p><p className="mt-2 text-sm leading-6 text-slate-600">Chỉ xóa SKU chưa phát sinh tồn kho hoặc đơn hàng. Thao tác không thể hoàn tác; ảnh vật lý không bị xóa. Thay đổi chưa lưu của SKU này sẽ bị bỏ.</p></div></div><div className="flex flex-wrap justify-end gap-2"><button type="button" disabled={busy} onClick={() => { setDeleteSku(null); setError(""); }} className={BUTTON_CLASS}>Không xóa</button><button type="button" disabled={busy || product.variants.length <= 1} onClick={() => void handleDeleteVariant()} className="product-ui-button inline-flex h-11 items-center gap-2 rounded-lg bg-red-600 px-4 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}Xác nhận xóa</button></div></section>}
          </div>}
          {product.variants.length === 1 && <p className="text-xs text-slate-500">Không thể xóa biến thể cuối cùng.</p>}
          {!visibleVariants.length && <p className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">Không có biến thể phù hợp.</p>}
          {visibleVariants.map(({ variant, index }) => { const edited = draft.variants[index]; return <article key={`${variant.sku}-${index}`} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5"><div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4"><div><h4 className="font-semibold text-slate-900">{[variant.color, variant.storage, variant.ram, variant.ssd].filter(Boolean).join(" · ") || "Biến thể"}</h4><p className="mt-1 break-all font-mono text-xs text-slate-500">{variant.sku}</p></div><label className="block w-full sm:w-52"><span className={EDIT_LABEL_CLASS}>Giá bán (VNĐ)</span><input type="text" inputMode="numeric" value={edited.price} onChange={(event) => updateVariant(index, { price: event.target.value })} className={INPUT_CLASS} /></label><button type="button" disabled={busy || variantActionOpen || discard || product.variants.length <= 1 || product.variants.filter((item) => item.sku === variant.sku).length !== 1} onClick={() => { setDeleteSku(variant.sku); setError(""); setToast(null); }} className="product-ui-button inline-flex h-10 items-center gap-2 self-end rounded-lg border border-red-200 bg-white px-3 text-sm font-medium text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40"><Trash2 className="h-4 w-4" />Xóa biến thể</button></div><div className="flex flex-wrap items-center justify-between gap-2"><span className="text-sm font-medium text-slate-700">Hình ảnh ({edited.images.length}/20)</span><ImagePicker label="Thêm ảnh" multiple disabled={busy || edited.images.length >= 20} onFiles={(files) => changeVariantImages(index, files)} /></div><div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{edited.images.map((image, imageIndex) => <div key={image.key} className="min-w-0 space-y-2 rounded-xl border border-slate-200 p-2"><DraftImagePreview image={image} kind={kind} name={`${product.name} - ${variant.color} - ${imageIndex + 1}`} className="h-28 w-full sm:h-36" /><p className="truncate text-xs text-slate-500" title={image.type === "stored" ? image.name : image.file.name}>{image.type === "new" ? "Ảnh mới · " + image.file.name : `Ảnh ${imageIndex + 1}`}</p><div className="flex flex-wrap items-center justify-between gap-1"><ImagePicker compact label="Thay ảnh" disabled={busy} onFiles={(files) => changeVariantImages(index, files, imageIndex)} /><button type="button" title="Xóa ảnh khỏi biến thể" aria-label={`Xóa ảnh ${imageIndex + 1} của ${variant.sku}`} onClick={() => removeVariantImage(index, imageIndex)} className="rounded-lg p-2 text-red-600 transition hover:bg-red-50"><Trash2 className="h-4 w-4" /></button></div></div>)}</div></article>; })}
        </div>}
        {tab === "specifications" && <ProductSpecificationEditor product={product} kind={kind} values={draft.specs} onChange={(key, value) => setDraft((old) => ({ ...old, specs: { ...old.specs, [key]: value } }))} />}
      </fieldset>
    </div>
    {error && <div role="alert" className="flex shrink-0 items-start gap-2 border-t border-red-100 bg-red-50 px-5 py-3 text-sm text-red-700"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /><p className="flex-1 break-words">{error}</p><button type="button" aria-label="Ẩn lỗi" onClick={() => setError("")}><X className="h-4 w-4" /></button></div>}
    <footer className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-5 py-3 sm:px-6">
      <p className="max-w-md text-xs leading-5 text-slate-500" aria-live="polite">{busy ? progress : discard ? "Hủy bỏ toàn bộ thay đổi chưa lưu?" : variantActionOpen ? "Hoàn tất hoặc hủy thao tác biến thể trước khi lưu sản phẩm." : "Thêm/xóa biến thể áp dụng ngay; các chỉnh sửa khác chỉ lưu khi nhấn Lưu thay đổi."}</p>
      <div className="ml-auto flex flex-wrap gap-2">{discard ? <><button type="button" className={BUTTON_CLASS} onClick={() => setDiscard(false)}>Tiếp tục chỉnh sửa</button><button type="button" className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700" onClick={onClose}>Bỏ thay đổi</button></> : <><button type="button" disabled={busy || variantActionOpen} className={BUTTON_CLASS} onClick={() => setDiscard(true)}>Hủy</button><button type="submit" disabled={busy || variantActionOpen} className={PRIMARY_CLASS}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}{busy ? "Đang xử lý..." : "Lưu thay đổi"}</button></>}</div>
    </footer>
  </form>;
}

// ============================================================
// 3.6. EDIT MODAL - FETCH DETAIL BEFORE EDITING
// ============================================================

function ProductEditModal({ product, brands, onClose, onSaved, onVariantsChanged }: { product: Product; brands: BrandOption[]; onClose: () => void; onSaved: (message: string) => void; onVariantsChanged: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const busyRef = useRef(false);
  const [busy, setBusy] = useState(false);
  const [discard, setDiscard] = useState(false);
  const [reload, setReload] = useState(0);
  const [result, setResult] = useState<DetailResult | null>(null);
  const current = result?.key === reload ? result : null;
  const detail = current?.status === "success" ? current.data : null;
  const id = product._id;
  const kind = detail ? getProductKind({ categorySlug: detail.categorySlug ?? detail.category?.slug ?? null, categoryId: detail.categoryId }) : "other";

  useEffect(() => {
    const dialog = dialogRef.current;
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (dialog && !dialog.open) dialog.showModal();
    return () => { if (dialog?.open) dialog.close(); if (trigger?.isConnected) trigger.focus({ preventScroll: true }); };
  }, []);
  useEffect(() => {
    let ignore = false;
    async function fetchDetail() {
      try {
        const response = await adminProductService.getProductDetail(id);
        if (response?.success !== true || response.data?._id !== id || !Array.isArray(response.data.variants)) throw new Error(response?.message || "Dữ liệu chi tiết sản phẩm không hợp lệ.");
        if (!ignore) setResult({ key: reload, status: "success", data: response.data as ProductDetail });
      } catch (err) { if (!ignore) setResult({ key: reload, status: "error", message: getErrorMessage(err, "Không thể tải chi tiết sản phẩm.") }); }
    }
    void fetchDetail();
    return () => { ignore = true; };
  }, [id, reload]);
  // Đóng modal ngay, trừ khi đang upload ảnh hoặc lưu sản phẩm.
  function close() {
    if (busyRef.current) return;
    onClose();
  }
  return <dialog ref={dialogRef} aria-labelledby="product-edit-title" onCancel={(event) => { event.preventDefault(); close(); }} className="product-detail-dialog fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-6xl overflow-hidden rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-900/45 backdrop:backdrop-blur-sm">
    <div className="relative flex max-h-[calc(100dvh-2rem)] min-h-0 flex-col">
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-5 py-4 sm:px-6"><div className="flex min-w-0 items-center gap-3"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-600"><Pencil className="h-5 w-5" /></span><div className="min-w-0"><h2 id="product-edit-title" className="text-lg font-semibold tracking-tight">Chỉnh sửa sản phẩm</h2><p className="mt-1 break-words text-sm text-slate-500">{detail?.name ?? product.name}</p></div></div><button type="button" autoFocus disabled={busy} onClick={close} aria-label="Đóng" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-40"><X className="h-5 w-5" /></button></header>
      {!current ? <div role="status" className="flex min-h-72 items-center justify-center gap-3 text-sm text-slate-500"><Loader2 className="h-7 w-7 animate-spin text-blue-600" />Đang tải dữ liệu chỉnh sửa...</div> : current.status === "error" ? <div role="alert" className="flex min-h-72 flex-col items-center justify-center gap-3 p-5 text-center"><AlertCircle className="h-9 w-9 text-red-500" /><p className="text-sm text-slate-700">{current.message}</p><button type="button" onClick={() => setReload((old) => old + 1)} className={PRIMARY_CLASS}>Thử lại</button></div> : kind === "other" ? <div className="p-8 text-center text-sm text-slate-600">Danh mục này chưa được API cập nhật hỗ trợ.</div> : <ProductEditForm key={id} product={current.data} kind={kind} brands={brands} discard={discard} setDiscard={setDiscard} onClose={close} onBusyChange={(value) => { busyRef.current = value; setBusy(value); }} onSaved={onSaved} onVariantsChanged={onVariantsChanged} />}
    </div>
  </dialog>;
}

// ============================================================
// 4. MAIN PAGE
// ============================================================

export default function ManageProductPage() {
  // 4.1. STATE
  const [filters, setFilters] = useState<Filters>({ ...EMPTY_FILTERS });
  const [query, setQuery] = useState<Query>({ ...EMPTY_FILTERS, page: 1, pageSize: 10 });
  const [reloadKey, setReloadKey] = useState(0);
  const [result, setResult] = useState<LoadState | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [successToast, setSuccessToast] = useState<{ message: string; key: number } | null>(null);
  const toastSequence = useRef(0);
  const [statsReloadKey, setStatsReloadKey] = useState(0);
  const [statsResult, setStatsResult] = useState<ProductStatsState | null>(null);
  const stats = statsResult?.key === statsReloadKey ? statsResult.values : null;


  // Danh mục và thương hiệu độc lập với phân trang sản phẩm.
  const [optionReloadKey, setOptionReloadKey] = useState(0);
  const [categoryResult, setCategoryResult] = useState<OptionResult<CategoryOption> | null>(null);
  const [brandResult, setBrandResult] = useState<OptionResult<BrandOption> | null>(null);
  const currentCategories = categoryResult?.key === optionReloadKey ? categoryResult : null;
  const currentBrands = brandResult?.key === optionReloadKey ? brandResult : null;
  const categoryLoading = currentCategories === null;
  const brandLoading = currentBrands === null;
  const categoryError = currentCategories?.status === "error" ? currentCategories.message : "";
  const brandError = currentBrands?.status === "error" ? currentBrands.message : "";
  const categoryOptions = currentCategories?.status === "success" ? currentCategories.data : [];
  const allBrands = currentBrands?.status === "success" ? currentBrands.data : [];
  const { search, categoryId, brandId, page, pageSize } = query;
  const requestKey = JSON.stringify([search, categoryId, brandId, page, pageSize, reloadKey]);
  const currentResult = result?.key === requestKey ? result : null;
  const loading = currentResult === null;
  const error = currentResult?.status === "error" ? currentResult.message : "";
  const response = currentResult?.status === "success" ? currentResult.response : null;
  const products = response?.data;
  const total = response?.total ?? 0;
  const totalPages = Math.max(1, response?.pagination.totalPages ?? 1);

  // 4.2. FETCH CATEGORY LIST & BRAND LIST
  // Hai request chạy độc lập, chỉ tải lại khi nhấn Làm mới / Thử lại.
  useEffect(() => {
    let ignore = false;

    async function fetchCategories() {
      try {
        const data = await adminProductService.getCategoryList();
        if (data?.success !== true || !Array.isArray(data.data)) {
          throw new Error(data?.message || "Dữ liệu danh mục không hợp lệ.");
        }
        const options = (data.data as CategoryOption[])
          .slice().sort((a, b) => a.name.localeCompare(b.name, "vi"));
        if (!ignore) setCategoryResult({ key: optionReloadKey, status: "success", data: options });
      } catch (err) {
        if (!ignore) setCategoryResult({ key: optionReloadKey, status: "error", message: getErrorMessage(err, "Không thể tải danh mục.") });
      }
    }

    async function fetchBrands() {
      try {
        const data = await adminProductService.getBrandList();
        if (data?.success !== true || !Array.isArray(data.data) ||
            !data.data.every((item: BrandOption) => Array.isArray(item.categoryId))) {
          throw new Error(data?.message || "Dữ liệu thương hiệu không hợp lệ.");
        }
        const options = (data.data as BrandOption[])
          .slice().sort((a, b) => a.name.localeCompare(b.name, "vi"));
        if (!ignore) setBrandResult({ key: optionReloadKey, status: "success", data: options });
      } catch (err) {
        if (!ignore) setBrandResult({ key: optionReloadKey, status: "error", message: getErrorMessage(err, "Không thể tải thương hiệu.") });
      }
    }

    void fetchCategories();
    void fetchBrands();
    return () => { ignore = true; };
  }, [optionReloadKey]);

  // 4.3. FETCH PRODUCT LIST (SERVER-SIDE FILTER & PAGINATION)
  useEffect(() => {
    let ignore = false;

    async function fetchProducts() {
      try {
        const data: ProductListResponse = await adminProductService.getProductList(
          search || undefined,
          categoryId || undefined,
          brandId || undefined,
          page,
          pageSize,
        );

        if (data?.success !== true || !Array.isArray(data.data) ||
            !Number.isSafeInteger(data.total) || data.total < 0 ||
            !Number.isSafeInteger(data.pagination?.totalPages) || data.pagination.totalPages < 0 ||
            data.pagination.currentPage !== page || data.pagination.pageSize !== pageSize) {
          throw new Error(data?.message && data.success !== true ? data.message : "Dữ liệu sản phẩm trả về không hợp lệ.");
        }
        if (ignore) return;

        // Nếu dữ liệu giảm và trang hiện tại không còn tồn tại, quay về trang cuối.
        const lastPage = Math.max(1, data.pagination.totalPages);
        if (page > lastPage) {
          setQuery((previous) => ({ ...previous, page: lastPage }));
          return;
        }

        setResult({ key: requestKey, status: "success", response: data });
      } catch (err) {
        if (!ignore) setResult({ key: requestKey, status: "error", message: getErrorMessage(err) });
      }
    }

    void fetchProducts();
    return () => { ignore = true; };
  }, [search, categoryId, brandId, page, pageSize, requestKey]);

  // 4.4. SUMMARY - FETCH GLOBAL PRODUCT COUNTS
  // Dùng total do Backend trả về, không đếm số dòng của trang hiện tại.
  // Các request độc lập: lỗi một danh mục không làm mất số liệu các danh mục khác.
  useEffect(() => {
    let ignore = false;

    async function fetchCount(card: (typeof PRODUCT_STAT_CARDS)[number]) {
      let value: ProductStatResult;
      try {
        const data: ProductListResponse = await adminProductService.getProductList(
          undefined, card.categoryId, undefined, 1, 10,
        );
        if (data?.success !== true || !Number.isSafeInteger(data.total) || data.total < 0) {
          throw new Error(data?.message || "Dữ liệu thống kê không hợp lệ.");
        }
        value = { status: "success", total: data.total };
      } catch (err) {
        value = { status: "error", message: getErrorMessage(err, "Không thể tải thống kê.") };
      }
      if (!ignore) {
        setStatsResult((previous) => ({
          key: statsReloadKey,
          values: {
            ...(previous?.key === statsReloadKey ? previous.values : {}),
            [card.key]: value,
          },
        }));
      }
    }

    for (const card of PRODUCT_STAT_CARDS) void fetchCount(card);
    return () => { ignore = true; };
  }, [statsReloadKey]);

  const displayed = products?.length ?? 0;

  // 4.5. PAGINATION
  const pageNumbers = useMemo(() => {
    const start = Math.max(1, Math.min(page - 2, totalPages - 4));
    const end = Math.min(totalPages, start + 4);
    return Array.from({ length: Math.max(0, end - start + 1) }, (_, index) => start + index);
  }, [page, totalPages]);

  const startIndex = (page - 1) * pageSize;
  const hasFilters = Boolean(search || categoryId || brandId);
  // Lọc danh sách thương hiệu đã tải theo danh mục đang chọn.
  const brandOptions = allBrands.filter((brand) =>
    !filters.categoryId || brand.categoryId.includes(filters.categoryId),
  );
  const selectedCategoryMissing = Boolean(filters.categoryId) &&
    !categoryOptions.some((item) => item.id === filters.categoryId);
  const selectedBrandMissing = Boolean(filters.brandId) &&
    !brandOptions.some((item) => item.id === filters.brandId);
  // Không gửi lại ID cũ nếu đã bị xóa hoặc không còn thuộc danh mục.
  const invalidSelection = selectedCategoryMissing || selectedBrandMissing;

  // 4.6. HANDLERS
  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (invalidSelection) return;
    setQuery((previous) => ({
      ...previous,
      search: filters.search.trim(),
      categoryId: filters.categoryId,
      brandId: filters.brandId.trim(),
      page: 1,
    }));
    setReloadKey((previous) => previous + 1);
  }

  function handleResetFilters() {
    setFilters({ ...EMPTY_FILTERS });
    setQuery((previous) => ({ ...previous, ...EMPTY_FILTERS, page: 1 }));
    setReloadKey((previous) => previous + 1);
  }

  function handleRefresh() {
    setReloadKey((previous) => previous + 1);
    setOptionReloadKey((previous) => previous + 1);
    setStatsReloadKey((previous) => previous + 1);
  }

  function handlePageChange(nextPage: number) {
    if (loading || error || nextPage < 1 || nextPage > totalPages || nextPage === page) return;
    setQuery((previous) => ({ ...previous, page: nextPage }));
  }

  // ============================================================
  // 5. PAGE UI
  // ============================================================
  return (
    <div className="min-h-screen bg-slate-50 p-4 md:p-6">
      <div className="mx-auto max-w-[1800px] space-y-6">
        {/* 5.1. PAGE HEADER */}
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Quản lý sản phẩm</h1>
            <p className="mt-1 text-sm text-slate-500">Theo dõi danh mục, thương hiệu, biến thể và giá bán sản phẩm trong hệ thống.</p>
          </div>
          <div className="flex flex-wrap gap-2">
          <button type="button" onClick={handleRefresh} disabled={loading} className={BUTTON_CLASS}>
            <Icon name="refresh" className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Làm mới
          </button>
            <Link href="/admin/manage-product/create" className={PRIMARY_CLASS}>
              <Plus className="h-4 w-4" /> Thêm sản phẩm
            </Link>
          </div>
        </div>

        {/* 5.2. PRODUCT STATISTICS */}
        <section aria-label="Thống kê sản phẩm toàn hệ thống" className="space-y-3">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {PRODUCT_STAT_CARDS.map((card) => {
              const StatIcon = card.icon;
              const value = stats?.[card.key];
              return (
                <article key={card.key} className="min-w-0 rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition-shadow hover:shadow-md">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-500">{card.label}</p>
                      <p aria-live="polite" className="mt-2 text-3xl font-bold tabular-nums tracking-tight text-slate-900">
                        {!value ? <Loader2 aria-label="Đang tải" className="h-7 w-7 animate-spin text-slate-400" /> : value.status === "success" ? formatNumber(value.total) : "—"}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">{value?.status === "error" ? "Không tải được số liệu" : "Sản phẩm trong hệ thống"}</p>
                    </div>
                    <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${card.color}`}><StatIcon className="h-6 w-6" aria-hidden="true" /></span>
                  </div>
                  {value?.status === "error" && <p role="alert" className="mt-3 break-words text-xs text-red-600">{value.message}</p>}
                </article>
              );
            })}
          </div>
          {PRODUCT_STAT_CARDS.some((card) => stats?.[card.key]?.status === "error") && (
            <button type="button" onClick={() => setStatsReloadKey((previous) => previous + 1)} className={`${BUTTON_CLASS} h-9 text-xs`}>
              <Icon name="refresh" className="h-4 w-4" /> Tải lại thống kê
            </button>
          )}
          {hasFilters && <p className="text-sm text-slate-500">Sản phẩm phù hợp bộ lọc: <span className="font-semibold tabular-nums text-slate-800">{response ? formatNumber(total) : "—"}</span></p>}
        </section>

        {/* 5.3. PRODUCT LIST */}
        <section aria-labelledby="product-list-heading" className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-200 p-5">
            <h2 id="product-list-heading" className="text-lg font-semibold text-slate-900">Danh sách sản phẩm</h2>
            <p className="mt-1 text-sm text-slate-500">Tìm kiếm và lọc sản phẩm theo danh mục hoặc thương hiệu.</p>
          </div>

          {/* SEARCH & FILTER: gửi tất cả điều kiện qua API */}
          <form onSubmit={handleSearch} className="grid gap-3 border-b border-slate-200 p-5 md:grid-cols-2 xl:grid-cols-[minmax(220px,1.25fr)_minmax(180px,0.85fr)_minmax(190px,0.9fr)_auto] xl:items-start">
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-slate-600">Tìm kiếm</span>
              <div className="relative">
                <Icon name="search" className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                <input type="search" maxLength={200} value={filters.search} onChange={(event) => setFilters((previous) => ({ ...previous, search: event.target.value }))} placeholder="Tên sản phẩm hoặc SKU..." className={`${INPUT_CLASS} pl-10`} />
              </div>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-slate-600">Danh mục</span>
              <select
                value={filters.categoryId}
                disabled={categoryLoading || Boolean(categoryError)}
                onChange={(event) => setFilters((previous) => ({ ...previous, categoryId: event.target.value, brandId: "" }))}
                className={`${INPUT_CLASS} disabled:cursor-not-allowed disabled:bg-slate-100`}
              >
                <option value="">{categoryLoading ? "Đang tải danh mục..." : categoryError ? "Không tải được danh mục" : "Tất cả danh mục"}</option>
                {selectedCategoryMissing && <option value={filters.categoryId} disabled>{categoryLoading || categoryError ? "Danh mục đang chọn" : "Danh mục không còn tồn tại"}</option>}
                {categoryOptions.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
            <div className="min-w-0">
              <label htmlFor="product-brand-filter" className="mb-1.5 block text-xs font-semibold text-slate-600">Thương hiệu</label>
              <div className="relative">
                <Icon name="brand" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <select
                  id="product-brand-filter"
                  value={filters.brandId}
                  disabled={brandLoading || Boolean(brandError)}
                  onChange={(event) => setFilters((previous) => ({ ...previous, brandId: event.target.value }))}
                  className={`${INPUT_CLASS} appearance-none pl-9 pr-9 disabled:cursor-not-allowed disabled:bg-slate-100`}
                >
                  <option value="">{brandLoading ? "Đang tải thương hiệu..." : brandError ? "Không tải được thương hiệu" : "Tất cả thương hiệu"}</option>
                  {selectedBrandMissing && <option value={filters.brandId} disabled>{brandLoading || brandError ? "Thương hiệu đang chọn" : "Thương hiệu không còn phù hợp"}</option>}
                  {brandOptions.map((brand) => (
                    <option key={brand.id} value={brand.id}>{brand.name}</option>
                  ))}
                </select>
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400">
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </div>
              {!brandLoading && !brandError && !brandOptions.length && (
                <p className="mt-1.5 text-xs text-slate-500">Không có thương hiệu phù hợp.</p>
              )}
            </div>
            <div className="flex gap-2 md:justify-end xl:pt-[22px]">
              <button type="submit" disabled={invalidSelection} className={`${PRIMARY_CLASS} flex-1 md:flex-none`}>Áp dụng</button>
              <button type="button" onClick={handleResetFilters} className={`${BUTTON_CLASS} flex-1 md:flex-none`}>Đặt lại</button>
            </div>
          </form>

          {(categoryError || brandError) && (
            <div role="alert" className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-100 bg-amber-50 px-5 py-3 text-sm text-amber-800">
              <div>
                {categoryError && <p>Danh mục: {categoryError}</p>}
                {brandError && <p>Thương hiệu: {brandError}</p>}
              </div>
              <button type="button" onClick={() => setOptionReloadKey((previous) => previous + 1)} className={BUTTON_CLASS}>Thử lại</button>
            </div>
          )}
          {invalidSelection && !categoryLoading && !brandLoading && !categoryError && !brandError && (
            <p role="alert" className="border-b border-amber-100 bg-amber-50 px-5 py-3 text-sm text-amber-800">Danh mục hoặc thương hiệu đã chọn không còn phù hợp. Vui lòng chọn lại hoặc đặt lại bộ lọc.</p>
          )}

          {/* RESULT INFORMATION */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
            <div aria-live="polite">
              <p className="text-sm text-slate-500">Kết quả: <span className="font-semibold text-slate-900">{response ? formatNumber(total) : "—"}</span> sản phẩm</p>
              {hasFilters && <p className="mt-1 text-xs text-slate-500">{[search && `Từ khóa: ${search}`, categoryId && (categoryOptions.find((item) => item.id === categoryId)?.name ?? "Danh mục đang chọn"), brandId && `Thương hiệu: ${allBrands.find((item) => item.id === brandId)?.name ?? "Đang chọn"}`].filter(Boolean).join(" · ")}</p>}
            </div>
            <select aria-label="Số sản phẩm trên mỗi trang" value={pageSize} onChange={(event) => setQuery((previous) => ({ ...previous, pageSize: Number(event.target.value), page: 1 }))} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-500">
              {[10, 20, 50, 100].map((size) => <option key={size} value={size}>{size} dòng / trang</option>)}
            </select>
          </div>

          {/* LOADING / ERROR / EMPTY / TABLE */}
          {loading ? (
            <div role="status" className="flex min-h-[300px] flex-col items-center justify-center gap-4 px-5">
              <div className="h-10 w-10 animate-spin rounded-full border-4 border-blue-100 border-t-blue-600" />
              <p className="text-sm text-slate-500">Đang tải danh sách sản phẩm...</p>
            </div>
          ) : error ? (
            <div role="alert" className="flex min-h-[300px] flex-col items-center justify-center gap-3 px-5 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-red-50 text-2xl font-bold text-red-600">!</div>
              <h3 className="font-semibold text-slate-900">Không thể tải dữ liệu</h3>
              <p className="max-w-lg text-sm text-red-600">{error}</p>
              <button type="button" onClick={handleRefresh} className={PRIMARY_CLASS}>Thử lại</button>
            </div>
          ) : !products?.length ? (
            <div className="flex min-h-[300px] flex-col items-center justify-center gap-3 px-5 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-slate-100 text-slate-400"><Icon name="box" className="h-8 w-8" /></div>
              <h3 className="font-semibold text-slate-900">Không tìm thấy sản phẩm</h3>
              <p className="text-sm text-slate-500">{hasFilters ? "Không có sản phẩm phù hợp với bộ lọc hiện tại." : "Chưa có sản phẩm trong hệ thống."}</p>
              {hasFilters && <button type="button" onClick={handleResetFilters} className={BUTTON_CLASS}>Xóa bộ lọc</button>}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1100px] text-left text-sm">
                <thead className="border-y border-blue-200 bg-blue-100">
                  <tr className="text-sm font-bold uppercase tracking-wide text-blue-950">
                    <th scope="col" className="w-16 px-5 py-4">STT</th>
                    <th scope="col" className="min-w-[250px] px-5 py-4">Sản phẩm</th>
                    <th scope="col" className="px-5 py-4">Danh mục</th>
                    <th scope="col" className="px-5 py-4">Thương hiệu</th>
                    <th scope="col" className="px-5 py-4 text-center">Biến thể</th>
                    <th scope="col" className="px-5 py-4 text-right">Giá bán</th>
                    <th scope="col" className="w-64 whitespace-nowrap px-5 py-4 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {products.map((product, index) => {
                    const category = categoryOptions.find((item) => item.id === product.categoryId);
                    const categoryColor = CATEGORY_COLORS[product.categorySlug ?? category?.slug ?? ""] ?? "bg-slate-100 text-slate-700";
                    return (
                      <tr key={product._id} className="transition-colors hover:bg-blue-50/50 focus-within:bg-blue-50/50">
                        <td className="px-5 py-4 text-sm tabular-nums text-slate-500">{startIndex + index + 1}</td>
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-3">
                            <ProductImage kind={getProductKind(product)} image={product.image} name={product.name} />
                            <div className="min-w-0">
                              <p className="max-w-[300px] font-semibold leading-5 text-slate-900">{product.name}</p>
                              <p title={product.slug} className="mt-1 max-w-[230px] truncate text-xs text-slate-500">{product.slug}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-4"><span className={`inline-flex whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-semibold ${categoryColor}`}>{product.categoryName ?? category?.name ?? "Chưa xác định danh mục"}</span></td>
                        <td className="px-5 py-4"><p className="font-medium text-slate-800">{product.brandName ?? allBrands.find((item) => item.id === product.brandId)?.name ?? "Chưa xác định thương hiệu"}</p></td>
                        <td className="px-5 py-4 text-center"><span className="inline-flex min-w-10 justify-center rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-sm font-semibold tabular-nums text-slate-700">{formatNumber(product.variantCount)}</span></td>
                        <td className="whitespace-nowrap px-5 py-4 text-right">
                          <p className="font-semibold tabular-nums text-slate-900">{formatCurrency(product.minPrice)}</p>
                          {product.maxPrice != null && product.maxPrice !== product.minPrice && <p className="mt-1 text-xs tabular-nums text-slate-500">đến {formatCurrency(product.maxPrice)}</p>}
                        </td>
                        <td className="px-5 py-4 text-right">
                          <div className="flex items-center justify-end gap-2">
                          <button type="button" aria-label={`Xem chi tiết ${product.name}`} onClick={() => setSelectedProduct(product)} className="product-ui-button group inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 hover:border-blue-300 hover:bg-blue-100 focus-visible:outline-2 focus-visible:outline-blue-600">
                            <Eye className="h-4 w-4 motion-safe:transition-transform motion-safe:group-hover:scale-110" />
                            Xem chi tiết
                          </button>
                          <button type="button" aria-label={`Chỉnh sửa ${product.name}`} onClick={() => setEditingProduct(product)} className="product-ui-button group inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100 focus-visible:outline-2 focus-visible:outline-amber-500">
                            <Pencil className="h-4 w-4" /> Chỉnh sửa
                          </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* 5.4. SERVER-SIDE PAGINATION */}
          {response && total > 0 && (
            <div className="flex flex-col gap-4 border-t border-slate-200 p-5 md:flex-row md:items-center md:justify-between">
              <p className="text-sm text-slate-500">Hiển thị <span className="font-semibold text-slate-800">{formatNumber(displayed ? startIndex + 1 : 0)}–{formatNumber(displayed ? startIndex + displayed : 0)}</span> trong tổng số <span className="font-semibold text-slate-800">{formatNumber(total)}</span> sản phẩm</p>
              <nav aria-label="Phân trang sản phẩm" className="flex flex-wrap items-center gap-2">
                <button type="button" aria-label="Trang trước" disabled={page <= 1} onClick={() => handlePageChange(page - 1)} className="flex h-9 items-center gap-1 rounded-lg border border-slate-300 px-3 text-sm text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"><Icon name="chevron-left" className="h-4 w-4" />Trước</button>
                {pageNumbers.map((number) => <button type="button" key={number} aria-label={`Trang ${number}`} aria-current={page === number ? "page" : undefined} onClick={() => handlePageChange(number)} className={`h-9 min-w-9 rounded-lg border px-3 text-sm font-medium transition ${page === number ? "border-blue-600 bg-blue-600 text-white" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"}`}>{number}</button>)}
                <button type="button" aria-label="Trang sau" disabled={page >= totalPages} onClick={() => handlePageChange(page + 1)} className="flex h-9 items-center gap-1 rounded-lg border border-slate-300 px-3 text-sm text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40">Sau<Icon name="chevron-right" className="h-4 w-4" /></button>
              </nav>
            </div>
          )}
        </section>
      </div>

      {/* 5.5. PRODUCT DETAIL MODAL */}
      {selectedProduct && <ProductDetailModal key={selectedProduct._id} product={selectedProduct} onClose={() => setSelectedProduct(null)} />}
      {editingProduct && <ProductEditModal key={editingProduct._id} product={editingProduct} brands={allBrands} onClose={() => setEditingProduct(null)} onVariantsChanged={() => setReloadKey((old) => old + 1)} onSaved={(message) => { setEditingProduct(null); setReloadKey((old) => old + 1); setStatsReloadKey((old) => old + 1); setSuccessToast({ message, key: ++toastSequence.current }); }} />}
      {successToast && <ProductToast key={successToast.key} message={successToast.message} onClose={() => setSuccessToast(null)} />}

      <style>{`
        .product-ui-button { cursor: pointer; transition: background-color 180ms ease, border-color 180ms ease, box-shadow 180ms ease, color 180ms ease, transform 160ms ease; }
        .product-ui-button:disabled { cursor: not-allowed; }
        .product-ui-button:not(:disabled):hover { transform: translateY(-1px); }
        .product-ui-button:not(:disabled):active { transform: scale(0.96); }
        .product-detail-dialog[open] { animation: product-detail-modal-in 220ms ease-out; }
        .product-detail-enter { animation: product-detail-fade-in 200ms ease-out; }
        .product-toast-progress { stroke-dashoffset: 100; animation: product-toast-fill 4500ms linear forwards; }
        @keyframes product-toast-fill { to { stroke-dashoffset: 0; } }
        @keyframes product-detail-modal-in { from { opacity: 0; transform: translateY(10px) scale(0.98); } to { opacity: 1; transform: none; } }
        @keyframes product-detail-fade-in { from { opacity: 0; } to { opacity: 1; } }
        @media (prefers-reduced-motion: reduce) {
          .product-ui-button { transition: none; }
          .product-ui-button:not(:disabled):hover, .product-ui-button:not(:disabled):active { transform: none; }
          .product-detail-dialog[open], .product-detail-enter, .product-toast-progress { animation: none; }
        }
      `}</style>
    </div>
  );
}
