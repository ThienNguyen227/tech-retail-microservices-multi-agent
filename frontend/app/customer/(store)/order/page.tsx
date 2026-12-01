// "use client";

// import { useEffect, useRef, useState } from "react";
// import { isAxiosError } from "axios";
// import {
//   Package,
//   CalendarDays,
//   MapPin,
//   Phone,
//   UserRound,
//   X,
//   Truck,
//   Store,
//   CreditCard,
//   Clock3,
//   CheckCircle2,
//   CircleX,
//   Loader2,
//   AlertTriangle,
//   ShoppingBag,
//   ReceiptText,
//   ChevronRight,
//   Tag,
//   TicketPercent,
//   ArrowUpRight,
//   ShieldCheck,
//   RefreshCw,
// } from "lucide-react";
// import { useRouter } from "next/navigation";
// import { customerOrderService } from "@/lib/axios/services/customer-services/order_service";
// import { customerPaymentService } from "@/lib/axios/services/customer-services/payment_service";

// // ==========================================
// // TYPES
// // ==========================================

// type OrderItem = {
//   order_item_id: number;
//   order_item_order_id: number;
//   order_item_sku: string;
//   order_item_serial_number: string | null;
//   order_item_product_name: string;
//   order_item_product_image: string | null;
//   order_item_unit_price: string;
//   order_item_quantity: number;
//   order_item_subtotal: string;

//   // Khuyến mãi trực tiếp theo SKU
//   order_item_promotion_id: number | null;
//   order_item_promotion_name: string | null;
//   order_item_direct_discount_amount: string | null;
// };

// type Order = {
//   order_id: number;
//   order_code: string;
//   order_user_id: number;

//   order_order_processing_status_id: number;
//   order_order_payment_status_id: number;
//   order_order_delivery_method_id: number;
//   order_order_payment_method_id: number;

//   order_recipient_name: string;
//   order_recipient_phone: string;
//   order_address_line: string;
//   order_ward: string;
//   order_province: string;

//   order_subtotal: string;
//   order_shipping_fee: string;
//   order_discount_amount: string;
//   order_total_amount: string;

//   // Coupon áp dụng cho toàn đơn hàng
//   order_coupon_id: number | null;
//   order_coupon_name: string | null;
//   order_coupon_discount_amount: string | null;

//   order_created_at: string;
//   order_updated_at: string;

//   order_item: OrderItem[];
// };

// // ==========================================
// // STATUS MAP
// // ==========================================

// const processingStatusMap: Record<number, string> = {
//   1: "Chờ xác nhận",
//   2: "Đã xác nhận",
//   3: "Đang xử lý",
//   4: "Sẵn sàng nhận hàng",
//   5: "Đang giao hàng",
//   6: "Đã giao hàng",
//   7: "Hoàn thành",
//   8: "Đã hủy",
//   9: "Thất bại",
// };

// const paymentStatusMap: Record<number, string> = {
//   1: "Chưa thanh toán",
//   2: "Đã thanh toán",
// };

// const deliveryMethodMap: Record<number, string> = {
//   1: "Giao hàng tận nơi",
//   2: "Nhận tại cửa hàng",
// };

// const paymentMethodMap: Record<number, string> = {
//   1: "COD (Thanh toán khi nhận hàng)",
//   2: "MOMO (Thanh toán qua ví điện tử MOMO)",
//   3: "VNPay (Thanh toán qua cổng VNPay)",
// };

// // ==========================================
// // HELPERS
// // ==========================================

// const formatPrice = (price: string | number | null | undefined) =>
//   `${Number(price ?? 0).toLocaleString("vi-VN")} ₫`;

// const formatDate = (date: string) =>
//   new Date(date).toLocaleString("vi-VN", {
//     day: "2-digit",
//     month: "2-digit",
//     year: "numeric",
//     hour: "2-digit",
//     minute: "2-digit",
//   });

// const getProcessingStatusClass = (statusId: number) => {
//   switch (statusId) {
//     case 1:
//       return "border-amber-200 bg-amber-50 text-amber-700";
//     case 2:
//       return "border-blue-200 bg-blue-50 text-blue-700";
//     case 3:
//       return "border-indigo-200 bg-indigo-50 text-indigo-700";
//     case 4:
//       return "border-violet-200 bg-violet-50 text-violet-700";
//     case 5:
//       return "border-orange-200 bg-orange-50 text-orange-700";
//     case 6:
//       return "border-cyan-200 bg-cyan-50 text-cyan-700";
//     case 7:
//       return "border-emerald-200 bg-emerald-50 text-emerald-700";
//     case 8:
//     case 9:
//       return "border-red-200 bg-red-50 text-red-700";
//     default:
//       return "border-slate-200 bg-slate-50 text-slate-700";
//   }
// };

// const getPaymentStatusClass = (statusId: number) => {
//   switch (statusId) {
//     case 2:
//       return "border-emerald-200 bg-emerald-50 text-emerald-700";
//     default:
//       return "border-amber-200 bg-amber-50 text-amber-700";
//   }
// };

// function ProcessingStatusIcon({ statusId }: { statusId: number }) {
//   if (statusId === 7) return <CheckCircle2 className="h-4 w-4" />;
//   if (statusId === 8 || statusId === 9)
//     return <CircleX className="h-4 w-4" />;
//   if (statusId === 1 || statusId === 2)
//     return <Clock3 className="h-4 w-4" />;
//   return <Loader2 className="h-4 w-4" />;
// }

// // ==========================================
// // PAYMENT HELPERS & TOAST
// // ==========================================

// type PaymentAttempt = {
//   orderId: number;
//   orderCode: string;
//   transactionCode: string;
//   methodId: number;
//   createdAt: number;
// };

// type Toast = {
//   kind: "success" | "error" | "pending";
//   title: string;
//   message: string;
//   orderCode?: string;
//   canRefresh?: boolean;
// };

// const PAYMENT_POLL_LIMIT = 6;
// const PAYMENT_POLL_INTERVAL_MS = 2000;

// // Lưu riêng các giao dịch theo mã giao dịch, không khóa toàn bộ tài khoản.
// const paymentStorageKey = (userId: string) =>
//   `customer-payment-attempts:${userId}`;
// const legacyPaymentStorageKey = (userId: string) =>
//   `customer-payment-attempt:${userId}`;

// function isPaymentAttempt(value: unknown): value is PaymentAttempt {
//   if (!value || typeof value !== "object") return false;
//   const item = value as PaymentAttempt;
//   return Number.isSafeInteger(item.orderId) && item.orderId > 0 &&
//     typeof item.orderCode === "string" &&
//     typeof item.transactionCode === "string" && !!item.transactionCode.trim() &&
//     [2, 3].includes(item.methodId) && Number.isFinite(item.createdAt);
// }

// function readPaymentAttempts(userId: string): PaymentAttempt[] {
//   const attempts = new Map<string, PaymentAttempt>();
//   try {
//     const raw = sessionStorage.getItem(paymentStorageKey(userId));
//     const parsed: unknown = raw ? JSON.parse(raw) : [];
//     if (Array.isArray(parsed)) {
//       for (const item of parsed) {
//         if (isPaymentAttempt(item)) attempts.set(item.transactionCode, item);
//       }
//     }
//   } catch (error) {
//     console.error("READ PAYMENT ATTEMPTS ERROR:", error);
//   }
//   // Chuyển dữ liệu từ phiên bản cũ; không xóa giao dịch chưa xác nhận.
//   try {
//     const key = legacyPaymentStorageKey(userId);
//     const raw = sessionStorage.getItem(key);
//     if (raw) {
//       const item: unknown = JSON.parse(raw);
//       if (isPaymentAttempt(item) && !attempts.has(item.transactionCode)) {
//         attempts.set(item.transactionCode, item);
//       }
//       sessionStorage.setItem(paymentStorageKey(userId), JSON.stringify([...attempts.values()]));
//       sessionStorage.removeItem(key);
//     }
//   } catch (error) {
//     console.error("MIGRATE PAYMENT ATTEMPT ERROR:", error);
//   }
//   return [...attempts.values()];
// }

// function savePaymentAttempt(userId: string, attempt: PaymentAttempt): PaymentAttempt[] {
//   const attempts = readPaymentAttempts(userId).filter(
//     (item) => item.transactionCode !== attempt.transactionCode,
//   );
//   attempts.push(attempt);
//   sessionStorage.setItem(paymentStorageKey(userId), JSON.stringify(attempts));
//   return attempts;
// }

// function removePaymentAttempt(userId: string, transactionCode: string): PaymentAttempt[] {
//   const attempts = readPaymentAttempts(userId).filter(
//     (item) => item.transactionCode !== transactionCode,
//   );
//   sessionStorage.setItem(paymentStorageKey(userId), JSON.stringify(attempts));
//   return attempts;
// }

// function getPaymentReturn() {
//   const params = new URLSearchParams(window.location.search);
//   if (params.has("vnp_TxnRef") || params.has("vnp_ResponseCode")) {
//     return {
//       methodId: 3,
//       transactionCode: params.get("vnp_TxnRef"),
//     };
//   }
//   if (params.has("resultCode") && (params.has("orderId") || params.has("requestId"))) {
//     return {
//       methodId: 2,
//       transactionCode: params.get("orderId") || params.get("requestId"),
//     };
//   }
//   return null;
// }

// function cleanPaymentReturn() {
//   const url = new URL(window.location.href);
//   const momoKeys = ["partnerCode", "orderId", "requestId", "amount", "orderInfo",
//     "orderType", "transId", "resultCode", "message", "payType", "responseTime",
//     "extraData", "signature", "paymentOption"];
//   const returned = getPaymentReturn();
//   if (!returned) return;
//   for (const key of Array.from(url.searchParams.keys())) {
//     if (returned.methodId === 3 ? key.startsWith("vnp_") : momoKeys.includes(key)) {
//       url.searchParams.delete(key);
//     }
//   }
//   window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
// }

// function getErrorMessage(error: unknown, fallback: string): string {
//   if (isAxiosError(error)) {
//     const message = error.response?.data?.message;
//     if (typeof message === "string" && message.trim()) return message;
//     if (Array.isArray(message)) return message.filter((item) => typeof item === "string").join(". ") || fallback;
//   }
//   return error instanceof Error && error.message ? error.message : fallback;
// }

// const canPay = (order: Order) =>
//   [2, 3].includes(order.order_order_payment_method_id) &&
//   order.order_order_payment_status_id === 1 &&
//   ![7, 8, 9].includes(order.order_order_processing_status_id);

// function PaymentButton({ order, busy, disabled, onClick, fullWidth = false }: {
//   order: Order;
//   busy: boolean;
//   disabled: boolean;
//   onClick: () => void;
//   fullWidth?: boolean;
// }) {
//   const isMomo = order.order_order_payment_method_id === 2;
//   const provider = isMomo ? "MoMo" : "VNPAY";
//   return (
//     <button
//       type="button"
//       disabled={disabled || busy}
//       onClick={onClick}
//       className={`group inline-flex items-center justify-between gap-3 rounded-xl px-4 py-2.5 text-left text-white shadow-sm transition focus-visible:outline-none focus-visible:ring-4 disabled:cursor-not-allowed disabled:opacity-60 ${fullWidth ? "w-full" : ""} ${isMomo ? "bg-[#a50064] hover:bg-[#890052] focus-visible:ring-pink-200" : "bg-[#005baa] hover:bg-[#004985] focus-visible:ring-blue-200"}`}
//     >
//       <span className="flex items-center gap-2.5">
//         <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/15">
//           {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <CreditCard className="h-5 w-5" />}
//         </span>
//         <span className="min-w-0">
//           <span className="block text-sm font-bold leading-5">
//             {busy ? "Đang tạo giao dịch..." : `Thanh toán qua ${provider}`}
//           </span>
//           <span className="mt-0.5 block text-xs font-medium text-white/85">{formatPrice(order.order_total_amount)}</span>
//         </span>
//       </span>
//       {!busy && <ArrowUpRight className="h-4 w-4 shrink-0 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />}
//     </button>
//   );
// }

// function PaymentToast({ toast, onClose, onRefresh }: {
//   toast: Toast;
//   onClose: () => void;
//   onRefresh: () => void;
// }) {
//   const style = {
//     success: { icon: CheckCircle2, bar: "bg-emerald-500", iconClass: "bg-emerald-50 text-emerald-600", border: "border-emerald-100" },
//     error: { icon: CircleX, bar: "bg-rose-500", iconClass: "bg-rose-50 text-rose-600", border: "border-rose-100" },
//     pending: { icon: Clock3, bar: "bg-amber-400", iconClass: "bg-amber-50 text-amber-600", border: "border-amber-100" },
//   }[toast.kind];
//   const Icon = style.icon;
//   return (
//     <aside className="pointer-events-none fixed inset-x-3 top-4 z-[100] sm:left-auto sm:right-6 sm:top-6 sm:w-[400px]">
//       <div role={toast.kind === "error" ? "alert" : "status"} aria-live={toast.kind === "error" ? "assertive" : "polite"} className={`pointer-events-auto relative overflow-hidden rounded-2xl border bg-white shadow-2xl shadow-slate-900/15 ${style.border}`}>
//         <div className={`absolute inset-y-0 left-0 w-1 ${style.bar}`} />
//         <div className="flex items-start gap-3 p-4 pl-5">
//           <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${style.iconClass}`}>
//             <Icon className="h-6 w-6" />
//           </span>
//           <div className="min-w-0 flex-1">
//             <p className="text-sm font-bold text-slate-900">{toast.title}</p>
//             {toast.orderCode && <p className="mt-0.5 text-xs font-semibold text-slate-500">Đơn hàng #{toast.orderCode}</p>}
//             <p className="mt-1.5 break-words text-sm leading-5 text-slate-600">{toast.message}</p>
//             {toast.canRefresh && (
//               <button type="button" onClick={onRefresh} className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-teal-50 px-3 py-1.5 text-xs font-bold text-teal-700 transition hover:bg-teal-100">
//                 <RefreshCw className="h-3.5 w-3.5" /> Kiểm tra lại
//               </button>
//             )}
//           </div>
//           <button type="button" onClick={onClose} aria-label="Đóng thông báo" className="-mr-1 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700">
//             <X className="h-4 w-4" />
//           </button>
//         </div>
//       </div>
//     </aside>
//   );
// }

// // ==========================================
// // COMPONENT
// // ==========================================

// export default function OrdersPage() {
//   const router = useRouter();

//   const [orders, setOrders] = useState<Order[]>([]);
//   const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
//   const [cancelTarget, setCancelTarget] = useState<Order | null>(null);

//   const [loading, setLoading] = useState(true);
//   const [cancelLoading, setCancelLoading] = useState(false);

