
import { isAxiosError } from 'axios';
import { LinearGradient } from 'expo-linear-gradient';
import {
  Bot, Check, MapPin, Menu, MessageCircle, Mic, Package, Pencil, Plus, RefreshCw, Send,
  ShieldCheck, ShoppingBag, ShoppingCart, Store, Trash2, TriangleAlert, Truck, Wallet, X,
} from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator, Animated, DeviceEventEmitter, Easing, Keyboard, KeyboardAvoidingView, Modal,
  PanResponder, Platform, Pressable, ScrollView, Text, TextInput, useWindowDimensions, View, type PanResponderInstance,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { MarkdownMessage } from '@/components/ai-chatbox';
import {
  aiServiceMultiAgent, type Approval, type ApprovalStatus, type Conversation,
  type ConversationMessage, type MultiAgentChatResponse,
} from '@/lib/axios/services/customer-services/ai_service_multi_agent';
import { getStoredUser } from '@/lib/storage/secure_storage';

type Dialog = { type: 'rename' | 'delete'; conversation: Conversation };
type Operation = 'send' | 'resume' | 'create' | 'rename' | 'delete';
type History = {
  conversationId: string;
  messages: ConversationMessage[];
  approvals: Approval[];
  status: ApprovalStatus;
};

const NEW_TITLE = 'Cuộc trò chuyện mới';
const PROMPTS = ['Bạn có thể làm gì?', 'Xin chào, hãy giới thiệu về bạn'];
const MESSAGE_MAX_LENGTH = 6000;

// ==================== SPEECH TO TEXT ====================

const SPEECH_RESULTS = 'android.speech.extra.RESULTS';

function useChatSpeech(enabled: boolean, conversationId: string | null, onTranscript: (text: string) => void) {
  const [active, setActive] = useState(false);
  const [error, setError] = useState('');
  const current = useRef<{ discard: boolean } | null>(null);

  // Bỏ kết quả nếu người dùng đã rời chat. Hộp thoại Android tự quản lý micro.
  const cancel = useCallback(() => {
    if (current.current) current.current.discard = true;
  }, []);

  useEffect(() => cancel, [conversationId, enabled, cancel]);

  async function start() {
    if (!enabled || current.current || Platform.OS !== 'android') return;

    const attempt = { discard: false };
    current.current = attempt;
    setActive(true);
    setError('');

    try {
      const { startActivityAsync, ResultCode } = await import('expo-intent-launcher');
      if (attempt.discard) return;

      Keyboard.dismiss();
      const result = await startActivityAsync('android.speech.action.RECOGNIZE_SPEECH', {
        extra: {
          'android.speech.extra.LANGUAGE_MODEL': 'free_form',
          'android.speech.extra.LANGUAGE': 'vi-VN',
          'android.speech.extra.MAX_RESULTS': 1,
        },
      });

      if (attempt.discard || result.resultCode === ResultCode.Canceled) return;

      const alternatives = asRecord(result.extra)[SPEECH_RESULTS];
      const transcript = Array.isArray(alternatives)
        ? alternatives.find((entry): entry is string => typeof entry === 'string' && !!entry.trim())
        : undefined;
      if (result.resultCode === ResultCode.Success && transcript) {
        onTranscript(transcript.trim());
      } else {
        setError('Chưa nhận diện được giọng nói. Vui lòng thử lại.');
      }
    } catch {
      if (!attempt.discard) {
        setError('Không thể mở nhận diện giọng nói trên Android. Bạn có thể dùng micro trên bàn phím.');
      }
    } finally {
      current.current = null;
      setActive(false);
    }
  }

  return { active, error, start, clearError: () => setError(''), cancel };
}

// ==================== HITL DISPLAY ====================

const approvalActionLabels: Record<string, string> = {
  create_order: "đặt hàng",
  cancel_order: "hủy đơn hàng",
  add_cart_item: "thêm sản phẩm vào giỏ hàng",
  update_cart_quantity: "cập nhật số lượng sản phẩm",
  remove_cart_item: "xóa sản phẩm khỏi giỏ hàng",
  clear_cart: "xóa toàn bộ giỏ hàng",
  update_account_information: "cập nhật thông tin tài khoản",
  update_customer_information: "cập nhật thông tin khách hàng",
  create_customer_address: "thêm địa chỉ",
  update_customer_address: "chỉnh sửa địa chỉ",
  delete_customer_address: "xóa địa chỉ",
  set_default_customer_address: "thiết lập địa chỉ mặc định",
};

const approvalFieldLabels: Record<string, string> = {
  order_id: "ID đơn hàng",
  order_code: "Mã đơn hàng",
  order_total_amount: "Tổng giá trị đơn hàng",
  product_name: "Tên sản phẩm",
  sku: "Mã phiên bản (SKU)",
  quantity: "Số lượng",
  price: "Đơn giá",
  total_price: "Thành tiền",
  user_name: "Tên tài khoản mới",
  user_phone: "Số điện thoại mới",
  customer_full_name: "Họ và tên",
  customer_date_of_birth: "Ngày sinh",
  customer_gender: "Giới tính",
  address_id: "Mã địa chỉ",
  customer_address_id: "Mã địa chỉ",
  current_address: "Địa chỉ hiện tại",
  customer_address_line: "Địa chỉ chi tiết",
  customer_address_ward: "Phường/xã",
  customer_address_province: "Tỉnh/thành phố",
  customer_address_default: "Địa chỉ mặc định",
};

function formatApprovalValue(key: string, value: unknown): string {
  if (value === null || value === undefined) return "Chưa có thông tin";
  if (["order_total_amount", "price", "total_price"].includes(key)) return orderMoney(value);

  if (key === "customer_gender" && typeof value === "string") {
    const genders: Record<string, string> = { MALE: "Nam", FEMALE: "Nữ", OTHER: "Khác" };
    return genders[value] ?? value;
  }

  if (key === "customer_date_of_birth" && typeof value === "string") {
    const date = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (date) return `${date[3]}/${date[2]}/${date[1]}`;
  }

  if (typeof value === "boolean") return value ? "Có" : "Không";

  if (key === "current_address" && typeof value === "object" && !Array.isArray(value)) {
    const address = value as Record<string, unknown>;
    const parts = [address.customer_address_line, address.customer_address_ward, address.customer_address_province]
      .filter((part): part is string => typeof part === "string" && part.trim().length > 0);
    if (parts.length) {
      const defaultStatus = typeof address.customer_address_default === "boolean"
        ? `\nĐịa chỉ mặc định: ${address.customer_address_default ? "Có" : "Không"}` : "";
      return parts.join(", ") + defaultStatus;
    }
  }

  if (Array.isArray(value)) return value.map((item) => formatApprovalValue(key, item)).join("\n") || "Không có";
  if (typeof value === "object") {
    return Object.entries(value).map(([field, item]) =>
      `${approvalFieldLabels[field] ?? field}: ${formatApprovalValue(field, item)}`
    ).join("\n") || "Không có thông tin";
  }

  return String(value);
}

// ==================== ORDER CONFIRMATION ====================

const vndFormatter = new Intl.NumberFormat("vi-VN", {
  style: "currency", currency: "VND", maximumFractionDigits: 2,
});

function asRecord(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown> : {};
}

function orderText(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return "";
}

function orderNumber(value: unknown): number | null {
  if (typeof value !== "number" && (typeof value !== "string" || !/^\d+(?:\.\d+)?$/.test(value.trim()))) return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : null;
}

function orderMoney(value: unknown): string {
  const amount = orderNumber(value);
  return amount === null ? "Chưa có thông tin" : vndFormatter.format(amount);
}

