import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Link, useFocusEffect } from 'expo-router';
import {
  ArrowUpRight, BadgeCheck, ChevronLeft, ChevronRight, CreditCard, Headphones,
  Laptop, PackageX, Pause, Play, RefreshCw, ShieldCheck, Smartphone, Store, Tablet,
  Tags, TriangleAlert, Truck, type LucideIcon,
} from 'lucide-react-native';
import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, AppState, Pressable, RefreshControl, Text, View } from 'react-native';

import HomeProductCard, { type HomeProduct, type HomeProductCategory, type PromotionDiscount } from '@/components/home-product-card';
import { StoreScrollView } from '@/components/store-scroll-to-top';
import { FRONTEND_ASSET_URL } from '@/constants/api';
import { customerProductService } from '@/lib/axios/services/customer-services/product_service';
import { customerPromotionService } from '@/lib/axios/services/customer-services/promotion_service';

// ==========================================
// 1. HOME PAGE DATA
// ==========================================

// PRODUCT CATEGORIES
const CATEGORIES = [
  {
    slug: 'dien-thoai-di-dong', name: 'Điện thoại', icon: Smartphone,
    description: 'Kết nối mọi khoảnh khắc', colors: ['#f0fdfa', '#ccfbf1'],
  },
  {
    slug: 'may-tinh-xach-tay', name: 'Laptop', icon: Laptop,
    description: 'Nâng tầm hiệu suất', colors: ['#ecfdf5', '#ccfbf1'],
  },
  {
    slug: 'may-tinh-bang', name: 'Máy tính bảng', icon: Tablet,
    description: 'Sáng tạo không giới hạn', colors: ['#ecfeff', '#ccfbf1'],
  },
] as const;

// HERO BANNERS
const BANNERS = [
  {
    ...CATEGORIES[0],
    label: 'SMARTPHONE COLLECTION', collection: 'Điện thoại thông minh',
    title: 'Công nghệ mới.', subtitle: 'Trải nghiệm mới.',
    intro: 'Khám phá những dòng điện thoại thông minh với thiết kế tinh tế, hiệu năng mạnh mẽ và công nghệ đột phá.',
  },
  {
    ...CATEGORIES[1],
    label: 'LAPTOP COLLECTION', collection: 'Máy tính xách tay',
    title: 'Hiệu năng mạnh mẽ.', subtitle: 'Bứt phá giới hạn.',
    intro: 'Khơi nguồn sáng tạo với những dòng laptop hiện đại, đáp ứng mọi nhu cầu học tập, làm việc và giải trí.',
  },
  {
    ...CATEGORIES[2],
    label: 'TABLET COLLECTION', collection: 'Máy tính bảng',
    title: 'Thiết kế tinh tế.', subtitle: 'Sáng tạo không giới hạn.',
    intro: 'Tận hưởng sự linh hoạt trong từng khoảnh khắc với những dòng máy tính bảng thế hệ mới.',
  },
] as const;

// LATEST PRODUCT SECTIONS
const LATEST_SECTIONS = [
  { ...CATEGORIES[0], title: 'Điện thoại mới nhất', caption: 'Khám phá những mẫu điện thoại mới được cập nhật.' },
  { ...CATEGORIES[1], title: 'Laptop mới nhất', caption: 'Những lựa chọn mới cho học tập, công việc và sáng tạo.' },
  { ...CATEGORIES[2], title: 'Máy tính bảng mới nhất', caption: 'Trải nghiệm linh hoạt với những thiết bị mới được cập nhật.' },
] as const;

