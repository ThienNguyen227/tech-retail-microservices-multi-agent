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
  Camera,
  BatteryCharging,
  Shield,
  Wifi,
  Smartphone,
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

export type PhoneDetailVariant = {
  sku: string;
  slug: string;
  storage: string;
  color: string;
  colorSlug: string;
  price: number;
  images: string[];
};

export type PhoneDetailProduct = {
  _id: string;
  name: string;
  slug: string;
  image: string;
  screenTech?: string;
  screenSize?: string;
  variants: PhoneDetailVariant[];
  specifications?: Record<string, string | number | boolean | undefined>;
  performanceAndStorage?: Record<string, string | undefined>;
  cameraAndScreen?: Record<string, string | string[] | boolean | undefined>;
  batteryAndCharge?: Record<string, string | string[] | undefined>;
  utilities?: Record<string, string | string[] | undefined>;
  connectivity?: Record<string, string | string[] | undefined>;
  designAndMaterials?: Record<string, string | undefined>;
};

type Props = {
  refreshing?: boolean;
  onRefresh?: () => void;
  refreshKey?: number;
  product: PhoneDetailProduct;
  selectedSlug: string;
};
type PromotionDiscount = {
  promotionId: number;
  promotionName: string;
  sku: string;
  discountType: string;
  discountValue: string;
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
    : `${FRONTEND_ASSET_URL}/product/phone/${image}`;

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

export default function PhoneProductDetail({
  product,
  selectedSlug,
  refreshing = false,
  onRefresh,
  refreshKey = 0,
}: Props) {
  const initial =
    product.variants.find((variant) => variant.slug === selectedSlug) ??
    product.variants[0];
  const [storage, setStorage] = useState(initial?.storage ?? '');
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
      setStorage(initial.storage);
      setColor(initial.colorSlug);
      setImageIndex(0);
    }
  }

  const selected = useMemo(
    () =>
      product.variants.find(
        (variant) => variant.storage === storage && variant.colorSlug === color,
      ) ?? initial,
    [product.variants, storage, color, initial],
  );
  const storages = useMemo(
    () => [...new Set(product.variants.map((variant) => variant.storage))],
    [product.variants],
  );
  const colors = useMemo(() => {
    const map = new Map<string, PhoneDetailVariant>();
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
        const data = response ?? null;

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
  const discountValue = Number(promotion?.discountValue ?? 0);

  const finalPrice =
    promotion?.discountType === 'PERCENTAGE'
      ? currentPrice * (1 - discountValue / 100)
      : promotion?.discountType === 'FIXED_AMOUNT'
        ? Math.max(0, currentPrice - discountValue)
        : currentPrice;

  const hasPromotion =
    Boolean(promotion) && discountValue > 0 && finalPrice < currentPrice;
  const savedAmount = Math.max(0, currentPrice - finalPrice);
  const discountLabel =
    promotion?.discountType === 'PERCENTAGE'
      ? `-${discountValue}%`
      : `-${money(discountValue)}`;
  const images = selected?.images?.length ? selected.images : [product.image];
  const activeImageIndex = Math.min(imageIndex, images.length - 1);

  function moveImage(direction: -1 | 1) {
    setImageIndex((index) => {
      const current = Math.min(index, images.length - 1);
      return (current + direction + images.length) % images.length;
    });
  }

  const selectVariant = (variant: PhoneDetailVariant) => {
    setStorage(variant.storage);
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
          productName: `${product.name} ${selected.storage} ${selected.color}`,
          imageUrl: selected.images?.[0] ?? product.image,
          quantity: 1,
          price: selected.price,
        },
      });
      DeviceEventEmitter.emit('cart-updated');
      showToast({
        kind: 'success',
        title: 'Đã thêm vào giỏ hàng',
        message: `${product.name} ${selected.storage} ${selected.color}`,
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
            Điện thoại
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
          {selected?.storage} · {selected?.color}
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

        <Text className="mb-2 mt-5 font-bold text-slate-800">Dung lượng</Text>
        <View className="flex-row flex-wrap gap-2">
          {storages.map((value) => {
            const variant = product.variants.find(
              (item) => item.storage === value && item.colorSlug === color,
            );
            return (
              <Pressable
                key={value}
                disabled={!variant}
                onPress={() => variant && selectVariant(variant)}
                className={`rounded-xl border px-4 py-2 ${value === storage ? 'border-teal-600 bg-teal-50' : variant ? 'border-slate-200' : 'border-slate-100 bg-slate-50'}`}
              >
                <Text className={variant ? 'text-slate-700' : 'text-slate-300'}>
                  {value}
                </Text>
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
                item.storage === storage &&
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
        title="Cấu hình & Bộ nhớ"
        icon={<Cpu size={18} color="#0f766e" />}
        openByDefault
      >
        <InfoRow
          label="Hệ điều hành"
          value={product.performanceAndStorage?.os}
        />
        <InfoRow label="CPU" value={product.performanceAndStorage?.cpu} />
        <InfoRow
          label="Tốc độ CPU"
          value={product.performanceAndStorage?.cpuSpeed}
        />
        <InfoRow label="GPU" value={product.performanceAndStorage?.gpu} />
        <InfoRow label="RAM" value={product.performanceAndStorage?.ram} />
        <InfoRow
          label="Bộ nhớ trong"
          value={product.performanceAndStorage?.internalStorage}
        />
        <InfoRow
          label="Bộ nhớ khả dụng"
          value={product.performanceAndStorage?.usableStorage}
        />
        <InfoRow
          label="Lưu danh bạ"
          value={product.performanceAndStorage?.contactsStorage}
        />
      </Section>
      <Section
        title="Camera & Màn hình"
        icon={<Camera size={18} color="#0f766e" />}
      >
        <InfoRow
          label="Camera sau"
          value={product.cameraAndScreen?.rearCameraResolution}
        />
        <InfoRow
          label="Camera trước"
          value={product.cameraAndScreen?.frontCameraResolution}
        />
        <InfoRow
          label="Công nghệ màn hình"
          value={product.cameraAndScreen?.screenTechnology}
        />
        <InfoRow
          label="Độ phân giải"
          value={product.cameraAndScreen?.screenResolution}
        />
        <InfoRow
          label="Kích thước màn hình"
          value={product.cameraAndScreen?.screenSize}
        />
        <InfoRow
          label="Tần số quét"
          value={product.cameraAndScreen?.refreshRate}
        />
        <InfoRow
          label="Độ sáng tối đa"
          value={product.cameraAndScreen?.maxBrightness}
        />
        <InfoRow
          label="Mặt kính"
          value={product.cameraAndScreen?.touchScreenGlass}
        />
        <InfoList
          label="Tính năng camera sau"
          value={product.cameraAndScreen?.rearCameraFeatures}
        />
        <InfoList
          label="Quay phim camera sau"
          value={product.cameraAndScreen?.rearVideoRecording}
        />
        <InfoList
          label="Tính năng camera trước"
          value={product.cameraAndScreen?.frontCameraFeatures}
        />
        <InfoRow
          label="Đèn flash camera sau"
          value={product.cameraAndScreen?.rearFlashlight}
        />
      </Section>
      <Section
        title="Pin & Sạc"
        icon={<BatteryCharging size={18} color="#0f766e" />}
      >
        <InfoRow
          label="Dung lượng pin"
          value={product.batteryAndCharge?.batteryLife}
        />
        <InfoRow
          label="Loại pin"
          value={product.batteryAndCharge?.batteryType}
        />
        <InfoRow
          label="Công suất sạc tối đa"
          value={product.batteryAndCharge?.maxChargingPower}
        />
        <InfoList
          label="Công nghệ pin"
          value={product.batteryAndCharge?.batteryFeatures}
        />
      </Section>
      <Section title="Tiện ích" icon={<Shield size={18} color="#0f766e" />}>
        <InfoRow
          label="Bảo mật nâng cao"
          value={product.utilities?.advancedSecurity}
        />
        <InfoRow
          label="Chống nước"
          value={product.utilities?.waterResistance}
        />
        <InfoList
          label="Tính năng đặc biệt"
          value={product.utilities?.specialFeatures}
        />
        <InfoList label="Ghi âm" value={product.utilities?.audioRecording} />
        <InfoList
          label="Định dạng video"
          value={product.utilities?.supportedVideoFormats}
        />
        <InfoList
          label="Định dạng âm thanh"
          value={product.utilities?.supportedAudioFormats}
        />
      </Section>
      <Section title="Kết nối" icon={<Wifi size={18} color="#0f766e" />}>
        <InfoRow
          label="Mạng di động"
          value={product.connectivity?.mobileNetwork}
        />
        <InfoRow label="SIM" value={product.connectivity?.simType} />
        <InfoRow label="Bluetooth" value={product.connectivity?.bluetooth} />
        <InfoRow
          label="Cổng kết nối"
          value={product.connectivity?.connectorPort}
        />
        <InfoRow
          label="Jack tai nghe"
          value={product.connectivity?.headphoneJack}
        />
        <InfoRow
          label="Kết nối khác"
          value={product.connectivity?.otherConnectivity}
        />
        <InfoList label="Wi-Fi" value={product.connectivity?.wifi} />
        <InfoList label="GPS" value={product.connectivity?.gps} />
      </Section>
      <Section
        title="Thiết kế & Chất liệu"
        icon={<Smartphone size={18} color="#0f766e" />}
      >
        <InfoRow
          label="Kiểu thiết kế"
          value={product.designAndMaterials?.designType}
        />
        <InfoRow
          label="Chất liệu"
          value={product.designAndMaterials?.materials}
        />
        <InfoRow
          label="Kích thước"
          value={product.designAndMaterials?.dimensions}
        />
        <InfoRow
          label="Trọng lượng"
          value={product.designAndMaterials?.weight}
        />
        <InfoRow
          label="Ngày ra mắt"
          value={product.designAndMaterials?.releaseDate}
        />
      </Section>
    </StoreScrollView>
  );
}
