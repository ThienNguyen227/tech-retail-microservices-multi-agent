"use client";

import Link from "next/link";
import { FormEvent, useState, useEffect, useRef } from "react";
import { useRouter, usePathname } from "next/navigation";
import {
  Search,
  ShoppingCart,
  User,
  LogOut,
  ChevronDown,
  Store,
  Home,
  ShoppingBag,
  ShieldCheck,
  List,
  Gift,
  Package,
} from "lucide-react";
import { clearAccessToken } from "@/lib/access_token/customer_access_token";
import { customerUserService } from "@/lib/axios/services/customer-services/user_service";
import { customerCartService } from "@/lib/axios/services/customer-services/cart_service";
import { customerOrderService } from "@/lib/axios/services/customer-services/order_service";
import { customerCustomerService } from "@/lib/axios/services/customer-services/warranty_service";
import { customerProductService } from "@/lib/axios/services/customer-services/product_service";

type ProductCategory = {
  id: number | string;
  name: string;
  slug: string;
};

type CategoryResult = {
  categories: ProductCategory[];
  error: string;
};

type SearchProduct = {
  _id: string;
  name: string;
  image?: string;
  variants: { slug: string; price: number }[];
};

type SearchResult = {
  keyword: string;
  products: SearchProduct[];
  error: string;
};

