import { Image } from 'expo-image';
import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Gift,
  Package,
  Search,
  ShoppingBag,
  X,
} from 'lucide-react-native';
import { router, usePathname } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { ActivityIndicator, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { FRONTEND_ASSET_URL } from '@/constants/api';
import { customerProductService, type SearchProduct } from '@/lib/axios/services/customer-services/product_service';
import { customerUserService } from '@/lib/axios/services/customer-services/user_service';
import { clearAccessToken } from '@/lib/access_token/customer_access_token';
import {
  clearCustomerSession,
  getRefreshToken,
  getStoredUser,
} from '@/lib/storage/secure_storage';

type ProductCategory = { name: string; slug: string };
type CategoryResult = { categories: ProductCategory[]; error: string };
type CategoryPopupPosition = { left: number; width: number; maxHeight: number; top?: number; bottom?: number };
type SearchResult = { keyword: string; products: SearchProduct[]; error: string };

const CATEGORY_PATH = '/customer/product-category';
const PROMOTIONS_PATH = '/customer/promotion-list';
const POPUP_MAX_WIDTH = 288;
const POPUP_MARGIN = 16;
const POPUP_GAP = 6;
const SEARCH_DELAY_MS = 300;
const currency = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 });

export default function CustomerHeader({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const insets = useSafeAreaInsets();

  const [keyword, setKeyword] = useState('');
  const [searchPath, setSearchPath] = useState<string | null>(null);
  const [searchResult, setSearchResult] = useState<SearchResult | null>(null);
  const [searchAttempt, setSearchAttempt] = useState(0);
  const [searchRow, setSearchRow] = useState({ y: 0, height: 0 });
  const [loggingOut, setLoggingOut] = useState(false);
  const [categoryMenuPath, setCategoryMenuPath] = useState<string | null>(null);
  const [categoryAttempt, setCategoryAttempt] = useState(0);
  const [categoryResult, setCategoryResult] = useState<CategoryResult | null>(null);
  const [categoryPopupPosition, setCategoryPopupPosition] = useState<CategoryPopupPosition | null>(null);
  const categoryButtonRef = useRef<ComponentRef<typeof View>>(null);
  const categoryOverlayRef = useRef<ComponentRef<typeof View>>(null);

  if (searchPath !== null && searchPath !== pathname) {
    setSearchPath(null);
    setSearchResult(null);
  }

  if (categoryMenuPath !== null && categoryMenuPath !== pathname) {
    setCategoryMenuPath(null);
  }

  const isCategoryOpen = categoryMenuPath === pathname;
  const isProductActive = pathname.startsWith(`${CATEGORY_PATH}/`);
  const isProductHighlighted = isProductActive || isCategoryOpen;
  const isPromotionsActive = pathname.startsWith(PROMOTIONS_PATH);
  const CategoryChevron = isCategoryOpen ? ChevronUp : ChevronDown;
  const categoryButtonColor = isProductHighlighted ? '#168b87' : '#475569';

  const query = keyword.trim();
  const isSearchOpen = searchPath === pathname && query.length >= 2;
  const matchingResult = searchResult?.keyword === query ? searchResult : null;
  const searchRowTop = insets.top + searchRow.y;

  // =========================
  // TÌM KIẾM SẢN PHẨM
  // =========================
  useEffect(() => {
    if (!isSearchOpen) return;

    const request = new AbortController();
    const timeout = setTimeout(async () => {
      try {
        const data = await customerProductService.searchProducts(query, request.signal);
        if (request.signal.aborted) return;
        if (!Array.isArray(data?.products)) throw new Error('Dữ liệu tìm kiếm không hợp lệ.');

        const products = data.products.filter((product) =>
          typeof product?.name === 'string' && Array.isArray(product.variants) &&
          product.variants.some((variant) => typeof variant?.slug === 'string' && variant.slug.trim()),
        );
        setSearchResult({ keyword: query, products, error: '' });
      } catch {
        if (!request.signal.aborted) {
          setSearchResult({ keyword: query, products: [], error: 'Không thể tìm kiếm sản phẩm. Vui lòng thử lại.' });
        }
      }
    }, SEARCH_DELAY_MS);

    return () => {
      clearTimeout(timeout);
      request.abort();
    };
  }, [isSearchOpen, query, searchAttempt]);

  function closeSearch() {
    setSearchPath(null);
    setSearchResult(null);
    Keyboard.dismiss();
  }

  function updateKeyword(value: string) {
    if (value.trim() !== query) setSearchResult(null);
    setKeyword(value);
    setSearchPath(pathname);
  }

  function handleSearch() {
    if (query.length < 2) return;

    setCategoryMenuPath(null);
    setSearchPath(pathname);
    if (matchingResult?.error) {
      setSearchResult(null);
      setSearchAttempt((attempt) => attempt + 1);
    }
  }

  function openSearchProduct(slug: string) {
    closeSearch();
    setKeyword('');
    router.push({ pathname: '/customer/product-detail/[slug]', params: { slug } });
  }

  // =========================
  // DANH MỤC SẢN PHẨM
  // =========================
  useEffect(() => {
    if (categoryAttempt === 0) return;

    let active = true;

    async function fetchCategories() {
      try {
        const data = await customerProductService.getCategoryList();

        if (!Array.isArray(data?.categories)) {
          throw new Error('Dữ liệu danh mục không hợp lệ.');
        }

        const categories = data.categories.filter(
          (category: ProductCategory) =>
            typeof category?.name === 'string' && category.name.trim() &&
            typeof category?.slug === 'string' && category.slug.trim(),
        );

        if (active) setCategoryResult({ categories, error: '' });
      } catch {
        if (active) setCategoryResult({ categories: [], error: 'Không thể tải danh mục sản phẩm.' });
      }
    }

    void fetchCategories();

    return () => { active = false; };
  }, [categoryAttempt]);

  function openCategories() {
    closeSearch();
    setCategoryPopupPosition(null);
    setCategoryMenuPath(pathname);
    if (categoryAttempt === 0) setCategoryAttempt(1);
  }

  function closeCategories() {
    setCategoryMenuPath(null);
  }

  function positionCategoryPopup() {
    const button = categoryButtonRef.current;
    const overlay = categoryOverlayRef.current;
    if (!button || !overlay) return;

    // Quy đổi vị trí nút về hệ tọa độ của lớp popup.
    overlay.measureInWindow((overlayX, overlayY, overlayWidth, overlayHeight) => {
      button.measureInWindow((buttonX, buttonY, buttonWidth, buttonHeight) => {
        if (categoryOverlayRef.current !== overlay || !buttonWidth || !buttonHeight || !overlayWidth || !overlayHeight) return;

        const width = Math.min(POPUP_MAX_WIDTH, overlayWidth - 2 * POPUP_MARGIN);
        const left = Math.min(Math.max(buttonX - overlayX, POPUP_MARGIN), overlayWidth - width - POPUP_MARGIN);
        const buttonTop = buttonY - overlayY;
        const top = buttonTop + buttonHeight + POPUP_GAP;
        const spaceBelow = overlayHeight - top - POPUP_MARGIN;
        const spaceAbove = buttonTop - POPUP_GAP - POPUP_MARGIN;

        // Xoay ngang có thể không còn đủ chỗ dưới nút.
        setCategoryPopupPosition(spaceBelow < 160 && spaceAbove > spaceBelow
          ? { left, width, bottom: overlayHeight - buttonTop + POPUP_GAP, maxHeight: spaceAbove }
          : { left, width, top, maxHeight: spaceBelow });
      });
    });
  }

  function retryCategories() {
    setCategoryResult(null);
    setCategoryAttempt((attempt) => attempt + 1);
  }

  // Đăng xuất
  const handleLogout = async () => {
    if (loggingOut) return;

    closeSearch();
    setCategoryMenuPath(null);
    setLoggingOut(true);

    try {
      const [{ sessionId }, refreshToken] = await Promise.all([
        getStoredUser(),
        getRefreshToken(),
      ]);

      await customerUserService.logout({
        session_id: sessionId,
        refresh_token: refreshToken,
      });
    } catch (error) {
      console.warn(
        '[AUTH] Logout request failed; clearing local session.',
        error,
      );
    } finally {
      clearAccessToken();
      await clearCustomerSession();

      router.replace('/customer/login');
      setLoggingOut(false);
    }
  };

  const header = (
    <SafeAreaView className="bg-white" edges={['top']}>
      <View className="border-b border-slate-200 bg-white px-4 pb-3 pt-2">
        {/* ROW 1: LOGO + ĐĂNG XUẤT */}
        <View className="flex-row items-center justify-between">
          <Pressable
            className="min-w-0 flex-1 flex-row items-center gap-2"
            onPress={() => {
              closeSearch();
              setCategoryMenuPath(null);
              router.replace('/customer/home');
            }}
            accessibilityRole="button"
            accessibilityLabel="Về trang chủ SmartHub"
          >
            <View className="h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#168b87]">
              <Text className="text-xl font-black text-white">S</Text>
            </View>

            <View className="min-w-0 flex-1">
              <Text className="text-base font-extrabold text-[#073b4c]">
                SmartHub
              </Text>

              <Text className="text-[9px] font-medium uppercase tracking-widest text-slate-400">
                Smart Technology
              </Text>
            </View>
          </Pressable>

          <Pressable
            className="ml-2 min-h-11 flex-row items-center justify-center gap-1.5 rounded-xl bg-red-50 px-3"
            onPress={handleLogout}
            disabled={loggingOut}
            accessibilityRole="button"
            accessibilityLabel="Đăng xuất"
          >
            <Text className="text-[11px] font-semibold text-red-600">
              {loggingOut ? 'Đang thoát...' : 'Đăng xuất'}
            </Text>
            <ChevronRight size={18} strokeWidth={2.2} color="#dc2626" />
          </Pressable>
        </View>

        {/* ROW 2: THANH TÌM KIẾM */}
        <View
          className="mt-3 flex-row items-center gap-2"
          onLayout={({ nativeEvent: { layout: { y, height } } }) => setSearchRow({ y, height })}
        >
          <View className="h-11 min-w-0 flex-1 flex-row items-center rounded-xl border border-slate-200 bg-slate-50 px-3">
            <Search size={16} color="#94a3b8" />

            <TextInput
              className="ml-2 h-full min-w-0 flex-1 p-0 text-sm text-slate-700"
              value={keyword}
              onChangeText={updateKeyword}
              maxLength={100}
              placeholder="Tìm sản phẩm, thương hiệu..."
              placeholderTextColor="#94a3b8"
              returnKeyType="search"
              submitBehavior="submit"
              onFocus={() => {
                setCategoryMenuPath(null);
                setSearchPath(pathname);
              }}
              onSubmitEditing={handleSearch}
              accessibilityLabel="Tìm kiếm sản phẩm"
            />

            {keyword.length > 0 && (
              <Pressable
                className="ml-2 h-8 w-8 items-center justify-center"
                onPress={() => updateKeyword('')}
                accessibilityRole="button"
                accessibilityLabel="Xóa từ khóa tìm kiếm"
              >
                <X size={16} color="#64748b" />
              </Pressable>
            )}
          </View>

          <Pressable
            className="h-11 w-11 items-center justify-center rounded-xl bg-[#168b87] active:opacity-80"
            onPress={handleSearch}
            accessibilityRole="button"
            accessibilityLabel="Tìm kiếm"
          >
            <Search size={19} color="#fff" />
          </Pressable>
        </View>

        {/* ROW 3: SẢN PHẨM + KHUYẾN MÃI */}
        <View className="mt-3 flex-row flex-wrap gap-2">
          <Pressable
            ref={categoryButtonRef}
            accessibilityRole="button"
            accessibilityState={{ expanded: isCategoryOpen, selected: isProductActive }}
            onPress={openCategories}
            className={`min-h-11 flex-row items-center gap-2 rounded-xl px-3 py-2 ${
              isProductHighlighted ? 'bg-[#e6f5f4]' : 'bg-slate-50'
            }`}
          >
            <Package size={16} color={categoryButtonColor} />
            <Text className={`text-xs font-semibold ${isProductHighlighted ? 'text-[#168b87]' : 'text-slate-600'}`}>
              Sản phẩm
            </Text>
            <CategoryChevron size={15} color={categoryButtonColor} />
          </Pressable>

          <Pressable
            accessibilityRole="link"
            accessibilityState={{ selected: isPromotionsActive }}
            onPress={() => {
              closeSearch();
              setCategoryMenuPath(null);
              router.push(PROMOTIONS_PATH);
            }}
            className={`min-h-11 max-w-full flex-row items-center gap-2 rounded-xl px-3 py-2 ${
              isPromotionsActive ? 'bg-[#e6f5f4]' : 'bg-slate-50'
            }`}
          >
            <Gift size={16} color={isPromotionsActive ? '#168b87' : '#475569'} />
            <Text className={`shrink text-xs font-semibold ${isPromotionsActive ? 'text-[#168b87]' : 'text-slate-600'}`}>
              Chương trình khuyến mãi
            </Text>
          </Pressable>
        </View>

        {/* MENU DANH MỤC SẢN PHẨM */}
        {isCategoryOpen && (
          <Modal transparent animationType="none" onRequestClose={closeCategories} onShow={positionCategoryPopup}>
            <View ref={categoryOverlayRef} collapsable={false} onLayout={positionCategoryPopup} className="flex-1">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Đóng danh mục sản phẩm"
                onPress={closeCategories}
                className="absolute inset-0"
              />

              {categoryPopupPosition && (
                <View
                  accessibilityViewIsModal
                  onAccessibilityEscape={closeCategories}
                  style={categoryPopupPosition}
                  className="absolute rounded-xl border border-slate-200 bg-white p-2 shadow-lg"
                >
                  <Text className="px-3 py-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Danh mục sản phẩm
                  </Text>

                  {!categoryResult ? (
                    <View className="flex-row items-center gap-2 px-3 py-3">
                      <ActivityIndicator size="small" color="#168b87" />
                      <Text accessibilityLiveRegion="polite" className="text-sm text-slate-500">Đang tải danh mục...</Text>
                    </View>
                  ) : categoryResult.error ? (
                    <View className="px-3 py-2">
                      <Text accessibilityRole="alert" className="text-sm text-slate-600">{categoryResult.error}</Text>
                      <Pressable accessibilityRole="button" onPress={retryCategories} className="min-h-11 self-start justify-center">
                        <Text className="text-sm font-semibold text-[#168b87]">Thử lại</Text>
                      </Pressable>
                    </View>
                  ) : categoryResult.categories.length === 0 ? (
                    <Text className="px-3 py-3 text-sm text-slate-500">Chưa có danh mục sản phẩm.</Text>
                  ) : (
                    <ScrollView className="max-h-52 shrink grow-0" keyboardShouldPersistTaps="handled">
                      {categoryResult.categories.map(({ name, slug }) => {
                        const href = `${CATEGORY_PATH}/${encodeURIComponent(slug)}`;
                        const active = pathname === href || pathname.startsWith(`${href}/`);

                        return (
                          <Pressable
                            key={slug}
                            accessibilityRole="link"
                            accessibilityState={{ selected: active }}
                            onPress={() => {
                              closeCategories();
                              if (pathname !== href) {
                                router.push({ pathname: '/customer/product-category/[slug]', params: { slug } });
                              }
                            }}
                            className={`min-h-11 flex-row items-center gap-2 rounded-lg px-3 py-2 ${active ? 'bg-[#e6f5f4]' : 'active:bg-slate-50'}`}
                          >
                            <Text className={`min-w-0 flex-1 text-sm ${active ? 'font-semibold text-[#168b87]' : 'text-slate-600'}`}>
                              {name}
                            </Text>
                            <ChevronRight size={17} color={active ? '#168b87' : '#64748b'} />
                          </Pressable>
                        );
                      })}
                    </ScrollView>
                  )}
                </View>
              )}
            </View>
          </Modal>
        )}
      </View>
    </SafeAreaView>
  );

  return (
    <View className="flex-1">
      {header}
      {children}

      {/* KẾT QUẢ TÌM KIẾM */}
      {isSearchOpen && searchRow.height > 0 && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Đóng kết quả tìm kiếm"
          onPress={closeSearch}
          className="absolute inset-x-0 top-0 z-30"
          style={{ height: searchRowTop }}
        />
      )}
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        pointerEvents={isSearchOpen && searchRow.height > 0 ? 'box-none' : 'none'}
        style={{ top: searchRowTop + searchRow.height }}
        className="absolute inset-x-0 bottom-0 z-30"
      >
        {isSearchOpen && searchRow.height > 0 && (
          <View className="min-h-0 flex-1 px-4 pt-1.5">
            <Pressable
              accessible={false}
              onPress={closeSearch}
              className="absolute inset-0"
            />
            <View className="max-h-80 shrink rounded-xl border border-slate-200 bg-white shadow-lg">
              <View className="flex-row items-center justify-between gap-2 border-b border-slate-100 px-3 py-3">
                <Text className="shrink text-sm font-semibold text-slate-800">Kết quả tìm kiếm</Text>
                {matchingResult && !matchingResult.error && (
                  <Text className="text-xs text-slate-500">{matchingResult.products.length} sản phẩm</Text>
                )}
              </View>

              <ScrollView className="shrink grow-0" keyboardShouldPersistTaps="handled">
                {!matchingResult ? (
                  <View className="flex-row items-center gap-2 px-3 py-4">
                    <ActivityIndicator size="small" color="#168b87" />
                    <Text accessibilityLiveRegion="polite" className="text-sm text-slate-500">Đang tìm kiếm...</Text>
                  </View>
                ) : matchingResult.error ? (
                  <View className="px-3 py-3">
                    <Text accessibilityRole="alert" className="text-sm text-slate-600">{matchingResult.error}</Text>
                    <Pressable accessibilityRole="button" onPress={handleSearch} className="min-h-11 self-start justify-center">
                      <Text className="text-sm font-semibold text-[#168b87]">Thử lại</Text>
                    </Pressable>
                  </View>
                ) : matchingResult.products.length === 0 ? (
                  <View className="items-center gap-2 px-3 py-4">
                    <Search size={24} color="#94a3b8" />
                    <Text className="text-center text-sm text-slate-500">Không tìm thấy sản phẩm phù hợp.</Text>
                  </View>
                ) : matchingResult.products.map((product) => (
                  <SearchProductRow key={product._id} product={product} onSelect={openSearchProduct} />
                ))}
              </ScrollView>
            </View>
          </View>
        )}
      </KeyboardAvoidingView>
    </View>
  );
}