// SERVICE COMMITMENTS
const SERVICE_COMMITMENTS = [
  { icon: ShieldCheck, title: 'Sản phẩm chính hãng', description: 'Thông tin sản phẩm và nguồn gốc rõ ràng.' },
  { icon: Truck, title: 'Giao hàng tận nơi', description: 'Đặt hàng trực tuyến, nhận hàng thuận tiện.' },
  { icon: BadgeCheck, title: 'Bảo hành sản phẩm', description: 'Hỗ trợ tra cứu và tiếp nhận yêu cầu bảo hành.' },
  { icon: CreditCard, title: 'Thanh toán an toàn', description: 'Linh hoạt với COD, MoMo và VNPAY.' },
  { icon: Headphones, title: 'Hỗ trợ khách hàng', description: 'Tư vấn, tìm kiếm và tra cứu sản phẩm.' },
  { icon: Store, title: 'Hệ thống cửa hàng', description: 'Khám phá các chi nhánh và mua sắm trực tiếp.' },
] as const;

// ==========================================
// 2. PAGE TYPES & REQUEST CONFIGURATION
// ==========================================

type LatestSection = (typeof LATEST_SECTIONS)[number];
type LatestProductsState = {
  status: 'loading' | 'ready' | 'error';
  products: HomeProduct[];
};

type HomeBrand = {
  id?: string | number;
  name: string;
  slug: string;
  image?: string;
};

type BrandResult =
  | { refreshKey: number; status: 'ready'; brands: HomeBrand[] }
  | { refreshKey: number; status: 'error' };

const LOADING_PRODUCTS: LatestProductsState = { status: 'loading', products: [] };
const EMPTY_PROMOTIONS: PromotionDiscount[] = [];
const LATEST_PRODUCT_LIMIT = 9;
const PRODUCTS_PER_PAGE = 3;

function categoryHref(slug: HomeProductCategory, brand?: string) {
  return { pathname: '/customer/product-category/[slug]', params: brand ? { slug, brand } : { slug } } as const;
}

// ==========================================
// 3. LOAD LATEST PRODUCTS BY CATEGORY
// ==========================================

function useLatestProducts(category: HomeProductCategory, refreshKey: number) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ refreshKey: number; attempt: number; state: LatestProductsState } | null>(null);

  useEffect(() => {
    const abort = new AbortController();

    async function loadProducts() {
      try {
        const response = await customerProductService.getLatestProducts(category, abort.signal);
        if (!Array.isArray(response?.products)) throw new Error('Dữ liệu sản phẩm không hợp lệ.');

        // Trang chủ mobile dùng tối đa 9 sản phẩm để chia thành các lượt 3 thẻ.
        const products = response.products.slice(0, LATEST_PRODUCT_LIMIT) as HomeProduct[];
        if (products.some((product) => !product?._id || !product.slug || !Array.isArray(product.variants)
          || product.variants.some((variant) => typeof variant?.sku !== 'string' || !variant.sku.trim()))) {
          throw new Error('Dữ liệu biến thể sản phẩm không hợp lệ.');
        }

        if (!abort.signal.aborted) setResult({ refreshKey, attempt, state: { status: 'ready', products } });
      } catch {
        if (!abort.signal.aborted) setResult({ refreshKey, attempt, state: { status: 'error', products: [] } });
      }
    }

    void loadProducts();
    return () => abort.abort();
  }, [category, refreshKey, attempt]);

  const retry = useCallback(() => setAttempt((previous) => previous + 1), []);

  // Chỉ hiển thị kết quả của lượt tải hiện tại.
  return {
    state: result?.refreshKey === refreshKey && result.attempt === attempt ? result.state : LOADING_PRODUCTS,
    refreshing: refreshKey > 0 && result?.refreshKey !== refreshKey,
    retry,
  };
}

// ==========================================
// 4. SHARED SECTION COMPONENTS
// ==========================================

function SectionHeading({ icon: Icon, title, description }: { icon: LucideIcon; title: string; description: string }) {
  return (
    <View className="flex-row items-start gap-3">
      <View className="h-11 w-11 items-center justify-center rounded-2xl border border-teal-100 bg-teal-50">
        <Icon size={23} color="#0f766e" strokeWidth={1.65} />
      </View>
      <View className="flex-1 gap-1">
        <Text accessibilityRole="header" className="text-xl font-bold leading-6 text-slate-900">{title}</Text>
        <Text className="text-xs leading-[18px] text-slate-500">{description}</Text>
      </View>
    </View>
  );
}

