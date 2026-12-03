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
  ChevronLeft,
  Tag,
  TicketPercent,
  RefreshCw,
} from 'lucide-react-native';
import { StoreScrollView } from '@/components/store-scroll-to-top';
import { useCallback, useRef, useState } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import {
  ActivityIndicator,
  AppState,
  Image,
  Platform,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
  DeviceEventEmitter,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as WebBrowser from 'expo-web-browser';
import { WebView } from 'react-native-webview';
import { CustomerToast, useCustomerToast } from '@/components/customer-toast';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { isAxiosError } from 'axios';
import {
  customerPaymentService,
  type GetTransactionStatusResponse,
} from '@/lib/axios/services/customer-services/payment_service';
import { FRONTEND_ASSET_URL } from '@/constants/api';
import { getStoredUser } from '@/lib/storage/secure_storage';
import { customerOrderService } from '@/lib/axios/services/customer-services/order_service';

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
  1: 'Chờ xác nhận',
  2: 'Đã xác nhận',
  3: 'Đang xử lý',
  4: 'Sẵn sàng nhận hàng',
  5: 'Đang giao hàng',
  6: 'Đã giao hàng',
  7: 'Hoàn thành',
  8: 'Đã hủy',
  9: 'Thất bại',
};

const paymentStatusMap: Record<number, string> = {
  1: 'Chưa thanh toán',
  2: 'Đã thanh toán',
  3: 'Thanh toán thất bại',
  4: 'Đã hoàn tiền',
};

const deliveryMethodMap: Record<number, string> = {
  1: 'Giao hàng tận nơi',
  2: 'Nhận tại cửa hàng',
};

const paymentMethodMap: Record<number, string> = {
  1: 'COD (Thanh toán khi nhận hàng)',
  2: 'MOMO (Thanh toán qua ví điện tử MOMO)',
  3: 'VNPay (Thanh toán qua cổng VNPay)',
};

// ==========================================
// HELPERS
// ==========================================

const formatPrice = (price: string | number | null | undefined) =>
  `${Number(price ?? 0).toLocaleString('vi-VN')} ₫`;

const formatDate = (date: string) =>
  new Date(date).toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

const getProcessingStatusClass = (statusId: number) => {
  switch (statusId) {
    case 1:
      return 'border-amber-200 bg-amber-50 text-amber-700';
    case 2:
      return 'border-blue-200 bg-blue-50 text-blue-700';
    case 3:
      return 'border-indigo-200 bg-indigo-50 text-indigo-700';
    case 4:
      return 'border-violet-200 bg-violet-50 text-violet-700';
    case 5:
      return 'border-orange-200 bg-orange-50 text-orange-700';
    case 6:
      return 'border-cyan-200 bg-cyan-50 text-cyan-700';
    case 7:
      return 'border-emerald-200 bg-emerald-50 text-emerald-700';
    case 8:
    case 9:
      return 'border-red-200 bg-red-50 text-red-700';
    default:
      return 'border-slate-200 bg-slate-50 text-slate-700';
  }
};

const getPaymentStatusClass = (statusId: number) => {
  switch (statusId) {
    case 2:
      return 'border-emerald-200 bg-emerald-50 text-emerald-700';
    case 3:
      return 'border-red-200 bg-red-50 text-red-700';
    case 4:
      return 'border-violet-200 bg-violet-50 text-violet-700';
    default:
      return 'border-amber-200 bg-amber-50 text-amber-700';
  }
};

function getProcessingStatusColor(statusId: number) {
  const colors: Record<number, string> = {
    1: '#b45309',
    2: '#1d4ed8',
    3: '#4338ca',
    4: '#6d28d9',
    5: '#c2410c',
    6: '#0e7490',
    7: '#047857',
    8: '#b91c1c',
    9: '#b91c1c',
  };
  return colors[statusId] ?? '#334155';
}

function ProcessingStatusIcon({ statusId }: { statusId: number }) {
  const color = getProcessingStatusColor(statusId);
  if (statusId === 7) return <CheckCircle2 size={16} color={color} />;
  if (statusId === 8 || statusId === 9)
    return <CircleX size={16} color={color} />;
  if (statusId === 1 || statusId === 2)
    return <Clock3 size={16} color={color} />;
  return <Loader2 size={16} color={color} />;
}

