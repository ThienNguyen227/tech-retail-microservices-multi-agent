"use client";

import { memo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, ChevronDown, ImageOff, Laptop, Smartphone, Tablet, Tag } from "lucide-react";

export type HomeProductCategory =
  | "dien-thoai-di-dong"
  | "may-tinh-xach-tay"
  | "may-tinh-bang";

export type PromotionDiscount = {
  promotionId: number;
  promotionName: string;
  sku: string;
  discountType: string;
  discountValue: string;
};

type Capacity = string | number;

export type HomeProductVariant = {
  sku: string;
  slug?: string;
  price: number;
  images?: string[];
  storage?: Capacity;
  ram?: Capacity;
  ssd?: Capacity;
  color?: string;
  colorSlug?: string;
};

export type HomeProduct = {
  _id: string;
  name: string;
  slug: string;
  image?: string;
  screenTech?: string;
  screenSize?: string;
  ram?: Capacity;
  ssd?: Capacity;
  variants: HomeProductVariant[];
};

type HomeProductCardProps = {
  product: HomeProduct;
  category: HomeProductCategory;
  promotions: PromotionDiscount[];
};

type OptionKey = "storage" | "ram" | "ssd" | "color";

const CATEGORY_CONFIG = {
  "dien-thoai-di-dong": { folder: "phone", icon: Smartphone, fields: ["storage", "color"] },
  "may-tinh-xach-tay": { folder: "laptop", icon: Laptop, fields: ["ram", "ssd", "color"] },
  "may-tinh-bang": { folder: "tablet", icon: Tablet, fields: ["storage", "color"] },
} as const satisfies Record<HomeProductCategory, {
  folder: string;
  icon: typeof Smartphone;
  fields: readonly OptionKey[];
}>;

const FIELD_LABELS: Record<OptionKey, string> = {
  storage: "Dung lượng",
  ram: "RAM",
  ssd: "SSD",
  color: "Màu sắc",
};

const currency = new Intl.NumberFormat("vi-VN", {
  style: "currency",
  currency: "VND",
  maximumFractionDigits: 0,
});

function optionValue(product: HomeProduct, variant: HomeProductVariant, field: OptionKey): string {
  if (field === "color") return variant.colorSlug || variant.color || "";
  const value = field === "ram" ? variant.ram ?? product.ram
    : field === "ssd" ? variant.ssd ?? product.ssd : variant.storage;
  return value == null ? "" : String(value).trim();
}

function optionLabel(variant: HomeProductVariant, field: OptionKey, value: string): string {
  if (field === "color") return variant.color || value;
  return /^\d+(?:\.\d+)?$/.test(value) ? `${value}GB` : value;
}

