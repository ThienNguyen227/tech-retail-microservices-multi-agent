import { useCustomerToast } from '@/components/customer-toast';
import { isAxiosError } from 'axios';
import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  CircleAlert,
  RefreshCw,
  ShoppingCart,
  ShieldCheck,
  Truck,
  RotateCcw,
  Sparkles,
  Cpu,
  Monitor,
  MemoryStick,
  Laptop,
  Cable,
  BatteryCharging,
} from 'lucide-react-native';
import { StoreScrollView } from '@/components/store-scroll-to-top';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
  DeviceEventEmitter,
} from 'react-native';
import { router } from 'expo-router';

import { FRONTEND_ASSET_URL } from '@/constants/api';
import { customerCartService } from '@/lib/axios/services/customer-services/cart_service';
import { customerPromotionService } from '@/lib/axios/services/customer-services/promotion_service';
import { getStoredUser } from '@/lib/storage/secure_storage';

export type LaptopDetailVariant = {
  sku: string;
  slug: string;
  ram: string;
  ssd: string;
  color: string;
  colorSlug: string;
  colorHex?: string;
  price: number;
  images: string[];
};
export type LaptopDetailProduct = {
  _id: string;
  name: string;
  slug: string;
  image: string;
  ram: string;
  ssd: string;
  variants: LaptopDetailVariant[];
  processor?: Record<string, unknown>;
  graphics?: Record<string, unknown>;
  memoryAndStorage?: Record<string, unknown>;
  display?: Record<string, unknown>;
  connectivityAndExpansion?: Record<string, unknown>;
  dimensionsAndBattery?: Record<string, unknown>;
};
type Props = {
  refreshing?: boolean;
  onRefresh?: () => void;
  refreshKey?: number;
  product: LaptopDetailProduct;
  selectedSlug?: string;
};
type PromotionDiscount = {
  promotionId: string;
  promotionName: string;
  sku: string;
  discountType: string;
  discountValue: number;
};

type PromotionResult = {
  sku: string;
  attempt: number;
  refreshKey: number;
  data: PromotionDiscount | null;
  error: string;
};
const money = (value: number) =>
  new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(value);
const imageUrl = (image: string) =>
  image.startsWith('http')
    ? image
    : `${FRONTEND_ASSET_URL}/product/laptop/${image}`;

function Section({
  title,
  icon,
  children,
  openByDefault = false,
}: {
  title: string;
  icon: React.ReactNode;
  children: React.ReactNode;
  openByDefault?: boolean;
}) {
  const [open, setOpen] = useState(openByDefault);
  return (
    <View className="mb-3 overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <Pressable
        onPress={() => setOpen((value) => !value)}
        className="flex-row items-center justify-between p-4"
      >
        <View className="flex-1 flex-row items-center gap-2 pr-2">
          {icon}
          <Text className="flex-1 font-bold text-slate-800">{title}</Text>
        </View>
        <ChevronDown
          size={18}
          color="#0f766e"
          style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }}
        />
      </Pressable>
      {open ? (
        <View className="border-t border-slate-100 bg-slate-50 p-4">
          {children}
        </View>
      ) : null}
    </View>
  );
}
function InfoRow({ label, value }: { label: string; value?: unknown }) {
  if (value === undefined || value === null || value === '') return null;
  const display = Array.isArray(value)
    ? value.join('\n')
    : typeof value === 'boolean'
      ? value
        ? 'Có'
        : 'Không'
      : String(value);

  return (
    <View className="flex-row border-b border-slate-200 py-2">
      <Text className="w-2/5 text-sm text-slate-500">{label}</Text>
      <Text className="flex-1 text-right text-sm font-medium text-slate-800">
        {display}
      </Text>
    </View>
  );
}

function InfoList({ label, value }: { label: string; value?: unknown }) {
  return <InfoRow label={label} value={value} />;
}

