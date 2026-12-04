import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Link } from 'expo-router';
import { ArrowUpRight, Check, ChevronDown, ImageOff, Laptop, Smartphone, Tablet, Tag, X } from 'lucide-react-native';
import { memo, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FRONTEND_ASSET_URL } from '@/constants/api';

export type HomeProductCategory = 'dien-thoai-di-dong' | 'may-tinh-xach-tay' | 'may-tinh-bang';

export type PromotionDiscount = {
  sku: string;
  discountType: string;
  discountValue: string;
};

type Capacity = string | number;
type VariantField = 'storage' | 'ram' | 'ssd' | 'color';

type HomeProductVariant = {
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
  category: HomeProductCategory;
  product: HomeProduct;
  promotions: PromotionDiscount[];
  selectedSku?: string;
  onSelectVariant: (productId: string, sku: string) => void;
};

const CATEGORY_CONFIG = {
  'dien-thoai-di-dong': { folder: 'phone', icon: Smartphone, fields: ['storage', 'color'] },
  'may-tinh-xach-tay': { folder: 'laptop', icon: Laptop, fields: ['ram', 'ssd', 'color'] },
  'may-tinh-bang': { folder: 'tablet', icon: Tablet, fields: ['storage', 'color'] },
} as const;

const currency = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 });

