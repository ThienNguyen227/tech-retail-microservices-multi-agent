'use client';

import { useId, useRef, useState, useTransition } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  Check, ChevronRight, Cpu, HardDrive, Layers, Loader2,
  RotateCcw, SlidersHorizontal, Wallet, X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

type Brand = {
  _id: string;
  id: string;
  name: string;
  slug: string;
  categoryId: string;
  image?: string;
};

type ProductFilterProps = {
  brands: Brand[];
  productCount: number;
  categorySlug: string;
};

type FilterKey = 'brand' | 'ram' | 'storage' | 'ssd';
type Filters = Record<FilterKey, string[]> & { maxPrice: number | null };
type Option = { value: string; label: string };

const PRICE_MAX = 100_000_000;
const PRICE_STEP = 500_000;
const PHONE_RAM = [3, 4, 6, 8, 12, 16, 24];
const LAPTOP_RAM = [4, 8, 12, 16, 24, 32, 48, 64, 96, 128];
const STORAGE_OPTIONS = [32, 64, 128, 256, 512, 1024, 2048];
const SSD_OPTIONS = [128, 256, 512, 1024, 2048, 4096];
const FILTER_KEYS: FilterKey[] = ['brand', 'ram', 'storage', 'ssd'];

const money = (value: number) => `${value.toLocaleString('vi-VN')}đ`;

function emptyFilters(): Filters {
  return { brand: [], ram: [], storage: [], ssd: [], maxPrice: null };
}

function readFilters(params: URLSearchParams, categorySlug: string): Filters {
  const readList = (key: FilterKey) => [...new Set(params.getAll(key)
    .flatMap((value) => value.split(','))
    .map((value) => value.trim()).filter(Boolean))];
  const rawPrice = params.get('maxPrice');
  const price = rawPrice !== null && /^\d+$/.test(rawPrice) ? Number(rawPrice) : null;
  const isPhone = categorySlug === 'dien-thoai-di-dong';
  const isLaptop = categorySlug === 'may-tinh-xach-tay';
  const isTablet = categorySlug === 'may-tinh-bang';
  return {
    brand: readList('brand'),
    ram: isPhone || isLaptop ? readList('ram') : [],
    storage: isPhone || isTablet ? readList('storage') : [],
    ssd: isLaptop ? readList('ssd') : [],
    maxPrice: price !== null && Number.isSafeInteger(price) && price >= 0 ? price : null,
  };
}

function capacityLabel(value: string): string {
  const size = Number(value);
  return size >= 1024 && size % 1024 === 0 ? `${size / 1024}TB` : `${value}GB`;
}

function capacityOptions(values: number[]): Option[] {
  return values.map((value) => ({ value: String(value), label: capacityLabel(String(value)) }));
}

function countFilters(filters: Filters): number {
  return FILTER_KEYS.reduce((sum, key) => sum + filters[key].length, 0) + (filters.maxPrice !== null ? 1 : 0);
}

function GroupHeading({ icon: Icon, title, description, count }: {
  icon: LucideIcon; title: string; description?: string; count?: number;
}) {
  return (
    <div className="flex items-center gap-3">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
        <Icon className="h-5 w-5" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <h3 className="text-sm font-bold text-slate-900 sm:text-base">{title}</h3>
        {description && <p className="mt-0.5 text-xs leading-5 text-slate-500">{description}</p>}
      </div>
      {!!count && <span className="shrink-0 text-xs font-semibold text-teal-700">{count} đã chọn</span>}
    </div>
  );
}

function BrandLogo({ brand }: { brand: Brand }) {
  const [failed, setFailed] = useState(false);
  if (!brand.image || failed) {
    return <span className="flex h-9 items-center justify-center text-lg font-extrabold text-slate-700" aria-hidden="true">{brand.name.slice(0, 2).toUpperCase()}</span>;
  }
  return (
    // Logo thương hiệu lấy từ public/brand, giống thanh thương hiệu ngang.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={`/brand/${encodeURIComponent(brand.image)}`} alt="" onError={() => setFailed(true)}
      className="h-9 w-full max-w-24 object-contain" />
  );
}

