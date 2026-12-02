import { isAxiosError } from 'axios';
import { useLocalSearchParams, router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image as RNImage, Pressable, ScrollView, Text, View } from 'react-native';

import { StoreFlatList } from '@/components/store-scroll-to-top';
import ProductFilter, { emptyFilters, readFilters, type Brand, type Filters } from '@/components/product-filter';
import ProductComparePhoneBar from '@/components/product-compare-phone-bar';
import ProductCompareLaptopBar from '@/components/product-compare-laptop-bar';
import ProductCompareTabletBar from '@/components/product-compare-tablet-bar';
import { FRONTEND_ASSET_URL } from '@/constants/api';
import PhoneProductCard, { type Product, type PromotionDiscount } from '@/components/phone-product-card';
import LaptopProductCard from '@/components/laptop-product-card';
import TabletProductCard from '@/components/tablet-product-card';
import { customerProductService } from '@/lib/axios/services/customer-services/product_service';
import { customerPromotionService } from '@/lib/axios/services/customer-services/promotion_service';

function getKind(slug: string) {
  if (slug === 'dien-thoai-di-dong') return 'phone';
  if (slug === 'may-tinh-xach-tay') return 'laptop';
  return 'tablet';
}

function getServiceError(error: unknown, fallback: string) {
  const message = isAxiosError(error) ? error.response?.data?.message : undefined;
  return typeof message === 'string' && message ? message : fallback;
}

