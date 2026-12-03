// "use client";

// import { useCallback, useEffect, useMemo, useRef, useState } from "react";
// import Link from "next/link";
// import { useRouter } from "next/navigation";
// import { customerCustomerService } from "@/lib/axios/services/customer-services/customer_service";
// import { customerCartService } from "@/lib/axios/services/customer-services/cart_service";
// import { customerBranchService } from "@/lib/axios/services/customer-services/branch_service";
// import { customerPromotionService } from "@/lib/axios/services/customer-services/promotion_service";
// import {
//   ArrowLeft,
//   AlertCircle,
//   AlertTriangle,
//   RefreshCw,
//   CheckCircle2,
//   Loader2,
//   Minus,
//   Plus,
//   Ticket,
//   Banknote,
//   Clock,
//   MapPin,
//   Phone,
//   ShoppingBag,
//   Store,
//   Trash2,
//   Truck,
//   Wallet,
//   X,
// } from "lucide-react";
// import { customerOrderService } from "@/lib/axios/services/customer-services/order_service";

// type InventoryStock = {
//   sku: string;
//   quantity: number;
//   inStock: boolean;
// };

// type CartItem = {
//   productId: string;
//   sku: string;
//   variantSlug: string;
//   productName: string;
//   imageUrl: string;
//   quantity: number;
//   price: number;
// };

// type Cart = {
//   userId: string;
//   items: CartItem[];
//   totalPrice: number;
// };

// type CustomerAddress = {
//   customer_address_id: string;
//   customer_address_customer_id: string;
//   customer_address_line: string;
//   customer_address_ward: string;
//   customer_address_province: string;
//   customer_address_default: boolean;
//   customer_address_created_at: string;
//   customer_address_updated_at: string;
// };

// type Customer = {
//   customer_id: string;
//   customer_user_id: string;
//   customer_code: string;
//   customer_full_name: string;
//   customer_date_of_birth: string;
//   customer_gender: string;
//   customer_status: string;
//   customer_created_at: string;
//   customer_updated_at: string;
//   addresses: CustomerAddress[];
// };

// type BranchAddress = {
//   branch_address_id: string;
//   branch_id: string;
//   branch_address_address_line: string;
//   branch_address_ward: string;
//   branch_address_province: string;
// };

// type BusinessHour = {
//   branch_business_hour_id: string;
//   branch_id: string;
//   branch_business_hour_day_of_week: string;
//   branch_business_hour_open_time: string;
//   branch_business_hour_close_time: string;
//   branch_business_hour_is_closed: boolean;
// };

// type Branch = {
//   branch_id: string;
//   branch_code: string;
//   branch_name: string;
//   branch_phone: string;
//   branch_email: string;
//   branch_status: string;
//   branch_created_at: string;
//   branch_updated_at: string;
//   address: BranchAddress | null;
//   businessHours: BusinessHour[];
// };

// type DeliveryInfo = {
//   type: "DELIVERY" | "PICKUP";
//   fullName?: string;
//   phone?: string;
//   addressId?: string;
//   address?: CustomerAddress;
//   branch?: Branch;
// };

// type Coupon = {
//   couponId: number;
//   couponName: string;
//   discountValue: string;
//   minOrderValue: string;
//   maxDiscountValue: string | null;
//   discountType: "PERCENTAGE" | "FIXED_AMOUNT";
// };

// type DirectPromotion = {
//   sku: string;
//   promotionId?: number | string;
//   promotionName?: string;
//   discountType: "PERCENTAGE" | "FIXED_AMOUNT";
//   discountValue: string | number;
//   maxDiscountValue?: string | number | null;
//   minOrderValue?: string | number | null;
//   // Nếu API trả giá sau giảm trực tiếp, có thể dùng trường này.
//   discountedPrice?: string | number | null;
// };

// type ItemPricing = {
//   originalUnitPrice: number;
//   discountedUnitPrice: number;
//   originalSubtotal: number;
//   discountedSubtotal: number;
//   discount: number;
//   promotion: DirectPromotion | null;
// };

// const PAYMENT_METHODS = [
//   {
//     code: "COD",
//     name: "Thanh toán khi nhận hàng (COD)",
//     description: "Thanh toán bằng tiền mặt khi nhận hàng",
//     icon: Banknote,
//   },
//   {
//     code: "MOMO",
//     name: "Ví điện tử MoMo",
//     description: "Thanh toán qua ứng dụng Ví MoMo",
//     icon: Wallet,
//   },
//   {
//     code: "VNPAY",
//     name: "Ví điện tử VNPAY",
//     description: "Thanh toán qua ứng dụng Ví VNPAY",
//     icon: Wallet,
//   },
// ];

// const dayOfWeekLabels: Record<string, string> = {
//   MONDAY: "Thứ 2",
//   TUESDAY: "Thứ 3",
//   WEDNESDAY: "Thứ 4",
//   THURSDAY: "Thứ 5",
//   FRIDAY: "Thứ 6",
//   SATURDAY: "Thứ 7",
//   SUNDAY: "Chủ nhật",
// };

// const formatPrice = (value: number) =>
//   new Intl.NumberFormat("vi-VN").format(Math.max(0, Math.round(value)));

// const toNumber = (value: unknown) => {
//   const number = Number(value);
//   return Number.isFinite(number) ? number : 0;
// };

// function calculatePromotionDiscount(
//   promotion: DirectPromotion,
//   subtotal: number,
//   quantity: number,
// ) {
//   const minOrderValue = toNumber(promotion.minOrderValue);

//   if (subtotal < minOrderValue) return 0;

//   if (promotion.discountType === "FIXED_AMOUNT") {
//     return Math.min(
//       toNumber(promotion.discountValue) * quantity,
//       subtotal,
//     );
//   }

//   const discount =
//     subtotal * (toNumber(promotion.discountValue) / 100);

//   const maxDiscount =
//     promotion.maxDiscountValue == null
//       ? Number.POSITIVE_INFINITY
//       : toNumber(promotion.maxDiscountValue);

//   return Math.min(discount, maxDiscount, subtotal);
// }

// type CartNotice = {
//   kind: "success" | "error" | "warning";
//   title: string;
//   message: string;
// };

// type CartConfirmation = {
//   title: string;
//   message: string;
//   onConfirm: () => Promise<void>;
// };

// // Phân loại lỗi theo API đang gọi, không suy đoán chính xác container nào bị tắt.
// type CartServiceName = "Cart Service" | "Customer Service" | "Branch Service" | "Promotion Service" | "Order Service";

// type RequestError = {
//   code?: string;
//   message?: unknown;
//   request?: unknown;
//   response?: { status?: number; data?: unknown };
// };

// function readRequestError(error: unknown): RequestError {
//   return error && typeof error === "object" ? (error as RequestError) : {};
// }

// // Promotion Service là dịch vụ tùy chọn. Không chờ vô hạn khi dịch vụ bị gián đoạn.
// const PROMOTION_WAIT_MS = 5000;

// async function withPromotionDeadline<T>(request: Promise<T>): Promise<T> {
//   let timer: ReturnType<typeof setTimeout> | undefined;
//   try {
//     return await Promise.race([
//       request,
//       new Promise<never>((_, reject) => {
//         timer = setTimeout(() => {
//           reject(Object.assign(new Error("Promotion request timeout"), { code: "ETIMEDOUT" }));
//         }, PROMOTION_WAIT_MS);
//       }),
//     ]);
//   } finally {
//     if (timer !== undefined) clearTimeout(timer);
//   }
// }

// function isUncertainRequest(error: unknown): boolean {
//   const value = readRequestError(error);
//   const status = value.response?.status;
//   return !status || status >= 500 || status === 408;
// }

// function getErrorMessage(error: unknown, service: CartServiceName, fallback: string): string {
//   const value = readRequestError(error);
//   const status = value.response?.status;
//   const raw = value.response?.data;
//   const message = typeof raw === "string" ? raw : raw && typeof raw === "object" && "message" in raw ? raw.message : undefined;
//   const clean = (text: unknown): string => {
//     if (typeof text !== "string") return "";
//     const trimmed = text.trim();
//     // Không đưa trang lỗi HTML của NGINX hoặc thông báo kỹ thuật chung lên UI.
//     return /<\/?[a-z!][^>]*>|network error|failed to fetch|load failed|request failed with status code|bad gateway|gateway time.?out|service unavailable|internal server error|econnrefused|econnreset|enotfound|^timeout/i.test(trimmed) ? "" : trimmed;
//   };
//   const backendMessage = Array.isArray(message) ? message.map(clean).filter(Boolean).join("\n") : clean(message);
//   const timeout = value.code === "ECONNABORTED" || value.code === "ETIMEDOUT" || status === 408 || status === 504;

//   if (typeof navigator !== "undefined" && navigator.onLine === false && !status) {
//     return `${fallback} Thiết bị đang mất kết nối mạng. Vui lòng kiểm tra Internet và thử lại.`;
//   }
//   if (timeout) return `${fallback} Yêu cầu tới ${service} quá thời gian phản hồi. Vui lòng thử lại sau.`;
//   if (!status && (value.code === "ERR_NETWORK" || value.request || /network error|failed to fetch|econnrefused|econnreset|load failed/i.test(String(value.message ?? "")))) {
//     return `${fallback} Không thể kết nối tới ${service}. Dịch vụ hoặc API Gateway có thể đang tạm gián đoạn. Vui lòng thử lại sau.`;
//   }
//   if (status === 502 || status === 503) return `${fallback} ${service} hoặc dịch vụ phụ thuộc đang không khả dụng (HTTP ${status}). ${backendMessage ? backendMessage + " " : ""}Vui lòng thử lại sau.`;
//   if (status === 401) return `${fallback} Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.`;
//   if (status === 403) return `${fallback} Bạn không có quyền thực hiện thao tác này.`;
//   if (status === 429) return `${fallback} Có quá nhiều yêu cầu tới ${service}. Vui lòng thử lại sau ít phút.`;
//   if (status && status >= 500) return `${fallback} ${service} gặp lỗi khi xử lý yêu cầu (HTTP ${status}). ${backendMessage ? backendMessage + " " : ""}Vui lòng thử lại sau.`;
//   if (backendMessage) return backendMessage;
//   if (status === 404) return `${fallback} Không tìm thấy dữ liệu hoặc API của ${service}.`;
//   if (status === 409) return `${fallback} Dữ liệu đã thay đổi hoặc có xung đột. Vui lòng kiểm tra lại.`;
//   if (status && status >= 400) return `${fallback} Yêu cầu không hợp lệ (HTTP ${status}). Vui lòng kiểm tra thông tin.`;
//   return `${fallback} ${clean(value.message) || "Không nhận được phản hồi hợp lệ. Vui lòng thử lại."}`;
// }

// function ServiceErrorPanel({ title, message, onRetry, retrying = false, warning = false }: {
//   title: string;
//   message: string;
//   onRetry?: () => void;
//   retrying?: boolean;
//   warning?: boolean;
// }) {
//   return (
//     <div role="alert" className={`rounded-xl border p-4 ${warning ? "border-amber-200 bg-amber-50/70" : "border-red-100 bg-red-50/70"}`}>
//       <div className="flex items-start gap-3">
//         <div className={`mt-0.5 shrink-0 ${warning ? "text-amber-700" : "text-red-600"}`}>
//           <AlertCircle size={20} strokeWidth={1.8} aria-hidden="true" />
//         </div>
//         <div className="min-w-0 flex-1">
//           <p className="text-sm font-semibold text-slate-800">{title}</p>
//           <p className="mt-1 whitespace-pre-line break-words text-sm leading-relaxed text-slate-600">{message}</p>
//           {onRetry && (
//             <button type="button" onClick={onRetry} disabled={retrying} className="mt-3 inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#14746f] shadow-sm hover:border-teal-300 hover:bg-teal-50 disabled:cursor-not-allowed disabled:opacity-60">
//               <RefreshCw size={14} className={retrying ? "animate-spin" : ""} aria-hidden="true" />
//               {retrying ? "Đang thử lại..." : "Thử lại"}
//             </button>
//           )}
//         </div>
//       </div>
//     </div>
//   );
// }

// export default function CartPage() {
//   const router = useRouter();

//   const [cart, setCart] = useState<Cart | null>(null);
//   const [loading, setLoading] = useState(true);
//   const [error, setError] = useState("");
//   const [loadAttempt, setLoadAttempt] = useState(0);
//   const [cartSyncError, setCartSyncError] = useState("");
//   const [refreshingCart, setRefreshingCart] = useState(false);
//   const [deletingSku, setDeletingSku] = useState<string | null>(null);
//   const [clearing, setClearing] = useState(false);
//   const [updatingSkus, setUpdatingSkus] = useState<Set<string>>(new Set());

//   const [inventoryStocks, setInventoryStocks] = useState<
//     Record<string, InventoryStock>
//   >({});

//   const [directPromotions, setDirectPromotions] = useState<
//     Record<string, DirectPromotion | null>
//   >({});
//   const [promotionLoading, setPromotionLoading] = useState(false);
//   const [promotionError, setPromotionError] = useState("");

//   const [coupons, setCoupons] = useState<Coupon[]>([]);
//   const [couponLoading, setCouponLoading] = useState(false);
//   const [couponError, setCouponError] = useState("");
//   const [isCouponModalOpen, setIsCouponModalOpen] = useState(false);
//   const [selectedCoupon, setSelectedCoupon] = useState<Coupon | null>(null);

//   const [customer, setCustomer] = useState<Customer | null>(null);
//   const [customerLoading, setCustomerLoading] = useState(false);
//   const [customerError, setCustomerError] = useState("");

//   const [branches, setBranches] = useState<Branch[]>([]);
//   const [loadingBranches, setLoadingBranches] = useState(false);
//   const [branchError, setBranchError] = useState("");
//   const [selectedBranch, setSelectedBranch] = useState<Branch | null>(null);
//   const [businessHourBranch, setBusinessHourBranch] =
//     useState<Branch | null>(null);

//   const [isDeliveryModalOpen, setIsDeliveryModalOpen] = useState(false);
//   const [deliveryTab, setDeliveryTab] = useState<"DELIVERY" | "PICKUP">(
//     "DELIVERY",
//   );
//   const [deliveryInfo, setDeliveryInfo] = useState<DeliveryInfo | null>(null);
//   const [receiverPhone, setReceiverPhone] = useState("");
//   const [selectedAddress, setSelectedAddress] =
//     useState<CustomerAddress | null>(null);

//   const [paymentMethod, setPaymentMethod] = useState("COD");
//   const [checkingOut, setCheckingOut] = useState(false);
//   const [notice, setNotice] = useState<CartNotice | null>(null);
//   const [confirmation, setConfirmation] = useState<CartConfirmation | null>(null);
//   const [orderPlaced, setOrderPlaced] = useState(false);
//   const checkoutLock = useRef(false);

//   const showWarning = (message: string) => {
//     setNotice({ kind: "warning", title: "Thông tin chưa đầy đủ", message });
//   };

//   const items = cart?.items ?? [];
//   const cartBusy = checkingOut || orderPlaced || clearing || Boolean(deletingSku) || updatingSkus.size > 0 || refreshingCart;
//   // Không áp dụng dữ liệu ưu đãi cũ khi không xác minh được.
//   const activeCoupon = promotionError || couponError ? null : selectedCoupon;
//   const priceLoading = promotionLoading || Boolean(activeCoupon && couponLoading);

//   const itemPricing = useMemo<Record<string, ItemPricing>>(() => {
//     const result: Record<string, ItemPricing> = {};

//     for (const item of items) {
//       const originalUnitPrice = toNumber(item.price);
//       const originalSubtotal = originalUnitPrice * item.quantity;
//       const promotion = promotionError ? null : (directPromotions[item.sku] ?? null);

//       let discount = 0;
//       let discountedUnitPrice = originalUnitPrice;

//       if (promotion) {
//         if (promotion.discountedPrice != null) {
//           discountedUnitPrice = Math.min(
//             originalUnitPrice,
//             Math.max(0, toNumber(promotion.discountedPrice)),
//           );
//           discount =
//             (originalUnitPrice - discountedUnitPrice) * item.quantity;
//         } else {
//           discount = calculatePromotionDiscount(promotion, originalSubtotal, item.quantity);
//           discountedUnitPrice =
//             item.quantity > 0
//               ? Math.max(0, originalUnitPrice - discount / item.quantity)
//               : originalUnitPrice;
//         }
//       }

//       result[item.sku] = {
//         originalUnitPrice,
//         discountedUnitPrice,
//         originalSubtotal,
//         discountedSubtotal: Math.max(0, originalSubtotal - discount),
//         discount: Math.max(0, discount),
//         promotion,
//       };
//     }

//     return result;
//   }, [items, directPromotions, promotionError]);

//   const subtotal = items.reduce(
//     (sum, item) => sum + (itemPricing[item.sku]?.discountedSubtotal ?? item.price * item.quantity),
//     0,
//   );

//   const directDiscountTotal = items.reduce(
//     (sum, item) => sum + (itemPricing[item.sku]?.discount ?? 0),
//     0,
//   );

//   const calculateCouponDiscount = useCallback(
//     (coupon: Coupon) => {
//       const discountValue = toNumber(coupon.discountValue);
//       const minOrderValue = toNumber(coupon.minOrderValue);

//       if (subtotal < minOrderValue) return 0;

//       if (coupon.discountType === "FIXED_AMOUNT") {
//         return Math.min(discountValue, subtotal);
//       }

//       const discount = subtotal * (discountValue / 100);
//       const maxDiscount =
//         coupon.maxDiscountValue == null
//           ? Number.POSITIVE_INFINITY
//           : toNumber(coupon.maxDiscountValue);

//       return Math.min(discount, maxDiscount, subtotal);
//     },
//     [subtotal],
//   );

//   const couponDiscount = activeCoupon
//     ? calculateCouponDiscount(activeCoupon)
//     : 0;

//   const totalAmount = Math.max(0, subtotal - couponDiscount);

//   const fetchCustomer = useCallback(async () => {
//     try {
//       setCustomerLoading(true);
//       setCustomerError("");

//       const response = await customerCustomerService.getCustomerInformation();

//       // Hỗ trợ response trả trực tiếp customer hoặc bọc trong data/customer
//       const data: Customer =
//         response?.customer ?? response?.data?.customer ?? response?.data ?? response;

//       if (!data || typeof data.customer_full_name !== "string") {
//         throw new Error("Thông tin khách hàng trả về không hợp lệ.");
//       }

//       setCustomer(data);

//       const defaultAddress =
//         data.addresses?.find((address) => address.customer_address_default) ??
//         data.addresses?.[0] ??
//         null;

//       setSelectedAddress(defaultAddress);
//     } catch (err) {
//       setCustomerError(getErrorMessage(err, "Customer Service", "Không thể tải thông tin khách hàng."));
//     } finally {
//       setCustomerLoading(false);
//     }
//   }, []);

//   const fetchDirectPromotions = useCallback(async (cartItems: CartItem[]) => {
//     if (cartItems.length === 0) {
//       setDirectPromotions({});
//       setPromotionError("");
//       return;
//     }

//     setPromotionLoading(true);
//     setPromotionError("");

//     try {
//       const results = await withPromotionDeadline(Promise.all(
//         cartItems.map(async (item) => {
//           try {
//             const payload = await customerPromotionService.getDirectDiscount(
//               item.sku,
//             );

//             const promotion =
//               payload?.promotion ??
//               payload?.data?.promotion ??
//               payload?.data ??
//               payload;

//             if (
//               !promotion ||
//               !promotion.discountType ||
//               promotion.discountValue == null
//             ) {
//               return [item.sku, null] as const;
//             }