const imageUrl = (image: string, attempt = 0) => {
  if (/^https?:\/\//.test(image)) return image;
  const path = image.replace(/^\/?product\//, '').replace(/^\//, '');
  const directory = path.includes('/')
    ? ''
    : (['phone/', 'laptop/', 'tablet/', ''][attempt] ?? '');
  return `${FRONTEND_ASSET_URL}/product/${directory}${path}`;
};

// ==========================================
// PAYMENT HELPERS
// ==========================================

const PAYMENT_POLL_LIMIT = 6;
const PAYMENT_POLL_INTERVAL_MS = 2000;

type PaymentAttempt = {
  transactionCode: string;
  orderId: number;
  orderCode: string;
  methodId: number;
};

function paymentStoragePrefix(userId: string) {
  return `customer-payment-attempts:${encodeURIComponent(userId)}:`;
}

// Mỗi mã giao dịch có khóa riêng để hai đơn được cập nhật đồng thời.
function savePaymentAttempt(userId: string, attempt: PaymentAttempt) {
  return AsyncStorage.setItem(
    paymentStoragePrefix(userId) + attempt.transactionCode,
    JSON.stringify(attempt),
  );
}

function removePaymentAttempt(userId: string, code: string) {
  return AsyncStorage.removeItem(paymentStoragePrefix(userId) + code);
}

async function readPaymentAttempts(
  userId: string,
): Promise<PaymentAttempt[]> {
  const start = paymentStoragePrefix(userId);
  const keys = (await AsyncStorage.getAllKeys()).filter((key) =>
    key.startsWith(start),
  );
  if (!keys.length) return [];
  const entries = await AsyncStorage.multiGet(keys);
  const attempts: PaymentAttempt[] = [];
  for (const [key, value] of entries) {
    if (value === null) continue;
    const item = JSON.parse(value);
    if (
      !item ||
      !Number.isSafeInteger(item.orderId) ||
      item.orderId <= 0 ||
      typeof item.orderCode !== 'string' ||
      typeof item.transactionCode !== 'string' ||
      !item.transactionCode.trim() ||
      key !== start + item.transactionCode ||
      ![2, 3].includes(item.methodId)
    ) {
      throw new Error('Không đọc được thông tin giao dịch đã lưu.');
    }
    attempts.push(item);
  }
  return attempts;
}

function isUncertainRequest(error: unknown) {
  if (!isAxiosError(error)) return true;
  const status = error.response?.status;
  return status == null || status === 408 || status >= 500;
}

function getErrorMessage(
  error: unknown,
  fallback: string,
  service: 'Order Service' | 'Payment Service' = 'Order Service',
): string {
  const prefix = `${service}: `;
  const timeout = 'Quá thời gian chờ phản hồi. Vui lòng thử lại sau.';
  const unavailable = 'Không thể kết nối đến dịch vụ. Vui lòng thử lại sau.';
  if (!isAxiosError(error)) {
    const message = error instanceof Error ? error.message.trim() : '';
    if (/timeout|timed out/i.test(message)) return prefix + timeout;
    if (/network error|failed to fetch|load failed|econnrefused/i.test(message))
      return prefix + unavailable;
    return prefix + (message || fallback);
  }

  const status = error.response?.status;
  if (
    status === 408 ||
    status === 504 ||
    ['ECONNABORTED', 'ETIMEDOUT'].includes(error.code ?? '')
  )
    return prefix + timeout;
  if (status == null || status === 502 || status === 503)
    return prefix + unavailable;
  if (status === 401)
    return prefix + 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
  if (status === 403)
    return prefix + 'Bạn không có quyền thực hiện thao tác này.';
  if (status === 429)
    return prefix + 'Có quá nhiều yêu cầu. Vui lòng thử lại sau ít phút.';
  if (status >= 500)
    return prefix + 'Hệ thống gặp lỗi khi xử lý yêu cầu. Vui lòng thử lại sau.';

  const message: unknown = error.response?.data?.message;
  const details = (Array.isArray(message) ? message : [message])
    .filter(
      (item): item is string =>
        typeof item === 'string' &&
        Boolean(item.trim()) &&
        !/<\/?[a-z!][^>]*>/i.test(item),
    )
    .map((item) => item.trim())
    .join('\n');
  if (details) return prefix + details;
  if (status === 400 || status === 422)
    return prefix + 'Dữ liệu yêu cầu không hợp lệ.';
  if (status === 404)
    return prefix + 'Không tìm thấy dữ liệu hoặc đường dẫn API.';
  if (status === 409)
    return prefix + 'Dữ liệu đã thay đổi. Vui lòng kiểm tra lại.';
  return prefix + fallback;
}

const canPay = (order: Order) =>
  [2, 3].includes(order.order_order_payment_method_id) &&
  order.order_order_payment_status_id === 1 &&
  ![7, 8, 9].includes(order.order_order_processing_status_id);

function waitForPaymentCheck(signal: AbortSignal) {
  return new Promise<void>((resolve) => {
    const finish = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', finish);
      resolve();
    };
    const timer = setTimeout(finish, PAYMENT_POLL_INTERVAL_MS);
    signal.addEventListener('abort', finish);
    if (signal.aborted) finish();
  });
}

type PaymentCheck = {
  kind: 'success' | 'error' | 'pending';
  title: string;
  message: string;
  resolved: boolean;
  needsReview?: boolean;
};

function describePayment(result: GetTransactionStatusResponse): PaymentCheck {
  switch (result.transactionStatus) {
    case 'SUCCESS':
      return {
        kind: 'success',
        title: 'Thanh toán thành công',
        message: `Giao dịch ${Number(result.amount).toLocaleString('vi-VN')} ₫ đã được xác nhận.`,
        resolved: true,
      };
    case 'FAILED':
    case 'CANCELLED':
      return {
        kind: 'error',
        title:
          result.transactionStatus === 'FAILED'
            ? 'Thanh toán thất bại'
            : 'Giao dịch đã bị hủy',
        message:
          result.paymentStatus === 'PAID'
            ? 'Đơn hàng đã được thanh toán bằng giao dịch khác.'
            : 'Bạn có thể thanh toán lại nếu tài khoản chưa bị trừ tiền.',
        resolved: true,
      };
    case 'EXPIRED':
      return {
        kind: 'pending',
        title: 'Giao dịch đã hết hạn',
        message: 'Cần xác minh kết quả với cổng thanh toán trước khi thử lại.',
        resolved: false,
        needsReview: true,
      };
    case 'PENDING':
      return {
        kind: 'pending',
        title: 'Đang chờ xác nhận thanh toán',
        message: 'Bạn có thể kiểm tra lại sau hoặc tiếp tục với đơn hàng khác.',
        resolved: false,
      };
    default:
      throw new Error('Trạng thái giao dịch không hợp lệ.');
  }
}

// Chỉ gỡ giao dịch thành công sau khi Order Service cũng xác nhận đã thu tiền.
async function verifyPayment(
  attempt: PaymentAttempt,
  signal: AbortSignal,
  refreshPaid: (orderId: number) => Promise<boolean>,
): Promise<PaymentCheck | undefined> {
  let outcome: PaymentCheck = {
    kind: 'pending',
    title: 'Giao dịch chưa được xác minh',
    message: 'Vui lòng kiểm tra lại trước khi thanh toán lần nữa.',
    resolved: false,
  };
  for (let i = 0; i < PAYMENT_POLL_LIMIT && !signal.aborted; i++) {
    try {
      const result = await customerPaymentService.getTransactionStatus(
        attempt.transactionCode,
        signal,
      );
      if (signal.aborted) return;
      if (
        result.transactionCode !== attempt.transactionCode ||
        result.orderId !== attempt.orderId ||
        result.paymentMethod !== (attempt.methodId === 2 ? 'MOMO' : 'VNPAY') ||
        !['UNPAID', 'PAID'].includes(result.paymentStatus)
      )
        throw new Error('Giao dịch không khớp.');
      const state = describePayment(result);
      if (
        result.paymentStatus === 'PAID' ||
        result.transactionStatus === 'SUCCESS'
      ) {
        const paid = await refreshPaid(result.orderId).catch(() => false);
        if (signal.aborted) return;
        if (state.resolved && paid) return state;
        outcome = state.resolved
          ? {
              ...state,
              resolved: false,
              message:
                state.message + ' Trạng thái đơn hàng đang được đồng bộ.',
            }
          : state;
      } else if (state.resolved) {
        await refreshPaid(result.orderId).catch(() => false);
        return signal.aborted ? undefined : state;
      } else {
        outcome = state;
      }
      if (result.transactionStatus === 'EXPIRED') return outcome;
    } catch (error) {
      if (signal.aborted) return;
      if (
        isAxiosError(error) &&
        [400, 401, 403, 404].includes(error.response?.status ?? 0)
      )
        break;
    }
    if (i < PAYMENT_POLL_LIMIT - 1) await waitForPaymentCheck(signal);
  }
  return signal.aborted ? undefined : outcome;
}

type PaymentCheckout = {
  payUrl: string;
  orderId: number;
} & (
  | { method: 'VNPAY'; returnUrl: URL }
  | { method: 'MOMO'; transactionCode: string }
);

function getVnpayReturnUrl(payUrl: URL) {
  const value = payUrl.searchParams.get('vnp_ReturnUrl');
  if (!value) return null;
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) ? url : null;
  } catch {
    return null;
  }
}

function isVnpayReturn(location: string, expected: URL) {
  try {
    const url = new URL(location);
    if (url.origin !== expected.origin || url.pathname !== expected.pathname) {
      return false;
    }
    return Array.from(expected.searchParams).every(([key, value]) =>
      url.searchParams.getAll(key).includes(value),
    );
  } catch {
    return false;
  }
}

function isMomoReturn(location: string, transactionCode: string) {
  try {
    const url = new URL(location);
    // payUrl của MoMo không chứa redirectUrl. FE nhận kết quả ở /customer/order.
    const { searchParams } = url;
    return (
      ['http:', 'https:'].includes(url.protocol) &&
      url.pathname.replace(/\/$/, '') === '/customer/order' &&
      searchParams.has('resultCode') &&
      (searchParams.get('orderId') || searchParams.get('requestId')) ===
        transactionCode
    );
  } catch {
    return false;
  }
}