export default function ProductCategoryPage() {
  const params = useLocalSearchParams<{
    slug: string;
    brand?: string | string[];
    maxPrice?: string | string[];
    ram?: string | string[];
    storage?: string | string[];
    ssd?: string | string[];
  }>();
  const slug = Array.isArray(params.slug) ? params.slug[0] : (params.slug ?? '');
  const kind = getKind(slug);
  const applied = readFilters(params, slug);
  const brand = applied.brand.join(',');
  const ram = applied.ram.join(',');
  const storage = applied.storage.join(',');
  const ssd = applied.ssd.join(',');
  const maxPrice = applied.maxPrice ?? undefined;
  const hasFilters = Boolean(brand || ram || storage || ssd || maxPrice !== undefined);
  const [products, setProducts] = useState<Product[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [promotions, setPromotions] = useState<PromotionDiscount[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const refreshRequested = useRef(false);
  const [error, setError] = useState('');
  const [brandError, setBrandError] = useState('');
  const [promotionError, setPromotionError] = useState('');

  useEffect(() => {
    if (!slug) return;

    let active = true;
    const timer = setTimeout(async () => {
      if (!refreshRequested.current) setLoading(true);
      setError('');
      setBrandError('');
      setPromotionError('');

      try {
        // Hai API được tải song song nhưng lỗi của từng API được xử lý độc lập.
        const [productResult, brandResult] = await Promise.allSettled([
          customerProductService.getProductList(slug, brand || undefined, { maxPrice, ram, storage, ssd }),
          customerProductService.getBrandList(slug),
        ]);
        if (!active) return;

        if (brandResult.status === 'fulfilled' && Array.isArray(brandResult.value?.brands)) {
          setBrands(brandResult.value.brands);
        } else {
          setBrands([]);
          setBrandError(brandResult.status === 'rejected'
            ? getServiceError(brandResult.reason, 'Không thể tải bộ lọc thương hiệu.')
            : 'Dữ liệu danh sách thương hiệu trả về không hợp lệ.');
        }

        if (productResult.status !== 'fulfilled' || !Array.isArray(productResult.value?.products)) {
          setProducts([]);
          setPromotions([]);
          setError(productResult.status === 'rejected'
            ? getServiceError(productResult.reason, 'Không thể tải danh sách sản phẩm. Vui lòng thử lại.')
            : 'Dữ liệu danh sách sản phẩm trả về không hợp lệ.');
          return;
        }

        const loadedProducts: Product[] = productResult.value.products;
        const skus = [...new Set(loadedProducts.flatMap(
          (product) => (product.variants ?? []).map((variant) => variant.sku),
        ))];
        setProducts(loadedProducts);
        setPromotions([]);

        if (skus.length > 0) {
          try {
            const result = await customerPromotionService.getDirectDiscounts(skus);
            if (!active) return;

            const discounts = result?.discounts ?? result;
            if (Array.isArray(discounts)) {
              setPromotions(discounts);
            } else {
              setPromotionError('Dữ liệu khuyến mãi trả về không hợp lệ.');
            }
          } catch (requestError) {
            if (active) {
              setPromotionError(getServiceError(requestError, 'Chưa tải được thông tin khuyến mãi.'));
            }
          }
        }
      } finally {
        if (active) {
          setLoading(false);
          setRefreshing(false);
          refreshRequested.current = false;
        }
      }
    }, 0);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [slug, brand, maxPrice, ram, storage, ssd, refreshKey]);

  const applyFilter = (filters: Filters) => {
    router.setParams({
      brand: filters.brand.join(',') || undefined,
      maxPrice: filters.maxPrice === null ? undefined : String(filters.maxPrice),
      ram: filters.ram.join(',') || undefined,
      storage: filters.storage.join(',') || undefined,
      ssd: filters.ssd.join(',') || undefined,
      page: undefined,
    });
  };

  // Thanh thương hiệu ngang chỉ chọn một hãng và giữ các tiêu chí còn lại.
  const selectBrand = (brandSlug?: string) => {
    applyFilter({ ...applied, brand: brandSlug ? [brandSlug] : [] });
  };

  const clearFilters = () => applyFilter(emptyFilters());
  const reload = () => setRefreshKey((key) => key + 1);
  const onRefresh = () => {
    if (loading || refreshRequested.current) return;
    refreshRequested.current = true;
    setRefreshing(true);
    reload();
  };

  const renderProduct = useCallback(({ item }: { item: Product }) => (
    <View style={{ marginBottom: 12 }}>
      {kind === 'phone' ? (
        <PhoneProductCard product={item} promotions={promotions} />
      ) : kind === 'laptop' ? (
        <LaptopProductCard product={item} promotions={promotions} />
      ) : (
        <TabletProductCard product={item} promotions={promotions} />
      )}
    </View>
  ), [kind, promotions]);

  return (
    <View className="flex-1 bg-[#f5f8fa]">
      <View className="bg-[#f5f8fa] px-4 pb-1 pt-2">
        <View className="gap-2 rounded-2xl border border-slate-200 bg-white p-3">
          <View className="flex-row items-center justify-between gap-2">
            <Text className="flex-1 text-sm font-bold text-slate-800">Bộ lọc sản phẩm</Text>
            <ProductFilter
              brands={brands}
              productCount={products.length}
              categorySlug={slug}
              applied={applied}
              loading={loading || refreshing}
              onApply={applyFilter}
            />
          </View>
          {brands.length > 0 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2">
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: !brand }}
                onPress={() => selectBrand()}
                className={`h-9 min-w-[76px] items-center justify-center rounded-xl border px-2 ${!brand ? 'border-teal-600 bg-teal-600' : 'border-slate-200 bg-slate-50'}`}
              >
                <Text className={`text-xs font-semibold ${!brand ? 'text-white' : 'text-slate-600'}`}>Tất cả hãng</Text>
              </Pressable>
              {[...brands].sort((a, b) => Number(a.id) - Number(b.id)).map((item) => {
                const selected = applied.brand.length === 1 && applied.brand[0] === item.slug;

                return (
                  <Pressable
                    key={item.slug}
                    accessibilityLabel={item.name}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => selectBrand(item.slug)}
                    className={`h-9 w-[68px] items-center justify-center rounded-xl border px-1 ${selected ? 'border-teal-500 bg-teal-50' : 'border-slate-200 bg-white'}`}
                  >
                    {item.image ? (
                      <RNImage
                        source={{ uri: `${FRONTEND_ASSET_URL}/brand/${encodeURIComponent(item.image)}` }}
                        style={{ width: 48, height: 20 }}
                        resizeMode="contain"
                      />
                    ) : (
                      <Text numberOfLines={1} className="text-center text-[11px] text-slate-600">{item.name}</Text>
                    )}
                  </Pressable>
                );
              })}
            </ScrollView>
          )}
        </View>
      </View>
      <StoreFlatList
        style={{ flex: 1 }}
        refreshing={refreshing}
        onRefresh={onRefresh}
        data={loading || error ? [] : products}
        keyExtractor={(item) => item.slug}
        renderItem={renderProduct}
        contentContainerClassName="px-4 pb-10 pt-4"
        showsVerticalScrollIndicator={false}
        initialNumToRender={4}
        maxToRenderPerBatch={4}
        updateCellsBatchingPeriod={16}
        windowSize={7}
        removeClippedSubviews={false}
        ListHeaderComponent={
          <View className="mb-4 gap-2">
            {!loading && !error && brandError && (
              <View className="gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3">
                <Text className="text-sm font-semibold text-amber-800">{brandError}</Text>
                <View className="flex-row flex-wrap items-center gap-4">
                  <Pressable accessibilityRole="button" onPress={reload} className="min-h-11 justify-center">
                    <Text className="text-sm font-semibold text-teal-700">Thử lại</Text>
                  </Pressable>
                  {!!brand && (
                    <Pressable accessibilityRole="button" onPress={() => selectBrand()} className="min-h-11 justify-center">
                      <Text className="text-sm font-semibold text-teal-700">Bỏ lọc thương hiệu</Text>
                    </Pressable>
                  )}
                </View>
              </View>
            )}
            {!loading && !error && promotionError && (
              <View className="rounded-xl border border-amber-200 bg-amber-50 p-3">
                <Text className="text-sm font-semibold text-amber-800">{promotionError}</Text>
                <Text className="mt-1 text-xs text-amber-800">Vui lòng kiểm tra giá trước khi đặt hàng.</Text>
              </View>
            )}
            <Text className="text-lg font-bold text-slate-900">Danh sách sản phẩm</Text>
            {!loading && !error && (
              <Text className="text-xs text-slate-500">
                Hiển thị {products.length} sản phẩm{hasFilters ? ' theo bộ lọc đã chọn' : ''}
              </Text>
            )}
          </View>
        }
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator className="mt-12" color="#168b87" />
          ) : (
            <View className="items-center gap-3 rounded-2xl border border-slate-200 bg-white p-6">
              <Text className={`text-center text-base font-bold ${error ? 'text-red-600' : 'text-slate-800'}`}>
                {error || 'Chưa có sản phẩm phù hợp'}
              </Text>
              {error ? (
                <Pressable accessibilityRole="button" onPress={reload} className="min-h-11 justify-center">
                  <Text className="text-sm font-semibold text-teal-700">Thử lại</Text>
                </Pressable>
              ) : (
                <Text className="text-center text-sm text-slate-500">
                  Thử thay đổi bộ lọc hoặc quay lại xem tất cả sản phẩm trong danh mục.
                </Text>
              )}
              {hasFilters && (
                <Pressable accessibilityRole="button" onPress={clearFilters} className="min-h-11 justify-center rounded-xl bg-teal-600 px-4">
                  <Text className="text-center text-sm font-semibold text-white">Xóa bộ lọc và xem tất cả</Text>
                </Pressable>
              )}
            </View>
          )
        }
      />
      {kind === 'phone' ? <ProductComparePhoneBar /> : kind === 'laptop' ? <ProductCompareLaptopBar /> : <ProductCompareTabletBar />}
    </View>
  );
}
