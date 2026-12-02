"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Eye, X, Package, Info, Layers3, Settings2, Search, Loader2, AlertCircle, ChevronDown, BatteryCharging, Cable, Camera, Cpu, Laptop, MemoryStick, Monitor, Shield, Smartphone, Wifi } from "lucide-react";
import { adminProductService } from "@/lib/axios/services/admin-services/product_service";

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
  if (!slug) {
    if (product.categoryId === "1") return "phone";
    if (product.categoryId === "2") return "laptop";
    if (product.categoryId === "3") return "tablet";
  }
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
// 4. MAIN PAGE
// ============================================================

export default function ManageProductPage() {
  // 4.1. STATE
  const [filters, setFilters] = useState<Filters>({ ...EMPTY_FILTERS });
  const [query, setQuery] = useState<Query>({ ...EMPTY_FILTERS, page: 1, pageSize: 10 });
  const [reloadKey, setReloadKey] = useState(0);
  const [result, setResult] = useState<LoadState | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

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

  // 4.4. SUMMARY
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
          <button type="button" onClick={handleRefresh} disabled={loading} className={BUTTON_CLASS}>
            <Icon name="refresh" className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Làm mới
          </button>
        </div>

        {/* 5.2. TOTAL PRODUCTS */}
        <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-slate-500">{hasFilters ? "Sản phẩm phù hợp" : "Tổng sản phẩm"}</p>
              <p className="mt-1 text-3xl font-bold tabular-nums tracking-tight text-slate-900">{response ? formatNumber(total) : "—"}</p>
              <p className="mt-1 text-xs text-slate-400">{hasFilters ? "Theo bộ lọc đã áp dụng" : "Trong hệ thống"}</p>
            </div>
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
              <Icon name="box" className="h-6 w-6" />
            </span>
          </div>
        </div>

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
              <table className="w-full min-w-[980px] text-left text-sm">
                <thead className="border-y border-blue-200 bg-blue-100">
                  <tr className="text-sm font-bold uppercase tracking-wide text-blue-950">
                    <th scope="col" className="w-16 px-5 py-4">STT</th>
                    <th scope="col" className="min-w-[250px] px-5 py-4">Sản phẩm</th>
                    <th scope="col" className="px-5 py-4">Danh mục</th>
                    <th scope="col" className="px-5 py-4">Thương hiệu</th>
                    <th scope="col" className="px-5 py-4 text-center">Biến thể</th>
                    <th scope="col" className="px-5 py-4 text-right">Giá bán</th>
                    <th scope="col" className="w-36 whitespace-nowrap px-5 py-4 text-right">Thao tác</th>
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
                          <button type="button" aria-label={`Xem chi tiết ${product.name}`} onClick={() => setSelectedProduct(product)} className="product-ui-button group inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 hover:border-blue-300 hover:bg-blue-100 focus-visible:outline-2 focus-visible:outline-blue-600">
                            <Eye className="h-4 w-4 motion-safe:transition-transform motion-safe:group-hover:scale-110" />
                            Xem chi tiết
                          </button>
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

      <style>{`
        .product-ui-button { cursor: pointer; transition: background-color 180ms ease, border-color 180ms ease, box-shadow 180ms ease, color 180ms ease, transform 160ms ease; }
        .product-ui-button:disabled { cursor: not-allowed; }
        .product-ui-button:not(:disabled):hover { transform: translateY(-1px); }
        .product-ui-button:not(:disabled):active { transform: scale(0.96); }
        .product-detail-dialog[open] { animation: product-detail-modal-in 220ms ease-out; }
        .product-detail-enter { animation: product-detail-fade-in 200ms ease-out; }
        @keyframes product-detail-modal-in { from { opacity: 0; transform: translateY(10px) scale(0.98); } to { opacity: 1; transform: none; } }
        @keyframes product-detail-fade-in { from { opacity: 0; } to { opacity: 1; } }
        @media (prefers-reduced-motion: reduce) {
          .product-ui-button { transition: none; }
          .product-ui-button:not(:disabled):hover, .product-ui-button:not(:disabled):active { transform: none; }
          .product-detail-dialog[open], .product-detail-enter { animation: none; }
        }
      `}</style>
    </div>
  );
}