//             return [
//               item.sku,
//               {
//                 ...promotion,
//                 sku: item.sku,
//               } as DirectPromotion,
//             ] as const;
//           } catch (err: any) {
//             // SKU không có khuyến mãi thì bỏ qua, không làm lỗi toàn bộ giỏ hàng.
//             if (readRequestError(err).response?.status === 404) {
//               return [item.sku, null] as const;
//             }

//             throw err;
//           }
//         }),
//       ));

//       setDirectPromotions(Object.fromEntries(results));
//     } catch (err) {
//       // Fallback toàn bộ giỏ sang giá gốc, bỏ coupon đã chọn.
//       // Không sử dụng các mức giảm giá cũ hoặc kết quả chưa đầy đủ.
//       setDirectPromotions({});
//       setSelectedCoupon(null);
//       setCoupons([]);
//       setPromotionError(getErrorMessage(err, "Promotion Service", "Không thể kiểm tra khuyến mãi sản phẩm."));
//     } finally {
//       setPromotionLoading(false);
//     }
//   }, []);

//   const fetchCoupons = useCallback(async () => {
//     try {
//       setCouponLoading(true);
//       setCouponError("");

//       const response = await withPromotionDeadline(customerPromotionService.getAllCoupons());
//       const data: Coupon[] = response?.coupons ?? response?.data ?? response;

//       if (!Array.isArray(data)) throw new Error("Danh sách mã giảm giá trả về không hợp lệ.");
//       setCoupons(data);
//       // Đồng bộ coupon đã chọn với danh sách mới; bỏ mã không còn tồn tại.
//       setSelectedCoupon((previous) => previous
//         ? data.find((coupon) => coupon.couponId === previous.couponId) ?? null
//         : null);
//     } catch (err) {
//       setCoupons([]);
//       setSelectedCoupon(null);
//       setCouponError(getErrorMessage(err, "Promotion Service", "Không thể tải mã giảm giá."));
//     } finally {
//       setCouponLoading(false);
//     }
//   }, []);

//   useEffect(() => {
//     const userId = sessionStorage.getItem("userId");

//     if (!userId) {
//       router.push("/customer/login");
//       return;
//     }

//     let cancelled = false;

//     const loadCart = async () => {
//       try {
//         setLoading(true);
//         setError("");
//         const response = await customerCartService.getCart();
//         const cartData = response?.cart ?? response;
//         if (!cartData || !Array.isArray(cartData.items)) {
//           throw new Error("Dữ liệu giỏ hàng trả về không hợp lệ.");
//         }
//         if (cancelled) return;

//         setCart(cartData);
//         // Lỗi của dịch vụ phụ không ngăn hiển thị giỏ hàng đã tải thành công.
//         void fetchCustomer();
//         void fetchDirectPromotions(cartData.items ?? []);
//       } catch (err) {
//         if (!cancelled) {
//           setError(getErrorMessage(err, "Cart Service", "Không thể tải giỏ hàng."));
//         }
//       } finally {
//         if (!cancelled) setLoading(false);
//       }
//     };

//     void loadCart();

//     return () => {
//       cancelled = true;
//     };
//   }, [router, fetchCustomer, fetchDirectPromotions, loadAttempt]);

//   const fetchBranches = async () => {
//     try {
//       setLoadingBranches(true);
//       setBranchError("");

//       const data = await customerBranchService.getBranchList("ACTIVE");
//       if (!Array.isArray(data)) throw new Error("Danh sách cửa hàng trả về không hợp lệ.");
//       setBranches(data);
//       setSelectedBranch((previous) => previous ? data.find((branch: Branch) => branch.branch_id === previous.branch_id) ?? null : null);
//     } catch (err) {
//       setBranchError(getErrorMessage(err, "Branch Service", "Không thể tải danh sách cửa hàng."));
//     } finally {
//       setLoadingBranches(false);
//     }
//   };

//   const handleOpenDeliveryModal = () => {
//     setIsDeliveryModalOpen(true);
//     if (deliveryTab === "PICKUP" && !loadingBranches && (branches.length === 0 || branchError)) void fetchBranches();
//     if (!customerLoading && (!customer || customerError)) void fetchCustomer();
//   };

//   const handleChangeDeliveryTab = (tab: "DELIVERY" | "PICKUP") => {
//     setDeliveryTab(tab);
//     if (tab === "PICKUP" && !loadingBranches && (branches.length === 0 || branchError)) void fetchBranches();
//   };

//   const handleConfirmDelivery = () => {
//     if (customerLoading || customerError || !customer?.customer_full_name.trim()) {
//       showWarning("Không tìm thấy tên người nhận.");
//       return;
//     }
//     if (!receiverPhone.trim()) {
//       showWarning("Vui lòng nhập số điện thoại.");
//       return;
//     }
//     if (!selectedAddress) {
//       showWarning("Vui lòng chọn địa chỉ nhận hàng.");
//       return;
//     }

//     setDeliveryInfo({
//       type: "DELIVERY",
//       fullName: customer.customer_full_name,
//       phone: receiverPhone.trim(),
//       addressId: selectedAddress.customer_address_id,
//       address: selectedAddress,
//     });
//     setIsDeliveryModalOpen(false);
//   };

//   const handleConfirmPickup = () => {
//     if (customerLoading || customerError || !customer?.customer_full_name.trim()) {
//       showWarning("Không tìm thấy tên người nhận.");
//       return;
//     }
//     if (!receiverPhone.trim()) {
//       showWarning("Vui lòng nhập số điện thoại.");
//       return;
//     }
//     if (loadingBranches || branchError || !selectedBranch) {
//       showWarning("Vui lòng chọn cửa hàng nhận hàng.");
//       return;
//     }
//     if (!selectedBranch.address) {
//       showWarning("Cửa hàng chưa có thông tin địa chỉ.");
//       return;
//     }

//     setDeliveryInfo({
//       type: "PICKUP",
//       fullName: customer.customer_full_name,
//       phone: receiverPhone.trim(),
//       branch: selectedBranch,
//     });
//     setIsDeliveryModalOpen(false);
//   };

//   const refreshCart = async () => {
//     if (refreshingCart) return;
//     setRefreshingCart(true);
//     try {
//       const response = await customerCartService.getCart();
//       const cartData = response?.cart ?? response;
//       if (!cartData || !Array.isArray(cartData.items)) throw new Error("Dữ liệu giỏ hàng trả về không hợp lệ.");
//       setCart(cartData);
//       if (!cartData.items.length) setSelectedCoupon(null);
//       await fetchDirectPromotions(cartData.items ?? []);
//       setCartSyncError("");
//       window.dispatchEvent(new Event("cart-updated"));
//     } catch (err) {
//       setCartSyncError(getErrorMessage(err, "Cart Service", "Không thể đồng bộ lại giỏ hàng."));
//     } finally {
//       setRefreshingCart(false);
//     }
//   };

//   // Không tự gửi lại PUT/DELETE: request trước có thể đã được xử lý.
//   const handleCartRequestError = (err: unknown, title: string, fallback: string) => {
//     const message = getErrorMessage(err, "Cart Service", fallback);
//     if (isUncertainRequest(err)) {
//       setCartSyncError(message + "\nDữ liệu giỏ hàng có thể chưa được đồng bộ. Hãy thử tải lại giỏ hàng trước khi tiếp tục.");
//     }
//     setNotice({ kind: "error", title, message: message + (isUncertainRequest(err) ? "\nVui lòng đồng bộ lại giỏ hàng trước khi thực hiện lại thao tác." : "") });
//   };

//   const handleUpdateQuantity = async (
//     sku: string,
//     action: "increase" | "decrease",
//   ) => {
//     if (cartBusy || cartSyncError || promotionLoading) return;
//     try {
//       setUpdatingSkus((previous) => new Set(previous).add(sku));
//       const updatedCart = await customerCartService.updateQuantity({
//         sku,
//         action,
//       });
//       const cartData = updatedCart?.cart ?? updatedCart;
//       if (!cartData || !Array.isArray(cartData.items)) throw new Error("Dữ liệu giỏ hàng trả về không hợp lệ.");
//       setCart(cartData);
//       await fetchDirectPromotions(cartData.items ?? []);
//       window.dispatchEvent(new Event("cart-updated"));
//     } catch (err: any) {
//       handleCartRequestError(err, "Không thể cập nhật số lượng", "Không thể cập nhật số lượng.");
//     } finally {
//       setUpdatingSkus((previous) => {
//         const next = new Set(previous);
//         next.delete(sku);
//         return next;
//       });
//     }
//   };

//   const handleRemoveItem = async (sku: string) => {
//     if (cartBusy || cartSyncError || promotionLoading) return;
//     try {
//       setDeletingSku(sku);
//       const updatedCart = await customerCartService.removeItem(sku);
//       const cartData = updatedCart?.cart ?? updatedCart;
//       if (!cartData || !Array.isArray(cartData.items)) throw new Error("Dữ liệu giỏ hàng trả về không hợp lệ.");
//       setCart(cartData);
//       await fetchDirectPromotions(cartData.items ?? []);
//       window.dispatchEvent(new Event("cart-updated"));
//     } catch (err: any) {
//       handleCartRequestError(err, "Không thể xóa sản phẩm", "Không thể xóa sản phẩm.");
//     } finally {
//       setDeletingSku(null);
//     }
//   };

//   const handleClearCart = async () => {
//     if (cartBusy || cartSyncError || promotionLoading) return;
//     try {
//       setClearing(true);
//       const updatedCart = await customerCartService.clearCart();
//       const cartData = updatedCart?.cart ?? updatedCart;
//       if (!cartData || !Array.isArray(cartData.items)) throw new Error("Dữ liệu giỏ hàng trả về không hợp lệ.");
//       setCart(cartData);
//       setDirectPromotions({});
//       setPromotionError("");
//       setSelectedCoupon(null);
//       window.dispatchEvent(new Event("cart-updated"));
//     } catch (err: any) {
//       handleCartRequestError(err, "Không thể làm trống giỏ hàng", "Không thể làm trống giỏ hàng.");
//     } finally {
//       setClearing(false);
//     }
//   };

//   const handleCheckout = async () => {
//     if (checkoutLock.current || cartBusy || cartSyncError || priceLoading || customerLoading || customerError) return;
//     const userId = sessionStorage.getItem("userId");

//     if (!userId) {
//       router.push("/customer/login");
//       return;
//     }
//     if (!cart || cart.items.length === 0) {
//       showWarning("Giỏ hàng đang trống.");
//       return;
//     }
//     if (!deliveryInfo) {
//       handleOpenDeliveryModal();
//       return;
//     }
//     if (!deliveryInfo.fullName?.trim() || !deliveryInfo.phone?.trim()) {
//       showWarning("Vui lòng cung cấp đầy đủ thông tin người nhận.");
//       return;
//     }

//     let addressLine = "";
//     let ward = "";
//     let province = "";
//     let fulfillmentType: "HOME_DELIVERY" | "STORE_PICKUP";

//     if (deliveryInfo.type === "DELIVERY") {
//       const address = deliveryInfo.address;
//       if (!address) {
//         showWarning("Vui lòng chọn địa chỉ nhận hàng.");
//         return;
//       }

//       fulfillmentType = "HOME_DELIVERY";
//       addressLine = address.customer_address_line;
//       ward = address.customer_address_ward;
//       province = address.customer_address_province;
//     } else {
//       const branch = deliveryInfo.branch;
//       if (!branch?.address) {
//         showWarning("Vui lòng chọn cửa hàng nhận hàng.");
//         return;
//       }

//       fulfillmentType = "STORE_PICKUP";
//       addressLine = branch.address.branch_address_address_line;
//       ward = branch.address.branch_address_ward;
//       province = branch.address.branch_address_province;
//     }

//     const orderItems = cart.items.map((item) => {
//       const pricing = itemPricing[item.sku];
//       return {
//         sku: item.sku,
//         productName: item.productName,
//         imageUrl: item.imageUrl,
//         quantity: item.quantity,
//         price: pricing?.discountedUnitPrice ?? item.price,
//         subtotal: pricing?.discountedSubtotal ?? item.price * item.quantity,

//         // Thông tin khuyến mãi trực tiếp
//         promotionId: pricing?.promotion?.promotionId ?? null,
//         promotionName: pricing?.promotion?.promotionName ?? null,
//         directDiscountAmount: pricing?.discount ?? 0,
//       };
//     });

//     const branchId =
//       deliveryInfo.type === "PICKUP"
//         ? Number(deliveryInfo.branch?.branch_id)
//         : 10; // Kho tổng

//     const orderData = {
//       userId,
//       fulfillmentType,
//       branchId, 
//       recipientName: deliveryInfo.fullName.trim(),
//       recipientPhone: deliveryInfo.phone.trim(),
//       addressLine,
//       ward,
//       province,
//       items: orderItems,
//       subtotal,
//       shippingFee: 0,
      
//       // Coupon áp dụng cho toàn đơn hàng
//       couponId: activeCoupon?.couponId ?? null,
//       couponName: activeCoupon?.couponName ?? null,
//       couponDiscountAmount: couponDiscount,

//       discountAmount: directDiscountTotal + couponDiscount,
//       totalAmount,
//       paymentMethod,
//     };

//     checkoutLock.current = true;
//     try {
//       setCheckingOut(true);

//       await customerOrderService.createOrder(orderData);

//       setOrderPlaced(true);
//       setNotice({
//         kind: "success",
//         title: "Đặt hàng thành công!",
//         message: "Đơn hàng của bạn đã được tạo. Bạn có thể xem chi tiết và theo dõi trạng thái tại trang Đơn hàng.",
//       });
//       window.dispatchEvent(new Event("order-updated"));
//     } catch (err) {
//       const uncertain = isUncertainRequest(err);
//       setNotice({
//         kind: "error",
//         title: uncertain ? "Chưa thể xác nhận đơn hàng" : "Đặt hàng thất bại",
//         message: getErrorMessage(err, "Order Service", "Không thể tạo đơn hàng.") +
//           (uncertain ? "\nVui lòng kiểm tra trang Đơn hàng trước khi thử đặt lại để tránh tạo đơn trùng." : ""),
//       });
//       checkoutLock.current = false;
//     } finally {
//       setCheckingOut(false);
//     }
//   };

//   if (loading) {
//     return (
//       <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 bg-[#f7f9fb] px-4 text-slate-800">
//         <Loader2 size={32} className="animate-spin text-[#16817c]" aria-hidden="true" />
//         <p role="status" className="text-sm font-medium text-slate-600">Đang tải giỏ hàng...</p>
//       </div>
//     );
//   }

//   if (error) {
//     return (
//       <div className="min-h-[60vh] bg-[#f7f9fb] px-4 py-10 text-slate-800 sm:py-16">
//         <div role="alert" className="mx-auto max-w-lg rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm sm:p-9">
//           <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-amber-50 text-amber-700">
//             <ShoppingBag size={30} strokeWidth={1.6} aria-hidden="true" />
//           </div>
//           <h1 className="mt-5 text-xl font-semibold">Không thể tải giỏ hàng</h1>
//           <p className="mt-2 text-sm leading-relaxed text-slate-600">Hiện chưa lấy được dữ liệu giỏ hàng. Điều này không có nghĩa giỏ hàng của bạn đang trống.</p>
//           <div className="mt-5 rounded-xl border border-amber-100 bg-amber-50/70 p-4 text-left">
//             <p className="flex items-center gap-2 text-sm font-semibold text-amber-800"><AlertCircle size={17} aria-hidden="true" /> Chi tiết lỗi · Cart Service</p>
//             <p className="mt-2 whitespace-pre-line break-words text-sm leading-relaxed text-slate-700">{error}</p>
//           </div>
//           <div className="mt-6 flex flex-col gap-3 sm:flex-row">
//             <button type="button" onClick={() => { setLoading(true); setLoadAttempt((previous) => previous + 1); }} className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#16817c] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#116f6a] active:scale-[.98]">
//               <RefreshCw size={16} aria-hidden="true" /> Thử tải lại
//             </button>
//             <Link href="/customer/home" className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-3 text-sm font-medium text-slate-700 transition hover:bg-slate-50">
//               <ArrowLeft size={16} aria-hidden="true" /> Về trang chủ
//             </Link>
//           </div>
//         </div>
//       </div>
//     );
//   }

//   return (
//     <div className="cart-page-v2 min-h-screen bg-[#f7f9fb] py-6 text-slate-800 [color-scheme:light] sm:py-9">
//       <style>{`
//         .cart-page-v2 {
//           --cart-accent: #16817c;
//         }
//         .cart-page-v2 button, .cart-page-v2 a, .cart-page-v2 label {
//           transition: background-color 160ms ease, border-color 160ms ease,
//             color 160ms ease, box-shadow 160ms ease, transform 160ms ease;
//         }
//         .cart-page-v2 button:not(:disabled):active { transform: scale(.98); }
//         .cart-page-v2 button:not(:disabled) { cursor: pointer; }
//         .cart-page-v2 button:focus-visible, .cart-page-v2 a:focus-visible,
//         .cart-page-v2 .cart-product-scroll:focus-visible {
//           outline: 2px solid #16817c;
//           outline-offset: 2px;
//         }
//         .cart-page-v2 .cart-product-scroll {
//           max-height: min(560px, 65vh);
//           overflow-y: auto;
//           overflow-x: hidden;
//           scrollbar-width: thin;
//           scrollbar-color: #b5d6d2 transparent;
//         }
//         .cart-page-v2 .cart-scroll {
//           scrollbar-width: thin;
//           scrollbar-color: #b5d6d2 transparent;
//         }
//         .cart-page-v2 .cart-product-scroll::-webkit-scrollbar,
//         .cart-page-v2 .cart-scroll::-webkit-scrollbar { width: 6px; }
//         .cart-page-v2 .cart-product-scroll::-webkit-scrollbar-thumb,
//         .cart-page-v2 .cart-scroll::-webkit-scrollbar-thumb {
//           background: #b5d6d2;
//           border-radius: 12px;
//         }
//         .cart-page-v2 .cart-product {
//           transition: border-color 180ms ease, box-shadow 180ms ease;
//         }
//         .cart-page-v2 .cart-product-image { transition: transform 240ms ease; }
//         @media (hover: hover) {
//           .cart-page-v2 .cart-product:hover {
//             border-color: #badfd9;
//             box-shadow: 0 3px 14px rgba(22, 129, 124, .06);
//           }
//           .cart-page-v2 .cart-product:hover .cart-product-image { transform: scale(1.045); }
//           .cart-page-v2 .cart-checkout:not(:disabled):hover {
//             box-shadow: 0 5px 16px rgba(22, 129, 124, .18);
//           }
//         }
//         @media (max-width: 639px) {
//           .cart-page-v2 .cart-product-scroll { max-height: min(480px, 60vh); }
//         }
//         @media (min-width: 1024px) and (min-height: 1050px) {
//           .cart-page-v2 .cart-summary { position: sticky; top: 24px; }
//         }
//         @keyframes cartV2Enter {
//           from { opacity: 0; transform: translateY(7px); }
//           to { opacity: 1; transform: translateY(0); }
//         }
//         @keyframes cartV2Fade {
//           from { opacity: 0; }
//           to { opacity: 1; }
//         }
//         @keyframes cartV2Modal {
//           from { opacity: 0; transform: translateY(8px) scale(.98); }
//           to { opacity: 1; transform: translateY(0) scale(1); }
//         }
//         @keyframes cartV2Notice {
//           from { transform: scale(.85); }
//           to { transform: scale(1); }
//         }
//         @media (prefers-reduced-motion: no-preference) {
//           .cart-page-v2 .cart-enter { animation: cartV2Enter 240ms ease-out both; }
//           .cart-page-v2 .cart-overlay { animation: cartV2Fade 160ms ease-out both; }
//           .cart-page-v2 .cart-modal { animation: cartV2Modal 220ms ease-out both; }
//           .cart-page-v2 .cart-notice-icon { animation: cartV2Notice 260ms ease-out both; }
//         }
//         @media (prefers-reduced-motion: reduce) {
//           .cart-page-v2 button, .cart-page-v2 a, .cart-page-v2 label,
//           .cart-page-v2 .cart-product, .cart-page-v2 .cart-product-image {
//             transition: none;
//           }
//           .cart-page-v2 button:not(:disabled):active,
//           .cart-page-v2 .cart-product:hover .cart-product-image { transform: none; }
//         }
//       `}</style>
//       <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
//         <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
//           <Link
//             href="/customer/home"
//             className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 transition hover:text-[#16817c]"
//           >
//             <ArrowLeft size={16} />
//             Tiếp tục mua sắm
//           </Link>