function BrandGroup({ brands, selected, onToggle }: {
  brands: Brand[]; selected: string[]; onToggle: (value: string) => void;
}) {
  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
      <GroupHeading icon={Layers} title="Thương hiệu" description="Chọn một hoặc nhiều hãng yêu thích" count={selected.length} />
      <div className="grid grid-cols-2 gap-2.5 min-[400px]:grid-cols-3 sm:grid-cols-4">
        {[...brands].sort((a, b) => Number(a.id) - Number(b.id)).map((brand) => {
          const active = selected.includes(brand.slug);
          return (
            <button key={brand.slug} type="button" aria-pressed={active} onClick={() => onToggle(brand.slug)}
              className={`relative flex min-h-[90px] min-w-0 flex-col items-center justify-center gap-2 rounded-xl border px-2 py-3 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 ${active ? 'border-teal-600 bg-teal-50 ring-1 ring-teal-600' : 'border-slate-200 bg-white hover:border-teal-400 hover:bg-slate-50'}`}>
              {active && <span className="absolute right-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-teal-600 text-white"><Check className="h-3 w-3" aria-hidden="true" /></span>}
              <BrandLogo key={`${brand.slug}:${brand.image ?? ''}`} brand={brand} />
              <span className={`max-w-full truncate text-xs font-semibold ${active ? 'text-teal-800' : 'text-slate-600'}`}>{brand.name}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function FilterGroup({ title, icon, options, selected, onToggle }: {
  title: string; icon: LucideIcon; options: Option[]; selected: string[]; onToggle: (value: string) => void;
}) {
  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
      <GroupHeading icon={icon} title={title} count={selected.length} />
      <div className="flex flex-wrap gap-2">
        {options.map((option) => {
          const active = selected.includes(option.value);
          return (
            <button key={option.value} type="button" aria-pressed={active} onClick={() => onToggle(option.value)}
              className={`inline-flex min-h-10 min-w-16 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 ${active ? 'border-teal-600 bg-teal-50 text-teal-800 ring-1 ring-teal-600' : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-teal-400 hover:bg-white'}`}>
              {option.label}{active && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
            </button>
          );
        })}
      </div>
    </section>
  );
}

export default function ProductFilter({ brands, productCount, categorySlug }: ProductFilterProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [isPending, startTransition] = useTransition();
  const [draft, setDraft] = useState<Filters>(emptyFilters);

  const applied = readFilters(new URLSearchParams(searchParams.toString()), categorySlug);
  const appliedCount = countFilters(applied);
  const selectedCount = countFilters(draft);
  const isPhone = categorySlug === 'dien-thoai-di-dong';
  const isLaptop = categorySlug === 'may-tinh-xach-tay';
  const isTablet = categorySlug === 'may-tinh-bang';
  const priceCeiling = Math.max(PRICE_MAX, Math.ceil((applied.maxPrice ?? 0) / PRICE_STEP) * PRICE_STEP);
  const priceProgress = Math.min(100, (draft.maxPrice ?? priceCeiling) / priceCeiling * 100);
  const categoryName = isPhone ? 'Điện thoại di động' : isLaptop ? 'Máy tính xách tay' : isTablet ? 'Máy tính bảng' : 'Sản phẩm';
  const presets = isLaptop ? [10, 15, 20, 30, 50] : isTablet ? [5, 10, 15, 20, 30] : [5, 10, 15, 25, 40];

  const openFilter = () => {
    setDraft(applied);
    if (!dialogRef.current?.open) dialogRef.current?.showModal();
  };
  const closeFilter = () => dialogRef.current?.close();

  const toggle = (key: FilterKey, value: string) => {
    setDraft((prev) => ({ ...prev, [key]: prev[key].includes(value)
      ? prev[key].filter((item) => item !== value) : [...prev[key], value] }));
  };

  const setPrice = (value: number | null) => setDraft((prev) => ({ ...prev, maxPrice: value }));

  const applyFilter = () => {
    const params = new URLSearchParams(searchParams.toString());
    for (const key of FILTER_KEYS) params.delete(key);
    if (draft.brand.length) params.set('brand', draft.brand.join(','));
    if ((isPhone || isLaptop) && draft.ram.length) params.set('ram', draft.ram.join(','));
    if ((isPhone || isTablet) && draft.storage.length) params.set('storage', draft.storage.join(','));
    if (isLaptop && draft.ssd.length) params.set('ssd', draft.ssd.join(','));
    if (draft.maxPrice !== null) params.set('maxPrice', String(draft.maxPrice));
    else params.delete('maxPrice');
    params.delete('page');
    const query = params.toString();
    closeFilter();
    if (query === searchParams.toString()) return;
    startTransition(() => router.push(query ? `${pathname}?${query}` : pathname, { scroll: false }));
  };

  const chips = FILTER_KEYS.flatMap((key) => draft[key].map((value) => ({
    key, value,
    label: key === 'brand' ? (brands.find((brand) => brand.slug === value)?.name ?? value)
      : `${key === 'ram' ? 'RAM ' : key === 'ssd' ? 'SSD ' : ''}${capacityLabel(value)}`,
  })));

  return (
    <>
      <button type="button" disabled={isPending} aria-haspopup="dialog" onClick={openFilter}
        className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-teal-200 bg-white px-4 py-2.5 text-sm font-bold text-teal-800 shadow-sm transition hover:border-teal-500 hover:bg-teal-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 disabled:opacity-60">
        {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <SlidersHorizontal className="h-4 w-4" />}
        {isPending ? 'Đang lọc...' : 'Bộ lọc'}
        {appliedCount > 0 && <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-teal-600 px-1.5 text-xs text-white">{appliedCount}</span>}
      </button>

      <dialog ref={dialogRef} aria-labelledby={titleId}
        onClick={(event) => { if (event.target === event.currentTarget) closeFilter(); }}
        className="fixed inset-0 m-auto max-h-[92dvh] w-[calc(100%_-_1.5rem)] max-w-[760px] overflow-hidden rounded-3xl border-0 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/50 backdrop:backdrop-blur-sm">
        <div className="flex max-h-[92dvh] flex-col">
          {/* HEADER */}
          <header className="shrink-0 border-b border-slate-200 bg-white px-4 py-4 sm:px-6 sm:py-5">
            <div className="flex items-center gap-3">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-teal-600 text-white shadow-sm"><SlidersHorizontal className="h-6 w-6" aria-hidden="true" /></span>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-teal-700">{categoryName}</p>
                <h2
                  id={titleId}
                  className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl"
                >
                  Bộ lọc sản phẩm
                </h2>
              </div>
              <button type="button" autoFocus aria-label="Đóng bộ lọc" onClick={closeFilter} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"><X className="h-5 w-5" /></button>
            </div>
          </header>

          {/* CONTENT */}
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain bg-slate-50 p-4 sm:p-6">
            {selectedCount > 0 && (
              <section className="space-y-3 rounded-2xl border border-teal-100 bg-teal-50/70 p-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-teal-900">Đã chọn ({selectedCount})</h3>
                  <button type="button" onClick={() => setDraft(emptyFilters())} className="text-xs font-semibold text-teal-800 hover:underline">Bỏ tất cả</button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {chips.map(({ key, value, label }) => (
                    <button type="button" key={`${key}:${value}`} aria-label={`Bỏ ${label}`} onClick={() => toggle(key, value)} className="inline-flex items-center gap-1.5 rounded-full border border-teal-200 bg-white px-3 py-1.5 text-xs font-semibold text-teal-800 hover:border-teal-600"><span>{label}</span><X className="h-3 w-3" /></button>
                  ))}
                  {draft.maxPrice !== null && <button type="button" aria-label="Bỏ giới hạn giá" onClick={() => setPrice(null)} className="inline-flex items-center gap-1.5 rounded-full border border-teal-200 bg-white px-3 py-1.5 text-xs font-semibold text-teal-800">≤ {money(draft.maxPrice)}<X className="h-3 w-3" /></button>}
                </div>
              </section>
            )}

            {brands.length > 0 && <BrandGroup brands={brands} selected={draft.brand} onToggle={(value) => toggle('brand', value)} />}

            {/* PRICE */}
            <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
              <GroupHeading icon={Wallet} title="Khoảng giá" description="Lọc theo giá gốc của sản phẩm" />
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5"><p className="text-xs text-slate-500">Từ</p><p className="mt-1 text-sm font-bold">0đ</p></div>
                <div className="rounded-xl border border-teal-200 bg-teal-50 px-3 py-2.5"><p className="text-xs text-teal-700">Đến</p><p className="mt-1 text-sm font-extrabold text-teal-800">{draft.maxPrice === null ? 'Không giới hạn' : money(draft.maxPrice)}</p></div>
              </div>
              <div className="px-1 py-2">
                <input aria-label="Giá tối đa" type="range" min={0} max={priceCeiling} step={PRICE_STEP} value={draft.maxPrice ?? priceCeiling}
                  onChange={(event) => setPrice(Number(event.target.value))}
                  className="h-2 w-full cursor-pointer appearance-none rounded-full accent-teal-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 focus-visible:ring-offset-4 [&::-webkit-slider-thumb]:h-5 [&::-webkit-slider-thumb]:w-5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-white [&::-webkit-slider-thumb]:bg-teal-600 [&::-webkit-slider-thumb]:shadow-md [&::-moz-range-thumb]:h-4 [&::-moz-range-thumb]:w-4 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-white [&::-moz-range-thumb]:bg-teal-600"
                  style={{ background: `linear-gradient(to right, #0d9488 0%, #0d9488 ${priceProgress}%, #e2e8f0 ${priceProgress}%, #e2e8f0 100%)` }} />
                <div className="mt-2 flex justify-between text-xs text-slate-500"><span>0đ</span><span>{money(priceCeiling)}</span></div>
              </div>
              <div className="flex flex-wrap gap-2">
                {[null, ...presets.map((value) => value * 1_000_000)].map((value) => (
                  <button type="button" key={value ?? 'all'} aria-pressed={draft.maxPrice === value} onClick={() => setPrice(value)}
                    className={`rounded-xl border px-3 py-2 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 ${draft.maxPrice === value ? 'border-teal-600 bg-teal-50 text-teal-800' : 'border-slate-200 text-slate-600 hover:border-teal-400'}`}>
                    {value === null ? 'Không giới hạn' : `≤ ${value / 1_000_000} triệu`}
                  </button>
                ))}
              </div>
            </section>

            {(isPhone || isLaptop) && <FilterGroup icon={Cpu} title="RAM" options={capacityOptions(isPhone ? PHONE_RAM : LAPTOP_RAM)} selected={draft.ram} onToggle={(value) => toggle('ram', value)} />}
            {(isPhone || isTablet) && <FilterGroup icon={HardDrive} title="Dung lượng" options={capacityOptions(STORAGE_OPTIONS)} selected={draft.storage} onToggle={(value) => toggle('storage', value)} />}
            {isLaptop && <FilterGroup icon={HardDrive} title="Ổ cứng SSD" options={capacityOptions(SSD_OPTIONS)} selected={draft.ssd} onToggle={(value) => toggle('ssd', value)} />}
          </div>

          {/* FOOTER */}
          <footer className="shrink-0 border-t border-slate-200 bg-white px-4 py-4 sm:px-6">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-1 text-xs text-slate-500">
              <span>Hiện có <strong className="text-slate-800">{productCount.toLocaleString('vi-VN')}</strong> sản phẩm</span>
              <span>{selectedCount} tiêu chí đã chọn</span>
            </div>
            <div className="grid grid-cols-[auto_1fr] gap-3">
              <button type="button" onClick={() => setDraft(emptyFilters())} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 sm:px-5"><RotateCcw className="h-4 w-4" />Xóa tất cả</button>
              <button type="button" onClick={applyFilter} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-teal-600 px-4 text-sm font-bold text-white shadow-sm transition hover:bg-teal-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 focus-visible:ring-offset-2">Áp dụng bộ lọc<ChevronRight className="h-4 w-4" /></button>
            </div>
          </footer>
        </div>
      </dialog>
    </>
  );
}