function isUncertainRequest(error: unknown) {
  if (!isAxiosError(error)) return false;
  const status = error.response?.status;
  return status === undefined || status === 408 || status >= 500;
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (!isAxiosError(error))
    return error instanceof Error ? error.message : fallback;
  const message = error.response?.data?.message;
  if (Array.isArray(message)) {
    const details = message
      .filter((item): item is string => typeof item === 'string')
      .join('\n');
    if (details) return details;
  }
  if (
    typeof message === 'string' &&
    message.trim() &&
    !message.trim().startsWith('<')
  )
    return message;
  return error.response
    ? fallback
    : 'Chưa nhận được phản hồi từ máy chủ. Vui lòng kiểm tra kết nối.';
}

export default function LaptopProductDetail({
  product,
  selectedSlug,
  refreshing = false,
  onRefresh,
  refreshKey = 0,
}: Props) {
  const initial =
    product.variants.find((variant) => variant.slug === selectedSlug) ??
    product.variants[0];
  const [ram, setRam] = useState(initial?.ram ?? product.ram);
  const [ssd, setSsd] = useState(initial?.ssd ?? product.ssd);
  const [color, setColor] = useState(initial?.colorSlug ?? '');
  const [imageIndex, setImageIndex] = useState(0);
  const [promotionResult, setPromotionResult] = useState<PromotionResult | null>(null);
  const [promotionAttempt, setPromotionAttempt] = useState(0);
  const showToast = useCustomerToast();
  const addingLock = useRef(false);
  const [adding, setAdding] = useState(false);
  const [previousSlug, setPreviousSlug] = useState(selectedSlug);
  if (selectedSlug !== previousSlug) {
    setPreviousSlug(selectedSlug);
    if (initial) {
      setRam(initial.ram);
      setSsd(initial.ssd);
      setColor(initial.colorSlug);
      setImageIndex(0);
    }
  }

  const selected = useMemo(
    () =>
      product.variants.find(
        (variant) =>
          variant.ram === ram &&
          variant.ssd === ssd &&
          variant.colorSlug === color,
      ) ?? initial,
    [product.variants, ram, ssd, color, initial],
  );
  const rams = useMemo(
    () => [...new Set(product.variants.map((variant) => variant.ram))],
    [product.variants],
  );
  const ssds = useMemo(
    () => [...new Set(product.variants.map((variant) => variant.ssd))],
    [product.variants],
  );
  const colors = useMemo(() => {
    const map = new Map<string, LaptopDetailVariant>();
    product.variants.forEach((variant) => map.set(variant.colorSlug, variant));
    return [...map.values()];
  }, [product.variants]);
  // Khuyến mãi theo SKU đang chọn. Kéo để làm mới và nút thử lại đều có lượt tải riêng.
  const selectedSku = selected?.sku;
  const resolvedPromotion = promotionResult?.sku === selectedSku &&
    promotionResult?.attempt === promotionAttempt && promotionResult?.refreshKey === refreshKey
    ? promotionResult
    : null;
  const promotion = resolvedPromotion?.data ?? null;
  const promotionLoading = Boolean(selectedSku && !resolvedPromotion);
  const promotionError = resolvedPromotion?.error ?? '';

  useEffect(() => {
    if (!selectedSku) return;
    let cancelled = false;

    const fetchPromotion = async () => {
      try {
        const response = await customerPromotionService.getDirectDiscount(selectedSku);
        const result = response?.promotion ?? response?.data?.promotion ?? response?.data ?? response;
        const data = result?.discountType && result?.discountValue != null ? result : null;

        if (!cancelled) {
          setPromotionResult({ sku: selectedSku, attempt: promotionAttempt, refreshKey, data, error: '' });
        }
      } catch (error) {
        if (!cancelled) {
          // API tra theo SKU trả 404 khi sản phẩm chưa có khuyến mãi.
          setPromotionResult({
            sku: selectedSku,
            attempt: promotionAttempt,
            refreshKey,
            data: null,
            error: isAxiosError(error) && error.response?.status === 404
              ? ''
              : getErrorMessage(error, 'Chưa tải được thông tin khuyến mãi.'),
          });
        }
      }
    };

    void fetchPromotion();

    return () => { cancelled = true; };
  }, [selectedSku, promotionAttempt, refreshKey]);

  const currentPrice = selected?.price ?? 0;
  const discountValue =
    promotion?.discountType === 'PERCENTAGE'
      ? (currentPrice * promotion.discountValue) / 100
      : promotion?.discountType === 'FIXED_AMOUNT'
        ? promotion.discountValue
        : 0;
  const finalPrice = Math.max(0, currentPrice - discountValue);
  const hasPromotion = Boolean(promotion && discountValue > 0);
  const savedAmount = currentPrice - finalPrice;
  const discountLabel =
    promotion?.discountType === 'PERCENTAGE'
      ? `-${promotion.discountValue}%`
      : `-${money(promotion?.discountValue ?? 0)}`;
  const images = selected?.images?.length ? selected.images : [product.image];
  const activeImageIndex = Math.min(imageIndex, images.length - 1);

  function moveImage(direction: -1 | 1) {
    setImageIndex((index) => {
      const current = Math.min(index, images.length - 1);
      return (current + direction + images.length) % images.length;
    });
  }

  const selectVariant = (variant: LaptopDetailVariant) => {
    setRam(variant.ram);
    setSsd(variant.ssd);
    setColor(variant.colorSlug);
    setImageIndex(0);
    router.setParams({ slug: variant.slug });
  };
  const addToCart = async () => {
    if (addingLock.current) return;
    if (!selected) {
      showToast({
        kind: 'error',
        title: 'Chưa chọn phiên bản',
        message: 'Vui lòng chọn phiên bản sản phẩm.',
      });
      return;
    }
    addingLock.current = true;
    setAdding(true);
    try {
      const user = await getStoredUser();
      if (!user.userId) {
        showToast({
          kind: 'error',
          title: 'Bạn chưa đăng nhập',
          message: 'Vui lòng đăng nhập để thêm sản phẩm vào giỏ hàng.',
          action: {
            label: 'Đăng nhập ngay',
            onPress: () => router.push('/customer/login'),
          },
        });
        return;
      }
      await customerCartService.addItem({
        userId: user.userId,
        item: {
          productId: product._id,
          sku: selected.sku,
          variantSlug: selected.slug,
          productName: `${product.name} ${selected.ram} ${selected.ssd} ${selected.color}`,
          imageUrl: selected.images?.[0] ?? product.image,
          quantity: 1,
          price: selected.price,
        },
      });
      DeviceEventEmitter.emit('cart-updated');
      showToast({
        kind: 'success',
        title: 'Đã thêm vào giỏ hàng',
        message: `${product.name} ${selected.ram} ${selected.ssd} ${selected.color}`,
        action: {
          label: 'Xem giỏ hàng',
          onPress: () => router.push('/customer/cart'),
        },
      });
    } catch (error) {
      const uncertain = isUncertainRequest(error);
      const needsLogin = isAxiosError(error) && error.response?.status === 401;
      showToast({
        kind: 'error',
        title: uncertain
          ? 'Chưa thể xác nhận thêm vào giỏ'
          : 'Không thể thêm vào giỏ hàng',
        message:
          getErrorMessage(error, 'Vui lòng thử lại.') +
          (uncertain ? ' Hãy kiểm tra giỏ hàng trước khi thử lại.' : ''),
        action: needsLogin
          ? {
              label: 'Đăng nhập lại',
              onPress: () => router.push('/customer/login'),
            }
          : uncertain
            ? {
                label: 'Kiểm tra giỏ hàng',
                onPress: () => router.push('/customer/cart'),
              }
            : undefined,
      });
    } finally {
      addingLock.current = false;
      setAdding(false);
    }
  };
  return (
    <StoreScrollView
      alwaysBounceVertical
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor="#168b87"
        />
      }
      contentContainerClassName="px-4 pb-10 pt-4"
      showsVerticalScrollIndicator={false}
    >
      <Pressable
        accessibilityRole="button"
        onPress={() => router.back()}
        className="mb-3 min-h-11 justify-center self-start"
      >
        <View className="flex-row items-center gap-2">
          <ChevronLeft size={16} color="#64748b" />
          <Text className="text-sm font-medium text-slate-500">Quay lại</Text>
        </View>
      </Pressable>
      <View className="overflow-hidden rounded-3xl border border-slate-200 bg-white p-3">
        <View className="relative h-72 items-center justify-center rounded-2xl bg-slate-50">
          {hasPromotion ? (
            <Text className="absolute left-3 top-3 z-10 rounded-full bg-rose-500 px-3 py-1 font-bold text-white">
              {discountLabel}
            </Text>
          ) : null}
          <Image
            source={{ uri: imageUrl(images[activeImageIndex]) }}
            className="h-full w-full"
            resizeMode="contain"
          />
          {/* Điều hướng bộ ảnh của biến thể đang chọn */}
          {images.length > 1 && (
            <View pointerEvents="box-none" className="absolute inset-x-3 inset-y-0 flex-row items-center justify-between">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Ảnh trước"
                onPress={() => moveImage(-1)}
                className="h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-white shadow-sm active:bg-teal-50"
              >
                <ChevronLeft size={20} color="#475569" />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Ảnh tiếp theo"
                onPress={() => moveImage(1)}
                className="h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-white shadow-sm active:bg-teal-50"
              >
                <ChevronRight size={20} color="#475569" />
              </Pressable>
            </View>
          )}
        </View>
        <ScrollView
          horizontal
          className="mt-3"
          showsHorizontalScrollIndicator={false}
        >
          {images.map((image, index) => (
            <Pressable
              key={`${image}-${index}`}
              accessibilityRole="button"
              accessibilityLabel={`Ảnh ${index + 1}`}
              accessibilityState={{ selected: index === activeImageIndex }}
              onPress={() => setImageIndex(index)}
              className={`mr-2 h-16 w-16 rounded-xl border-2 p-1 ${index === activeImageIndex ? 'border-teal-600' : 'border-slate-200'}`}
            >
              <Image
                source={{ uri: imageUrl(image) }}
                className="h-full w-full"
                resizeMode="contain"
              />
            </Pressable>
          ))}
        </ScrollView>
      </View>
      <View className="mt-4 rounded-3xl border border-slate-200 bg-white p-4">
        <View className="mb-2 flex-row flex-wrap gap-2">
          <Text className="rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-700">
            Laptop
          </Text>
          <View className="flex-row items-center gap-1 rounded-full bg-amber-50 px-3 py-1">
            <Sparkles size={13} color="#b45309" />
            <Text className="text-xs font-semibold text-amber-700">
              Sản phẩm nổi bật
            </Text>
          </View>
        </View>
        <Text className="text-2xl font-extrabold text-slate-900">
          {product.name}
        </Text>
        <Text className="text-sm text-slate-500">
          {selected?.ram} · {selected?.ssd} · {selected?.color}
        </Text>
        {selected && (
          <Text className="mt-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
            {promotionLoading || promotionError ? 'Giá niêm yết' : 'Giá bán'}
          </Text>
        )}
        <Text className="mt-2 text-3xl font-extrabold text-teal-700">
          {selected
            ? money(hasPromotion ? finalPrice : currentPrice)
            : 'Liên hệ'}
        </Text>
        {hasPromotion ? (
          <Text className="mt-1 text-sm text-slate-400 line-through">
            {money(currentPrice)}
          </Text>
        ) : null}
        {hasPromotion && promotion?.promotionName ? (
          <Text className="mt-2 text-sm font-semibold text-rose-600">
            Khuyến mãi: {promotion.promotionName}
          </Text>
        ) : null}
        {hasPromotion && savedAmount > 0 ? (
          <Text className="mt-1 text-sm font-semibold text-emerald-600">
            Tiết kiệm {money(savedAmount)}
          </Text>
        ) : null}
        {promotionLoading && (
          <View className="mt-3 flex-row items-center gap-2">
            <ActivityIndicator size="small" color="#64748b" />
            <Text accessibilityLiveRegion="polite" className="text-xs text-slate-500">
              Đang kiểm tra khuyến mãi…
            </Text>
          </View>
        )}
        {!!promotionError && (
          <View className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2">
            <View className="flex-row items-start gap-2">
              <CircleAlert size={16} color="#92400e" />
              <View className="min-w-0 flex-1">
                <Text accessibilityRole="alert" className="text-sm font-semibold text-amber-900">
                  Chưa xác nhận được ưu đãi
                </Text>
                <Text className="mt-1 text-xs leading-5 text-amber-900">
                  {promotionError} Giá đang hiển thị là giá niêm yết. Vui lòng kiểm tra giá tại giỏ hàng trước khi đặt hàng.
                </Text>
              </View>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => setPromotionAttempt((attempt) => attempt + 1)}
              className="mt-2 min-h-11 flex-row items-center gap-1.5 self-start rounded-lg border border-amber-200 bg-white px-3 active:bg-amber-100"
            >
              <RefreshCw size={14} color="#92400e" />
              <Text className="text-xs font-semibold text-amber-900">Thử tải lại</Text>
            </Pressable>
          </View>
        )}

        <Text className="mb-2 mt-5 font-bold text-slate-800">RAM:</Text>
        <View className="flex-row flex-wrap gap-2">
          {rams.map((value) => {
            const variant = product.variants.find(
              (item) =>
                item.ram === value &&
                item.ssd === ssd &&
                item.colorSlug === color,
            );
            return (
              <Pressable
                key={value}
                disabled={!variant}
                onPress={() => variant && selectVariant(variant)}
                className={`rounded-xl border px-4 py-2 ${value === ram ? 'border-teal-600 bg-teal-50' : 'border-slate-200'}`}
              >
                <Text className="text-slate-700">{value}</Text>
              </Pressable>
            );
          })}
        </View>
        <Text className="mb-2 mt-5 font-bold text-slate-800">SSD:</Text>
        <View className="flex-row flex-wrap gap-2">
          {ssds.map((value) => {
            const variant = product.variants.find(
              (item) =>
                item.ram === ram &&
                item.ssd === value &&
                item.colorSlug === color,
            );
            return (
              <Pressable
                key={value}
                disabled={!variant}
                onPress={() => variant && selectVariant(variant)}
                className={`rounded-xl border px-4 py-2 ${value === ssd ? 'border-teal-600 bg-teal-50' : 'border-slate-200'}`}
              >
                <Text className="text-slate-700">{value}</Text>
              </Pressable>
            );
          })}
        </View>
        <Text className="mb-2 mt-5 font-bold text-slate-800">
          Màu sắc: {selected?.color}
        </Text>
        <View className="flex-row flex-wrap gap-2">
          {colors.map((variant) => {
            const available = product.variants.find(
              (item) =>
                item.ram === ram &&
                item.ssd === ssd &&
                item.colorSlug === variant.colorSlug,
            );
            return (
              <Pressable
                key={variant.colorSlug}
                disabled={!available}
                onPress={() => available && selectVariant(available)}
                className={`rounded-xl border px-4 py-2 ${variant.colorSlug === color ? 'border-teal-600 bg-teal-50' : 'border-slate-200'}`}
              >
                <Text className="text-slate-700">{variant.color}</Text>
              </Pressable>
            );
          })}
        </View>
        <Pressable
          onPress={addToCart}
          disabled={adding}
          className="mt-6 items-center rounded-xl bg-teal-700 py-3"
        >
          <View className="flex-row items-center gap-2">
            <ShoppingCart size={19} color="#ffffff" />
            <Text className="font-bold text-white">
              {adding ? 'Đang thêm...' : 'Thêm vào giỏ hàng'}
            </Text>
          </View>
        </Pressable>
        <View className="mt-5 flex-row flex-wrap gap-y-3 border-t border-slate-100 pt-5">
          <View className="w-1/2 flex-row items-center gap-2 pr-2">
            <View className="h-6 w-6 items-center justify-center rounded-full bg-teal-50">
              <ShieldCheck size={17} color="#0f766e" />
            </View>
            <Text className="flex-1 text-xs text-slate-500">
              Bảo hành chính hãng
            </Text>
          </View>
          <View className="w-1/2 flex-row items-center gap-2">
            <View className="h-6 w-6 items-center justify-center rounded-full bg-teal-50">
              <Truck size={17} color="#0f766e" />
            </View>
            <Text className="flex-1 text-xs text-slate-500">
              Giao hàng toàn quốc
            </Text>
          </View>
          <View className="w-1/2 flex-row items-center gap-2 pr-2">
            <View className="h-6 w-6 items-center justify-center rounded-full bg-teal-50">
              <RotateCcw size={17} color="#0f766e" />
            </View>
            <Text className="flex-1 text-xs text-slate-500">
              Hỗ trợ đổi trả
            </Text>
          </View>
        </View>
      </View>
      <Text className="mb-3 mt-6 text-xl font-extrabold text-slate-900">
        Thông số kỹ thuật
      </Text>
      <Section
        title="Bộ xử lý"
        icon={<Cpu size={18} color="#0f766e" />}
        openByDefault
      >
        <InfoRow
          label="Công nghệ CPU"
          value={product.processor?.cpuTechnology}
        />
        <InfoRow label="Số nhân" value={product.processor?.cpuCores} />
        <InfoRow label="Số luồng" value={product.processor?.cpuThreads} />
        <InfoRow label="Tốc độ CPU" value={product.processor?.cpuSpeed} />
      </Section>
      <Section title="Đồ họa GPU" icon={<Monitor size={18} color="#0f766e" />}>
        <InfoRow label="Card màn hình" value={product.graphics?.graphicsCard} />
      </Section>
      <Section
        title="Bộ nhớ RAM - Ổ cứng"
        icon={<MemoryStick size={18} color="#0f766e" />}
      >
        <InfoRow label="RAM" value={product.memoryAndStorage?.ram} />
        <InfoRow label="Loại RAM" value={product.memoryAndStorage?.ramType} />
        <InfoRow
          label="Tốc độ Bus RAM"
          value={product.memoryAndStorage?.ramBusSpeed}
        />
        <InfoRow
          label="Hỗ trợ RAM tối đa"
          value={product.memoryAndStorage?.maxRamCapacity}
        />
        <InfoRow label="Ổ cứng" value={product.memoryAndStorage?.storage} />
      </Section>
      <Section title="Màn hình" icon={<Laptop size={18} color="#0f766e" />}>
        <InfoRow
          label="Kích thước màn hình"
          value={product.display?.screenSize}
        />
        <InfoRow label="Độ phân giải" value={product.display?.resolution} />
        <InfoRow label="Tấm nền" value={product.display?.panelType} />
        <InfoRow label="Tần số quét" value={product.display?.refreshRate} />
        <InfoRow label="Độ phủ màu" value={product.display?.colorCoverage} />
        <InfoList
          label="Công nghệ màn hình"
          value={product.display?.screenTechnology}
        />
      </Section>
      <Section
        title="Cổng kết nối - Tính năng mở rộng"
        icon={<Cable size={18} color="#0f766e" />}
      >
        <InfoList
          label="Cổng giao tiếp"
          value={product.connectivityAndExpansion?.ports}
        />
        <InfoList
          label="Kết nối không dây"
          value={product.connectivityAndExpansion?.wirelessConnectivity}
        />
        <InfoRow
          label="Khe đọc thẻ nhớ"
          value={product.connectivityAndExpansion?.memoryCardSlot}
        />
        <InfoRow
          label="Webcam"
          value={product.connectivityAndExpansion?.webcam}
        />
        <InfoRow
          label="Đèn bàn phím"
          value={product.connectivityAndExpansion?.keyboardBacklight}
        />
        <InfoRow
          label="Bảo mật"
          value={product.connectivityAndExpansion?.security}
        />
        <InfoList
          label="Công nghệ âm thanh"
          value={product.connectivityAndExpansion?.audioTechnology}
        />
        <InfoRow
          label="Hệ thống tản nhiệt"
          value={product.connectivityAndExpansion?.cooling}
        />
      </Section>
      <Section
        title="Kích thước - Khối lượng - Pin"
        icon={<BatteryCharging size={18} color="#0f766e" />}
      >
        <InfoRow label="Pin" value={product.dimensionsAndBattery?.battery} />
        <InfoRow
          label="Hệ điều hành"
          value={product.dimensionsAndBattery?.operatingSystem}
        />
        <InfoRow
          label="Năm ra mắt"
          value={product.dimensionsAndBattery?.releaseYear}
        />
        <InfoRow
          label="Kích thước"
          value={product.dimensionsAndBattery?.dimensions}
        />
        <InfoRow
          label="Trọng lượng"
          value={product.dimensionsAndBattery?.weight}
        />
        <InfoRow
          label="Chất liệu"
          value={product.dimensionsAndBattery?.material}
        />
      </Section>
    </StoreScrollView>
  );
}