//   const [error, setError] = useState("");
//   const [toast, setToast] = useState<Toast | null>(null);
//   const [payingOrderId, setPayingOrderId] = useState<number | null>(null);
//   const [attempts, setAttempts] = useState<PaymentAttempt[]>([]);
//   const [checkingCodes, setCheckingCodes] = useState<string[]>([]);
//   const [attemptNotes, setAttemptNotes] = useState<Record<string, string>>({});
//   const [unverifiedReturn, setUnverifiedReturn] = useState(false);
//   const requestedOrderId = useRef<number | null>(null);
//   const [refreshKey, setRefreshKey] = useState(0);
//   const paymentInFlight = useRef(false);

//   // Toast thành công/thất bại tự đóng; trạng thái chờ giữ lại để kiểm tra.
//   useEffect(() => {
//     if (!toast || toast.kind === "pending" || toast.canRefresh) return;
//     const timer = window.setTimeout(() => setToast(null), 6500);
//     return () => window.clearTimeout(timer);
//   }, [toast]);

//   // Khôi phục khi người dùng quay lại bằng nút Back (bfcache).
//   useEffect(() => {
//     const onPageShow = (event: PageTransitionEvent) => {
//       if (!event.persisted) return;
//       paymentInFlight.current = false;
//       setPayingOrderId(null);
//       setRefreshKey((value) => value + 1);
//     };
//     window.addEventListener("pageshow", onPageShow);
//     return () => window.removeEventListener("pageshow", onPageShow);
//   }, []);

//   // ==========================================
//   // AUTHENTICATION
//   // ==========================================

//   useEffect(() => {
//     if (!sessionStorage.getItem("userId")) {
//       router.replace("/customer/login");
//     }
//   }, [router]);

//   // ==========================================
//   // FETCH ORDERS & VERIFY PAYMENT RETURN
//   // ==========================================

//   const requestPaymentCheck = (orderId: number | null = null) => {
//     if (paymentInFlight.current || cancelLoading) return;
//     requestedOrderId.current = orderId;
//     setRefreshKey((value) => value + 1);
//   };

//   useEffect(() => {
//     let active = true;
//     const controller = new AbortController();
//     const timers = new Map<number, () => void>();
//     const currentUserId = sessionStorage.getItem("userId");
//     if (!currentUserId) { setLoading(false); return; }
//     const userId: string = currentUserId;
//     const targetOrderId = requestedOrderId.current;
//     requestedOrderId.current = null;
//     const stored = readPaymentAttempts(userId);
//     setAttempts(stored);
//     const returned = getPaymentReturn();
//     // Return URL chỉ dùng để định vị giao dịch, không tin mã kết quả từ URL.
//     const returnedCode = returned?.transactionCode?.trim();
//     const knownReturn = stored.find((item) => item.transactionCode === returnedCode && item.methodId === returned?.methodId);
//     setUnverifiedReturn(Boolean(returned && !knownReturn));
//     if (knownReturn) cleanPaymentReturn();

//     type CheckTarget = {
//       transactionCode: string;
//       methodId: number;
//       attempt?: PaymentAttempt;
//       fromReturn?: boolean;
//     };
//     const targets: CheckTarget[] = stored
//       .map((item) => ({ transactionCode: item.transactionCode, methodId: item.methodId, attempt: item, fromReturn: item === knownReturn }));
//     if (returned && returnedCode && !knownReturn && !stored.some((item) => item.transactionCode === returnedCode)) {
//       targets.unshift({ transactionCode: returnedCode, methodId: returned.methodId, fromReturn: true });
//     }
//     setCheckingCodes(targets.map((item) => item.transactionCode));
//     const focusCode = targets.find((item) => item.attempt?.orderId === targetOrderId)?.transactionCode ??
//       targets.find((item) => item.fromReturn)?.transactionCode ?? targets[0]?.transactionCode;

//     const pause = () => new Promise<void>((resolve) => {
//       const timer = window.setTimeout(() => { timers.delete(timer); resolve(); }, PAYMENT_POLL_INTERVAL_MS);
//       timers.set(timer, resolve);
//     });

//     // Tách trạng thái đơn hàng khỏi trạng thái giao dịch. Tránh response cũ
//     // ghi đè response mới khi nhiều giao dịch được kiểm tra cùng lúc.
//     let orderRequestVersion = 0;
//     let latestOrderList: Order[] | null = null;
//     const refreshOrders = async (): Promise<Order[] | null> => {
//       const version = ++orderRequestVersion;
//       try {
//         const data: Order[] = await customerOrderService.getOrderList();
//         if (!active) return null;
//         if (version !== orderRequestVersion) return data;
//         latestOrderList = data;
//         setOrders(data);
//         setSelectedOrder((current) => current
//           ? data.find((item) => item.order_id === current.order_id) ?? null : null);
//         setError("");
//         return data;
//       } catch (err) {
//         if (active && version === orderRequestVersion) {
//           console.error("GET ORDERS ERROR:", err);
//           setError("Không thể tải danh sách đơn hàng. Vui lòng thử lại.");
//         }
//         return null;
//       } finally {
//         if (active) setLoading(false);
//       }
//     };

//     const publish = (target: CheckTarget, nextToast: Toast) => {
//       if (!active) return;
//       setAttemptNotes((current) => ({ ...current, [target.transactionCode]: nextToast.title }));
//       if (target.transactionCode === focusCode && !paymentInFlight.current) setToast(nextToast);
//     };

//     const checkTransaction = async (target: CheckTarget) => {
//       let attempt = target.attempt;
//       let lastError = "";
//       let confirmedToast: Toast | null = null;
//       const code = target.transactionCode;
//       publish(target, { kind: "pending", title: "Đang kiểm tra thanh toán", message: "Đang lấy kết quả giao dịch từ Payment Service.", orderCode: attempt?.orderCode });
//       try {
//         for (let i = 0; i < PAYMENT_POLL_LIMIT && active; i++) {
//           try {
//             const result = await customerPaymentService.getTransactionStatus(code, controller.signal);
//             if (!active) return;
//             if (result.transactionCode !== code ||
//                 result.paymentMethod !== (target.methodId === 2 ? "MOMO" : "VNPAY") ||
//                 !Number.isSafeInteger(result.orderId) || result.orderId <= 0 ||
//                 (attempt && result.orderId !== attempt.orderId) ||
//                 !["UNPAID", "PAID"].includes(result.paymentStatus)) {
//               throw new Error("Thông tin giao dịch trả về không khớp.");
//             }
//             lastError = "";

//             if (!attempt) {
//               // API đã kiểm tra JWT và quyền sở hữu. Chỉ lưu giao dịch sau xác thực.
//               attempt = {
//                 orderId: result.orderId,
//                 orderCode: latestOrderList?.find((item) => item.order_id === result.orderId)?.order_code ?? String(result.orderId),
//                 transactionCode: code,
//                 methodId: target.methodId,
//                 createdAt: Date.now(),
//               };
//               setAttempts(savePaymentAttempt(userId, attempt));
//             }
//             if (target.fromReturn) {
//               if (getPaymentReturn()?.transactionCode === code) cleanPaymentReturn();
//               setUnverifiedReturn(false);
//             }
//             const orderCode = attempt.orderCode;
//             confirmedToast = null;
//             switch (result.transactionStatus) {
//               case "SUCCESS":
//                 confirmedToast = { kind: "success", title: "Thanh toán thành công!", message: `Giao dịch ${formatPrice(result.amount)} đã được xác nhận. Cảm ơn bạn đã mua sắm!`, orderCode };
//                 break;
//               case "FAILED":
//               case "CANCELLED":
//                 confirmedToast = {
//                   kind: "error",
//                   title: result.transactionStatus === "FAILED" ? "Thanh toán thất bại" : "Giao dịch đã bị hủy",
//                   message: result.paymentStatus === "PAID"
//                     ? "Giao dịch này không thành công, nhưng đơn hàng đã được thanh toán bằng giao dịch khác."
//                     : "Giao dịch không thành công. Bạn có thể yêu cầu thanh toán lại nếu tài khoản chưa bị trừ tiền.",
//                   orderCode,
//                 };
//                 break;
//               case "EXPIRED":
//                 // EXPIRED nội bộ không phải xác nhận cổng thanh toán chưa thu tiền.
//                 publish(target, { kind: "pending", title: "Giao dịch đã hết hạn", message: "Cần xác minh kết quả với cổng thanh toán trước khi thử lại đơn hàng này. Bạn vẫn có thể thanh toán các đơn hàng khác.", orderCode, canRefresh: true });
//                 if (result.paymentStatus === "PAID") await refreshOrders();
//                 return;
//               case "PENDING":
//                 break;
//               default:
//                 throw new Error("Trạng thái giao dịch không được hỗ trợ.");
//             }

//             if (result.paymentStatus === "PAID" || result.transactionStatus === "SUCCESS") {
//               if (confirmedToast) publish(target, confirmedToast);
//               const list = await refreshOrders();
//               if (!active) return;
//               const order = list?.find((item) => item.order_id === result.orderId);
//               // Không mở lại nút trả tiền trong thời gian RabbitMQ đồng bộ PAID.
//               if (confirmedToast && order?.order_order_payment_status_id === 2) {
//                 setAttempts(removePaymentAttempt(userId, code));
//                 return;
//               }
//             } else if (confirmedToast && result.paymentStatus === "UNPAID") {
//               // FAILED/CANCELLED đã được backend xác nhận: không còn khóa lần thử này.
//               publish(target, confirmedToast);
//               await refreshOrders();
//               if (!active) return;
//               setAttempts(removePaymentAttempt(userId, code));
//               return;
//             }
//           } catch (err) {
//             if (!active) return;
//             lastError = getErrorMessage(err, "Không thể kiểm tra trạng thái giao dịch.");
//             console.error("GET TRANSACTION STATUS ERROR:", err);
//             // 400/401/403/404 không nên lặp lại liên tục; giữ giao dịch để kiểm tra lại.
//             if (isAxiosError(err) && [400, 401, 403, 404].includes(err.response?.status ?? 0)) break;
//           }
//           if (i < PAYMENT_POLL_LIMIT - 1 && active) await pause();
//         }
//         if (!active) return;
//         if (confirmedToast) {
//           publish(target, { ...confirmedToast, message: `${confirmedToast.message} Trạng thái đơn hàng đang được đồng bộ. Không thanh toán lại đơn này.`, canRefresh: true });
//         } else {
//           publish(target, {
//             kind: "pending",
//             title: lastError ? "Chưa kiểm tra được thanh toán" : "Đang chờ xác nhận thanh toán",
//             message: lastError ? `${lastError} Vui lòng kiểm tra lại giao dịch này.` : "Payment Service chưa xác nhận kết quả cuối cùng. Bạn có thể kiểm tra lại hoặc thanh toán đơn hàng khác.",
//             orderCode: attempt?.orderCode,
//             canRefresh: true,
//           });
//         }
//       } finally {
//         if (active) setCheckingCodes((current) => current.filter((item) => item !== code));
//       }
//     };

//     const load = async () => {
//       await refreshOrders();
//       if (!active) return;
//       if (returned && !returnedCode) {
//         setToast({ kind: "pending", title: "Không tìm thấy mã giao dịch", message: "Không thể xác minh giao dịch từ đường dẫn quay về. Vui lòng kiểm tra trạng thái đơn hàng hoặc liên hệ hỗ trợ nếu đã bị trừ tiền.", canRefresh: true });
//       }
//       await Promise.all(targets.map(checkTransaction));
//     };
//     void load().catch((err) => {
//       if (active) {
//         console.error("PAYMENT CHECK ERROR:", err);
//         setCheckingCodes([]);
//       }
//     });
//     return () => {
//       active = false;
//       controller.abort();
//       for (const [timer, resolve] of timers) { window.clearTimeout(timer); resolve(); }
//       timers.clear();
//     };
//   }, [refreshKey]);

//   // ==========================================
//   // PAYMENT
//   // ==========================================

//   const hasAttempt = (orderId: number) => attempts.some((item) => item.orderId === orderId);
//   const isChecking = (orderId: number) => attempts.some((item) =>
//     item.orderId === orderId && checkingCodes.includes(item.transactionCode));

//   const handlePayment = async (order: Order) => {
//     if (paymentInFlight.current || cancelLoading || !canPay(order)) return;
//     const userId = sessionStorage.getItem("userId");
//     if (!userId) { router.replace("/customer/login"); return; }

//     // Chỉ kiểm tra giao dịch cũ thuộc CHÍNH đơn hàng đang chọn.
//     // Không dùng sessionStorage để khóa các đơn hàng khác.
//     const previous = readPaymentAttempts(userId).filter((item) => item.orderId === order.order_id);
//     if (previous.length > 0) {
//       if (!isChecking(order.order_id)) requestPaymentCheck(order.order_id);
//       return;
//     }

//     paymentInFlight.current = true;
//     setPayingOrderId(order.order_id);
//     setToast(null);
//     let redirecting = false;
//     try {
//       const data = await customerPaymentService.createPayment({
//         order_id: order.order_id,
//         payment_method_id: order.order_order_payment_method_id,
//       });
//       if (!data.payUrl || !data.transaction?.transaction_code) {
//         throw new Error("Không nhận được đường dẫn hoặc mã giao dịch thanh toán.");
//       }
//       const url = new URL(data.payUrl);
//       if (url.protocol !== "https:") throw new Error("Đường dẫn thanh toán không hợp lệ.");
//       const attempt: PaymentAttempt = {
//         orderId: order.order_id,
//         orderCode: order.order_code,
//         transactionCode: data.transaction.transaction_code,
//         methodId: order.order_order_payment_method_id,
//         createdAt: Date.now(),
//       };
//       setAttempts(savePaymentAttempt(userId, attempt));
//       window.location.assign(url.href);
//       redirecting = true;
//     } catch (err) {
//       console.error("PAYMENT ERROR:", err);
//       setToast({ kind: "error", title: "Không thể khởi tạo thanh toán", message: getErrorMessage(err, "Vui lòng thử lại sau."), orderCode: order.order_code });
//     } finally {
//       if (!redirecting) { paymentInFlight.current = false; setPayingOrderId(null); }
//     }
//   };