function PaymentWebView({
  checkout,
  onClose,
  onOpenBrowser,
}: {
  checkout: PaymentCheckout;
  onClose: () => void;
  onOpenBrowser: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [loadError, setLoadError] = useState(false);
  const providerName = checkout.method === 'MOMO' ? 'MoMo' : 'VNPAY';

  const handleReturn = (url: string) => {
    const returned =
      checkout.method === 'MOMO'
        ? isMomoReturn(url, checkout.transactionCode)
        : isVnpayReturn(url, checkout.returnUrl);
    if (!returned) return false;
    // URL quay về chỉ đóng trang thanh toán. Kết quả do Payment Service xác nhận.
    onClose();
    return true;
  };

  return (
    <View
      className="flex-1 bg-white"
      style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}
    >
      <View className="flex-row items-center justify-between gap-2 border-b border-slate-200 bg-teal-50 px-4 py-2">
        <Text
          accessibilityRole="header"
          className="flex-1 font-bold text-slate-800"
        >
          Thanh toán qua {providerName}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Đóng trang thanh toán"
          onPress={onClose}
          className="h-11 w-11 items-center justify-center"
        >
          <X size={20} color="#334155" />
        </Pressable>
      </View>
      {loadError ? (
        <View className="flex-1 items-center justify-center gap-3 p-6">
          <Text className="text-center text-slate-700">
            Trình duyệt trong app không mở được bước này của {providerName}.
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={onOpenBrowser}
            className="min-h-11 justify-center rounded-xl bg-teal-700 px-4"
          >
            <Text className="font-semibold text-white">Mở bằng trình duyệt</Text>
          </Pressable>
        </View>
      ) : (
        <WebView
          source={{ uri: checkout.payUrl }}
          originWhitelist={['*']}
          mixedContentMode="never"
          allowFileAccess={false}
          startInLoadingState
          onShouldStartLoadWithRequest={({ url, isTopFrame }) => {
            if (Platform.OS !== 'ios' || isTopFrame !== false) {
              if (handleReturn(url)) return false;
            }
            if (url === 'about:blank' || url.startsWith('https://')) return true;
            if (Platform.OS !== 'ios' || isTopFrame !== false) setLoadError(true);
            return false;
          }}
          onNavigationStateChange={({ url }) => {
            handleReturn(url);
          }}
          onError={({ nativeEvent }) => {
            if (!handleReturn(nativeEvent.url)) setLoadError(true);
          }}
          onOpenWindow={({ nativeEvent }) => {
            if (!handleReturn(nativeEvent.targetUrl)) setLoadError(true);
          }}
          renderLoading={() => (
            <View className="absolute inset-0 items-center justify-center bg-white">
              <ActivityIndicator size="large" color="#0f766e" />
            </View>
          )}
        />
      )}
    </View>
  );
}

// ==========================================
// COMPONENT
// ==========================================

