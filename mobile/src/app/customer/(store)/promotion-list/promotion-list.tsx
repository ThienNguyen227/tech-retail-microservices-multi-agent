import { isAxiosError } from "axios";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import {
  AlertCircle,
  CalendarCheck2,
  CalendarDays,
  Clock3,
  Gift,
  RefreshCw,
  Search,
  Sparkles,
  Tag,
  TicketPercent,
  X,
} from "lucide-react-native";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, Text, TextInput, View } from "react-native";

import { StoreScrollView } from "@/components/store-scroll-to-top";
import { clearAccessToken } from "@/lib/access_token/customer_access_token";
import { customerPromotionService } from "@/lib/axios/services/customer-services/promotion_service";
import { clearCustomerSession } from "@/lib/storage/secure_storage";

// ========================================
// TYPES
// ========================================

type Promotion = {
  promotionId: number;
  promotionName: string;
  promotionDescription: string;
  promotionStartAt: string;
  promotionEndAt: string;
  promotionCreatedAt: string;
  promotionStatusId: number;
};

type PromotionStatus = {
  label: string;
  className: string;
  textClassName: string;
  dot: string;
};

// ========================================
// HELPERS
// ========================================

function formatDate(value?: string) {
  if (!value) return "Chưa cập nhật";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Chưa cập nhật";
  }

  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}

function getPromotionStatus(promotion: Promotion): PromotionStatus {
  const now = new Date();
  const startDate = new Date(promotion.promotionStartAt);
  const endDate = new Date(promotion.promotionEndAt);

  if (promotion.promotionStatusId !== 3) {
    return {
      label: "Không hoạt động",
      className: "bg-slate-100 border-slate-200",
      textClassName: "text-slate-600",
      dot: "bg-slate-400",
    };
  }

  if (now < startDate) {
    return {
      label: "Sắp diễn ra",
      className: "bg-amber-50 border-amber-200",
      textClassName: "text-amber-700",
      dot: "bg-amber-500",
    };
  }

  if (now > endDate) {
    return {
      label: "Đã kết thúc",
      className: "bg-slate-100 border-slate-200",
      textClassName: "text-slate-600",
      dot: "bg-slate-400",
    };
  }

  return {
    label: "Đang diễn ra",
    className: "bg-emerald-50 border-emerald-200",
    textClassName: "text-emerald-700",
    dot: "bg-emerald-500",
  };
}

function getRemainingDays(endAt: string) {
  const endDate = new Date(endAt).getTime();

  if (Number.isNaN(endDate)) return null;

  const difference = endDate - Date.now();

  if (difference <= 0) return 0;

  return Math.ceil(difference / (1000 * 60 * 60 * 24));
}

function normalizeText(value: string) {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d");
}

// ========================================
// MAIN PAGE
// ========================================