//   // Mỗi đơn có nút kiểm tra riêng; khi giao dịch kết thúc, nút thanh toán tự hiện lại.
//   const renderPaymentAction = (order: Order, fullWidth = false) => {
//     const pending = attempts.filter((item) => item.orderId === order.order_id);
//     if (pending.length > 0) {
//       const busy = isChecking(order.order_id);
//       const note = attemptNotes[pending[pending.length - 1].transactionCode] ?? "Giao dịch đang chờ xác nhận";
//       return (
//         <div className={`flex flex-col gap-1 ${fullWidth ? "w-full" : ""}`}>
//           <button type="button" disabled={busy || payingOrderId !== null || cancelLoading}
//             onClick={() => requestPaymentCheck(order.order_id)}
//             className={`inline-flex items-center justify-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm font-semibold text-amber-800 hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-60 ${fullWidth ? "w-full" : ""}`}>
//             {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
//             {busy ? "Đang kiểm tra..." : "Kiểm tra thanh toán"}
//           </button>
//           <p className="text-center text-xs text-slate-500">{note}</p>
//         </div>
//       );
//     }
//     if (!canPay(order)) return null;
//     return <PaymentButton order={order} busy={payingOrderId === order.order_id}
//       disabled={payingOrderId !== null || cancelLoading}
//       onClick={() => void handlePayment(order)} fullWidth={fullWidth} />;
//   };

//   // ==========================================
//   // CANCEL ORDER
//   // ==========================================

//   const handleCancelOrder = async () => {
//     if (!cancelTarget || cancelLoading || paymentInFlight.current || hasAttempt(cancelTarget.order_id)) return;

//     try {
//       setCancelLoading(true);
//       setToast(null);

//       const response = await customerOrderService.cancelOrder(
//         cancelTarget.order_id,
//       );

//       const canceledOrderId = cancelTarget.order_id;

//       setOrders((current) =>
//         current.map((order) =>
//           order.order_id === canceledOrderId
//             ? { ...order, order_order_processing_status_id: 8 }
//             : order,
//         ),
//       );

//       setSelectedOrder((current) =>
//         current?.order_id === canceledOrderId
//           ? { ...current, order_order_processing_status_id: 8 }
//           : current,
//       );

//       setCancelTarget(null);
//       setToast({ kind: "success", title: "Hủy đơn hàng thành công", message: response?.message || "Đơn hàng đã được hủy.", orderCode: cancelTarget.order_code });
//     } catch (err) {
//       console.error("CANCEL ORDER ERROR:", err);
//       setToast({ kind: "error", title: "Không thể hủy đơn hàng", message: getErrorMessage(err, "Vui lòng thử lại."), orderCode: cancelTarget.order_code });
//     } finally {
//       setCancelLoading(false);
//     }
//   };

//   const canCancel = (order: Order) =>
//     order.order_order_processing_status_id === 1 &&
//     order.order_order_payment_status_id === 1 &&
//     !hasAttempt(order.order_id) && payingOrderId === null;

//   // ==========================================
//   // LOADING
//   // ==========================================

//   if (loading) {
//     return (
//       <main className="flex min-h-[60vh] items-center justify-center bg-[#f6f8fb] px-4">
//         <div className="flex flex-col items-center gap-3">
//           <Loader2 className="h-9 w-9 animate-spin text-teal-700" />
//           <p className="text-sm font-medium text-slate-500">
//             Đang tải đơn hàng...
//           </p>
//         </div>
//       </main>
//     );
//   }

//   // ==========================================
//   // RENDER
//   // ==========================================

//   return (
//     <main className="min-h-screen bg-[#f6f8fb] px-4 py-8 sm:px-6 lg:py-10">
//       {toast && <PaymentToast toast={toast} onClose={() => setToast(null)} onRefresh={() => requestPaymentCheck()} />}
//       <div className="mx-auto max-w-6xl">
//         {/* Header */}
//         <div className="mb-7">
//           <div className="mb-3 flex items-center gap-2 text-sm text-slate-500">
//             <span>Trang chủ</span>
//             <ChevronRight className="h-4 w-4" />
//             <span className="font-medium text-teal-700">Đơn hàng</span>
//           </div>

//           <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
//             <div>
//               <div className="mb-2 flex items-center gap-3">
//                 <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-teal-50 text-teal-700">
//                   <ShoppingBag className="h-5 w-5" />
//                 </span>
//                 <h1 className="text-2xl font-bold tracking-tight text-slate-800 sm:text-3xl">
//                   Đơn hàng của tôi
//                 </h1>
//               </div>
//               <p className="text-sm text-slate-500">
//                 Theo dõi trạng thái và quản lý các đơn hàng của bạn.
//               </p>
//             </div>

//             <div className="rounded-xl border border-teal-100 bg-white px-4 py-3 text-sm shadow-sm">
//               <span className="text-slate-500">Tổng số đơn hàng: </span>
//               <span className="font-bold text-teal-700">{orders.length}</span>
//             </div>
//           </div>
//         </div>

//         {(attempts.length > 0 || unverifiedReturn) && (
//           <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
//             <span>{attempts.length > 0 ? `Có ${attempts.length} giao dịch cần kiểm tra hoặc đồng bộ. Các đơn hàng khác vẫn có thể thanh toán.` : "Có giao dịch quay về chưa xác minh được."}</span>
//             <button type="button" disabled={checkingCodes.length > 0 || payingOrderId !== null || cancelLoading} onClick={() => requestPaymentCheck()} className="inline-flex items-center gap-1.5 font-semibold underline underline-offset-2 disabled:opacity-50">
//               <RefreshCw className="h-4 w-4" /> Kiểm tra lại thanh toán
//             </button>
//           </div>
//         )}

//         {/* Error */}
//         {error && (
//           <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
//             <div className="flex flex-wrap items-center justify-between gap-3">
//               <span>{error}</span>
//               <button type="button" onClick={() => setRefreshKey((value) => value + 1)} className="font-semibold underline underline-offset-2">Thử lại</button>
//             </div>
//           </div>
//         )}

//         {/* Empty state */}
//         {!error && orders.length === 0 ? (
//           <section className="rounded-2xl border border-slate-100 bg-white px-6 py-16 text-center shadow-sm">
//             <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-teal-50 text-teal-700">
//               <Package className="h-8 w-8" />
//             </div>
//             <h2 className="text-lg font-bold text-slate-800">
//               Bạn chưa có đơn hàng
//             </h2>
//             <p className="mt-2 text-sm text-slate-500">
//               Các đơn hàng bạn đặt sẽ được hiển thị tại đây.
//             </p>
//           </section>
//         ) : (
//           <div className="space-y-5">
//             {orders.map((order) => {
//               const quantity = order.order_item.reduce(
//                 (sum, item) => sum + Number(item.order_item_quantity),
//                 0,
//               );

//               return (
//                 <article
//                   key={order.order_id}
//                   className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm transition hover:shadow-md"
//                 >
//                   {/* Order heading */}
//                   <div className="flex flex-col gap-4 border-b border-slate-100 px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
//                     <div>
//                       <div className="flex flex-wrap items-center gap-2">
//                         <Package className="h-5 w-5 text-teal-700" />
//                         <h2 className="font-bold text-slate-800">
//                           Đơn hàng #{order.order_code}
//                         </h2>
//                       </div>
//                       <p className="mt-2 flex items-center gap-2 text-sm text-slate-500">
//                         <CalendarDays className="h-4 w-4" />
//                         Đặt lúc {formatDate(order.order_created_at)}
//                       </p>
//                     </div>

//                     <div className="flex flex-wrap gap-2">
//                       <span
//                         className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold ${getProcessingStatusClass(
//                           order.order_order_processing_status_id,
//                         )}`}
//                       >
//                         <ProcessingStatusIcon
//                           statusId={order.order_order_processing_status_id}
//                         />
//                         {processingStatusMap[
//                           order.order_order_processing_status_id
//                         ] || "Không xác định"}
//                       </span>

//                       <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-600">
//                         {order.order_order_delivery_method_id === 1 ? (
//                           <Truck className="h-4 w-4" />
//                         ) : (
//                           <Store className="h-4 w-4" />
//                         )}
//                         {deliveryMethodMap[order.order_order_delivery_method_id]}
//                       </span>
//                     </div>
//                   </div>

//                   {/* Summary */}
//                   <div className="grid gap-5 px-5 py-5 sm:grid-cols-2 lg:grid-cols-4 lg:px-6">
//                     <div>
//                       <p className="text-xs font-medium text-slate-500">
//                         Người nhận
//                       </p>
//                       <p className="mt-1 font-semibold text-slate-800">
//                         {order.order_recipient_name}
//                       </p>
//                     </div>

//                     <div>
//                       <p className="text-xs font-medium text-slate-500">
//                         Số điện thoại
//                       </p>
//                       <p className="mt-1 font-semibold text-slate-800">
//                         {order.order_recipient_phone}
//                       </p>
//                     </div>

//                     <div>
//                       <p className="text-xs font-medium text-slate-500">
//                         Số lượng sản phẩm
//                       </p>
//                       <p className="mt-1 font-semibold text-slate-800">
//                         {quantity} sản phẩm
//                       </p>
//                     </div>

//                     <div>
//                       <p className="text-xs font-medium text-slate-500">
//                         Tổng thanh toán
//                       </p>
//                       <p className="mt-1 text-lg font-bold text-rose-600">
//                         {formatPrice(order.order_total_amount)}
//                       </p>
//                     </div>
//                   </div>

//                   {/* Payment summary */}
//                   <div className="mx-5 mb-5 flex flex-wrap items-center gap-3 rounded-xl bg-slate-50 px-4 py-3 sm:mx-6">
//                     <div className="flex items-center gap-2 text-sm">
//                       <CreditCard className="h-4 w-4 text-teal-700" />
//                       <span className="text-slate-500">Thanh toán:</span>
//                       <span className="font-semibold text-slate-700">
//                         {paymentMethodMap[order.order_order_payment_method_id]}
//                       </span>
//                     </div>

//                     <span
//                       className={`ml-auto rounded-full border px-2.5 py-1 text-xs font-semibold ${getPaymentStatusClass(
//                         order.order_order_payment_status_id,
//                       )}`}
//                     >
//                       {paymentStatusMap[order.order_order_payment_status_id]}
//                     </span>
//                   </div>

//                   {/* Actions */}
//                   <div className="flex flex-col-reverse gap-2 border-t border-slate-100 px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
//                     {canCancel(order) && (
//                       <button
//                         type="button"
//                         onClick={() => setCancelTarget(order)}
//                         className="rounded-xl border border-rose-200 bg-white px-4 py-2.5 text-sm font-semibold text-rose-600 transition hover:border-rose-300 hover:bg-rose-50"
//                       >
//                         Hủy đơn hàng
//                       </button>
//                     )}

//                     {renderPaymentAction(order)}

//                     <button
//                       type="button"
//                       onClick={() => setSelectedOrder(order)}
//                       className="rounded-xl border border-teal-200 bg-white px-5 py-2.5 text-sm font-semibold text-teal-700 transition hover:bg-teal-50 focus:outline-none focus:ring-4 focus:ring-teal-100"
//                     >
//                       Xem chi tiết
//                     </button>
//                   </div>
//                 </article>
//               );
//             })}
//           </div>
//         )}
//       </div>

//       {/* ========================================== */}
//       {/* CANCEL CONFIRMATION MODAL */}
//       {/* ========================================== */}

//       {cancelTarget && (
//         <div
//           className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
//           onMouseDown={(event) => {
//             if (event.target === event.currentTarget && !cancelLoading) {
//               setCancelTarget(null);
//             }
//           }}
//         >
//           <section
//             role="dialog"
//             aria-modal="true"
//             aria-labelledby="cancel-order-title"
//             className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl"
//           >
//             <div className="flex items-start gap-4 bg-gradient-to-r from-rose-50 to-orange-50 px-6 py-5">
//               <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-rose-600 shadow-sm">
//                 <AlertTriangle className="h-5 w-5" />
//               </div>

//               <div className="min-w-0 flex-1">
//                 <h2
//                   id="cancel-order-title"
//                   className="text-lg font-bold text-slate-800"
//                 >
//                   Xác nhận hủy đơn hàng
//                 </h2>
//                 <p className="mt-1 text-sm leading-5 text-slate-600">
//                   Bạn có chắc chắn muốn hủy đơn hàng này không?
//                 </p>
//               </div>

//               <button
//                 type="button"
//                 disabled={cancelLoading}
//                 onClick={() => setCancelTarget(null)}
//                 aria-label="Đóng modal"
//                 className="rounded-lg p-1.5 text-slate-500 transition hover:bg-white hover:text-slate-800 disabled:opacity-50"
//               >
//                 <X className="h-5 w-5" />
//               </button>
//             </div>

//             <div className="px-6 py-5">
//               <div className="rounded-xl border border-slate-100 bg-slate-50 p-4">
//                 <p className="text-xs font-medium text-slate-500">
//                   Mã đơn hàng
//                 </p>
//                 <p className="mt-1 font-bold text-slate-800">
//                   #{cancelTarget.order_code}
//                 </p>

//                 <p className="mt-2 text-sm text-slate-600">
//                   Tổng tiền:{" "}
//                   <span className="font-bold text-rose-600">
//                     {formatPrice(cancelTarget.order_total_amount)}
//                   </span>
//                 </p>
//               </div>

//               <p className="mt-4 text-sm leading-5 text-slate-500">
//                 Sau khi hủy, đơn hàng sẽ không thể tiếp tục xử lý.
//               </p>

//               <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
//                 <button
//                   type="button"
//                   disabled={cancelLoading}
//                   onClick={() => setCancelTarget(null)}
//                   className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
//                 >
//                   Quay lại
//                 </button>

//                 <button
//                   type="button"
//                   disabled={cancelLoading}
//                   onClick={handleCancelOrder}
//                   className="inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-60"
//                 >
//                   {cancelLoading && (
//                     <Loader2 className="h-4 w-4 animate-spin" />
//                   )}
//                   {cancelLoading ? "Đang hủy..." : "Xác nhận hủy"}
//                 </button>
//               </div>
//             </div>
//           </section>
//         </div>
//       )}

//       {/* ========================================== */}
//       {/* ORDER DETAIL MODAL */}
//       {/* ========================================== */}

//       {selectedOrder && (
//         <div
//           className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-3 backdrop-blur-sm sm:p-5"
//           onMouseDown={(event) => {
//             if (event.target === event.currentTarget) {
//               setSelectedOrder(null);
//             }
//           }}
//         >
//           <section
//             role="dialog"
//             aria-modal="true"
//             aria-labelledby="order-detail-title"
//             className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
//           >
//             {/* Modal header */}
//             <header className="flex items-center justify-between border-b border-slate-100 bg-gradient-to-r from-teal-50 to-cyan-50 px-5 py-4 sm:px-6">
//               <div>
//                 <h2
//                   id="order-detail-title"
//                   className="font-bold text-slate-800"
//                 >
//                   Chi tiết đơn hàng
//                 </h2>
//                 <p className="mt-1 text-sm text-slate-500">
//                   #{selectedOrder.order_code}
//                 </p>
//               </div>