// Chỉ nhận diện tin nhắn HITL đặt hàng dạng thô của API hiện tại.
// Không ẩn phản hồi tư vấn, thông báo lỗi hoặc kết quả đặt hàng thành công.
function isRawOrderConfirmation(message: ConversationMessage): boolean {
  if (message.role !== "assistant") return false;
  const lines = message.content.trim().split(/\r?\n/);
  const heading = (lines[0] ?? "").replace(/^[#*\s]+|[*\s]+$/g, "").trim();
  if (heading !== "Bạn có xác nhận đặt đơn hàng này không?") return false;
  const raw = lines.slice(1).join("\n");
  return ["fulfillmentType", "items", "paymentMethod", "totalAmount"].every((key) =>
    new RegExp(`^\\s*[-*]\\s+\\*{0,2}${key}\\*{0,2}\\s*:`, "m").test(raw)
  );
}

// Nhận diện đúng payload hủy đơn dạng Markdown thô, không ẩn các phản hồi tra cứu khác.
function parseRawCancelConfirmation(message: ConversationMessage): Record<string, string> | null {
  if (message.role !== "assistant") return null;
  const lines = message.content.trim().split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const heading = (lines[0] ?? "").replace(/^[#*\s]+|[*\s]+$/g, "").trim();
  if (/^(?:Bạn có xác nhận hủy đơn hàng(?:\s+[^?]+)? không\?|Xác nhận hủy đơn hàng)$/i.test(heading)) lines.shift();
  const result: Record<string, string> = {};
  for (const line of lines) {
    const match = /^[-*]\s+(order_id|order_code|order_total_amount)\s*:\s*(.+)$/.exec(line.replace(/\*\*/g, ""));
    if (!match || Object.prototype.hasOwnProperty.call(result, match[1])) return null;
    result[match[1]] = match[2].trim().replace(/^`|`$/g, "");
  }
  if (Object.keys(result).length !== 3 || !/^\d+$/.test(result.order_id ?? "") || !result.order_code || orderNumber(result.order_total_amount) === null) return null;
  return result;
}

function matchesCancelApproval(message: ConversationMessage, approvals: Approval[]): boolean {
  const raw = parseRawCancelConfirmation(message);
  if (!raw) return false;
  return approvals.some((approval) => {
    if (approval.action !== "cancel_order") return false;
    const data = asRecord(approval.data);
    return orderText(data.order_id) === raw.order_id && orderText(data.order_code) === raw.order_code
      && orderNumber(data.order_total_amount) === orderNumber(raw.order_total_amount);
  });
}

const cartApprovalUI = {
  add_cart_item: {
    title: "Thêm vào giỏ hàng",
    confirm: "Thêm vào giỏ",
    description: "Kiểm tra phiên bản, số lượng và đơn giá trước khi thêm.",
    question: "Bạn có xác nhận thêm sản phẩm vào giỏ hàng không?",
    fields: ["product_name", "sku", "quantity", "price", "total_price"],
    icon: ShoppingCart,
    destructive: false,
  },
  update_cart_quantity: {
    title: "Cập nhật số lượng",
    confirm: "Lưu số lượng",
    description: "Số lượng bên dưới là số lượng mới của sản phẩm trong giỏ hàng.",
    question: "Bạn có xác nhận cập nhật số lượng sản phẩm không?",
    fields: ["sku", "quantity"],
    icon: Pencil,
    destructive: false,
  },
  remove_cart_item: {
    title: "Xóa sản phẩm",
    confirm: "Xóa sản phẩm",
    description: "Toàn bộ số lượng của phiên bản này sẽ được xóa khỏi giỏ hàng.",
    question: "Bạn có xác nhận xóa sản phẩm khỏi giỏ hàng không?",
    fields: ["sku"],
    icon: Trash2,
    destructive: true,
  },
  clear_cart: {
    title: "Xóa toàn bộ giỏ hàng",
    confirm: "Xóa giỏ hàng",
    description: "Tất cả sản phẩm trong giỏ hàng sẽ bị xóa. Thao tác này không hủy các đơn hàng đã đặt.",
    question: "Bạn có xác nhận xóa toàn bộ sản phẩm trong giỏ hàng không?",
    fields: [],
    icon: Trash2,
    destructive: true,
  },
} as const;

type CartApprovalAction = keyof typeof cartApprovalUI;

function isCartApprovalAction(action: string): action is CartApprovalAction {
  return Object.prototype.hasOwnProperty.call(cartApprovalUI, action);
}

function isDestructiveApproval(action: string): boolean {
  return action === "cancel_order" || (isCartApprovalAction(action) && cartApprovalUI[action].destructive);
}

function approvalButtonLabel(action: string, approved: boolean): string {
  if (action === "cancel_order") return approved ? "Xác nhận hủy đơn" : "Giữ đơn hàng";
  if (isCartApprovalAction(action)) {
    return approved ? cartApprovalUI[action].confirm : isDestructiveApproval(action) ? "Giữ nguyên" : "Hủy";
  }
  return approved ? (action === "create_order" ? "Xác nhận đặt hàng" : "Xác nhận") : "Hủy";
}

function cartQuantity(value: unknown): number | null {
  const quantity = orderNumber(value);
  return quantity !== null && Number.isSafeInteger(quantity) && quantity > 0 ? quantity : null;
}

// Nhận diện nội dung HITL đã lưu trong lịch sử dựa trên đúng câu hỏi và trường dữ liệu.
// Không coi phản hồi tra cứu sản phẩm hoặc giỏ hàng thông thường là yêu cầu xác nhận.
function parseRawCartConfirmation(message: ConversationMessage): { action: CartApprovalAction; data: Record<string, string> } | null {
  if (message.role !== "assistant") return null;
  const lines = message.content.trim().split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const heading = (lines.shift() ?? "").replace(/^[#*\s]+|[*\s]+$/g, "").trim();
  const action = (Object.keys(cartApprovalUI) as CartApprovalAction[]).find((key) => cartApprovalUI[key].question === heading);
  if (!action) return null;
  const fields: readonly string[] = cartApprovalUI[action].fields;
  const data: Record<string, string> = {};
  for (const line of lines) {
    const match = /^[-*]\s+([^:]+):\s*(.+)$/.exec(line.replace(/\*\*/g, ""));
    if (!match) return null;
    const label = match[1].trim().replace(/^`|`$/g, "");
    const key = fields.find((field) => field === label || approvalFieldLabels[field] === label);
    if (!key || Object.prototype.hasOwnProperty.call(data, key)) return null;
    const value = match[2].trim().replace(/^`|`$/g, "");
    if (!value) return null;
    data[key] = value;
  }
  if (fields.length !== Object.keys(data).length) return null;
  if (fields.includes("quantity") && cartQuantity(data.quantity) === null) return null;
  if (fields.includes("price") && (orderNumber(data.price) === null || orderNumber(data.total_price) === null)) return null;
  return { action, data };
}

function matchesCartApproval(message: ConversationMessage, approvals: Approval[]): boolean {
  const raw = parseRawCartConfirmation(message);
  if (!raw) return false;
  return approvals.some((approval) => {
    if (approval.action !== raw.action) return false;
    const data = asRecord(approval.data);
    if (Object.keys(data).length !== Object.keys(raw.data).length) return false;
    return Object.entries(raw.data).every(([key, value]) =>
      ["quantity", "price", "total_price"].includes(key)
        ? orderNumber(data[key]) === orderNumber(value)
        : orderText(data[key]) === value,
    );
  });
}

function errorMessage(error: unknown, fallback: string): string {
  if (isAxiosError(error)) {
    const status = error.response?.status;
    if (status === 401) return "Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.";
    const data = error.response?.data;
    if (typeof data?.detail === "string") return data.detail;
    if (typeof data?.message === "string") return data.message;
    if (status === 403) return "Bạn không có quyền sử dụng Multi-Agent.";
    if (status === 409) return "Cuộc trò chuyện đang được xử lý hoặc lượt trước chưa hoàn tất.";
    if (status === 422) return "Thông tin gửi lên chưa hợp lệ.";
    if (error.code === "ECONNABORTED" || error.code === "ETIMEDOUT") return "Yêu cầu quá thời gian chờ. Hãy kiểm tra lịch sử trước khi gửi lại.";
    if (!error.response) return "Không thể kết nối đến Multi-Agent Service.";
  }
  return error instanceof Error && error.message ? error.message : fallback;
}

function isUnauthorized(error: unknown) {
  return isAxiosError(error) && error.response?.status === 401;
}

function timeLabel(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
}

// ==================== FLOATING CHAT BUTTON ====================

const BUTTON_SIZE = 56;
const BUTTON_MARGIN = 16;

function ChatLauncher({ bottomOffset, disabled, onPress }: {
  bottomOffset: number; disabled: boolean; onPress: () => void;
}) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const minY = insets.top + 8;
  const maxX = Math.max(BUTTON_MARGIN, width - BUTTON_SIZE - BUTTON_MARGIN);
  const maxY = Math.max(minY, height - Math.max(insets.bottom, bottomOffset) - BUTTON_SIZE - 64);
  const [position] = useState(() => new Animated.ValueXY({ x: maxX, y: maxY }));
  const [pulse] = useState(() => new Animated.Value(0));
  const [panHandlers, setPanHandlers] = useState<PanResponderInstance['panHandlers']>();
  const dragStart = useRef({ x: maxX, y: maxY });
  const draggedPosition = useRef<{ x: number; y: number } | null>(null);

  // Giữ nút trong vùng an toàn và cập nhật vị trí mặc định khi thanh điều hướng đổi kích thước.
  const clamp = useMemo(() => (x: number, y: number) => ({
    x: Math.min(maxX, Math.max(BUTTON_MARGIN, x)),
    y: Math.min(maxY, Math.max(minY, y)),
  }), [maxX, maxY, minY]);

  useEffect(() => {
    const saved = draggedPosition.current;
    const next = saved ? clamp(saved.x, saved.y) : { x: maxX, y: maxY };
    position.setValue(next);
    if (saved) draggedPosition.current = next;
  }, [clamp, maxX, maxY, position]);

  useEffect(() => {
    const animation = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 1600, useNativeDriver: true, isInteraction: false }));
    animation.start();
    return () => animation.stop();
  }, [pulse]);

  // Di chuyển Animated.Value trực tiếp để thao tác kéo không render lại màn hình theo từng khung.
  useEffect(() => {
    const responder = PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, gesture) => Math.abs(gesture.dx) > 6 || Math.abs(gesture.dy) > 6,
      onPanResponderGrant: () => {
        dragStart.current = draggedPosition.current ?? { x: maxX, y: maxY };
      },
      onPanResponderMove: (_, { dx, dy }) => {
        const next = clamp(dragStart.current.x + dx, dragStart.current.y + dy);
        draggedPosition.current = next;
        position.setValue(next);
      },
    });
    setPanHandlers(responder.panHandlers);
  }, [clamp, maxX, maxY, position]);

  return (
    <Animated.View {...panHandlers} style={{ position: 'absolute', top: 0, left: 0, zIndex: 50, transform: position.getTranslateTransform() }}>
      <Animated.View pointerEvents="none" className="absolute inset-0" style={{
        borderRadius: BUTTON_SIZE / 2, borderWidth: 2, borderColor: '#168b87',
        opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.65, 0] }),
        transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1.55] }) }],
      }} />
      <Pressable accessibilityRole="button" accessibilityLabel="Mở trợ lý AI Multi-Agent" disabled={disabled}
        accessibilityState={{ busy: disabled }} onPress={onPress}
        style={{ width: BUTTON_SIZE, height: BUTTON_SIZE, borderRadius: BUTTON_SIZE / 2, backgroundColor: '#168b87', elevation: 8 }}>
        <LinearGradient colors={['#087f8c', '#168b87', '#09ac86']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
          style={{ flex: 1, borderRadius: BUTTON_SIZE / 2, alignItems: 'center', justifyContent: 'center' }}>
          {disabled ? <ActivityIndicator size="small" color="white" /> : (
            <Svg width={28} height={28} viewBox="0 0 24 24">
              <Path d="M12 1.5L14.8 9.2L22.5 12L14.8 14.8L12 22.5L9.2 14.8L1.5 12L9.2 9.2Z" fill="#ffffff" />
            </Svg>
          )}
          <View pointerEvents="none" className="absolute left-2.5 top-3 h-1.5 w-1.5 rounded-full bg-white" />
          <View pointerEvents="none" className="absolute bottom-2.5 right-3 h-1 w-1 rounded-full bg-teal-100" />
        </LinearGradient>
        <View pointerEvents="none" className="absolute right-1 top-1 h-2.5 w-2.5 rounded-full border border-white bg-sky-500" />
      </Pressable>
    </Animated.View>
  );
}

