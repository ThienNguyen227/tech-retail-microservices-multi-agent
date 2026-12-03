import { usePathname } from 'expo-router';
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

const ShowToast = createContext<((notice: CustomerNotice) => void) | null>(
  null,
);
const CurrentToast = createContext<{
  notice: CustomerNotice;
  close: () => void;
} | null>(null);

export function CustomerToastProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [entry, setEntry] = useState<{
    pathname: string;
    notice: CustomerNotice;
  } | null>(null);
  const show = useCallback(
    (notice: CustomerNotice) => setEntry({ pathname, notice }),
    [pathname],
  );
  const notice = entry?.pathname === pathname ? entry.notice : null;
  const close = useCallback(() => setEntry(null), []);

  if (entry && entry.pathname !== pathname) setEntry(null);

  useEffect(() => {
    if (!entry) return;
    if (entry.notice.persistent) return;
    const timer = setTimeout(
      close,
      entry.notice.kind === 'success' ? 5000 : 8000,
    );
    return () => clearTimeout(timer);
  }, [entry, close]);

  return (
    <ShowToast.Provider value={show}>
      <CurrentToast.Provider value={notice ? { notice, close } : null}>
        {children}
        <CustomerToast />
      </CurrentToast.Provider>
    </ShowToast.Provider>
  );
}

export function useCustomerToast() {
  const show = useContext(ShowToast);
  if (!show) throw new Error('Thiếu CustomerToastProvider.');
  return show;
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