//               <button
//                 type="button"
//                 onClick={() => setSelectedOrder(null)}
//                 aria-label="Đóng chi tiết"
//                 className="rounded-xl p-2 text-slate-500 transition hover:bg-white hover:text-slate-800"
//               >
//                 <X className="h-5 w-5" />
//               </button>
//             </header>

//             <div className="space-y-6 overflow-y-auto p-5 sm:p-6">
//               {/* ========================================== */}
//               {/* ORDER INFORMATION */}
//               {/* ========================================== */}

//               <section>
//                 <h3 className="mb-3 flex items-center gap-2 font-bold text-slate-800">
//                   <ReceiptText className="h-4 w-4 text-teal-700" />
//                   Thông tin đơn hàng
//                 </h3>

//                 <div className="grid gap-4 rounded-xl border border-slate-100 p-4 sm:grid-cols-2">
//                   <div>
//                     <p className="text-xs text-slate-500">Ngày đặt</p>
//                     <p className="mt-1 text-sm font-semibold text-slate-800">
//                       {formatDate(selectedOrder.order_created_at)}
//                     </p>
//                   </div>

//                   <div>
//                     <p className="text-xs text-slate-500">Trạng thái</p>
//                     <span
//                       className={`mt-1 inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold ${getProcessingStatusClass(
//                         selectedOrder.order_order_processing_status_id,
//                       )}`}
//                     >
//                       <ProcessingStatusIcon
//                         statusId={selectedOrder.order_order_processing_status_id}
//                       />
//                       {processingStatusMap[
//                         selectedOrder.order_order_processing_status_id
//                       ] || "Không xác định"}
//                     </span>
//                   </div>

//                   <div>
//                     <p className="text-xs text-slate-500">
//                       Hình thức nhận hàng
//                     </p>
//                     <p className="mt-1 flex items-center gap-2 text-sm font-semibold text-slate-800">
//                       {selectedOrder.order_order_delivery_method_id === 1 ? (
//                         <Truck className="h-4 w-4 text-teal-700" />
//                       ) : (
//                         <Store className="h-4 w-4 text-teal-700" />
//                       )}
//                       {deliveryMethodMap[
//                         selectedOrder.order_order_delivery_method_id
//                       ]}
//                     </p>
//                   </div>

//                   <div>
//                     <p className="text-xs text-slate-500">Thanh toán</p>
//                     <p className="mt-1 text-sm font-semibold text-slate-800">
//                       {paymentMethodMap[
//                         selectedOrder.order_order_payment_method_id
//                       ]}
//                     </p>
//                   </div>
//                 </div>
//               </section>

//               {/* ========================================== */}
//               {/* RECIPIENT INFORMATION */}
//               {/* ========================================== */}

//               <section>
//                 <h3 className="mb-3 font-bold text-slate-800">
//                   Thông tin người nhận
//                 </h3>

//                 <div className="space-y-4 rounded-xl border border-slate-100 p-4">
//                   <div className="flex items-start gap-3">
//                     <UserRound className="mt-0.5 h-4 w-4 text-teal-700" />
//                     <div>
//                       <p className="text-xs text-slate-500">Họ và tên</p>
//                       <p className="mt-1 text-sm font-semibold text-slate-800">
//                         {selectedOrder.order_recipient_name}
//                       </p>
//                     </div>
//                   </div>

//                   <div className="flex items-start gap-3">
//                     <Phone className="mt-0.5 h-4 w-4 text-teal-700" />
//                     <div>
//                       <p className="text-xs text-slate-500">Số điện thoại</p>
//                       <p className="mt-1 text-sm font-semibold text-slate-800">
//                         {selectedOrder.order_recipient_phone}
//                       </p>
//                     </div>
//                   </div>

//                   <div className="flex items-start gap-3">
//                     <MapPin className="mt-0.5 h-4 w-4 text-teal-700" />
//                     <div>
//                       <p className="text-xs text-slate-500">Địa chỉ</p>
//                       <p className="mt-1 text-sm font-semibold leading-6 text-slate-800">
//                         {selectedOrder.order_address_line},{" "}
//                         {selectedOrder.order_ward},{" "}
//                         {selectedOrder.order_province}
//                       </p>
//                     </div>
//                   </div>
//                 </div>
//               </section>

//               {/* ========================================== */}
//               {/* PRODUCTS */}
//               {/* ========================================== */}

//               <section>
//                 <div className="mb-3 flex items-center justify-between">
//                   <h3 className="font-bold text-slate-800">Sản phẩm</h3>
//                   <span className="text-sm text-slate-500">
//                     {selectedOrder.order_item.reduce(
//                       (sum, item) => sum + Number(item.order_item_quantity),
//                       0,
//                     )}{" "}
//                     sản phẩm
//                   </span>
//                 </div>

//                 <div className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-100">
//                   {selectedOrder.order_item.map((item) => (
//                     <div
//                       key={item.order_item_id}
//                       className="flex gap-3 p-4 sm:gap-4"
//                     >
//                       {/* Product image */}
//                       <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-slate-50 sm:h-24 sm:w-24">
//                         {item.order_item_product_image ? (
//                           <img
//                             src={`/product/phone/${item.order_item_product_image}`}
//                             alt={item.order_item_product_name}
//                             className="h-full w-full object-contain"
//                           />
//                         ) : (
//                           <Package className="h-8 w-8 text-slate-300" />
//                         )}
//                       </div>

//                       {/* Product information */}
//                       <div className="min-w-0 flex-1">
//                         <p className="text-sm font-semibold text-slate-800">
//                           {item.order_item_product_name}
//                         </p>

//                         <p className="mt-1 text-xs text-slate-500">
//                           SKU: {item.order_item_sku}
//                         </p>

//                         {item.order_item_serial_number && (
//                           <p className="mt-1 text-xs text-slate-500">
//                             Serial: {item.order_item_serial_number}
//                           </p>
//                         )}

//                         {/* Direct promotion information */}
//                         {item.order_item_promotion_id != null && (
//                           <div className="mt-3 rounded-lg border border-emerald-100 bg-emerald-50 p-3">
//                             <div className="flex items-start gap-2">
//                               <Tag className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />

//                               <div className="min-w-0 flex-1">
//                                 <p className="text-xs font-semibold text-emerald-800">
//                                   Khuyến mãi trực tiếp
//                                 </p>

//                                 <p className="mt-1 text-sm font-semibold text-emerald-700">
//                                   {item.order_item_promotion_name ||
//                                     `Khuyến mãi #${item.order_item_promotion_id}`}
//                                 </p>

//                                 <p className="mt-1 text-xs text-emerald-700">
//                                   Mã khuyến mãi: #
//                                   {item.order_item_promotion_id}
//                                 </p>

//                                 <p className="mt-1 text-xs font-medium text-emerald-700">
//                                   Tiết kiệm:{" "}
//                                   {formatPrice(
//                                     item.order_item_direct_discount_amount,
//                                   )}
//                                 </p>
//                               </div>
//                             </div>
//                           </div>
//                         )}

//                         {/* Product price */}
//                         <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
//                           <div>
//                             <p className="text-xs text-slate-500">Đơn giá</p>
//                             <p className="mt-1 text-sm font-medium text-slate-700">
//                               {formatPrice(item.order_item_unit_price)}
//                               <span className="ml-2 text-slate-400">
//                                 × {item.order_item_quantity}
//                               </span>
//                             </p>
//                           </div>

//                           <div className="text-right">
//                             <p className="text-xs text-slate-500">
//                               Thành tiền
//                             </p>
//                             <p className="mt-1 text-sm font-bold text-slate-800">
//                               {formatPrice(item.order_item_subtotal)}
//                             </p>
//                           </div>
//                         </div>
//                       </div>
//                     </div>
//                   ))}
//                 </div>
//               </section>

//               {/* ========================================== */}
//               {/* PAYMENT */}
//               {/* ========================================== */}

//               <section>
//                 <h3 className="mb-3 font-bold text-slate-800">Thanh toán</h3>

//                 <div className="space-y-3 rounded-xl border border-slate-100 p-4">
//                   {/* Payment status */}
//                   <div className="flex items-center justify-between gap-3 text-sm">
//                     <span className="text-slate-500">Trạng thái</span>
//                     <span
//                       className={`rounded-full border px-3 py-1 text-xs font-semibold ${getPaymentStatusClass(
//                         selectedOrder.order_order_payment_status_id,
//                       )}`}
//                     >
//                       {paymentStatusMap[
//                         selectedOrder.order_order_payment_status_id
//                       ]}
//                     </span>
//                   </div>

//                   {/* Payment action */}
//                   {selectedOrder.order_order_payment_status_id === 1 &&
//                     selectedOrder.order_order_payment_method_id === 1 &&
//                     ![7, 8, 9].includes(selectedOrder.order_order_processing_status_id) && (
//                       <div className="rounded-xl border border-blue-100 bg-blue-50 px-4 py-3 text-sm text-blue-700">
//                         Đơn hàng sẽ được thanh toán khi nhận hàng.
//                       </div>
//                     )}
//                   {(canPay(selectedOrder) || hasAttempt(selectedOrder.order_id)) && (
//                     <div className="space-y-2 rounded-xl border border-slate-100 bg-slate-50 p-3">
//                       {renderPaymentAction(selectedOrder, true)}
//                       <p className="flex items-center justify-center gap-1.5 text-xs text-slate-500">
//                         <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-teal-600" />
//                         {hasAttempt(selectedOrder.order_id) ? "Kiểm tra trạng thái từ Payment Service" : "Chuyển hướng đến cổng thanh toán để xác thực giao dịch"}
//                       </p>
//                     </div>
//                   )}

//                   <div className="border-t border-slate-100 pt-3" />

//                   {/* Subtotal */}
//                   <div className="flex items-center justify-between gap-3 text-sm">
//                     <span className="text-slate-500">Tạm tính</span>
//                     <span className="font-medium text-slate-800">
//                       {formatPrice(selectedOrder.order_subtotal)}
//                     </span>
//                   </div>

//                   {/* Shipping fee */}
//                   <div className="flex items-center justify-between gap-3 text-sm">
//                     <span className="text-slate-500">Phí vận chuyển</span>
//                     <span className="font-medium text-slate-800">
//                       {formatPrice(selectedOrder.order_shipping_fee)}
//                     </span>
//                   </div>

//                   {/* Direct promotion discount */}
//                   <div className="flex items-start justify-between gap-3 text-sm">
//                     <div className="flex items-center gap-2 text-slate-500">
//                       <Tag className="h-4 w-4 text-emerald-600" />
//                       <span>Giảm giá trực tiếp</span>
//                     </div>

//                     <span className="font-medium text-emerald-600">
//                       -{" "}
//                       {formatPrice(
//                         selectedOrder.order_item.reduce(
//                           (sum, item) =>
//                             sum +
//                             Number(
//                               item.order_item_direct_discount_amount ?? 0,
//                             ),
//                           0,
//                         ),
//                       )}
//                     </span>
//                   </div>

//                   {/* Coupon information */}
//                   {selectedOrder.order_coupon_id != null && (
//                     <div className="rounded-xl border border-violet-100 bg-violet-50 p-3">
//                       <div className="flex items-start gap-2">
//                         <TicketPercent className="mt-0.5 h-4 w-4 shrink-0 text-violet-700" />

//                         <div className="min-w-0 flex-1">
//                           <p className="text-xs font-semibold text-violet-800">
//                             Coupon đã áp dụng
//                           </p>

//                           <p className="mt-1 text-sm font-semibold text-violet-700">
//                             {selectedOrder.order_coupon_name ||
//                               `Coupon #${selectedOrder.order_coupon_id}`}
//                           </p>

//                           <p className="mt-1 text-xs text-violet-700">
//                             Mã coupon: #{selectedOrder.order_coupon_id}
//                           </p>
//                         </div>
//                       </div>
//                     </div>
//                   )}

//                   {/* Coupon discount */}
//                   <div className="flex items-center justify-between gap-3 text-sm">
//                     <div className="flex items-center gap-2 text-slate-500">
//                       <TicketPercent className="h-4 w-4 text-violet-600" />
//                       <span>Giảm giá coupon</span>
//                     </div>

//                     <span className="font-medium text-emerald-600">
//                       -{" "}
//                       {formatPrice(
//                         selectedOrder.order_coupon_discount_amount,
//                       )}
//                     </span>
//                   </div>

//                   {/* Total discount */}
//                   <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-3 text-sm">
//                     <span className="font-semibold text-slate-600">
//                       Tổng giảm giá
//                     </span>
//                     <span className="font-bold text-emerald-600">
//                       - {formatPrice(selectedOrder.order_discount_amount)}
//                     </span>
//                   </div>

//                   {/* Total amount */}
//                   <div className="flex items-center justify-between border-t border-slate-200 pt-4">
//                     <span className="font-bold text-slate-800">
//                       Tổng cộng
//                     </span>
//                     <span className="text-xl font-bold text-rose-600">
//                       {formatPrice(selectedOrder.order_total_amount)}
//                     </span>
//                   </div>
//                 </div>
//               </section>
//             </div>

//             {/* Modal footer */}
//             <footer className="border-t border-slate-100 bg-white px-5 py-4 sm:px-6">
//               <button
//                 type="button"
//                 onClick={() => setSelectedOrder(null)}
//                 className="w-full rounded-xl bg-teal-700 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-800"
//               >
//                 Đóng
//               </button>
//             </footer>
//           </section>
//         </div>
//       )}
//     </main>
//   );
// }

"use client";