//           {items.length > 0 && (
//             <button
//               type="button"
//               onClick={() => setConfirmation({
//                 title: "Xóa toàn bộ giỏ hàng?",
//                 message: "Tất cả sản phẩm trong giỏ hàng sẽ bị xóa.",
//                 onConfirm: handleClearCart,
//               })}
//               disabled={cartBusy || Boolean(cartSyncError) || promotionLoading}
//               className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
//             >
//               <Trash2 size={16} />
//               {clearing ? "Đang xóa..." : "Xóa tất cả"}
//             </button>
//           )}
//         </div>

//         <div className="cart-enter mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-teal-100 bg-gradient-to-r from-white to-[#eef8f6] px-5 py-5 sm:px-6">
//           <div className="flex min-w-0 items-center gap-4">
//             <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white text-[#16817c] shadow-sm ring-1 ring-teal-100">
//               <ShoppingBag size={24} strokeWidth={1.75} aria-hidden="true" />
//             </div>
//             <div>
//               <h1 className="text-2xl font-semibold tracking-tight text-slate-800">Giỏ hàng của bạn</h1>
//               <p className="mt-1 text-sm text-slate-600">Kiểm tra sản phẩm và thông tin trước khi đặt hàng.</p>
//             </div>
//           </div>
//           <span className="rounded-full border border-teal-100 bg-white px-3 py-1.5 text-sm font-medium text-[#14746f]">
//             {items.length} loại sản phẩm
//           </span>
//         </div>

//         {items.length === 0 ? (
//           <div className="rounded-3xl border border-slate-200 bg-white p-12 text-center shadow-sm">
//             <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-[#e3f5f2] text-[#16817c]">
//               <ShoppingBag size={32} />
//             </div>
//             <h2 className="mt-4 text-lg font-semibold text-slate-800">
//               Giỏ hàng của bạn đang trống
//             </h2>
//             <p className="mt-1 text-sm text-slate-600">
//               Hãy chọn sản phẩm bạn yêu thích nhé!
//             </p>
//             <Link
//               href="/customer/home"
//               className="mt-6 inline-flex rounded-xl bg-[#16817c] px-6 py-3 text-sm font-semibold text-white hover:bg-[#116f6a]"
//             >
//               Khám phá sản phẩm
//             </Link>
//           </div>
//         ) : (
//           <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12 xl:gap-6">
//             <div className="cart-enter min-w-0 rounded-2xl border border-slate-200 bg-white shadow-sm lg:col-span-7 xl:col-span-8">
//               <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-4 sm:px-5">
//                 <div>
//                   <h2 className="text-base font-semibold text-slate-800">Sản phẩm trong giỏ</h2>
//                   <p className="mt-1 text-xs text-slate-600">{items.reduce((sum, item) => sum + item.quantity, 0)} sản phẩm · {items.length} loại</p>
//                 </div>
//                 {items.length > 3 && (
//                   <span className="text-xs font-medium text-[#14746f]">Cuộn để xem thêm ↓</span>
//                 )}
//               </div>
//               {cartSyncError && (
//                 <div className="mx-4 mt-3">
//                   <ServiceErrorPanel title="Giỏ hàng chưa được đồng bộ" message={cartSyncError} onRetry={() => void refreshCart()} retrying={refreshingCart} />
//                 </div>
//               )}

//               <div className="cart-product-scroll space-y-3 px-3 py-3 sm:px-4" role="region" aria-label="Danh sách sản phẩm trong giỏ hàng" tabIndex={0}>
//               {items.map((item) => {
//                 const pricing = itemPricing[item.sku];
//                 const hasPromotion = Boolean(pricing?.promotion);
//                 const isUpdating = updatingSkus.has(item.sku);

//                 return (
//                   <div
//                     key={item.sku}
//                     className="cart-product group flex min-w-0 flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 sm:p-4 xl:flex-row xl:items-center xl:justify-between"
//                   >
//                     <div className="flex min-w-0 flex-1 items-center gap-3">
//                       <Link
//                         href={`/customer/product-detail/${item.variantSlug}`}
//                         className="h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-slate-100 bg-slate-50 p-2 sm:h-24 sm:w-24"
//                       >
//                         <img
//                           src={`/product/${item.imageUrl}`}
//                           alt={item.productName}
//                           className="cart-product-image h-full w-full object-contain"
//                           loading="lazy"
//                           decoding="async"
//                         />
//                       </Link>

//                       <div className="min-w-0 flex-1">
//                         <Link
//                           href={`/customer/product-detail/${item.variantSlug}`}
//                           className="line-clamp-2 break-words text-sm font-semibold leading-relaxed text-slate-800 hover:text-[#16817c]"
//                         >
//                           {item.productName}
//                         </Link>
//                         <p className="mt-1 break-all text-xs text-slate-500">
//                           SKU: <span className="text-slate-600">{item.sku}</span>
//                         </p>

//                         <div className="mt-1 flex flex-wrap items-center gap-2">
//                           {hasPromotion ? (
//                             <>
//                               <span className="text-sm font-semibold text-red-600">
//                                 {formatPrice(pricing.discountedUnitPrice)} ₫
//                               </span>
//                               <span className="text-xs text-slate-600 line-through">
//                                 {formatPrice(pricing.originalUnitPrice)} ₫
//                               </span>
//                               <span className="rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-semibold text-red-600">
//                                 Khuyến mãi
//                               </span>
//                             </>
//                           ) : (
//                             <span className="text-sm font-semibold text-red-600">
//                               {formatPrice(item.price)} ₫
//                             </span>
//                           )}
//                         </div>

//                         {hasPromotion && (
//                           <p className="mt-1 text-xs text-green-700">
//                             {pricing.promotion?.promotionName ||
//                               "Đã áp dụng khuyến mãi trực tiếp"}{" "}
//                             · Tiết kiệm {formatPrice(pricing.discount)} ₫
//                           </p>
//                         )}
//                       </div>
//                     </div>

//                     <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 xl:flex-nowrap xl:gap-3 xl:border-t-0 xl:pt-0">
//                       <div className="flex flex-col items-start gap-1.5">
//                         <div className="flex items-center gap-0.5 rounded-lg border border-slate-200 bg-slate-50/70 p-0.5">
//                           <button
//                             type="button"
//                             onClick={() =>
//                               handleUpdateQuantity(item.sku, "decrease")
//                             }
//                             aria-label={`Giảm số lượng ${item.productName}`}
//                             disabled={cartBusy || Boolean(cartSyncError) || promotionLoading || item.quantity <= 1}
//                             className="flex h-8 w-8 items-center justify-center rounded-md bg-white text-slate-700 transition hover:bg-teal-50 hover:text-teal-700 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
//                           >
//                             <Minus size={16} aria-hidden="true" />
//                           </button>
//                           <span className="min-w-[28px] text-center text-sm font-semibold tabular-nums text-slate-800">
//                             {isUpdating ? <Loader2 size={14} className="mx-auto animate-spin text-[#16817c]" aria-label="Đang cập nhật" /> : item.quantity}
//                           </span>
//                           <button
//                             type="button"
//                             onClick={() =>
//                               handleUpdateQuantity(item.sku, "increase")
//                             }
//                             aria-label={`Tăng số lượng ${item.productName}`}
//                             disabled={
//                               cartBusy || Boolean(cartSyncError) || promotionLoading ||
//                               item.quantity >=
//                                 (inventoryStocks[item.sku]?.quantity ??
//                                   Number.POSITIVE_INFINITY)
//                             }
//                             className="flex h-8 w-8 items-center justify-center rounded-md bg-white text-slate-700 transition hover:bg-teal-50 hover:text-teal-700 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
//                           >
//                             <Plus size={16} aria-hidden="true" />
//                           </button>
//                         </div>

//                         {inventoryStocks[item.sku] && (
//                           <span className="text-xs text-slate-600">
//                             Còn {inventoryStocks[item.sku].quantity} sản phẩm
//                           </span>
//                         )}
//                       </div>

//                       <div className="ml-auto min-w-[90px] text-right">
//                         <p className="mb-0.5 text-[11px] text-slate-500">Thành tiền</p>
//                         {hasPromotion && (
//                           <p className="text-xs text-slate-600 line-through">
//                             {formatPrice(pricing.originalSubtotal)} ₫
//                           </p>
//                         )}
//                         <p className="text-sm font-semibold text-red-600">
//                           {formatPrice(
//                             pricing?.discountedSubtotal ??
//                               item.price * item.quantity,
//                           )}{" "}
//                           ₫
//                         </p>
//                       </div>

//                       <button
//                         type="button"
//                         onClick={() => setConfirmation({
//                           title: "Xóa sản phẩm?",
//                           message: `Bạn có muốn xóa ${item.productName} khỏi giỏ hàng không?`,
//                           onConfirm: () => handleRemoveItem(item.sku),
//                         })}
//                         disabled={cartBusy || Boolean(cartSyncError) || promotionLoading}
//                         className="rounded-xl p-2 text-slate-600 hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
//                         title="Xóa sản phẩm"
//                       >
//                         {deletingSku === item.sku ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : <Trash2 size={18} strokeWidth={1.75} aria-hidden="true" />}
//                       </button>
//                     </div>
//                   </div>
//                 );
//               })}
//               </div>

//               {promotionLoading && (
//                 <p role="status" className="flex items-center gap-2 border-t border-slate-100 px-5 py-3 text-xs text-slate-600">
//                   <Loader2 size={14} className="animate-spin text-[#16817c]" aria-hidden="true" />
//                   Đang kiểm tra khuyến mãi trực tiếp...
//                 </p>
//               )}
//             </div>

//             <aside className="cart-enter cart-summary min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 lg:col-span-5 xl:col-span-4">
//               <div className="flex items-center gap-3">
//                 <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#edf8f5] text-[#16817c]">
//                   <Banknote size={21} strokeWidth={1.75} aria-hidden="true" />
//                 </div>
//                 <div>
//                   <h2 className="text-lg font-semibold text-slate-800">Tóm tắt đơn hàng</h2>
//                   <p className="text-xs text-slate-500">Thông tin thanh toán của bạn</p>
//                 </div>
//               </div>

//               <div className="mt-4 space-y-3 border-b border-slate-200 pb-4 text-sm">
//                 <div className="flex justify-between text-slate-600">
//                   <span>Tạm tính</span>
//                   <span className="font-semibold text-slate-800">
//                     {formatPrice(cart?.totalPrice ?? 0)} ₫
//                   </span>
//                 </div>
//                 {directDiscountTotal > 0 && (
//                   <div className="flex justify-between text-green-700">
//                     <span>Khuyến mãi trực tiếp</span>
//                     <span>-{formatPrice(directDiscountTotal)} ₫</span>
//                   </div>
//                 )}
//                 <div className="flex justify-between text-slate-600">
//                   <span>{directDiscountTotal > 0 ? "Thành tiền sau khuyến mãi" : "Thành tiền"}</span>
//                   <span className="font-semibold text-slate-800">
//                     {formatPrice(subtotal)} ₫
//                   </span>
//                 </div>
//               </div>

//               <div className="mt-4">
//                 <button
//                   type="button"
//                   disabled={cartBusy || promotionLoading || Boolean(promotionError)}
//                   onClick={() => {
//                     if (cartBusy || promotionLoading || promotionError) return;
//                     setIsCouponModalOpen(true);
//                     if (!couponLoading && (coupons.length === 0 || couponError)) void fetchCoupons();
//                   }}
//                   className="flex w-full items-center justify-between rounded-xl border border-dashed border-[#16817c] bg-[#f1faf8] px-4 py-3 text-sm hover:bg-[#e3f5f2] disabled:cursor-not-allowed disabled:opacity-60"
//                 >
//                   <span className="inline-flex items-center gap-2 font-semibold text-[#16817c]">
//                     <Ticket size={18} className="shrink-0" />
//                     {activeCoupon
//                       ? `Coupon #${activeCoupon.couponId}`
//                       : "Áp dụng mã giảm giá"}
//                   </span>
//                   <span className="text-[#16817c]">›</span>
//                 </button>

//                 {(promotionError || couponError) && (
//                   <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 px-0.5 text-xs leading-5 text-amber-700">
//                     <p role="status" className="flex min-w-0 flex-1 items-start gap-1.5">
//                       <AlertCircle size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
//                       <span>Không thể kết nối đến Promotion Service.</span>
//                     </p>
//                     <button
//                       type="button"
//                       disabled={cartBusy || promotionLoading || couponLoading}
//                       onClick={() => {
//                         if (promotionError) void fetchDirectPromotions(items);
//                         else void fetchCoupons();
//                       }}
//                       className="inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-1 font-semibold text-teal-700 hover:bg-teal-50 disabled:cursor-not-allowed disabled:opacity-50"
//                     >
//                       <RefreshCw size={12} className={promotionLoading || couponLoading ? "animate-spin" : ""} aria-hidden="true" />
//                       Thử lại
//                     </button>
//                   </div>
//                 )}

//                 {activeCoupon && (
//                   <button
//                     type="button"
//                     onClick={() => setSelectedCoupon(null)}
//                     className="mt-2 text-xs font-medium text-red-600 hover:underline"
//                   >
//                     Bỏ mã giảm giá
//                   </button>
//                 )}
//               </div>

//               {activeCoupon && (
//                 <div className="mt-4 flex justify-between text-sm">
//                   <span className="text-slate-600">Giảm bằng coupon</span>
//                   <span className="font-semibold text-green-700">
//                     -{formatPrice(couponDiscount)} ₫
//                   </span>
//                 </div>
//               )}

//               <div className="mt-4 rounded-xl border border-teal-100 bg-[#f1faf8] p-4">
//                 <div className="flex flex-wrap items-baseline justify-between gap-1">
//                   <span className="text-sm font-medium text-slate-700">{priceLoading || cartSyncError ? "Tổng tạm tính" : promotionError ? "Tổng cộng (giá gốc)" : "Tổng cộng"}</span>
//                   <span className="text-2xl font-semibold tracking-tight tabular-nums text-red-600">
//                     {formatPrice(totalAmount)} ₫
//                   </span>
//                 </div>
//                 {directDiscountTotal + couponDiscount > 0 && (
//                   <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-green-700">
//                     <CheckCircle2 size={14} aria-hidden="true" />
//                     Bạn tiết kiệm {formatPrice(directDiscountTotal + couponDiscount)} ₫
//                   </p>
//                 )}
//               </div>

//               {customerError && (
//                 <div className="mt-4">
//                   <ServiceErrorPanel title="Chưa tải được thông tin người nhận" message={customerError} onRetry={() => void fetchCustomer()} retrying={customerLoading} />
//                 </div>
//               )}
//               <div className="mt-5">
//                 {deliveryInfo ? (
//                   <div className="rounded-xl border border-[#b9e0da] bg-[#f1faf8] p-4">
//                     <div className="flex items-start justify-between gap-3">
//                       <div className="flex items-center gap-2">
//                         {deliveryInfo.type === "DELIVERY" ? (
//                           <Truck size={18} className="text-[#16817c]" />
//                         ) : (
//                           <Store size={18} className="text-[#16817c]" />
//                         )}
//                         <h3 className="text-sm font-semibold text-slate-800">
//                           Thông tin nhận hàng
//                         </h3>
//                       </div>
//                       <button
//                         type="button"
//                         onClick={handleOpenDeliveryModal}
//                         className="text-xs font-semibold text-[#16817c] hover:underline"
//                       >
//                         Thay đổi
//                       </button>
//                     </div>

//                     <div className="mt-3 space-y-1 text-xs text-slate-600">
//                       <p className="font-semibold text-slate-800">
//                         {deliveryInfo.fullName}
//                       </p>
//                       <p>{deliveryInfo.phone}</p>
//                       {deliveryInfo.type === "DELIVERY" ? (
//                         <p>
//                           {deliveryInfo.address?.customer_address_line},{" "}
//                           {deliveryInfo.address?.customer_address_ward},{" "}
//                           {deliveryInfo.address?.customer_address_province}
//                         </p>
//                       ) : (
//                         <p>
//                           {deliveryInfo.branch?.branch_name} —{" "}
//                           {deliveryInfo.branch?.address?.branch_address_address_line},{" "}
//                           {deliveryInfo.branch?.address?.branch_address_ward},{" "}
//                           {deliveryInfo.branch?.address?.branch_address_province}
//                         </p>
//                       )}
//                     </div>
//                   </div>
//                 ) : (
//                   <button
//                     type="button"
//                     onClick={handleOpenDeliveryModal}
//                     className="w-full rounded-xl border border-dashed border-[#16817c] bg-[#f1faf8] p-4 text-left hover:bg-[#e3f5f2]"
//                   >
//                     <div className="flex items-center gap-3">
//                       <MapPin size={20} className="text-[#16817c]" />
//                       <div>
//                         <p className="text-sm font-semibold text-slate-800">
//                           Cung cấp thông tin nhận hàng
//                         </p>
//                         <p className="mt-0.5 text-xs text-slate-600">
//                           Chọn giao tận nơi hoặc nhận tại cửa hàng
//                         </p>
//                       </div>
//                     </div>
//                   </button>
//                 )}
//               </div>

//               <div className="mt-5 border-t border-slate-200 pt-5">
//                 <h3 className="mb-3 text-sm font-semibold text-slate-800">
//                   Phương thức thanh toán
//                 </h3>
//                 <div className="space-y-2">
//                   {PAYMENT_METHODS.map((method) => {
//                     const Icon = method.icon;
//                     const selected = paymentMethod === method.code;

//                     return (
//                       <label
//                         key={method.code}
//                         className={`flex cursor-pointer items-center justify-between rounded-xl border p-3 ${
//                           selected
//                             ? "border-teal-500 bg-teal-50/60 ring-1 ring-teal-500/20"
//                             : "border-slate-200 bg-white hover:border-teal-400"
//                         }`}
//                       >
//                         <div className="flex items-center gap-3">
//                           <Icon size={20} className={selected ? "shrink-0 text-teal-700" : "shrink-0 text-slate-700"} />
//                           <div>
//                             <p className="text-xs font-semibold text-slate-800">
//                               {method.name}
//                             </p>
//                             <p className="text-[11px] text-slate-600">
//                               {method.description}
//                             </p>
//                           </div>
//                         </div>
//                         <input
//                           type="radio"
//                           name="paymentMethod"
//                           checked={selected}
//                           onChange={() => setPaymentMethod(method.code)}
//                           className="accent-[#16817c]"
//                         />
//                       </label>
//                     );
//                   })}
//                 </div>
//               </div>