export default function CustomerHeader() {
  const router = useRouter();
  const pathname = usePathname();

  const [keyword, setKeyword] = useState("");
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchResult, setSearchResult] = useState<SearchResult | null>(null);
  const [searchAttempt, setSearchAttempt] = useState(0);
  const searchRef = useRef<HTMLFormElement>(null);

  const query = keyword.trim();
  const isSearching = isSearchOpen && query.length >= 2 &&
    searchResult?.keyword !== query;
  const searchResults = searchResult?.keyword === query
    ? searchResult.products
    : [];
  const searchError = searchResult?.keyword === query
    ? searchResult.error
    : "";
  const [userName, setUserName] = useState("");
  const [cartCount, setCartCount] = useState<number>(0);
  const [orderCount, setOrderCount] = useState<number>(0);
  const [isCategoryOpen, setIsCategoryOpen] = useState(false);
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const [categoryResult, setCategoryResult] = useState<CategoryResult | null>(null);
  const [categoryAttempt, setCategoryAttempt] = useState(0);
  const navigationRef = useRef<HTMLDivElement>(null);
  const productsButtonRef = useRef<HTMLButtonElement>(null);
  const mobileNavButtonRef = useRef<HTMLButtonElement>(null);

  const categories = categoryResult?.categories ?? [];
  const categoryError = categoryResult?.error ?? "";
  const isCategoryLoading = categoryResult === null;
  const isProductCategoryActive = pathname.startsWith("/customer/product-category/");

  const [warrantyCount, setWarrantyCount] = useState<number>(0);

  async function fetchWarrantyCount() {
    const userId = sessionStorage.getItem("userId");

    if (!userId) {
      setWarrantyCount(0);
      return;
    }

    try {
      const data = await customerCustomerService.getWarranty();

      setWarrantyCount(data.total ?? 0);
    } catch (err) {
      console.error("Lỗi lấy số lượng bảo hành:", err);
    }
  }

  // =========================
  // USER NAME
  // =========================
  useEffect(() => {
    function syncUserName() {
      setUserName(
        localStorage.getItem("userName") ?? sessionStorage.getItem("userName") ?? "",
      );
    }

    syncUserName();

    window.addEventListener("customer-profile-updated", syncUserName);

    return () => {
      window.removeEventListener(
        "customer-profile-updated",
        syncUserName,
      );
    };
  }, []);

  //================================== LOGOUT =======================================//
  async function handleLogout() {
    try {
      await customerUserService.logout();
    } catch (error) {
      console.error("CUSTOMER LOGOUT ERROR:", error);
    } finally {
      const keys = ["userName", "userId", "customerSessionId"];

      clearAccessToken();

      keys.forEach((key) => {
        localStorage.removeItem(key);
        sessionStorage.removeItem(key);
      });

      setUserName("");
      router.replace("/customer/login");
    }
  }

  // =========================
  // SEARCH PRODUCTS
  // =========================
  useEffect(() => {
    if (!isSearchOpen || query.length < 2) return;

    let active = true;

    // Debounce: chỉ gọi API sau 300ms ngừng nhập.
    const timeout = window.setTimeout(async () => {
      try {
        const data = await customerProductService.searchProducts(query);

        if (!active) return;

        if (!Array.isArray(data?.products)) {
          throw new Error("Dữ liệu tìm kiếm không hợp lệ.");
        }

        const products: SearchProduct[] = data.products.filter(
          (product: SearchProduct) =>
            Array.isArray(product?.variants) &&
            product.variants.some((variant) =>
              typeof variant?.slug === "string" && variant.slug.trim(),
            ),
        );

        setSearchResult({ keyword: query, products, error: "" });
      } catch (error) {
        if (!active) return;

        console.error("SEARCH PRODUCTS ERROR:", error);
        setSearchResult({
          keyword: query,
          products: [],
          error: "Không thể tìm kiếm sản phẩm. Vui lòng thử lại.",
        });
      }
    }, 300);

    return () => {
      active = false;
      window.clearTimeout(timeout);
    };
  }, [query, isSearchOpen, searchAttempt]);

  // Đóng dropdown khi nhấn ra ngoài.
  useEffect(() => {
    function handleClickOutside(event: PointerEvent) {
      if (searchRef.current && !searchRef.current.contains(event.target as Node)) {
        setIsSearchOpen(false);
        setSearchResult(null);
      }
    }

    document.addEventListener("pointerdown", handleClickOutside);

    return () => {
      document.removeEventListener("pointerdown", handleClickOutside);
    };
  }, []);

  function closeSearch() {
    setIsSearchOpen(false);
    setSearchResult(null);
  }

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (query.length < 2) return;

    setIsSearchOpen(true);

    // Cho phép tìm lại khi API gặp lỗi.
    if (searchError) {
      setSearchResult(null);
      setSearchAttempt((prev) => prev + 1);
    }
  }

  // =========================
  // PRODUCT CATEGORIES
  // =========================
  useEffect(() => {
    let active = true;

    async function fetchCategories() {
      try {
        const data = await customerProductService.getCategoryList();

        if (!Array.isArray(data?.categories)) {
          throw new Error("Dữ liệu danh mục không hợp lệ.");
        }

        const categories: ProductCategory[] = data.categories.filter(
          (category: ProductCategory) =>
            typeof category?.name === "string" && category.name.trim() &&
            typeof category?.slug === "string" && category.slug.trim(),
        );

        if (active) setCategoryResult({ categories, error: "" });
      } catch (error) {
        if (!active) return;
        console.error("GET CATEGORY LIST ERROR:", error);
        setCategoryResult({
          categories: [],
          error: "Không thể tải danh mục sản phẩm.",
        });
      }
    }

    void fetchCategories();

    return () => {
      active = false;
    };
  }, [categoryAttempt]);

  function retryCategories() {
    setCategoryResult(null);
    setCategoryAttempt((prev) => prev + 1);
  }

  function closeNavigation() {
    setIsCategoryOpen(false);
    setIsMobileNavOpen(false);
  }

  useEffect(() => {
    function handleNavigationOutside(event: PointerEvent) {
      if (
        navigationRef.current &&
        !navigationRef.current.contains(event.target as Node)
      ) {
        setIsCategoryOpen(false);
        setIsMobileNavOpen(false);
      }
    }

    document.addEventListener("pointerdown", handleNavigationOutside);
    return () => {
      document.removeEventListener("pointerdown", handleNavigationOutside);
    };
  }, []);

  // =========================
  // CART + ORDER COUNT
  // =========================
  useEffect(() => {
    async function fetchCartCount() {
      const userId = sessionStorage.getItem("userId");

      if (!userId) {
        setCartCount(0);
        return;
      }

      try {
        const data = await customerCartService.getCart();
        const cartData = data.cart ?? data;

        const totalItems = (cartData.items || []).reduce(
          (sum: number, item: any) =>
            sum + (item.quantity || 0),
          0,
        );

        setCartCount(totalItems);
      } catch (err) {
        console.error(
          "Lỗi lấy số lượng giỏ hàng:",
          err,
        );
      }
    }

    async function fetchOrderCount() {
      const userId = sessionStorage.getItem("userId");

      if (!userId) {
        setOrderCount(0);
        return;
      }

      try {
        const data = await customerOrderService.getOrderList();

        setOrderCount(Array.isArray(data) ? data.length : 0);
      } catch (err) {
        console.error("Lỗi lấy số lượng đơn hàng:", err);
      }
    }

    fetchCartCount();
    fetchOrderCount();
    fetchWarrantyCount();

    window.addEventListener(
      "cart-updated",
      fetchCartCount,
    );

    window.addEventListener(
      "order-updated",
      fetchOrderCount,
    );

    return () => {
      window.removeEventListener(
        "cart-updated",
        fetchCartCount,
      );

      window.removeEventListener(
        "order-updated",
        fetchOrderCount,
      );
    };
  }, [pathname]);

  return (
    <header className="sticky top-0 z-50 border-b border-slate-200 bg-white/95 shadow-sm backdrop-blur">
      {/* =========================
          TOP HEADER
      ========================== */}
      <div className="mx-auto flex h-[76px] max-w-7xl items-center gap-6 px-4 sm:px-6 lg:px-8">
        {/* Logo */}
        <Link
          href="/customer/home"
          className="group flex shrink-0 items-center gap-3"
        >
          <div className="grid h-11 w-11 place-items-center rounded-xl bg-gradient-to-br from-[#168b87] to-[#073b4c] text-white shadow-md transition-transform group-hover:scale-105">
            <Store
              size={23}
              strokeWidth={2.4}
            />
          </div>

          <div className="hidden sm:block">
            <div className="text-lg font-extrabold tracking-tight text-[#073b4c]">
              SmartHub
            </div>

            <div className="text-[10px] font-medium uppercase tracking-[0.18em] text-slate-400">
              Smart Technology
            </div>
          </div>
        </Link>

        {/* Search */}
        <form
          ref={searchRef}
          role="search"
          onSubmit={handleSearch}
          onKeyDown={(event) => {
            if (event.key === "Escape") closeSearch();
          }}
          className="relative mx-auto flex min-w-0 w-full max-w-2xl"
        >
          <div className="relative min-w-0 w-full">
            <Search
              size={19}
              className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
            />

            <input
              type="search"
              aria-label="Tìm kiếm sản phẩm theo tên"
              value={keyword}
              maxLength={100}
              onFocus={() => setIsSearchOpen(true)}
              onChange={(event) => {
                const value = event.target.value;
                if (value.trim() !== query) setSearchResult(null);
                setKeyword(value);
                setIsSearchOpen(true);
              }}
              placeholder="Tìm kiếm tên sản phẩm..."
              className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pl-11 pr-4 text-sm text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-[#168b87] focus:bg-white focus:ring-4 focus:ring-[#168b8715]"
            />
          </div>

          <button
            type="submit"
            aria-label="Tìm kiếm"
            className="ml-2 flex h-11 shrink-0 items-center gap-2 rounded-xl bg-[#168b87] px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#10736f] hover:shadow-md active:scale-[0.98]"
          >
            <Search size={17} />

            <span className="hidden md:inline">Tìm kiếm</span>
          </button>

          {/* SEARCH RESULTS */}
          {isSearchOpen && query.length >= 2 && (
            <div className="absolute left-0 right-0 top-full z-[60] mt-3 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
                <span className="text-sm font-semibold text-[#073b4c]">
                  Kết quả tìm kiếm
                </span>

                {!isSearching && !searchError && (
                  <span className="text-xs text-slate-400">
                    {searchResults.length} sản phẩm
                  </span>
                )}
              </div>

              {isSearching ? (
                <div role="status" className="flex items-center justify-center gap-3 px-4 py-8">
                  <div className="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-slate-200 border-t-[#168b87]" />
                  <span className="text-sm text-slate-500">
                    Đang tìm kiếm sản phẩm...
                  </span>
                </div>
              ) : searchError ? (
                <div role="alert" className="px-4 py-8 text-center text-sm text-red-500">
                  {searchError}
                </div>
              ) : searchResults.length === 0 ? (
                <div role="status" className="flex flex-col items-center gap-3 px-4 py-8 text-center">
                  <Search size={32} className="text-slate-300" />
                  <p className="text-sm text-slate-500">
                    Không tìm thấy sản phẩm phù hợp.
                  </p>
                </div>
              ) : (
                <div className="max-h-[420px] overflow-y-auto overscroll-contain">
                  {searchResults.map((product) => {
                    const variants = product.variants.filter(
                      (item) => typeof item?.slug === "string" && item.slug.trim(),
                    );
                    const pricedVariants = variants.filter(
                      (item) => Number.isFinite(item.price) && item.price >= 0,
                    );

                    // Mở biến thể có giá thấp nhất để khớp với giá hiển thị.
                    const cheapestVariant = pricedVariants.reduce<SearchProduct["variants"][number] | undefined>(
                      (best, item) => !best || item.price < best.price ? item : best,
                      undefined,
                    );
                    const variant = cheapestVariant ?? variants[0];

                    if (!variant) return null;

                    return (
                      <Link
                        key={product._id}
                        href={`/customer/product-detail/${encodeURIComponent(variant.slug)}`}
                        onClick={() => {
                          closeSearch();
                          setKeyword("");
                        }}
                        className="group flex items-center gap-4 border-b border-slate-100 px-4 py-3 transition last:border-b-0 hover:bg-[#f0f9f8] focus-visible:bg-[#f0f9f8]"
                      >
                        <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border border-slate-100 bg-white p-2">
                          {typeof product.image === "string" && product.image ? (
                            <img
                              src={`/product/${product.image}`}
                              alt={product.name}
                              className="h-full w-full object-contain"
                            />
                          ) : (
                            <ShoppingBag size={24} className="text-slate-300" />
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-slate-700 group-hover:text-[#168b87]">
                            {product.name}
                          </p>

                          {cheapestVariant && (
                            <p className="mt-1 text-sm font-light text-red-600">
                              Từ {cheapestVariant.price.toLocaleString("vi-VN")} ₫
                            </p>
                          )}
                        </div>

                        <ChevronDown
                          size={17}
                          className="shrink-0 -rotate-90 text-slate-300 group-hover:text-[#168b87]"
                        />
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </form>

        {/* Actions */}
        <div className="flex shrink-0 items-center gap-1">
          {/* Cart */}
          <Link
            href="/customer/cart"
            aria-label="Giỏ hàng"
            title="Giỏ hàng của tôi"
            className={`group relative flex h-11 w-11 items-center justify-center rounded-2xl
              transition-all duration-300 ease-out
              ${
                pathname.startsWith("/customer/cart")
                  ? "bg-gradient-to-br from-[#168b87] to-[#08645f] text-white shadow-lg shadow-[#168b87]/30"
                  : "bg-transparent text-slate-500 hover:bg-[#e6f5f4] hover:text-[#168b87] hover:shadow-md hover:shadow-[#168b87]/10"
              }
              hover:-translate-y-1 active:translate-y-0 active:scale-95`}
          >
            <ShoppingCart
              size={27}
              strokeWidth={2}
              className="transition-transform duration-300 group-hover:scale-110 group-hover:rotate-[-6deg]"
            />

            {cartCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-[19px] min-w-[19px] items-center justify-center rounded-full border-2 border-white bg-[#168b87] px-1 text-[10px] font-bold text-white shadow-sm transition-transform duration-300 group-hover:scale-110">
                {cartCount > 99 ? "99+" : cartCount}
              </span>
            )}

            <span
              className="pointer-events-none absolute left-1/2 top-[calc(100%+12px)] z-50
                -translate-x-1/2 translate-y-1 whitespace-nowrap rounded-lg
                bg-slate-800 px-3 py-1.5 text-xs font-medium text-white opacity-0
                shadow-lg transition-all duration-200
                group-hover:translate-y-0 group-hover:opacity-100"
            >
              Giỏ hàng của tôi
            </span>
          </Link>

          {/* Orders */}
          <Link
            href="/customer/order"
            aria-label="Đơn hàng"
            title="Đơn hàng của tôi"
            className={`group relative flex h-11 w-11 items-center justify-center rounded-2xl
              transition-all duration-300 ease-out
              ${
                pathname.startsWith("/customer/order")
                  ? "bg-gradient-to-br from-[#168b87] to-[#08645f] text-white shadow-lg shadow-[#168b87]/30"
                  : "bg-transparent text-slate-500 hover:bg-[#e6f5f4] hover:text-[#168b87] hover:shadow-md hover:shadow-[#168b87]/10"
              }
              hover:-translate-y-1 active:translate-y-0 active:scale-95`}
          >
            <ShoppingBag
              size={27}
              strokeWidth={2}
              className="transition-transform duration-300 group-hover:scale-110 group-hover:rotate-[-6deg]"
            />

            {orderCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-[19px] min-w-[19px] items-center justify-center rounded-full border-2 border-white bg-[#168b87] px-1 text-[10px] font-bold text-white shadow-sm transition-transform duration-300 group-hover:scale-110">
                {orderCount > 99 ? "99+" : orderCount}
              </span>
            )}

            <span
              className="pointer-events-none absolute left-1/2 top-[calc(100%+12px)] z-50
                -translate-x-1/2 translate-y-1 whitespace-nowrap rounded-lg
                bg-slate-800 px-3 py-1.5 text-xs font-medium text-white opacity-0
                shadow-lg transition-all duration-200
                group-hover:translate-y-0 group-hover:opacity-100"
            >
              Đơn hàng của tôi
            </span>
          </Link>

          {/* Warranty */}
          <Link
            href="/customer/warranty"
            aria-label="Bảo hành của tôi"
            title="Bảo hành của tôi"
            className={`group relative flex h-11 w-11 items-center justify-center rounded-2xl
              transition-all duration-300 ease-out
              ${
                pathname.startsWith("/customer/warranty")
                  ? "bg-gradient-to-br from-[#168b87] to-[#08645f] text-white shadow-lg shadow-[#168b87]/30"
                  : "bg-transparent text-slate-500 hover:bg-[#e6f5f4] hover:text-[#168b87] hover:shadow-md hover:shadow-[#168b87]/10"
              }
              hover:-translate-y-1 active:translate-y-0 active:scale-95`}
          >
            <ShieldCheck
              size={30}
              strokeWidth={2}
              className="transition-transform duration-300 group-hover:scale-110 group-hover:rotate-[-6deg]"
            />

            {warrantyCount > 0 && (
              <span
            className="absolute -right-1 -top-1 flex h-[19px] min-w-[19px] items-center justify-center rounded-full border-2 border-white bg-[#168b87] px-1 text-[10px] font-bold text-white shadow-sm transition-transform duration-300 group-hover:scale-110"
          >
            {warrantyCount > 99 ? "99+" : warrantyCount}
          </span>
            )}

            {/* Tooltip */}
            <span
              className="pointer-events-none absolute left-1/2 top-[calc(100%+12px)] z-50
                -translate-x-1/2 translate-y-1 whitespace-nowrap rounded-lg
                bg-slate-800 px-3 py-1.5 text-xs font-medium text-white opacity-0
                shadow-lg transition-all duration-200
                group-hover:translate-y-0 group-hover:opacity-100"
            >
              Bảo hành của tôi
            </span>
          </Link>

          {/* Divider */}
          <div className="mx-2 hidden h-7 w-px bg-slate-200 sm:block" />

          {/* User */}
          {userName ? (
            <div className="flex items-center gap-2">
              <Link
                href="/customer/profile/account-information"
                className="group flex items-center gap-2 rounded-xl px-2 py-2 transition hover:bg-slate-50"
              >
                <div className="grid h-9 w-9 place-items-center rounded-full bg-[#e6f5f4] text-[#168b87]">
                  <User
                    size={18}
                    strokeWidth={2}
                  />
                </div>

                <div className="hidden max-w-[120px] lg:block">
                  <p className="text-[11px] text-slate-400">
                    Xin chào
                  </p>

                  <p className="truncate text-sm font-semibold text-[#073b4c] group-hover:text-[#168b87]">
                    {userName}
                  </p>
                </div>

                <ChevronDown
                  size={15}
                  className="hidden text-slate-400 lg:block"
                />
              </Link>

              {/* Logout */}
              <button
                type="button"
                onClick={handleLogout}
                aria-label="Đăng xuất"
                className="flex h-10 items-center gap-2 rounded-xl px-3 text-slate-500 transition hover:bg-red-50 hover:text-red-600"
              >
                <LogOut size={18} />

                <span className="hidden text-sm font-medium xl:inline">
                  Đăng xuất
                </span>
              </button>
            </div>
          ) : (
            <Link
              href="/customer/login"
              className="flex h-10 items-center gap-2 rounded-xl bg-[#168b87] px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-[#10736f] hover:shadow-md"
            >
              <User size={17} />

              <span>Đăng nhập</span>
            </Link>
          )}
        </div>
      </div>

      {/* =========================
          NAVIGATION
      ========================== */}
      <div
        ref={navigationRef}
        className="relative border-t border-slate-100 bg-white"
        onKeyDown={(event) => {
          if (event.key !== "Escape") return;

          if (isCategoryOpen) {
            setIsCategoryOpen(false);
            productsButtonRef.current?.focus();
          } else if (isMobileNavOpen) {
            setIsMobileNavOpen(false);
            mobileNavButtonRef.current?.focus();
          }
        }}
      >
        {/* MOBILE NAVIGATION BUTTON */}
        <div className="px-4 py-2 lg:hidden">
          <button
            ref={mobileNavButtonRef}
            type="button"
            aria-expanded={isMobileNavOpen}
            aria-controls="customer-navigation"
            onClick={() => {
              if (isMobileNavOpen) setIsCategoryOpen(false);
              setIsMobileNavOpen((prev) => !prev);
            }}
            className="flex h-11 w-full items-center justify-between rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 shadow-sm transition hover:border-[#168b87] hover:bg-[#e6f5f4] hover:text-[#168b87]"
          >
            <span className="flex items-center gap-2">
              <List size={19} />
              Danh mục
            </span>
            <ChevronDown
              size={19}
              className={`transition-transform duration-300 ${
                isMobileNavOpen ? "rotate-180 text-[#168b87]" : ""
              }`}
            />
          </button>
        </div>

        {/* SHARED DESKTOP / MOBILE NAVIGATION */}
        <nav
          id="customer-navigation"
          aria-label="Điều hướng khách hàng"
          className={`${isMobileNavOpen ? "flex" : "hidden"} absolute left-4 right-4 top-full z-50 mt-2 max-h-[70vh] flex-col gap-1 [&>*]:shrink-0 overflow-y-auto rounded-xl border border-slate-100 bg-white p-2 shadow-xl lg:static lg:mx-auto lg:mt-0 lg:flex lg:h-[58px] lg:max-h-none lg:max-w-7xl lg:flex-row lg:items-center lg:gap-2 lg:overflow-visible lg:rounded-none lg:border-0 lg:px-8 lg:py-0 lg:shadow-none`}
        >
          {/* HOME */}
          <Link
            href="/customer/home"
            onClick={closeNavigation}
            className={`group flex h-10 items-center gap-2 rounded-xl px-4 text-sm transition-all duration-300 ${
              pathname === "/customer/home"
                ? "bg-gradient-to-r from-[#168b87] to-[#08645f] font-semibold text-white shadow-md shadow-[#168b87]/20"
                : "font-medium text-slate-600 hover:bg-[#e6f5f4] hover:text-[#168b87]"
            }`}
          >
            <Home size={19} strokeWidth={2} />
            <span>Trang chủ</span>
          </Link>

          {/* DYNAMIC PRODUCT CATEGORY DROPDOWN */}
          <div className="relative">
            <button
              ref={productsButtonRef}
              type="button"
              aria-expanded={isCategoryOpen}
              aria-controls="customer-product-categories"
              onClick={() => {
                closeSearch();
                setIsCategoryOpen((prev) => !prev);
              }}
              className={`group flex h-10 w-full items-center gap-2 rounded-xl px-4 text-sm transition-all duration-300 lg:w-auto ${
                isProductCategoryActive
                  ? "bg-gradient-to-r from-[#168b87] to-[#08645f] font-semibold text-white shadow-md shadow-[#168b87]/20"
                  : isCategoryOpen
                    ? "bg-[#e6f5f4] font-semibold text-[#168b87]"
                    : "font-medium text-slate-600 hover:bg-[#e6f5f4] hover:text-[#168b87]"
              }`}
            >
              <Package size={19} strokeWidth={2} />
              <span>Sản phẩm</span>
              <ChevronDown
                size={16}
                className={`ml-auto shrink-0 transition-transform duration-200 ${
                  isCategoryOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            {isCategoryOpen && (
              <div
                id="customer-product-categories"
                className="mt-2 rounded-xl border border-slate-100 bg-white p-2 lg:absolute lg:left-0 lg:top-full lg:z-50 lg:w-72 lg:shadow-xl lg:shadow-slate-900/10"
              >
                <p className="px-3 py-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                  Danh mục sản phẩm
                </p>

                {isCategoryLoading ? (
                  <div role="status" className="flex items-center gap-2 px-3 py-4 text-sm text-slate-500">
                    <span className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-slate-200 border-t-[#168b87]" />
                    Đang tải danh mục...
                  </div>
                ) : categoryError ? (
                  <div role="alert" className="space-y-2 px-3 py-3 text-sm text-slate-500">
                    <p>{categoryError}</p>
                    <button
                      type="button"
                      onClick={retryCategories}
                      className="font-semibold text-[#168b87] hover:underline"
                    >
                      Thử lại
                    </button>
                  </div>
                ) : categories.length === 0 ? (
                  <p role="status" className="px-3 py-4 text-sm text-slate-500">
                    Chưa có danh mục sản phẩm.
                  </p>
                ) : (
                  <div className="max-h-[320px] space-y-1 overflow-y-auto overscroll-contain">
                    {categories.map((category) => {
                      const href = `/customer/product-category/${encodeURIComponent(category.slug)}`;
                      const active = pathname === href || pathname.startsWith(`${href}/`);

                      return (
                        <Link
                          key={category.slug}
                          href={href}
                          aria-current={active ? "page" : undefined}
                          onClick={closeNavigation}
                          className={`group flex items-center gap-3 rounded-lg px-3 py-3 text-sm transition ${
                            active
                              ? "bg-[#e6f5f4] font-semibold text-[#168b87]"
                              : "font-medium text-slate-600 hover:bg-[#e6f5f4] hover:text-[#168b87]"
                          }`}
                        >
                          <span className="min-w-0 flex-1 break-words">{category.name}</span>
                          <ChevronDown size={20} className="shrink-0 -rotate-90" />
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* PROMOTIONS AND WARRANTY POLICY */}
          {[
            {
              label: "Chương trình khuyến mãi",
              href: "/customer/promotion-list",
              icon: Gift,
              active: pathname.startsWith("/customer/promotion-list"),
            },
            {
              label: "Chính sách bảo hành",
              href: "/customer/warranty-list",
              icon: ShieldCheck,
              active: pathname.startsWith("/customer/warranty-list"),
            },
          ].map((item) => {
            const Icon = item.icon;

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={closeNavigation}
                className={`group flex h-10 items-center gap-2 rounded-xl px-4 text-sm transition-all duration-300 ${
                  item.active
                    ? "bg-gradient-to-r from-[#168b87] to-[#08645f] font-semibold text-white shadow-md shadow-[#168b87]/20"
                    : "font-medium text-slate-600 hover:bg-[#e6f5f4] hover:text-[#168b87]"
                }`}
              >
                <Icon size={19} strokeWidth={2} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