export default function AIChatbotMultiAgent({ bottomOffset = 0 }: { bottomOffset?: number }) {
  const [visible, setVisible] = useState(false);
  const [sessionKey, setSessionKey] = useState<string | null>(null);
  const [sessionError, setSessionError] = useState('');
  const [opening, setOpening] = useState(false);

  async function openChat() {
    setOpening(true);
    setSessionError('');
    try {
      const { userId, sessionId } = await getStoredUser();
      setSessionKey(userId && sessionId ? `${userId}:${sessionId}` : 'guest');
    } catch {
      setSessionError('Không thể đọc phiên đăng nhập. Vui lòng thử lại.');
    } finally {
      setOpening(false);
      setVisible(true);
    }
  }

  return (
    <>
      <ChatLauncher bottomOffset={bottomOffset} disabled={opening} onPress={() => void openChat()} />
      {sessionError ? (
        <Modal visible={visible} animationType="slide" onRequestClose={() => setVisible(false)}>
          <SafeAreaView className="flex-1 bg-slate-50">
            <View className="flex-1 items-center justify-center gap-4 p-5">
              <Text className="text-center text-slate-600">{sessionError}</Text>
              <ChatButton label="Thử lại" disabled={opening} onPress={() => void openChat()} />
              <ChatButton label="Đóng" onPress={() => setVisible(false)} />
            </View>
          </SafeAreaView>
        </Modal>
      ) : null}
      {sessionKey && (
        <ChatPanel key={sessionKey} visible={visible && !sessionError && !opening}
          loggedIn={sessionKey !== 'guest'} onClose={() => setVisible(false)} />
      )}
    </>
  );
}

// ==================== CHAT PANEL ====================