// Mở biến thể có giá thấp nhất để khớp với giá hiển thị.
function SearchProductRow({ product, onSelect }: { product: SearchProduct; onSelect: (slug: string) => void }) {
  const [failedImageUrl, setFailedImageUrl] = useState('');
  const variants = product.variants.filter((variant) => typeof variant?.slug === 'string' && variant.slug.trim());
  const cheapestVariant = variants.reduce<SearchProduct['variants'][number] | undefined>((best, variant) => {
    if (!Number.isFinite(variant.price) || variant.price < 0) return best;
    return !best || variant.price < best.price ? variant : best;
  }, undefined);
  const variant = cheapestVariant ?? variants[0];
  if (!variant) return null;

  const image = typeof product.image === 'string' ? product.image.trim() : '';
  const imagePath = image.replace(/^\/+/, '');
  const imageUrl = /^https?:\/\//i.test(image)
    ? image
    : `${FRONTEND_ASSET_URL}/${imagePath.startsWith('product/') ? imagePath : `product/${imagePath}`}`;

  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => onSelect(variant.slug)}
      className="flex-row items-center gap-3 border-b border-slate-100 px-3 py-2.5 active:bg-teal-50"
    >
      <View className="h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-slate-100 bg-white p-1">
        {imagePath && failedImageUrl !== imageUrl ? (
          <Image source={{ uri: imageUrl }} style={{ width: '100%', height: '100%' }} contentFit="contain" onError={() => setFailedImageUrl(imageUrl)} />
        ) : <ShoppingBag size={20} color="#94a3b8" />}
      </View>
      <View className="min-w-0 flex-1">
        <Text className="text-sm font-semibold text-slate-800">{product.name}</Text>
        {cheapestVariant && <Text className="mt-1 text-xs text-red-600">Từ {currency.format(cheapestVariant.price)}</Text>}
      </View>
      <ChevronRight size={16} color="#64748b" />
    </Pressable>
  );
}