function getProductImage(folder: string, image?: string) {
  const value = typeof image === 'string' ? image.trim() : '';
  if (!value) return '';
  if (/^https?:\/\//i.test(value)) return value;
  if (value.startsWith('/')) return `${FRONTEND_ASSET_URL}${value}`;
  if (value.startsWith('product/')) return `${FRONTEND_ASSET_URL}/${value}`;
  if (value.startsWith(`${folder}/`)) return `${FRONTEND_ASSET_URL}/product/${value}`;
  return `${FRONTEND_ASSET_URL}/product/${folder}/${value}`;
}

// Mỗi lựa chọn tương ứng với một SKU có trong danh sách biến thể của sản phẩm.
function getVariantLabel(product: HomeProduct, variant: HomeProductVariant, fields: readonly VariantField[]) {
  return fields.map((field) => {
    if (field === 'color') return (variant.color || variant.colorSlug || '').trim();

    const capacity = field === 'storage' ? variant.storage : variant[field] ?? product[field];
    const value = String(capacity ?? '').trim();
    if (!value) return '';

    const label = /^\d+(?:\.\d+)?$/.test(value) ? `${value}GB` : value;
    return field === 'storage' ? label : `${label} ${field.toUpperCase()}`;
  }).filter(Boolean).join(' · ') || variant.sku;
}

export default memo(function HomeProductCard({ product, category, promotions, selectedSku, onSelectVariant }: HomeProductCardProps) {
  const config = CATEGORY_CONFIG[category];
  const Icon = config.icon;
  const { variants } = product;
  const [showVariants, setShowVariants] = useState(false);
  const [failedImages, setFailedImages] = useState<string[]>([]);

  const variant = variants.find((item) => item.sku === selectedSku) ?? variants[0];
  const variantLabel = variant ? getVariantLabel(product, variant, config.fields) : '';

  // Tính giá ưu đãi theo SKU đang được chọn.
  const promotion = variant && promotions.find((item) => item.sku === variant.sku);
  const discount = Number(promotion?.discountValue ?? 0);
  const price = variant?.price ?? 0;
  const hasPrice = Number.isFinite(price) && price > 0;
  let finalPrice = price;
  if (hasPrice && Number.isFinite(discount) && discount > 0) {
    if (promotion?.discountType === 'PERCENTAGE') finalPrice = price * (1 - Math.min(discount, 100) / 100);
    if (promotion?.discountType === 'FIXED_AMOUNT') finalPrice = Math.max(0, price - discount);
  }
  const saved = price - finalPrice;
  const hasPromotion = saved > 0;
  const discountLabel = promotion?.discountType === 'PERCENTAGE' ? `-${Math.min(discount, 100)}%` : `-${currency.format(saved)}`;

  // Ưu tiên ảnh biến thể, sau đó dùng ảnh đại diện hoặc icon thay thế.
  const image = [getProductImage(config.folder, variant?.images?.[0]), getProductImage(config.folder, product.image)]
    .find((uri) => uri && !failedImages.includes(uri));
  const specifications = [product.screenTech, product.screenSize].filter(Boolean).join(' · ');
  const detailHref = { pathname: '/customer/product-detail/[slug]', params: { slug: variant?.slug || product.slug } } as const;

  return (
    <View className="gap-2.5 rounded-2xl border border-slate-200 bg-white p-2.5">
      <View className="flex-row items-start gap-3">
        {/* 1. PRODUCT SHOWCASE */}
        <Link href={detailHref} asChild>
          <Pressable accessibilityRole="link" accessibilityLabel={`Mở chi tiết ${product.name}`} className="h-24 w-24 shrink-0 overflow-hidden rounded-xl border border-teal-100">
            <LinearGradient
              colors={['#f0fdfa', '#ffffff', '#e6fffa']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}
            >
              {image ? (
                <Image
                  key={image}
                  source={{ uri: image }}
                  style={{ width: '90%', height: '90%' }}
                  contentFit="contain"
                  onError={() => setFailedImages((previous) => previous.includes(image) ? previous : [...previous, image])}
                />
              ) : (
                <View className="items-center gap-1 px-1">
                  <Icon size={30} color="#0d9488" strokeWidth={1.4} />
                  <View className="flex-row items-center gap-0.5">
                    <ImageOff size={11} color="#64748b" />
                    <Text className="shrink text-center text-[10px] text-slate-500">Chưa có ảnh</Text>
                  </View>
                </View>
              )}
            </LinearGradient>
          </Pressable>
        </Link>
        <View className="min-w-0 flex-1 gap-1">
          {/* 2. PRODUCT IDENTITY */}
          <Link href={detailHref} asChild>
            <Pressable accessibilityRole="link">
              <Text className="text-sm font-bold leading-5 text-slate-900" numberOfLines={2}>{product.name}</Text>
            </Pressable>
          </Link>
          {!!specifications && <Text className="text-xs leading-4 text-slate-500" numberOfLines={2}>{specifications}</Text>}

          {/* 3. PRICE & DIRECT PROMOTION */}
          <View className="flex-row flex-wrap items-center gap-1.5">
            <Text className={`text-base font-extrabold ${hasPromotion ? 'text-rose-600' : 'text-teal-800'}`} accessibilityLiveRegion="polite">
              {hasPrice ? currency.format(finalPrice) : 'Liên hệ'}
            </Text>
            {hasPromotion && (
              <Text className="rounded-md bg-rose-50 px-1.5 py-0.5 text-xs font-bold text-rose-700">{discountLabel}</Text>
            )}
          </View>
          {hasPromotion && (
            <View className="flex-row flex-wrap items-center gap-x-2 gap-y-1">
              <Text className="text-xs text-slate-500 line-through">{currency.format(price)}</Text>
              <View className="flex-row items-center gap-1">
                <Tag size={12} color="#9f1239" />
                <Text className="shrink text-xs font-semibold text-rose-800">Tiết kiệm {currency.format(saved)}</Text>
              </View>
            </View>
          )}
        </View>
      </View>

      <View className="flex-row flex-wrap items-stretch gap-2 border-t border-slate-100 pt-2">
        {/* 4. SKU SELECTOR */}
        {variants.length > 1 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Chọn phiên bản ${product.name}`}
            accessibilityValue={{ text: variantLabel }}
            onPress={() => setShowVariants(true)}
            className="min-h-11 min-w-[124px] flex-1 flex-row items-center gap-2 rounded-xl border border-teal-200 bg-teal-50 px-2.5 py-1.5 active:bg-teal-100"
          >
            <View className="min-w-0 flex-1">
              <Text className="text-[10px] text-teal-700">Phiên bản</Text>
              <Text className="text-xs font-semibold text-teal-900" numberOfLines={2}>{variantLabel}</Text>
            </View>
            <ChevronDown size={15} color="#0f766e" />
          </Pressable>
        ) : (
          <View className="min-h-11 min-w-[124px] flex-1 justify-center rounded-xl bg-slate-50 px-2.5 py-1.5">
            {variant && <Text className="text-[10px] text-slate-500">Phiên bản</Text>}
            <Text className="text-xs font-semibold text-slate-700" numberOfLines={2}>{variantLabel || 'Chưa có phiên bản'}</Text>
          </View>
        )}

        {/* 5. PRODUCT DETAILS LINK */}
        <Link href={detailHref} asChild>
          <Pressable accessibilityRole="link" accessibilityLabel={`Xem chi tiết ${product.name}`} className="min-h-11 flex-row items-center justify-center gap-1.5 rounded-xl bg-teal-700 px-2.5 py-1.5 active:bg-teal-800">
            <Text className="shrink text-xs font-semibold text-white">Xem chi tiết</Text>
            <ArrowUpRight size={15} color="white" />
          </Pressable>
        </Link>
      </View>

      {/* SKU OPTIONS */}
      {showVariants && (
        <Modal transparent visible animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={() => setShowVariants(false)}>
          <View className="flex-1 bg-black/45">
            <Pressable className="absolute inset-0" accessibilityRole="button" accessibilityLabel="Đóng lựa chọn phiên bản" onPress={() => setShowVariants(false)} />
            <SafeAreaView className="flex-1 items-center justify-center p-5" pointerEvents="box-none">
              <View className="max-h-[80%] w-full max-w-md overflow-hidden rounded-3xl border border-teal-100 bg-white" accessibilityViewIsModal>
                <View className="flex-row items-center justify-between gap-2 border-b border-teal-100 px-4 pb-3 pt-4">
                  <View className="flex-1">
                    <Text className="text-lg font-bold text-slate-900" accessibilityRole="header">Chọn phiên bản</Text>
                    <Text className="mt-0.5 text-sm text-slate-500" numberOfLines={2}>{product.name}</Text>
                  </View>
                  <Pressable className="h-11 w-11 items-center justify-center rounded-full bg-teal-50 active:bg-teal-100" accessibilityRole="button" accessibilityLabel="Đóng" onPress={() => setShowVariants(false)}><X size={19} color="#0f766e" /></Pressable>
                </View>
                <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} contentContainerClassName="gap-2 p-4">
                  {variants.map((item) => {
                    const selected = item.sku === variant?.sku;
                    return (
                      <Pressable
                        key={item.sku}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: selected }}
                        onPress={() => {
                          onSelectVariant(product._id, item.sku);
                          setShowVariants(false);
                        }}
                        className={`min-h-12 flex-row items-center gap-2 rounded-xl border p-3 ${selected ? 'border-teal-400 bg-teal-50' : 'border-slate-200 active:bg-slate-50'}`}
                      >
                        <Text className="flex-1 text-sm font-semibold text-slate-800">{getVariantLabel(product, item, config.fields)}</Text>
                        {selected && <Check size={18} color="#0f766e" />}
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>
            </SafeAreaView>
          </View>
        </Modal>
      )}
    </View>
  );
});
