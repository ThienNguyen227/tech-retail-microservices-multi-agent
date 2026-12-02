import {
  Check,
  ChevronRight,
  Cpu,
  HardDrive,
  Layers,
  RotateCcw,
  SlidersHorizontal,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react-native';
import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FRONTEND_ASSET_URL } from '@/constants/api';

export type Brand = {
  id?: string;
  name: string;
  slug: string;
  image?: string;
};

type ProductFilterProps = {
  brands: Brand[];
  productCount: number;
  categorySlug: string;
  applied: Filters;
  loading: boolean;
  onApply: (filters: Filters) => void;
};

type FilterKey = 'brand' | 'ram' | 'storage' | 'ssd';
export type Filters = Record<FilterKey, string[]> & { maxPrice: number | null };
type Option = { value: string; label: string };

const PRICE_MAX = 100_000_000;
const PRICE_STEP = 500_000;
const PRICE_THUMB_SIZE = 20;
const PHONE_RAM = [3, 4, 6, 8, 12, 16, 24];
const LAPTOP_RAM = [4, 8, 12, 16, 24, 32, 48, 64, 96, 128];
const STORAGE_OPTIONS = [32, 64, 128, 256, 512, 1024, 2048];
const SSD_OPTIONS = [128, 256, 512, 1024, 2048, 4096];
const FILTER_KEYS: FilterKey[] = ['brand', 'ram', 'storage', 'ssd'];

const money = (value: number) => `${value.toLocaleString('vi-VN')}đ`;

export function emptyFilters(): Filters {
  return { brand: [], ram: [], storage: [], ssd: [], maxPrice: null };
}