function IconButton({ icon: Icon, label, onPress, filled, disabled = false }: {
  icon: LucideIcon; label: string; onPress: () => void; filled?: boolean; disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      className={`h-11 w-11 items-center justify-center rounded-full border ${filled ? 'border-teal-700 bg-teal-700 active:bg-teal-800' : 'border-teal-200 bg-white active:bg-teal-50'} ${disabled ? 'opacity-40' : ''}`}
    >
      <Icon size={19} color={filled ? '#fff' : '#0f766e'} strokeWidth={1.8} />
    </Pressable>
  );
}

function ViewAll({ slug }: { slug: HomeProductCategory }) {
  return (
    <Link href={categoryHref(slug)} asChild>
      <Pressable accessibilityRole="link" className="min-h-11 flex-row items-center gap-1.5 self-start rounded-xl border border-teal-100 bg-white px-3 active:bg-teal-50">
        <Text className="text-xs font-semibold text-teal-700">Xem tất cả</Text>
        <ArrowUpRight size={15} color="#0f766e" />
      </Pressable>
    </Link>
  );
}

function SectionStatus({ message, loading, onRetry, icon: Icon = PackageX }: {
  message: string; loading?: boolean; onRetry?: () => void; icon?: LucideIcon;
}) {
  return (
    <View className="min-h-28 items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white p-4">
      {loading ? <ActivityIndicator color="#0f766e" /> : <Icon size={22} color={onRetry ? '#b45309' : '#0f766e'} />}
      <Text accessibilityLiveRegion="polite" className="text-center text-sm text-slate-600">{message}</Text>
      {onRetry && (
        <Pressable accessibilityRole="button" onPress={onRetry} className="min-h-11 flex-row items-center gap-1.5 rounded-xl border border-teal-100 px-3 active:bg-teal-50">
          <RefreshCw size={14} color="#0f766e" />
          <Text className="text-xs font-semibold text-teal-700">Thử lại</Text>
        </Pressable>
      )}
    </View>
  );
}

// ==========================================
// 5. HERO BANNER & PRODUCT CATEGORIES
// ==========================================