function ChatPanel({ loggedIn, visible, onClose }: { loggedIn: boolean; visible: boolean; onClose: () => void }) {
  const { width } = useWindowDimensions();
  const [sidebarProgress] = useState(() => new Animated.Value(0));
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [history, setHistory] = useState<History | null>(null);
  const [decisions, setDecisions] = useState<Record<string, boolean>>({});
  const [input, setInput] = useState('');
  const [pendingMessage, setPendingMessage] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [renameTitle, setRenameTitle] = useState('');
  const [dialogError, setDialogError] = useState('');
  const [listError, setListError] = useState('');
  const [messageError, setMessageError] = useState('');
  const [loadingList, setLoadingList] = useState(loggedIn);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [authExpired, setAuthExpired] = useState(false);
  const [operation, setOperation] = useState<Operation | null>(null);
  const [listVersion, setListVersion] = useState(0);
  const [historyVersion, setHistoryVersion] = useState(0);
  const lock = useRef(false);
  const mounted = useRef(false);
  const localMessageId = useRef(0);
  const initialReplyId = useRef<string | null>(null);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);

  const sessionReady = loggedIn && !authExpired;
  const activeHistory = history?.conversationId === activeId ? history : null;
  const messages = activeHistory?.messages ?? [];
  const approvals = activeHistory?.approvals ?? [];
  const busy = operation !== null;
  const canInteract = sessionReady && !loadingList && !listError && !busy && !dialog;
  const canSend = canInteract && (!activeId || activeHistory?.status === 'IDLE') && !messageError;
  const canResolve = canInteract && activeHistory?.status === 'WAITING_CONFIRMATION' && !messageError;
  const title = conversations.find((item) => item.conversation_id === activeId)?.title ?? NEW_TITLE;
  const voice = useChatSpeech(visible && canSend && !sidebarOpen, activeId, (text) => {
    setInput((draft) => [draft.trimEnd(), text].filter(Boolean).join(' ').slice(0, MESSAGE_MAX_LENGTH));
  });
  const sendDisabled = !canSend || voice.active || !input.trim();

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    if (!sidebarOpen || !visible) return;
    sidebarProgress.setValue(0);
    const slideIn = Animated.timing(sidebarProgress, { toValue: 1, duration: 240, useNativeDriver: true });
    slideIn.start();
    return () => slideIn.stop();
  }, [sidebarOpen, sidebarProgress, visible]);

  // 1. GET - CONVERSATIONS
  useEffect(() => {
    if (!sessionReady) return;
    let cancelled = false;

    aiServiceMultiAgent.getConversations().then((data) => {
      if (cancelled) return;
      if (!Array.isArray(data.conversations)) throw new Error('Dữ liệu hội thoại không hợp lệ.');
      setConversations(data.conversations);
      setActiveId((current) => data.conversations.some((item) => item.conversation_id === current)
        ? current : data.conversations[0]?.conversation_id ?? null);
      setListError('');
    }).catch((error) => {
      if (cancelled) return;
      if (isUnauthorized(error)) setAuthExpired(true);
      setListError(errorMessage(error, 'Không thể tải danh sách hội thoại.'));
    }).finally(() => {
      if (!cancelled) setLoadingList(false);
    });

    return () => { cancelled = true; };
  }, [sessionReady, listVersion]);

  // 2. GET - MESSAGES & PENDING APPROVALS
  useEffect(() => {
    if (!sessionReady || !activeId) return;
    if (initialReplyId.current === activeId) {
      initialReplyId.current = null;
      return;
    }
    let cancelled = false;

    Promise.all([
      aiServiceMultiAgent.getConversationMessages(activeId),
      aiServiceMultiAgent.getPendingApprovals(activeId),
    ]).then(([data, pending]) => {
      if (cancelled) return;
      if (data.conversation_id !== activeId || !Array.isArray(data.messages)) {
        throw new Error('Dữ liệu tin nhắn không hợp lệ.');
      }
      setHistory({ conversationId: activeId, messages: data.messages, approvals: pending.approvals, status: pending.status });
    }).catch((error) => {
      if (cancelled) return;
      if (isUnauthorized(error)) setAuthExpired(true);
      setMessageError(errorMessage(error, 'Không thể tải tin nhắn.'));
    }).finally(() => {
      if (!cancelled) setLoadingHistory(false);
    });

    return () => { cancelled = true; };
  }, [activeId, historyVersion, sessionReady]);

  function selectConversation(id: string | null) {
    voice.cancel();
    voice.clearError();
    setHistory(null);
    setLoadingHistory(Boolean(id));
    setActiveId(id);
    setInput('');
    setDecisions({});
    setMessageError('');
    setMenuId(null);
    setSidebarOpen(false);
  }

  function reloadHistory() {
    setLoadingHistory(true);
    setMessageError('');
    setHistory(null);
    setDecisions({});
    setHistoryVersion((version) => version + 1);
  }

  function reloadList() {
    setLoadingList(true);
    setListError('');
    setListVersion((version) => version + 1);
  }

  async function run(kind: Operation, task: () => Promise<void>, onError: (message: string) => void) {
    if (!sessionReady || lock.current) return;
    lock.current = true;
    setOperation(kind);
    setMenuId(null);
    Keyboard.dismiss();

    try {
      await task();
    } catch (error) {
      if (mounted.current) {
        if (isUnauthorized(error)) setAuthExpired(true);
        onError(errorMessage(error, 'Không thể thực hiện thao tác.'));
      }
    } finally {
      lock.current = false;
      if (mounted.current) {
        setOperation(null);
        setPendingMessage('');
      }
    }
  }

  function applyReply(data: MultiAgentChatResponse, content: string) {
    const id = data.conversation_id;
    const now = new Date().toISOString();
    const sent: ConversationMessage = { id: `local-${++localMessageId.current}`, role: 'user', content, created_at: now };
    const reply: ConversationMessage = { id: `local-${++localMessageId.current}`, role: 'assistant', content: data.message, created_at: now };
    setHistory({
      conversationId: id,
      messages: [...messages, sent, reply],
      approvals: data.approvals,
      status: data.status === 'COMPLETED' ? 'IDLE' : 'WAITING_CONFIRMATION',
    });
    setDecisions({});
    setPendingMessage('');
    setConversations((previous) => {
      const current = previous.find((item) => item.conversation_id === id);
      const title = current && current.title !== NEW_TITLE ? current.title : content.slice(0, 50);
      const item = { conversation_id: id, title, created_at: current?.created_at ?? now, updated_at: now };
      return [item, ...previous.filter((entry) => entry.conversation_id !== id)];
    });
    if (id !== activeId) {
      initialReplyId.current = id;
      setLoadingHistory(false);
      setActiveId(id);
    }
  }

  // 3. POST - CREATE CONVERSATION
  function createConversation() {
    if (!canInteract || loadingHistory) return;
    void run('create', async () => {
      const data = await aiServiceMultiAgent.createConversation(activeId);
      if (!mounted.current) return;
      if (typeof data.conversation_id !== 'string' || !data.conversation_id.trim()) {
        throw new Error('API không trả về mã hội thoại.');
      }
      if (data.conversation_id === activeId) {
        setSidebarOpen(false);
        reloadHistory();
        return;
      }
      const now = new Date().toISOString();
      setConversations((previous) => [
        { conversation_id: data.conversation_id, title: data.title || NEW_TITLE, created_at: now, updated_at: now },
        ...previous.filter((item) => item.conversation_id !== data.conversation_id),
      ]);
      selectConversation(data.conversation_id);
    }, setListError);
  }

  // 4. POST - CHAT WITH MULTI AGENT
  function sendMessage() {
    const content = input.trim();
    if (sendDisabled) return;
    voice.clearError();
    void run('send', async () => {
      setInput('');
      setPendingMessage(content);
      const data = await aiServiceMultiAgent.chat({ message: content, conversationId: activeId });
      if (mounted.current) applyReply(data, content);
    }, (message) => {
      // Kiểm tra trạng thái hội thoại trước khi cho phép gửi thêm sau lỗi mạng.
      setInput(content);
      setMessageError(message);
    });
  }

  // HITL - SUBMIT DECISIONS FOR THE CURRENT INTERRUPTS
  function resolveApprovals(selection: Record<string, boolean>) {
    if (!activeId || !canResolve || Object.keys(selection).length !== approvals.length ||
      approvals.some((item) => typeof selection[item.interrupt_id] !== 'boolean')) return;

    void run('resume', async () => {
      const content = approvals.map((item) => {
        const decision = selection[item.interrupt_id] ? 'Xác nhận' : 'Từ chối';
        return `${decision} ${approvalActionLabels[item.action] ?? 'thao tác'}`;
      }).join('\n');
      setPendingMessage(content);
      const data = await aiServiceMultiAgent.resume(activeId, selection);
      if (!mounted.current) return;
      applyReply(data, content);
      const accepted = approvals.filter((item) => selection[item.interrupt_id]);
      if (accepted.some((item) => isCartApprovalAction(item.action) || item.action === 'create_order')) {
        DeviceEventEmitter.emit('cart-updated');
      }
      if (accepted.some((item) => item.action === 'create_order' || item.action === 'cancel_order')) {
        DeviceEventEmitter.emit('order-updated');
      }
    }, (message) => {
      setDecisions({});
      setMessageError(message);
    });
  }

  // 5-6. PATCH / DELETE - MANAGE CONVERSATIONS
  function confirmDialog() {
    if (!dialog) return;
    const id = dialog.conversation.conversation_id;
    const name = renameTitle.trim();
    if (dialog.type === 'rename' && (!name || name === dialog.conversation.title)) return;

    setDialogError('');
    void run(dialog.type, async () => {
      if (dialog.type === 'rename') {
        const result = await aiServiceMultiAgent.renameConversation(id, name);
        if (!mounted.current) return;
        if (result.conversation_id !== id || typeof result.title !== 'string' || typeof result.updated_at !== 'string') {
          throw new Error('Dữ liệu hội thoại không hợp lệ.');
        }
        setConversations((items) => items.map((item) => item.conversation_id === id
          ? { ...item, title: result.title, updated_at: result.updated_at } : item)
          .sort((first, second) => second.updated_at.localeCompare(first.updated_at)));
      } else {
        await aiServiceMultiAgent.deleteConversation(id);
        if (!mounted.current) return;
        const remaining = conversations.filter((item) => item.conversation_id !== id);
        setConversations(remaining);
        if (activeId === id) selectConversation(remaining[0]?.conversation_id ?? null);
      }
      setDialog(null);
    }, setDialogError);
  }

  function openDialog(type: Dialog['type'], conversation: Conversation) {
    setMenuId(null);
    setRenameTitle(conversation.title);
    setDialogError('');
    setDialog({ type, conversation });
  }

  const waitingForHistory = Boolean(activeId && !activeHistory && !messageError);
  const loading = loadingList || loadingHistory || waitingForHistory;
  const hasOrderApproval = approvals.some((item) => item.action === 'create_order');
  const processingLabel = operation === 'resume' ? 'Đang xử lý xác nhận' : 'Đang xử lý';

  function checkHistory() {
    if (activeId) reloadHistory();
    else {
      setMessageError('');
      reloadList();
    }
  }

  function closePanel() {
    if (dialog && !busy) setDialog(null);
    else if (sidebarOpen) setSidebarOpen(false);
    else closeChat();
  }

  function closeChat() {
    voice.cancel();
    voice.clearError();
    onClose();
  }

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={closePanel}>
      <SafeAreaView className="flex-1 bg-[#f7fafb]" edges={['top', 'bottom']}>
        <KeyboardAvoidingView className="flex-1" behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          {/* HEADER */}
          <View className="flex-row items-center gap-3 bg-[#073b4c] px-4 pb-4 pt-3">
            <Pressable accessibilityRole="button" accessibilityLabel="Mở lịch sử hội thoại" disabled={!sessionReady}
              className="h-11 w-11 items-center justify-center rounded-lg bg-white/10"
              onPress={() => { voice.cancel(); Keyboard.dismiss(); setSidebarOpen(true); }}>
              <Menu size={19} color="#ffffff" />
            </Pressable>
            <View className="flex-1">
              <Text accessibilityRole="header" className="text-lg font-bold text-white">AI Assistant</Text>
              {busy && visible ? (
                <ProcessingLabel label={processingLabel} color="#ffffff" className="text-xs" />
              ) : (
                <Text numberOfLines={1} className="mt-1 text-xs text-teal-100">{title}</Text>
              )}
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Đóng trợ lý AI" onPress={closeChat}
              className="h-11 w-11 items-center justify-center rounded-full bg-white/15"><X size={20} color="#ffffff" /></Pressable>
          </View>

          {!sessionReady ? (
            <View className="flex-1 items-center justify-center gap-3 px-6">
              <Bot size={34} color="#0f766e" />
              <Text className="text-center font-semibold text-slate-700">
                {authExpired ? 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.' : 'Vui lòng đăng nhập để sử dụng trợ lý AI.'}
              </Text>
            </View>
          ) : (
            <>
              {/* MESSAGES & APPROVALS */}
              <ScrollView ref={scrollRef} className="flex-1" contentContainerClassName="gap-3 px-4 py-4 pb-6"
                keyboardShouldPersistTaps="handled" onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: false })}>
                {loading && <ActivityIndicator color="#0f766e" />}
                {!loading && !messages.length && !pendingMessage && !listError && !messageError && (
                  <View className="items-start gap-2 rounded-2xl border border-teal-100 bg-white p-4">
                    <Bot size={27} color="#0f766e" />
                    <Text className="text-base font-bold text-slate-900">Trợ lý bán lẻ công nghệ</Text>
                    <Text className="text-sm leading-5 text-slate-600">Hỏi về sản phẩm, giỏ hàng hoặc đơn hàng của bạn.</Text>
                    {PROMPTS.map((prompt) => <ChatButton key={prompt} label={prompt} disabled={!canSend} onPress={() => setInput(prompt)} />)}
                  </View>
                )}
                {messages.map((message, index) => {
                  const latest = index === messages.length - 1;
                  if (latest && ((hasOrderApproval && isRawOrderConfirmation(message)) ||
                    matchesCancelApproval(message, approvals) || matchesCartApproval(message, approvals))) return null;
                  return <MessageBubble key={message.id} message={message} />;
                })}
                {!!pendingMessage && <MessageBubble message={{ id: 'pending', role: 'user', content: pendingMessage, created_at: '' }} />}
                {busy && visible && !!pendingMessage && (
                  <View className="flex-row items-center gap-2 self-start rounded-2xl rounded-bl-sm border border-teal-200 bg-teal-50 px-3 py-2.5">
                    <Bot size={16} color="#0f766e" />
                    <ProcessingLabel label={processingLabel} color="#134e4a" className="text-sm" />
                  </View>
                )}
                {approvals.length > 0 && (
                  <ApprovalPanel approvals={approvals} decisions={decisions} disabled={!canResolve}
                    onDecision={(id, value) => approvals.length === 1 ? resolveApprovals({ [id]: value })
                      : setDecisions((previous) => ({ ...previous, [id]: value }))}
                    onSubmit={() => resolveApprovals(decisions)} />
                )}
                {(messageError || activeHistory?.status === 'INCOMPLETE') && (
                  <View className="gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3">
                    <Text accessibilityRole="alert" className="text-sm text-amber-900">
                      {messageError || 'Lượt xử lý trước chưa hoàn tất. Hãy kiểm tra lại trước khi tiếp tục.'}
                    </Text>
                    <ChatButton label="Kiểm tra lịch sử" disabled={busy || loadingList} onPress={checkHistory} />
                  </View>
                )}
                {!!listError && <View className="gap-2 rounded-xl bg-rose-50 p-3">
                  <Text accessibilityRole="alert" className="text-sm text-rose-700">{listError}</Text>
                  <ChatButton label="Tải lại danh sách" disabled={busy} onPress={reloadList} />
                </View>}
              </ScrollView>

              {/* MESSAGE INPUT */}
              <View className="gap-2 border-t border-slate-200 bg-white p-3">
                {!!voice.error && (
                  <View className="flex-row items-center gap-2 rounded-xl bg-rose-50 px-3 py-2">
                    <Text accessibilityRole="alert" className="flex-1 text-xs text-rose-800">{voice.error}</Text>
                    <Pressable accessibilityRole="button" accessibilityLabel="Đóng thông báo giọng nói" onPress={voice.clearError}
                      hitSlop={8} className="h-8 w-8 items-center justify-center"><X size={16} color="#9f1239" /></Pressable>
                  </View>
                )}
                <View className="flex-row items-end gap-2">
                  <TextInput multiline maxLength={MESSAGE_MAX_LENGTH} editable={canSend && !voice.active} value={input} onChangeText={setInput}
                    accessibilityLabel="Nội dung tin nhắn" placeholderTextColor="#94a3b8"
                    placeholder={approvals.length ? 'Vui lòng xác nhận hoặc từ chối…' : 'Nhập câu hỏi của bạn…'}
                    className="max-h-24 min-h-11 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700" />
                  {Platform.OS === 'android' && (
                    <Pressable accessibilityRole="button" accessibilityLabel="Nhập bằng giọng nói tiếng Việt"
                      accessibilityState={{ disabled: !canSend || voice.active, busy: voice.active }}
                      disabled={!canSend || voice.active} onPress={() => void voice.start()}
                      className="h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-teal-200 bg-teal-50 active:bg-teal-100 disabled:opacity-50">
                      {voice.active ? <ActivityIndicator size="small" color="#0f766e" /> : <Mic size={19} color="#0f766e" />}
                    </Pressable>
                  )}
                  <Pressable accessibilityRole="button" accessibilityLabel="Gửi tin nhắn"
                    accessibilityState={{ disabled: sendDisabled }} disabled={sendDisabled}
                    onPress={sendMessage}
                    className="h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#087f8c] active:bg-[#066873] disabled:opacity-40">
                    {operation === 'send' ? <ActivityIndicator size="small" color="white" /> : <Send size={17} color="white" />}
                  </Pressable>
                </View>
              </View>
            </>
          )}

          {/* CONVERSATION HISTORY DRAWER */}
          {sidebarOpen && sessionReady && (
            <View className="absolute inset-0 z-30">
              <Animated.View pointerEvents="none" className="absolute inset-0 bg-black/30" style={{ opacity: sidebarProgress }} />
              <Pressable accessibilityRole="button" accessibilityLabel="Đóng lịch sử hội thoại"
                className="absolute inset-0" onPress={() => setSidebarOpen(false)} />
              <Animated.View accessibilityViewIsModal className="h-full w-[82%] max-w-sm border-r border-slate-200 bg-[#f7fafb]"
                style={{ transform: [{ translateX: sidebarProgress.interpolate({ inputRange: [0, 1], outputRange: [-width, 0] }) }] }}>
                <View className="flex-row items-center justify-between border-b border-slate-200 px-4 py-2">
                  <Text accessibilityRole="header" className="text-sm font-semibold text-slate-800">Lịch sử chat</Text>
                  <Pressable accessibilityRole="button" accessibilityLabel="Ẩn lịch sử" className="h-11 w-11 items-center justify-center rounded-lg active:bg-slate-200"
                    onPress={() => setSidebarOpen(false)}><X size={19} color="#475569" /></Pressable>
                </View>
                <ScrollView contentContainerClassName="gap-3 p-4" keyboardShouldPersistTaps="handled">
                  {/* CONVERSATION HISTORY */}
                  <View className="flex-row items-center gap-2">
                    <ChatButton label={operation === 'create' ? 'Đang tạo hội thoại…' : 'Cuộc trò chuyện mới'}
                      disabled={!canInteract || loading} onPress={createConversation} icon={Plus} />
                    <ChatButton label="Tải lại" icon={RefreshCw} disabled={busy || loadingList || Boolean(dialog)} onPress={reloadList} />
                  </View>
                  {loadingList && <ActivityIndicator color="#0f766e" />}
                  {!!listError && <Text accessibilityRole="alert" className="text-sm text-rose-700">{listError}</Text>}
                  {!loadingList && !listError && !conversations.length && <Text className="text-sm text-slate-500">Chưa có cuộc trò chuyện.</Text>}
                  {conversations.map((item) => {
                    const selected = item.conversation_id === activeId;
                    const disabled = busy || Boolean(dialog) || loadingList;
                    return (
                      <View key={item.conversation_id} className={`rounded-2xl border ${selected ? 'border-teal-200 bg-teal-50' : 'border-slate-200 bg-white'}`}>
                        <View className="flex-row items-center">
                          <Pressable accessibilityRole="button" accessibilityState={{ selected, disabled }} disabled={disabled}
                            className="min-h-12 flex-1 flex-row items-center gap-2 px-3 py-2"
                            onPress={() => selected ? setSidebarOpen(false) : selectConversation(item.conversation_id)}>
                            <MessageCircle size={17} color="#0f766e" />
                            <Text numberOfLines={2} className="flex-1 font-semibold text-slate-800">{item.title || NEW_TITLE}</Text>
                          </Pressable>
                          <Pressable accessibilityRole="button" accessibilityLabel={`Tùy chọn ${item.title}`} disabled={disabled}
                            onPress={() => setMenuId((id) => id === item.conversation_id ? null : item.conversation_id)}
                            className="h-11 w-11 items-center justify-center">
                            <Text className="text-xl text-slate-600">⋯</Text>
                          </Pressable>
                        </View>
                        {menuId === item.conversation_id && (
                          <View className="flex-row flex-wrap gap-2 px-3 pb-2">
                            <ChatButton label="Đổi tên" icon={Pencil} onPress={() => openDialog('rename', item)} />
                            <ChatButton label="Xóa hội thoại" icon={Trash2} danger onPress={() => openDialog('delete', item)} />
                          </View>
                        )}
                      </View>
                    );
                  })}
                </ScrollView>
                <View className="flex-row items-center gap-2 border-t border-slate-200 px-4 py-3">
                  <Bot size={17} color="#64748b" />
                  <Text className="text-xs text-slate-500">Multi-Agent</Text>
                </View>
              </Animated.View>
            </View>
          )}

          {/* RENAME / DELETE DIALOG */}
          {dialog && sessionReady && (
            <View className="absolute inset-0 z-40 items-center justify-center bg-slate-900/45 p-5">
              <View accessibilityViewIsModal className="w-full max-w-md gap-3 rounded-2xl bg-white p-4">
                <Text accessibilityRole="header" className="text-base font-bold text-slate-900">
                  {dialog.type === 'rename' ? 'Đổi tên cuộc trò chuyện' : 'Xóa cuộc trò chuyện?'}
                </Text>
                {dialog.type === 'rename' ? (
                  <TextInput accessibilityLabel="Tên cuộc trò chuyện" maxLength={100} value={renameTitle}
                    onChangeText={setRenameTitle} editable={!busy} className="min-h-11 rounded-xl border border-slate-200 px-3 text-slate-900" />
                ) : <Text className="text-sm text-slate-600">Lịch sử của «{dialog.conversation.title}» sẽ bị xóa.</Text>}
                {!!dialogError && <Text accessibilityRole="alert" className="text-sm text-rose-700">{dialogError}</Text>}
                <View className="flex-row flex-wrap justify-end gap-2">
                  <ChatButton label="Hủy" disabled={busy} onPress={() => setDialog(null)} />
                  <ChatButton label={dialog.type === 'rename' ? 'Lưu thay đổi' : 'Xóa hội thoại'} primary
                    danger={dialog.type === 'delete'} onPress={confirmDialog}
                    disabled={busy || (dialog.type === 'rename' && (!renameTitle.trim() || renameTitle.trim() === dialog.conversation.title))} />
                </View>
              </View>
            </View>
          )}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