export function readFilters(
  params: Partial<Record<FilterKey | 'maxPrice', string | string[]>>,
  categorySlug: string,
): Filters {
  const readList = (key: FilterKey) => [...new Set([params[key] ?? []].flat()
    .flatMap((value) => value.split(','))
    .map((value) => value.trim()).filter(Boolean))];
  const rawPrice = Array.isArray(params.maxPrice) ? params.maxPrice[0] : params.maxPrice;
  const price = rawPrice !== undefined && /^\d+$/.test(rawPrice) ? Number(rawPrice) : null;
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

function GroupHeading({
  icon: Icon, title, description, count,
}: {
  icon: LucideIcon;
  title: string;
  description?: string;
  count?: number;
}) {
  return (
    <View className="flex-row items-center gap-3">
      <View className="h-10 w-10 items-center justify-center rounded-xl bg-teal-50">
        <Icon size={20} color="#0f766e" />
      </View>
      <View className="flex-1">
        <Text className="text-sm font-bold text-slate-900">{title}</Text>
        {description && <Text className="mt-0.5 text-xs leading-5 text-slate-500">{description}</Text>}
      </View>
      {!!count && <Text className="text-xs font-semibold text-teal-700">{count} đã chọn</Text>}
    </View>
  );
}

function BrandLogo({ brand }: { brand: Brand }) {
  const [failed, setFailed] = useState(false);

  if (!brand.image || failed) {
    return (
      <Text className="text-lg font-extrabold text-slate-700">
        {brand.name.slice(0, 2).toUpperCase()}
      </Text>
    );
  }

  return (
    <Image
      source={{ uri: `${FRONTEND_ASSET_URL}/brand/${encodeURIComponent(brand.image)}` }}
      onError={() => setFailed(true)}
      className="h-6 w-[80%]"
      resizeMode="contain"
    />
  );
}

function BrandGroup({ brands, selected, onToggle }: {
  brands: Brand[];
  selected: string[];
  onToggle: (value: string) => void;
}) {
  return (
    <View className="gap-3 rounded-2xl border border-slate-200 bg-white p-3">
      <GroupHeading icon={Layers} title="Thương hiệu" description="Chọn một hoặc nhiều hãng yêu thích" count={selected.length} />
      <View className="flex-row flex-wrap gap-2">
        {[...brands].sort((a, b) => Number(a.id) - Number(b.id)).map((brand) => {
          const active = selected.includes(brand.slug);
          return (
            <Pressable
              key={brand.slug}
              accessibilityRole="button"
              accessibilityLabel={brand.name}
              accessibilityState={{ selected: active }}
              onPress={() => onToggle(brand.slug)}
              className={`min-h-14 w-[31%] min-w-[66px] items-center justify-center rounded-xl border px-2 py-2 ${active ? 'border-teal-600 bg-teal-50' : 'border-slate-200 bg-white'}`}
            >
              {active && (
                <View className="absolute right-1.5 top-1.5 h-4 w-4 items-center justify-center rounded-full bg-teal-600">
                  <Check size={11} color="#ffffff" />
                </View>
              )}
              <BrandLogo key={`${brand.slug}:${brand.image ?? ''}`} brand={brand} />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function FilterGroup({ title, icon, options, selected, onToggle }: {
  title: string;
  icon: LucideIcon;
  options: Option[];
  selected: string[];
  onToggle: (value: string) => void;
}) {
  return (
    <View className="gap-3 rounded-2xl border border-slate-200 bg-white p-3">
      <GroupHeading icon={icon} title={title} count={selected.length} />
      <View className="flex-row flex-wrap gap-2">
        {options.map((option) => {
          const active = selected.includes(option.value);
          return (
            <Pressable
              key={option.value}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => onToggle(option.value)}
              className={`min-h-11 min-w-16 flex-row items-center justify-center gap-1.5 rounded-xl border px-3 py-2 ${active ? 'border-teal-600 bg-teal-50' : 'border-slate-200 bg-slate-50'}`}
            >
              <Text className={`text-sm font-semibold ${active ? 'text-teal-800' : 'text-slate-700'}`}>{option.label}</Text>
              {active && <Check size={14} color="#0f766e" />}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function PriceSlider({ value, max, onValueChange, scrollGesture }: {
  value: number | null;
  max: number;
  onValueChange: (price: number) => void;
  scrollGesture: ReturnType<typeof Gesture.Native>;
}) {
  const [width, setWidth] = useState(0);
  const price = value ?? max;
  const progress = `${(price / max) * 100}%` as const;
  const thumbRadius = PRICE_THUMB_SIZE / 2;

  const updatePrice = (x: number) => {
    const trackWidth = width - PRICE_THUMB_SIZE;
    if (trackWidth <= 0) return;

    const position = Math.min(1, Math.max(0, (x - thumbRadius) / trackWidth));
    const next = Math.round((position * max) / PRICE_STEP) * PRICE_STEP;

    if (next !== price) onValueChange(next);
  };

  const pan = Gesture.Pan()
    .maxPointers(1)
    .activeOffsetX([-5, 5])
    .failOffsetY([-6, 6])
    .blocksExternalGesture(scrollGesture)
    .runOnJS(true)
    .onStart(({ x }) => updatePrice(x))
    .onUpdate(({ x }) => updatePrice(x));

  const tap = Gesture.Tap()
    .maxDistance(8)
    .maxDeltaY(6)
    .blocksExternalGesture(scrollGesture)
    .runOnJS(true)
    .onEnd(({ x }, success) => {
      if (success) updatePrice(x);
    });

  return (
    <GestureDetector gesture={Gesture.Race(pan, tap)} touchAction="pan-y">
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Giá tối đa"
        accessibilityValue={{ min: 0, max, now: price, text: value === null ? 'Không giới hạn' : money(price) }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={({ nativeEvent }) => {
          const step = price / PRICE_STEP;
          if (nativeEvent.actionName === 'increment' && price < max) {
            onValueChange(Math.min(max, (Math.floor(step) + 1) * PRICE_STEP));
          } else if (nativeEvent.actionName === 'decrement' && price > 0) {
            onValueChange(Math.max(0, (Math.ceil(step) - 1) * PRICE_STEP));
          }
        }}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        className="h-11 justify-center"
      >
        <View
          pointerEvents="none"
          className="h-2 rounded-full bg-slate-200"
          style={{ marginHorizontal: thumbRadius }}
        >
          <View className="h-2 rounded-full bg-teal-600" style={{ width: progress }} />
          <View
            className="absolute -top-1.5 h-5 w-5 rounded-full border-2 border-white bg-teal-600 shadow-sm"
            style={{ left: progress, transform: [{ translateX: -thumbRadius }] }}
          />
        </View>
      </View>
    </GestureDetector>
  );
}

export default function ProductFilter({
  brands, productCount, categorySlug, applied, loading, onApply,
}: ProductFilterProps) {
  const [visible, setVisible] = useState(false);
  const [draft, setDraft] = useState<Filters>(emptyFilters);
  const scrollGesture = useMemo(() => Gesture.Native(), []);

  const appliedCount = countFilters(applied);
  const selectedCount = countFilters(draft);
  const isPhone = categorySlug === 'dien-thoai-di-dong';
  const isLaptop = categorySlug === 'may-tinh-xach-tay';
  const isTablet = categorySlug === 'may-tinh-bang';
  const priceCeiling = Math.max(PRICE_MAX, Math.ceil((applied.maxPrice ?? 0) / PRICE_STEP) * PRICE_STEP);
  const categoryName = isPhone ? 'Điện thoại di động' : isLaptop ? 'Máy tính xách tay' : isTablet ? 'Máy tính bảng' : 'Sản phẩm';
  const presets = isLaptop ? [10, 15, 20, 30, 50] : isTablet ? [5, 10, 15, 20, 30] : [5, 10, 15, 25, 40];

  const openFilter = () => {
    setDraft(applied);
    setVisible(true);
  };
  const closeFilter = () => setVisible(false);

  const toggle = (key: FilterKey, value: string) => {
    setDraft((prev) => ({
      ...prev,
      [key]: prev[key].includes(value)
        ? prev[key].filter((item) => item !== value)
        : [...prev[key], value],
    }));
  };

  const setPrice = (value: number | null) => {
    setDraft((prev) => prev.maxPrice === value ? prev : { ...prev, maxPrice: value });
  };

  const applyFilter = () => {
    closeFilter();
    onApply(draft);
  };

  const chips = FILTER_KEYS.flatMap((key) => draft[key].map((value) => ({
    key,
    value,
    label: key === 'brand' ? (brands.find((brand) => brand.slug === value)?.name ?? value)
      : `${key === 'ram' ? 'RAM ' : key === 'ssd' ? 'SSD ' : ''}${capacityLabel(value)}`,
  })));

  return (
    <>
      <Pressable
        accessibilityRole="button"
        disabled={loading}
        onPress={openFilter}
        className="min-h-11 flex-row items-center justify-center gap-2 rounded-xl border border-teal-200 bg-white px-3 disabled:opacity-60"
      >
        {loading ? <ActivityIndicator size="small" color="#0f766e" /> : <SlidersHorizontal size={16} color="#0f766e" />}
        <Text className="text-sm font-bold text-teal-800">{loading ? 'Đang lọc...' : 'Bộ lọc'}</Text>
        {appliedCount > 0 && (
          <View className={`min-h-6 shrink-0 items-center justify-center rounded-full bg-teal-600 px-1.5 ${appliedCount > 99 ? 'min-w-9' : appliedCount >= 10 ? 'min-w-7' : 'min-w-6'}`}>
            <Text numberOfLines={1} className="text-xs font-bold text-white">
              {appliedCount > 99 ? '99+' : appliedCount}
            </Text>
          </View>
        )}
      </Pressable>

      <Modal
        visible={visible}
        transparent
        animationType="slide"
        onRequestClose={closeFilter}
        statusBarTranslucent
        navigationBarTranslucent
      >
        <GestureHandlerRootView style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0, 0, 0, 0.5)' }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Đóng bộ lọc"
            className="absolute inset-0"
            onPress={closeFilter}
          />
          <SafeAreaView edges={['bottom']} className="max-h-[92%] overflow-hidden rounded-t-3xl bg-white">
            {/* HEADER */}
            <View className="flex-row items-center gap-3 border-b border-slate-200 p-4">
              <View className="h-11 w-11 items-center justify-center rounded-2xl bg-teal-600">
                <SlidersHorizontal size={22} color="#ffffff" />
              </View>
              <View className="flex-1">
                <Text className="text-xs font-semibold text-teal-700">{categoryName}</Text>
                <Text accessibilityRole="header" className="text-lg font-bold text-slate-900">Bộ lọc sản phẩm</Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Đóng bộ lọc"
                onPress={closeFilter}
                className="h-11 w-11 items-center justify-center rounded-xl border border-slate-200"
              >
                <X size={20} color="#64748b" />
              </Pressable>
            </View>

            {/* CONTENT */}
            <GestureDetector gesture={scrollGesture}>
              <ScrollView className="shrink bg-slate-50" contentContainerClassName="gap-3 p-4">
                {selectedCount > 0 && (
                  <View className="gap-2 rounded-2xl border border-teal-100 bg-teal-50 p-3">
                    <View className="flex-row items-center justify-between gap-2">
                      <Text className="text-sm font-bold text-teal-900">Đã chọn ({selectedCount})</Text>
                      <Pressable accessibilityRole="button" onPress={() => setDraft(emptyFilters())} className="min-h-11 justify-center">
                        <Text className="text-xs font-semibold text-teal-800">Bỏ tất cả</Text>
                      </Pressable>
                    </View>
                    <View className="flex-row flex-wrap gap-2">
                      {chips.map(({ key, value, label }) => (
                        <Pressable
                          key={`${key}:${value}`}
                          accessibilityRole="button"
                          accessibilityLabel={'Bỏ ' + label}
                          onPress={() => toggle(key, value)}
                          className="min-h-10 flex-row items-center gap-1.5 rounded-full border border-teal-200 bg-white px-3"
                        >
                          <Text className="text-xs font-semibold text-teal-800">{label}</Text>
                          <X size={12} color="#0f766e" />
                        </Pressable>
                      ))}
                      {draft.maxPrice !== null && (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="Bỏ giới hạn giá"
                          onPress={() => setPrice(null)}
                          className="min-h-10 flex-row items-center gap-1.5 rounded-full border border-teal-200 bg-white px-3"
                        >
                          <Text className="text-xs font-semibold text-teal-800">≤ {money(draft.maxPrice)}</Text>
                          <X size={12} color="#0f766e" />
                        </Pressable>
                      )}
                    </View>
                  </View>
                )}

                {brands.length > 0 && (
                  <BrandGroup brands={brands} selected={draft.brand} onToggle={(value) => toggle('brand', value)} />
                )}

                {/* PRICE */}
                <View className="gap-3 rounded-2xl border border-slate-200 bg-white p-3">
                  <GroupHeading icon={Wallet} title="Khoảng giá" description="Lọc theo giá gốc của sản phẩm" />
                  <View className="flex-row gap-3">
                    <View className="flex-1 rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <Text className="text-xs text-slate-500">Từ</Text>
                      <Text className="mt-1 text-sm font-bold text-slate-900">0đ</Text>
                    </View>
                    <View className="flex-1 rounded-xl border border-teal-200 bg-teal-50 p-3">
                      <Text className="text-xs text-teal-700">Đến</Text>
                      <Text className="mt-1 text-sm font-bold text-teal-800">
                        {draft.maxPrice === null ? 'Không giới hạn' : money(draft.maxPrice)}
                      </Text>
                    </View>
                  </View>
                  <View>
                    <PriceSlider max={priceCeiling} value={draft.maxPrice} onValueChange={setPrice} scrollGesture={scrollGesture} />
                    <View className="flex-row justify-between">
                      <Text className="text-xs text-slate-500">0đ</Text>
                      <Text className="text-xs text-slate-500">{money(priceCeiling)}</Text>
                    </View>
                  </View>
                  <View className="flex-row flex-wrap gap-2">
                    {[null, ...presets.map((value) => value * 1_000_000)].map((value) => (
                      <Pressable
                        key={value ?? 'all'}
                        accessibilityRole="button"
                        accessibilityState={{ selected: draft.maxPrice === value }}
                        onPress={() => setPrice(value)}
                        className={`min-h-11 justify-center rounded-xl border px-3 ${draft.maxPrice === value ? 'border-teal-600 bg-teal-50' : 'border-slate-200'}`}
                      >
                        <Text className="text-xs font-semibold text-slate-700">
                          {value === null ? 'Không giới hạn' : `≤ ${value / 1_000_000} triệu`}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </View>

                {(isPhone || isLaptop) && (
                  <FilterGroup icon={Cpu} title="RAM" options={capacityOptions(isPhone ? PHONE_RAM : LAPTOP_RAM)} selected={draft.ram} onToggle={(value) => toggle('ram', value)} />
                )}
                {(isPhone || isTablet) && (
                  <FilterGroup icon={HardDrive} title="Dung lượng" options={capacityOptions(STORAGE_OPTIONS)} selected={draft.storage} onToggle={(value) => toggle('storage', value)} />
                )}
                {isLaptop && (
                  <FilterGroup icon={HardDrive} title="Ổ cứng SSD" options={capacityOptions(SSD_OPTIONS)} selected={draft.ssd} onToggle={(value) => toggle('ssd', value)} />
                )}
              </ScrollView>
            </GestureDetector>

            {/* FOOTER */}
            <View className="gap-3 border-t border-slate-200 bg-white p-4">
              <View className="flex-row flex-wrap justify-between gap-1">
                <Text className="text-xs text-slate-500">Hiện có {productCount.toLocaleString('vi-VN')} sản phẩm</Text>
                <Text className="text-xs text-slate-500">{selectedCount} tiêu chí đã chọn</Text>
              </View>
              <View className="flex-row gap-3">
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setDraft(emptyFilters())}
                  className="min-h-12 flex-row items-center justify-center gap-2 rounded-xl border border-slate-200 px-3"
                >
                  <RotateCcw size={16} color="#475569" />
                  <Text className="text-sm font-semibold text-slate-700">Xóa tất cả</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={applyFilter}
                  className="min-h-12 flex-1 flex-row items-center justify-center gap-2 rounded-xl bg-teal-600 px-3"
                >
                  <Text className="shrink text-sm font-bold text-white">Áp dụng bộ lọc</Text>
                  <ChevronRight size={16} color="#ffffff" />
                </Pressable>
              </View>
            </View>
          </SafeAreaView>
        </GestureHandlerRootView>
      </Modal>
    </>
  );
}