const HomeBanner = memo(function HomeBanner() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(true);
  const [focused, setFocused] = useState(false);
  const [appActive, setAppActive] = useState(AppState.currentState === 'active');
  const banner = BANNERS[activeIndex];
  const Icon = banner.icon;

  useFocusEffect(useCallback(() => {
    setFocused(true);
    setAppActive(AppState.currentState === 'active');
    const subscription = AppState.addEventListener('change', (state) => setAppActive(state === 'active'));
    return () => {
      subscription.remove();
      setFocused(false);
    };
  }, []));

  useEffect(() => {
    let active = true;
    let changed = false;
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
      changed = true;
      setReduceMotion(enabled);
    });
    void AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (active && !changed) setReduceMotion(enabled);
    }).catch(() => {});
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  const step = useCallback((direction: -1 | 1) => {
    setActiveIndex((index) => (index + direction + BANNERS.length) % BANNERS.length);
  }, []);

  // Chỉ tự chuyển khi trang chủ đang mở và thiết bị cho phép hiệu ứng chuyển động.
  useEffect(() => {
    if (!focused || !appActive || paused || reduceMotion) return;
    const timer = setTimeout(() => step(1), 5000);
    return () => clearTimeout(timer);
  }, [activeIndex, appActive, focused, paused, reduceMotion, step]);

  return (
    <View className="overflow-hidden rounded-[28px] border border-teal-100 bg-teal-50">
      <LinearGradient colors={['#fff', ...banner.colors]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
        <View className="px-4 pt-4 sm:px-6">
          <View className="flex-row items-center justify-between gap-3">
            <Text className="shrink rounded-full border border-teal-200 bg-white/80 px-2.5 py-1 text-[10px] font-semibold tracking-wider text-teal-800">{banner.label}</Text>
            <View className="relative h-14 w-14 items-center justify-center sm:h-20 sm:w-20">
              <View className="absolute inset-0 rotate-12 rounded-2xl border border-white bg-teal-200/70" />
              <View className="absolute inset-0.5 -rotate-6 rounded-2xl border border-white bg-white/80" />
              <Icon size={32} strokeWidth={1.45} color="#0f766e" />
            </View>
          </View>
          <View className="mt-2 min-h-[144px] gap-2">
            <Text accessibilityRole="header" className="text-[26px] font-bold leading-[32px] tracking-tight text-slate-900 sm:text-[32px] sm:leading-[39px]">
              {banner.title}{'\n'}
              <Text className="text-teal-700">{banner.subtitle}</Text>
            </Text>
            <Text className="max-w-lg text-sm leading-5 text-slate-600">{banner.intro}</Text>
          </View>
          <Link href={categoryHref(banner.slug)} asChild>
            <Pressable accessibilityRole="link" className="mt-3 min-h-11 flex-row items-center gap-2 self-start rounded-xl bg-teal-700 px-4 active:bg-teal-800">
              <Text className="text-sm font-semibold text-white">Khám phá ngay</Text>
              <ArrowUpRight size={17} color="white" />
            </Pressable>
          </Link>
        </View>

        {/* BANNER CONTROLS */}
        <View className="mt-4 flex-row flex-wrap items-center justify-between gap-x-1 border-t border-teal-100 px-3 py-2 sm:px-6">
          <View className="flex-row items-center gap-0.5">
            <Text className="text-sm font-bold tabular-nums text-teal-800">0{activeIndex + 1}<Text className="text-xs font-medium text-slate-500"> / 0{BANNERS.length}</Text></Text>
            {BANNERS.map((item, index) => (
              <Pressable
                key={item.slug}
                accessibilityRole="button"
                accessibilityLabel={`Banner ${item.collection}`}
                accessibilityState={{ selected: index === activeIndex }}
                onPress={() => setActiveIndex(index)}
                className="h-11 w-5 items-center justify-center"
              >
                <View className={`h-1.5 rounded-full ${index === activeIndex ? 'w-4 bg-teal-700' : 'w-2 bg-teal-300'}`} />
              </Pressable>
            ))}
          </View>
          <View className="flex-row gap-1.5">
            {!reduceMotion && (
              <IconButton icon={paused ? Play : Pause} label={paused ? 'Phát banner tự động' : 'Tạm dừng banner'} onPress={() => setPaused((value) => !value)} />
            )}
            <IconButton icon={ChevronLeft} label="Banner trước" onPress={() => step(-1)} />
            <IconButton icon={ChevronRight} label="Banner tiếp theo" onPress={() => step(1)} filled />
          </View>
        </View>
      </LinearGradient>
    </View>
  );
});

function ProductCategories() {
  return (
    <View className="gap-3">
      <Text accessibilityRole="header" className="text-xl font-bold text-slate-900">Khám phá danh mục</Text>
      <Text className="text-xs text-slate-500">Tìm kiếm thiết bị phù hợp với nhu cầu của bạn.</Text>
      <View className="flex-row gap-2.5">
        {CATEGORIES.map(({ slug, name, icon: Icon, description, colors }) => (
          <Link key={slug} href={categoryHref(slug)} asChild>
            <Pressable accessibilityRole="link" className="flex-1 rounded-2xl border border-slate-200 bg-white p-2 active:bg-teal-50">
              <View className="overflow-hidden rounded-xl">
                <LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ height: 66, alignItems: 'center', justifyContent: 'center' }}>
                  <View className="h-10 w-10 -rotate-6 items-center justify-center rounded-xl border border-white bg-white/80">
                    <Icon size={24} color="#0f766e" strokeWidth={1.55} />
                  </View>
                </LinearGradient>
              </View>
              <View className="mt-2 flex-row items-start justify-between gap-0.5">
                <Text className="flex-1 text-xs font-bold leading-4 text-slate-900">{name}</Text>
                <ArrowUpRight size={13} color="#0f766e" />
              </View>
              <Text className="mt-1 text-[11px] leading-4 text-slate-500">{description}</Text>
            </Pressable>
          </Link>
        ))}
      </View>
    </View>
  );
}