import { useEffect, useRef, useState } from "react";
import { isAxiosError } from "axios";
import {
  Package,
  CalendarDays,
  MapPin,
  Phone,
  UserRound,
  X,
  Truck,
  Store,
  CreditCard,
  Clock3,
  CheckCircle2,
  CircleX,
  Loader2,
  AlertTriangle,
  ShoppingBag,
  ReceiptText,
  ChevronRight,
  Tag,
  TicketPercent,
  ArrowUpRight,
  ShieldCheck,
  RefreshCw,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { customerOrderService } from "@/lib/axios/services/customer-services/order_service";
import { customerPaymentService } from "@/lib/axios/services/customer-services/payment_service";

// ==========================================
// TYPES
// ==========================================

type OrderItem = {
  order_item_id: number;
  order_item_order_id: number;
  order_item_sku: string;
  order_item_serial_number: string | null;
  order_item_product_name: string;
  order_item_product_image: string | null;
  order_item_unit_price: string;
  order_item_quantity: number;
  order_item_subtotal: string;

  // Khuyến mãi trực tiếp theo SKU
  order_item_promotion_id: number | null;
  order_item_promotion_name: string | null;
  order_item_direct_discount_amount: string | null;
};

type Order = {
  order_id: number;
  order_code: string;
  order_user_id: number;

  order_order_processing_status_id: number;
  order_order_payment_status_id: number;
  order_order_delivery_method_id: number;
  order_order_payment_method_id: number;

  order_recipient_name: string;
  order_recipient_phone: string;
  order_address_line: string;
  order_ward: string;
  order_province: string;

  order_subtotal: string;
  order_shipping_fee: string;
  order_discount_amount: string;
  order_total_amount: string;

  // Coupon áp dụng cho toàn đơn hàng
  order_coupon_id: number | null;
  order_coupon_name: string | null;
  order_coupon_discount_amount: string | null;

  order_created_at: string;
  order_updated_at: string;

  order_item: OrderItem[];
};

// ==========================================
// STATUS MAP
// ==========================================

const processingStatusMap: Record<number, string> = {
  1: "Chờ xác nhận",
  2: "Đã xác nhận",
  3: "Đang xử lý",
  4: "Sẵn sàng nhận hàng",
  5: "Đang giao hàng",
  6: "Đã giao hàng",
  7: "Hoàn thành",
  8: "Đã hủy",
  9: "Thất bại",
};

const paymentStatusMap: Record<number, string> = {
  1: "Chưa thanh toán",
  2: "Đã thanh toán",
};

const deliveryMethodMap: Record<number, string> = {
  1: "Giao hàng tận nơi",
  2: "Nhận tại cửa hàng",
};

const paymentMethodMap: Record<number, string> = {
  1: "COD (Thanh toán khi nhận hàng)",
  2: "MOMO (Thanh toán qua ví điện tử MOMO)",
  3: "VNPay (Thanh toán qua cổng VNPay)",
};

// ==========================================
// HELPERS
// ==========================================

const formatPrice = (price: string | number | null | undefined) =>
  `${Number(price ?? 0).toLocaleString("vi-VN")} ₫`;

const formatDate = (date: string) =>
  new Date(date).toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

const getProcessingStatusClass = (statusId: number) => {
  switch (statusId) {
    case 1:
      return "border-amber-200 bg-amber-50 text-amber-700";
    case 2:
      return "border-blue-200 bg-blue-50 text-blue-700";
    case 3:
      return "border-indigo-200 bg-indigo-50 text-indigo-700";
    case 4:
      return "border-violet-200 bg-violet-50 text-violet-700";
    case 5:
      return "border-orange-200 bg-orange-50 text-orange-700";
    case 6:
      return "border-cyan-200 bg-cyan-50 text-cyan-700";
    case 7:
      return "border-emerald-200 bg-emerald-50 text-emerald-700";
    case 8:
    case 9:
      return "border-red-200 bg-red-50 text-red-700";
    default:
      return "border-slate-200 bg-slate-50 text-slate-700";
  }
};

const getPaymentStatusClass = (statusId: number) => {
  switch (statusId) {
    case 2:
      return "border-emerald-200 bg-emerald-50 text-emerald-700";
    default:
      return "border-amber-200 bg-amber-50 text-amber-700";
  }
};

function ProcessingStatusIcon({ statusId }: { statusId: number }) {
  if (statusId === 7) return <CheckCircle2 className="h-4 w-4" />;
  if (statusId === 8 || statusId === 9)
    return <CircleX className="h-4 w-4" />;
  if (statusId === 1 || statusId === 2)
    return <Clock3 className="h-4 w-4" />;
  return <Loader2 className="h-4 w-4" />;
}

// ==========================================
// PAYMENT HELPERS & TOAST
// ==========================================

type PaymentAttempt = {
  orderId: number;
  orderCode: string;
  transactionCode: string;
  methodId: number;
  createdAt: number;
};

type Toast = {
  kind: "success" | "error" | "pending";
  title: string;
  message: string;
  orderCode?: string;
  canRefresh?: boolean;
};

const PAYMENT_POLL_LIMIT = 6;
const PAYMENT_POLL_INTERVAL_MS = 2000;

// Lưu riêng các giao dịch theo mã giao dịch, không khóa toàn bộ tài khoản.
const paymentStorageKey = (userId: string) =>
  `customer-payment-attempts:${userId}`;
const legacyPaymentStorageKey = (userId: string) =>
  `customer-payment-attempt:${userId}`;

function isPaymentAttempt(value: unknown): value is PaymentAttempt {
  if (!value || typeof value !== "object") return false;
  const item = value as PaymentAttempt;
  return Number.isSafeInteger(item.orderId) && item.orderId > 0 &&
    typeof item.orderCode === "string" &&
    typeof item.transactionCode === "string" && !!item.transactionCode.trim() &&
    [2, 3].includes(item.methodId) && Number.isFinite(item.createdAt);
}

function readPaymentAttempts(userId: string): PaymentAttempt[] {
  const attempts = new Map<string, PaymentAttempt>();
  try {
    const raw = sessionStorage.getItem(paymentStorageKey(userId));
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) {
      for (const item of parsed) {
        if (isPaymentAttempt(item)) attempts.set(item.transactionCode, item);
      }
    }
  } catch (error) {
    console.error("READ PAYMENT ATTEMPTS ERROR:", error);
  }
  // Chuyển dữ liệu từ phiên bản cũ; không xóa giao dịch chưa xác nhận.
  try {
    const key = legacyPaymentStorageKey(userId);
    const raw = sessionStorage.getItem(key);
    if (raw) {
      const item: unknown = JSON.parse(raw);
      if (isPaymentAttempt(item) && !attempts.has(item.transactionCode)) {
        attempts.set(item.transactionCode, item);
      }
      sessionStorage.setItem(paymentStorageKey(userId), JSON.stringify([...attempts.values()]));
      sessionStorage.removeItem(key);
    }
  } catch (error) {
    console.error("MIGRATE PAYMENT ATTEMPT ERROR:", error);
  }
  return [...attempts.values()];
}

function savePaymentAttempt(userId: string, attempt: PaymentAttempt): PaymentAttempt[] {
  const attempts = readPaymentAttempts(userId).filter(
    (item) => item.transactionCode !== attempt.transactionCode,
  );
  attempts.push(attempt);
  sessionStorage.setItem(paymentStorageKey(userId), JSON.stringify(attempts));
  return attempts;
}

function removePaymentAttempt(userId: string, transactionCode: string): PaymentAttempt[] {
  const attempts = readPaymentAttempts(userId).filter(
    (item) => item.transactionCode !== transactionCode,
  );
  sessionStorage.setItem(paymentStorageKey(userId), JSON.stringify(attempts));
  return attempts;
}

function getPaymentReturn() {
  const params = new URLSearchParams(window.location.search);
  if (params.has("vnp_TxnRef") || params.has("vnp_ResponseCode")) {
    return {
      methodId: 3,
      transactionCode: params.get("vnp_TxnRef"),
    };
  }
  if (params.has("resultCode") && (params.has("orderId") || params.has("requestId"))) {
    return {
      methodId: 2,
      transactionCode: params.get("orderId") || params.get("requestId"),
    };
  }
  return null;
}

function cleanPaymentReturn() {
  const url = new URL(window.location.href);
  const momoKeys = ["partnerCode", "orderId", "requestId", "amount", "orderInfo",
    "orderType", "transId", "resultCode", "message", "payType", "responseTime",
    "extraData", "signature", "paymentOption"];
  const returned = getPaymentReturn();
  if (!returned) return;
  for (const key of Array.from(url.searchParams.keys())) {
    if (returned.methodId === 3 ? key.startsWith("vnp_") : momoKeys.includes(key)) {
      url.searchParams.delete(key);
    }
  }
  window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
}

type ServiceName = "Order Service" | "Payment Service";

// Phân biệt lỗi kết nối với lỗi nghiệp vụ. Không khẳng định container bị tắt
// chỉ từ Network Error vì NGINX, CORS hoặc mạng cũng có thể là nguyên nhân.
function getErrorMessage(error: unknown, fallback: string, service: ServiceName): string {
  const prefix = `${service}: `;
  const offline = typeof navigator !== "undefined" && navigator.onLine === false;
  if (isAxiosError(error)) {
    const status = error.response?.status;
    if (!error.response) {
      if (offline) return prefix + "Thiết bị đang mất kết nối mạng. Vui lòng kiểm tra Internet và thử lại.";
      if (["ECONNABORTED", "ETIMEDOUT"].includes(error.code ?? "")) {
        return prefix + "Yêu cầu quá thời gian chờ phản hồi. Vui lòng thử lại sau.";
      }
      return prefix + "Không thể kết nối đến dịch vụ. Dịch vụ hoặc API Gateway có thể đang tạm gián đoạn. Vui lòng thử lại sau.";
    }
    if (status === 401) return prefix + "Phiên đăng nhập đã hết hạn hoặc không hợp lệ. Vui lòng đăng nhập lại.";
    if (status === 403) return prefix + "Bạn không có quyền thực hiện thao tác này.";
    if (status === 408 || status === 504) return prefix + "Quá thời gian chờ phản hồi từ hệ thống. Vui lòng thử lại sau.";
    if (status === 429) return prefix + "Có quá nhiều yêu cầu. Vui lòng thử lại sau ít phút.";
    if (status === 502 || status === 503) return prefix + "Dịch vụ tạm thời không khả dụng hoặc API Gateway không kết nối được. Vui lòng thử lại sau.";
    if (status != null && status >= 500) return prefix + "Hệ thống gặp lỗi khi xử lý yêu cầu. Vui lòng thử lại sau.";
    // Giữ lại nội dung lỗi nghiệp vụ do NestJS trả về.
    const message: unknown = error.response.data?.message;
    if (typeof message === "string" && message.trim()) return prefix + message.trim();
    if (Array.isArray(message)) {
      const details = message.filter((item): item is string => typeof item === "string" && !!item.trim());
      if (details.length) return prefix + details.join(". ");
    }
    if (status === 400 || status === 422) return prefix + "Dữ liệu yêu cầu không hợp lệ.";
    if (status === 404) return prefix + "Không tìm thấy dữ liệu hoặc đường dẫn API.";
    if (status === 409) return prefix + "Dữ liệu đã thay đổi hoặc đang xung đột. Vui lòng kiểm tra lại.";
    return prefix + fallback;
  }
  // Một số Axios interceptor có thể chỉ chuyển tiếp Error thông thường.
  if (error instanceof Error && /network error|failed to fetch|load failed|econnrefused/i.test(error.message)) {
    return prefix + (offline ? "Thiết bị đang mất kết nối mạng." : "Không thể kết nối đến dịch vụ hoặc API Gateway. Vui lòng thử lại sau.");
  }
  if (error instanceof Error && /timeout|timed out/i.test(error.message)) return prefix + "Quá thời gian chờ phản hồi. Vui lòng thử lại sau.";
  return prefix + (error instanceof Error && error.message ? error.message : fallback);
}

function isUncertainRequest(error: unknown): boolean {
  if (!isAxiosError(error)) return true;
  const status = error.response?.status;
  return status == null || status === 408 || status >= 500;
}

const canPay = (order: Order) =>
  [2, 3].includes(order.order_order_payment_method_id) &&
  order.order_order_payment_status_id === 1 &&
  ![7, 8, 9].includes(order.order_order_processing_status_id);