//               {(cartSyncError || customerError) && (
//                 <p role="status" className="mt-4 flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-xs leading-relaxed text-amber-800">
//                   <AlertTriangle size={16} className="shrink-0" aria-hidden="true" />
//                   Tạm dừng đặt hàng. Vui lòng thử lại các mục đang lỗi để xác nhận dữ liệu trước khi tiếp tục.
//                 </p>
//               )}
//               <button
//                 type="button"
//                 onClick={handleCheckout}
//                 disabled={cartBusy || Boolean(cartSyncError) || priceLoading || customerLoading || Boolean(customerError) || items.length === 0}
//                 className="cart-checkout mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-[#16817c] py-3.5 text-sm font-semibold text-white hover:bg-[#116f6a] disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
//               >
//                 {checkingOut ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : orderPlaced ? <CheckCircle2 size={18} aria-hidden="true" /> : <ShoppingBag size={18} strokeWidth={1.75} aria-hidden="true" />}
//                 {orderPlaced ? "Đã đặt hàng" : checkingOut ? "Đang đặt hàng..." : "Tiến hành đặt hàng"}
//               </button>
//             </aside>
//           </div>
//         )}
//       </div>

//       {/* Modal thông tin nhận hàng */}
//       {isDeliveryModalOpen && (
//         <div
//           className="cart-overlay fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]"
//           onClick={() => setIsDeliveryModalOpen(false)}
//         >
//           <div
//             role="dialog" aria-modal="true"
//             className="flex max-h-[90vh] max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white text-slate-800 [color-scheme:light] shadow-xl cart-modal"
//             onClick={(event) => event.stopPropagation()}
//           >
//             <div className="flex items-center justify-between border-b border-slate-100 bg-white px-5 py-4 sm:px-6">
//               <div>
//                 <h2 className="text-lg font-semibold text-slate-800">Thông tin nhận hàng</h2>
//                 <p className="mt-1 text-xs text-slate-600">
//                   Vui lòng cung cấp thông tin người nhận
//                 </p>
//               </div>
//               <button
//                 type="button"
//                 onClick={() => setIsDeliveryModalOpen(false)}
//                 className="rounded-lg p-2 text-slate-700 hover:bg-slate-100" aria-label="Đóng"
//               >
//                 <X size={20} />
//               </button>
//             </div>

//             <div className="cart-scroll min-h-0 flex-1 space-y-6 overflow-y-auto p-4 sm:p-6">
//               <section>
//                 <h3 className="font-semibold text-slate-800">1. Thông tin người nhận</h3>
//                 {customerLoading ? (
//                   <p className="mt-3 text-sm text-slate-600">Đang tải...</p>
//                 ) : customerError ? (
//                   <div className="mt-3"><ServiceErrorPanel title="Không thể tải thông tin người nhận" message={customerError} onRetry={() => void fetchCustomer()} retrying={customerLoading} /></div>
//                 ) : (
//                   <div className="mt-4 space-y-3">
//                     <label className="block space-y-1.5 text-sm font-semibold text-slate-800">
//                       <span>Họ và tên người nhận</span>
//                     <input
//                       value={customer?.customer_full_name ?? ""}
//                       readOnly
//                       className="w-full rounded-xl border border-slate-200 bg-slate-100 px-4 py-3 text-sm font-medium text-slate-800"
//                     />
//                     </label>
//                     <label className="block space-y-1.5 text-sm font-semibold text-slate-800">
//                       <span>Số điện thoại người nhận</span>
//                     <input
//                       type="tel"
//                       value={receiverPhone}
//                       onChange={(event) => setReceiverPhone(event.target.value)}
//                       placeholder="Số điện thoại người nhận"
//                       className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-800 placeholder:text-slate-600 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-600/30"
//                     />
//                     </label>
//                   </div>
//                 )}
//               </section>

//               <section>
//                 <h3 className="font-semibold text-slate-800">2. Hình thức nhận hàng</h3>
//                 <div className="mt-4 grid grid-cols-2 rounded-xl bg-slate-100 p-1">
//                   <button
//                     type="button"
//                     onClick={() => handleChangeDeliveryTab("DELIVERY")}
//                     className={`rounded-lg py-3 text-sm font-semibold ${
//                       deliveryTab === "DELIVERY"
//                         ? "bg-white text-[#16817c] shadow-sm"
//                         : "text-slate-600"
//                     }`}
//                   >
//                     <Truck className="mr-2 inline" size={17} />
//                     Giao tận nơi
//                   </button>
//                   <button
//                     type="button"
//                     onClick={() => handleChangeDeliveryTab("PICKUP")}
//                     className={`rounded-lg py-3 text-sm font-semibold ${
//                       deliveryTab === "PICKUP"
//                         ? "bg-white text-[#16817c] shadow-sm"
//                         : "text-slate-600"
//                     }`}
//                   >
//                     <Store className="mr-2 inline" size={17} />
//                     Nhận tại cửa hàng
//                   </button>
//                 </div>

//                 {deliveryTab === "DELIVERY" && (
//                   <div className="mt-4 space-y-3">
//                     {customerLoading || customerError ? (
//                       <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">Cần tải được thông tin khách hàng trước khi chọn địa chỉ.</p>
//                     ) : !customer?.addresses?.length ? (
//                       <p className="rounded-xl border border-dashed p-5 text-sm text-slate-600">
//                         Bạn chưa có địa chỉ. Vui lòng thêm địa chỉ trong trang
//                         thông tin cá nhân.
//                       </p>
//                     ) : (
//                       customer.addresses.map((address) => {
//                         const selected =
//                           selectedAddress?.customer_address_id ===
//                           address.customer_address_id;

//                         return (
//                           <button
//                             type="button"
//                             key={address.customer_address_id}
//                             onClick={() => setSelectedAddress(address)}
//                             className={`w-full rounded-xl border p-4 text-left ${
//                               selected
//                                 ? "border-teal-500 bg-teal-50/60 ring-1 ring-teal-500/20"
//                                 : "border-slate-200 bg-white hover:border-teal-400"
//                             }`}
//                           >
//                             <div className="flex justify-between gap-3">
//                               <span className="text-sm font-semibold text-slate-800">
//                                 {address.customer_address_line}
//                               </span>
//                               {address.customer_address_default && (
//                                 <span className="text-xs text-[#16817c]">
//                                   Mặc định
//                                 </span>
//                               )}
//                             </div>
//                             <p className="mt-1 text-sm text-slate-600">
//                               {address.customer_address_ward},{" "}
//                               {address.customer_address_province}
//                             </p>
//                           </button>
//                         );
//                       })
//                     )}
//                     <button
//                       type="button"
//                       onClick={handleConfirmDelivery}
//                       disabled={customerLoading || Boolean(customerError) || !customer || !selectedAddress || !receiverPhone.trim()}
//                       className="w-full rounded-xl bg-[#16817c] py-3 font-semibold text-white disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
//                     >
//                       Xác nhận thông tin
//                     </button>
//                   </div>
//                 )}

//                 {deliveryTab === "PICKUP" && (
//                   <div className="mt-4 space-y-3">
//                     {loadingBranches ? (
//                       <p className="py-6 text-center text-sm text-slate-600">
//                         Đang tải cửa hàng...
//                       </p>
//                     ) : branchError ? (
//                       <ServiceErrorPanel title="Không thể tải cửa hàng" message={branchError} onRetry={() => void fetchBranches()} retrying={loadingBranches} />
//                     ) : branches.length === 0 ? (
//                       <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">Hiện không có cửa hàng đang hoạt động.</p>
//                     ) : (
//                       branches.map((branch) => {
//                         const selected =
//                           selectedBranch?.branch_id === branch.branch_id;

//                         return (
//                           <div
//                             key={branch.branch_id}
//                             onClick={() => setSelectedBranch(branch)}
//                             className={`cursor-pointer rounded-xl border p-4 ${
//                               selected
//                                 ? "border-teal-500 bg-teal-50/60 ring-1 ring-teal-500/20"
//                                 : "border-slate-200 bg-white hover:border-teal-400"
//                             }`}
//                           >
//                             <div className="flex items-start justify-between gap-3">
//                               <div>
//                                 <p className="font-semibold text-slate-800">{branch.branch_name}</p>
//                                 <p className="mt-1 text-xs text-slate-600">
//                                   {branch.branch_code}
//                                 </p>
//                               </div>
//                               <button
//                                 type="button"
//                                 onClick={(event) => {
//                                   event.stopPropagation();
//                                   setBusinessHourBranch(branch);
//                                 }}
//                                 className="inline-flex items-center gap-1 text-xs font-semibold text-[#16817c]"
//                               >
//                                 <Clock size={14} />
//                                 Giờ hoạt động
//                               </button>
//                             </div>
//                             {branch.address && (
//                               <p className="mt-2 text-sm text-slate-600">
//                                 {branch.address.branch_address_address_line},{" "}
//                                 {branch.address.branch_address_ward},{" "}
//                                 {branch.address.branch_address_province}
//                               </p>
//                             )}
//                             <p className="mt-2 text-xs text-slate-600">
//                               <Phone size={13} className="mr-1 inline" />
//                               {branch.branch_phone}
//                             </p>
//                           </div>
//                         );
//                       })
//                     )}
//                     <button
//                       type="button"
//                       onClick={handleConfirmPickup}
//                       disabled={customerLoading || Boolean(customerError) || !customer || loadingBranches || Boolean(branchError) || !selectedBranch || !receiverPhone.trim()}
//                       className="w-full rounded-xl bg-[#16817c] py-3 font-semibold text-white disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
//                     >
//                       Xác nhận cửa hàng
//                     </button>
//                   </div>
//                 )}
//               </section>
//             </div>
//           </div>
//         </div>
//       )}

//       {/* Modal giờ hoạt động */}
//       {businessHourBranch && (
//         <div
//           className="cart-overlay fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]"
//           onClick={() => setBusinessHourBranch(null)}
//         >
//           <div
//             role="dialog" aria-modal="true"
//             className="flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl bg-white text-slate-800 [color-scheme:light] shadow-xl cart-modal"
//             onClick={(event) => event.stopPropagation()}
//           >
//             <div className="flex items-center justify-between border-b border-slate-100 bg-white px-5 py-4 sm:px-6">
//               <div>
//                 <h2 className="text-lg font-semibold text-slate-800">Giờ hoạt động</h2>
//                 <p className="text-xs text-slate-600">
//                   {businessHourBranch.branch_name}
//                 </p>
//               </div>
//               <button
//                 type="button"
//                 onClick={() => setBusinessHourBranch(null)}
//                 className="rounded-lg p-2 text-slate-700 hover:bg-slate-100" aria-label="Đóng"
//               >
//                 <X size={20} />
//               </button>
//             </div>
//             <div className="cart-scroll min-h-0 space-y-3 overflow-y-auto p-4 sm:p-6">
//               {businessHourBranch.businessHours.map((hour) => (
//                 <div
//                   key={hour.branch_business_hour_id}
//                   className="flex justify-between rounded-lg bg-slate-50 px-4 py-3"
//                 >
//                   <span className="text-sm text-slate-800">
//                     {dayOfWeekLabels[hour.branch_business_hour_day_of_week] ??
//                       hour.branch_business_hour_day_of_week}
//                   </span>
//                   <span className="text-sm font-semibold text-slate-800">
//                     {hour.branch_business_hour_is_closed
//                       ? "Đóng cửa"
//                       : `${hour.branch_business_hour_open_time} - ${hour.branch_business_hour_close_time}`}
//                   </span>
//                 </div>
//               ))}
//             </div>
//           </div>
//         </div>
//       )}

//       {/* Modal coupon */}
//       {isCouponModalOpen && (
//         <div
//           className="cart-overlay fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]"
//           onClick={() => setIsCouponModalOpen(false)}
//         >
//           <div
//             role="dialog" aria-modal="true"
//             className="flex max-h-[90vh] max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white text-slate-800 [color-scheme:light] shadow-xl cart-modal"
//             onClick={(event) => event.stopPropagation()}
//           >
//             <div className="flex items-center justify-between border-b border-slate-100 bg-white px-5 py-4 sm:px-6">
//               <div>
//                 <h2 className="text-lg font-semibold text-slate-800">Chọn mã giảm giá</h2>
//                 <p className="mt-1 text-xs text-slate-600">
//                   Chỉ áp dụng một coupon cho mỗi đơn hàng
//                 </p>
//               </div>
//               <button
//                 type="button"
//                 onClick={() => setIsCouponModalOpen(false)}
//                 className="rounded-lg p-2 text-slate-700 hover:bg-slate-100" aria-label="Đóng"
//               >
//                 <X size={20} />
//               </button>
//             </div>

//             <div className="cart-scroll min-h-0 flex-1 space-y-3 overflow-y-auto p-4 sm:p-6">
//               {promotionError ? (
//                 <p role="status" className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-3 text-sm text-amber-800">
//                   <AlertCircle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
//                   Không thể kết nối đến Promotion Service.
//                 </p>
//               ) : couponLoading ? (
//                 <p className="py-8 text-center text-sm text-slate-600">
//                   Đang tải mã giảm giá...
//                 </p>
//               ) : couponError ? (
//                 <div className="flex flex-wrap items-center gap-2 text-sm text-amber-800">
//                   <AlertCircle size={16} className="shrink-0" aria-hidden="true" />
//                   <p role="status" className="flex-1">Không thể kết nối đến Promotion Service.</p>
//                   <button type="button" disabled={cartBusy || promotionLoading || couponLoading} onClick={() => void fetchCoupons()} className="rounded-md px-2 py-1 text-xs font-semibold text-teal-700 hover:bg-teal-50 disabled:opacity-50">Thử lại</button>
//                 </div>
//               ) : coupons.length === 0 ? (
//                 <p className="py-8 text-center text-sm text-slate-600">
//                   Hiện không có mã giảm giá.
//                 </p>
//               ) : (
//                 coupons.map((coupon) => {
//                   const eligible = subtotal >= toNumber(coupon.minOrderValue);
//                   const discount = calculateCouponDiscount(coupon);
//                   const selected =
//                     activeCoupon?.couponId === coupon.couponId;

//                   return (
//                     <div
//                       key={coupon.couponId}
//                       className={`rounded-xl border p-4 ${
//                         selected
//                           ? "border-teal-500 bg-teal-50/60 ring-1 ring-teal-500/20"
//                           : "border-slate-200 bg-white hover:border-teal-400"
//                       } ${eligible ? "" : "bg-slate-50"}`}
//                     >
//                       <div className="flex items-start justify-between gap-4">
//                         <div>
//                           <p className="font-semibold text-slate-800">
//                             Coupon #{coupon.couponId}
//                           </p>
//                           <p className="mt-1 text-sm font-semibold text-red-600">
//                             {coupon.discountType === "PERCENTAGE"
//                               ? `Giảm ${coupon.discountValue}%`
//                               : `Giảm ${formatPrice(
//                                   toNumber(coupon.discountValue),
//                                 )} ₫`}
//                           </p>
//                           <p className="mt-1 text-xs text-slate-600">
//                             Đơn tối thiểu{" "}
//                             {formatPrice(toNumber(coupon.minOrderValue))} ₫
//                           </p>
//                           {!eligible && (
//                             <p className="mt-1 text-xs text-red-600">
//                               Chưa đủ điều kiện áp dụng
//                             </p>
//                           )}
//                         </div>

//                         <button
//                           type="button"
//                           disabled={!eligible || cartBusy || promotionLoading || Boolean(promotionError || couponError)}
//                           onClick={() => {
//                             if (!eligible || cartBusy || promotionLoading || promotionError || couponError) return;
//                             setSelectedCoupon(coupon);
//                             setIsCouponModalOpen(false);
//                           }}
//                           className="rounded-lg bg-[#16817c] px-4 py-2 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
//                         >
//                           {selected ? "Đã chọn" : "Áp dụng"}
//                         </button>
//                       </div>

//                       {eligible && (
//                         <p className="mt-3 border-t border-slate-200 pt-3 text-xs text-slate-600">
//                           Được giảm{" "}
//                           <span className="font-semibold text-green-700">
//                             {formatPrice(discount)} ₫
//                           </span>
//                         </p>
//                       )}
//                     </div>
//                   );
//                 })
//               )}
//             </div>
//           </div>
//         </div>
//       )}
//       {/* Chặn thao tác trong lúc gửi yêu cầu tạo đơn hàng. */}
//       {checkingOut && (
//         <div className="cart-overlay fixed inset-0 z-[90] flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]" role="status" aria-live="polite">
//           <div className="w-full max-w-sm rounded-2xl bg-white p-7 text-center text-slate-800 shadow-xl cart-modal">
//             <Loader2 size={40} className="mx-auto animate-spin text-teal-700" aria-hidden="true" />
//             <h2 className="mt-4 text-lg font-semibold">Đang xử lý đơn hàng</h2>
//             <p className="mt-2 text-sm text-slate-700">Hệ thống đang kiểm tra và tạo đơn hàng của bạn. Vui lòng không tải lại trang.</p>
//           </div>
//         </div>
//       )}

//       {/* Modal xác nhận xóa sản phẩm / giỏ hàng. */}
//       {confirmation && (
//         <div className="cart-overlay fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]">
//           <div role="alertdialog" aria-modal="true" aria-labelledby="cart-confirm-title" aria-describedby="cart-confirm-message" className="w-full max-w-md rounded-2xl bg-white p-6 text-slate-800 shadow-xl cart-modal">
//             <div className="flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-600">
//               <Trash2 size={24} aria-hidden="true" />
//             </div>
//             <h2 id="cart-confirm-title" className="mt-4 text-lg font-semibold">{confirmation.title}</h2>
//             <p id="cart-confirm-message" className="mt-2 break-words text-sm leading-relaxed text-slate-700">{confirmation.message}</p>
//             <div className="mt-6 grid grid-cols-2 gap-3">
//               <button type="button" autoFocus onClick={() => setConfirmation(null)} className="rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-teal-700">Hủy</button>
//               <button type="button" onClick={() => {
//                 const action = confirmation.onConfirm;
//                 setConfirmation(null);
//                 void action();
//               }} className="rounded-xl bg-red-600 px-4 py-3 text-sm font-semibold text-white hover:bg-red-700 focus-visible:ring-2 focus-visible:ring-red-700">Xác nhận xóa</button>
//             </div>
//           </div>
//         </div>
//       )}

//       {/* Thông báo từ Backend và các cảnh báo nghiệp vụ trên giao diện. */}
//       {notice && (
//         <div className="cart-overlay fixed inset-0 z-[110] flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]">
//           <div role="alertdialog" aria-modal="true" aria-labelledby="cart-notice-title" aria-describedby="cart-notice-message" className="w-full max-w-md rounded-2xl bg-white p-6 text-center text-slate-800 shadow-xl cart-modal">
//             <div className={`cart-notice-icon mx-auto flex h-16 w-16 items-center justify-center rounded-full ${
//               notice.kind === "success" ? "bg-emerald-50 text-emerald-700" : notice.kind === "error" ? "bg-red-50 text-red-600" : "bg-amber-50 text-amber-800"
//             }`}>
//               {notice.kind === "success" ? <CheckCircle2 size={36} aria-hidden="true" /> : notice.kind === "error" ? <AlertCircle size={36} aria-hidden="true" /> : <AlertTriangle size={36} aria-hidden="true" />}
//             </div>
//             <h2 id="cart-notice-title" className="mt-4 text-xl font-semibold">{notice.title}</h2>
//             <p id="cart-notice-message" className="mt-3 max-h-[40vh] overflow-y-auto whitespace-pre-line break-words text-sm leading-relaxed text-slate-700">{notice.message}</p>
//             {notice.kind === "success" ? (
//               <button type="button" autoFocus onClick={() => router.push("/customer/order")} className="mt-6 w-full rounded-xl bg-[#16817c] px-4 py-3 text-sm font-semibold text-white hover:bg-[#116f6a] focus-visible:ring-2 focus-visible:ring-teal-700">Xem đơn hàng</button>
//             ) : (
//               <div className="mt-6 flex flex-col gap-2">
//                 <button type="button" autoFocus onClick={() => setNotice(null)} className="w-full rounded-xl bg-[#16817c] px-4 py-3 text-sm font-semibold text-white hover:bg-[#116f6a] focus-visible:ring-2 focus-visible:ring-teal-700">Đã hiểu</button>
//                 {notice.title === "Chưa thể xác nhận đơn hàng" && (
//                   <Link href="/customer/order" className="rounded-xl border border-slate-300 px-4 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-100">Kiểm tra đơn hàng</Link>
//                 )}
//               </div>
//             )}
//           </div>
//         </div>
//       )}
//     </div>
//   );
// }