export default function OrdersPage() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const showToast = useCustomerToast();
  const checkRequest = useRef<AbortController | null>(null);
  const focused = useRef(false);
  const owner = useRef<string | null>(null);
  const preferredOrder = useRef<number | null>(null);
  const actionLock = useRef(false);
  const activeCheckout = useRef<PaymentCheckout | null>(null);

  const [orders, setOrders] = useState<Order[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [hasLoadedOrders, setHasLoadedOrders] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [cancelLoading, setCancelLoading] = useState(false);
  const [paymentLoading, setPaymentLoading] = useState<number | null>(null);
  const [paymentCheckout, setPaymentCheckout] = useState<PaymentCheckout | null>(null);
  const [error, setError] = useState('');
  const [attempts, setAttempts] = useState<PaymentAttempt[]>([]);
  const [checking, setChecking] = useState<string[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [imageAttempts, setImageAttempts] = useState<Record<number, number>>(
    {},
  );

  // ==========================================
  // AUTHENTICATION / FETCH ORDERS
  // ==========================================

  const refreshOrders = useCallback(
    async function refresh(
      initial = false,
      requestedOrder?: number,
    ): Promise<void> {
      if (!focused.current || actionLock.current) return;
      checkRequest.current?.abort();
      const controller = new AbortController();
      checkRequest.current = controller;
      const { signal } = controller;
      if (initial) setLoading(true);
      setRefreshing(true);
      setChecking([]);
      try {
        const { userId } = await getStoredUser();
        if (signal.aborted) return;
        if (!userId) {
          router.replace('/customer/login');
          return;
        }
        if (owner.current !== userId) {
          owner.current = userId;
          setOrders([]);
          setHasLoadedOrders(false);
          setSelectedOrder(null);
          setCancelTarget(null);
          setAttempts([]);
          setNotes({});
          preferredOrder.current = null;
        }
        let listVersion = 0;
        const loadList = async (): Promise<Order[]> => {
          const version = ++listVersion;
          if (version > 1 && !signal.aborted) setRefreshing(true);
          try {
            const list: Order[] = await customerOrderService.getOrderList(signal);
            if (
              !Array.isArray(list) ||
              list.some((item) => !Array.isArray(item?.order_item))
            ) {
              throw new Error('Dữ liệu danh sách đơn hàng không hợp lệ.');
            }
            if (!signal.aborted && version === listVersion) {
              setError('');
              setHasLoadedOrders(true);
              setOrders(list);
              setSelectedOrder((current) =>
                current
                  ? (list.find((o) => o.order_id === current.order_id) ?? null)
                  : null,
              );
              setCancelTarget((current) =>
                current
                  ? (list.find((o) => o.order_id === current.order_id) ?? null)
                  : null,
              );
            }
            return list;
          } catch (err) {
            if (!signal.aborted && version === listVersion) {
              setError(getErrorMessage(err, 'Không thể tải danh sách đơn hàng.'));
            }
            throw err;
          } finally {
            if (version > 1 && !signal.aborted && version === listVersion) {
              setRefreshing(false);
            }
          }
        };
        const [history] = await Promise.allSettled([
          readPaymentAttempts(userId),
          loadList(),
        ]);
        if (signal.aborted) return;
        if (history.status === 'rejected') throw history.reason;
        const stored = history.value;
        setAttempts(stored);
        setChecking(stored.map((a) => a.transactionCode));
        setLoading(false);
        setRefreshing(false);
        const focusCode =
          stored.find(
            (a) => a.orderId === (requestedOrder ?? preferredOrder.current),
          )?.transactionCode ?? stored[0]?.transactionCode;
        await Promise.all(
          stored.map(async (attempt) => {
            const code = attempt.transactionCode;
            const result = await verifyPayment(attempt, signal, async (id) =>
              (await loadList()).some(
                (order) =>
                  order.order_id === id &&
                  order.order_order_payment_status_id === 2,
              ),
            );
            if (signal.aborted || !result) return;
            if (result.resolved) {
              await removePaymentAttempt(userId, code);
              if (signal.aborted) return;
              setAttempts((items) =>
                items.filter((item) => item.transactionCode !== code),
              );
            }
            setNotes((current) => ({ ...current, [code]: result.title }));
            setChecking((current) => current.filter((item) => item !== code));
            if (
              code === focusCode &&
              !actionLock.current &&
              (result.kind !== 'pending' ||
                result.needsReview ||
                requestedOrder === attempt.orderId)
            ) {
              showToast({
                kind: result.kind,
                title: result.title,
                message: `Đơn #${attempt.orderCode} · ${result.message}`,
                persistent: !result.resolved,
                action: result.resolved
                  ? undefined
                  : {
                      label: 'Kiểm tra lại',
                      onPress: () => void refresh(false, attempt.orderId),
                    },
              });
            }
          }),
        );
      } catch (err) {
        if (!signal.aborted)
          setError(
            getErrorMessage(
              err,
              'Không thể tải đơn hàng và giao dịch. Vui lòng thử lại.',
            ),
          );
      } finally {
        if (!signal.aborted) {
          setLoading(false);
          setRefreshing(false);
          setChecking([]);
        }
      }
    },
    [router, showToast],
  );

  useFocusEffect(
    useCallback(() => {
      focused.current = true;
      void refreshOrders(true);
      const subscription = AppState.addEventListener('change', (state) => {
        if (state === 'active') {
          if (!activeCheckout.current) void refreshOrders();
        } else {
          checkRequest.current?.abort();
        }
      });
      return () => {
        focused.current = false;
        checkRequest.current?.abort();
        subscription.remove();
      };
    }, [refreshOrders]),
  );

  // ==========================================
  // PAYMENT
  // ==========================================

  function closeCheckout(checkout: PaymentCheckout) {
    if (activeCheckout.current !== checkout) return;
    activeCheckout.current = null;
    setPaymentCheckout(null);
    void refreshOrders(false, checkout.orderId);
  }

  async function openCheckoutInBrowser(checkout: PaymentCheckout) {
    if (actionLock.current || activeCheckout.current !== checkout) return;
    actionLock.current = true;
    setPaymentLoading(checkout.orderId);
    try {
      await WebBrowser.openBrowserAsync(checkout.payUrl);
      if (activeCheckout.current === checkout) {
        activeCheckout.current = null;
        setPaymentCheckout(null);
      }
    } catch {
      showToast({
        kind: 'error',
        title: 'Không thể mở trình duyệt',
        message: 'Bạn có thể quay lại Đơn hàng để kiểm tra giao dịch.',
      });
    } finally {
      actionLock.current = false;
      setPaymentLoading(null);
      if (!activeCheckout.current && AppState.currentState === 'active') {
        void refreshOrders(false, checkout.orderId);
      }
    }
  }

  const handlePayment = async (order: Order) => {
    if (
      !canPay(order) ||
      actionLock.current ||
      activeCheckout.current ||
      refreshing ||
      error
    )
      return;
    actionLock.current = true;
    setPaymentLoading(order.order_id);
    let checkOnReturn = false;
    try {
      const { userId } = await getStoredUser();
      if (!focused.current) return;
      if (!userId) {
        router.replace('/customer/login');
        return;
      }
      if (String(order.order_user_id) !== userId) {
        checkOnReturn = true;
        return;
      }
      const stored = await readPaymentAttempts(userId);
      if (!focused.current) return;
      if (stored.some((item) => item.orderId === order.order_id)) {
        checkOnReturn = true;
        return;
      }

      const data = await customerPaymentService.createPayment({
        order_id: order.order_id,
        payment_method_id: order.order_order_payment_method_id,
      });
      const code = data.transaction?.transaction_code?.trim();
      if (
        !code ||
        data.payment?.order_id !== order.order_id ||
        data.payment.method !==
          (order.order_order_payment_method_id === 2 ? 'MOMO' : 'VNPAY')
      ) {
        throw new Error('Thông tin giao dịch trả về không khớp với đơn hàng.');
      }
      const attempt = {
        orderId: order.order_id,
        orderCode: order.order_code,
        transactionCode: code,
        methodId: order.order_order_payment_method_id,
      };
      await savePaymentAttempt(userId, attempt);
      if (!focused.current || owner.current !== userId) return;
      setAttempts((items) => [
        ...items.filter((item) => item.transactionCode !== code),
        attempt,
      ]);
      preferredOrder.current = order.order_id;
      if (!data.payUrl) throw new Error('Đường dẫn thanh toán không hợp lệ.');
      const payUrl = new URL(data.payUrl);
      if (payUrl.protocol !== 'https:')
        throw new Error('Đường dẫn thanh toán không hợp lệ.');
      if (Platform.OS !== 'web') {
        const returnUrl =
          attempt.methodId === 3 ? getVnpayReturnUrl(payUrl) : null;
        const details = { payUrl: data.payUrl, orderId: order.order_id };
        const checkout: PaymentCheckout | null =
          attempt.methodId === 2
            ? { ...details, method: 'MOMO', transactionCode: code }
            : returnUrl && { ...details, method: 'VNPAY', returnUrl };
        if (checkout) {
          checkRequest.current?.abort();
          activeCheckout.current = checkout;
          setPaymentCheckout(checkout);
          return;
        }
      }
      const browser = await WebBrowser.openBrowserAsync(data.payUrl);
      // Android trả về ngay sau khi mở tab. AppState sẽ kiểm tra khi quay về.
      checkOnReturn =
        Platform.OS !== 'android' ||
        browser.type !== 'opened' ||
        AppState.currentState === 'active';
    } catch (err) {
      if (!focused.current) return;
      const uncertain = isUncertainRequest(err);
      showToast({
        kind: 'error',
        title: uncertain
          ? 'Chưa thể xác nhận yêu cầu thanh toán'
          : 'Không thể mở thanh toán',
        message:
          getErrorMessage(err, 'Vui lòng thử lại sau.', 'Payment Service') +
          (uncertain
            ? ' Hãy kiểm tra đơn hàng trước khi thử thanh toán lại.'
            : ''),
        action: {
          label: 'Kiểm tra đơn hàng',
          onPress: () => void refreshOrders(false, order.order_id),
        },
      });
    } finally {
      actionLock.current = false;
      setPaymentLoading(null);
      if (checkOnReturn && focused.current)
        void refreshOrders(false, order.order_id);
    }
  };

  function paymentButton(order: Order) {
    const attempt = attempts.find((item) => item.orderId === order.order_id);
    if (!attempt && !canPay(order)) return null;
    const busy = attempt && checking.includes(attempt.transactionCode);
    const disabled = Boolean(
      busy ||
      paymentLoading !== null ||
      cancelLoading ||
      refreshing ||
      (!attempt && error),
    );
    const label = attempt
      ? busy
        ? 'Đang kiểm tra…'
        : 'Kiểm tra thanh toán'
      : paymentLoading === order.order_id
        ? 'Đang mở thanh toán…'
        : order.order_order_payment_method_id === 2
          ? 'Thanh toán qua MoMo'
          : 'Thanh toán qua VNPAY';
    return (
      <View className="gap-1">
        <Pressable
          accessibilityRole="button"
          disabled={disabled}
          onPress={() =>
            attempt
              ? void refreshOrders(false, order.order_id)
              : void handlePayment(order)
          }
          style={{ opacity: disabled ? 0.6 : 1 }}
          className={
            attempt
              ? 'min-h-12 flex-row items-center justify-center gap-2 rounded-xl bg-amber-50 p-3'
              : 'min-h-12 flex-row items-center justify-center gap-2 rounded-xl bg-teal-700 p-3'
          }
        >
          <CreditCard size={16} color={attempt ? '#92400e' : '#fff'} />
          <Text
            className={
              attempt
                ? 'font-semibold text-amber-800'
                : 'font-semibold text-white'
            }
          >
            {label}
          </Text>
        </Pressable>
        {attempt && !busy && (
          <Text className="text-center text-xs text-slate-500">
            {notes[attempt.transactionCode] ?? 'Giao dịch đang chờ xác nhận'}
          </Text>
        )}
      </View>
    );
  }

  // ==========================================
  // CANCEL ORDER
  // ==========================================

  const canCancel = (order: Order) =>
    !error &&
    !refreshing &&
    paymentLoading === null &&
    !attempts.some((item) => item.orderId === order.order_id) &&
    order.order_order_processing_status_id === 1 &&
    order.order_order_payment_status_id === 1;

  const handleCancelOrder = async () => {
    if (
      !cancelTarget ||
      cancelLoading ||
      actionLock.current ||
      !canCancel(cancelTarget)
    )
      return;
    actionLock.current = true;
    // Bỏ qua response tải danh sách cũ đang chạy trước thao tác hủy.
    checkRequest.current?.abort();
    setRefreshing(false);
    setChecking([]);
    let refreshAfterCancel = false;
    try {
      setCancelLoading(true);
      const { userId } = await getStoredUser();
      if (!userId) {
        router.replace('/customer/login');
        return;
      }
      const stored = await readPaymentAttempts(userId);
      if (!focused.current || userId !== String(cancelTarget.order_user_id))
        return;
      if (stored.some((item) => item.orderId === cancelTarget.order_id)) {
        refreshAfterCancel = true;
        setCancelTarget(null);
        showToast({
          kind: 'warning',
          title: 'Đơn hàng có giao dịch đang chờ',
          message: 'Vui lòng kiểm tra kết quả thanh toán trước khi hủy đơn.',
        });
        return;
      }
      const response = await customerOrderService.cancelOrder(
        cancelTarget.order_id,
      );
      refreshAfterCancel = true;
      DeviceEventEmitter.emit('order-updated');
      DeviceEventEmitter.emit('warranty-updated');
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
      showToast({
        kind: 'success',
        title: 'Hủy đơn hàng thành công',
        message: response?.message || `Đã hủy đơn #${cancelTarget.order_code}.`,
      });
    } catch (err) {
      const uncertain = isUncertainRequest(err);
      const message = getErrorMessage(err, 'Vui lòng thử lại.');
      if (uncertain) {
        setError(message);
        setCancelTarget(null);
      }
      showToast({
        kind: 'error',
        title: uncertain
          ? 'Chưa thể xác nhận kết quả hủy đơn'
          : 'Không thể hủy đơn hàng',
        message: uncertain
          ? `${message} Vui lòng tải lại danh sách để kiểm tra trạng thái trước khi hủy lại.`
          : message,
        persistent: uncertain,
        action: uncertain
          ? { label: 'Kiểm tra đơn hàng', onPress: () => void refreshOrders() }
          : undefined,
      });
    } finally {
      actionLock.current = false;
      setCancelLoading(false);
      if (refreshAfterCancel && focused.current) void refreshOrders();
    }
  };

  const refreshDisabled =
    refreshing || cancelLoading || paymentLoading !== null;
  const showingPreviousOrders = Boolean(error && hasLoadedOrders);

  // ==========================================
  // LOADING
  // ==========================================

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center gap-3 bg-[#f6f8fb] px-4">
        <ActivityIndicator size="large" color="#0f766e" />
        <Text className="text-sm font-medium text-slate-500">
          Đang tải đơn hàng...
        </Text>
      </View>
    );
  }

  // ==========================================
  // RENDER
  // ==========================================

  return (
    <View className="flex-1 bg-[#f6f8fb]">
      <StoreScrollView
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              if (!refreshDisabled) void refreshOrders();
            }}
            tintColor="#0f766e"
          />
        }
        contentContainerStyle={{
          padding: 16,
          paddingBottom: Math.max(insets.bottom, 16) + 80,
        }}
      >
        {/* Header */}
        <View className="mb-6">
          <View className="flex-row items-center gap-2">
            <ShoppingBag size={16} color="#0f766e" />
            <Text
              style={{ flexShrink: 1 }}
              accessibilityRole="header"
              className="mt-2 text-2xl font-bold text-slate-800"
            >
              Đơn hàng của tôi
            </Text>
          </View>
          <Text className="mt-2 text-sm text-slate-500">
            Theo dõi trạng thái và quản lý các đơn hàng của bạn.
          </Text>
          <View className="mt-4 flex-row flex-wrap items-center gap-2">
            <View className="min-h-11 flex-1 justify-center rounded-xl border border-teal-100 bg-white px-3 py-2">
              <Text className="text-sm text-slate-500">
                {showingPreviousOrders
                  ? 'Số đơn lần tải trước: '
                  : 'Tổng số đơn hàng: '}
                <Text className="font-bold text-teal-700">
                  {hasLoadedOrders ? orders.length : 'Chưa xác định'}
                </Text>
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              disabled={refreshDisabled}
              onPress={() => void refreshOrders()}
              className={`min-h-11 flex-row items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 ${refreshDisabled ? 'opacity-60' : ''}`}
            >
              {refreshing ? (
                <ActivityIndicator size="small" color="#0f766e" />
              ) : (
                <RefreshCw size={16} color="#0f766e" />
              )}
              <Text className="font-semibold text-teal-700">
                {refreshing ? 'Đang tải…' : 'Làm mới'}
              </Text>
            </Pressable>
          </View>
        </View>

        {!!error && (
          <View className="mb-4 gap-3 rounded-2xl border border-amber-200 bg-white p-4">
            <View className="flex-row items-center gap-2">
              <AlertTriangle size={20} color="#b45309" />
              <Text
                accessibilityRole="header"
                className="flex-1 font-bold text-slate-800"
              >
                {showingPreviousOrders
                  ? 'Không thể cập nhật danh sách đơn hàng'
                  : 'Không thể tải đơn hàng'}
              </Text>
            </View>
            <Text className="text-sm leading-5 text-slate-600">
              {showingPreviousOrders
                ? 'Đang hiển thị dữ liệu lần tải trước. Hãy tải lại trước khi thanh toán mới hoặc hủy đơn.'
                : 'Số đơn hàng sẽ hiển thị sau khi hệ thống tải được dữ liệu.'}
            </Text>
            <Text
              accessibilityRole="alert"
              className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900"
            >
              {error}
            </Text>
            <View className="flex-row flex-wrap gap-2">
              <Pressable
                accessibilityRole="button"
                disabled={refreshDisabled}
                onPress={() => void refreshOrders()}
                className={`min-h-11 justify-center rounded-xl bg-teal-700 px-3 ${refreshDisabled ? 'opacity-60' : ''}`}
              >
                <Text className="font-semibold text-white">
                  {refreshing ? 'Đang thử lại…' : 'Thử tải lại'}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.replace('/customer/home')}
                className="min-h-11 justify-center rounded-xl border border-slate-200 px-3"
              >
                <Text className="font-semibold text-slate-700">Về trang chủ</Text>
              </Pressable>
            </View>
          </View>
        )}
        {!error && orders.length === 0 && (
          <View className="items-center rounded-2xl border border-dashed border-slate-200 bg-white px-5 py-12">
            <Package size={32} color="#0f766e" />
            <Text className="mt-4 text-lg font-bold text-slate-800">
              Bạn chưa có đơn hàng
            </Text>
            <Text className="mt-2 text-center text-sm text-slate-500">
              Các đơn hàng bạn đặt sẽ được hiển thị tại đây.
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.replace('/customer/home')}
              className="mt-6 flex-row items-center justify-center gap-2 rounded-xl bg-teal-700 px-6 py-3"
            >
              <ChevronLeft size={18} color="#fff" />
              <Text className="font-semibold text-white">Tiếp tục mua sắm</Text>
            </Pressable>
          </View>
        )}

        {/* Order list */}
        {orders.map((order) => {
          const quantity = order.order_item.reduce(
            (sum, item) => sum + Number(item.order_item_quantity),
            0,
          );
          return (
            <View
              key={order.order_id}
              className="mb-4 overflow-hidden rounded-2xl border border-slate-200 bg-white"
            >
              <View className="gap-3 border-b border-slate-100 bg-slate-50 p-4">
                <View>
                  <View className="flex-row items-center gap-2">
                    <Package size={16} color="#0f766e" />
                    <Text
                      style={{ flexShrink: 1 }}
                      className="text-xs text-slate-500"
                    >
                      Mã đơn hàng
                    </Text>
                  </View>
                  <Text className="mt-1 text-base font-bold text-slate-800">
                    #{order.order_code}
                  </Text>
                </View>
                <View className="flex-row items-center gap-2">
                  <CalendarDays size={16} color="#0f766e" />
                  <Text
                    style={{ flexShrink: 1 }}
                    className="text-xs text-slate-500"
                  >
                    Ngày đặt: {formatDate(order.order_created_at)}
                  </Text>
                </View>
                <View className="flex-row items-center gap-2">
                  {order.order_order_delivery_method_id === 1 ? (
                    <Truck size={16} color="#0f766e" />
                  ) : (
                    <Store size={16} color="#0f766e" />
                  )}
                  <Text
                    style={{ flexShrink: 1 }}
                    className="self-start rounded-full border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600"
                  >
                    {deliveryMethodMap[order.order_order_delivery_method_id] ||
                      'Không xác định'}
                  </Text>
                </View>
                <View
                  className={`flex-row items-center gap-1.5 self-start rounded-full border px-3 py-2 text-xs font-semibold ${getProcessingStatusClass(order.order_order_processing_status_id)}`}
                >
                  <ProcessingStatusIcon
                    statusId={order.order_order_processing_status_id}
                  />
                  <Text
                    className="flex-shrink text-xs font-semibold"
                    style={{
                      color: getProcessingStatusColor(
                        order.order_order_processing_status_id,
                      ),
                    }}
                  >
                    {processingStatusMap[
                      order.order_order_processing_status_id
                    ] || 'Không xác định'}
                  </Text>
                </View>
              </View>
              <View className="gap-3 p-4">
                <View>
                  <View className="flex-row items-center gap-2">
                    <UserRound size={16} color="#0f766e" />
                    <Text
                      style={{ flexShrink: 1 }}
                      className="text-xs text-slate-500"
                    >
                      Người nhận
                    </Text>
                  </View>
                  <Text className="mt-1 font-semibold text-slate-800">
                    {order.order_recipient_name}
                  </Text>
                </View>
                <View>
                  <View className="flex-row items-center gap-2">
                    <Phone size={16} color="#0f766e" />
                    <Text
                      style={{ flexShrink: 1 }}
                      className="text-xs text-slate-500"
                    >
                      Số điện thoại
                    </Text>
                  </View>
                  <Text className="mt-1 font-semibold text-slate-800">
                    {order.order_recipient_phone}
                  </Text>
                </View>
                <View className="flex-row flex-wrap items-end justify-between gap-3">
                  <View>
                    <Text className="text-xs text-slate-500">
                      Số lượng sản phẩm
                    </Text>
                    <Text className="mt-1 font-semibold text-slate-800">
                      {quantity} sản phẩm
                    </Text>
                  </View>
                  <View className="items-end">
                    <Text className="text-xs text-slate-500">
                      Tổng thanh toán
                    </Text>
                    <Text className="mt-1 text-lg font-bold text-rose-600">
                      {formatPrice(order.order_total_amount)}
                    </Text>
                  </View>
                </View>
                <View className="gap-2 rounded-xl bg-slate-50 p-3">
                  <View className="flex-row items-center gap-2">
                    <CreditCard size={16} color="#0f766e" />
                    <Text
                      style={{ flexShrink: 1 }}
                      className="text-sm text-slate-500"
                    >
                      Thanh toán:{' '}
                      <Text className="font-semibold text-slate-700">
                        {paymentMethodMap[
                          order.order_order_payment_method_id
                        ] || 'Không xác định'}
                      </Text>
                    </Text>
                  </View>
                  <Text
                    className={`self-start rounded-full border px-3 py-1 text-xs font-semibold ${getPaymentStatusClass(order.order_order_payment_status_id)}`}
                  >
                    {paymentStatusMap[order.order_order_payment_status_id] ||
                      'Không xác định'}
                  </Text>
                </View>
              </View>
              <View className="gap-2 border-t border-slate-100 p-4">
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Xem chi tiết đơn ${order.order_code}`}
                  onPress={() => {
                    setSelectedOrder(order);
                  }}
                  className="min-h-12 items-center justify-center rounded-xl bg-teal-700 p-3"
                >
                  <Text className="text-sm font-semibold text-white">
                    Xem chi tiết
                  </Text>
                </Pressable>
                {paymentButton(order)}
                {canCancel(order) && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Hủy đơn ${order.order_code}`}
                    disabled={cancelLoading || paymentLoading !== null}
                    onPress={() => {
                      setCancelTarget(order);
                    }}
                    className="min-h-12 items-center justify-center rounded-xl border border-rose-200 p-3"
                  >
                    <Text className="text-sm font-semibold text-rose-600">
                      Hủy đơn hàng
                    </Text>
                  </Pressable>
                )}
              </View>
            </View>
          );
        })}
      </StoreScrollView>

      {/* CANCEL CONFIRMATION MODAL */}
      <Modal
        visible={cancelTarget !== null}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!cancelLoading) setCancelTarget(null);
        }}
        statusBarTranslucent
        navigationBarTranslucent
      >
        <View className="flex-1 bg-slate-950/50">
          <View
            className="flex-1 justify-center  p-4"
            style={{
              paddingTop: insets.top + 16,
              paddingBottom: insets.bottom + 16,
            }}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Đóng xác nhận hủy"
              disabled={cancelLoading}
              onPress={() => setCancelTarget(null)}
              className="absolute inset-0"
            />
            {cancelTarget && (
              <View
                accessibilityViewIsModal
                className="max-h-full overflow-hidden rounded-2xl bg-white"
              >
                <ScrollView contentContainerStyle={{ padding: 20 }}>
                  <View className="flex-row items-center justify-between gap-2">
                    <View className="flex-row items-center gap-2">
                      <AlertTriangle size={16} color="#e11d48" />
                      <Text
                        style={{ flexShrink: 1 }}
                        accessibilityRole="header"
                        className="flex-1 text-lg font-bold text-slate-800"
                      >
                        Xác nhận hủy đơn hàng
                      </Text>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Đóng xác nhận hủy"
                      disabled={cancelLoading}
                      onPress={() => setCancelTarget(null)}
                      className="h-11 w-11 items-center justify-center"
                    >
                      <X size={20} color="#64748b" />
                    </Pressable>
                  </View>
                  <Text className="mt-2 text-sm text-slate-600">
                    Bạn có chắc chắn muốn hủy đơn hàng này không?
                  </Text>
                  <View className="mt-4 rounded-xl border border-slate-100 bg-slate-50 p-4">
                    <View className="flex-row items-center gap-2">
                      <Package size={16} color="#0f766e" />
                      <Text
                        style={{ flexShrink: 1 }}
                        className="text-xs text-slate-500"
                      >
                        Mã đơn hàng
                      </Text>
                    </View>
                    <Text className="mt-1 font-bold text-slate-800">
                      #{cancelTarget.order_code}
                    </Text>
                    <Text className="mt-2 text-sm text-slate-600">
                      Tổng tiền:{' '}
                      <Text className="font-bold text-rose-600">
                        {formatPrice(cancelTarget.order_total_amount)}
                      </Text>
                    </Text>
                  </View>
                  <Text className="mt-4 text-sm text-slate-500">
                    Sau khi hủy, đơn hàng sẽ không thể tiếp tục xử lý.
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    disabled={cancelLoading || !canCancel(cancelTarget)}
                    onPress={handleCancelOrder}
                    className={`mt-5 min-h-12 items-center justify-center rounded-xl bg-rose-600 p-3 ${cancelLoading || !canCancel(cancelTarget) ? 'opacity-60' : ''}`}
                  >
                    <Text className="font-semibold text-white">
                      {cancelLoading ? 'Đang hủy...' : 'Xác nhận hủy'}
                    </Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    disabled={cancelLoading}
                    onPress={() => setCancelTarget(null)}
                    className="mt-2 min-h-12 items-center justify-center rounded-xl border border-slate-200 p-3"
                  >
                    <Text className="font-semibold text-slate-600">
                      Quay lại
                    </Text>
                  </Pressable>
                </ScrollView>
              </View>
            )}
          </View>
        </View>
        <CustomerToast />
      </Modal>

      {/* ORDER DETAIL MODAL */}
      <Modal
        visible={selectedOrder !== null || paymentCheckout !== null}
        transparent
        animationType="slide"
        onRequestClose={() => {
          if (paymentLoading !== null) return;
          if (paymentCheckout) closeCheckout(paymentCheckout);
          else setSelectedOrder(null);
        }}
        statusBarTranslucent
        navigationBarTranslucent
      >
        {paymentCheckout && (
          <PaymentWebView
            checkout={paymentCheckout}
            onClose={() => {
              if (paymentLoading === null) closeCheckout(paymentCheckout);
            }}
            onOpenBrowser={() => void openCheckoutInBrowser(paymentCheckout)}
          />
        )}
        <View
          className="flex-1 bg-slate-950/50"
          style={paymentCheckout ? { display: 'none' } : undefined}
        >
          <View
            className="flex-1 justify-end"
            style={{ paddingTop: insets.top + 16 }}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Đóng chi tiết"
              disabled={paymentLoading !== null}
              onPress={() => setSelectedOrder(null)}
              className="flex-1"
            />
            {selectedOrder && (
              <View
                accessibilityViewIsModal
                className="max-h-[95%] rounded-t-3xl bg-white"
                style={{ paddingBottom: Math.max(insets.bottom, 16) }}
              >
                <View className="flex-row items-center justify-between gap-3 rounded-t-3xl border-b border-slate-100 bg-teal-50 px-5 py-3">
                  <View className="flex-1">
                    <Text
                      accessibilityRole="header"
                      className="font-bold text-slate-800"
                    >
                      Chi tiết đơn hàng
                    </Text>
                    <Text className="mt-1 text-sm text-slate-500">
                      #{selectedOrder.order_code}
                    </Text>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Đóng chi tiết"
                    disabled={paymentLoading !== null}
                    onPress={() => setSelectedOrder(null)}
                    className="h-11 w-11 items-center justify-center"
                  >
                    <X size={20} color="#64748b" />
                  </Pressable>
                </View>
                <ScrollView contentContainerStyle={{ padding: 20 }}>
                  {/* ORDER INFORMATION */}
                  <View className="flex-row items-center gap-2">
                    <ReceiptText size={16} color="#0f766e" />
                    <Text
                      style={{ flexShrink: 1 }}
                      className="mb-3 font-bold text-slate-800"
                    >
                      Thông tin đơn hàng
                    </Text>
                  </View>
                  <View className="gap-4 rounded-xl border border-slate-100 p-4">
                    <View>
                      <View className="flex-row items-center gap-2">
                        <CalendarDays size={16} color="#0f766e" />
                        <Text
                          style={{ flexShrink: 1 }}
                          className="text-xs text-slate-500"
                        >
                          Ngày đặt
                        </Text>
                      </View>
                      <Text className="mt-1 text-sm font-semibold text-slate-800">
                        {formatDate(selectedOrder.order_created_at)}
                      </Text>
                    </View>
                    <View>
                      <Text className="text-xs text-slate-500">
                        Hình thức nhận hàng
                      </Text>
                      <View className="flex-row items-center gap-2">
                        {selectedOrder.order_order_delivery_method_id === 1 ? (
                          <Truck size={16} color="#0f766e" />
                        ) : (
                          <Store size={16} color="#0f766e" />
                        )}
                        <Text
                          style={{ flexShrink: 1 }}
                          className="mt-1 text-sm font-semibold text-slate-800"
                        >
                          {deliveryMethodMap[
                            selectedOrder.order_order_delivery_method_id
                          ] || 'Không xác định'}
                        </Text>
                      </View>
                    </View>
                    <View>
                      <Text className="text-xs text-slate-500">Trạng thái</Text>
                      <View
                        className={`mt-1 flex-row items-center gap-1.5 self-start rounded-full border px-3 py-2 text-xs font-semibold ${getProcessingStatusClass(selectedOrder.order_order_processing_status_id)}`}
                      >
                        <ProcessingStatusIcon
                          statusId={
                            selectedOrder.order_order_processing_status_id
                          }
                        />
                        <Text
                          className="flex-shrink text-xs font-semibold"
                          style={{
                            color: getProcessingStatusColor(
                              selectedOrder.order_order_processing_status_id,
                            ),
                          }}
                        >
                          {processingStatusMap[
                            selectedOrder.order_order_processing_status_id
                          ] || 'Không xác định'}
                        </Text>
                      </View>
                    </View>
                    <View>
                      <View className="flex-row items-center gap-2">
                        <CreditCard size={16} color="#0f766e" />
                        <Text
                          style={{ flexShrink: 1 }}
                          className="text-xs text-slate-500"
                        >
                          Thanh toán
                        </Text>
                      </View>
                      <Text className="mt-1 text-sm font-semibold text-slate-800">
                        {paymentMethodMap[
                          selectedOrder.order_order_payment_method_id
                        ] || 'Không xác định'}
                      </Text>
                    </View>
                  </View>
                  {/* RECIPIENT INFORMATION */}
                  <Text className="mb-3 mt-6 font-bold text-slate-800">
                    Thông tin người nhận
                  </Text>
                  <View className="gap-4 rounded-xl border border-slate-100 p-4">
                    <View>
                      <View className="flex-row items-center gap-2">
                        <UserRound size={16} color="#0f766e" />
                        <Text
                          style={{ flexShrink: 1 }}
                          className="text-xs text-slate-500"
                        >
                          Họ và tên
                        </Text>
                      </View>
                      <Text className="mt-1 text-sm font-semibold text-slate-800">
                        {selectedOrder.order_recipient_name}
                      </Text>
                    </View>
                    <View>
                      <View className="flex-row items-center gap-2">
                        <Phone size={16} color="#0f766e" />
                        <Text
                          style={{ flexShrink: 1 }}
                          className="text-xs text-slate-500"
                        >
                          Số điện thoại
                        </Text>
                      </View>
                      <Text className="mt-1 text-sm font-semibold text-slate-800">
                        {selectedOrder.order_recipient_phone}
                      </Text>
                    </View>
                    <View>
                      <View className="flex-row items-center gap-2">
                        <MapPin size={16} color="#0f766e" />
                        <Text
                          style={{ flexShrink: 1 }}
                          className="text-xs text-slate-500"
                        >
                          Địa chỉ
                        </Text>
                      </View>
                      <Text className="mt-1 text-sm font-semibold leading-6 text-slate-800">
                        {selectedOrder.order_address_line},{' '}
                        {selectedOrder.order_ward},{' '}
                        {selectedOrder.order_province}
                      </Text>
                    </View>
                  </View>
                  {/* PRODUCTS */}
                  <View className="mb-3 mt-6 flex-row flex-wrap justify-between gap-2">
                    <Text className="font-bold text-slate-800">Sản phẩm</Text>
                    <Text className="text-sm text-slate-500">
                      {selectedOrder.order_item.reduce(
                        (sum, item) => sum + Number(item.order_item_quantity),
                        0,
                      )}{' '}
                      sản phẩm
                    </Text>
                  </View>
                  {selectedOrder.order_item.map((item) => (
                    <View
                      key={item.order_item_id}
                      className="mb-3 rounded-xl border border-slate-100 p-4"
                    >
                      <View className="flex-row items-start gap-3">
                        {item.order_item_product_image &&
                        (imageAttempts[item.order_item_id] ?? 0) < 4 ? (
                          <Image
                            source={{
                              uri: imageUrl(
                                item.order_item_product_image,
                                imageAttempts[item.order_item_id],
                              ),
                            }}
                            accessibilityLabel={item.order_item_product_name}
                            resizeMode="contain"
                            onError={() =>
                              setImageAttempts((current) => ({
                                ...current,
                                [item.order_item_id]:
                                  (current[item.order_item_id] ?? 0) + 1,
                              }))
                            }
                            className="h-20 w-20 rounded-xl bg-slate-50"
                          />
                        ) : (
                          <View className="h-20 w-20 items-center justify-center rounded-xl bg-slate-50">
                            <Package size={32} color="#cbd5e1" />
                          </View>
                        )}
                        <View className="min-w-0 flex-1">
                          <Text className="text-sm font-semibold text-slate-800">
                            {item.order_item_product_name}
                          </Text>
                          <Text className="mt-1 text-xs text-slate-500">
                            SKU: {item.order_item_sku}
                          </Text>
                          {!!item.order_item_serial_number && (
                            <Text className="mt-1 text-xs text-slate-500">
                              Serial: {item.order_item_serial_number}
                            </Text>
                          )}
                        </View>
                      </View>
                      {item.order_item_promotion_id != null && (
                        <View className="mt-3 rounded-lg border border-emerald-100 bg-emerald-50 p-3">
                          <View className="flex-row items-center gap-2">
                            <Tag size={16} color="#047857" />
                            <Text
                              style={{ flexShrink: 1 }}
                              className="text-xs font-semibold text-emerald-800"
                            >
                              Khuyến mãi trực tiếp
                            </Text>
                          </View>
                          <Text className="mt-1 text-sm font-semibold text-emerald-700">
                            {item.order_item_promotion_name ||
                              `Khuyến mãi #${item.order_item_promotion_id}`}
                          </Text>
                          <Text className="mt-1 text-xs text-emerald-700">
                            Mã khuyến mãi: #{item.order_item_promotion_id}
                          </Text>
                          <Text className="mt-1 text-xs font-medium text-emerald-700">
                            Tiết kiệm:{' '}
                            {formatPrice(
                              item.order_item_direct_discount_amount,
                            )}
                          </Text>
                        </View>
                      )}
                      <View className="mt-3 flex-row flex-wrap items-end justify-between gap-3">
                        <View>
                          <Text className="text-xs text-slate-500">
                            Đơn giá
                          </Text>
                          <Text className="mt-1 text-sm text-slate-700">
                            {formatPrice(item.order_item_unit_price)} ×{' '}
                            {item.order_item_quantity}
                          </Text>
                        </View>
                        <View className="items-end">
                          <Text className="text-xs text-slate-500">
                            Thành tiền
                          </Text>
                          <Text className="mt-1 text-sm font-bold text-slate-800">
                            {formatPrice(item.order_item_subtotal)}
                          </Text>
                        </View>
                      </View>
                    </View>
                  ))}
                  {/* PAYMENT */}
                  <View className="flex-row items-center gap-2">
                    <CreditCard size={16} color="#0f766e" />
                    <Text
                      style={{ flexShrink: 1 }}
                      className="mb-3 mt-6 font-bold text-slate-800"
                    >
                      Thanh toán
                    </Text>
                  </View>
                  <View className="gap-3 rounded-xl border border-slate-100 p-4">
                    <View className="flex-row flex-wrap items-center justify-between gap-3">
                      <Text className="text-sm text-slate-500">Trạng thái</Text>
                      <Text
                        className={`rounded-full border px-3 py-1 text-xs font-semibold ${getPaymentStatusClass(selectedOrder.order_order_payment_status_id)}`}
                      >
                        {paymentStatusMap[
                          selectedOrder.order_order_payment_status_id
                        ] || 'Không xác định'}
                      </Text>
                    </View>
                    {selectedOrder.order_order_payment_status_id === 1 &&
                      selectedOrder.order_order_payment_method_id === 1 && (
                        <Text className="rounded-xl border border-blue-100 bg-blue-50 p-3 text-sm text-blue-700">
                          Đơn hàng sẽ được thanh toán khi nhận hàng.
                        </Text>
                      )}
                    {paymentButton(selectedOrder)}
                    <View className="flex-row flex-wrap justify-between gap-3 border-t border-slate-100 pt-3">
                      <Text className="text-sm text-slate-500">Tạm tính</Text>
                      <Text className="text-sm font-medium text-slate-800">
                        {formatPrice(selectedOrder.order_subtotal)}
                      </Text>
                    </View>
                    <View className="flex-row flex-wrap justify-between gap-3">
                      <Text className="text-sm text-slate-500">
                        Phí vận chuyển
                      </Text>
                      <Text className="text-sm font-medium text-slate-800">
                        {formatPrice(selectedOrder.order_shipping_fee)}
                      </Text>
                    </View>
                    <View className="flex-row flex-wrap justify-between gap-3">
                      <View className="flex-row items-center gap-2">
                        <Tag size={16} color="#047857" />
                        <Text
                          style={{ flexShrink: 1 }}
                          className="text-sm text-slate-500"
                        >
                          Giảm giá trực tiếp
                        </Text>
                      </View>
                      <Text className="text-sm font-medium text-emerald-600">
                        -{' '}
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
                      </Text>
                    </View>
                    {selectedOrder.order_coupon_id != null && (
                      <View className="rounded-xl border border-violet-100 bg-violet-50 p-3">
                        <View className="flex-row items-center gap-2">
                          <TicketPercent size={16} color="#7c3aed" />
                          <Text
                            style={{ flexShrink: 1 }}
                            className="text-xs font-semibold text-violet-800"
                          >
                            Coupon đã áp dụng
                          </Text>
                        </View>
                        <Text className="mt-1 text-sm font-semibold text-violet-700">
                          {selectedOrder.order_coupon_name ||
                            `Coupon #${selectedOrder.order_coupon_id}`}
                        </Text>
                        <Text className="mt-1 text-xs text-violet-700">
                          Mã coupon: #{selectedOrder.order_coupon_id}
                        </Text>
                      </View>
                    )}
                    <View className="flex-row flex-wrap justify-between gap-3">
                      <View className="flex-row items-center gap-2">
                        <TicketPercent size={16} color="#7c3aed" />
                        <Text
                          style={{ flexShrink: 1 }}
                          className="text-sm text-slate-500"
                        >
                          Giảm giá coupon
                        </Text>
                      </View>
                      <Text className="text-sm font-medium text-emerald-600">
                        -{' '}
                        {formatPrice(
                          selectedOrder.order_coupon_discount_amount,
                        )}
                      </Text>
                    </View>
                    <View className="flex-row flex-wrap justify-between gap-3 border-t border-slate-100 pt-3">
                      <Text className="text-sm font-semibold text-slate-600">
                        Tổng giảm giá
                      </Text>
                      <Text className="text-sm font-bold text-emerald-600">
                        - {formatPrice(selectedOrder.order_discount_amount)}
                      </Text>
                    </View>
                    <View className="flex-row flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
                      <Text className="font-bold text-slate-800">
                        Tổng cộng
                      </Text>
                      <Text className="text-xl font-bold text-rose-600">
                        {formatPrice(selectedOrder.order_total_amount)}
                      </Text>
                    </View>
                  </View>
                </ScrollView>
                <View className="border-t border-slate-100 px-5 pt-3">
                  <Pressable
                    accessibilityRole="button"
                    disabled={paymentLoading !== null}
                    onPress={() => setSelectedOrder(null)}
                    className="min-h-12 items-center justify-center rounded-xl bg-teal-700 p-3"
                  >
                    <Text className="font-semibold text-white">Đóng</Text>
                  </Pressable>
                </View>
              </View>
            )}
          </View>
        </View>
        <CustomerToast />
      </Modal>
    </View>
  );
}
