"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";

import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Smartphone,
  Laptop,
  Tablet,
  Pause,
  Play,
  AlertTriangle,
  RefreshCw,
  PackageX,
  LoaderCircle,
  Tags,
  ShieldCheck,
  Truck,
  BadgeCheck,
  CreditCard,
  Headphones,
  Store,
} from "lucide-react";

import HomeProductCard, {
  type HomeProduct,
  type HomeProductCategory,
  type PromotionDiscount,
} from "@/app/customer/(store)/components/HomeProductCard";

import { customerProductService } from "@/lib/axios/services/customer-services/product_service";
import { customerPromotionService } from "@/lib/axios/services/customer-services/promotion_service";

// ==========================================
// 1. BANNER DATA
// ==========================================

const BANNERS = [
  {
    id: 1,
    label: "SMARTPHONE COLLECTION",
    title: "Công nghệ mới.",
    subtitle: "Trải nghiệm mới.",
    description:
      "Khám phá những dòng điện thoại thông minh với thiết kế tinh tế, hiệu năng mạnh mẽ và công nghệ đột phá.",
    href: "/customer/product-category/dien-thoai-di-dong",
    background: "from-white via-teal-50 to-teal-100",
    accent: "text-teal-700",
    icon: Smartphone,
    category: "Điện thoại thông minh",
  },
  {
    id: 2,
    label: "LAPTOP COLLECTION",
    title: "Hiệu năng mạnh mẽ.",
    subtitle: "Bứt phá giới hạn.",
    description:
      "Khơi nguồn sáng tạo với những dòng laptop hiện đại, đáp ứng mọi nhu cầu học tập, làm việc và giải trí.",
    href: "/customer/product-category/may-tinh-xach-tay",
    background: "from-white via-teal-50 to-emerald-100",
    accent: "text-teal-700",
    icon: Laptop,
    category: "Máy tính xách tay",
  },
  {
    id: 3,
    label: "TABLET COLLECTION",
    title: "Thiết kế tinh tế.",
    subtitle: "Sáng tạo không giới hạn.",
    description:
      "Tận hưởng sự linh hoạt trong từng khoảnh khắc với những dòng máy tính bảng thế hệ mới.",
    href: "/customer/product-category/may-tinh-bang",
    background: "from-white via-teal-50 to-cyan-100",
    accent: "text-teal-700",
    icon: Tablet,
    category: "Máy tính bảng",
  },
];

// ==========================================
// 2. PRODUCT CATEGORIES DATA
// ==========================================

const CATEGORIES = [
  {
    id: 1,
    name: "Điện thoại",
    description: "Kết nối mọi khoảnh khắc",
    href: "/customer/product-category/dien-thoai-di-dong",
    icon: Smartphone,
    background: "from-teal-50 to-teal-100",
  },
  {
    id: 2,
    name: "Laptop",
    description: "Nâng tầm hiệu suất",
    href: "/customer/product-category/may-tinh-xach-tay",
    icon: Laptop,
    background: "from-emerald-50 to-teal-100",
  },
  {
    id: 3,
    name: "Máy tính bảng",
    description: "Sáng tạo không giới hạn",
    href: "/customer/product-category/may-tinh-bang",
    icon: Tablet,
    background: "from-cyan-50 to-teal-100",
  },
];

// ==========================================
// 3. LATEST PRODUCTS - TYPES & CONFIGURATION
// ==========================================

type LatestCategory = HomeProductCategory;
type LatestProduct = HomeProduct;

type LatestProductsState = {
  status: "loading" | "ready" | "error";
  products: LatestProduct[];
};

const LATEST_SECTIONS = {
  phones: {
    slug: "dien-thoai-di-dong",
    title: "Điện thoại mới nhất",
    description: "Khám phá những mẫu điện thoại mới được cập nhật.",
    icon: Smartphone,
  },
  laptops: {
    slug: "may-tinh-xach-tay",
    title: "Laptop mới nhất",
    description: "Những lựa chọn mới cho học tập, công việc và sáng tạo.",
    icon: Laptop,
  },
  tablets: {
    slug: "may-tinh-bang",
    title: "Máy tính bảng mới nhất",
    description: "Trải nghiệm linh hoạt với những thiết bị mới được cập nhật.",
    icon: Tablet,
  },
} as const;

type LatestSectionConfig = (typeof LATEST_SECTIONS)[keyof typeof LATEST_SECTIONS];

const EMPTY_PROMOTIONS: PromotionDiscount[] = [];

// ==========================================
// 4. LOAD LATEST PRODUCTS BY CATEGORY
// ==========================================

function useLatestProducts(category: LatestCategory) {
  const [state, setState] = useState<LatestProductsState>({
    status: "loading",
    products: [],
  });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function loadProducts() {
      try {
        const response = await customerProductService.getLatestProducts(category);

        if (!Array.isArray(response?.products)) {
          throw new Error("Dữ liệu danh sách sản phẩm không hợp lệ.");
        }

        const products = response.products.slice(0, 10) as LatestProduct[];

        // Các Product Card hiện tại yêu cầu variants là một mảng.
        if (products.some((product) => !product || !Array.isArray(product.variants))) {
          throw new Error("Dữ liệu biến thể sản phẩm không hợp lệ.");
        }

        if (!cancelled) {
          setState({ status: "ready", products });
        }
      } catch (error) {
        if (!cancelled) {
          console.warn(`[LATEST PRODUCTS] ${category}`, error);
          setState({ status: "error", products: [] });
        }
      }
    }

    void loadProducts();

    return () => {
      cancelled = true;
    };
  }, [category, attempt]);

  const retry = useCallback(() => {
    setState({ status: "loading", products: [] });
    setAttempt((prev) => prev + 1);
  }, []);

  return { state, retry };
}

// ==========================================
// 5. LATEST PRODUCT SECTION
//    (LOCAL COMPONENT - STILL IN PAGE.TSX)
// ==========================================

type LatestProductsSectionProps = {
  config: LatestSectionConfig;
  state: LatestProductsState;
  promotions: PromotionDiscount[];
  onRetry: () => void;
};