// ==================== MESSAGE BUBBLES ====================

function ProcessingLabel({ label, color, className }: { label: string; color: string; className: string }) {
  const [progress] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const animation = Animated.loop(Animated.timing(progress, {
      toValue: 3,
      duration: 1260,
      easing: Easing.linear,
      useNativeDriver: true,
      isInteraction: false,
    }));
    animation.start();
    return () => animation.stop();
  }, [progress]);

  // Mỗi chấm có chỗ riêng để chữ giữ nguyên vị trí suốt vòng lặp.
  const secondDot = progress.interpolate({ inputRange: [0, 0.95, 1, 3], outputRange: [0, 0, 1, 1] });
  const thirdDot = progress.interpolate({ inputRange: [0, 1.95, 2, 3], outputRange: [0, 0, 1, 1] });
  const dot = { width: 4, height: 4, borderRadius: 2, backgroundColor: color };

  return (
    <View className="shrink flex-row items-baseline gap-1">
      <Text className={`shrink font-semibold ${className}`} numberOfLines={1} style={{ color }}>{label}</Text>
      <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" className="flex-row gap-0.5 pb-0.5">
        <View style={dot} />
        <Animated.View style={[dot, { opacity: secondDot }]} />
        <Animated.View style={[dot, { opacity: thirdDot }]} />
      </View>
    </View>
  );
}

