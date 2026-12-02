"use client";

import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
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

type Filters = { search: string; categoryId: string; brandId: string };
type Query = Filters & { page: number; pageSize: number };
type LoadState =
  | { key: string; status: "success"; response: ProductListResponse }
  | { key: string; status: "error"; message: string };

// ============================================================
// 2. CONSTANTS
// ============================================================

const EMPTY_FILTERS: Filters = { search: "", categoryId: "", brandId: "" };

// ID theo dữ liệu MongoDB hiện tại. Thay bằng API category-list sau.
const CATEGORY_OPTIONS = [
  { id: "1", label: "Điện thoại di động", color: "bg-blue-50 text-blue-700" },
  { id: "2", label: "Máy tính xách tay", color: "bg-indigo-50 text-indigo-700" },
  { id: "3", label: "Máy tính bảng", color: "bg-teal-50 text-teal-700" },
];

// Điều chỉnh theo thư mục hình ảnh thực tế của frontend.
const PRODUCT_IMAGE_BASE = (
  process.env.NEXT_PUBLIC_PRODUCT_IMAGE_BASE_URL || "/public/product"
).replace(/\/+$/, "");

const NUMBER_FORMATTER = new Intl.NumberFormat("vi-VN");
const VND_FORMATTER = new Intl.NumberFormat("vi-VN", {
  style: "currency",
  currency: "VND",
  maximumFractionDigits: 0,
});

const INPUT_CLASS = "h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-700 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100";
const BUTTON_CLASS = "inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40";
const PRIMARY_CLASS = "inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50";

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

function getErrorMessage(error: unknown) {
  const err = error as {
    response?: { status?: number; data?: { message?: string | string[] } };
    message?: string;
  } | null;
  const message = err?.response?.data?.message;
  if (Array.isArray(message)) return message.join(", ");
  if (typeof message === "string" && message.trim()) return message;
  if (err?.response?.status === 401) return "Phiên đăng nhập đã hết hạn.";
  if (err?.response?.status === 403) return "Bạn không có quyền xem danh sách sản phẩm.";
  if (!err?.response && err?.message === "Network Error") return "Không thể kết nối đến Product Service.";
  return err?.message || "Không thể tải danh sách sản phẩm.";
}