const LatestProductsSection = memo(function LatestProductsSection({
  config,
  state,
  promotions,
  onRetry,
}: LatestProductsSectionProps) {
  const Icon = config.icon;
  const sliderRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const titleId = `latest-${config.slug}-title`;
  const sliderId = `latest-${config.slug}-slider`;
  const categoryHref = `/customer/product-category/${config.slug}`;

  const updateScrollButtons = useCallback(() => {
    const slider = sliderRef.current;
    if (!slider) return;

    setCanScrollLeft(slider.scrollLeft > 1);
    setCanScrollRight(
      slider.scrollLeft + slider.clientWidth < slider.scrollWidth - 1,
    );
  }, []);

  useEffect(() => {
    const slider = sliderRef.current;
    if (!slider) return;

    // Observe the actual slider rather than only the viewport.
    const frame = window.requestAnimationFrame(updateScrollButtons);
    const observer = typeof ResizeObserver !== "undefined"
      ? new ResizeObserver(updateScrollButtons)
      : null;

    observer?.observe(slider);
    window.addEventListener("resize", updateScrollButtons);

    return () => {
      window.cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener("resize", updateScrollButtons);
    };
  }, [state.status, state.products.length, updateScrollButtons]);

  const scrollProducts = (direction: -1 | 1) => {
    const slider = sliderRef.current;
    if (!slider) return;

    slider.scrollBy({
      left: direction * slider.clientWidth,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  };

  // Card riêng cho trang chủ, không sử dụng ProductCompareProvider.
  const renderProductCard = (product: LatestProduct) => (
    <HomeProductCard
      product={product}
      category={config.slug}
      promotions={promotions}
    />
  );

  return (
    <section className="min-w-0 space-y-4 sm:space-y-5" aria-labelledby={titleId}>
      {/* SECTION HEADER */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3 sm:gap-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-teal-100 bg-teal-50 text-teal-700 sm:h-14 sm:w-14">
            <Icon size={25} strokeWidth={1.65} aria-hidden="true" />
          </div>
          <div className="min-w-0 space-y-1">
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-teal-700">
              NEW ARRIVALS
            </p>
            <h2 id={titleId} className="text-xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
              {config.title}
            </h2>
            <p className="text-xs leading-relaxed text-slate-500 sm:text-sm">
              {config.description}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <Link
            href={categoryHref}
            className="group inline-flex items-center gap-1.5 rounded-xl border border-teal-100 bg-white px-3 py-2 text-xs font-semibold text-teal-700 transition hover:border-teal-300 hover:bg-teal-50 sm:px-4 sm:text-sm"
          >
            Xem tất cả
            <ArrowUpRight size={16} className="transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
          </Link>

          {state.status === "ready" && state.products.length > 0 && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label={`Cuộn trái ${config.title.toLowerCase()}`}
                aria-controls={sliderId}
                disabled={!canScrollLeft}
                onClick={() => scrollProducts(-1)}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-teal-200 bg-white text-teal-700 transition hover:bg-teal-50 disabled:cursor-not-allowed disabled:border-slate-200 disabled:text-slate-300 disabled:hover:bg-white sm:h-10 sm:w-10"
              >
                <ChevronLeft size={19} strokeWidth={1.8} />
              </button>
              <button
                type="button"
                aria-label={`Cuộn phải ${config.title.toLowerCase()}`}
                aria-controls={sliderId}
                disabled={!canScrollRight}
                onClick={() => scrollProducts(1)}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-teal-700 bg-teal-700 text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 sm:h-10 sm:w-10"
              >
                <ChevronRight size={19} strokeWidth={1.8} />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* SECTION CONTENT */}
      <div className="min-w-0 rounded-3xl border border-slate-200/80 bg-gradient-to-b from-teal-50/60 to-white px-3 pb-3 pt-1 sm:px-4 sm:pb-4">
        {state.status === "loading" ? (
          <div role="status" className="py-3">
            <span className="sr-only">Đang tải {config.title.toLowerCase()}</span>
            <div aria-hidden="true" className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-5">
              {Array.from({ length: 5 }, (_, index) => (
                <div
                  key={index}
                  className={`${["", "", "hidden sm:block", "hidden md:block", "hidden lg:block"][index]} min-w-0 rounded-3xl border border-slate-100 bg-white p-3 sm:p-4`}
                >
                  <div className="space-y-4 motion-safe:animate-pulse">
                    <div className="aspect-[4/3] rounded-2xl bg-slate-100" />
                    <div className="h-4 w-4/5 rounded bg-slate-100" />
                    <div className="flex gap-2">
                      <div className="h-5 w-14 rounded bg-slate-100" />
                      <div className="h-5 w-12 rounded bg-slate-100" />
                    </div>
                    <div className="h-12 rounded-xl bg-slate-100" />
                    <div className="h-12 rounded-xl bg-slate-100" />
                    <div className="h-6 w-3/4 rounded bg-teal-50" />
                    <div className="h-9 rounded-lg bg-slate-100" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : state.status === "error" ? (
          <div role="alert" className="flex min-h-48 flex-col items-center justify-center gap-3 px-4 py-8 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
              <AlertTriangle size={23} aria-hidden="true" />
            </div>
            <h3 className="text-sm font-semibold text-slate-800">Không thể tải sản phẩm</h3>
            <p className="text-xs text-slate-500">Không thể kết nối hoặc nhận dữ liệu từ Product Service.</p>
            <button type="button" onClick={onRetry} className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-teal-800">
              <RefreshCw size={14} />
              Thử tải lại
            </button>
          </div>
        ) : state.products.length === 0 ? (
          <div className="flex min-h-48 flex-col items-center justify-center gap-3 px-4 py-8 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-50 text-teal-700">
              <PackageX size={24} aria-hidden="true" />
            </div>
            <h3 className="text-sm font-semibold text-slate-800">Chưa có sản phẩm</h3>
            <p className="text-xs text-slate-500">Danh mục này chưa có sản phẩm để hiển thị.</p>
          </div>
        ) : (
          <div
            id={sliderId}
            ref={sliderRef}
            onScroll={updateScrollButtons}
            tabIndex={0}
            role="region"
            aria-label={`Danh sách ${config.title.toLowerCase()}`}
            className="grid min-w-0 snap-x snap-mandatory grid-flow-col auto-cols-[max(160px,calc((100%_-_0.75rem)/2))] items-stretch gap-3 overflow-x-auto overscroll-x-contain px-0.5 pb-4 pt-3 focus-visible:outline-teal-500 sm:auto-cols-[calc((100%_-_2rem)/3)] sm:gap-4 md:auto-cols-[calc((100%_-_3rem)/4)] lg:auto-cols-[calc((100%_-_4rem)/5)]"
            style={{ scrollbarWidth: "thin", scrollbarColor: "#5eead4 #f1f5f9" }}
          >
            {state.products.map((product) => (
              <div key={product._id} className="min-w-0 snap-start">
                {renderProductCard(product)}
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
});

// ==========================================
// 6. FEATURED BRANDS - TYPES & DATA
// ==========================================

const BRAND_CATEGORIES = [
  { slug: LATEST_SECTIONS.phones.slug, label: "Điện thoại", icon: Smartphone },
  { slug: LATEST_SECTIONS.laptops.slug, label: "Laptop", icon: Laptop },
  { slug: LATEST_SECTIONS.tablets.slug, label: "Máy tính bảng", icon: Tablet },
] as const;

type BrandCategory = (typeof BRAND_CATEGORIES)[number]["slug"];

type HomeBrand = {
  id?: string | number;
  _id?: string;
  name: string;
  slug: string;
  image?: string;
  categoryId?: string | number;
};

type BrandResult =
  | { status: "ready"; brands: HomeBrand[] }
  | { status: "error" };

function isHomeBrand(value: unknown): value is HomeBrand {
  if (!value || typeof value !== "object") return false;
  const brand = value as Partial<HomeBrand>;
  return typeof brand.name === "string" && Boolean(brand.name.trim())
    && typeof brand.slug === "string" && Boolean(brand.slug.trim());
}

function brandImageSrc(image?: string): string {
  if (typeof image !== "string" || !image.trim()) return "";
  const value = image.trim();
  if (/^https?:\/\//i.test(value) || value.startsWith("/")) return value;
  return value.startsWith("brand/") ? `/${value}` : `/brand/${value}`;
}

// ==========================================
// 7. FEATURED BRANDS - LOCAL COMPONENTS
// ==========================================

const HomeBrandCard = memo(function HomeBrandCard({
  brand,
  category,
}: {
  brand: HomeBrand;
  category: BrandCategory;
}) {
  const [failedSrc, setFailedSrc] = useState("");
  const src = brandImageSrc(brand.image);
  const href = `/customer/product-category/${category}?${new URLSearchParams({ brand: brand.slug }).toString()}`;

  return (
    <Link
      href={href}
      prefetch={false}
      aria-label={`Xem sản phẩm ${brand.name}`}
      className="group relative flex min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-3 shadow-sm transition-all duration-300 hover:border-teal-300 hover:shadow-[0_10px_24px_rgba(15,118,110,0.10)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 focus-visible:ring-offset-2 motion-safe:hover:-translate-y-1 sm:p-4"
    >
      <div aria-hidden="true" className="absolute inset-x-0 top-0 h-[3px] origin-left scale-x-0 bg-gradient-to-r from-teal-700 to-teal-300 transition-transform duration-300 group-hover:scale-x-100 motion-reduce:transition-none" />
      <div className="relative flex h-20 items-center justify-center rounded-xl bg-gradient-to-br from-slate-50 via-white to-teal-50/80 px-3 sm:h-24">
        {src && failedSrc !== src ? (
          <img
            src={src}
            alt=""
            loading="lazy"
            decoding="async"
            onError={() => setFailedSrc(src)}
            className="max-h-12 w-full max-w-[120px] object-contain transition-transform duration-300 motion-safe:group-hover:scale-105 sm:max-h-14"
          />
        ) : (
          <span aria-hidden="true" className="flex h-12 w-12 items-center justify-center rounded-2xl border border-teal-100 bg-white text-xl font-semibold tracking-tight text-teal-700 shadow-sm">
            {brand.name.trim().slice(0, 2).toUpperCase()}
          </span>
        )}
      </div>
      <div className="mt-3 flex min-w-0 items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 title={brand.name} className="truncate text-sm font-semibold tracking-tight text-slate-800 transition-colors group-hover:text-teal-700">{brand.name}</h3>
          <p className="mt-0.5 text-[10px] text-slate-500 sm:text-xs">Xem sản phẩm</p>
        </div>
        <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-teal-50 text-teal-700 transition-colors group-hover:bg-teal-700 group-hover:text-white">
          <ArrowUpRight size={15} strokeWidth={1.8} />
        </span>
      </div>
    </Link>
  );
});

const FeaturedBrandsSection = memo(function FeaturedBrandsSection() {
  const [activeCategory, setActiveCategory] = useState<BrandCategory>(BRAND_CATEGORIES[0].slug);
  const [results, setResults] = useState<Partial<Record<BrandCategory, BrandResult>>>({});
  const activeResult = results[activeCategory];
  const activeConfig = BRAND_CATEGORIES.find((item) => item.slug === activeCategory)!;

  // Chỉ gọi API khi mở một danh mục chưa tải; giữ kết quả khi chuyển danh mục.
  // Không phụ thuộc vào state Banner, sản phẩm hoặc khuyến mãi.
  useEffect(() => {
    if (activeResult) return;
    let cancelled = false;

    async function loadBrands() {
      try {
        const response = await customerProductService.getBrandList(activeCategory);
        if (!Array.isArray(response?.brands) || !response.brands.every(isHomeBrand)) {
          throw new Error("Dữ liệu thương hiệu không hợp lệ.");
        }

        const uniqueBrands = new Map<string, HomeBrand>();
        for (const brand of response.brands as HomeBrand[]) {
          if (!uniqueBrands.has(brand.slug)) uniqueBrands.set(brand.slug, brand);
        }
        const brands = Array.from(uniqueBrands.values()).sort((a, b) => {
          const firstId = a.id == null || a.id === "" ? NaN : Number(a.id);
          const secondId = b.id == null || b.id === "" ? NaN : Number(b.id);
          if (Number.isFinite(firstId) && Number.isFinite(secondId)) return firstId - secondId;
          if (Number.isFinite(firstId)) return -1;
          if (Number.isFinite(secondId)) return 1;
          return a.name.localeCompare(b.name, "vi");
        });

        if (!cancelled) setResults((prev) => ({ ...prev, [activeCategory]: { status: "ready", brands } }));
      } catch (error) {
        if (!cancelled) {
          console.warn(`[HOME BRANDS] ${activeCategory}`, error);
          setResults((prev) => ({ ...prev, [activeCategory]: { status: "error" } }));
        }
      }
    }

    void loadBrands();
    return () => { cancelled = true; };
  }, [activeCategory, activeResult]);

  const retryBrands = () => {
    setResults((prev) => {
      const next = { ...prev };
      delete next[activeCategory];
      return next;
    });
  };

  return (
    <section aria-labelledby="featured-brands-title" className="min-w-0 space-y-5 sm:space-y-6">
      {/* SECTION HEADER */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3 sm:gap-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-teal-100 bg-teal-50 text-teal-700 sm:h-14 sm:w-14">
            <Tags size={25} strokeWidth={1.65} aria-hidden="true" />
          </div>
          <div className="min-w-0 space-y-1">
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-teal-700">FEATURED BRANDS</p>
            <h2 id="featured-brands-title" className="text-xl font-semibold tracking-tight text-slate-900 sm:text-3xl">Thương hiệu nổi bật</h2>
            <p className="text-xs leading-relaxed text-slate-500 sm:text-sm">Khám phá các thiết bị theo thương hiệu yêu thích.</p>
          </div>
        </div>
        <Link href={`/customer/product-category/${activeCategory}`} className="group inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-teal-100 bg-white px-3 py-2 text-xs font-semibold text-teal-700 transition hover:border-teal-300 hover:bg-teal-50 sm:px-4 sm:text-sm">
          Xem tất cả
          <ArrowUpRight size={16} aria-hidden="true" className="transition-transform motion-safe:group-hover:-translate-y-0.5 motion-safe:group-hover:translate-x-0.5" />
        </Link>
      </div>

      <div className="relative isolate overflow-hidden rounded-[24px] border border-teal-100 bg-gradient-to-br from-teal-50/80 via-white to-slate-50 p-3 shadow-[0_8px_32px_rgba(15,118,110,0.05)] sm:p-5 lg:p-6">
        <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full border border-teal-200/40" />
        <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-14 h-44 w-44 rounded-full border border-teal-200/40" />

        {/* CATEGORY SELECTOR */}
        <div className="relative mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-teal-100 pb-4 sm:mb-6">
          <div role="group" aria-label="Danh mục thương hiệu" className="flex w-full min-w-0 gap-1 overflow-x-auto rounded-xl border border-teal-100 bg-white/90 p-1 sm:w-auto">
            {BRAND_CATEGORIES.map((item) => {
              const Icon = item.icon;
              const selected = activeCategory === item.slug;
              return (
                <button
                  key={item.slug}
                  type="button"
                  aria-pressed={selected}
                  aria-controls="featured-brands-panel"
                  onClick={() => setActiveCategory(item.slug)}
                  className={`flex min-h-10 flex-1 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 sm:flex-none sm:gap-2 sm:px-4 sm:text-sm ${selected ? "bg-teal-700 text-white shadow-sm" : "text-slate-600 hover:bg-teal-50 hover:text-teal-800"}`}
                >
                  <Icon size={16} strokeWidth={1.8} aria-hidden="true" />
                  {item.label}
                </button>
              );
            })}
          </div>
          {activeResult?.status === "ready" && (
            <p className="text-xs text-slate-500" aria-live="polite"><span className="font-semibold text-teal-800">{activeResult.brands.length}</span> thương hiệu</p>
          )}
        </div>

        {/* BRAND LIST / LOADING / ERROR / EMPTY */}
        <div id="featured-brands-panel" role="region" aria-label={`Thương hiệu ${activeConfig.label}`} aria-busy={!activeResult} className="relative min-w-0">
          {!activeResult ? (
            <>
              <p role="status" className="sr-only">Đang tải thương hiệu...</p>
              <div aria-hidden="true" className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                {Array.from({ length: 6 }, (_, index) => (
                  <div key={index} className="rounded-2xl border border-slate-200 bg-white p-3 motion-safe:animate-pulse sm:p-4">
                    <div className="h-20 rounded-xl bg-slate-100 sm:h-24" />
                    <div className="mt-3 h-3 w-2/3 rounded bg-slate-200" />
                    <div className="mt-2 h-2.5 w-1/2 rounded bg-slate-100" />
                  </div>
                ))}
              </div>
            </>
          ) : activeResult.status === "error" ? (
            <div role="alert" className="flex min-h-44 flex-col items-center justify-center gap-3 rounded-2xl border border-amber-100 bg-white p-5 text-center">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-50 text-amber-600"><AlertTriangle size={22} aria-hidden="true" /></span>
              <p className="text-sm font-medium text-slate-700">Không thể tải danh sách thương hiệu.</p>
              <button type="button" onClick={retryBrands} className="inline-flex items-center gap-2 rounded-lg border border-teal-200 bg-white px-4 py-2 text-xs font-semibold text-teal-700 transition hover:bg-teal-50">
                <RefreshCw size={14} aria-hidden="true" /> Thử lại
              </button>
            </div>
          ) : activeResult.brands.length === 0 ? (
            <div className="flex min-h-44 flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-teal-200 bg-white/70 p-5 text-center">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-50 text-teal-700"><Tags size={22} aria-hidden="true" /></span>
              <p className="text-sm text-slate-600">Danh mục này chưa có thương hiệu.</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 lg:gap-4">
              {activeResult.brands.map((brand) => (
                <HomeBrandCard key={`${activeCategory}:${brand.slug}`} brand={brand} category={activeCategory} />
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
});

// ==========================================
// 8. SERVICE COMMITMENTS - STATIC DATA
// ==========================================

const SERVICE_COMMITMENTS = [
  {
    id: "authentic-products",
    title: "Sản phẩm chính hãng",
    description: "Thông tin sản phẩm và nguồn gốc rõ ràng.",
    icon: ShieldCheck,
  },
  {
    id: "delivery",
    title: "Giao hàng tận nơi",
    description: "Đặt hàng trực tuyến, nhận hàng thuận tiện.",
    icon: Truck,
  },
  {
    id: "warranty",
    title: "Bảo hành sản phẩm",
    description: "Hỗ trợ tra cứu và tiếp nhận yêu cầu bảo hành.",
    icon: BadgeCheck,
  },
  {
    id: "payment",
    title: "Thanh toán an toàn",
    description: "Linh hoạt với COD, MoMo và VNPAY.",
    icon: CreditCard,
  },
  {
    id: "support",
    title: "Hỗ trợ khách hàng",
    description: "Tư vấn, tìm kiếm và tra cứu sản phẩm.",
    icon: Headphones,
  },
  {
    id: "stores",
    title: "Hệ thống cửa hàng",
    description: "Khám phá các chi nhánh và mua sắm trực tiếp.",
    icon: Store,
  },
] as const;

// ==========================================
// 9. CUSTOMER HOME PAGE
// ==========================================

export default function CustomerHomePage() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isFocused, setIsFocused] = useState(false);

  // ==========================================
  // LATEST PRODUCTS - THREE INDEPENDENT REQUESTS
  // ==========================================

  const phones = useLatestProducts(LATEST_SECTIONS.phones.slug);
  const laptops = useLatestProducts(LATEST_SECTIONS.laptops.slug);
  const tablets = useLatestProducts(LATEST_SECTIONS.tablets.slug);

  // Wait until each product request has settled, then deduplicate all SKUs.
  // Successful product lists render immediately, without waiting for promotion.
  const allSkus = useMemo(() => {
    const sections = [phones.state, laptops.state, tablets.state];
    if (sections.some((section) => section.status === "loading")) return null;

    const skus = new Set<string>();
    for (const section of sections) {
      for (const product of section.products) {
        for (const variant of product.variants) {
          if (typeof variant?.sku === "string" && variant.sku.trim()) {
            skus.add(variant.sku);
          }
        }
      }
    }
    return Array.from(skus);
  }, [phones.state, laptops.state, tablets.state]);

  // ==========================================
  // DIRECT PROMOTIONS - ONE BATCH REQUEST BY SKU
  // ==========================================

  const [promotionAttempt, setPromotionAttempt] = useState(0);
  const [promotionResult, setPromotionResult] = useState<{
    skus: string[];
    attempt: number;
    status: "ready" | "error";
    data: PromotionDiscount[];
  } | null>(null);

  useEffect(() => {
    if (!allSkus || allSkus.length === 0) return;

    const requestedSkus = allSkus;
    let cancelled = false;

    async function loadPromotions() {
      try {
        const result = await customerPromotionService.getDirectDiscounts(requestedSkus);
        if (!Array.isArray(result)) {
          throw new Error("Dữ liệu khuyến mãi không hợp lệ.");
        }

        if (!cancelled) {
          setPromotionResult({
            skus: requestedSkus,
            attempt: promotionAttempt,
            status: "ready",
            data: result,
          });
        }
      } catch (error) {
        if (!cancelled) {
          console.warn("[LATEST PRODUCT PROMOTIONS]", error);
          setPromotionResult({
            skus: requestedSkus,
            attempt: promotionAttempt,
            status: "error",
            data: [],
          });
        }
      }
    }

    void loadPromotions();

    return () => {
      cancelled = true;
    };
  }, [allSkus, promotionAttempt]);

  // Ignore old discounts when the SKU batch changes or a retry is in progress.
  const currentPromotionResult =
    promotionResult &&
    promotionResult.skus === allSkus &&
    promotionResult.attempt === promotionAttempt
      ? promotionResult
      : null;

  const promotions = currentPromotionResult?.status === "ready"
    ? currentPromotionResult.data
    : EMPTY_PROMOTIONS;

  const promotionError = currentPromotionResult?.status === "error";
  const hasProducts = [phones.state, laptops.state, tablets.state].some(
    (section) => section.products.length > 0,
  );
  const isPromotionLoading =
    hasProducts && (allSkus === null || (allSkus.length > 0 && !currentPromotionResult));


  // ==========================================
  // AUTOMATIC BANNER SLIDE
  // ==========================================

  useEffect(() => {
    if (isHovered || isPaused || isFocused) return;

    if (
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    const timer = setTimeout(() => {
      setActiveIndex((prev) => (prev + 1) % BANNERS.length);
    }, 5000);

    return () => clearTimeout(timer);
  }, [activeIndex, isHovered, isPaused, isFocused]);

  // ==========================================
  // BANNER NAVIGATION
  // ==========================================

  const nextBanner = () => {
    setActiveIndex((prev) => (prev + 1) % BANNERS.length);
  };

  const prevBanner = () => {
    setActiveIndex(
      (prev) => (prev - 1 + BANNERS.length) % BANNERS.length,
    );
  };

  return (
    <section className="mx-auto max-w-7xl space-y-12 px-4 py-6 sm:space-y-16 sm:py-8">

      {/* ==========================================
          1. HERO BANNER
      ========================================== */}

      <div
        className="
          relative isolate overflow-hidden rounded-[28px]
          border border-teal-100 bg-teal-50
          shadow-[0_8px_40px_rgba(15,118,110,0.08)]
        "
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        onFocusCapture={() => setIsFocused(true)}
        onBlurCapture={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) {
            setIsFocused(false);
          }
        }}
        aria-roledescription="carousel"
        aria-label="Bộ sưu tập sản phẩm công nghệ"
      >

        {/* ==========================================
            BANNER CONTENT
        ========================================== */}

        <div className="relative h-[640px] sm:h-[500px] lg:h-[480px]">

          {BANNERS.map((banner, index) => {
            const Icon = banner.icon;
            const isActive = activeIndex === index;

            return (
              <div
                key={banner.id}
                aria-hidden={!isActive}
                className={`
                  absolute inset-0 bg-gradient-to-br
                  ${banner.background}
                  transition-all duration-700 ease-out
                  motion-reduce:transition-none
                  ${
                    isActive
                      ? "z-10 translate-x-0 opacity-100"
                      : "pointer-events-none z-0 translate-x-6 opacity-0"
                  }
                `}
              >

                {/* BACKGROUND DECORATION */}

                <div
                  className="
                    pointer-events-none absolute -right-36 -top-36
                    h-[500px] w-[500px] rounded-full
                    border border-teal-300/20
                  "
                />

                <div
                  className="
                    pointer-events-none absolute -right-20 -top-20
                    h-[380px] w-[380px] rounded-full
                    border border-teal-300/20
                  "
                />

                <div
                  className="
                    pointer-events-none absolute bottom-0 right-0
                    h-64 w-64 rounded-full
                    bg-teal-300/20 blur-3xl
                  "
                />

                {/* MAIN CONTENT */}

                <div
                  className="
                    relative grid h-full grid-cols-1 items-center
                    gap-4 px-7 pb-20 pt-10
                    sm:grid-cols-[1.15fr_0.85fr]
                    sm:px-12 lg:px-16
                  "
                >

                  {/* LEFT CONTENT */}

                  <div className="relative z-20 space-y-5">

                    {/* COLLECTION LABEL */}

                    <div className="flex items-center gap-2.5">

                      <span className="relative flex h-2 w-2">

                        <span
                          className="
                            absolute inline-flex h-full w-full
                            animate-ping rounded-full
                            bg-teal-400 opacity-60
                            motion-reduce:animate-none
                          "
                        />

                        <span
                          className="
                            relative inline-flex h-2 w-2
                            rounded-full bg-teal-600
                          "
                        />

                      </span>

                      <span
                        className="
                          text-[10px] font-semibold
                          tracking-[0.22em] text-teal-700
                          sm:text-xs
                        "
                      >
                        {banner.label}
                      </span>

                    </div>

                    {/* TITLE */}

                    <h2
                      className="
                        text-3xl font-semibold leading-[1.15]
                        tracking-[-0.04em] text-slate-900
                        sm:text-4xl lg:text-[52px]
                      "
                    >
                      {banner.title}

                      <span
                        className={`mt-1 block ${banner.accent}`}
                      >
                        {banner.subtitle}
                      </span>

                    </h2>

                    {/* DESCRIPTION */}

                    <p
                      className="
                        max-w-md text-sm leading-7
                        text-slate-500 sm:text-base
                      "
                    >
                      {banner.description}
                    </p>

                    {/* EXPLORE BUTTON */}

                    <Link
                      href={banner.href}
                      tabIndex={isActive ? 0 : -1}
                      className="
                        group inline-flex items-center gap-4
                        rounded-xl bg-teal-700 px-6 py-3.5
                        text-sm font-medium text-white
                        shadow-lg shadow-teal-700/15
                        transition-all duration-300
                        hover:-translate-y-0.5
                        hover:bg-teal-800
                        hover:shadow-teal-700/25
                      "
                    >
                      Khám phá ngay

                      <ArrowUpRight
                        className="
                          h-4 w-4 transition-transform duration-300
                          group-hover:-translate-y-0.5
                          group-hover:translate-x-0.5
                        "
                      />

                    </Link>

                  </div>

                  {/* RIGHT CONTENT */}

                  <div
                    className="
                      relative flex h-[210px] items-center
                      justify-center sm:h-[320px]
                    "
                  >

                    {/* BACKGROUND CIRCLES */}

                    <div
                      className="
                        absolute h-48 w-48 rounded-full
                        border border-teal-300/50
                        sm:h-72 sm:w-72
                      "
                    />

                    <div
                      className="
                        absolute h-56 w-56 rounded-full
                        border border-teal-300/25
                        sm:h-80 sm:w-80
                      "
                    />

                    <div
                      className="
                        absolute h-40 w-40 rounded-full
                        bg-teal-200/60 blur-3xl
                        sm:h-64 sm:w-64
                      "
                    />

                    {/* DECORATIVE CARD */}

                    <div
                      className="
                        absolute h-36 w-36 rotate-12
                        rounded-[32px] border border-white/80
                        bg-white/40 backdrop-blur-sm
                        sm:h-56 sm:w-56
                      "
                    />

                    {/* DEVICE ICON */}

                    <div
                      className="
                        group relative flex h-40 w-40
                        -rotate-6 items-center justify-center
                        rounded-[32px] border border-white
                        bg-gradient-to-br
                        from-white/95 to-teal-50/70
                        shadow-[0_24px_60px_rgba(15,118,110,0.18)]
                        backdrop-blur-xl
                        transition-transform duration-500
                        hover:rotate-0
                        sm:h-60 sm:w-60 sm:rounded-[40px]
                      "
                    >

                      <Icon
                        className="
                          h-24 w-24 text-teal-700
                          transition-transform duration-500
                          group-hover:scale-110
                          sm:h-36 sm:w-36
                        "
                        strokeWidth={1.2}
                        aria-hidden="true"
                      />

                    </div>

                    {/* FLOATING LABEL */}

                    <div
                      className="
                        absolute bottom-0 right-0
                        rounded-xl border border-white
                        bg-white/90 px-4 py-3
                        shadow-lg shadow-teal-900/5
                        backdrop-blur-md
                        sm:bottom-4 sm:right-2
                      "
                    >

                      <p className="text-[10px] text-slate-500">
                        Khám phá bộ sưu tập
                      </p>

                      <p className="mt-1 text-xs font-semibold text-teal-800">
                        {banner.category}
                      </p>

                    </div>

                    {/* DECORATIVE NUMBER */}

                    <span
                      aria-hidden="true"
                      className="
                        absolute -top-2 right-1 text-5xl
                        font-bold tracking-tighter text-teal-900/5
                        sm:text-8xl
                      "
                    >
                      0{banner.id}
                    </span>

                  </div>

                </div>

              </div>
            );
          })}

        </div>

        {/* ==========================================
            BANNER CONTROLS
        ========================================== */}

        <div
          className="
            absolute bottom-5 left-7 right-7 z-30
            flex items-center justify-between
            sm:left-12 sm:right-12
            lg:left-16 lg:right-16
          "
        >

          {/* BANNER INDICATORS */}

          <div className="flex items-center gap-4">

            {/* BANNER COUNTER */}

            <div className="flex items-center gap-1.5">

              <span className="text-lg font-semibold text-teal-800">
                0{activeIndex + 1}
              </span>

              <span className="text-xs text-slate-400">
                / 0{BANNERS.length}
              </span>

            </div>

            {/* INDICATOR BUTTONS */}

            <div className="flex items-center gap-1.5">

              {BANNERS.map((banner, index) => (
                <button
                  key={banner.id}
                  type="button"
                  onClick={() => setActiveIndex(index)}
                  aria-label={`Chuyển đến banner ${index + 1}`}
                  aria-current={activeIndex === index}
                  className="flex h-8 items-center"
                >

                  <span
                    className={`
                      block h-1.5 rounded-full
                      transition-all duration-300
                      ${
                        activeIndex === index
                          ? "w-7 bg-teal-700"
                          : "w-2 bg-teal-200 hover:bg-teal-400"
                      }
                    `}
                  />

                </button>
              ))}

            </div>

          </div>

          {/* NAVIGATION BUTTONS */}

          <div className="flex items-center gap-2">

            {/* PAUSE / PLAY */}

            <button
              type="button"
              onClick={() => setIsPaused((prev) => !prev)}
              aria-label={
                isPaused ? "Phát tự động" : "Tạm dừng banner"
              }
              className="
                flex h-9 w-9 items-center justify-center
                rounded-full text-teal-700
                transition-colors hover:bg-teal-100
              "
            >
              {isPaused ? (
                <Play size={15} />
              ) : (
                <Pause size={15} />
              )}
            </button>

            {/* PREVIOUS BUTTON */}

            <button
              type="button"
              onClick={prevBanner}
              aria-label="Banner trước"
              className="
                flex h-10 w-10 items-center justify-center
                rounded-full border border-teal-200
                bg-white/70 text-teal-700
                transition-all duration-300
                hover:border-teal-600 hover:bg-teal-100
              "
            >
              <ChevronLeft size={20} strokeWidth={1.8} />
            </button>

            {/* NEXT BUTTON */}

            <button
              type="button"
              onClick={nextBanner}
              aria-label="Banner tiếp theo"
              className="
                flex h-10 w-10 items-center justify-center
                rounded-full bg-teal-700 text-white
                shadow-md shadow-teal-700/15
                transition-all duration-300
                hover:bg-teal-800
              "
            >
              <ChevronRight size={20} strokeWidth={1.8} />
            </button>

          </div>

        </div>

      </div>

      {/* ==========================================
          2. PRODUCT CATEGORIES
      ========================================== */}

      <section
        className="space-y-6"
        aria-labelledby="product-categories-title"
      >

        {/* SECTION HEADER */}

        <div className="flex items-end justify-between">

          <div className="space-y-2">

            <div className="flex items-center gap-2">

              <span className="h-1 w-7 rounded-full bg-teal-600" />

              <span
                className="
                  text-xs font-medium tracking-[0.15em]
                  text-teal-700
                "
              >
                PRODUCT CATEGORIES
              </span>

            </div>

            <h2
              id="product-categories-title"
              className="
                text-2xl font-semibold tracking-tight
                text-slate-900 sm:text-3xl
              "
            >
              Khám phá danh mục
            </h2>

            <p className="text-sm leading-relaxed text-slate-500">
              Tìm kiếm thiết bị phù hợp với nhu cầu của bạn.
            </p>

          </div>

        </div>

        {/* CATEGORY LIST */}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 sm:gap-5">

          {CATEGORIES.map((category) => {
            const Icon = category.icon;

            return (
              <Link
                key={category.id}
                href={category.href}
                className="
                  group relative isolate overflow-hidden
                  rounded-[24px] border border-slate-200/80
                  bg-white p-4
                  transition-all duration-300
                  hover:-translate-y-1
                  hover:border-teal-300
                  hover:shadow-[0_12px_35px_rgba(15,118,110,0.10)]
                  sm:p-5 lg:p-6
                "
              >

                {/* CATEGORY IMAGE AREA */}

                <div
                  className={`
                    relative flex h-40 items-center justify-center
                    overflow-hidden rounded-2xl bg-gradient-to-br
                    sm:h-44 lg:h-48
                    ${category.background}
                  `}
                >

                  {/* DECORATIVE CIRCLES */}

                  <div
                    className="
                      absolute h-32 w-32 rounded-full
                      border border-teal-300/40
                    "
                  />

                  <div
                    className="
                      absolute h-40 w-40 rounded-full
                      border border-teal-300/20
                    "
                  />

                  <div
                    className="
                      absolute h-28 w-28 rounded-full
                      bg-teal-300/30 blur-2xl
                    "
                  />

                  {/* DECORATIVE CARD */}

                  <div
                    className="
                      absolute h-24 w-24 rotate-12
                      rounded-[24px] border border-white/80
                      bg-white/30
                    "
                  />

                  {/* CATEGORY ICON */}

                  <div
                    className="
                      relative flex h-28 w-28 -rotate-6
                      items-center justify-center rounded-[28px]
                      border border-white/90 bg-white/80
                      shadow-lg shadow-teal-900/10
                      backdrop-blur-md
                      transition-all duration-500
                      group-hover:rotate-0
                      group-hover:scale-110
                    "
                  >

                    <Icon
                      size={64}
                      strokeWidth={1.3}
                      className="text-teal-700"
                      aria-hidden="true"
                    />

                  </div>

                  {/* CATEGORY NUMBER */}

                  <span
                    aria-hidden="true"
                    className="
                      absolute right-3 top-2
                      text-5xl font-semibold
                      tracking-tighter text-teal-900/5
                    "
                  >
                    0{category.id}
                  </span>

                </div>

                {/* CATEGORY INFORMATION */}

                <div className="mt-5 flex items-center justify-between gap-3">

                  <div className="min-w-0 space-y-1.5">

                    <h3
                      className="
                        text-lg font-semibold tracking-tight
                        text-slate-800 transition-colors
                        group-hover:text-teal-700
                      "
                    >
                      {category.name}
                    </h3>

                    <p className="text-xs leading-relaxed text-slate-500 sm:text-sm">
                      {category.description}
                    </p>

                  </div>

                  {/* ARROW BUTTON */}

                  <div
                    className="
                      flex h-10 w-10 shrink-0
                      items-center justify-center
                      rounded-full border border-teal-100
                      bg-teal-50 text-teal-700
                      transition-all duration-300
                      group-hover:border-teal-700
                      group-hover:bg-teal-700
                      group-hover:text-white
                    "
                  >

                    <ArrowUpRight
                      size={19}
                      strokeWidth={1.8}
                      className="
                        transition-transform duration-300
                        group-hover:-translate-y-0.5
                        group-hover:translate-x-0.5
                      "
                    />

                  </div>

                </div>

              </Link>
            );
          })}

        </div>

      </section>

      {/* ==========================================
          4-6. LATEST PRODUCTS & DIRECT PROMOTIONS
      ========================================== */}

      <div className="min-w-0 space-y-10 sm:space-y-14">
        {hasProducts && (promotionError || isPromotionLoading) && (
          <div
            role={promotionError ? "alert" : "status"}
            className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm ${
              promotionError
                ? "border-amber-200 bg-amber-50/60 text-amber-800"
                : "border-teal-100 bg-teal-50/60 text-teal-700"
            }`}
          >
            <div className="flex min-w-0 items-center gap-2.5">
              {promotionError ? (
                <AlertTriangle size={18} className="shrink-0" aria-hidden="true" />
              ) : (
                <LoaderCircle size={18} className="shrink-0 motion-safe:animate-spin" aria-hidden="true" />
              )}
              <div>
                <p className="text-xs font-medium sm:text-sm">
                  {promotionError
                    ? "Không thể kết nối hoặc tải dữ liệu từ Promotion Service."
                    : "Đang kiểm tra khuyến mãi..."}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">Tạm thời hiển thị giá gốc.</p>
              </div>
            </div>
            {promotionError && (
              <button
                type="button"
                onClick={() => setPromotionAttempt((prev) => prev + 1)}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-amber-200 bg-white px-3 py-2 text-xs font-semibold text-amber-800 transition hover:bg-amber-100"
              >
                <RefreshCw size={14} />
                Thử lại
              </button>
            )}
          </div>
        )}

        <LatestProductsSection
          config={LATEST_SECTIONS.phones}
          state={phones.state}
          promotions={promotions}
          onRetry={phones.retry}
        />

        <LatestProductsSection
          config={LATEST_SECTIONS.laptops}
          state={laptops.state}
          promotions={promotions}
          onRetry={laptops.retry}
        />

        <LatestProductsSection
          config={LATEST_SECTIONS.tablets}
          state={tablets.state}
          promotions={promotions}
          onRetry={tablets.retry}
        />
      </div>

      {/* ==========================================
          7. FEATURED BRANDS
      ========================================== */}

      <FeaturedBrandsSection />


      {/* ==========================================
          8. STORE LOCATIONS
      ========================================== */}


      {/* ==========================================
          9. SERVICE COMMITMENTS
      ========================================== */}

      <section
        aria-labelledby="service-commitments-title"
        className="min-w-0 space-y-5 sm:space-y-6"
      >
        {/* SECTION HEADER */}
        <div className="flex flex-wrap items-start gap-3 sm:gap-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-teal-100 bg-teal-50 text-teal-700 sm:h-14 sm:w-14">
            <ShieldCheck size={25} strokeWidth={1.65} aria-hidden="true" />
          </div>

          <div className="min-w-0 space-y-1">
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-teal-700">
              SHOP WITH CONFIDENCE
            </p>
            <h2
              id="service-commitments-title"
              className="text-xl font-semibold tracking-tight text-slate-900 sm:text-3xl"
            >
              An tâm mua sắm cùng chúng tôi
            </h2>
            <p className="text-xs leading-relaxed text-slate-500 sm:text-sm">
              Đồng hành cùng bạn từ lúc lựa chọn sản phẩm đến sau khi mua hàng.
            </p>
          </div>
        </div>

        {/* SERVICE COMMITMENTS */}
        <div className="relative isolate overflow-hidden rounded-[24px] border border-teal-100 bg-gradient-to-br from-teal-50/80 via-white to-slate-50 p-3 shadow-[0_8px_32px_rgba(15,118,110,0.05)] sm:p-5 lg:p-6">
          <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-32 h-72 w-72 rounded-full border border-teal-200/40" />
          <div aria-hidden="true" className="pointer-events-none absolute -right-12 -top-20 h-52 w-52 rounded-full border border-teal-200/40" />

          <ul className="relative grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6 lg:gap-4">
            {SERVICE_COMMITMENTS.map((commitment) => {
              const Icon = commitment.icon;

              return (
                <li
                  key={commitment.id}
                  className="group relative flex min-w-0 flex-col items-center overflow-hidden rounded-2xl border border-slate-200/80 bg-white px-3 py-5 text-center shadow-sm transition-[border-color,box-shadow,transform] duration-300 hover:border-teal-300 hover:shadow-[0_10px_24px_rgba(15,118,110,0.09)] motion-safe:hover:-translate-y-1 motion-reduce:transition-none sm:px-4 sm:py-6"
                >
                  {/* TOP ACCENT */}
                  <span aria-hidden="true" className="absolute inset-x-0 top-0 h-[3px] origin-left scale-x-0 bg-gradient-to-r from-teal-700 to-teal-300 transition-transform duration-300 group-hover:scale-x-100 motion-reduce:transition-none" />

                  {/* SERVICE ICON */}
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-teal-100 bg-gradient-to-br from-teal-50 to-teal-100/80 text-teal-700 transition-colors duration-300 group-hover:border-teal-700 group-hover:bg-teal-700 group-hover:from-teal-700 group-hover:to-teal-700 group-hover:text-white sm:h-14 sm:w-14">
                    <Icon size={27} strokeWidth={1.65} aria-hidden="true" />
                  </span>

                  <h3 className="mt-4 text-sm font-semibold leading-5 tracking-tight text-slate-900 transition-colors group-hover:text-teal-700">
                    {commitment.title}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-slate-500">
                    {commitment.description}
                  </p>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

    </section>
  );
}