function MessageBubble({ message }: { message: ConversationMessage }) {
  const user = message.role === 'user';
  const cancel = parseRawCancelConfirmation(message);
  const cart = parseRawCartConfirmation(message);
  const time = timeLabel(message.created_at);

  return (
    <View className={`max-w-[88%] rounded-2xl px-4 py-3 ${user ? 'self-end rounded-br-sm bg-[#087f8c]' : 'self-start rounded-bl-sm border border-slate-100 bg-white'}`}>
      {user ? (
        <Text className="text-base leading-5 text-white">{message.content}</Text>
      ) : cancel ? (
        <View className="gap-2">
          <Text className="font-semibold text-slate-900">Yêu cầu hủy đơn hàng</Text>
          <OrderInfoRow label="Mã đơn hàng" value={orderText(cancel.order_code)} />
          <OrderInfoRow label="Tổng giá trị" value={orderMoney(cancel.order_total_amount)} />
        </View>
      ) : cart ? (
        <View className="gap-2">
          <Text className="font-semibold text-slate-900">Yêu cầu {cartApprovalUI[cart.action].title.toLocaleLowerCase('vi-VN')}</Text>
          <CartConfirmation action={cart.action} data={cart.data} historical />
        </View>
      ) : (
        <MarkdownMessage user={false} content={isRawOrderConfirmation(message)
          ? 'Thông tin đơn hàng đã được gửi để bạn kiểm tra và xác nhận.' : message.content} />
      )}
      {!!time && <Text className={`mt-1 text-right text-[10px] ${user ? 'text-teal-100' : 'text-slate-500'}`}>{time}</Text>}
    </View>
  );
}

// ==================== APPROVAL CARDS ====================

function ApprovalPanel({ approvals, decisions, disabled, onDecision, onSubmit }: {
  approvals: Approval[];
  decisions: Record<string, boolean>;
  disabled: boolean;
  onDecision: (id: string, value: boolean) => void;
  onSubmit: () => void;
}) {
  const singleAction = approvals.length === 1 ? approvals[0].action : '';
  const singleOrder = singleAction === 'create_order';
  const singleCancel = singleAction === 'cancel_order';
  const singleCart = isCartApprovalAction(singleAction) ? cartApprovalUI[singleAction] : null;
  const destructive = isDestructiveApproval(singleAction);
  const HeaderIcon = singleCart?.icon ?? (singleOrder ? ShoppingBag : singleCancel ? X : ShieldCheck);
  const title = singleOrder || singleCancel ? `Xác nhận ${approvalActionLabels[singleAction]}`
    : singleCart ? `Xác nhận ${singleCart.title.toLocaleLowerCase('vi-VN')}` : 'Xác nhận thao tác';

  return (
    <View className={`gap-3 rounded-2xl border bg-white p-3 ${destructive ? 'border-rose-200' : 'border-teal-200'}`}>
      <View className="flex-row items-center gap-2.5">
        <View className={`h-9 w-9 shrink-0 items-center justify-center rounded-xl ${destructive ? 'bg-rose-50' : 'bg-teal-50'}`}>
          <HeaderIcon size={20} color={destructive ? '#dc2626' : '#0f766e'} />
        </View>
        <View className="min-w-0 flex-1">
          <Text accessibilityRole="header" className="text-sm font-semibold text-slate-900">{title}</Text>
          <Text className="mt-0.5 text-xs text-slate-500">Vui lòng kiểm tra thông tin trước khi xác nhận.</Text>
        </View>
      </View>
      {approvals.map((approval) => (
        <ApprovalCard key={approval.interrupt_id} approval={approval}
          hasOwnHeading={!(singleOrder || singleCancel || singleCart)} disabled={disabled}
          selected={approvals.length > 1 ? decisions[approval.interrupt_id] : undefined}
          onDecision={(value) => onDecision(approval.interrupt_id, value)} />
      ))}
      {approvals.length > 1 && (
        <ChatButton label="Gửi các quyết định" primary onPress={onSubmit}
          disabled={disabled || approvals.some((approval) => typeof decisions[approval.interrupt_id] !== 'boolean')} />
      )}
    </View>
  );
}

