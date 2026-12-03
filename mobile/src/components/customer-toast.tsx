import { useNavigationContainerRef, useRoute } from 'expo-router';
import {
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  Clock3,
  X,
} from 'lucide-react-native';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { Pressable, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export type CustomerNotice = {
  kind: 'success' | 'error' | 'pending' | 'warning';
  title: string;
  message: string;
  action?: { label: string; onPress: () => void };
  persistent?: boolean;
};

const ShowToast = createContext<
  ((routeKey: string, notice: CustomerNotice) => void) | null
>(null);
const CurrentToast = createContext<{
  notice: CustomerNotice;
  close: () => void;
} | null>(null);

function getFocusedRouteKey(
  navigation: ReturnType<typeof useNavigationContainerRef>,
) {
  if (!navigation.isReady()) return;
  const route = navigation.getCurrentRoute() as { key: string } | undefined;
  return route?.key;
}

export function CustomerToastProvider({ children }: { children: ReactNode }) {
  const navigation = useNavigationContainerRef();
  const [entry, setEntry] = useState<{
    routeKey: string;
    notice: CustomerNotice;
  } | null>(null);
  const show = useCallback(
    (routeKey: string, notice: CustomerNotice) => {
      if (getFocusedRouteKey(navigation) === routeKey) {
        setEntry({ routeKey, notice });
      }
    },
    [navigation],
  );
  const close = useCallback(() => setEntry(null), []);
  const currentToast = useMemo(
    () => (entry ? { notice: entry.notice, close } : null),
    [entry, close],
  );

  useEffect(() => {
    // Xóa toast khi rời màn hình mà không phát lại hàm show qua context.
    return navigation.addListener('state', () => {
      const routeKey = getFocusedRouteKey(navigation);
      setEntry((current) => (current?.routeKey === routeKey ? current : null));
    });
  }, [navigation]);

  useEffect(() => {
    if (!entry) return;
    if (entry.notice.persistent) return;
    const timer = setTimeout(
      () => setEntry((current) => (current === entry ? null : current)),
      entry.notice.kind === 'success' ? 5000 : 8000,
    );
    return () => clearTimeout(timer);
  }, [entry]);

  return (
    <ShowToast.Provider value={show}>
      <CurrentToast.Provider value={currentToast}>
        {children}
        <CustomerToast />
      </CurrentToast.Provider>
    </ShowToast.Provider>
  );
}

export function useCustomerToast() {
  const show = useContext(ShowToast);
  const { key } = useRoute();
  return useCallback(
    (notice: CustomerNotice) => {
      if (!show) throw new Error('Thiếu CustomerToastProvider.');
      show(key, notice);
    },
    [show, key],
  );
}

// Modal native có lớp hiển thị riêng, nên đặt thêm CustomerToast trong modal.
export function CustomerToast() {
  const current = useContext(CurrentToast);
  const { top, right, left } = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  if (!current) return null;
  const { notice, close } = current;
  const color = {
    success: '#047857',
    error: '#be123c',
    pending: '#a16207',
    warning: '#a16207',
  }[notice.kind];
  const Icon =
    notice.kind === 'success'
      ? CheckCircle2
      : notice.kind === 'pending'
        ? Clock3
        : AlertCircle;
  return (
    <View
      className="absolute flex-row items-start gap-2 overflow-hidden rounded-2xl border border-slate-200 bg-white p-3"
      style={{
        top: top + 8,
        right: right + 12,
        width: Math.min(360, width - left - right - 24),
        borderLeftColor: color,
        borderLeftWidth: 4,
        elevation: 8,
        zIndex: 100,
        boxShadow: '0 4px 16px rgba(15,23,42,0.14)',
      }}
    >
      <Icon size={22} color={color} />
      <View className="flex-1">
        <View
          accessibilityLiveRegion={
            notice.kind === 'error' ? 'assertive' : 'polite'
          }
        >
          <Text className="font-bold text-slate-900">{notice.title}</Text>
          <Text className="mt-1 text-sm leading-5 text-slate-600">
            {notice.message}
          </Text>
        </View>
        {notice.action && (
          <Pressable
            accessibilityRole="button"
            className="mt-1 min-h-9 flex-row items-center gap-1 self-start"
            onPress={() => {
              close();
              notice.action?.onPress();
            }}
          >
            <Text className="text-sm font-bold text-teal-700">
              {notice.action.label}
            </Text>
            <ChevronRight size={15} color="#0f766e" />
          </Pressable>
        )}
      </View>
      <Pressable
        onPress={close}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel="Đóng thông báo"
        className="p-1"
      >
        <X size={18} color="#64748b" />
      </Pressable>
    </View>
  );
}