export default function CustomerPromotionPage() {
  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchKeyword, setSearchKeyword] = useState("");

  // ========================================
  // LOAD PROMOTIONS
  // ========================================

  const loadPromotions = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await customerPromotionService.getAllPromotions();

      const result = response?.data ?? response;

      const promotionList: Promotion[] = Array.isArray(result)
        ? result
        : Array.isArray(result?.data)
          ? result.data
          : [];

      setPromotions(promotionList);
    } catch (err) {
      if (isAxiosError(err) && err.response?.status === 401) {
        clearAccessToken();
        await clearCustomerSession();
        router.replace("/customer/login");
        return;
      }

      const message = isAxiosError(err) ? err.response?.data?.message : undefined;

      setError(
        Array.isArray(message)
          ? message.join("\n")
          : message ||
              "Không thể tải danh sách khuyến mãi. Vui lòng thử lại.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => void loadPromotions(), 0);
    return () => clearTimeout(timer);
  }, [loadPromotions]);

  // ========================================
  // SEARCH
  // ========================================

  const filteredPromotions = useMemo(() => {
    const keyword = normalizeText(searchKeyword.trim());

    if (!keyword) return promotions;

    return promotions.filter((promotion) => {
      const name = normalizeText(promotion.promotionName ?? "");
      const description = normalizeText(
        promotion.promotionDescription ?? "",
      );

      return (
        name.includes(keyword) ||
        description.includes(keyword) ||
        String(promotion.promotionId).includes(keyword)
      );
    });
  }, [promotions, searchKeyword]);

  const activeCount = promotions.filter(
    (promotion) =>
      getPromotionStatus(promotion).label === "Đang diễn ra",
  ).length;

  // ========================================
  // RENDER
  // ========================================

  return (
    <StoreScrollView
      className="flex-1 bg-[#f6f8fb]"
      contentContainerClassName="px-4 pb-8 pt-4"
      keyboardShouldPersistTaps="handled"
    >
      {/* ========================================
          HERO BANNER
      ======================================== */}

      <View className="relative mb-6 overflow-hidden rounded-3xl bg-teal-800 p-5">
        <LinearGradient
          colors={["#115e59", "#0f766e", "#0891b2"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }}
        />
        {/* Decorative background */}
        <View
          pointerEvents="none"
          className="absolute -right-16 -top-20 h-56 w-56 rounded-full border-[32px] border-white/10"
        />

        {/* Hero content */}
        <View className="mb-3 self-start rounded-full border border-white/20 bg-white/10 px-3 py-2">
          <View className="flex-row items-center gap-2">
            <Sparkles size={15} color="#f0fdfa" />
            <Text className="shrink text-[11px] font-semibold text-teal-50">
              ƯU ĐÃI ĐẶC BIỆT DÀNH CHO BẠN
            </Text>
          </View>
        </View>
        <Text accessibilityRole="header" className="text-3xl font-extrabold text-white">
          Khám phá ưu đãi hấp dẫn
        </Text>
        <Text className="mt-2 text-sm leading-6 text-teal-50">
          Đừng bỏ lỡ những chương trình khuyến mãi hấp dẫn đang diễn ra tại cửa hàng.
          Mua sắm công nghệ với nhiều ưu đãi và tiết kiệm hơn.
        </Text>

        {/* Hero statistic */}
        <View className="mt-4 rounded-2xl border border-white/20 bg-white/10 p-4">
          <View className="flex-row items-center justify-between gap-2">
            <View className="flex-1">
              <Text className="text-sm font-medium text-teal-100">
                Ưu đãi đang áp dụng
              </Text>
              <View className="mt-1 flex-row flex-wrap items-baseline gap-2">
                <Text className="text-4xl font-extrabold text-white">
                  {loading ? "..." : activeCount}
                </Text>
                <Text className="text-sm font-medium text-teal-100">
                  chương trình
                </Text>
              </View>
            </View>
            <View className="h-12 w-12 items-center justify-center rounded-xl border border-white/20 bg-white/10">
              <TicketPercent size={26} color="#ffffff" />
            </View>
          </View>
          <View className="mt-3 flex-row items-center gap-2 border-t border-white/20 pt-3">
            <CalendarCheck2 size={16} color="#f0fdfa" />
            <Text className="flex-1 text-xs text-teal-50">
              Các chương trình được cập nhật tự động
            </Text>
          </View>
        </View>
      </View>

      {/* ========================================
          SECTION HEADING
      ======================================== */}

      <View className="mb-4 gap-2">
        <Text accessibilityRole="header" className="text-2xl font-bold text-slate-900">
          Chương trình khuyến mãi
        </Text>
        <Text className="text-sm text-slate-500">
          Tổng hợp những ưu đãi đang được áp dụng tại hệ thống cửa hàng.
        </Text>
        {!loading && !error && (
          <Text className="self-start rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-600">
            Hiển thị{" "}
            <Text className="font-bold text-teal-700">{filteredPromotions.length}</Text>
            {" / "}{promotions.length} chương trình
          </Text>
        )}
      </View>

      {/* ========================================
          SEARCH BAR
      ======================================== */}

      <View className="mb-5 gap-2 rounded-2xl border border-slate-200 bg-white p-3">
        <View className="min-h-12 flex-row items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3">
          <Search size={19} color="#94a3b8" />
          <TextInput
            className="min-h-12 flex-1 p-0 text-sm text-slate-800"
            value={searchKeyword}
            onChangeText={setSearchKeyword}
            placeholder="Tìm kiếm chương trình khuyến mãi..."
            placeholderTextColor="#94a3b8"
            accessibilityLabel="Tìm kiếm chương trình khuyến mãi"
            returnKeyType="search"
          />
          {searchKeyword.length > 0 && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Xóa nội dung tìm kiếm"
              onPress={() => setSearchKeyword("")}
              className="h-11 w-11 items-center justify-center"
            >
              <X size={17} color="#64748b" />
            </Pressable>
          )}
        </View>
        <Pressable
          accessibilityRole="button"
          disabled={loading}
          onPress={() => void loadPromotions()}
          className="min-h-11 flex-row items-center justify-center gap-2 rounded-xl border border-teal-100 bg-teal-50 px-4 disabled:opacity-60"
        >
          <RefreshCw size={16} color="#0f766e" />
          <Text className="text-sm font-semibold text-teal-700">Làm mới</Text>
        </Pressable>
      </View>

      {/* ========================================
          LOADING
      ======================================== */}

      {loading && (
        <View className="items-center rounded-2xl border border-slate-200 bg-white px-4 py-10">
          <View className="h-14 w-14 items-center justify-center rounded-2xl bg-teal-50">
            <ActivityIndicator size="large" color="#0d9488" />
          </View>
          <Text className="mt-4 text-center font-semibold text-slate-800">
            Đang tải chương trình khuyến mãi...
          </Text>
          <Text className="mt-1 text-center text-sm text-slate-400">
            Vui lòng chờ trong giây lát.
          </Text>
        </View>
      )}

      {/* ========================================
          ERROR
      ======================================== */}

      {!loading && error.length > 0 && (
        <View className="flex-row items-start gap-3 rounded-2xl border border-red-200 bg-white p-4">
          <View className="h-11 w-11 items-center justify-center rounded-xl bg-red-50">
            <AlertCircle size={24} color="#ef4444" />
          </View>
          <View className="flex-1">
            <Text className="font-bold text-slate-900">
              Không thể tải chương trình khuyến mãi
            </Text>
            <Text className="mt-2 text-sm leading-6 text-slate-500">{error}</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => void loadPromotions()}
              className="mt-4 min-h-11 flex-row items-center gap-2 self-start rounded-xl bg-teal-600 px-4"
            >
              <RefreshCw size={16} color="#ffffff" />
              <Text className="text-sm font-semibold text-white">Thử lại</Text>
            </Pressable>
          </View>
        </View>
      )}

      {/* ========================================
          PROMOTION LIST
      ======================================== */}

      {!loading && !error && (
        <>
          {filteredPromotions.length > 0 ? (
            <View className="gap-4">
              {filteredPromotions.map((promotion) => {
                const status = getPromotionStatus(promotion);
                const remainingDays = getRemainingDays(promotion.promotionEndAt);

                return (
                  <View
                    key={promotion.promotionId}
                    className="overflow-hidden rounded-2xl border border-slate-200 bg-white"
                  >
                    {/* Card top decoration */}
                    <View className="relative flex-row items-center justify-between gap-3 overflow-hidden bg-teal-700 p-4">
                      <LinearGradient
                        colors={["#0f766e", "#0d9488", "#0891b2"]}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }}
                      />
                      <View
                        pointerEvents="none"
                        className="absolute -right-8 -top-12 h-36 w-36 rounded-full border-[20px] border-white/10"
                      />
                      <View className="min-w-0 flex-1 flex-row items-center gap-3">
                        <View className="h-11 w-11 items-center justify-center rounded-xl border border-white/20 bg-white/10">
                          <Gift size={24} color="#ffffff" />
                        </View>
                        <Text className="flex-1 text-sm font-bold text-white">
                          Chương trình khuyến mãi
                        </Text>
                      </View>
                      <Text className="rounded-lg border border-white/20 bg-white/10 px-2.5 py-1.5 text-xs font-bold text-white">
                        #{promotion.promotionId}
                      </Text>
                    </View>

                    {/* Card content */}
                    <View className="p-4">
                      {/* Promotion name */}
                      <Text accessibilityRole="header" className="mb-3 text-lg font-bold leading-7 text-slate-900">
                        {promotion.promotionName}
                      </Text>

                      {/* Status */}
                      <View className="mb-4 flex-row flex-wrap items-center gap-2">
                        <View className={"flex-row items-center gap-2 rounded-full border px-3 py-1.5 " + status.className}>
                          <View className={"h-1.5 w-1.5 rounded-full " + status.dot} />
                          <Text className={"text-xs font-semibold " + status.textClassName}>
                            {status.label}
                          </Text>
                        </View>
                        {status.label === "Đang diễn ra" && remainingDays !== null && (
                          <View className="flex-row items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1.5">
                            <Clock3 size={13} color="#b45309" />
                            <Text className="text-xs font-semibold text-amber-700">
                              Còn {remainingDays} ngày
                            </Text>
                          </View>
                        )}
                      </View>

                      {/* Description */}
                      <View className="mb-4 rounded-xl border border-slate-100 bg-slate-50 p-3">
                        <View className="mb-2 flex-row items-center gap-2">
                          <Tag size={16} color="#0d9488" />
                          <Text className="text-xs font-bold uppercase tracking-wider text-slate-500">
                            Nội dung ưu đãi
                          </Text>
                        </View>
                        <Text className="text-sm leading-6 text-slate-600">
                          {promotion.promotionDescription ||
                            "Chưa có mô tả cho chương trình khuyến mãi này."}
                        </Text>
                      </View>

                      {/* Promotion date */}
                      <View className="gap-3">
                        <View className="flex-row items-center gap-3">
                          <View className="h-10 w-10 items-center justify-center rounded-xl bg-emerald-50">
                            <CalendarDays size={19} color="#059669" />
                          </View>
                          <View className="flex-1">
                            <Text className="text-xs text-slate-500">Ngày bắt đầu</Text>
                            <Text className="mt-0.5 text-sm font-semibold text-slate-800">
                              {formatDate(promotion.promotionStartAt)}
                            </Text>
                          </View>
                        </View>
                        <View className="flex-row items-center gap-3">
                          <View className="h-10 w-10 items-center justify-center rounded-xl bg-orange-50">
                            <CalendarDays size={19} color="#f97316" />
                          </View>
                          <View className="flex-1">
                            <Text className="text-xs text-slate-500">Ngày kết thúc</Text>
                            <Text className="mt-0.5 text-sm font-semibold text-slate-800">
                              {formatDate(promotion.promotionEndAt)}
                            </Text>
                          </View>
                        </View>
                      </View>

                      {/* Card footer */}
                      <View className="mt-4 flex-row items-center gap-2 border-t border-slate-100 pt-3">
                        <Sparkles size={14} color="#14b8a6" />
                        <Text className="flex-1 text-xs font-medium text-slate-500">
                          Ưu đãi tại hệ thống cửa hàng
                        </Text>
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>
          ) : (
            /* ========================================
               EMPTY STATE
            ======================================== */

            <View className="items-center rounded-2xl border border-slate-200 bg-white px-5 py-10">
              <View className="h-16 w-16 items-center justify-center rounded-2xl bg-teal-50">
                {searchKeyword ? (
                  <Search size={32} color="#0d9488" />
                ) : (
                  <Gift size={34} color="#0d9488" />
                )}
              </View>
              <Text className="mt-4 text-center text-lg font-bold text-slate-800">
                {searchKeyword
                  ? "Không tìm thấy chương trình phù hợp"
                  : "Hiện chưa có chương trình khuyến mãi"}
              </Text>
              <Text className="mt-2 text-center text-sm leading-6 text-slate-500">
                {searchKeyword
                  ? "Không tìm thấy chương trình nào phù hợp với từ khóa tìm kiếm. Hãy thử một từ khóa khác."
                  : "Các chương trình ưu đãi sẽ được cập nhật tại đây. Hãy quay lại sau để không bỏ lỡ những khuyến mãi hấp dẫn."}
              </Text>
              {searchKeyword.length > 0 && (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setSearchKeyword("")}
                  className="mt-4 min-h-11 flex-row items-center gap-2 rounded-xl bg-teal-600 px-4"
                >
                  <X size={16} color="#ffffff" />
                  <Text className="text-sm font-semibold text-white">Xóa tìm kiếm</Text>
                </Pressable>
              )}
            </View>
          )}
        </>
      )}

      {/* ========================================
          BOTTOM INFORMATION
      ======================================== */}

      {!loading && !error && promotions.length > 0 && (
        <View className="mt-6 flex-row items-start gap-3 rounded-2xl border border-teal-100 bg-teal-50 p-4">
          <View className="h-11 w-11 items-center justify-center rounded-xl bg-white">
            <Sparkles size={22} color="#0f766e" />
          </View>
          <View className="flex-1">
            <Text className="font-bold text-slate-800">
              Đừng bỏ lỡ những ưu đãi hấp dẫn!
            </Text>
            <Text className="mt-1 text-sm leading-6 text-slate-500">
              Các chương trình khuyến mãi có thời hạn áp dụng cụ thể. Hãy kiểm tra
              thông tin và thời gian trước khi mua sắm tại cửa hàng.
            </Text>
          </View>
        </View>
      )}
    </StoreScrollView>
  );
}