function getImageSrc(image: string) {
  if (!image?.trim()) return "";
  const value = image.trim();
  if (/^https?:\/\//i.test(value) || (value.startsWith("/") && !value.startsWith("//"))) return value;
  return `${PRODUCT_IMAGE_BASE}/${value.split("/").map(encodeURIComponent).join("/")}`;
}

function ProductImage({ image, name }: { image: string; name: string }) {
  const src = getImageSrc(image);
  const [failedSrc, setFailedSrc] = useState("");
  return (
    <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5">
      {!src || failedSrc === src ? (
        <svg aria-label="Không có hình ảnh" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} className="h-7 w-7 text-slate-300">
          <rect x="3" y="3" width="18" height="18" rx="3" />
          <circle cx="8.5" cy="8.5" r="1.5" />
          <path d="m3 17 5-5 4 4 4-5 5 6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={name} loading="lazy" decoding="async" width={64} height={64} onError={() => setFailedSrc(src)} className="h-full w-full object-contain" />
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
// 4. MAIN PAGE
// ============================================================

export default function ManageProductPage() {
  // 4.1. STATE
  const [filters, setFilters] = useState<Filters>({ ...EMPTY_FILTERS });
  const [query, setQuery] = useState<Query>({ ...EMPTY_FILTERS, page: 1, pageSize: 10 });
  const [reloadKey, setReloadKey] = useState(0);
  const [result, setResult] = useState<LoadState | null>(null);

  // Ghi nhớ thương hiệu đã gặp qua API list, kèm danh mục tương ứng.
  // Chưa có brand-list Admin; vẫn hỗ trợ nhập ID khác khi cần.
  const [knownBrands, setKnownBrands] = useState<Record<string, { name: string; categoryIds: string[] }>>({});
  const [customBrand, setCustomBrand] = useState(false);
  const { search, categoryId, brandId, page, pageSize } = query;
  const requestKey = JSON.stringify([search, categoryId, brandId, page, pageSize, reloadKey]);
  const currentResult = result?.key === requestKey ? result : null;
  const loading = currentResult === null;
  const error = currentResult?.status === "error" ? currentResult.message : "";
  const response = currentResult?.status === "success" ? currentResult.response : null;
  const products = response?.data;
  const total = response?.total ?? 0;
  const totalPages = Math.max(1, response?.pagination.totalPages ?? 1);

  // 4.2. FETCH PRODUCT LIST (SERVER-SIDE FILTER & PAGINATION)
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

        setKnownBrands((previous) => {
          const next = { ...previous };
          for (const product of data.data) {
            if (!product.brandId || !product.brandName) continue;
            const existing = next[product.brandId];
            next[product.brandId] = {
              name: product.brandName,
              categoryIds: [...new Set([...(existing?.categoryIds ?? []), product.categoryId])],
            };
          }
          return next;
        });
        setResult({ key: requestKey, status: "success", response: data });
      } catch (err) {
        if (!ignore) setResult({ key: requestKey, status: "error", message: getErrorMessage(err) });
      }
    }

    void fetchProducts();
    return () => { ignore = true; };
  }, [search, categoryId, brandId, page, pageSize, requestKey]);

  // 4.3. SUMMARY
  const displayed = products?.length ?? 0;

  // 4.4. PAGINATION
  const pageNumbers = useMemo(() => {
    const start = Math.max(1, Math.min(page - 2, totalPages - 4));
    const end = Math.min(totalPages, start + 4);
    return Array.from({ length: Math.max(0, end - start + 1) }, (_, index) => start + index);
  }, [page, totalPages]);

  const startIndex = (page - 1) * pageSize;
  const hasFilters = Boolean(search || categoryId || brandId);
  const brandOptions = Object.entries(knownBrands)
    .filter(([id, brand]) =>
      !filters.categoryId || brand.categoryIds.includes(filters.categoryId) || id === filters.brandId,
    )
    .sort((a, b) => a[1].name.localeCompare(b[1].name, "vi"));

  // 4.5. HANDLERS
  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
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
    setCustomBrand(false);
    setFilters({ ...EMPTY_FILTERS });
    setQuery((previous) => ({ ...previous, ...EMPTY_FILTERS, page: 1 }));
    setReloadKey((previous) => previous + 1);
  }

  function handleRefresh() {
    setReloadKey((previous) => previous + 1);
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
              <select value={filters.categoryId} onChange={(event) => { setCustomBrand(false); setFilters((previous) => ({ ...previous, categoryId: event.target.value, brandId: "" })); }} className={INPUT_CLASS}>
                <option value="">Tất cả danh mục</option>
                {CATEGORY_OPTIONS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
              </select>
            </label>
            <div className="min-w-0">
              <label htmlFor="product-brand-filter" className="mb-1.5 block text-xs font-semibold text-slate-600">Thương hiệu</label>
              <div className="relative">
                <Icon name="brand" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <select
                  id="product-brand-filter"
                  value={customBrand ? "__custom__" : filters.brandId}
                  onChange={(event) => {
                    const value = event.target.value;
                    setCustomBrand(value === "__custom__");
                    setFilters((previous) => ({ ...previous, brandId: value === "__custom__" ? "" : value }));
                  }}
                  className={`${INPUT_CLASS} appearance-none pl-9 pr-9`}
                >
                  <option value="">Tất cả thương hiệu</option>
                  {brandOptions.map(([id, brand]) => (
                    <option key={id} value={id}>{brand.name}</option>
                  ))}
                  <option value="__custom__">Nhập mã thương hiệu khác...</option>
                </select>
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400">
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </div>
              {customBrand && (
                <input
                  aria-label="Mã thương hiệu"
                  type="text"
                  value={filters.brandId}
                  onChange={(event) => setFilters((previous) => ({ ...previous, brandId: event.target.value }))}
                  placeholder="Nhập mã thương hiệu"
                  required
                  className={`${INPUT_CLASS} mt-2`}
                />
              )}
            </div>
            <div className="flex gap-2 md:justify-end xl:pt-[22px]">
              <button type="submit" className={`${PRIMARY_CLASS} flex-1 md:flex-none`}>Áp dụng</button>
              <button type="button" onClick={handleResetFilters} className={`${BUTTON_CLASS} flex-1 md:flex-none`}>Đặt lại</button>
            </div>
          </form>

          {/* RESULT INFORMATION */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
            <div aria-live="polite">
              <p className="text-sm text-slate-500">Kết quả: <span className="font-semibold text-slate-900">{response ? formatNumber(total) : "—"}</span> sản phẩm</p>
              {hasFilters && <p className="mt-1 text-xs text-slate-500">{[search && `Từ khóa: ${search}`, categoryId && (CATEGORY_OPTIONS.find((item) => item.id === categoryId)?.label ?? `Danh mục #${categoryId}`), brandId && `Thương hiệu: ${knownBrands[brandId]?.name ?? `#${brandId}`}`].filter(Boolean).join(" · ")}</p>}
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
              <table className="w-full min-w-[820px] text-left text-sm">
                <thead className="border-y border-slate-200 bg-slate-50">
                  <tr className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <th scope="col" className="w-16 px-5 py-4">STT</th>
                    <th scope="col" className="min-w-[250px] px-5 py-4">Sản phẩm</th>
                    <th scope="col" className="px-5 py-4">Danh mục</th>
                    <th scope="col" className="px-5 py-4">Thương hiệu</th>
                    <th scope="col" className="px-5 py-4 text-center">Biến thể</th>
                    <th scope="col" className="px-5 py-4 text-right">Giá bán</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {products.map((product, index) => {
                    const category = CATEGORY_OPTIONS.find((item) => item.id === product.categoryId);
                    return (
                      <tr key={product._id} className="transition hover:bg-slate-50/80">
                        <td className="px-5 py-4 text-sm tabular-nums text-slate-500">{startIndex + index + 1}</td>
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-3">
                            <ProductImage image={product.image} name={product.name} />
                            <div className="min-w-0">
                              <p className="max-w-[300px] font-semibold leading-5 text-slate-900">{product.name}</p>
                              <p title={product.slug} className="mt-1 max-w-[230px] truncate text-xs text-slate-500">{product.slug}</p>
                              <p title={product._id} className="mt-1 max-w-[230px] truncate font-mono text-[11px] text-slate-400">ID: {product._id}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-4"><span className={`inline-flex whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-semibold ${category?.color ?? "bg-slate-100 text-slate-700"}`}>{product.categoryName ?? category?.label ?? `#${product.categoryId}`}</span></td>
                        <td className="px-5 py-4"><p className="font-medium text-slate-800">{product.brandName ?? `#${product.brandId}`}</p><p className="mt-1 text-xs text-slate-400">ID: {product.brandId}</p></td>
                        <td className="px-5 py-4 text-center"><span className="inline-flex min-w-10 justify-center rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-sm font-semibold tabular-nums text-slate-700">{formatNumber(product.variantCount)}</span></td>
                        <td className="whitespace-nowrap px-5 py-4 text-right">
                          <p className="font-semibold tabular-nums text-slate-900">{formatCurrency(product.minPrice)}</p>
                          {product.maxPrice != null && product.maxPrice !== product.minPrice && <p className="mt-1 text-xs tabular-nums text-slate-500">đến {formatCurrency(product.maxPrice)}</p>}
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
    </div>
  );
}