function PaymentButton({ order, busy, disabled, onClick, fullWidth = false }: {
  order: Order;
  busy: boolean;
  disabled: boolean;
  onClick: () => void;
  fullWidth?: boolean;
}) {
  const isMomo = order.order_order_payment_method_id === 2;
  const provider = isMomo ? "MoMo" : "VNPAY";
  return (
    <button
      type="button"
      disabled={disabled || busy}
      onClick={onClick}
      className={`group inline-flex items-center justify-between gap-3 rounded-xl px-4 py-2.5 text-left text-white shadow-sm transition focus-visible:outline-none focus-visible:ring-4 disabled:cursor-not-allowed disabled:opacity-60 ${fullWidth ? "w-full" : ""} ${isMomo ? "bg-[#a50064] hover:bg-[#890052] focus-visible:ring-pink-200" : "bg-[#005baa] hover:bg-[#004985] focus-visible:ring-blue-200"}`}
    >
      <span className="flex items-center gap-2.5">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/15">
          {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <CreditCard className="h-5 w-5" />}
        </span>
        <span className="min-w-0">
          <span className="block text-sm font-bold leading-5">
            {busy ? "Đang tạo giao dịch..." : `Thanh toán qua ${provider}`}
          </span>
          <span className="mt-0.5 block text-xs font-medium text-white/85">{formatPrice(order.order_total_amount)}</span>
        </span>
      </span>
      {!busy && <ArrowUpRight className="h-4 w-4 shrink-0 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />}
    </button>
  );
}

function PaymentToast({ toast, onClose, onRefresh, refreshDisabled }: {
  toast: Toast;
  onClose: () => void;
  onRefresh: () => void;
  refreshDisabled: boolean;
}) {
  const style = {
    success: { icon: CheckCircle2, bar: "bg-emerald-500", iconClass: "bg-emerald-50 text-emerald-600", border: "border-emerald-100" },
    error: { icon: CircleX, bar: "bg-rose-500", iconClass: "bg-rose-50 text-rose-600", border: "border-rose-100" },
    pending: { icon: Clock3, bar: "bg-amber-400", iconClass: "bg-amber-50 text-amber-600", border: "border-amber-100" },
  }[toast.kind];
  const Icon = style.icon;
  return (
    <aside className="pointer-events-none fixed inset-x-3 top-4 z-[100] sm:left-auto sm:right-6 sm:top-6 sm:w-[400px]">
      <div role={toast.kind === "error" ? "alert" : "status"} aria-live={toast.kind === "error" ? "assertive" : "polite"} className={`pointer-events-auto relative overflow-hidden rounded-2xl border bg-white shadow-2xl shadow-slate-900/15 ${style.border}`}>
        <div className={`absolute inset-y-0 left-0 w-1 ${style.bar}`} />
        <div className="flex items-start gap-3 p-4 pl-5">
          <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${style.iconClass}`}>
            <Icon className="h-6 w-6" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-slate-900">{toast.title}</p>
            {toast.orderCode && <p className="mt-0.5 text-xs font-semibold text-slate-500">Đơn hàng #{toast.orderCode}</p>}
            <p className="mt-1.5 break-words text-sm leading-5 text-slate-600">{toast.message}</p>
            {toast.canRefresh && (
              <button type="button" onClick={onRefresh} disabled={refreshDisabled} className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-teal-50 px-3 py-1.5 text-xs font-bold text-teal-700 transition hover:bg-teal-100 disabled:cursor-not-allowed disabled:opacity-60">
                <RefreshCw className="h-3.5 w-3.5" /> Kiểm tra lại
              </button>
            )}
          </div>
          <button type="button" onClick={onClose} aria-label="Đóng thông báo" className="-mr-1 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700">
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </aside>
  );
}

// ==========================================
// COMPONENT
// ==========================================

export default function OrdersPage() {
  const router = useRouter();

  const [orders, setOrders] = useState<Order[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Order | null>(null);

  const [loading, setLoading] = useState(true);
  const [refreshingOrders, setRefreshingOrders] = useState(false);
  const [hasLoadedOrders, setHasLoadedOrders] = useState(false);
  const [cancelLoading, setCancelLoading] = useState(false);

  const [error, setError] = useState("");
  const [toast, setToast] = useState<Toast | null>(null);
  const [payingOrderId, setPayingOrderId] = useState<number | null>(null);
  const [attempts, setAttempts] = useState<PaymentAttempt[]>([]);
  const [checkingCodes, setCheckingCodes] = useState<string[]>([]);
  const [attemptNotes, setAttemptNotes] = useState<Record<string, string>>({});
  const requestedOrderId = useRef<number | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const paymentInFlight = useRef(false);

  // Toast thành công/thất bại tự đóng; trạng thái chờ giữ lại để kiểm tra.
  useEffect(() => {
    if (!toast || toast.kind === "pending" || toast.canRefresh) return;
    const timer = window.setTimeout(() => setToast(null), 6500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Khôi phục khi người dùng quay lại bằng nút Back (bfcache).
  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      paymentInFlight.current = false;
      setPayingOrderId(null);
      setRefreshKey((value) => value + 1);
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  // ==========================================
  // AUTHENTICATION
  // ==========================================

  useEffect(() => {
    if (!sessionStorage.getItem("userId")) {
      router.replace("/customer/login");
    }
  }, [router]);

  // ==========================================
  // FETCH ORDERS & VERIFY PAYMENT RETURN
  // ==========================================

  const requestPaymentCheck = (orderId: number | null = null) => {
    if (paymentInFlight.current || cancelLoading || refreshingOrders) return;
    setRefreshingOrders(true);
    requestedOrderId.current = orderId;
    setRefreshKey((value) => value + 1);
  };

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const timers = new Map<number, () => void>();
    const currentUserId = sessionStorage.getItem("userId");
    if (!currentUserId) { setLoading(false); setRefreshingOrders(false); return; }
    const userId: string = currentUserId;
    const targetOrderId = requestedOrderId.current;
    requestedOrderId.current = null;
    const stored = readPaymentAttempts(userId);
    setAttempts(stored);
    const returned = getPaymentReturn();
    // Return URL chỉ dùng để định vị giao dịch, không tin mã kết quả từ URL.
    const returnedCode = returned?.transactionCode?.trim();
    const knownReturn = stored.find((item) => item.transactionCode === returnedCode && item.methodId === returned?.methodId);
    if (knownReturn) cleanPaymentReturn();

    type CheckTarget = {
      transactionCode: string;
      methodId: number;
      attempt?: PaymentAttempt;
      fromReturn?: boolean;
    };
    const targets: CheckTarget[] = stored
      .map((item) => ({ transactionCode: item.transactionCode, methodId: item.methodId, attempt: item, fromReturn: item === knownReturn }));
    if (returned && returnedCode && !knownReturn && !stored.some((item) => item.transactionCode === returnedCode)) {
      targets.unshift({ transactionCode: returnedCode, methodId: returned.methodId, fromReturn: true });
    }
    setCheckingCodes(targets.map((item) => item.transactionCode));
    const focusCode = targets.find((item) => item.attempt?.orderId === targetOrderId)?.transactionCode ??
      targets.find((item) => item.fromReturn)?.transactionCode ?? targets[0]?.transactionCode;

    const pause = () => new Promise<void>((resolve) => {
      const timer = window.setTimeout(() => { timers.delete(timer); resolve(); }, PAYMENT_POLL_INTERVAL_MS);
      timers.set(timer, resolve);
    });

    // Tách trạng thái đơn hàng khỏi trạng thái giao dịch. Tránh response cũ
    // ghi đè response mới khi nhiều giao dịch được kiểm tra cùng lúc.
    let orderRequestVersion = 0;
    let latestOrderList: Order[] | null = null;
    const refreshOrders = async (): Promise<Order[] | null> => {
      const version = ++orderRequestVersion;
      if (active) setRefreshingOrders(true);
      try {
        const data: Order[] = await customerOrderService.getOrderList();
        if (!active) return null;
        if (!Array.isArray(data) || data.some((order) => !order || !Array.isArray(order.order_item))) {
          throw new Error("Dữ liệu danh sách đơn hàng trả về không hợp lệ. Vui lòng thử lại sau.");
        }
        if (version !== orderRequestVersion) return data;
        latestOrderList = data;
        setOrders(data);
        setHasLoadedOrders(true);
        setSelectedOrder((current) => current
          ? data.find((item) => item.order_id === current.order_id) ?? null : null);
        setError("");
        return data;
      } catch (err) {
        if (active && version === orderRequestVersion) {
          console.error("GET ORDERS ERROR:", err);
          setError(getErrorMessage(err, "Không thể tải danh sách đơn hàng. Vui lòng thử lại.", "Order Service"));
        }
        return null;
      } finally {
        if (active && version === orderRequestVersion) {
          setLoading(false);
          setRefreshingOrders(false);
        }
      }
    };

    const publish = (target: CheckTarget, nextToast: Toast, showNotification = true) => {
      if (!active) return;
      setAttemptNotes((current) => ({ ...current, [target.transactionCode]: nextToast.title }));
      if (showNotification && target.transactionCode === focusCode && !paymentInFlight.current) setToast(nextToast);
    };

    const checkTransaction = async (target: CheckTarget) => {
      let attempt = target.attempt;
      let lastError = "";
      let confirmedToast: Toast | null = null;
      const code = target.transactionCode;
      // Kiểm tra trong nền: chỉ hiển thị trạng thái tại đơn hàng, không bật toast chờ.
      setAttemptNotes((current) => ({ ...current, [code]: "Đang kiểm tra thanh toán" }));
      if (attempt && code === focusCode && !paymentInFlight.current) {
        const orderCode = attempt.orderCode;
        setToast((current) => current?.kind === "pending" && current.orderCode === orderCode ? null : current);
      }
      try {
        for (let i = 0; i < PAYMENT_POLL_LIMIT && active; i++) {
          try {
            const result = await customerPaymentService.getTransactionStatus(code, controller.signal);
            if (!active) return;
            if (result.transactionCode !== code ||
                result.paymentMethod !== (target.methodId === 2 ? "MOMO" : "VNPAY") ||
                !Number.isSafeInteger(result.orderId) || result.orderId <= 0 ||
                (attempt && result.orderId !== attempt.orderId) ||
                !["UNPAID", "PAID"].includes(result.paymentStatus)) {
              throw new Error("Thông tin giao dịch trả về không khớp.");
            }
            lastError = "";

            if (!attempt) {
              // API đã kiểm tra JWT và quyền sở hữu. Chỉ lưu giao dịch sau xác thực.
              attempt = {
                orderId: result.orderId,
                orderCode: latestOrderList?.find((item) => item.order_id === result.orderId)?.order_code ?? String(result.orderId),
                transactionCode: code,
                methodId: target.methodId,
                createdAt: Date.now(),
              };
              setAttempts(savePaymentAttempt(userId, attempt));
            }
            if (target.fromReturn) {
              if (getPaymentReturn()?.transactionCode === code) cleanPaymentReturn();
            }
            const orderCode = attempt.orderCode;
            confirmedToast = null;
            switch (result.transactionStatus) {
              case "SUCCESS":
                confirmedToast = { kind: "success", title: "Thanh toán thành công!", message: `Giao dịch ${formatPrice(result.amount)} đã được xác nhận. Cảm ơn bạn đã mua sắm!`, orderCode };
                break;
              case "FAILED":
              case "CANCELLED":
                confirmedToast = {
                  kind: "error",
                  title: result.transactionStatus === "FAILED" ? "Thanh toán thất bại" : "Giao dịch đã bị hủy",
                  message: result.paymentStatus === "PAID"
                    ? "Giao dịch này không thành công, nhưng đơn hàng đã được thanh toán bằng giao dịch khác."
                    : "Giao dịch không thành công. Bạn có thể yêu cầu thanh toán lại nếu tài khoản chưa bị trừ tiền.",
                  orderCode,
                };
                break;
              case "EXPIRED":
                // EXPIRED nội bộ không phải xác nhận cổng thanh toán chưa thu tiền.
                publish(target, { kind: "pending", title: "Giao dịch đã hết hạn", message: "Cần xác minh kết quả với cổng thanh toán trước khi thử lại đơn hàng này. Bạn vẫn có thể thanh toán các đơn hàng khác.", orderCode, canRefresh: true });
                if (result.paymentStatus === "PAID") await refreshOrders();
                return;
              case "PENDING":
                break;
              default:
                throw new Error("Trạng thái giao dịch không được hỗ trợ.");
            }

            if (result.paymentStatus === "PAID" || result.transactionStatus === "SUCCESS") {
              if (confirmedToast) publish(target, confirmedToast);
              const list = await refreshOrders();
              if (!active) return;
              const order = list?.find((item) => item.order_id === result.orderId);
              // Không mở lại nút trả tiền trong thời gian RabbitMQ đồng bộ PAID.
              if (confirmedToast && order?.order_order_payment_status_id === 2) {
                setAttempts(removePaymentAttempt(userId, code));
                return;
              }
            } else if (confirmedToast && result.paymentStatus === "UNPAID") {
              // FAILED/CANCELLED đã được backend xác nhận: không còn khóa lần thử này.
              publish(target, confirmedToast);
              await refreshOrders();
              if (!active) return;
              setAttempts(removePaymentAttempt(userId, code));
              return;
            }
          } catch (err) {
            if (!active) return;
            lastError = getErrorMessage(err, "Không thể kiểm tra trạng thái giao dịch.", "Payment Service");
            console.warn("GET TRANSACTION STATUS ERROR:", err);
            // 400/401/403/404 không nên lặp lại liên tục; giữ giao dịch để kiểm tra lại.
            if (isAxiosError(err) && [400, 401, 403, 404].includes(err.response?.status ?? 0)) break;
          }
          if (i < PAYMENT_POLL_LIMIT - 1 && active) await pause();
        }
        if (!active) return;
        if (confirmedToast) {
          publish(target, { ...confirmedToast, message: `${confirmedToast.message} Trạng thái đơn hàng đang được đồng bộ. Không thanh toán lại đơn này.`, canRefresh: true });
        } else if (lastError) {
          // Không hiện toast lỗi kết nối lặp lại cho giao dịch đã lưu.
          // Vẫn giữ giao dịch và nút kiểm tra riêng để tránh thanh toán trùng.
          setAttemptNotes((current) => ({ ...current, [code]: "Giao dịch chưa được xác minh" }));
          // Giao dịch quay về chưa gắn với đơn nào vẫn cần cảnh báo an toàn.
          if (!attempt && target.fromReturn && code === focusCode && !paymentInFlight.current) {
            setToast({ kind: "pending", title: "Giao dịch chưa được xác minh", message: "Nếu tài khoản đã bị trừ tiền, không thanh toán lại trước khi xác nhận kết quả giao dịch.", canRefresh: true });
          }
        } else {
          publish(target, {
            kind: "pending",
            title: "Đang chờ xác nhận thanh toán",
            message: "Payment Service chưa xác nhận kết quả cuối cùng. Bạn có thể kiểm tra lại hoặc thanh toán đơn hàng khác.",
            orderCode: attempt?.orderCode,
            canRefresh: true,
          }, !attempt);
        }
      } finally {
        if (active) setCheckingCodes((current) => current.filter((item) => item !== code));
      }
    };

    const load = async () => {
      await refreshOrders();
      if (!active) return;
      if (returned && !returnedCode) {
        setToast({ kind: "pending", title: "Không tìm thấy mã giao dịch", message: "Không thể xác minh giao dịch từ đường dẫn quay về. Vui lòng kiểm tra trạng thái đơn hàng hoặc liên hệ hỗ trợ nếu đã bị trừ tiền.", canRefresh: true });
      }
      await Promise.all(targets.map(checkTransaction));
    };
    void load().catch((err) => {
      if (active) {
        console.error("PAYMENT CHECK ERROR:", err);
        setCheckingCodes([]);
      }
    });
    return () => {
      active = false;
      controller.abort();
      for (const [timer, resolve] of timers) { window.clearTimeout(timer); resolve(); }
      timers.clear();
    };
  }, [refreshKey]);

  // ==========================================
  // PAYMENT
  // ==========================================

  const hasAttempt = (orderId: number) => attempts.some((item) => item.orderId === orderId);
  const isChecking = (orderId: number) => attempts.some((item) =>
    item.orderId === orderId && checkingCodes.includes(item.transactionCode));

  const handlePayment = async (order: Order) => {
    if (paymentInFlight.current || cancelLoading || error || refreshingOrders || !canPay(order)) return;
    const userId = sessionStorage.getItem("userId");
    if (!userId) { router.replace("/customer/login"); return; }

    // Chỉ kiểm tra giao dịch cũ thuộc CHÍNH đơn hàng đang chọn.
    // Không dùng sessionStorage để khóa các đơn hàng khác.
    const previous = readPaymentAttempts(userId).filter((item) => item.orderId === order.order_id);
    if (previous.length > 0) {
      if (!isChecking(order.order_id)) requestPaymentCheck(order.order_id);
      return;
    }

    paymentInFlight.current = true;
    setPayingOrderId(order.order_id);
    setToast(null);
    let redirecting = false;
    try {
      const data = await customerPaymentService.createPayment({
        order_id: order.order_id,
        payment_method_id: order.order_order_payment_method_id,
      });
      if (!data.payUrl || !data.transaction?.transaction_code) {
        throw new Error("Không nhận được đường dẫn hoặc mã giao dịch thanh toán.");
      }
      const url = new URL(data.payUrl);
      if (url.protocol !== "https:") throw new Error("Đường dẫn thanh toán không hợp lệ.");
      const attempt: PaymentAttempt = {
        orderId: order.order_id,
        orderCode: order.order_code,
        transactionCode: data.transaction.transaction_code,
        methodId: order.order_order_payment_method_id,
        createdAt: Date.now(),
      };
      setAttempts(savePaymentAttempt(userId, attempt));
      window.location.assign(url.href);
      redirecting = true;
    } catch (err) {
      console.error("PAYMENT ERROR:", err);
      const uncertain = isUncertainRequest(err);
      setToast({
        kind: "error",
        title: uncertain ? "Chưa thể xác nhận yêu cầu thanh toán" : "Không thể khởi tạo thanh toán",
        message: getErrorMessage(err, "Vui lòng thử lại sau.", "Payment Service") +
          (uncertain ? " Hãy kiểm tra trạng thái đơn hàng và giao dịch trước khi thử thanh toán lại; không thanh toán lại nếu đã bị trừ tiền." : ""),
        orderCode: order.order_code,
        canRefresh: uncertain,
      });
    } finally {
      if (!redirecting) { paymentInFlight.current = false; setPayingOrderId(null); }
    }
  };

  // Mỗi đơn có nút kiểm tra riêng; khi giao dịch kết thúc, nút thanh toán tự hiện lại.
  const renderPaymentAction = (order: Order, fullWidth = false) => {
    const pending = attempts.filter((item) => item.orderId === order.order_id);
    if (pending.length > 0) {
      const busy = isChecking(order.order_id);
      const note = attemptNotes[pending[pending.length - 1].transactionCode] ?? "Giao dịch đang chờ xác nhận";
      return (
        <div className={`flex flex-col gap-1 ${fullWidth ? "w-full" : ""}`}>
          <button type="button" disabled={busy || payingOrderId !== null || cancelLoading || refreshingOrders}
            onClick={() => requestPaymentCheck(order.order_id)}
            className={`inline-flex items-center justify-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm font-semibold text-amber-800 hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-60 ${fullWidth ? "w-full" : ""}`}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
            {busy ? "Đang kiểm tra..." : "Kiểm tra thanh toán"}
          </button>
          <p className="text-center text-xs text-slate-500">{note}</p>
        </div>
      );
    }
    if (!canPay(order)) return null;
    return <PaymentButton order={order} busy={payingOrderId === order.order_id}
      disabled={payingOrderId !== null || cancelLoading || !!error || refreshingOrders}
      onClick={() => void handlePayment(order)} fullWidth={fullWidth} />;
  };

  // ==========================================
  // CANCEL ORDER
  // ==========================================

  const handleCancelOrder = async () => {
    if (!cancelTarget || cancelLoading || paymentInFlight.current || error || refreshingOrders || hasAttempt(cancelTarget.order_id)) return;

    try {
      setCancelLoading(true);
      setToast(null);

      const response = await customerOrderService.cancelOrder(
        cancelTarget.order_id,
      );

      const canceledOrderId = cancelTarget.order_id;

      setOrders((current) =>
        current.map((order) =>
          order.order_id === canceledOrderId
            ? { ...order, order_order_processing_status_id: 8 }
            : order,
        ),
      );

      setSelectedOrder((current) =>
        current?.order_id === canceledOrderId
          ? { ...current, order_order_processing_status_id: 8 }
          : current,
      );

      setCancelTarget(null);
      setToast({ kind: "success", title: "Hủy đơn hàng thành công", message: response?.message || "Đơn hàng đã được hủy.", orderCode: cancelTarget.order_code });
    } catch (err) {
      console.error("CANCEL ORDER ERROR:", err);
      const uncertain = isUncertainRequest(err);
      const message = getErrorMessage(err, "Vui lòng thử lại.", "Order Service");
      if (uncertain) {
        setError(message);
        setCancelTarget(null);
      }
      setToast({
        kind: "error",
        title: uncertain ? "Chưa thể xác nhận kết quả hủy đơn" : "Không thể hủy đơn hàng",
        message: message + (uncertain ? " Vui lòng tải lại danh sách để kiểm tra trạng thái trước khi hủy lại." : ""),
        orderCode: cancelTarget.order_code,
        canRefresh: uncertain,
      });
    } finally {
      setCancelLoading(false);
    }
  };

  const canCancel = (order: Order) =>
    order.order_order_processing_status_id === 1 &&
    order.order_order_payment_status_id === 1 &&
    !hasAttempt(order.order_id) && payingOrderId === null && !error && !refreshingOrders;

  // ==========================================
  // LOADING
  // ==========================================

  if (loading) {
    return (
      <main className="flex min-h-[60vh] items-center justify-center bg-[#f6f8fb] px-4">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-9 w-9 animate-spin text-teal-700" />
          <p className="text-sm font-medium text-slate-500">
            Đang tải đơn hàng...
          </p>
        </div>
      </main>
    );
  }

  // ==========================================
  // RENDER
  // ==========================================

  return (
    <main className="order-page min-h-screen bg-[#f6f8fb] px-4 py-8 text-slate-800 [color-scheme:light] sm:px-6 lg:py-10">
      <style>{`
        .order-page .order-list-scroll {
          max-height: min(760px, 72vh);
          overflow-y: auto;
          overflow-x: hidden;
          scrollbar-width: thin;
          scrollbar-color: #a8d0cc transparent;
          scrollbar-gutter: stable;
          overscroll-behavior-y: contain;
        }
        .order-page .order-list-scroll::-webkit-scrollbar,
        .order-page .order-detail-scroll::-webkit-scrollbar { width: 7px; }
        .order-page .order-list-scroll::-webkit-scrollbar-thumb,
        .order-page .order-detail-scroll::-webkit-scrollbar-thumb {
          background: #a8d0cc; border-radius: 10px;
        }
        .order-page .order-detail-scroll {
          scrollbar-width: thin; scrollbar-color: #a8d0cc transparent;
        }
        .order-page .order-list-scroll:focus-visible {
          outline: 2px solid #16817c; outline-offset: 3px;
        }
        @media (max-width: 639px) {
          .order-page .order-list-scroll { max-height: min(680px, 72vh); }
        }
        @keyframes orderEnter {
          from { opacity: 0; transform: translateY(5px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @media (prefers-reduced-motion: no-preference) {
          .order-page .order-enter { animation: orderEnter 220ms ease-out both; }
        }
      `}</style>
      {toast && <PaymentToast toast={toast} onClose={() => setToast(null)} onRefresh={() => requestPaymentCheck()} refreshDisabled={refreshingOrders || payingOrderId !== null || cancelLoading} />}
      <div className="mx-auto max-w-6xl">
        {/* Header */}
        <div className="mb-7">
          <div className="mb-3 flex items-center gap-2 text-sm text-slate-500">
            <button type="button" onClick={() => router.push("/customer/home")} className="transition hover:text-teal-700">Trang chủ</button>
            <ChevronRight className="h-4 w-4" />
            <span className="font-medium text-teal-700">Đơn hàng</span>
          </div>

          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <div className="mb-2 flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-teal-50 text-teal-700">
                  <ShoppingBag className="h-5 w-5" />
                </span>
                <h1 className="text-2xl font-bold tracking-tight text-slate-800 sm:text-3xl">
                  Đơn hàng của tôi
                </h1>
              </div>
              <p className="text-sm text-slate-500">
                Theo dõi trạng thái và quản lý các đơn hàng của bạn.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="rounded-xl border border-teal-100 bg-white px-4 py-3 text-sm shadow-sm">
                <span className="text-slate-500">{error && hasLoadedOrders ? "Số đơn lần tải trước: " : "Tổng số đơn hàng: "}</span>
                <span className="font-semibold text-teal-700">{hasLoadedOrders ? orders.length : "Chưa xác định"}</span>
              </div>
              <button type="button" disabled={refreshingOrders || payingOrderId !== null || cancelLoading} onClick={() => requestPaymentCheck()}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-teal-700 shadow-sm transition hover:bg-teal-50 disabled:cursor-not-allowed disabled:text-slate-500">
                <RefreshCw className={`h-4 w-4 ${refreshingOrders ? "animate-spin" : ""}`} />
                {refreshingOrders ? "Đang tải..." : "Làm mới"}
              </button>
            </div>
          </div>
        </div>

        {/* Phân biệt không tải được dữ liệu với danh sách rỗng thật sự. */}
        {error && (
          <section role="alert" className={`order-enter mb-5 rounded-2xl border border-amber-200 bg-white shadow-sm ${hasLoadedOrders && orders.length > 0 ? "p-5" : "px-5 py-10 text-center sm:px-10"}`}>
            <div className={`flex gap-4 ${hasLoadedOrders && orders.length > 0 ? "flex-wrap items-start" : "flex-col items-center"}`}>
              <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-amber-50 text-amber-700">
                <AlertTriangle className="h-7 w-7" aria-hidden="true" />
              </div>
              <div className={`min-w-0 ${hasLoadedOrders && orders.length > 0 ? "flex-1" : "w-full max-w-xl"}`}>
                <h2 className="text-lg font-semibold text-slate-800">{hasLoadedOrders && orders.length > 0 ? "Không thể cập nhật danh sách đơn hàng" : "Không thể tải đơn hàng"}</h2>
                <p className="mt-2 text-sm leading-6 text-slate-600">
                  {hasLoadedOrders && orders.length > 0 ? "Đang hiển thị dữ liệu lần tải trước. Tạm khóa thanh toán mới và hủy đơn cho đến khi cập nhật được trạng thái." : "Hiện chưa lấy được danh sách đơn hàng. Điều này không có nghĩa bạn chưa có đơn hàng."}
                </p>
                <div className="mt-4 rounded-xl border border-amber-100 bg-amber-50/70 px-4 py-3 text-left text-sm leading-6 text-amber-900">
                  <p className="font-semibold">Chi tiết lỗi · Order Service</p>
                  <p className="mt-1 whitespace-pre-wrap break-words">{error}</p>
                </div>
                <div className={`mt-5 flex flex-wrap gap-2 ${hasLoadedOrders && orders.length > 0 ? "" : "justify-center"}`}>
                  <button type="button" disabled={refreshingOrders || payingOrderId !== null || cancelLoading} onClick={() => requestPaymentCheck()}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#16817c] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#116f6a] disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500">
                    <RefreshCw className={`h-4 w-4 ${refreshingOrders ? "animate-spin" : ""}`} /> {refreshingOrders ? "Đang thử lại..." : "Thử tải lại"}
                  </button>
                  <button type="button" onClick={() => router.push("/customer/home")} className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50">Về trang chủ</button>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Empty state */}
        {error && orders.length === 0 ? null : orders.length === 0 ? (
          <section className="rounded-2xl border border-slate-100 bg-white px-6 py-16 text-center shadow-sm">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-teal-50 text-teal-700">
              <Package className="h-8 w-8" />
            </div>
            <h2 className="text-lg font-bold text-slate-800">
              Bạn chưa có đơn hàng
            </h2>
            <p className="mt-2 text-sm text-slate-500">
              Các đơn hàng bạn đặt sẽ được hiển thị tại đây.
            </p>
          </section>
        ) : (
          <section className="order-enter rounded-2xl border border-slate-200 bg-white/70 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-4 sm:px-5">
              <div>
                <h2 className="text-base font-semibold text-slate-800">Danh sách đơn hàng</h2>
                <p className="mt-1 text-xs text-slate-500">{orders.length} đơn hàng{error ? " · Dữ liệu lần tải trước" : ""}</p>
              </div>
              {orders.length > 1 && <span className="text-xs font-medium text-teal-700">Cuộn để xem thêm ↓</span>}
            </div>
            <div role="region" aria-label="Danh sách đơn hàng" tabIndex={0} aria-busy={refreshingOrders} className="order-list-scroll space-y-4 px-3 py-3 sm:px-4 sm:py-4">
            {orders.map((order) => {
              const quantity = order.order_item.reduce(
                (sum, item) => sum + Number(item.order_item_quantity),
                0,
              );

              return (
                <article
                  key={order.order_id}
                  className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm transition hover:shadow-md"
                >
                  {/* Order heading */}
                  <div className="flex flex-col gap-4 border-b border-slate-100 px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Package className="h-5 w-5 text-teal-700" />
                        <h2 className="font-bold text-slate-800">
                          Đơn hàng #{order.order_code}
                        </h2>
                      </div>
                      <p className="mt-2 flex items-center gap-2 text-sm text-slate-500">
                        <CalendarDays className="h-4 w-4" />
                        Đặt lúc {formatDate(order.order_created_at)}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold ${getProcessingStatusClass(
                          order.order_order_processing_status_id,
                        )}`}
                      >
                        <ProcessingStatusIcon
                          statusId={order.order_order_processing_status_id}
                        />
                        {processingStatusMap[
                          order.order_order_processing_status_id
                        ] || "Không xác định"}
                      </span>

                      <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-600">
                        {order.order_order_delivery_method_id === 1 ? (
                          <Truck className="h-4 w-4" />
                        ) : (
                          <Store className="h-4 w-4" />
                        )}
                        {deliveryMethodMap[order.order_order_delivery_method_id]}
                      </span>
                    </div>
                  </div>

                  {/* Summary */}
                  <div className="grid gap-5 px-5 py-5 sm:grid-cols-2 lg:grid-cols-4 lg:px-6">
                    <div>
                      <p className="text-xs font-medium text-slate-500">
                        Người nhận
                      </p>
                      <p className="mt-1 font-semibold text-slate-800">
                        {order.order_recipient_name}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs font-medium text-slate-500">
                        Số điện thoại
                      </p>
                      <p className="mt-1 font-semibold text-slate-800">
                        {order.order_recipient_phone}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs font-medium text-slate-500">
                        Số lượng sản phẩm
                      </p>
                      <p className="mt-1 font-semibold text-slate-800">
                        {quantity} sản phẩm
                      </p>
                    </div>

                    <div>
                      <p className="text-xs font-medium text-slate-500">
                        Tổng thanh toán
                      </p>
                      <p className="mt-1 text-lg font-bold text-rose-600">
                        {formatPrice(order.order_total_amount)}
                      </p>
                    </div>
                  </div>

                  {/* Payment summary */}
                  <div className="mx-5 mb-5 flex flex-wrap items-center gap-3 rounded-xl bg-slate-50 px-4 py-3 sm:mx-6">
                    <div className="flex items-center gap-2 text-sm">
                      <CreditCard className="h-4 w-4 text-teal-700" />
                      <span className="text-slate-500">Thanh toán:</span>
                      <span className="font-semibold text-slate-700">
                        {paymentMethodMap[order.order_order_payment_method_id]}
                      </span>
                    </div>

                    <span
                      className={`ml-auto rounded-full border px-2.5 py-1 text-xs font-semibold ${getPaymentStatusClass(
                        order.order_order_payment_status_id,
                      )}`}
                    >
                      {paymentStatusMap[order.order_order_payment_status_id]}
                    </span>
                  </div>

                  {/* Actions */}
                  <div className="flex flex-col-reverse gap-2 border-t border-slate-100 px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
                    {canCancel(order) && (
                      <button
                        type="button"
                        onClick={() => setCancelTarget(order)}
                        className="rounded-xl border border-rose-200 bg-white px-4 py-2.5 text-sm font-semibold text-rose-600 transition hover:border-rose-300 hover:bg-rose-50"
                      >
                        Hủy đơn hàng
                      </button>
                    )}

                    {renderPaymentAction(order)}

                    <button
                      type="button"
                      onClick={() => setSelectedOrder(order)}
                      className="rounded-xl border border-teal-200 bg-white px-5 py-2.5 text-sm font-semibold text-teal-700 transition hover:bg-teal-50 focus:outline-none focus:ring-4 focus:ring-teal-100"
                    >
                      Xem chi tiết
                    </button>
                  </div>
                </article>
              );
            })}
            </div>
          </section>
        )}
      </div>

      {/* ========================================== */}
      {/* CANCEL CONFIRMATION MODAL */}
      {/* ========================================== */}

      {cancelTarget && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !cancelLoading) {
              setCancelTarget(null);
            }
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="cancel-order-title"
            className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl"
          >
            <div className="flex items-start gap-4 bg-gradient-to-r from-rose-50 to-orange-50 px-6 py-5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-rose-600 shadow-sm">
                <AlertTriangle className="h-5 w-5" />
              </div>

              <div className="min-w-0 flex-1">
                <h2
                  id="cancel-order-title"
                  className="text-lg font-bold text-slate-800"
                >
                  Xác nhận hủy đơn hàng
                </h2>
                <p className="mt-1 text-sm leading-5 text-slate-600">
                  Bạn có chắc chắn muốn hủy đơn hàng này không?
                </p>
              </div>

              <button
                type="button"
                disabled={cancelLoading}
                onClick={() => setCancelTarget(null)}
                aria-label="Đóng modal"
                className="rounded-lg p-1.5 text-slate-500 transition hover:bg-white hover:text-slate-800 disabled:opacity-50"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="px-6 py-5">
              <div className="rounded-xl border border-slate-100 bg-slate-50 p-4">
                <p className="text-xs font-medium text-slate-500">
                  Mã đơn hàng
                </p>
                <p className="mt-1 font-bold text-slate-800">
                  #{cancelTarget.order_code}
                </p>

                <p className="mt-2 text-sm text-slate-600">
                  Tổng tiền:{" "}
                  <span className="font-bold text-rose-600">
                    {formatPrice(cancelTarget.order_total_amount)}
                  </span>
                </p>
              </div>

              <p className="mt-4 text-sm leading-5 text-slate-500">
                Sau khi hủy, đơn hàng sẽ không thể tiếp tục xử lý.
              </p>

              <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  disabled={cancelLoading}
                  onClick={() => setCancelTarget(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Quay lại
                </button>

                <button
                  type="button"
                  disabled={cancelLoading || !!error || refreshingOrders}
                  onClick={handleCancelOrder}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {cancelLoading && (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  )}
                  {cancelLoading ? "Đang hủy..." : "Xác nhận hủy"}
                </button>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* ========================================== */}
      {/* ORDER DETAIL MODAL */}
      {/* ========================================== */}

      {selectedOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-3 backdrop-blur-sm sm:p-5"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setSelectedOrder(null);
            }
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="order-detail-title"
            className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
          >
            {/* Modal header */}
            <header className="flex items-center justify-between border-b border-slate-100 bg-gradient-to-r from-teal-50 to-cyan-50 px-5 py-4 sm:px-6">
              <div>
                <h2
                  id="order-detail-title"
                  className="font-bold text-slate-800"
                >
                  Chi tiết đơn hàng
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  #{selectedOrder.order_code}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                aria-label="Đóng chi tiết"
                className="rounded-xl p-2 text-slate-500 transition hover:bg-white hover:text-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </header>

            <div className="order-detail-scroll min-h-0 flex-1 space-y-6 overflow-y-auto p-5 sm:p-6">
              {error && <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">Dữ liệu đơn hàng chưa được cập nhật. Vui lòng đóng chi tiết và thử tải lại trước khi thực hiện thao tác.</p>}
              {/* ========================================== */}
              {/* ORDER INFORMATION */}
              {/* ========================================== */}

              <section>
                <h3 className="mb-3 flex items-center gap-2 font-bold text-slate-800">
                  <ReceiptText className="h-4 w-4 text-teal-700" />
                  Thông tin đơn hàng
                </h3>

                <div className="grid gap-4 rounded-xl border border-slate-100 p-4 sm:grid-cols-2">
                  <div>
                    <p className="text-xs text-slate-500">Ngày đặt</p>
                    <p className="mt-1 text-sm font-semibold text-slate-800">
                      {formatDate(selectedOrder.order_created_at)}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-slate-500">Trạng thái</p>
                    <span
                      className={`mt-1 inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold ${getProcessingStatusClass(
                        selectedOrder.order_order_processing_status_id,
                      )}`}
                    >
                      <ProcessingStatusIcon
                        statusId={selectedOrder.order_order_processing_status_id}
                      />
                      {processingStatusMap[
                        selectedOrder.order_order_processing_status_id
                      ] || "Không xác định"}
                    </span>
                  </div>

                  <div>
                    <p className="text-xs text-slate-500">
                      Hình thức nhận hàng
                    </p>
                    <p className="mt-1 flex items-center gap-2 text-sm font-semibold text-slate-800">
                      {selectedOrder.order_order_delivery_method_id === 1 ? (
                        <Truck className="h-4 w-4 text-teal-700" />
                      ) : (
                        <Store className="h-4 w-4 text-teal-700" />
                      )}
                      {deliveryMethodMap[
                        selectedOrder.order_order_delivery_method_id
                      ]}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-slate-500">Thanh toán</p>
                    <p className="mt-1 text-sm font-semibold text-slate-800">
                      {paymentMethodMap[
                        selectedOrder.order_order_payment_method_id
                      ]}
                    </p>
                  </div>
                </div>
              </section>

              {/* ========================================== */}
              {/* RECIPIENT INFORMATION */}
              {/* ========================================== */}

              <section>
                <h3 className="mb-3 font-bold text-slate-800">
                  Thông tin người nhận
                </h3>

                <div className="space-y-4 rounded-xl border border-slate-100 p-4">
                  <div className="flex items-start gap-3">
                    <UserRound className="mt-0.5 h-4 w-4 text-teal-700" />
                    <div>
                      <p className="text-xs text-slate-500">Họ và tên</p>
                      <p className="mt-1 text-sm font-semibold text-slate-800">
                        {selectedOrder.order_recipient_name}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <Phone className="mt-0.5 h-4 w-4 text-teal-700" />
                    <div>
                      <p className="text-xs text-slate-500">Số điện thoại</p>
                      <p className="mt-1 text-sm font-semibold text-slate-800">
                        {selectedOrder.order_recipient_phone}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <MapPin className="mt-0.5 h-4 w-4 text-teal-700" />
                    <div>
                      <p className="text-xs text-slate-500">Địa chỉ</p>
                      <p className="mt-1 text-sm font-semibold leading-6 text-slate-800">
                        {selectedOrder.order_address_line},{" "}
                        {selectedOrder.order_ward},{" "}
                        {selectedOrder.order_province}
                      </p>
                    </div>
                  </div>
                </div>
              </section>

              {/* ========================================== */}
              {/* PRODUCTS */}
              {/* ========================================== */}

              <section>
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="font-bold text-slate-800">Sản phẩm</h3>
                  <span className="text-sm text-slate-500">
                    {selectedOrder.order_item.reduce(
                      (sum, item) => sum + Number(item.order_item_quantity),
                      0,
                    )}{" "}
                    sản phẩm
                  </span>
                </div>

                <div className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-100">
                  {selectedOrder.order_item.map((item) => (
                    <div
                      key={item.order_item_id}
                      className="flex gap-3 p-4 sm:gap-4"
                    >
                      {/* Product image */}
                      <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-slate-50 sm:h-24 sm:w-24">
                        {item.order_item_product_image ? (
                          <img
                            src={`/product/phone/${item.order_item_product_image}`}
                            alt={item.order_item_product_name}
                            className="h-full w-full object-contain"
                          />
                        ) : (
                          <Package className="h-8 w-8 text-slate-300" />
                        )}
                      </div>

                      {/* Product information */}
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-slate-800">
                          {item.order_item_product_name}
                        </p>

                        <p className="mt-1 text-xs text-slate-500">
                          SKU: {item.order_item_sku}
                        </p>

                        {item.order_item_serial_number && (
                          <p className="mt-1 text-xs text-slate-500">
                            Serial: {item.order_item_serial_number}
                          </p>
                        )}

                        {/* Direct promotion information */}
                        {item.order_item_promotion_id != null && (
                          <div className="mt-3 rounded-lg border border-emerald-100 bg-emerald-50 p-3">
                            <div className="flex items-start gap-2">
                              <Tag className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />

                              <div className="min-w-0 flex-1">
                                <p className="text-xs font-semibold text-emerald-800">
                                  Khuyến mãi trực tiếp
                                </p>

                                <p className="mt-1 text-sm font-semibold text-emerald-700">
                                  {item.order_item_promotion_name ||
                                    `Khuyến mãi #${item.order_item_promotion_id}`}
                                </p>

                                <p className="mt-1 text-xs text-emerald-700">
                                  Mã khuyến mãi: #
                                  {item.order_item_promotion_id}
                                </p>

                                <p className="mt-1 text-xs font-medium text-emerald-700">
                                  Tiết kiệm:{" "}
                                  {formatPrice(
                                    item.order_item_direct_discount_amount,
                                  )}
                                </p>
                              </div>
                            </div>
                          </div>
                        )}

                        {/* Product price */}
                        <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
                          <div>
                            <p className="text-xs text-slate-500">Đơn giá</p>
                            <p className="mt-1 text-sm font-medium text-slate-700">
                              {formatPrice(item.order_item_unit_price)}
                              <span className="ml-2 text-slate-400">
                                × {item.order_item_quantity}
                              </span>
                            </p>
                          </div>

                          <div className="text-right">
                            <p className="text-xs text-slate-500">
                              Thành tiền
                            </p>
                            <p className="mt-1 text-sm font-bold text-slate-800">
                              {formatPrice(item.order_item_subtotal)}
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* ========================================== */}
              {/* PAYMENT */}
              {/* ========================================== */}

              <section>
                <h3 className="mb-3 font-bold text-slate-800">Thanh toán</h3>

                <div className="space-y-3 rounded-xl border border-slate-100 p-4">
                  {/* Payment status */}
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span className="text-slate-500">Trạng thái</span>
                    <span
                      className={`rounded-full border px-3 py-1 text-xs font-semibold ${getPaymentStatusClass(
                        selectedOrder.order_order_payment_status_id,
                      )}`}
                    >
                      {paymentStatusMap[
                        selectedOrder.order_order_payment_status_id
                      ]}
                    </span>
                  </div>

                  {/* Payment action */}
                  {selectedOrder.order_order_payment_status_id === 1 &&
                    selectedOrder.order_order_payment_method_id === 1 &&
                    ![7, 8, 9].includes(selectedOrder.order_order_processing_status_id) && (
                      <div className="rounded-xl border border-blue-100 bg-blue-50 px-4 py-3 text-sm text-blue-700">
                        Đơn hàng sẽ được thanh toán khi nhận hàng.
                      </div>
                    )}
                  {(canPay(selectedOrder) || hasAttempt(selectedOrder.order_id)) && (
                    <div className="space-y-2 rounded-xl border border-slate-100 bg-slate-50 p-3">
                      {renderPaymentAction(selectedOrder, true)}
                      <p className="flex items-center justify-center gap-1.5 text-xs text-slate-500">
                        <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-teal-600" />
                        {hasAttempt(selectedOrder.order_id) ? "Kiểm tra trạng thái từ Payment Service" : "Chuyển hướng đến cổng thanh toán để xác thực giao dịch"}
                      </p>
                    </div>
                  )}

                  <div className="border-t border-slate-100 pt-3" />

                  {/* Subtotal */}
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span className="text-slate-500">Tạm tính</span>
                    <span className="font-medium text-slate-800">
                      {formatPrice(selectedOrder.order_subtotal)}
                    </span>
                  </div>

                  {/* Shipping fee */}
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span className="text-slate-500">Phí vận chuyển</span>
                    <span className="font-medium text-slate-800">
                      {formatPrice(selectedOrder.order_shipping_fee)}
                    </span>
                  </div>

                  {/* Direct promotion discount */}
                  <div className="flex items-start justify-between gap-3 text-sm">
                    <div className="flex items-center gap-2 text-slate-500">
                      <Tag className="h-4 w-4 text-emerald-600" />
                      <span>Giảm giá trực tiếp</span>
                    </div>

                    <span className="font-medium text-emerald-600">
                      -{" "}
                      {formatPrice(
                        selectedOrder.order_item.reduce(
                          (sum, item) =>
                            sum +
                            Number(
                              item.order_item_direct_discount_amount ?? 0,
                            ),
                          0,
                        ),
                      )}
                    </span>
                  </div>

                  {/* Coupon information */}
                  {selectedOrder.order_coupon_id != null && (
                    <div className="rounded-xl border border-violet-100 bg-violet-50 p-3">
                      <div className="flex items-start gap-2">
                        <TicketPercent className="mt-0.5 h-4 w-4 shrink-0 text-violet-700" />

                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-violet-800">
                            Coupon đã áp dụng
                          </p>

                          <p className="mt-1 text-sm font-semibold text-violet-700">
                            {selectedOrder.order_coupon_name ||
                              `Coupon #${selectedOrder.order_coupon_id}`}
                          </p>

                          <p className="mt-1 text-xs text-violet-700">
                            Mã coupon: #{selectedOrder.order_coupon_id}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Coupon discount */}
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <div className="flex items-center gap-2 text-slate-500">
                      <TicketPercent className="h-4 w-4 text-violet-600" />
                      <span>Giảm giá coupon</span>
                    </div>

                    <span className="font-medium text-emerald-600">
                      -{" "}
                      {formatPrice(
                        selectedOrder.order_coupon_discount_amount,
                      )}
                    </span>
                  </div>

                  {/* Total discount */}
                  <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-3 text-sm">
                    <span className="font-semibold text-slate-600">
                      Tổng giảm giá
                    </span>
                    <span className="font-bold text-emerald-600">
                      - {formatPrice(selectedOrder.order_discount_amount)}
                    </span>
                  </div>

                  {/* Total amount */}
                  <div className="flex items-center justify-between border-t border-slate-200 pt-4">
                    <span className="font-bold text-slate-800">
                      Tổng cộng
                    </span>
                    <span className="text-xl font-bold text-rose-600">
                      {formatPrice(selectedOrder.order_total_amount)}
                    </span>
                  </div>
                </div>
              </section>
            </div>

            {/* Modal footer */}
            <footer className="border-t border-slate-100 bg-white px-5 py-4 sm:px-6">
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="w-full rounded-xl bg-teal-700 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-800"
              >
                Đóng
              </button>
            </footer>
          </section>
        </div>
      )}
    </main>
  );
}