function ApprovalCard({ approval, hasOwnHeading, selected, disabled, onDecision }: {
  approval: Approval;
  hasOwnHeading: boolean;
  selected?: boolean;
  disabled: boolean;
  onDecision: (value: boolean) => void;
}) {
  const action = approval.action;
  const destructive = isDestructiveApproval(action);
  const orderAction = action === 'create_order' || action === 'cancel_order';

  return (
    <View className={`gap-3 ${hasOwnHeading ? 'rounded-xl border border-slate-200 p-3' : ''}`}>
      {orderAction && hasOwnHeading && (
        <Text className="text-sm font-semibold text-slate-800">Xác nhận {approvalActionLabels[action]}</Text>
      )}
      {action === 'create_order' ? <OrderConfirmation data={approval.data} /> :
        action === 'cancel_order' ? <CancelOrderConfirmation data={approval.data} /> :
          isCartApprovalAction(action) ? <CartConfirmation action={action} data={approval.data} /> : (
            <>
              <Text className="text-sm font-semibold text-slate-800">{approval.message}</Text>
              <View className="rounded-xl bg-slate-50 px-3">
                {Object.entries(approval.data).map(([key, value], index) => (
                  <View key={key} className={`py-2.5 ${index > 0 ? 'border-t border-slate-200' : ''}`}>
                    <InfoRow label={approvalFieldLabels[key] ?? key} value={formatApprovalValue(key, value)} />
                  </View>
                ))}
              </View>
            </>
          )}
      <View className="flex-row flex-wrap justify-end gap-2">
        {[false, true].map((approved) => {
          const Icon = approved ? (action === 'cancel_order' ? X : destructive ? Trash2 : Check)
            : destructive ? ShieldCheck : X;
          const chosen = selected === undefined ? undefined : selected === approved;
          const danger = approved && destructive;
          const variant = approved ? (danger ? 'border-red-600 bg-red-600' : 'border-teal-700 bg-teal-700')
            : 'border-slate-300 bg-white';

          return (
            <Pressable key={String(approved)} accessibilityRole="button"
              accessibilityState={{ disabled, selected: chosen }} disabled={disabled} onPress={() => onDecision(approved)}
              className={`min-h-11 shrink flex-row items-center justify-center gap-2 rounded-xl border px-3 py-2.5 ${variant} ${disabled ? 'opacity-40' : ''}`}
              style={chosen ? { boxShadow: `0 0 0 2px white, 0 0 0 4px ${danger ? '#ef4444' : '#14b8a6'}` } : undefined}>
              <Icon size={16} color={approved ? '#fff' : '#475569'} />
              <Text className={`shrink text-center text-sm font-semibold ${approved ? 'text-white' : 'text-slate-600'}`}>
                {approvalButtonLabel(action, approved)}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function CancelOrderConfirmation({ data }: { data: Record<string, unknown> }) {
  return (
    <View className="gap-3">
      <View className="flex-row items-start gap-3 rounded-xl border border-red-100 bg-red-50/70 p-3">
        <View className="h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-red-100 bg-white">
          <TriangleAlert size={20} color="#dc2626" />
        </View>
        <View className="min-w-0 flex-1">
          <Text className="text-sm font-semibold text-slate-900">Bạn có muốn hủy đơn hàng này?</Text>
          <Text className="mt-1 text-xs leading-5 text-slate-600">
            Kiểm tra mã đơn hàng và tổng giá trị trước khi xác nhận. Chọn giữ đơn hàng nếu bạn không muốn hủy.
          </Text>
        </View>
      </View>
      <View className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <View className="flex-row items-center gap-2 border-b border-slate-100 bg-slate-50 px-3 py-2.5">
          <ShoppingBag size={16} color="#64748b" />
          <Text className="flex-1 text-xs font-semibold text-slate-800">Thông tin đơn hàng</Text>
        </View>
        <View className="gap-3 p-3">
          <OrderInfoRow label="Mã đơn hàng" value={orderText(data.order_code)} />
          <View className="flex-row flex-wrap items-baseline justify-between gap-2 border-t border-slate-100 pt-3">
            <Text className="text-xs font-medium text-slate-600">Tổng giá trị đơn hàng</Text>
            <Text className="shrink text-lg font-bold tabular-nums text-slate-900">{orderMoney(data.order_total_amount)}</Text>
          </View>
        </View>
      </View>
    </View>
  );
}

function CartConfirmation({ action, data, historical = false }: {
  action: CartApprovalAction;
  data: Record<string, unknown>;
  historical?: boolean;
}) {
  const config = cartApprovalUI[action];
  const Icon = config.icon;
  const productName = orderText(data.product_name);
  const sku = orderText(data.sku);
  const quantity = cartQuantity(data.quantity);
  const adding = action === 'add_cart_item';
  const updating = action === 'update_cart_quantity';
  const clearing = action === 'clear_cart';
  const fields: readonly string[] = config.fields;
  const incomplete = (!clearing && !sku) || ((adding || updating) && quantity === null)
    || (adding && (!productName || orderNumber(data.price) === null || orderNumber(data.total_price) === null));
  const extraFields = Object.entries(data).filter(([key]) => !fields.includes(key) && key !== 'product_name');

  return (
    <View className="gap-3">
      {(!historical || clearing) && (
        <View className={`flex-row items-start gap-3 rounded-xl border p-3 ${config.destructive ? 'border-red-100 bg-red-50/60' : 'border-teal-100 bg-teal-50/50'}`}>
          <View className={`h-10 w-10 shrink-0 items-center justify-center rounded-xl border bg-white ${config.destructive ? 'border-red-100' : 'border-teal-100'}`}>
            <Icon size={20} color={config.destructive ? '#dc2626' : '#0f766e'} />
          </View>
          <View className="min-w-0 flex-1">
            <Text className="text-sm font-semibold text-slate-900">{clearing ? 'Toàn bộ sản phẩm trong giỏ hàng' : config.title}</Text>
            <Text className="mt-1 text-xs leading-5 text-slate-600">
              {historical && clearing ? 'Phạm vi yêu cầu: toàn bộ giỏ hàng.' : config.description}
            </Text>
          </View>
        </View>
      )}
      {!clearing && (
        <View className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <View className="flex-row items-start gap-3 p-3">
            <View className="h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-100">
              <Package size={21} color="#475569" />
            </View>
            <View className="min-w-0 flex-1">
              <Text className="text-sm font-semibold leading-5 text-slate-900">{productName || 'Sản phẩm trong giỏ hàng'}</Text>
              <Text className="mt-1 text-[10px] font-medium uppercase tracking-wide text-slate-500">Mã phiên bản (SKU)</Text>
              <Text className="mt-0.5 text-xs leading-5 text-slate-700">{sku || 'Chưa có thông tin'}</Text>
            </View>
          </View>
          {(adding || updating) && (
            <View className="gap-3 border-t border-slate-100 px-3 py-3">
              <View className="flex-row flex-wrap items-center justify-between gap-2">
                <Text className="text-xs font-medium text-slate-600">{adding ? 'Số lượng thêm' : 'Số lượng mới'}</Text>
                <Text className="rounded-lg bg-teal-50 px-3 py-1.5 text-sm font-bold tabular-nums text-teal-800">
                  {quantity === null ? 'Chưa xác định' : `${quantity} sản phẩm`}
                </Text>
              </View>
              {adding && <OrderInfoRow label="Đơn giá" value={orderMoney(data.price)} />}
            </View>
          )}
          {adding && (
            <View className="border-t border-teal-100 bg-teal-50/50 px-3 py-3">
              <View className="flex-row flex-wrap items-baseline justify-between gap-2">
                <Text className="text-xs font-semibold text-slate-700">Thành tiền sản phẩm thêm</Text>
                <Text className="shrink text-lg font-bold tabular-nums text-teal-800">{orderMoney(data.total_price)}</Text>
              </View>
              <Text className="mt-1 text-[11px] leading-4 text-slate-500">Theo giá gốc, chưa áp dụng khuyến mãi hoặc coupon.</Text>
            </View>
          )}
        </View>
      )}
      {extraFields.length > 0 && (
        <View className="gap-2 rounded-xl border border-slate-200 bg-white p-3">
          {extraFields.map(([key, value]) => (
            <OrderInfoRow key={key} label={approvalFieldLabels[key] ?? key} value={formatApprovalValue(key, value)} />
          ))}
        </View>
      )}
      {incomplete && (
        <View className="flex-row items-start gap-2 rounded-lg bg-amber-50 p-2.5">
          <TriangleAlert size={15} color="#92400e" />
          <Text accessibilityRole="alert" className="flex-1 text-xs leading-5 text-amber-800">
            Thông tin sản phẩm chưa đầy đủ. Hãy kiểm tra lại.
          </Text>
        </View>
      )}
    </View>
  );
}

function OrderConfirmation({ data }: { data: Record<string, unknown> }) {
  const items = Array.isArray(data.items) ? data.items.map(asRecord) : [];
  const quotedItems = Array.isArray(data.calculatedProducts) ? data.calculatedProducts.map(asRecord) : [];
  const pickup = data.fulfillmentType === 'STORE_PICKUP';
  const delivery = data.fulfillmentType === 'HOME_DELIVERY';
  const fulfillment = pickup ? 'Nhận tại cửa hàng' : delivery
    ? 'Giao hàng tận nơi' : 'Chưa xác định hình thức nhận hàng';
  const address = [data.addressLine, data.ward, data.province].map(orderText).filter(Boolean).join(', ');
  const branch = orderText(data.branchId);
  const recipient = orderText(data.recipientName);
  const phone = orderText(data.recipientPhone);
  const paymentLabels: Record<string, string> = {
    COD: 'Thanh toán khi nhận hàng', MOMO: 'Ví MoMo', VNPAY: 'Thanh toán qua VNPAY',
  };
  const payment = paymentLabels[orderText(data.paymentMethod)];
  const originalSubtotal = orderNumber(data.originalSubtotal);
  const subtotal = orderNumber(data.subtotal);
  const discount = orderNumber(data.discountAmount);
  const couponDiscount = orderNumber(data.couponDiscountAmount);
  // Tạm tính đã trừ ưu đãi trực tiếp. Coupon được hiển thị ở dòng riêng.
  const directDiscount = originalSubtotal !== null && subtotal !== null && originalSubtotal >= subtotal
    ? originalSubtotal - subtotal
    : discount !== null && couponDiscount !== null && discount >= couponDiscount ? discount - couponDiscount : null;
  const total = orderNumber(data.totalAmount) ?? orderNumber(data.expectedTotalAmount);
  const coupon = orderText(data.couponId);
  const FulfillmentIcon = pickup ? Store : Truck;
  const incomplete = !items.length || total === null || (!pickup && !delivery) || !address || !recipient || !phone || !payment || (pickup && !branch);

  return (
    <View className="gap-3">
      {/* ORDER ITEMS */}
      <View className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <View className="flex-row flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-3 py-2.5">
          <View className="flex-row items-center gap-2">
            <ShoppingBag size={16} color="#0f766e" />
            <Text className="text-xs font-semibold text-slate-800">Sản phẩm đặt mua</Text>
          </View>
          <Text className="text-xs text-slate-500">{items.length} dòng sản phẩm</Text>
        </View>
        {!items.length && <Text className="p-3 text-xs text-slate-500">Chưa có thông tin sản phẩm.</Text>}
        {items.map((item, index) => {
          const sku = orderText(item.sku);
          const quote = sku ? quotedItems.find((entry) => orderText(entry.sku) === sku) : undefined;
          const unitPrice = orderNumber(quote?.price);
          const quantity = orderNumber(item.quantity);
          const options = [item.storage, item.ram, item.ssd, item.color].map(orderText).filter(Boolean).join(' · ');
          return (
            <View key={`${sku}-${index}`} className={`flex-row items-start gap-3 p-3 ${index > 0 ? 'border-t border-slate-100' : ''}`}>
              <View className="h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-teal-50">
                <Package size={21} color="#0f766e" />
              </View>
              <View className="min-w-0 flex-1 gap-1">
                <Text className="text-sm font-semibold leading-5 text-slate-900">{orderText(item.productName) || 'Sản phẩm chưa xác định'}</Text>
                {!!options && <Text className="text-xs text-slate-600">{options}</Text>}
                {!!sku && <Text className="text-[10px] leading-4 text-slate-500">Mã phiên bản: {sku}</Text>}
                <View className="mt-1 flex-row flex-wrap items-center justify-between gap-1.5">
                  <Text className="rounded-md bg-slate-100 px-2 py-1 text-xs text-slate-600">
                    Số lượng: {quantity !== null && quantity > 0 ? quantity : 'Chưa xác định'}
                  </Text>
                  <Text className="text-xs font-semibold tabular-nums text-slate-800">
                    {unitPrice === null ? 'Chưa có giá gốc' : `${orderMoney(unitPrice)}/chiếc`}
                  </Text>
                </View>
                {!!orderText(quote?.promotionName) && <Text className="text-[11px] leading-4 text-emerald-700">{orderText(quote?.promotionName)}</Text>}
              </View>
            </View>
          );
        })}
      </View>
      {/* RECIPIENT & FULFILLMENT */}
      <View className="gap-3 rounded-xl border border-slate-200 bg-white p-3">
        <View className="flex-row items-center gap-2">
          <MapPin size={16} color="#0f766e" />
          <Text className="text-xs font-semibold text-slate-800">Thông tin nhận hàng</Text>
        </View>
        <OrderInfoRow label="Người nhận" value={recipient} />
        <OrderInfoRow label="Số điện thoại" value={phone} />
        <View className="flex-row items-start gap-2.5 rounded-lg bg-slate-50 p-2.5">
          <FulfillmentIcon size={18} color="#0f766e" />
          <View className="min-w-0 flex-1 gap-1">
            <Text className="text-xs font-semibold text-slate-800">{fulfillment}</Text>
            {pickup && <Text className="text-xs font-medium text-slate-700">{branch ? `Chi nhánh ${branch}` : 'Chưa xác định chi nhánh'}</Text>}
            <Text className="text-xs leading-5 text-slate-600">{address || 'Chưa có địa chỉ'}</Text>
          </View>
        </View>
        <View className="flex-row items-center gap-2.5 border-t border-slate-100 pt-3">
          <Wallet size={17} color="#0f766e" />
          <View className="min-w-0 flex-1">
            <Text className="text-xs text-slate-500">Phương thức thanh toán</Text>
            <Text className="mt-0.5 text-xs font-semibold text-slate-800">{payment ?? 'Chưa xác định phương thức thanh toán'}</Text>
          </View>
        </View>
      </View>

      {/* PAYMENT SUMMARY */}
      <View className="gap-2 rounded-xl border border-teal-100 bg-teal-50/40 p-3">
        <Text className="text-xs font-semibold text-slate-800">Chi tiết thanh toán</Text>
        <OrderInfoRow label="Tạm tính theo giá gốc" value={orderMoney(originalSubtotal)} />
        <OrderInfoRow label="Khuyến mãi trực tiếp" value={discountText(directDiscount)} discount />
        <OrderInfoRow label={coupon ? `Coupon (mã ${coupon})` : 'Giảm giá coupon'} value={discountText(couponDiscount)} discount />
        <OrderInfoRow label="Phí vận chuyển" value={orderMoney(data.shippingFee)} />
        <View className="mt-1 gap-1 border-t border-teal-200 pt-3">
          <View className="flex-row flex-wrap items-baseline justify-between gap-2">
            <Text className="text-sm font-semibold text-slate-800">Tổng thanh toán</Text>
            <Text className="text-xl font-bold tabular-nums text-teal-800">{orderMoney(total)}</Text>
          </View>
          {discount !== null && discount > 0 && (
            <Text className="text-right text-xs font-medium text-emerald-700">Tiết kiệm {orderMoney(discount)}</Text>
          )}
        </View>
      </View>
      {incomplete && (
        <View className="flex-row items-start gap-2 rounded-lg bg-amber-50 p-2.5">
          <TriangleAlert size={15} color="#92400e" />
          <Text accessibilityRole="alert" className="flex-1 text-xs leading-5 text-amber-800">
            Thông tin đơn hàng chưa đầy đủ. Hãy kiểm tra trước khi xác nhận.
          </Text>
        </View>
      )}
    </View>
  );
}

function discountText(value: number | null) {
  return value !== null && value > 0 ? `−${orderMoney(value)}` : orderMoney(value);
}

function OrderInfoRow({ label, value, discount = false }: { label: string; value: string; discount?: boolean }) {
  return (
    <View className="flex-row flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
      <Text className="shrink text-xs text-slate-600">{label}</Text>
      <Text className={`shrink text-xs font-semibold tabular-nums ${discount ? 'text-emerald-700' : 'text-slate-800'}`}>
        {value || 'Chưa có thông tin'}
      </Text>
    </View>
  );
}

function InfoRow({ label, value }: { label: string; value?: string }) {
  return <View className="gap-0.5">
    <Text className="text-xs text-slate-500">{label}</Text>
    <Text className="text-sm font-semibold text-slate-800">{value || 'Chưa có thông tin'}</Text>
  </View>;
}

function ChatButton({ label, onPress, icon: Icon, disabled, primary, danger }: {
  label: string; onPress: () => void; icon?: typeof Plus;
  disabled?: boolean; primary?: boolean; danger?: boolean;
}) {
  const color = primary ? '#ffffff' : danger ? '#be123c' : '#0f766e';
  const background = primary ? danger ? 'border-rose-700 bg-rose-700' : 'border-teal-700 bg-teal-700' : 'border-slate-200 bg-white';
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
      className={`min-h-11 shrink flex-row items-center justify-center gap-1.5 rounded-xl border px-3 py-2 ${background} ${disabled ? 'opacity-50' : ''}`}>
      {Icon && <Icon size={16} color={color} />}
      <Text style={{ color }} className="shrink text-center text-sm font-semibold">{label}</Text>
    </Pressable>
  );
}