// ==========================================
// 6. LATEST PRODUCT SECTIONS & PAGINATION
// ==========================================

function LatestProductPages({ config, products, promotions }: {
  config: LatestSection; products: HomeProduct[]; promotions: PromotionDiscount[];
}) {
  const [page, setPage] = useState(0);
  // Giữ SKU đã chọn cho từng thẻ khi người dùng chuyển lượt rồi quay lại.
  const [selectedSkus, setSelectedSkus] = useState<Record<string, string>>({});
  const lastPage = Math.ceil(products.length / PRODUCTS_PER_PAGE) - 1;
  const start = page * PRODUCTS_PER_PAGE;
  const categoryName = config.name.toLowerCase();

  const selectVariant = useCallback((productId: string, sku: string) => {
    setSelectedSkus((previous) => ({ ...previous, [productId]: sku }));
  }, []);

  return (
    <>
      {/* CATEGORY LINK & PAGE CONTROLS */}
      <View className="flex-row flex-wrap items-center justify-between gap-2">
        <ViewAll slug={config.slug} />
        <View className="flex-row gap-1.5">
          <IconButton
            icon={ChevronLeft}
            label={`Nhóm ${categoryName} trước`}
            disabled={page === 0}
            onPress={() => setPage((previous) => Math.max(0, previous - 1))}
          />
          <IconButton
            icon={ChevronRight}
            label={`Nhóm ${categoryName} tiếp theo`}
            disabled={page === lastPage}
            onPress={() => setPage((previous) => Math.min(lastPage, previous + 1))}
          />
        </View>
      </View>
      {/* VISIBLE PRODUCTS */}
      <View className="gap-2.5">
        {products.slice(start, start + PRODUCTS_PER_PAGE).map((product) => (
          <HomeProductCard
            key={product._id}
            category={config.slug}
            product={product}
            promotions={promotions}
            selectedSku={selectedSkus[product._id]}
            onSelectVariant={selectVariant}
          />
        ))}
      </View>
    </>
  );
}

const LatestProductsSection = memo(function LatestProductsSection({ config, state, promotions, onRetry }: {
  config: LatestSection; state: LatestProductsState; promotions: PromotionDiscount[]; onRetry: () => void;
}) {
  return (
    <View className="gap-3">
      <SectionHeading icon={config.icon} title={config.title} description={config.caption} />
      {state.status === 'ready' && state.products.length > 0 ? (
        <LatestProductPages config={config} products={state.products} promotions={promotions} />
      ) : (
        <>
          <ViewAll slug={config.slug} />
          {state.status === 'loading' ? <SectionStatus message="Đang tải sản phẩm..." loading /> :
            state.status === 'error' ? <SectionStatus message="Không thể tải danh sách sản phẩm." icon={TriangleAlert} onRetry={onRetry} /> :
            <SectionStatus message="Danh mục này chưa có sản phẩm." />}
        </>
      )}
    </View>
  );
});

// ==========================================
// 7. FEATURED BRANDS
// ==========================================