"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { customerCustomerService } from "@/lib/axios/services/customer-services/customer_service";
import { customerCartService } from "@/lib/axios/services/customer-services/cart_service";
import { customerBranchService } from "@/lib/axios/services/customer-services/branch_service";
import { customerPromotionService } from "@/lib/axios/services/customer-services/promotion_service";
import {
  customerInventoryService,
  type ProductStock,
} from "@/lib/axios/services/customer-services/inventory_service";
import {
  ArrowLeft,
  AlertCircle,
  AlertTriangle,
  RefreshCw,
  CheckCircle2,
  Loader2,
  Minus,
  Plus,
  Ticket,
  Banknote,
  Clock,
  MapPin,
  Phone,
  ShoppingBag,
  Store,
  Trash2,
  Truck,
  Wallet,
  X,
} from "lucide-react";
import { customerOrderService } from "@/lib/axios/services/customer-services/order_service";

type CartItem = {
  productId: string;
  sku: string;
  variantSlug: string;
  productName: string;
  imageUrl: string;
  quantity: number;
  price: number;
};

type Cart = {
  userId: string;
  items: CartItem[];
  totalPrice: number;
};

// Kết quả tồn kho thuộc đúng phiên bản giỏ hàng đã truy vấn.
type StockSnapshot = {
  cart: Cart;
  attempt: number;
  products: Map<string, ProductStock>;
  error: string;
};

const STOCK_BATCH_SIZE = 100;
const STOCK_TIMEOUT_MS = 8000;

type CustomerAddress = {
  customer_address_id: string;
  customer_address_customer_id: string;
  customer_address_line: string;
  customer_address_ward: string;
  customer_address_province: string;
  customer_address_default: boolean;
  customer_address_created_at: string;
  customer_address_updated_at: string;
};

type Customer = {
  customer_id: string;
  customer_user_id: string;
  customer_code: string;
  customer_full_name: string;
  customer_date_of_birth: string;
  customer_gender: string;
  customer_status: string;
  customer_created_at: string;
  customer_updated_at: string;
  addresses: CustomerAddress[];
};

type BranchAddress = {
  branch_address_id: string;
  branch_id: string;
  branch_address_address_line: string;
  branch_address_ward: string;
  branch_address_province: string;
};

type BusinessHour = {
  branch_business_hour_id: string;
  branch_id: string;
  branch_business_hour_day_of_week: string;
  branch_business_hour_open_time: string;
  branch_business_hour_close_time: string;
  branch_business_hour_is_closed: boolean;
};

type Branch = {
  branch_id: string;
  branch_code: string;
  branch_name: string;
  branch_phone: string;
  branch_email: string;
  branch_status: string;
  branch_created_at: string;
  branch_updated_at: string;
  address: BranchAddress | null;
  businessHours: BusinessHour[];
};

type DeliveryInfo = {
  type: "DELIVERY" | "PICKUP";
  fullName?: string;
  phone?: string;
  addressId?: string;
  address?: CustomerAddress;
  branch?: Branch;
};

type Coupon = {
  couponId: number;
  couponName: string;
  discountValue: string;
  minOrderValue: string;
  maxDiscountValue: string | null;
  discountType: "PERCENTAGE" | "FIXED_AMOUNT";
};

type DirectPromotion = {
  sku: string;
  promotionId?: number | string;
  promotionName?: string;
  discountType: "PERCENTAGE" | "FIXED_AMOUNT";
  discountValue: string | number;
  maxDiscountValue?: string | number | null;
  minOrderValue?: string | number | null;
  // Nếu API trả giá sau giảm trực tiếp, có thể dùng trường này.
  discountedPrice?: string | number | null;
};

type ItemPricing = {
  originalUnitPrice: number;
  discountedUnitPrice: number;
  originalSubtotal: number;
  discountedSubtotal: number;
  discount: number;
  promotion: DirectPromotion | null;
};

const PAYMENT_METHODS = [
  {
    code: "COD",
    name: "Thanh toán khi nhận hàng (COD)",
    description: "Thanh toán bằng tiền mặt khi nhận hàng",
    icon: Banknote,
  },
  {
    code: "MOMO",
    name: "Ví điện tử MoMo",
    description: "Thanh toán qua ứng dụng Ví MoMo",
    icon: Wallet,
  },
  {
    code: "VNPAY",
    name: "Ví điện tử VNPAY",
    description: "Thanh toán qua ứng dụng Ví VNPAY",
    icon: Wallet,
  },
];

const dayOfWeekLabels: Record<string, string> = {
  MONDAY: "Thứ 2",
  TUESDAY: "Thứ 3",
  WEDNESDAY: "Thứ 4",
  THURSDAY: "Thứ 5",
  FRIDAY: "Thứ 6",
  SATURDAY: "Thứ 7",
  SUNDAY: "Chủ nhật",
};

const formatPrice = (value: number) =>
  new Intl.NumberFormat("vi-VN").format(Math.max(0, Math.round(value)));

const toNumber = (value: unknown) => {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
};

function calculatePromotionDiscount(
  promotion: DirectPromotion,
  subtotal: number,
  quantity: number,
) {
  const minOrderValue = toNumber(promotion.minOrderValue);

  if (subtotal < minOrderValue) return 0;

  if (promotion.discountType === "FIXED_AMOUNT") {
    return Math.min(
      toNumber(promotion.discountValue) * quantity,
      subtotal,
    );
  }

  const discount =
    subtotal * (toNumber(promotion.discountValue) / 100);

  const maxDiscount =
    promotion.maxDiscountValue == null
      ? Number.POSITIVE_INFINITY
      : toNumber(promotion.maxDiscountValue);

  return Math.min(discount, maxDiscount, subtotal);
}

type CartNotice = {
  kind: "success" | "error" | "warning";
  title: string;
  message: string;
};

type CartConfirmation = {
  title: string;
  message: string;
  onConfirm: () => Promise<void>;
};

// Phân loại lỗi theo API đang gọi, không suy đoán chính xác container nào bị tắt.
type CartServiceName = "Cart Service" | "Customer Service" | "Branch Service" | "Promotion Service" | "Order Service";

type RequestError = {
  code?: string;
  message?: unknown;
  request?: unknown;
  response?: { status?: number; data?: unknown };
};

function readRequestError(error: unknown): RequestError {
  return error && typeof error === "object" ? (error as RequestError) : {};
}

// Promotion Service là dịch vụ tùy chọn. Không chờ vô hạn khi dịch vụ bị gián đoạn.
const PROMOTION_WAIT_MS = 5000;

async function withPromotionDeadline<T>(request: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      request,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(Object.assign(new Error("Promotion request timeout"), { code: "ETIMEDOUT" }));
        }, PROMOTION_WAIT_MS);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

function isUncertainRequest(error: unknown): boolean {
  const value = readRequestError(error);
  const status = value.response?.status;
  return !status || status >= 500 || status === 408;
}

function getErrorMessage(error: unknown, service: CartServiceName, fallback: string): string {
  const value = readRequestError(error);
  const status = value.response?.status;
  const raw = value.response?.data;
  const message = typeof raw === "string" ? raw : raw && typeof raw === "object" && "message" in raw ? raw.message : undefined;
  const clean = (text: unknown): string => {
    if (typeof text !== "string") return "";
    const trimmed = text.trim();
    // Không đưa trang lỗi HTML của NGINX hoặc thông báo kỹ thuật chung lên UI.
    return /<\/?[a-z!][^>]*>|network error|failed to fetch|load failed|request failed with status code|bad gateway|gateway time.?out|service unavailable|internal server error|econnrefused|econnreset|enotfound|^timeout/i.test(trimmed) ? "" : trimmed;
  };
  const backendMessage = Array.isArray(message) ? message.map(clean).filter(Boolean).join("\n") : clean(message);
  const timeout = value.code === "ECONNABORTED" || value.code === "ETIMEDOUT" || status === 408 || status === 504;

  if (typeof navigator !== "undefined" && navigator.onLine === false && !status) {
    return `${fallback} Thiết bị đang mất kết nối mạng. Vui lòng kiểm tra Internet và thử lại.`;
  }
  if (timeout) return `${fallback} Yêu cầu tới ${service} quá thời gian phản hồi. Vui lòng thử lại sau.`;
  if (!status && (value.code === "ERR_NETWORK" || value.request || /network error|failed to fetch|econnrefused|econnreset|load failed/i.test(String(value.message ?? "")))) {
    return `${fallback} Không thể kết nối tới ${service}. Dịch vụ hoặc API Gateway có thể đang tạm gián đoạn. Vui lòng thử lại sau.`;
  }
  if (status === 502 || status === 503) return `${fallback} ${service} hoặc dịch vụ phụ thuộc đang không khả dụng (HTTP ${status}). ${backendMessage ? backendMessage + " " : ""}Vui lòng thử lại sau.`;
  if (status === 401) return `${fallback} Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.`;
  if (status === 403) return `${fallback} Bạn không có quyền thực hiện thao tác này.`;
  if (status === 429) return `${fallback} Có quá nhiều yêu cầu tới ${service}. Vui lòng thử lại sau ít phút.`;
  if (status && status >= 500) return `${fallback} ${service} gặp lỗi khi xử lý yêu cầu (HTTP ${status}). ${backendMessage ? backendMessage + " " : ""}Vui lòng thử lại sau.`;
  if (backendMessage) return backendMessage;
  if (status === 404) return `${fallback} Không tìm thấy dữ liệu hoặc API của ${service}.`;
  if (status === 409) return `${fallback} Dữ liệu đã thay đổi hoặc có xung đột. Vui lòng kiểm tra lại.`;
  if (status && status >= 400) return `${fallback} Yêu cầu không hợp lệ (HTTP ${status}). Vui lòng kiểm tra thông tin.`;
  return `${fallback} ${clean(value.message) || "Không nhận được phản hồi hợp lệ. Vui lòng thử lại."}`;
}