function getImageSrc(folder: string, image?: string): string {
  if (!image?.trim()) return "";
  const value = image.trim();
  if (/^https?:\/\//i.test(value) || value.startsWith("/")) return value;
  if (value.startsWith("product/")) return `/${value}`;
  if (value.startsWith(`${folder}/`)) return `/product/${value}`;
  return `/product/${folder}/${value}`;
}

// Mỗi lựa chọn tương ứng với một SKU thật, không ghép cấu hình không tồn tại.
function getVariantLabel(
  product: HomeProduct,
  variant: HomeProductVariant,
  fields: readonly OptionKey[],
): string {
  return fields
    .map((field) => {
      const value = optionValue(product, variant, field);
      if (!value) return "";
      const label = optionLabel(variant, field, value);
      return field === "ram" || field === "ssd"
        ? `${label} ${FIELD_LABELS[field]}`
        : label;
    })
    .filter(Boolean)
    .join(" · ") || variant.sku;
}

export default memo(function HomeProductCard({ product, category, promotions }: HomeProductCardProps) {
  const config = CATEGORY_CONFIG[category];
  const Icon = config.icon;
  const fields: readonly OptionKey[] = config.fields;
  const variants = Array.isArray(product.variants) ? product.variants : [];
  const [selectedSku, setSelectedSku] = useState(() => variants[0]?.sku ?? "");
  const [failedImages, setFailedImages] = useState<string[]>([]);

  const selectedVariant = variants.find((variant) => variant.sku === selectedSku) ?? variants[0];
  const originalPrice = selectedVariant?.price;
  const hasPrice = typeof originalPrice === "number" && Number.isFinite(originalPrice) && originalPrice > 0;
  const currentPrice = hasPrice ? originalPrice : 0;
  const promotion = selectedVariant
    ? promotions.find((item) => item.sku === selectedVariant.sku)
    : undefined;
  const discountValue = Number(promotion?.discountValue ?? 0);

  // Giữ khuyến mãi theo đúng SKU, không áp dụng coupon hoặc khuyến mãi của biến thể khác.
  let finalPrice = currentPrice;
  if (hasPrice && Number.isFinite(discountValue) && discountValue > 0) {
    if (promotion?.discountType === "PERCENTAGE") {
      finalPrice = Math.max(0, currentPrice * (1 - Math.min(discountValue, 100) / 100));
    } else if (promotion?.discountType === "FIXED_AMOUNT") {
      finalPrice = Math.max(0, currentPrice - discountValue);
    }
  }
  const savedAmount = Math.max(0, currentPrice - finalPrice);
  const hasPromotion = savedAmount > 0;
  const discountLabel = promotion?.discountType === "PERCENTAGE"
    ? `-${Math.min(discountValue, 100)}%`
    : `-${currency.format(savedAmount)}`;

  const href = `/customer/product-detail/${selectedVariant?.slug || product.slug}`;
  const primaryImage = getImageSrc(config.folder, selectedVariant?.images?.[0]);
  const fallbackImage = getImageSrc(config.folder, product.image);
  // Thử ảnh biến thể, sau đó ảnh đại diện, cuối cùng dùng icon thay thế.
  const displayImage = [primaryImage, fallbackImage].find(
    (src) => src && !failedImages.includes(src),
  );

  const selectedLabel = selectedVariant
    ? getVariantLabel(product, selectedVariant, fields)
    : "";
  const specifications = [product.screenTech, product.screenSize]
    .filter(Boolean)
    .join(" · ");

  const categoryName = category === "dien-thoai-di-dong"
    ? "Điện thoại"
    : category === "may-tinh-xach-tay" ? "Laptop" : "Máy tính bảng";

  return (
    <article className="group relative flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-[border-color,box-shadow,transform] duration-300 hover:border-teal-400 hover:shadow-[0_12px_30px_rgba(15,118,110,0.16)] motion-safe:hover:-translate-y-1">
      {/* 1. PRODUCT SHOWCASE */}
      <div className="relative isolate overflow-hidden bg-gradient-to-br from-teal-50 via-white to-teal-100/80">
        <div aria-hidden="true" className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-teal-800 via-teal-500 to-emerald-400" />
        <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-12 h-44 w-44 rounded-full border border-teal-300/40" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-20 -left-16 h-48 w-48 rounded-full border border-teal-300/30" />

        {/* Separate badge row: never covers the device image. */}
        <div className="relative z-10 flex min-h-[54px] flex-wrap items-start justify-between gap-1.5 px-3 pb-1 pt-4 sm:px-3.5">
          <span className="inline-flex min-w-0 items-center gap-1 rounded-full border border-teal-200/80 bg-white/90 px-2 py-1 text-[10px] font-semibold leading-4 text-teal-800 shadow-sm">
            <Icon size={12} strokeWidth={1.8} className="shrink-0" aria-hidden="true" />
            <span>{categoryName}</span>
          </span>
          {hasPromotion && (
            <span title={promotion?.promotionName} className="max-w-full break-words rounded-md bg-rose-600 px-2 py-1 text-[11px] font-bold leading-4 text-white shadow-sm shadow-rose-600/20 tabular-nums">
              {discountLabel}
            </span>
          )}
        </div>

        <Link href={href} aria-label={`Xem chi tiết ${product.name}`} className="relative mx-2 mb-3 flex aspect-[1/1] items-center justify-center overflow-hidden rounded-xl bg-white/80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-600 sm:mx-3 sm:mb-4">
          {displayImage ? (
            <img
              key={displayImage}
              src={displayImage}
              alt={`${product.name}${selectedVariant?.color ? ` ${selectedVariant.color}` : ""}`}
              loading="lazy"
              decoding="async"
              className="relative h-full w-full object-contain p-2 transition-transform duration-500 motion-safe:group-hover:scale-[1.07] sm:p-3"
              onError={() => setFailedImages((prev) => prev.includes(displayImage) ? prev : [...prev, displayImage])}
            />
          ) : (
            <div className="flex flex-col items-center gap-2 text-teal-300">
              <Icon size={48} strokeWidth={1.25} aria-hidden="true" />
              <span className="flex items-center gap-1 text-[10px] text-slate-500">
                <ImageOff size={12} aria-hidden="true" /> Chưa có ảnh
              </span>
            </div>
          )}
        </Link>
      </div>

      <div className="flex flex-1 flex-col px-3 pb-3 pt-4 sm:px-3.5 sm:pb-3.5">
        {/* 2. PRODUCT IDENTITY */}
        <Link href={href} className="rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-600">
          <h3 title={product.name} className="line-clamp-2 min-h-11 text-[15px] font-bold leading-[1.4] tracking-tight text-slate-900 transition-colors group-hover:text-teal-800 sm:text-base">
            {product.name}
          </h3>
        </Link>
        <p title={specifications || undefined} className="mt-1 min-h-8 line-clamp-2 text-[11px] leading-4 text-slate-500 sm:text-xs">
          {specifications || "\u00a0"}
        </p>

        {/* 3. SKU SELECTOR */}
        <div className="mt-3 min-h-[62px]">
          {variants.length > 0 ? (
            <>
              <div className="mb-1.5 block text-[11px] font-semibold text-slate-600">
                Phiên bản
                <span className="relative mt-1.5 block min-w-0">
                  {variants.length > 1 ? (
                    <>
                      <select
                        aria-label={`Chọn phiên bản ${product.name}`}
                        value={selectedVariant?.sku ?? ""}
                        onChange={(event) => setSelectedSku(event.target.value)}
                        title={selectedLabel}
                        className="h-10 w-full min-w-0 cursor-pointer appearance-none truncate rounded-lg border border-teal-200 bg-teal-50/60 pl-2.5 pr-7 text-[11px] font-semibold text-teal-900 outline-none transition hover:border-teal-400 focus:border-teal-600 focus:ring-2 focus:ring-teal-100 sm:text-xs"
                      >
                        {variants.map((variant) => (
                          <option key={variant.sku} value={variant.sku}>
                            {getVariantLabel(product, variant, fields)}
                          </option>
                        ))}
                      </select>
                      <ChevronDown size={15} strokeWidth={2} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-teal-700" aria-hidden="true" />
                    </>
                  ) : (
                    <span title={selectedLabel} className="flex min-h-10 items-center rounded-lg border border-teal-100 bg-teal-50/60 px-2.5 py-1.5 text-[11px] font-semibold leading-4 text-teal-900 sm:text-xs">
                      <span className="line-clamp-2 break-words">{selectedLabel}</span>
                    </span>
                  )}
                </span>
              </div>
            </>
          ) : (
            <span className="text-xs text-slate-500">Chưa có phiên bản</span>
          )}
        </div>

        {/* 4. PRICE PANEL — actual selected SKU only */}
        <div className="mt-auto pt-3">
          <div className={`relative flex min-h-[120px] flex-col overflow-hidden rounded-xl border px-2.5 py-3 sm:px-3 ${hasPromotion ? "border-rose-100 bg-gradient-to-br from-rose-50 via-white to-white" : "border-teal-100 bg-gradient-to-br from-teal-50 to-white"}`} aria-live="polite">
            <p className={`text-[10px] font-semibold uppercase tracking-wide ${hasPromotion ? "text-rose-700" : "text-teal-800"}`}>
              {hasPromotion ? "Giá ưu đãi" : "Giá bán"}
            </p>
            <p className={`mt-1 break-words text-[18px] font-extrabold leading-tight tracking-[-0.04em] tabular-nums sm:text-xl ${hasPromotion ? "text-rose-600" : "text-teal-800"}`}>
              {hasPrice ? currency.format(finalPrice) : "Liên hệ"}
            </p>
            {hasPromotion && (
              <>
                <p className="mt-1 break-words text-xs leading-4 text-slate-500 line-through tabular-nums">
                  {currency.format(currentPrice)}
                </p>
                <div className="mt-2 flex w-fit max-w-full items-start gap-1 rounded-md bg-rose-100/80 px-1.5 py-1 text-[10px] font-semibold leading-4 text-rose-800">
                  <Tag size={12} className="mt-0.5 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 break-words">Tiết kiệm {currency.format(savedAmount)}</span>
                </div>
              </>
            )}
          </div>

          {/* 5. PRIMARY ACTION — NO COMPARE */}
          <Link href={href} aria-label={`Xem chi tiết ${product.name}`} className="mt-3 flex min-h-11 w-full items-center justify-between gap-1.5 rounded-xl bg-gradient-to-r from-teal-800 to-teal-600 px-3 py-2 text-xs font-semibold text-white shadow-sm shadow-teal-800/20 transition-[background-color,box-shadow] hover:from-teal-900 hover:to-teal-700 hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 sm:text-sm">
            <span>Xem chi tiết</span>
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/20">
              <ArrowUpRight size={15} strokeWidth={2} className="transition-transform motion-safe:group-hover:-translate-y-0.5 motion-safe:group-hover:translate-x-0.5" aria-hidden="true" />
            </span>
          </Link>
        </div>
      </div>
    </article>
  );
});