const HomeBrandCard = memo(function HomeBrandCard({ brand, category }: { brand: HomeBrand; category: HomeProductCategory }) {
  const image = typeof brand.image === 'string' ? brand.image.trim() : '';
  const uri = /^https?:\/\//i.test(image) ? image
    : image && `${FRONTEND_ASSET_URL}${image.startsWith('/') ? image : image.startsWith('brand/') ? `/${image}` : `/brand/${image}`}`;
  const [failedImage, setFailedImage] = useState('');

  return (
    <Link href={categoryHref(category, brand.slug)} asChild>
      <Pressable accessibilityRole="link" accessibilityLabel={`Xem sản phẩm ${brand.name}`} className="w-[48%] rounded-2xl border border-slate-200 bg-white p-2.5 active:bg-teal-50 sm:w-[31.5%]">
        <LinearGradient colors={['#f8fafc', '#ffffff', '#f0fdfa']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ height: 62, borderRadius: 10, alignItems: 'center', justifyContent: 'center' }}>
          {uri && failedImage !== uri ? (
            <Image source={{ uri }} style={{ width: '80%', height: 36 }} contentFit="contain" onError={() => setFailedImage(uri)} />
          ) : (
            <View className="h-10 w-10 items-center justify-center rounded-xl border border-teal-100 bg-white">
              <Text className="text-base font-bold text-teal-700">{brand.name.trim().slice(0, 2).toUpperCase()}</Text>
            </View>
          )}
        </LinearGradient>
        <View className="mt-2 flex-row items-center gap-1.5">
          <View className="flex-1">
            <Text className="text-sm font-bold text-slate-800" numberOfLines={1}>{brand.name}</Text>
            <Text className="text-[11px] text-slate-500">Xem sản phẩm</Text>
          </View>
          <ArrowUpRight size={15} color="#0f766e" />
        </View>
      </Pressable>
    </Link>
  );
});

const FeaturedBrandsSection = memo(function FeaturedBrandsSection({ refreshKey }: { refreshKey: number }) {
  const [category, setCategory] = useState<HomeProductCategory>(CATEGORIES[0].slug);
  const [results, setResults] = useState<Partial<Record<HomeProductCategory, BrandResult>>>({});
  const cached = results[category];
  const activeResult = cached?.refreshKey === refreshKey ? cached : undefined;

  // Tải thương hiệu khi mở danh mục và dùng lại kết quả trong cùng lượt làm mới.
  useEffect(() => {
    if (activeResult) return;
    let cancelled = false;

    async function loadBrands() {
      try {
        const response = await customerProductService.getBrandList(category);
        const source: unknown = response?.brands;
        if (!Array.isArray(source) || source.some((brand) =>
          typeof brand?.name !== 'string' || !brand.name.trim() || typeof brand.slug !== 'string' || !brand.slug.trim())) {
          throw new Error('Dữ liệu thương hiệu không hợp lệ.');
        }

        const unique = new Map<string, HomeBrand>();
        for (const brand of source as HomeBrand[]) {
          if (!unique.has(brand.slug)) unique.set(brand.slug, brand);
        }
        const brands = [...unique.values()].sort((first, second) => {
          const firstId = first.id == null || first.id === '' ? Infinity : Number(first.id);
          const secondId = second.id == null || second.id === '' ? Infinity : Number(second.id);
          if (Number.isFinite(firstId) && Number.isFinite(secondId)) return firstId - secondId;
          if (Number.isFinite(firstId) !== Number.isFinite(secondId)) return Number.isFinite(firstId) ? -1 : 1;
          return first.name.localeCompare(second.name, 'vi');
        });
        if (!cancelled) setResults((previous) => ({ ...previous, [category]: { refreshKey, status: 'ready', brands } }));
      } catch {
        if (!cancelled) setResults((previous) => ({ ...previous, [category]: { refreshKey, status: 'error' } }));
      }
    }

    void loadBrands();
    return () => { cancelled = true; };
  }, [activeResult, category, refreshKey]);

  return (
    <View className="gap-3">
      <SectionHeading icon={Tags} title="Thương hiệu nổi bật" description="Khám phá các thiết bị theo thương hiệu yêu thích." />
      <ViewAll slug={category} />
      <View className="gap-3 rounded-[24px] border border-teal-100 bg-teal-50/70 p-3">
        {/* CATEGORY SELECTOR */}
        <View accessibilityRole="tablist" className="flex-row gap-1 rounded-xl border border-teal-100 bg-white p-1">
          {CATEGORIES.map(({ slug, name, icon: Icon }) => {
            const selected = slug === category;
            return (
              <Pressable
                key={slug}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                onPress={() => setCategory(slug)}
                className={`min-h-11 flex-1 flex-row items-center justify-center gap-1 rounded-lg px-1.5 py-1 ${selected ? 'bg-teal-700' : 'active:bg-teal-50'}`}
              >
                <Icon size={14} color={selected ? '#fff' : '#475569'} strokeWidth={1.8} />
                <Text className={`shrink text-center text-[11px] font-semibold ${selected ? 'text-white' : 'text-slate-600'}`}>{name}</Text>
              </Pressable>
            );
          })}
        </View>
        {!activeResult ? <SectionStatus message="Đang tải thương hiệu..." loading /> :
          activeResult.status === 'error' ? <SectionStatus message="Không thể tải danh sách thương hiệu." icon={TriangleAlert} onRetry={() => setResults((previous) => ({ ...previous, [category]: undefined }))} /> :
          activeResult.brands.length === 0 ? <SectionStatus message="Danh mục này chưa có thương hiệu." icon={Tags} /> : (
            <>
              <Text accessibilityLiveRegion="polite" className="text-xs text-slate-500">{activeResult.brands.length} thương hiệu</Text>
              <View className="flex-row flex-wrap gap-x-[3.5%] gap-y-2 sm:gap-x-[2.5%]">
                {activeResult.brands.map((brand) => <HomeBrandCard key={`${category}:${brand.slug}`} brand={brand} category={category} />)}
              </View>
            </>
          )}
      </View>
    </View>
  );
});