function ServiceErrorPanel({ title, message, onRetry, retrying = false, warning = false }: {
  title: string;
  message: string;
  onRetry?: () => void;
  retrying?: boolean;
  warning?: boolean;
}) {
  return (
    <div role="alert" className={`rounded-xl border p-4 ${warning ? "border-amber-200 bg-amber-50/70" : "border-red-100 bg-red-50/70"}`}>
      <div className="flex items-start gap-3">
        <div className={`mt-0.5 shrink-0 ${warning ? "text-amber-700" : "text-red-600"}`}>
          <AlertCircle size={20} strokeWidth={1.8} aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-slate-800">{title}</p>
          <p className="mt-1 whitespace-pre-line break-words text-sm leading-relaxed text-slate-600">{message}</p>
          {onRetry && (
            <button type="button" onClick={onRetry} disabled={retrying} className="mt-3 inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#14746f] shadow-sm hover:border-teal-300 hover:bg-teal-50 disabled:cursor-not-allowed disabled:opacity-60">
              <RefreshCw size={14} className={retrying ? "animate-spin" : ""} aria-hidden="true" />
              {retrying ? "Đang thử lại..." : "Thử lại"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export default function CartPage() {
  const router = useRouter();

  const [cart, setCart] = useState<Cart | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [cartSyncError, setCartSyncError] = useState("");
  const [refreshingCart, setRefreshingCart] = useState(false);
  const [deletingSku, setDeletingSku] = useState<string | null>(null);
  const [clearing, setClearing] = useState(false);
  const [updatingSkus, setUpdatingSkus] = useState<Set<string>>(new Set());

  const [stockSnapshot, setStockSnapshot] = useState<StockSnapshot | null>(null);
  const [stockAttempt, setStockAttempt] = useState(0);

  const [directPromotions, setDirectPromotions] = useState<
    Record<string, DirectPromotion | null>
  >({});
  const [promotionLoading, setPromotionLoading] = useState(false);
  const [promotionError, setPromotionError] = useState("");

  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [couponLoading, setCouponLoading] = useState(false);
  const [couponError, setCouponError] = useState("");
  const [isCouponModalOpen, setIsCouponModalOpen] = useState(false);
  const [selectedCoupon, setSelectedCoupon] = useState<Coupon | null>(null);

  const [customer, setCustomer] = useState<Customer | null>(null);
  const [customerLoading, setCustomerLoading] = useState(false);
  const [customerError, setCustomerError] = useState("");

  const [branches, setBranches] = useState<Branch[]>([]);
  const [loadingBranches, setLoadingBranches] = useState(false);
  const [branchError, setBranchError] = useState("");
  const [selectedBranch, setSelectedBranch] = useState<Branch | null>(null);
  const [businessHourBranch, setBusinessHourBranch] =
    useState<Branch | null>(null);

  const [isDeliveryModalOpen, setIsDeliveryModalOpen] = useState(false);
  const [deliveryTab, setDeliveryTab] = useState<"DELIVERY" | "PICKUP">(
    "DELIVERY",
  );
  const [deliveryInfo, setDeliveryInfo] = useState<DeliveryInfo | null>(null);
  const [receiverPhone, setReceiverPhone] = useState("");
  const [selectedAddress, setSelectedAddress] =
    useState<CustomerAddress | null>(null);

  const [paymentMethod, setPaymentMethod] = useState("COD");
  const [checkingOut, setCheckingOut] = useState(false);
  const [notice, setNotice] = useState<CartNotice | null>(null);
  const [confirmation, setConfirmation] = useState<CartConfirmation | null>(null);
  const [orderPlaced, setOrderPlaced] = useState(false);
  const checkoutLock = useRef(false);

  const showWarning = (message: string) => {
    setNotice({ kind: "warning", title: "Thông tin chưa đầy đủ", message });
  };

  const items = cart?.items ?? [];

  // Chỉ sử dụng kết quả của giỏ hàng hiện tại; không hiển thị số lượng cũ.
  const currentStock = stockSnapshot?.cart === cart &&
    stockSnapshot.attempt === stockAttempt ? stockSnapshot : null;
  const stockLoading = items.length > 0 && !currentStock;
  const stockError = currentStock?.error ?? "";
  // Đồng nhất với branchId trong payload đặt hàng hiện tại.
  // Chưa chọn hình thức nhận hàng: hiển thị tổng tồn kho toàn hệ thống.
  const stockBranchId = !deliveryInfo ? null :
    deliveryInfo.type === "DELIVERY" ? 10 : Number(deliveryInfo.branch?.branch_id);

  const getStockBranchName = (branchId: number) =>
    branchId === 10 ? "Kho tổng" :
      branches.find((branch) => Number(branch.branch_id) === branchId)?.branch_name ??
      `Chi nhánh ${branchId}`;

  const cartBusy = checkingOut || orderPlaced || clearing || Boolean(deletingSku) || updatingSkus.size > 0 || refreshingCart;
  // Không áp dụng dữ liệu ưu đãi cũ khi không xác minh được.
  const activeCoupon = promotionError || couponError ? null : selectedCoupon;
  const priceLoading = promotionLoading || Boolean(activeCoupon && couponLoading);

  const itemPricing = useMemo<Record<string, ItemPricing>>(() => {
    const result: Record<string, ItemPricing> = {};

    for (const item of items) {
      const originalUnitPrice = toNumber(item.price);
      const originalSubtotal = originalUnitPrice * item.quantity;
      const promotion = promotionError ? null : (directPromotions[item.sku] ?? null);

      let discount = 0;
      let discountedUnitPrice = originalUnitPrice;

      if (promotion) {
        if (promotion.discountedPrice != null) {
          discountedUnitPrice = Math.min(
            originalUnitPrice,
            Math.max(0, toNumber(promotion.discountedPrice)),
          );
          discount =
            (originalUnitPrice - discountedUnitPrice) * item.quantity;
        } else {
          discount = calculatePromotionDiscount(promotion, originalSubtotal, item.quantity);
          discountedUnitPrice =
            item.quantity > 0
              ? Math.max(0, originalUnitPrice - discount / item.quantity)
              : originalUnitPrice;
        }
      }

      result[item.sku] = {
        originalUnitPrice,
        discountedUnitPrice,
        originalSubtotal,
        discountedSubtotal: Math.max(0, originalSubtotal - discount),
        discount: Math.max(0, discount),
        promotion,
      };
    }

    return result;
  }, [items, directPromotions, promotionError]);

  const subtotal = items.reduce(
    (sum, item) => sum + (itemPricing[item.sku]?.discountedSubtotal ?? item.price * item.quantity),
    0,
  );

  const directDiscountTotal = items.reduce(
    (sum, item) => sum + (itemPricing[item.sku]?.discount ?? 0),
    0,
  );

  const calculateCouponDiscount = useCallback(
    (coupon: Coupon) => {
      const discountValue = toNumber(coupon.discountValue);
      const minOrderValue = toNumber(coupon.minOrderValue);

      if (subtotal < minOrderValue) return 0;

      if (coupon.discountType === "FIXED_AMOUNT") {
        return Math.min(discountValue, subtotal);
      }

      const discount = subtotal * (discountValue / 100);
      const maxDiscount =
        coupon.maxDiscountValue == null
          ? Number.POSITIVE_INFINITY
          : toNumber(coupon.maxDiscountValue);

      return Math.min(discount, maxDiscount, subtotal);
    },
    [subtotal],
  );

  const couponDiscount = activeCoupon
    ? calculateCouponDiscount(activeCoupon)
    : 0;

  const totalAmount = Math.max(0, subtotal - couponDiscount);

  // ======================================================
  // INVENTORY: tải tồn kho theo danh sách SKU của giỏ hàng.
  // Không thay đổi các API giỏ hàng, khuyến mãi hoặc đặt hàng.
  // ======================================================
  useEffect(() => {
    if (!cart || cart.items.length === 0) {
      setStockSnapshot(null);
      return;
    }

    const controller = new AbortController();
    let cancelled = false;
    const sourceCart = cart;

    const fail = (message: string) => {
      if (!cancelled) {
        setStockSnapshot({
          cart: sourceCart,
          attempt: stockAttempt,
          products: new Map<string, ProductStock>(),
          error: message,
        });
      }
    };

    const timer = setTimeout(() => {
      controller.abort();
      fail("Inventory Service phản hồi quá thời gian.");
    }, STOCK_TIMEOUT_MS);

    const loadStocks = async () => {
      try {
        const skus = [...new Set(sourceCart.items.map((item) => item.sku.trim()).filter(Boolean))];
        const batches: string[][] = [];
        for (let i = 0; i < skus.length; i += STOCK_BATCH_SIZE) {
          batches.push(skus.slice(i, i + STOCK_BATCH_SIZE));
        }

        // Thông thường chỉ gửi 1 request; chia lô nếu vượt giới hạn DTO.
        const responses = await Promise.all(
          batches.map((batch) => customerInventoryService.getStockList(batch, controller.signal)),
        );
        if (cancelled || controller.signal.aborted) return;

        const products = new Map<string, ProductStock>();
        for (const response of responses) {
          if (!Array.isArray(response.products)) {
            throw new Error("Dữ liệu tồn kho không hợp lệ.");
          }
          for (const product of response.products) {
            if (typeof product.sku !== "string" || typeof product.found !== "boolean" ||
                !Number.isInteger(product.total_quantity) || product.total_quantity < 0 ||
                !Array.isArray(product.inventories) || product.inventories.some((stock) =>
                  !Number.isInteger(stock.branch_id) || !Number.isInteger(stock.inventory_id) ||
                  !Number.isInteger(stock.quantity) || stock.quantity < 0)) {
              throw new Error("Dữ liệu tồn kho không hợp lệ.");
            }
            products.set(product.sku, product);
          }
        }
        // Thiếu SKU trong response là lỗi dữ liệu, không được coi là hết hàng.
        if (skus.some((sku) => !products.has(sku))) {
          throw new Error("Danh sách tồn kho chưa đầy đủ.");
        }

        setStockSnapshot({ cart: sourceCart, attempt: stockAttempt, products, error: "" });
      } catch (err) {
        if (cancelled || controller.signal.aborted) return;
        controller.abort();
        const requestError = readRequestError(err);
        fail(requestError.response?.status || requestError.code
          ? "Không thể tải tồn kho từ Inventory Service."
          : "Không thể xác nhận dữ liệu tồn kho.");
      } finally {
        clearTimeout(timer);
      }
    };

    void loadStocks();

    return () => {
      cancelled = true;
      clearTimeout(timer);
      controller.abort();
    };
  }, [cart, stockAttempt]);

  const fetchCustomer = useCallback(async () => {
    try {
      setCustomerLoading(true);
      setCustomerError("");

      const response = await customerCustomerService.getCustomerInformation();

      // Hỗ trợ response trả trực tiếp customer hoặc bọc trong data/customer
      const data: Customer =
        response?.customer ?? response?.data?.customer ?? response?.data ?? response;

      if (!data || typeof data.customer_full_name !== "string") {
        throw new Error("Thông tin khách hàng trả về không hợp lệ.");
      }

      setCustomer(data);

      const defaultAddress =
        data.addresses?.find((address) => address.customer_address_default) ??
        data.addresses?.[0] ??
        null;

      setSelectedAddress(defaultAddress);
    } catch (err) {
      setCustomerError(getErrorMessage(err, "Customer Service", "Không thể tải thông tin khách hàng."));
    } finally {
      setCustomerLoading(false);
    }
  }, []);

  const fetchDirectPromotions = useCallback(async (cartItems: CartItem[]) => {
    if (cartItems.length === 0) {
      setDirectPromotions({});
      setPromotionError("");
      return;
    }

    setPromotionLoading(true);
    setPromotionError("");

    try {
      const results = await withPromotionDeadline(Promise.all(
        cartItems.map(async (item) => {
          try {
            const payload = await customerPromotionService.getDirectDiscount(
              item.sku,
            );

            const promotion =
              payload?.promotion ??
              payload?.data?.promotion ??
              payload?.data ??
              payload;

            if (
              !promotion ||
              !promotion.discountType ||
              promotion.discountValue == null
            ) {
              return [item.sku, null] as const;
            }

            return [
              item.sku,
              {
                ...promotion,
                sku: item.sku,
              } as DirectPromotion,
            ] as const;
          } catch (err: any) {
            // SKU không có khuyến mãi thì bỏ qua, không làm lỗi toàn bộ giỏ hàng.
            if (readRequestError(err).response?.status === 404) {
              return [item.sku, null] as const;
            }

            throw err;
          }
        }),
      ));

      setDirectPromotions(Object.fromEntries(results));
    } catch (err) {
      // Fallback toàn bộ giỏ sang giá gốc, bỏ coupon đã chọn.
      // Không sử dụng các mức giảm giá cũ hoặc kết quả chưa đầy đủ.
      setDirectPromotions({});
      setSelectedCoupon(null);
      setCoupons([]);
      setPromotionError(getErrorMessage(err, "Promotion Service", "Không thể kiểm tra khuyến mãi sản phẩm."));
    } finally {
      setPromotionLoading(false);
    }
  }, []);

  const fetchCoupons = useCallback(async () => {
    try {
      setCouponLoading(true);
      setCouponError("");

      const response = await withPromotionDeadline(customerPromotionService.getAllCoupons());
      const data: Coupon[] = response?.coupons ?? response?.data ?? response;

      if (!Array.isArray(data)) throw new Error("Danh sách mã giảm giá trả về không hợp lệ.");
      setCoupons(data);
      // Đồng bộ coupon đã chọn với danh sách mới; bỏ mã không còn tồn tại.
      setSelectedCoupon((previous) => previous
        ? data.find((coupon) => coupon.couponId === previous.couponId) ?? null
        : null);
    } catch (err) {
      setCoupons([]);
      setSelectedCoupon(null);
      setCouponError(getErrorMessage(err, "Promotion Service", "Không thể tải mã giảm giá."));
    } finally {
      setCouponLoading(false);
    }
  }, []);

  useEffect(() => {
    const userId = sessionStorage.getItem("userId");

    if (!userId) {
      router.push("/customer/login");
      return;
    }

    let cancelled = false;

    const loadCart = async () => {
      try {
        setLoading(true);
        setError("");
        const response = await customerCartService.getCart();
        const cartData = response?.cart ?? response;
        if (!cartData || !Array.isArray(cartData.items)) {
          throw new Error("Dữ liệu giỏ hàng trả về không hợp lệ.");
        }
        if (cancelled) return;

        setCart(cartData);
        // Lỗi của dịch vụ phụ không ngăn hiển thị giỏ hàng đã tải thành công.
        void fetchCustomer();
        void fetchDirectPromotions(cartData.items ?? []);
      } catch (err) {
        if (!cancelled) {
          setError(getErrorMessage(err, "Cart Service", "Không thể tải giỏ hàng."));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void loadCart();

    return () => {
      cancelled = true;
    };
  }, [router, fetchCustomer, fetchDirectPromotions, loadAttempt]);

  const fetchBranches = async () => {
    try {
      setLoadingBranches(true);
      setBranchError("");

      const data = await customerBranchService.getBranchList("ACTIVE");
      if (!Array.isArray(data)) throw new Error("Danh sách cửa hàng trả về không hợp lệ.");
      setBranches(data);
      setSelectedBranch((previous) => previous ? data.find((branch: Branch) => branch.branch_id === previous.branch_id) ?? null : null);
    } catch (err) {
      setBranchError(getErrorMessage(err, "Branch Service", "Không thể tải danh sách cửa hàng."));
    } finally {
      setLoadingBranches(false);
    }
  };

  const handleOpenDeliveryModal = () => {
    setIsDeliveryModalOpen(true);
    if (deliveryTab === "PICKUP" && !loadingBranches && (branches.length === 0 || branchError)) void fetchBranches();
    if (!customerLoading && (!customer || customerError)) void fetchCustomer();
  };

  const handleChangeDeliveryTab = (tab: "DELIVERY" | "PICKUP") => {
    setDeliveryTab(tab);
    if (tab === "PICKUP" && !loadingBranches && (branches.length === 0 || branchError)) void fetchBranches();
  };

  const handleConfirmDelivery = () => {
    if (customerLoading || customerError || !customer?.customer_full_name.trim()) {
      showWarning("Không tìm thấy tên người nhận.");
      return;
    }
    if (!receiverPhone.trim()) {
      showWarning("Vui lòng nhập số điện thoại.");
      return;
    }
    if (!selectedAddress) {
      showWarning("Vui lòng chọn địa chỉ nhận hàng.");
      return;
    }

    setDeliveryInfo({
      type: "DELIVERY",
      fullName: customer.customer_full_name,
      phone: receiverPhone.trim(),
      addressId: selectedAddress.customer_address_id,
      address: selectedAddress,
    });
    setIsDeliveryModalOpen(false);
  };

  const handleConfirmPickup = () => {
    if (customerLoading || customerError || !customer?.customer_full_name.trim()) {
      showWarning("Không tìm thấy tên người nhận.");
      return;
    }
    if (!receiverPhone.trim()) {
      showWarning("Vui lòng nhập số điện thoại.");
      return;
    }
    if (loadingBranches || branchError || !selectedBranch) {
      showWarning("Vui lòng chọn cửa hàng nhận hàng.");
      return;
    }
    if (!selectedBranch.address) {
      showWarning("Cửa hàng chưa có thông tin địa chỉ.");
      return;
    }

    setDeliveryInfo({
      type: "PICKUP",
      fullName: customer.customer_full_name,
      phone: receiverPhone.trim(),
      branch: selectedBranch,
    });
    setIsDeliveryModalOpen(false);
  };

  const refreshCart = async () => {
    if (refreshingCart) return;
    setRefreshingCart(true);
    try {
      const response = await customerCartService.getCart();
      const cartData = response?.cart ?? response;
      if (!cartData || !Array.isArray(cartData.items)) throw new Error("Dữ liệu giỏ hàng trả về không hợp lệ.");
      setCart(cartData);
      if (!cartData.items.length) setSelectedCoupon(null);
      await fetchDirectPromotions(cartData.items ?? []);
      setCartSyncError("");
      window.dispatchEvent(new Event("cart-updated"));
    } catch (err) {
      setCartSyncError(getErrorMessage(err, "Cart Service", "Không thể đồng bộ lại giỏ hàng."));
    } finally {
      setRefreshingCart(false);
    }
  };

  // Không tự gửi lại PUT/DELETE: request trước có thể đã được xử lý.
  const handleCartRequestError = (err: unknown, title: string, fallback: string) => {
    const message = getErrorMessage(err, "Cart Service", fallback);
    if (isUncertainRequest(err)) {
      setCartSyncError(message + "\nDữ liệu giỏ hàng có thể chưa được đồng bộ. Hãy thử tải lại giỏ hàng trước khi tiếp tục.");
    }
    setNotice({ kind: "error", title, message: message + (isUncertainRequest(err) ? "\nVui lòng đồng bộ lại giỏ hàng trước khi thực hiện lại thao tác." : "") });
  };

  const handleUpdateQuantity = async (
    sku: string,
    action: "increase" | "decrease",
  ) => {
    if (cartBusy || cartSyncError || promotionLoading) return;
    try {
      setUpdatingSkus((previous) => new Set(previous).add(sku));
      const updatedCart = await customerCartService.updateQuantity({
        sku,
        action,
      });
      const cartData = updatedCart?.cart ?? updatedCart;
      if (!cartData || !Array.isArray(cartData.items)) throw new Error("Dữ liệu giỏ hàng trả về không hợp lệ.");
      setCart(cartData);
      await fetchDirectPromotions(cartData.items ?? []);
      window.dispatchEvent(new Event("cart-updated"));
    } catch (err: any) {
      handleCartRequestError(err, "Không thể cập nhật số lượng", "Không thể cập nhật số lượng.");
    } finally {
      setUpdatingSkus((previous) => {
        const next = new Set(previous);
        next.delete(sku);
        return next;
      });
    }
  };

  const handleRemoveItem = async (sku: string) => {
    if (cartBusy || cartSyncError || promotionLoading) return;
    try {
      setDeletingSku(sku);
      const updatedCart = await customerCartService.removeItem(sku);
      const cartData = updatedCart?.cart ?? updatedCart;
      if (!cartData || !Array.isArray(cartData.items)) throw new Error("Dữ liệu giỏ hàng trả về không hợp lệ.");
      setCart(cartData);
      await fetchDirectPromotions(cartData.items ?? []);
      window.dispatchEvent(new Event("cart-updated"));
    } catch (err: any) {
      handleCartRequestError(err, "Không thể xóa sản phẩm", "Không thể xóa sản phẩm.");
    } finally {
      setDeletingSku(null);
    }
  };

  const handleClearCart = async () => {
    if (cartBusy || cartSyncError || promotionLoading) return;
    try {
      setClearing(true);
      const updatedCart = await customerCartService.clearCart();
      const cartData = updatedCart?.cart ?? updatedCart;
      if (!cartData || !Array.isArray(cartData.items)) throw new Error("Dữ liệu giỏ hàng trả về không hợp lệ.");
      setCart(cartData);
      setDirectPromotions({});
      setPromotionError("");
      setSelectedCoupon(null);
      window.dispatchEvent(new Event("cart-updated"));
    } catch (err: any) {
      handleCartRequestError(err, "Không thể làm trống giỏ hàng", "Không thể làm trống giỏ hàng.");
    } finally {
      setClearing(false);
    }
  };

  const handleCheckout = async () => {
    if (checkoutLock.current || cartBusy || cartSyncError || priceLoading || customerLoading || customerError) return;
    const userId = sessionStorage.getItem("userId");

    if (!userId) {
      router.push("/customer/login");
      return;
    }
    if (!cart || cart.items.length === 0) {
      showWarning("Giỏ hàng đang trống.");
      return;
    }
    if (!deliveryInfo) {
      handleOpenDeliveryModal();
      return;
    }
    if (!deliveryInfo.fullName?.trim() || !deliveryInfo.phone?.trim()) {
      showWarning("Vui lòng cung cấp đầy đủ thông tin người nhận.");
      return;
    }

    let addressLine = "";
    let ward = "";
    let province = "";
    let fulfillmentType: "HOME_DELIVERY" | "STORE_PICKUP";

    if (deliveryInfo.type === "DELIVERY") {
      const address = deliveryInfo.address;
      if (!address) {
        showWarning("Vui lòng chọn địa chỉ nhận hàng.");
        return;
      }

      fulfillmentType = "HOME_DELIVERY";
      addressLine = address.customer_address_line;
      ward = address.customer_address_ward;
      province = address.customer_address_province;
    } else {
      const branch = deliveryInfo.branch;
      if (!branch?.address) {
        showWarning("Vui lòng chọn cửa hàng nhận hàng.");
        return;
      }

      fulfillmentType = "STORE_PICKUP";
      addressLine = branch.address.branch_address_address_line;
      ward = branch.address.branch_address_ward;
      province = branch.address.branch_address_province;
    }

    const orderItems = cart.items.map((item) => {
      const pricing = itemPricing[item.sku];
      return {
        sku: item.sku,
        productName: item.productName,
        imageUrl: item.imageUrl,
        quantity: item.quantity,
        price: pricing?.discountedUnitPrice ?? item.price,
        subtotal: pricing?.discountedSubtotal ?? item.price * item.quantity,

        // Thông tin khuyến mãi trực tiếp
        promotionId: pricing?.promotion?.promotionId ?? null,
        promotionName: pricing?.promotion?.promotionName ?? null,
        directDiscountAmount: pricing?.discount ?? 0,
      };
    });

    const branchId =
      deliveryInfo.type === "PICKUP"
        ? Number(deliveryInfo.branch?.branch_id)
        : 10; // Kho tổng

    const orderData = {
      userId,
      fulfillmentType,
      branchId, 
      recipientName: deliveryInfo.fullName.trim(),
      recipientPhone: deliveryInfo.phone.trim(),
      addressLine,
      ward,
      province,
      items: orderItems,
      subtotal,
      shippingFee: 0,
      
      // Coupon áp dụng cho toàn đơn hàng
      couponId: activeCoupon?.couponId ?? null,
      couponName: activeCoupon?.couponName ?? null,
      couponDiscountAmount: couponDiscount,

      discountAmount: directDiscountTotal + couponDiscount,
      totalAmount,
      paymentMethod,
    };

    checkoutLock.current = true;
    try {
      setCheckingOut(true);

      await customerOrderService.createOrder(orderData);

      setOrderPlaced(true);
      setNotice({
        kind: "success",
        title: "Đặt hàng thành công!",
        message: "Đơn hàng của bạn đã được tạo. Bạn có thể xem chi tiết và theo dõi trạng thái tại trang Đơn hàng.",
      });
      window.dispatchEvent(new Event("order-updated"));
    } catch (err) {
      const uncertain = isUncertainRequest(err);
      setNotice({
        kind: "error",
        title: uncertain ? "Chưa thể xác nhận đơn hàng" : "Đặt hàng thất bại",
        message: getErrorMessage(err, "Order Service", "Không thể tạo đơn hàng.") +
          (uncertain ? "\nVui lòng kiểm tra trang Đơn hàng trước khi thử đặt lại để tránh tạo đơn trùng." : ""),
      });
      checkoutLock.current = false;
    } finally {
      setCheckingOut(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 bg-[#f7f9fb] px-4 text-slate-800">
        <Loader2 size={32} className="animate-spin text-[#16817c]" aria-hidden="true" />
        <p role="status" className="text-sm font-medium text-slate-600">Đang tải giỏ hàng...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-[60vh] bg-[#f7f9fb] px-4 py-10 text-slate-800 sm:py-16">
        <div role="alert" className="mx-auto max-w-lg rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm sm:p-9">
          <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-amber-50 text-amber-700">
            <ShoppingBag size={30} strokeWidth={1.6} aria-hidden="true" />
          </div>
          <h1 className="mt-5 text-xl font-semibold">Không thể tải giỏ hàng</h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">Hiện chưa lấy được dữ liệu giỏ hàng. Điều này không có nghĩa giỏ hàng của bạn đang trống.</p>
          <div className="mt-5 rounded-xl border border-amber-100 bg-amber-50/70 p-4 text-left">
            <p className="flex items-center gap-2 text-sm font-semibold text-amber-800"><AlertCircle size={17} aria-hidden="true" /> Chi tiết lỗi · Cart Service</p>
            <p className="mt-2 whitespace-pre-line break-words text-sm leading-relaxed text-slate-700">{error}</p>
          </div>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <button type="button" onClick={() => { setLoading(true); setLoadAttempt((previous) => previous + 1); }} className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#16817c] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#116f6a] active:scale-[.98]">
              <RefreshCw size={16} aria-hidden="true" /> Thử tải lại
            </button>
            <Link href="/customer/home" className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-3 text-sm font-medium text-slate-700 transition hover:bg-slate-50">
              <ArrowLeft size={16} aria-hidden="true" /> Về trang chủ
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="cart-page-v2 min-h-screen bg-[#f7f9fb] py-6 text-slate-800 [color-scheme:light] sm:py-9">
      <style>{`
        .cart-page-v2 {
          --cart-accent: #16817c;
        }
        .cart-page-v2 button, .cart-page-v2 a, .cart-page-v2 label {
          transition: background-color 160ms ease, border-color 160ms ease,
            color 160ms ease, box-shadow 160ms ease, transform 160ms ease;
        }
        .cart-page-v2 button:not(:disabled):active { transform: scale(.98); }
        .cart-page-v2 button:not(:disabled) { cursor: pointer; }
        .cart-page-v2 button:focus-visible, .cart-page-v2 a:focus-visible,
        .cart-page-v2 .cart-product-scroll:focus-visible {
          outline: 2px solid #16817c;
          outline-offset: 2px;
        }
        .cart-page-v2 .cart-product-scroll {
          max-height: min(560px, 65vh);
          overflow-y: auto;
          overflow-x: hidden;
          scrollbar-width: thin;
          scrollbar-color: #b5d6d2 transparent;
        }
        .cart-page-v2 .cart-scroll {
          scrollbar-width: thin;
          scrollbar-color: #b5d6d2 transparent;
        }
        .cart-page-v2 .cart-product-scroll::-webkit-scrollbar,
        .cart-page-v2 .cart-scroll::-webkit-scrollbar { width: 6px; }
        .cart-page-v2 .cart-product-scroll::-webkit-scrollbar-thumb,
        .cart-page-v2 .cart-scroll::-webkit-scrollbar-thumb {
          background: #b5d6d2;
          border-radius: 12px;
        }
        .cart-page-v2 .cart-product {
          transition: border-color 180ms ease, box-shadow 180ms ease;
        }
        .cart-page-v2 .cart-product-image { transition: transform 240ms ease; }
        @media (hover: hover) {
          .cart-page-v2 .cart-product:hover {
            border-color: #badfd9;
            box-shadow: 0 3px 14px rgba(22, 129, 124, .06);
          }
          .cart-page-v2 .cart-product:hover .cart-product-image { transform: scale(1.045); }
          .cart-page-v2 .cart-checkout:not(:disabled):hover {
            box-shadow: 0 5px 16px rgba(22, 129, 124, .18);
          }
        }
        @media (max-width: 639px) {
          .cart-page-v2 .cart-product-scroll { max-height: min(480px, 60vh); }
        }
        @media (min-width: 1024px) and (min-height: 1050px) {
          .cart-page-v2 .cart-summary { position: sticky; top: 24px; }
        }
        @keyframes cartV2Enter {
          from { opacity: 0; transform: translateY(7px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes cartV2Fade {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes cartV2Modal {
          from { opacity: 0; transform: translateY(8px) scale(.98); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes cartV2Notice {
          from { transform: scale(.85); }
          to { transform: scale(1); }
        }
        @media (prefers-reduced-motion: no-preference) {
          .cart-page-v2 .cart-enter { animation: cartV2Enter 240ms ease-out both; }
          .cart-page-v2 .cart-overlay { animation: cartV2Fade 160ms ease-out both; }
          .cart-page-v2 .cart-modal { animation: cartV2Modal 220ms ease-out both; }
          .cart-page-v2 .cart-notice-icon { animation: cartV2Notice 260ms ease-out both; }
        }
        @media (prefers-reduced-motion: reduce) {
          .cart-page-v2 button, .cart-page-v2 a, .cart-page-v2 label,
          .cart-page-v2 .cart-product, .cart-page-v2 .cart-product-image {
            transition: none;
          }
          .cart-page-v2 button:not(:disabled):active,
          .cart-page-v2 .cart-product:hover .cart-product-image { transform: none; }
        }
      `}</style>
      <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/customer/home"
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 transition hover:text-[#16817c]"
          >
            <ArrowLeft size={16} />
            Tiếp tục mua sắm
          </Link>

          {items.length > 0 && (
            <button
              type="button"
              onClick={() => setConfirmation({
                title: "Xóa toàn bộ giỏ hàng?",
                message: "Tất cả sản phẩm trong giỏ hàng sẽ bị xóa.",
                onConfirm: handleClearCart,
              })}
              disabled={cartBusy || Boolean(cartSyncError) || promotionLoading}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
            >
              <Trash2 size={16} />
              {clearing ? "Đang xóa..." : "Xóa tất cả"}
            </button>
          )}
        </div>

        <div className="cart-enter mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-teal-100 bg-gradient-to-r from-white to-[#eef8f6] px-5 py-5 sm:px-6">
          <div className="flex min-w-0 items-center gap-4">
            <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white text-[#16817c] shadow-sm ring-1 ring-teal-100">
              <ShoppingBag size={24} strokeWidth={1.75} aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-slate-800">Giỏ hàng của bạn</h1>
              <p className="mt-1 text-sm text-slate-600">Kiểm tra sản phẩm và thông tin trước khi đặt hàng.</p>
            </div>
          </div>
          <span className="rounded-full border border-teal-100 bg-white px-3 py-1.5 text-sm font-medium text-[#14746f]">
            {items.length} loại sản phẩm
          </span>
        </div>

        {items.length === 0 ? (
          <div className="rounded-3xl border border-slate-200 bg-white p-12 text-center shadow-sm">
            <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-[#e3f5f2] text-[#16817c]">
              <ShoppingBag size={32} />
            </div>
            <h2 className="mt-4 text-lg font-semibold text-slate-800">
              Giỏ hàng của bạn đang trống
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Hãy chọn sản phẩm bạn yêu thích nhé!
            </p>
            <Link
              href="/customer/home"
              className="mt-6 inline-flex rounded-xl bg-[#16817c] px-6 py-3 text-sm font-semibold text-white hover:bg-[#116f6a]"
            >
              Khám phá sản phẩm
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12 xl:gap-6">
            <div className="cart-enter min-w-0 rounded-2xl border border-slate-200 bg-white shadow-sm lg:col-span-7 xl:col-span-8">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-4 sm:px-5">
                <div>
                  <h2 className="text-base font-semibold text-slate-800">Sản phẩm trong giỏ</h2>
                  <p className="mt-1 text-xs text-slate-600">{items.reduce((sum, item) => sum + item.quantity, 0)} sản phẩm · {items.length} loại</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {items.length > 3 && (
                    <span className="text-xs font-medium text-[#14746f]">Cuộn để xem thêm ↓</span>
                  )}
                  <button
                    type="button"
                    onClick={() => setStockAttempt((previous) => previous + 1)}
                    disabled={stockLoading || cartBusy}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-[#14746f] hover:border-teal-200 hover:bg-teal-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <RefreshCw size={13} className={stockLoading ? "animate-spin" : ""} aria-hidden="true" />
                    {stockLoading ? "Đang kiểm tra" : "Cập nhật tồn kho"}
                  </button>
                </div>
              </div>
              {cartSyncError && (
                <div className="mx-4 mt-3">
                  <ServiceErrorPanel title="Giỏ hàng chưa được đồng bộ" message={cartSyncError} onRetry={() => void refreshCart()} retrying={refreshingCart} />
                </div>
              )}

              {stockError && (
                <div role="status" className="mx-4 mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-100 bg-amber-50/70 px-3 py-2 text-xs text-amber-800">
                  <span className="inline-flex items-center gap-1.5">
                    <AlertCircle size={15} className="shrink-0" aria-hidden="true" />
                    {stockError}
                  </span>
                  <button type="button" onClick={() => setStockAttempt((previous) => previous + 1)} disabled={cartBusy} className="font-semibold text-teal-700 hover:underline disabled:opacity-50">Thử lại</button>
                </div>
              )}

              <div className="cart-product-scroll space-y-3 px-3 py-3 sm:px-4" role="region" aria-label="Danh sách sản phẩm trong giỏ hàng" tabIndex={0}>
              {items.map((item) => {
                const pricing = itemPricing[item.sku];
                const hasPromotion = Boolean(pricing?.promotion);
                const isUpdating = updatingSkus.has(item.sku);
                const stock = currentStock?.products.get(item.sku.trim());
                const availableQuantity = !stock ? undefined : !stock.found ? 0 :
                  stockBranchId === null ? stock.total_quantity :
                    stock.inventories.find((inventory) => inventory.branch_id === stockBranchId)?.quantity ?? 0;
                const insufficientStock = availableQuantity !== undefined && item.quantity > availableQuantity;

                return (
                  <div
                    key={item.sku}
                    className="cart-product group flex min-w-0 flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 sm:p-4 xl:flex-row xl:items-center xl:justify-between"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <Link
                        href={`/customer/product-detail/${item.variantSlug}`}
                        className="h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-slate-100 bg-slate-50 p-2 sm:h-24 sm:w-24"
                      >
                        <img
                          src={`/product/${item.imageUrl}`}
                          alt={item.productName}
                          className="cart-product-image h-full w-full object-contain"
                          loading="lazy"
                          decoding="async"
                        />
                      </Link>

                      <div className="min-w-0 flex-1">
                        <Link
                          href={`/customer/product-detail/${item.variantSlug}`}
                          className="line-clamp-2 break-words text-sm font-semibold leading-relaxed text-slate-800 hover:text-[#16817c]"
                        >
                          {item.productName}
                        </Link>
                        <p className="mt-1 break-all text-xs text-slate-500">
                          SKU: <span className="text-slate-600">{item.sku}</span>
                        </p>

                        <div className="mt-1 flex flex-wrap items-center gap-2">
                          {hasPromotion ? (
                            <>
                              <span className="text-sm font-semibold text-red-600">
                                {formatPrice(pricing.discountedUnitPrice)} ₫
                              </span>
                              <span className="text-xs text-slate-600 line-through">
                                {formatPrice(pricing.originalUnitPrice)} ₫
                              </span>
                              <span className="rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-semibold text-red-600">
                                Khuyến mãi
                              </span>
                            </>
                          ) : (
                            <span className="text-sm font-semibold text-red-600">
                              {formatPrice(item.price)} ₫
                            </span>
                          )}
                        </div>

                        {hasPromotion && (
                          <p className="mt-1 text-xs text-green-700">
                            {pricing.promotion?.promotionName ||
                              "Đã áp dụng khuyến mãi trực tiếp"}{" "}
                            · Tiết kiệm {formatPrice(pricing.discount)} ₫
                          </p>
                        )}

                        {/* Số lượng tồn kho lấy từ Inventory Service, không dùng số lượng trong giỏ. */}
                        <div className="mt-2 space-y-1 text-xs" aria-live="polite">
                          {stockLoading ? (
                            <span className="inline-flex items-center gap-1.5 text-slate-500">
                              <Loader2 size={13} className="animate-spin text-[#16817c]" aria-hidden="true" />
                              Đang kiểm tra tồn kho...
                            </span>
                          ) : stockError || !stock ? (
                            <span className="text-amber-700">Chưa xác nhận tồn kho</span>
                          ) : !stock.found ? (
                            <span className="text-red-600">Không tìm thấy SKU trong kho</span>
                          ) : (
                            <>
                              <div className={`inline-flex flex-wrap items-center gap-1.5 rounded-md px-2 py-1 font-medium ${
                                availableQuantity === 0 ? "bg-red-50 text-red-700" :
                                  insufficientStock ? "bg-amber-50 text-amber-800" : "bg-teal-50 text-teal-700"
                              }`}>
                                <Store size={13} className="shrink-0" aria-hidden="true" />
                                <span>{stockBranchId === null ? "Toàn hệ thống" : getStockBranchName(stockBranchId)}: {availableQuantity === 0 ? "Hết hàng (0)" : `Còn ${availableQuantity} sản phẩm`}</span>
                              </div>
                              {stockBranchId !== null && (
                                <p className="text-slate-500">Tổng tồn kho: {stock.total_quantity} sản phẩm</p>
                              )}
                              {stock.inventories.length > 0 && (
                                <details className="max-w-xs text-slate-600">
                                  <summary className="w-fit cursor-pointer py-0.5 font-medium text-[#14746f] hover:underline">Tồn kho từng chi nhánh ({stock.inventories.length})</summary>
                                  <div className="cart-scroll mt-1 max-h-36 space-y-1 overflow-y-auto rounded-lg border border-slate-100 bg-slate-50/70 p-2">
                                    {stock.inventories.map((inventory) => (
                                      <div key={inventory.inventory_id} className="flex items-start justify-between gap-3">
                                        <span className="min-w-0 break-words">{getStockBranchName(inventory.branch_id)}</span>
                                        <span className={`shrink-0 font-medium tabular-nums ${inventory.quantity > 0 ? "text-teal-700" : "text-slate-500"}`}>
                                          {inventory.quantity > 0 ? inventory.quantity : "0 · Hết hàng"}
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                </details>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 xl:flex-nowrap xl:gap-3 xl:border-t-0 xl:pt-0">
                      <div className="flex flex-col items-start gap-1.5">
                        <div className="flex items-center gap-0.5 rounded-lg border border-slate-200 bg-slate-50/70 p-0.5">
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateQuantity(item.sku, "decrease")
                            }
                            aria-label={`Giảm số lượng ${item.productName}`}
                            disabled={cartBusy || Boolean(cartSyncError) || promotionLoading || item.quantity <= 1}
                            className="flex h-8 w-8 items-center justify-center rounded-md bg-white text-slate-700 transition hover:bg-teal-50 hover:text-teal-700 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
                          >
                            <Minus size={16} aria-hidden="true" />
                          </button>
                          <span className="min-w-[28px] text-center text-sm font-semibold tabular-nums text-slate-800">
                            {isUpdating ? <Loader2 size={14} className="mx-auto animate-spin text-[#16817c]" aria-label="Đang cập nhật" /> : item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateQuantity(item.sku, "increase")
                            }
                            aria-label={`Tăng số lượng ${item.productName}`}
                            disabled={
                              cartBusy || Boolean(cartSyncError) || promotionLoading ||
                              (availableQuantity !== undefined && item.quantity >= availableQuantity)
                            }
                            className="flex h-8 w-8 items-center justify-center rounded-md bg-white text-slate-700 transition hover:bg-teal-50 hover:text-teal-700 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
                          >
                            <Plus size={16} aria-hidden="true" />
                          </button>
                        </div>

                        {insufficientStock && (
                          <span className="max-w-[160px] text-xs leading-relaxed text-amber-700">
                            Số lượng trong giỏ vượt tồn kho.
                          </span>
                        )}
                      </div>

                      <div className="ml-auto min-w-[90px] text-right">
                        <p className="mb-0.5 text-[11px] text-slate-500">Thành tiền</p>
                        {hasPromotion && (
                          <p className="text-xs text-slate-600 line-through">
                            {formatPrice(pricing.originalSubtotal)} ₫
                          </p>
                        )}
                        <p className="text-sm font-semibold text-red-600">
                          {formatPrice(
                            pricing?.discountedSubtotal ??
                              item.price * item.quantity,
                          )}{" "}
                          ₫
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => setConfirmation({
                          title: "Xóa sản phẩm?",
                          message: `Bạn có muốn xóa ${item.productName} khỏi giỏ hàng không?`,
                          onConfirm: () => handleRemoveItem(item.sku),
                        })}
                        disabled={cartBusy || Boolean(cartSyncError) || promotionLoading}
                        className="rounded-xl p-2 text-slate-600 hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
                        title="Xóa sản phẩm"
                      >
                        {deletingSku === item.sku ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : <Trash2 size={18} strokeWidth={1.75} aria-hidden="true" />}
                      </button>
                    </div>
                  </div>
                );
              })}
              </div>

              {promotionLoading && (
                <p role="status" className="flex items-center gap-2 border-t border-slate-100 px-5 py-3 text-xs text-slate-600">
                  <Loader2 size={14} className="animate-spin text-[#16817c]" aria-hidden="true" />
                  Đang kiểm tra khuyến mãi trực tiếp...
                </p>
              )}
            </div>

            <aside className="cart-enter cart-summary min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 lg:col-span-5 xl:col-span-4">
              <div className="flex items-center gap-3">
                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#edf8f5] text-[#16817c]">
                  <Banknote size={21} strokeWidth={1.75} aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-lg font-semibold text-slate-800">Tóm tắt đơn hàng</h2>
                  <p className="text-xs text-slate-500">Thông tin thanh toán của bạn</p>
                </div>
              </div>

              <div className="mt-4 space-y-3 border-b border-slate-200 pb-4 text-sm">
                <div className="flex justify-between text-slate-600">
                  <span>Tạm tính</span>
                  <span className="font-semibold text-slate-800">
                    {formatPrice(cart?.totalPrice ?? 0)} ₫
                  </span>
                </div>
                {directDiscountTotal > 0 && (
                  <div className="flex justify-between text-green-700">
                    <span>Khuyến mãi trực tiếp</span>
                    <span>-{formatPrice(directDiscountTotal)} ₫</span>
                  </div>
                )}
                <div className="flex justify-between text-slate-600">
                  <span>{directDiscountTotal > 0 ? "Thành tiền sau khuyến mãi" : "Thành tiền"}</span>
                  <span className="font-semibold text-slate-800">
                    {formatPrice(subtotal)} ₫
                  </span>
                </div>
              </div>

              <div className="mt-4">
                <button
                  type="button"
                  disabled={cartBusy || promotionLoading || Boolean(promotionError)}
                  onClick={() => {
                    if (cartBusy || promotionLoading || promotionError) return;
                    setIsCouponModalOpen(true);
                    if (!couponLoading && (coupons.length === 0 || couponError)) void fetchCoupons();
                  }}
                  className="flex w-full items-center justify-between rounded-xl border border-dashed border-[#16817c] bg-[#f1faf8] px-4 py-3 text-sm hover:bg-[#e3f5f2] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <span className="inline-flex items-center gap-2 font-semibold text-[#16817c]">
                    <Ticket size={18} className="shrink-0" />
                    {activeCoupon
                      ? `Coupon #${activeCoupon.couponId}`
                      : "Áp dụng mã giảm giá"}
                  </span>
                  <span className="text-[#16817c]">›</span>
                </button>

                {(promotionError || couponError) && (
                  <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 px-0.5 text-xs leading-5 text-amber-700">
                    <p role="status" className="flex min-w-0 flex-1 items-start gap-1.5">
                      <AlertCircle size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
                      <span>Không thể kết nối đến Promotion Service.</span>
                    </p>
                    <button
                      type="button"
                      disabled={cartBusy || promotionLoading || couponLoading}
                      onClick={() => {
                        if (promotionError) void fetchDirectPromotions(items);
                        else void fetchCoupons();
                      }}
                      className="inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-1 font-semibold text-teal-700 hover:bg-teal-50 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <RefreshCw size={12} className={promotionLoading || couponLoading ? "animate-spin" : ""} aria-hidden="true" />
                      Thử lại
                    </button>
                  </div>
                )}

                {activeCoupon && (
                  <button
                    type="button"
                    onClick={() => setSelectedCoupon(null)}
                    className="mt-2 text-xs font-medium text-red-600 hover:underline"
                  >
                    Bỏ mã giảm giá
                  </button>
                )}
              </div>

              {activeCoupon && (
                <div className="mt-4 flex justify-between text-sm">
                  <span className="text-slate-600">Giảm bằng coupon</span>
                  <span className="font-semibold text-green-700">
                    -{formatPrice(couponDiscount)} ₫
                  </span>
                </div>
              )}

              <div className="mt-4 rounded-xl border border-teal-100 bg-[#f1faf8] p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-1">
                  <span className="text-sm font-medium text-slate-700">{priceLoading || cartSyncError ? "Tổng tạm tính" : promotionError ? "Tổng cộng (giá gốc)" : "Tổng cộng"}</span>
                  <span className="text-2xl font-semibold tracking-tight tabular-nums text-red-600">
                    {formatPrice(totalAmount)} ₫
                  </span>
                </div>
                {directDiscountTotal + couponDiscount > 0 && (
                  <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-green-700">
                    <CheckCircle2 size={14} aria-hidden="true" />
                    Bạn tiết kiệm {formatPrice(directDiscountTotal + couponDiscount)} ₫
                  </p>
                )}
              </div>

              {customerError && (
                <div className="mt-4">
                  <ServiceErrorPanel title="Chưa tải được thông tin người nhận" message={customerError} onRetry={() => void fetchCustomer()} retrying={customerLoading} />
                </div>
              )}
              <div className="mt-5">
                {deliveryInfo ? (
                  <div className="rounded-xl border border-[#b9e0da] bg-[#f1faf8] p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2">
                        {deliveryInfo.type === "DELIVERY" ? (
                          <Truck size={18} className="text-[#16817c]" />
                        ) : (
                          <Store size={18} className="text-[#16817c]" />
                        )}
                        <h3 className="text-sm font-semibold text-slate-800">
                          Thông tin nhận hàng
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={handleOpenDeliveryModal}
                        className="text-xs font-semibold text-[#16817c] hover:underline"
                      >
                        Thay đổi
                      </button>
                    </div>

                    <div className="mt-3 space-y-1 text-xs text-slate-600">
                      <p className="font-semibold text-slate-800">
                        {deliveryInfo.fullName}
                      </p>
                      <p>{deliveryInfo.phone}</p>
                      {deliveryInfo.type === "DELIVERY" ? (
                        <p>
                          {deliveryInfo.address?.customer_address_line},{" "}
                          {deliveryInfo.address?.customer_address_ward},{" "}
                          {deliveryInfo.address?.customer_address_province}
                        </p>
                      ) : (
                        <p>
                          {deliveryInfo.branch?.branch_name} —{" "}
                          {deliveryInfo.branch?.address?.branch_address_address_line},{" "}
                          {deliveryInfo.branch?.address?.branch_address_ward},{" "}
                          {deliveryInfo.branch?.address?.branch_address_province}
                        </p>
                      )}
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={handleOpenDeliveryModal}
                    className="w-full rounded-xl border border-dashed border-[#16817c] bg-[#f1faf8] p-4 text-left hover:bg-[#e3f5f2]"
                  >
                    <div className="flex items-center gap-3">
                      <MapPin size={20} className="text-[#16817c]" />
                      <div>
                        <p className="text-sm font-semibold text-slate-800">
                          Cung cấp thông tin nhận hàng
                        </p>
                        <p className="mt-0.5 text-xs text-slate-600">
                          Chọn giao tận nơi hoặc nhận tại cửa hàng
                        </p>
                      </div>
                    </div>
                  </button>
                )}
              </div>

              <div className="mt-5 border-t border-slate-200 pt-5">
                <h3 className="mb-3 text-sm font-semibold text-slate-800">
                  Phương thức thanh toán
                </h3>
                <div className="space-y-2">
                  {PAYMENT_METHODS.map((method) => {
                    const Icon = method.icon;
                    const selected = paymentMethod === method.code;

                    return (
                      <label
                        key={method.code}
                        className={`flex cursor-pointer items-center justify-between rounded-xl border p-3 ${
                          selected
                            ? "border-teal-500 bg-teal-50/60 ring-1 ring-teal-500/20"
                            : "border-slate-200 bg-white hover:border-teal-400"
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <Icon size={20} className={selected ? "shrink-0 text-teal-700" : "shrink-0 text-slate-700"} />
                          <div>
                            <p className="text-xs font-semibold text-slate-800">
                              {method.name}
                            </p>
                            <p className="text-[11px] text-slate-600">
                              {method.description}
                            </p>
                          </div>
                        </div>
                        <input
                          type="radio"
                          name="paymentMethod"
                          checked={selected}
                          onChange={() => setPaymentMethod(method.code)}
                          className="accent-[#16817c]"
                        />
                      </label>
                    );
                  })}
                </div>
              </div>

              {(cartSyncError || customerError) && (
                <p role="status" className="mt-4 flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-xs leading-relaxed text-amber-800">
                  <AlertTriangle size={16} className="shrink-0" aria-hidden="true" />
                  Tạm dừng đặt hàng. Vui lòng thử lại các mục đang lỗi để xác nhận dữ liệu trước khi tiếp tục.
                </p>
              )}
              <button
                type="button"
                onClick={handleCheckout}
                disabled={cartBusy || Boolean(cartSyncError) || priceLoading || customerLoading || Boolean(customerError) || items.length === 0}
                className="cart-checkout mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-[#16817c] py-3.5 text-sm font-semibold text-white hover:bg-[#116f6a] disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
              >
                {checkingOut ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : orderPlaced ? <CheckCircle2 size={18} aria-hidden="true" /> : <ShoppingBag size={18} strokeWidth={1.75} aria-hidden="true" />}
                {orderPlaced ? "Đã đặt hàng" : checkingOut ? "Đang đặt hàng..." : "Tiến hành đặt hàng"}
              </button>
            </aside>
          </div>
        )}
      </div>

      {/* Modal thông tin nhận hàng */}
      {isDeliveryModalOpen && (
        <div
          className="cart-overlay fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]"
          onClick={() => setIsDeliveryModalOpen(false)}
        >
          <div
            role="dialog" aria-modal="true"
            className="flex max-h-[90vh] max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white text-slate-800 [color-scheme:light] shadow-xl cart-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 bg-white px-5 py-4 sm:px-6">
              <div>
                <h2 className="text-lg font-semibold text-slate-800">Thông tin nhận hàng</h2>
                <p className="mt-1 text-xs text-slate-600">
                  Vui lòng cung cấp thông tin người nhận
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsDeliveryModalOpen(false)}
                className="rounded-lg p-2 text-slate-700 hover:bg-slate-100" aria-label="Đóng"
              >
                <X size={20} />
              </button>
            </div>

            <div className="cart-scroll min-h-0 flex-1 space-y-6 overflow-y-auto p-4 sm:p-6">
              <section>
                <h3 className="font-semibold text-slate-800">1. Thông tin người nhận</h3>
                {customerLoading ? (
                  <p className="mt-3 text-sm text-slate-600">Đang tải...</p>
                ) : customerError ? (
                  <div className="mt-3"><ServiceErrorPanel title="Không thể tải thông tin người nhận" message={customerError} onRetry={() => void fetchCustomer()} retrying={customerLoading} /></div>
                ) : (
                  <div className="mt-4 space-y-3">
                    <label className="block space-y-1.5 text-sm font-semibold text-slate-800">
                      <span>Họ và tên người nhận</span>
                    <input
                      value={customer?.customer_full_name ?? ""}
                      readOnly
                      className="w-full rounded-xl border border-slate-200 bg-slate-100 px-4 py-3 text-sm font-medium text-slate-800"
                    />
                    </label>
                    <label className="block space-y-1.5 text-sm font-semibold text-slate-800">
                      <span>Số điện thoại người nhận</span>
                    <input
                      type="tel"
                      value={receiverPhone}
                      onChange={(event) => setReceiverPhone(event.target.value)}
                      placeholder="Số điện thoại người nhận"
                      className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-800 placeholder:text-slate-600 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-600/30"
                    />
                    </label>
                  </div>
                )}
              </section>

              <section>
                <h3 className="font-semibold text-slate-800">2. Hình thức nhận hàng</h3>
                <div className="mt-4 grid grid-cols-2 rounded-xl bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => handleChangeDeliveryTab("DELIVERY")}
                    className={`rounded-lg py-3 text-sm font-semibold ${
                      deliveryTab === "DELIVERY"
                        ? "bg-white text-[#16817c] shadow-sm"
                        : "text-slate-600"
                    }`}
                  >
                    <Truck className="mr-2 inline" size={17} />
                    Giao tận nơi
                  </button>
                  <button
                    type="button"
                    onClick={() => handleChangeDeliveryTab("PICKUP")}
                    className={`rounded-lg py-3 text-sm font-semibold ${
                      deliveryTab === "PICKUP"
                        ? "bg-white text-[#16817c] shadow-sm"
                        : "text-slate-600"
                    }`}
                  >
                    <Store className="mr-2 inline" size={17} />
                    Nhận tại cửa hàng
                  </button>
                </div>

                {deliveryTab === "DELIVERY" && (
                  <div className="mt-4 space-y-3">
                    {customerLoading || customerError ? (
                      <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">Cần tải được thông tin khách hàng trước khi chọn địa chỉ.</p>
                    ) : !customer?.addresses?.length ? (
                      <p className="rounded-xl border border-dashed p-5 text-sm text-slate-600">
                        Bạn chưa có địa chỉ. Vui lòng thêm địa chỉ trong trang
                        thông tin cá nhân.
                      </p>
                    ) : (
                      customer.addresses.map((address) => {
                        const selected =
                          selectedAddress?.customer_address_id ===
                          address.customer_address_id;

                        return (
                          <button
                            type="button"
                            key={address.customer_address_id}
                            onClick={() => setSelectedAddress(address)}
                            className={`w-full rounded-xl border p-4 text-left ${
                              selected
                                ? "border-teal-500 bg-teal-50/60 ring-1 ring-teal-500/20"
                                : "border-slate-200 bg-white hover:border-teal-400"
                            }`}
                          >
                            <div className="flex justify-between gap-3">
                              <span className="text-sm font-semibold text-slate-800">
                                {address.customer_address_line}
                              </span>
                              {address.customer_address_default && (
                                <span className="text-xs text-[#16817c]">
                                  Mặc định
                                </span>
                              )}
                            </div>
                            <p className="mt-1 text-sm text-slate-600">
                              {address.customer_address_ward},{" "}
                              {address.customer_address_province}
                            </p>
                          </button>
                        );
                      })
                    )}
                    <button
                      type="button"
                      onClick={handleConfirmDelivery}
                      disabled={customerLoading || Boolean(customerError) || !customer || !selectedAddress || !receiverPhone.trim()}
                      className="w-full rounded-xl bg-[#16817c] py-3 font-semibold text-white disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
                    >
                      Xác nhận thông tin
                    </button>
                  </div>
                )}

                {deliveryTab === "PICKUP" && (
                  <div className="mt-4 space-y-3">
                    {loadingBranches ? (
                      <p className="py-6 text-center text-sm text-slate-600">
                        Đang tải cửa hàng...
                      </p>
                    ) : branchError ? (
                      <ServiceErrorPanel title="Không thể tải cửa hàng" message={branchError} onRetry={() => void fetchBranches()} retrying={loadingBranches} />
                    ) : branches.length === 0 ? (
                      <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">Hiện không có cửa hàng đang hoạt động.</p>
                    ) : (
                      branches.map((branch) => {
                        const selected =
                          selectedBranch?.branch_id === branch.branch_id;

                        return (
                          <div
                            key={branch.branch_id}
                            onClick={() => setSelectedBranch(branch)}
                            className={`cursor-pointer rounded-xl border p-4 ${
                              selected
                                ? "border-teal-500 bg-teal-50/60 ring-1 ring-teal-500/20"
                                : "border-slate-200 bg-white hover:border-teal-400"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div>
                                <p className="font-semibold text-slate-800">{branch.branch_name}</p>
                                <p className="mt-1 text-xs text-slate-600">
                                  {branch.branch_code}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  setBusinessHourBranch(branch);
                                }}
                                className="inline-flex items-center gap-1 text-xs font-semibold text-[#16817c]"
                              >
                                <Clock size={14} />
                                Giờ hoạt động
                              </button>
                            </div>
                            {branch.address && (
                              <p className="mt-2 text-sm text-slate-600">
                                {branch.address.branch_address_address_line},{" "}
                                {branch.address.branch_address_ward},{" "}
                                {branch.address.branch_address_province}
                              </p>
                            )}
                            <p className="mt-2 text-xs text-slate-600">
                              <Phone size={13} className="mr-1 inline" />
                              {branch.branch_phone}
                            </p>
                          </div>
                        );
                      })
                    )}
                    <button
                      type="button"
                      onClick={handleConfirmPickup}
                      disabled={customerLoading || Boolean(customerError) || !customer || loadingBranches || Boolean(branchError) || !selectedBranch || !receiverPhone.trim()}
                      className="w-full rounded-xl bg-[#16817c] py-3 font-semibold text-white disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
                    >
                      Xác nhận cửa hàng
                    </button>
                  </div>
                )}
              </section>
            </div>
          </div>
        </div>
      )}

      {/* Modal giờ hoạt động */}
      {businessHourBranch && (
        <div
          className="cart-overlay fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]"
          onClick={() => setBusinessHourBranch(null)}
        >
          <div
            role="dialog" aria-modal="true"
            className="flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl bg-white text-slate-800 [color-scheme:light] shadow-xl cart-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 bg-white px-5 py-4 sm:px-6">
              <div>
                <h2 className="text-lg font-semibold text-slate-800">Giờ hoạt động</h2>
                <p className="text-xs text-slate-600">
                  {businessHourBranch.branch_name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBusinessHourBranch(null)}
                className="rounded-lg p-2 text-slate-700 hover:bg-slate-100" aria-label="Đóng"
              >
                <X size={20} />
              </button>
            </div>
            <div className="cart-scroll min-h-0 space-y-3 overflow-y-auto p-4 sm:p-6">
              {businessHourBranch.businessHours.map((hour) => (
                <div
                  key={hour.branch_business_hour_id}
                  className="flex justify-between rounded-lg bg-slate-50 px-4 py-3"
                >
                  <span className="text-sm text-slate-800">
                    {dayOfWeekLabels[hour.branch_business_hour_day_of_week] ??
                      hour.branch_business_hour_day_of_week}
                  </span>
                  <span className="text-sm font-semibold text-slate-800">
                    {hour.branch_business_hour_is_closed
                      ? "Đóng cửa"
                      : `${hour.branch_business_hour_open_time} - ${hour.branch_business_hour_close_time}`}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Modal coupon */}
      {isCouponModalOpen && (
        <div
          className="cart-overlay fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]"
          onClick={() => setIsCouponModalOpen(false)}
        >
          <div
            role="dialog" aria-modal="true"
            className="flex max-h-[90vh] max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white text-slate-800 [color-scheme:light] shadow-xl cart-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 bg-white px-5 py-4 sm:px-6">
              <div>
                <h2 className="text-lg font-semibold text-slate-800">Chọn mã giảm giá</h2>
                <p className="mt-1 text-xs text-slate-600">
                  Chỉ áp dụng một coupon cho mỗi đơn hàng
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsCouponModalOpen(false)}
                className="rounded-lg p-2 text-slate-700 hover:bg-slate-100" aria-label="Đóng"
              >
                <X size={20} />
              </button>
            </div>

            <div className="cart-scroll min-h-0 flex-1 space-y-3 overflow-y-auto p-4 sm:p-6">
              {promotionError ? (
                <p role="status" className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-3 text-sm text-amber-800">
                  <AlertCircle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
                  Không thể kết nối đến Promotion Service.
                </p>
              ) : couponLoading ? (
                <p className="py-8 text-center text-sm text-slate-600">
                  Đang tải mã giảm giá...
                </p>
              ) : couponError ? (
                <div className="flex flex-wrap items-center gap-2 text-sm text-amber-800">
                  <AlertCircle size={16} className="shrink-0" aria-hidden="true" />
                  <p role="status" className="flex-1">Không thể kết nối đến Promotion Service.</p>
                  <button type="button" disabled={cartBusy || promotionLoading || couponLoading} onClick={() => void fetchCoupons()} className="rounded-md px-2 py-1 text-xs font-semibold text-teal-700 hover:bg-teal-50 disabled:opacity-50">Thử lại</button>
                </div>
              ) : coupons.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-600">
                  Hiện không có mã giảm giá.
                </p>
              ) : (
                coupons.map((coupon) => {
                  const eligible = subtotal >= toNumber(coupon.minOrderValue);
                  const discount = calculateCouponDiscount(coupon);
                  const selected =
                    activeCoupon?.couponId === coupon.couponId;

                  return (
                    <div
                      key={coupon.couponId}
                      className={`rounded-xl border p-4 ${
                        selected
                          ? "border-teal-500 bg-teal-50/60 ring-1 ring-teal-500/20"
                          : "border-slate-200 bg-white hover:border-teal-400"
                      } ${eligible ? "" : "bg-slate-50"}`}
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <p className="font-semibold text-slate-800">
                            Coupon #{coupon.couponId}
                          </p>
                          <p className="mt-1 text-sm font-semibold text-red-600">
                            {coupon.discountType === "PERCENTAGE"
                              ? `Giảm ${coupon.discountValue}%`
                              : `Giảm ${formatPrice(
                                  toNumber(coupon.discountValue),
                                )} ₫`}
                          </p>
                          <p className="mt-1 text-xs text-slate-600">
                            Đơn tối thiểu{" "}
                            {formatPrice(toNumber(coupon.minOrderValue))} ₫
                          </p>
                          {!eligible && (
                            <p className="mt-1 text-xs text-red-600">
                              Chưa đủ điều kiện áp dụng
                            </p>
                          )}
                        </div>

                        <button
                          type="button"
                          disabled={!eligible || cartBusy || promotionLoading || Boolean(promotionError || couponError)}
                          onClick={() => {
                            if (!eligible || cartBusy || promotionLoading || promotionError || couponError) return;
                            setSelectedCoupon(coupon);
                            setIsCouponModalOpen(false);
                          }}
                          className="rounded-lg bg-[#16817c] px-4 py-2 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
                        >
                          {selected ? "Đã chọn" : "Áp dụng"}
                        </button>
                      </div>

                      {eligible && (
                        <p className="mt-3 border-t border-slate-200 pt-3 text-xs text-slate-600">
                          Được giảm{" "}
                          <span className="font-semibold text-green-700">
                            {formatPrice(discount)} ₫
                          </span>
                        </p>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
      {/* Chặn thao tác trong lúc gửi yêu cầu tạo đơn hàng. */}
      {checkingOut && (
        <div className="cart-overlay fixed inset-0 z-[90] flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]" role="status" aria-live="polite">
          <div className="w-full max-w-sm rounded-2xl bg-white p-7 text-center text-slate-800 shadow-xl cart-modal">
            <Loader2 size={40} className="mx-auto animate-spin text-teal-700" aria-hidden="true" />
            <h2 className="mt-4 text-lg font-semibold">Đang xử lý đơn hàng</h2>
            <p className="mt-2 text-sm text-slate-700">Hệ thống đang kiểm tra và tạo đơn hàng của bạn. Vui lòng không tải lại trang.</p>
          </div>
        </div>
      )}

      {/* Modal xác nhận xóa sản phẩm / giỏ hàng. */}
      {confirmation && (
        <div className="cart-overlay fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]">
          <div role="alertdialog" aria-modal="true" aria-labelledby="cart-confirm-title" aria-describedby="cart-confirm-message" className="w-full max-w-md rounded-2xl bg-white p-6 text-slate-800 shadow-xl cart-modal">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-600">
              <Trash2 size={24} aria-hidden="true" />
            </div>
            <h2 id="cart-confirm-title" className="mt-4 text-lg font-semibold">{confirmation.title}</h2>
            <p id="cart-confirm-message" className="mt-2 break-words text-sm leading-relaxed text-slate-700">{confirmation.message}</p>
            <div className="mt-6 grid grid-cols-2 gap-3">
              <button type="button" autoFocus onClick={() => setConfirmation(null)} className="rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-teal-700">Hủy</button>
              <button type="button" onClick={() => {
                const action = confirmation.onConfirm;
                setConfirmation(null);
                void action();
              }} className="rounded-xl bg-red-600 px-4 py-3 text-sm font-semibold text-white hover:bg-red-700 focus-visible:ring-2 focus-visible:ring-red-700">Xác nhận xóa</button>
            </div>
          </div>
        </div>
      )}

      {/* Thông báo từ Backend và các cảnh báo nghiệp vụ trên giao diện. */}
      {notice && (
        <div className="cart-overlay fixed inset-0 z-[110] flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]">
          <div role="alertdialog" aria-modal="true" aria-labelledby="cart-notice-title" aria-describedby="cart-notice-message" className="w-full max-w-md rounded-2xl bg-white p-6 text-center text-slate-800 shadow-xl cart-modal">
            <div className={`cart-notice-icon mx-auto flex h-16 w-16 items-center justify-center rounded-full ${
              notice.kind === "success" ? "bg-emerald-50 text-emerald-700" : notice.kind === "error" ? "bg-red-50 text-red-600" : "bg-amber-50 text-amber-800"
            }`}>
              {notice.kind === "success" ? <CheckCircle2 size={36} aria-hidden="true" /> : notice.kind === "error" ? <AlertCircle size={36} aria-hidden="true" /> : <AlertTriangle size={36} aria-hidden="true" />}
            </div>
            <h2 id="cart-notice-title" className="mt-4 text-xl font-semibold">{notice.title}</h2>
            <p id="cart-notice-message" className="mt-3 max-h-[40vh] overflow-y-auto whitespace-pre-line break-words text-sm leading-relaxed text-slate-700">{notice.message}</p>
            {notice.kind === "success" ? (
              <button type="button" autoFocus onClick={() => router.push("/customer/order")} className="mt-6 w-full rounded-xl bg-[#16817c] px-4 py-3 text-sm font-semibold text-white hover:bg-[#116f6a] focus-visible:ring-2 focus-visible:ring-teal-700">Xem đơn hàng</button>
            ) : (
              <div className="mt-6 flex flex-col gap-2">
                <button type="button" autoFocus onClick={() => setNotice(null)} className="w-full rounded-xl bg-[#16817c] px-4 py-3 text-sm font-semibold text-white hover:bg-[#116f6a] focus-visible:ring-2 focus-visible:ring-teal-700">Đã hiểu</button>
                {notice.title === "Chưa thể xác nhận đơn hàng" && (
                  <Link href="/customer/order" className="rounded-xl border border-slate-300 px-4 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-100">Kiểm tra đơn hàng</Link>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}