// ==========================================
// 8. SERVICE COMMITMENTS
// ==========================================

function ServiceCommitments() {
  return (
    <View className="gap-3">
      <SectionHeading icon={ShieldCheck} title="An tâm mua sắm cùng chúng tôi" description="Đồng hành cùng bạn từ lúc lựa chọn sản phẩm đến sau khi mua hàng." />
      <View className="flex-row flex-wrap justify-between gap-y-2.5 rounded-[24px] border border-teal-100 bg-teal-50/70 p-3">
        {SERVICE_COMMITMENTS.map(({ icon: Icon, title, description }) => (
          <View key={title} className="w-[48%] items-center gap-2 rounded-2xl border border-slate-200 bg-white px-2.5 py-3 sm:w-[31.5%]">
            <View className="h-10 w-10 items-center justify-center rounded-xl border border-teal-100 bg-teal-50">
              <Icon size={22} color="#0f766e" strokeWidth={1.65} />
            </View>
            <Text className="text-center text-sm font-bold leading-[18px] text-slate-900">{title}</Text>
            <Text className="text-center text-xs leading-4 text-slate-500">{description}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

// ==========================================
// 9. CUSTOMER HOME PAGE
// ==========================================

export default function Home() {
  const [refreshKey, setRefreshKey] = useState(0);

  // LATEST PRODUCTS - THREE INDEPENDENT REQUESTS
  const phones = useLatestProducts(LATEST_SECTIONS[0].slug, refreshKey);
  const laptops = useLatestProducts(LATEST_SECTIONS[1].slug, refreshKey);
  const tablets = useLatestProducts(LATEST_SECTIONS[2].slug, refreshKey);

  // DIRECT PROMOTIONS - ONE BATCH REQUEST BY SKU
  const [promotionAttempt, setPromotionAttempt] = useState(0);
  const [promotionResult, setPromotionResult] = useState<{
    skus: string[]; attempt: number; status: 'ready' | 'error'; data: PromotionDiscount[];
  } | null>(null);

  // Hiện sản phẩm ngay khi tải xong, sau đó lấy ưu đãi theo lô SKU.
  const skus = useMemo(() => {
    const sections = [phones.state, laptops.state, tablets.state];
    if (sections.some((section) => section.status === 'loading')) return null;
    return [...new Set(sections.flatMap(({ products }) => products.flatMap(({ variants }) => variants.map(({ sku }) => sku))))];
  }, [phones.state, laptops.state, tablets.state]);

  useEffect(() => {
    if (!skus?.length) return;
    const requestedSkus = skus;
    let cancelled = false;

    async function loadPromotions() {
      try {
        const data = await customerPromotionService.getDirectDiscounts(requestedSkus);
        if (!Array.isArray(data) || data.some((item) => typeof item?.sku !== 'string')) throw new Error('Dữ liệu khuyến mãi không hợp lệ.');
        if (!cancelled) setPromotionResult({ skus: requestedSkus, attempt: promotionAttempt, status: 'ready', data });
      } catch {
        if (!cancelled) setPromotionResult({ skus: requestedSkus, attempt: promotionAttempt, status: 'error', data: [] });
      }
    }

    void loadPromotions();
    return () => { cancelled = true; };
  }, [skus, promotionAttempt]);

  // Dùng ưu đãi của đúng lô SKU và đúng lượt thử hiện tại.
  const currentPromotion = promotionResult?.skus === skus && promotionResult.attempt === promotionAttempt ? promotionResult : null;
  const promotions = currentPromotion?.status === 'ready' ? currentPromotion.data : EMPTY_PROMOTIONS;
  const promotionError = currentPromotion?.status === 'error';
  const hasProducts = [phones.state, laptops.state, tablets.state].some(({ products }) => products.length > 0);
  const promotionLoading = hasProducts && (skus === null || (skus.length > 0 && !currentPromotion));
  const refreshing = phones.refreshing || laptops.refreshing || tablets.refreshing;

  return (
    <StoreScrollView
      alwaysBounceVertical
      className="flex-1 bg-[#f3f8f8]"
      contentContainerClassName="px-4 pb-8 pt-4"
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => setRefreshKey((key) => key + 1)} tintColor="#0f766e" colors={['#0f766e']} />}
    >
      <View className="w-full max-w-5xl gap-7 self-center">
        {/* HERO BANNER & PRODUCT CATEGORIES */}
        <HomeBanner />
        <ProductCategories />

        {/* LATEST PRODUCTS & DIRECT PROMOTIONS */}
        {(promotionError || promotionLoading) && (
          <View className={`flex-row flex-wrap items-center gap-2 rounded-xl border px-3 py-2 ${promotionError ? 'border-amber-200 bg-amber-50' : 'border-teal-100 bg-teal-50'}`}>
            {promotionError ? <TriangleAlert size={18} color="#b45309" /> : <ActivityIndicator size="small" color="#0f766e" />}
            <View className="min-w-[140px] flex-1">
              <Text accessibilityLiveRegion="polite" className={`text-xs font-semibold ${promotionError ? 'text-amber-900' : 'text-teal-800'}`}>
                {promotionError ? 'Không thể tải khuyến mãi.' : 'Đang kiểm tra khuyến mãi...'}
              </Text>
              <Text className="mt-0.5 text-xs text-slate-500">Tạm thời hiển thị giá gốc.</Text>
            </View>
            {promotionError && (
              <Pressable accessibilityRole="button" accessibilityLabel="Tải lại khuyến mãi" onPress={() => setPromotionAttempt((attempt) => attempt + 1)} className="min-h-11 flex-row items-center gap-1 rounded-lg border border-amber-200 bg-white px-2.5 active:bg-amber-100">
                <RefreshCw size={14} color="#92400e" />
                <Text className="text-xs font-semibold text-amber-800">Thử lại</Text>
              </Pressable>
            )}
          </View>
        )}
        <LatestProductsSection config={LATEST_SECTIONS[0]} state={phones.state} promotions={promotions} onRetry={phones.retry} />
        <LatestProductsSection config={LATEST_SECTIONS[1]} state={laptops.state} promotions={promotions} onRetry={laptops.retry} />
        <LatestProductsSection config={LATEST_SECTIONS[2]} state={tablets.state} promotions={promotions} onRetry={tablets.retry} />

        {/* FEATURED BRANDS & SERVICE COMMITMENTS */}
        <FeaturedBrandsSection refreshKey={refreshKey} />
        <ServiceCommitments />
      </View>
    </StoreScrollView>
  );
}
