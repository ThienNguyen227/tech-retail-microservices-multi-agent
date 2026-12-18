"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type FormEvent } from "react";
import { createPortal } from "react-dom";
import {
  Info,
  Settings2,
  Search,
  ShoppingBag,
  Clock3,
  Truck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  RefreshCw,
  LoaderCircle,
  X,
  CalendarDays,
  Package,
  Hash,
  UserRound,
  ImageIcon,
  Phone,
  MapPin,
  CreditCard,
  WalletCards,
  AlertCircle,
  Tag,
  ReceiptText,
  Store,
  ClipboardList,
  Pencil,
  Save,
  CircleAlert,
  FilePenLine,
} from "lucide-react";

import axios from "axios";
import { adminOrderService } from "@/lib/axios/services/admin-services/order_service";
import { adminBranchService } from "@/lib/axios/services/admin-services/branch_service";

// ======================================================
// INTERFACES
// ======================================================

type DecimalValue = string | number | null;

type BranchReference = {
  branch_id: string;
  branch_name: string;
};

interface OrderProcessingStatus {
  order_processing_status_id: number;
  order_processing_status_code: string;
  order_processing_status_name: string;
}

interface OrderPaymentStatus {
  order_payment_status_id: number;
  order_payment_status_code: string;
  order_payment_status_name: string;
}

interface OrderDeliveryMethod {
  delivery_method_id: number;
  delivery_method_code: string;
  delivery_method_name: string;
}

interface OrderPaymentMethod {
  payment_method_id: number;
  payment_method_code: string;
  payment_method_name: string;
  payment_method_status: boolean;
}

interface OrderItem {
  order_item_id: number;
  order_item_order_id: number;
  order_item_sku: string;
  order_item_serial_number: string | null;
  order_item_product_name: string;
  order_item_product_image: string;
  order_item_unit_price: DecimalValue;
  order_item_quantity: number;
  order_item_subtotal: DecimalValue;

  order_item_promotion_id: number | null;
  order_item_promotion_name: string | null;
  order_item_direct_discount_amount: DecimalValue;
}

interface Order {
  order_id: number;
  order_code: string;
  order_user_id: number;
  order_branch_id: number | null;

  order_order_processing_status_id: number;
  order_order_payment_status_id: number;
  order_order_delivery_method_id: number;
  order_order_payment_method_id: number;

  order_recipient_name: string;
  order_recipient_phone: string;
  order_address_line: string;
  order_ward: string;
  order_province: string;

  order_subtotal: DecimalValue;
  order_shipping_fee: DecimalValue;

  order_coupon_id: number | null;
  order_coupon_name: string | null;
  order_coupon_discount_amount: DecimalValue;

  order_discount_amount: DecimalValue;
  order_total_amount: DecimalValue;

  order_created_at: string;
  order_updated_at: string;

  order_processing_status: OrderProcessingStatus;
  order_payment_status: OrderPaymentStatus;
  order_delivery_method: OrderDeliveryMethod;
  order_payment_method: OrderPaymentMethod;

  order_item: OrderItem[];
}

interface OrderListResponse {
  success?: boolean;
  message?: string;
  total?: number;
  data?: Order[];
}

interface EditOrderForm {
  order_recipient_name: string;
  order_recipient_phone: string;
  order_address_line: string;
  order_ward: string;
  order_province: string;
  order_order_delivery_method_id: string;
  order_order_payment_method_id: string;
  order_coupon_id: string;
  order_coupon_name: string;
  order_coupon_discount_amount: string;
  order_subtotal: string;
  order_shipping_fee: string;
  order_discount_amount: string;
  order_total_amount: string;
}

const PAGE_SIZE = 8;
const TOAST_DURATION = 5000;
type ToastType = "success" | "error" | "info";
type ToastData = { id: number; type: ToastType; message: string };

const INPUT_CLASS = "h-12 w-full min-w-0 rounded-xl border border-slate-300 bg-slate-50/70 px-3.5 text-sm text-slate-800 shadow-sm outline-none transition-all duration-200 placeholder:text-slate-400 hover:border-blue-400 hover:bg-white focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-500/10 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:opacity-60";

// ======================================================
// PROCESSING STATUS OPTIONS
// ======================================================

const PROCESSING_STATUS_OPTIONS = [
  {
    code: "PENDING",
    label: "Chờ xác nhận",
  },
  {
    code: "CONFIRMED",
    label: "Đã xác nhận",
  },
  {
    code: "PROCESSING",
    label: "Đang xử lý",
  },
  {
    code: "READY_FOR_PICKUP",
    label: "Sẵn sàng nhận hàng",
  },
  {
    code: "SHIPPING",
    label: "Đang giao hàng",
  },
  {
    code: "DELIVERED",
    label: "Đã giao hàng",
  },
  {
    code: "COMPLETED",
    label: "Hoàn thành",
  },
  {
    code: "CANCELLED",
    label: "Đã hủy",
  },
  {
    code: "FAILED",
    label: "Thất bại",
  },
] as const;

// ======================================================
// HELPERS
// ======================================================

// Chuẩn hóa ID từ Branch Service (string) và Order Service (number).
function normalizeBranchId(value: unknown): string | undefined {
  if (typeof value !== "string" && typeof value !== "number") return;
  const id = String(value);
  if (!/^[1-9]\d*$/.test(id) || Number(id) > 2147483647) return;
  return id;
}

// Chuẩn hóa dữ liệu trả về từ API

function normalizeOrderData(response: unknown): {
  orders: Order[];
  total: number;
} {
  if (Array.isArray(response)) {
    return {
      orders: response as Order[],
      total: response.length,
    };
  }

  if (
    response &&
    typeof response === "object" &&
    "data" in response
  ) {
    const result = response as OrderListResponse;

    if (Array.isArray(result.data)) {
      return {
        orders: result.data,
        total:
          typeof result.total === "number"
            ? result.total
            : result.data.length,
      };
    }
  }

  return {
    orders: [],
    total: 0,
  };
}

// Định dạng tiền tệ

function formatCurrency(value?: DecimalValue) {
  if (value === null || value === undefined) {
    return "—";
  }

  const amount = Number(value);

  if (!Number.isFinite(amount)) {
    return "—";
  }

  return `${amount.toLocaleString("vi-VN")} ₫`;
}

// Định dạng ngày giờ

function formatDateTime(date?: string | null) {
  if (!date) return "—";

  const parsedDate = new Date(date);

  if (Number.isNaN(parsedDate.getTime())) {
    return "—";
  }

  return parsedDate.toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// ======================================================
// ORDER PROCESSING STATUS
// ======================================================

function getOrderStatusStyle(status: string) {
  switch (status) {
    case "PENDING":
      return "bg-amber-50 text-amber-700";

    case "CONFIRMED":
      return "bg-blue-50 text-blue-700";

    case "PROCESSING":
      return "bg-violet-50 text-violet-700";

    case "READY_FOR_PICKUP":
      return "bg-indigo-50 text-indigo-700";

    case "SHIPPING":
      return "bg-cyan-50 text-cyan-700";

    case "DELIVERED":
      return "bg-teal-50 text-teal-700";

    case "COMPLETED":
      return "bg-emerald-50 text-emerald-700";

    case "CANCELLED":
      return "bg-rose-50 text-rose-700";

    case "FAILED":
      return "bg-red-50 text-red-700";

    default:
      return "bg-slate-100 text-slate-600";
  }
}

function getOrderStatusDot(status: string) {
  switch (status) {
    case "PENDING":
      return "bg-amber-500";

    case "CONFIRMED":
      return "bg-blue-500";

    case "PROCESSING":
      return "bg-violet-500";

    case "READY_FOR_PICKUP":
      return "bg-indigo-500";

    case "SHIPPING":
      return "bg-cyan-500";

    case "DELIVERED":
      return "bg-teal-500";

    case "COMPLETED":
      return "bg-emerald-500";

    case "CANCELLED":
    case "FAILED":
      return "bg-rose-500";

    default:
      return "bg-slate-400";
  }
}

function getOrderStatusLabel(status: string, name?: string) {
  if (name) return name;

  switch (status) {
    case "PENDING":
      return "Chờ xác nhận";

    case "CONFIRMED":
      return "Đã xác nhận";

    case "PROCESSING":
      return "Đang xử lý";

    case "READY_FOR_PICKUP":
      return "Sẵn sàng nhận hàng";

    case "SHIPPING":
      return "Đang giao hàng";

    case "DELIVERED":
      return "Đã giao hàng";

    case "COMPLETED":
      return "Hoàn thành";

    case "CANCELLED":
      return "Đã hủy";

    case "FAILED":
      return "Thất bại";

    default:
      return status || "Không xác định";
  }
}

// ======================================================
// ORDER PAYMENT STATUS
// ======================================================

function getPaymentStatusStyle(status: string) {
  switch (status) {
    case "PENDING":
      return "bg-amber-50 text-amber-700";

    case "PAID":
      return "bg-emerald-50 text-emerald-700";

    case "FAILED":
      return "bg-rose-50 text-rose-700";

    case "REFUNDED":
      return "bg-violet-50 text-violet-700";

    default:
      return "bg-slate-100 text-slate-600";
  }
}

function getPaymentStatusLabel(status: string, name?: string) {
  if (name) return name;

  switch (status) {
    case "PENDING":
      return "Chưa thanh toán";

    case "PAID":
      return "Đã thanh toán";

    case "FAILED":
      return "Thanh toán thất bại";

    case "REFUNDED":
      return "Đã hoàn tiền";

    default:
      return status || "Không xác định";
  }
}

// ======================================================
// DELIVERY METHOD
// ======================================================

function getDeliveryMethodLabel(method: string, name?: string) {
  if (name) return name;

  switch (method) {
    case "HOME_DELIVERY":
      return "Giao hàng tận nơi";

    case "STORE_PICKUP":
      return "Nhận tại cửa hàng";

    default:
      return method || "Không xác định";
  }
}

// ======================================================
// PAYMENT METHOD
// ======================================================

function getPaymentMethodLabel(method: string, name?: string) {
  if (name) return name;

  switch (method) {
    case "COD":
      return "Thanh toán khi nhận hàng";

    case "MOMO":
      return "Thanh toán qua MOMO";

    case "VNPAY":
      return "Thanh toán qua VNPAY";

    default:
      return method || "Không xác định";
  }
}

// ======================================================
// ERROR HANDLER
// ======================================================

function extractErrorMessage(
  error: unknown,
  fallback: string,
): string {
  if (axios.isAxiosError(error)) {
    const message = error.response?.data?.message;

    if (Array.isArray(message)) {
      return message.join(", ");
    }

    if (typeof message === "string" && message.trim()) {
      return message;
    }
  }

  return fallback;
}

// ======================================================
// ADDRESS HELPER
// ======================================================

function getFullAddress(order: Order) {
  return [
    order.order_address_line,
    order.order_ward,
    order.order_province,
  ]
    .filter(Boolean)
    .join(", ");
}

// ======================================================
// MAIN PAGE
// ======================================================

export default function ManageOrderPage() {

  // ======================================================
  // DATA
  // ======================================================

  const [orders, setOrders] = useState<Order[]>([]);

  const [statsOrders, setStatsOrders] = useState<Order[]>([]);

  const [branches, setBranches] = useState<BranchReference[]>([]);
  const [branchesLoading, setBranchesLoading] = useState(true);
  const [branchError, setBranchError] = useState("");
  const [branchRefreshKey, setBranchRefreshKey] = useState(0);

  // ======================================================
  // SEARCH AND FILTER
  // ======================================================

  const [keyword, setKeyword] = useState("");

  const [processingStatusFilter, setProcessingStatusFilter] =
    useState("ALL");

  const [paymentStatusFilter, setPaymentStatusFilter] =
    useState("ALL");

  const [branchFilter, setBranchFilter] = useState("ALL");
  const [currentPage, setCurrentPage] = useState(1);

  // ======================================================
  // SELECTED ORDER
  // ======================================================

  const [selectedOrder, setSelectedOrder] = useState<Order | null>(
    null,
  );

  // ======================================================
  // UPDATE PROCESSING STATUS MODAL
  // ======================================================

  const [showUpdateStatusModal, setShowUpdateStatusModal] =
    useState(false);

  const [updatingOrder, setUpdatingOrder] = useState<Order | null>(
    null,
  );

  const [selectedProcessingStatus, setSelectedProcessingStatus] =
    useState("");


  const [isUpdating, setIsUpdating] = useState(false);

  // ======================================================
  // EDIT ORDER INFORMATION MODAL
  // ======================================================

  const [showEditOrderModal, setShowEditOrderModal] = useState(false);

  const [editingOrder, setEditingOrder] = useState<Order | null>(null);

  const [editOrderForm, setEditOrderForm] = useState<EditOrderForm>({
    order_recipient_name: "",
    order_recipient_phone: "",
    order_address_line: "",
    order_ward: "",
    order_province: "",
    order_order_delivery_method_id: "1",
    order_order_payment_method_id: "1",
    order_coupon_id: "",
    order_coupon_name: "",
    order_coupon_discount_amount: "",
    order_subtotal: "",
    order_shipping_fee: "",
    order_discount_amount: "",
    order_total_amount: "",
  });


  const [isSavingOrder, setIsSavingOrder] = useState(false);

  // ======================================================
  // SUCCESS TOAST
  // ======================================================

  const [toast, setToast] = useState<ToastData | null>(null);
  const toastId = useRef(0);
  const notify = useCallback((type: ToastType, message: string) => {
    setToast({ id: ++toastId.current, type, message });
  }, []);
  const dismissToast = useCallback((id: number) => {
    setToast((current) => current?.id === id ? null : current);
  }, []);

  // ======================================================
  // LOADING AND ERROR
  // ======================================================

  const [loading, setLoading] = useState(true);

  const [statsLoading, setStatsLoading] = useState(true);

  const [error, setError] = useState("");

  const [statsError, setStatsError] = useState("");

  const [refreshKey, setRefreshKey] = useState(0);


  // ======================================================
  // LOAD BRANCH LIST (ALL STATUSES)
  // ======================================================

  useEffect(() => {
    let cancelled = false;

    async function loadBranches() {
      setBranchesLoading(true);
      setBranchError("");

      try {
        const branchMap = new Map<string, BranchReference>();
        let page = 1;
        let totalPages = 1;

        do {
          const response = await adminBranchService.getBranchList(
            undefined, undefined, page, 100,
          );
          if (cancelled) return;

          if (
            response?.success !== true ||
            !Array.isArray(response.data) ||
            !Number.isSafeInteger(response.pagination?.totalPages) ||
            response.pagination.totalPages < 0 ||
            response.pagination.page !== page
          ) {
            throw new Error("Dữ liệu danh sách chi nhánh không hợp lệ.");
          }

          for (const branch of response.data) {
            const id = normalizeBranchId(branch?.branch_id);
            if (!id || typeof branch?.branch_name !== "string") continue;
            branchMap.set(id, {
              branch_id: id,
              branch_name: branch.branch_name.trim() || `Chi nhánh #${id}`,
            });
          }

          totalPages = response.pagination.totalPages;
          page += 1;
        } while (page <= totalPages);

        if (!cancelled) setBranches(Array.from(branchMap.values()));
      } catch (err: unknown) {
        if (!cancelled) {
          setBranches([]);
          setBranchError(extractErrorMessage(err, "Không thể tải danh sách chi nhánh."));
        }
      } finally {
        if (!cancelled) setBranchesLoading(false);
      }
    }

    void loadBranches();
    return () => { cancelled = true; };
  }, [branchRefreshKey]);

  // Giữ cả ID của đơn hàng cũ nếu chi nhánh không còn trong Branch Service.
  const branchById = useMemo(() => {
    const map = new Map<string, string>();
    for (const branch of branches) {
      map.set(branch.branch_id, branch.branch_name);
    }
    map.set("10", "Kho tổng");
    for (const order of [...statsOrders, ...orders]) {
      const id = normalizeBranchId(order.order_branch_id);
      if (id && !map.has(id)) map.set(id, `Chi nhánh #${id}`);
    }
    if (branchFilter !== "ALL" && !map.has(branchFilter)) {
      map.set(branchFilter, `Chi nhánh #${branchFilter}`);
    }
    return map;
  }, [branches, statsOrders, orders, branchFilter]);

  const branchOptions = useMemo(
    () => Array.from(branchById.entries()).sort(([a], [b]) => Number(a) - Number(b)),
    [branchById],
  );

  function getBranchName(value: unknown): string {
    const id = normalizeBranchId(value);
    return id ? branchById.get(id) ?? `Chi nhánh #${id}` : "Chưa xác định";
  }

  function getBranchLabel(value: unknown): string {
    const id = normalizeBranchId(value);
    return id ? `${getBranchName(id)} (ID: ${id})` : "Chưa xác định";
  }

  // ======================================================
  // LOAD STATISTICS
  // ======================================================

  useEffect(() => {
    let cancelled = false;

    async function loadStatistics() {
      setStatsLoading(true);
      setStatsError("");

      try {
        const response = await adminOrderService.getOrderList();

        const result = normalizeOrderData(response);

        if (!cancelled) {
          setStatsOrders(result.orders);
        }
      } catch (err: unknown) {
        if (!cancelled) {
          const message = extractErrorMessage(err, "Không thể tải dữ liệu thống kê đơn hàng.");
          setStatsError(message);
          notify("error", message);

          console.error("Get order statistics error:", err);
        }
      } finally {
        if (!cancelled) {
          setStatsLoading(false);
        }
      }
    }

    void loadStatistics();

    return () => {
      cancelled = true;
    };
  }, [refreshKey, notify]);

  // ======================================================
  // SEARCH AND FILTER
  // ======================================================

  useEffect(() => {
    let cancelled = false;

    setLoading(true);
    setError("");

    const timer = setTimeout(async () => {

      try {
        const response = await adminOrderService.getOrderList(
          keyword.trim() || undefined,

          processingStatusFilter !== "ALL"
            ? processingStatusFilter
            : undefined,

          paymentStatusFilter !== "ALL"
            ? paymentStatusFilter
            : undefined,

          branchFilter !== "ALL" ? Number(branchFilter) : undefined,
        );

        const result = normalizeOrderData(response);

        if (!cancelled) {
          setOrders(result.orders);
          setCurrentPage(1);
        }
      } catch (err: unknown) {
        if (!cancelled) {
          setOrders([]);

          const message = extractErrorMessage(err, "Không thể tải danh sách đơn hàng.");
          setError(message);
          notify("error", message);

          console.error("Get order list error:", err);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    keyword,
    processingStatusFilter,
    paymentStatusFilter,
    branchFilter,
    refreshKey,
    notify,
  ]);

  // ======================================================
  // CLOSE MODAL WITH ESCAPE
  // ======================================================

  useEffect(() => {
    if (
      !selectedOrder &&
      !showUpdateStatusModal &&
      !showEditOrderModal
    ) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;

      if (showEditOrderModal) {
        if (!isSavingOrder) {
          handleCloseEditOrder();
        }
      } else if (showUpdateStatusModal) {
        if (!isUpdating) {
          handleCloseUpdateStatus();
        }
      } else {
        setSelectedOrder(null);
      }
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [
    selectedOrder,
    showUpdateStatusModal,
    isUpdating,
    showEditOrderModal,
    isSavingOrder,
  ]);

  // ======================================================
  // PAGINATION
  // ======================================================

  const totalPages = Math.max(
    1,
    Math.ceil(orders.length / PAGE_SIZE),
  );

  const safePage = Math.min(currentPage, totalPages);

  const paginatedOrders = orders.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  );

  // ======================================================
  // STATISTICS
  // ======================================================

  // Thống kê theo chi nhánh đã chọn, không phụ thuộc từ khóa/trạng thái.
  const scopedStatsOrders = branchFilter === "ALL"
    ? statsOrders
    : statsOrders.filter((order) => normalizeBranchId(order.order_branch_id) === branchFilter);

  const totalOrderCount = scopedStatsOrders.length;

  const pendingOrderCount = scopedStatsOrders.filter(
    (order) =>
      order.order_processing_status?.order_processing_status_code ===
      "PENDING",
  ).length;

  const shippingOrderCount = scopedStatsOrders.filter(
    (order) =>
      order.order_processing_status?.order_processing_status_code ===
      "SHIPPING",
  ).length;

  const completedOrderCount = scopedStatsOrders.filter((order) =>
    ["DELIVERED", "COMPLETED"].includes(
      order.order_processing_status?.order_processing_status_code ?? "",
    ),
  ).length;

  // ======================================================
  // ACTIONS
  // ======================================================

  const resetFilters = useCallback(() => {
    setKeyword("");
    setProcessingStatusFilter("ALL");
    setPaymentStatusFilter("ALL");
    setBranchFilter("ALL");
    setCurrentPage(1);
  }, []);

  function retryLoad() {
    setRefreshKey((key) => key + 1);
  }

  // Mở modal chi tiết

  function handleOpenDetail(order: Order) {
    setSelectedOrder(order);
  }

  // ======================================================
  // UPDATE ORDER STATUS ACTIONS
  // ======================================================

  function handleOpenUpdateStatus(order: Order) {
    setUpdatingOrder(order);

    setSelectedProcessingStatus(
      order.order_processing_status
        ?.order_processing_status_code ?? "",
    );


    setShowUpdateStatusModal(true);
  }

  function handleCloseUpdateStatus() {
    if (isUpdating) return;

    setShowUpdateStatusModal(false);
    setUpdatingOrder(null);
    setSelectedProcessingStatus("");

  }

  // ======================================================
  // SUBMIT UPDATE ORDER STATUS
  // ======================================================

  async function handleUpdateStatusSubmit(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();


    if (!updatingOrder) {
      notify("error", "Không tìm thấy thông tin đơn hàng.");
      return;
    }

    if (!selectedProcessingStatus) {
      notify("error", "Vui lòng chọn trạng thái đơn hàng.");
      return;
    }

    const currentStatus =
      updatingOrder.order_processing_status
        ?.order_processing_status_code ?? "";

    if (selectedProcessingStatus === currentStatus) {
      notify("error",
        "Trạng thái mới phải khác trạng thái hiện tại.",
      );
      return;
    }

    try {
      setIsUpdating(true);

      // Gọi API cập nhật trạng thái đơn hàng

      const response =
        await adminOrderService.updateOrderProcessingStatus(
          updatingOrder.order_id,
          selectedProcessingStatus,
        );

      // Lấy thông tin đơn hàng sau khi cập nhật

      const updatedOrder = response?.data as Order | undefined;

      // Cập nhật dữ liệu trực tiếp nếu backend trả về đơn hàng

      if (
        updatedOrder &&
        updatedOrder.order_id === updatingOrder.order_id
      ) {
        setOrders((currentOrders) =>
          currentOrders.map((order) =>
            order.order_id === updatedOrder.order_id
              ? { ...updatedOrder, order_branch_id: updatedOrder.order_branch_id === undefined ? order.order_branch_id : updatedOrder.order_branch_id }
              : order,
          ),
        );

        setStatsOrders((currentOrders) =>
          currentOrders.map((order) =>
            order.order_id === updatedOrder.order_id
              ? { ...updatedOrder, order_branch_id: updatedOrder.order_branch_id === undefined ? order.order_branch_id : updatedOrder.order_branch_id }
              : order,
          ),
        );

        setSelectedOrder((currentOrder) =>
          currentOrder?.order_id === updatedOrder.order_id
            ? { ...updatedOrder, order_branch_id: updatedOrder.order_branch_id === undefined ? currentOrder.order_branch_id : updatedOrder.order_branch_id }
            : currentOrder,
        );
      }

      // Đóng modal cập nhật

      setShowUpdateStatusModal(false);
      setUpdatingOrder(null);
      setSelectedProcessingStatus("");


      // Thông báo thành công

      notify("success",
        response?.message ||
          "Cập nhật trạng thái đơn hàng thành công!",
      );

      // Tải lại danh sách và thống kê từ backend

      setRefreshKey((prev) => prev + 1);

    } catch (err: unknown) {
      console.error("Update order processing status error:", err);

      notify("error",
        extractErrorMessage(
          err,
          "Không thể cập nhật trạng thái đơn hàng. Vui lòng thử lại.",
        ),
      );
    } finally {
      setIsUpdating(false);
    }
  }

  // ======================================================
  // EDIT ORDER ACTIONS
  // ======================================================

  function handleOpenEditOrder(order: Order) {
    setEditingOrder(order);

    setEditOrderForm({
      order_recipient_name: order.order_recipient_name ?? "",
      order_recipient_phone: order.order_recipient_phone ?? "",
      order_address_line: order.order_address_line ?? "",
      order_ward: order.order_ward ?? "",
      order_province: order.order_province ?? "",
      order_order_delivery_method_id: String(
        order.order_order_delivery_method_id ?? "",
      ),
      order_order_payment_method_id: String(
        order.order_order_payment_method_id ?? "",
      ),
      order_coupon_id:
        order.order_coupon_id === null
          ? ""
          : String(order.order_coupon_id),
      order_coupon_name: order.order_coupon_name ?? "",
      order_coupon_discount_amount:
        order.order_coupon_discount_amount === null
          ? ""
          : String(order.order_coupon_discount_amount),
      order_subtotal: String(order.order_subtotal ?? ""),
      order_shipping_fee: String(order.order_shipping_fee ?? ""),
      order_discount_amount: String(order.order_discount_amount ?? ""),
      order_total_amount: String(order.order_total_amount ?? ""),
    });

    setShowEditOrderModal(true);
  }

  function handleCloseEditOrder() {
    if (isSavingOrder) return;

    setShowEditOrderModal(false);
    setEditingOrder(null);

  }

  function handleEditOrderFieldChange(
    field: keyof EditOrderForm,
    value: string,
  ) {
    setEditOrderForm((current) => ({
      ...current,
      [field]: value,
    }));

  }

  // ======================================================
  // SUBMIT EDIT ORDER
  // ======================================================

  async function handleEditOrderSubmit(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();


    if (!editingOrder) {
      notify("error", "Không tìm thấy thông tin đơn hàng.");
      return;
    }

    const requiredTextFields = [
      editOrderForm.order_recipient_name,
      editOrderForm.order_recipient_phone,
      editOrderForm.order_address_line,
      editOrderForm.order_ward,
      editOrderForm.order_province,
    ];

    if (requiredTextFields.some((value) => !value.trim())) {
      notify("error", "Vui lòng nhập đầy đủ thông tin người nhận và địa chỉ.");
      return;
    }

    const numericFields = [
      { label: "Phương thức giao hàng", value: editOrderForm.order_order_delivery_method_id },
      { label: "Phương thức thanh toán", value: editOrderForm.order_order_payment_method_id },
      { label: "Tổng tiền sản phẩm", value: editOrderForm.order_subtotal },
      { label: "Phí vận chuyển", value: editOrderForm.order_shipping_fee },
      { label: "Tổng giảm giá", value: editOrderForm.order_discount_amount },
      { label: "Tổng thanh toán", value: editOrderForm.order_total_amount },
    ];

    for (const field of numericFields) {
      if (field.value.trim() === "" || !Number.isFinite(Number(field.value))) {
        notify("error", `${field.label} không hợp lệ.`);
        return;
      }
    }

    const amountFields = [
      { label: "Tổng tiền sản phẩm", value: editOrderForm.order_subtotal },
      { label: "Phí vận chuyển", value: editOrderForm.order_shipping_fee },
      { label: "Tổng giảm giá", value: editOrderForm.order_discount_amount },
      { label: "Tổng thanh toán", value: editOrderForm.order_total_amount },
    ];

    for (const field of amountFields) {
      if (Number(field.value) < 0) {
        notify("error", `${field.label} không được nhỏ hơn 0.`);
        return;
      }
    }

    const couponId = editOrderForm.order_coupon_id.trim();
    const couponDiscount = editOrderForm.order_coupon_discount_amount.trim();

    if (couponId && (!Number.isInteger(Number(couponId)) || Number(couponId) <= 0)) {
      notify("error", "Coupon ID phải là số nguyên dương.");
      return;
    }

    if (
      couponDiscount &&
      (!Number.isFinite(Number(couponDiscount)) || Number(couponDiscount) < 0)
    ) {
      notify("error", "Số tiền giảm từ coupon không hợp lệ.");
      return;
    }

    const payload = {
      order_recipient_name: editOrderForm.order_recipient_name.trim(),
      order_recipient_phone: editOrderForm.order_recipient_phone.trim(),
      order_address_line: editOrderForm.order_address_line.trim(),
      order_ward: editOrderForm.order_ward.trim(),
      order_province: editOrderForm.order_province.trim(),

      order_order_delivery_method_id: Number(
        editOrderForm.order_order_delivery_method_id,
      ),
      order_order_payment_method_id: Number(
        editOrderForm.order_order_payment_method_id,
      ),

      order_coupon_id: couponId ? Number(couponId) : null,
      order_coupon_name: editOrderForm.order_coupon_name.trim() || null,
      order_coupon_discount_amount: couponDiscount
        ? Number(couponDiscount)
        : null,

      order_subtotal: Number(editOrderForm.order_subtotal),
      order_shipping_fee: Number(editOrderForm.order_shipping_fee),
      order_discount_amount: Number(editOrderForm.order_discount_amount),
      order_total_amount: Number(editOrderForm.order_total_amount),
    };

    try {
      setIsSavingOrder(true);

      const response = await adminOrderService.updateOrder(
        editingOrder.order_id,
        payload,
      );

      const updatedOrder = response?.data as Order | undefined;

      if (updatedOrder && updatedOrder.order_id === editingOrder.order_id) {
        setOrders((currentOrders) =>
          currentOrders.map((order) =>
            order.order_id === updatedOrder.order_id
              ? { ...updatedOrder, order_branch_id: updatedOrder.order_branch_id === undefined ? order.order_branch_id : updatedOrder.order_branch_id }
              : order,
          ),
        );

        setStatsOrders((currentOrders) =>
          currentOrders.map((order) =>
            order.order_id === updatedOrder.order_id
              ? { ...updatedOrder, order_branch_id: updatedOrder.order_branch_id === undefined ? order.order_branch_id : updatedOrder.order_branch_id }
              : order,
          ),
        );

        setSelectedOrder((currentOrder) =>
          currentOrder?.order_id === updatedOrder.order_id
            ? { ...updatedOrder, order_branch_id: updatedOrder.order_branch_id === undefined ? currentOrder.order_branch_id : updatedOrder.order_branch_id }
            : currentOrder,
        );
      }

      setShowEditOrderModal(false);
      setEditingOrder(null);


      notify("success",
        response?.message || "Cập nhật thông tin đơn hàng thành công!",
      );

      setRefreshKey((prev) => prev + 1);
    } catch (err: unknown) {
      console.error("Update order error:", err);

      notify("error",
        extractErrorMessage(
          err,
          "Không thể cập nhật thông tin đơn hàng. Vui lòng thử lại.",
        ),
      );
    } finally {
      setIsSavingOrder(false);
    }
  }

  // ======================================================
  // RENDER
  // ======================================================

  return (
    <>
      {/* ================================================== */}
      {/* SUCCESS TOAST */}
      {/* ================================================== */}

      <style>{`
        @keyframes order-page-in { from { opacity: 0; transform: translateY(7px); } to { opacity: 1; transform: none; } }
        @keyframes order-dialog-in { from { opacity: 0; transform: translateY(8px) scale(.98); } to { opacity: 1; transform: none; } }
        @keyframes order-toast-countdown { from { stroke-dashoffset: 0; } to { stroke-dashoffset: 100; } }
        @keyframes order-toast-in { from { opacity: 0; transform: translateX(12px); } to { opacity: 1; transform: none; } }
        @media (prefers-reduced-motion: no-preference) {
          .order-page-enter { animation: order-page-in .3s ease-out both; }
          .order-dialog-enter { animation: order-dialog-in .2s ease-out both; }
          .order-toast-enter { animation: order-toast-in .2s ease-out both; }
        }
      `}</style>
      {toast && <OrderToast key={toast.id} data={toast} onClose={dismissToast} />}

      <div className="min-h-full space-y-6 order-page-enter">

        {/* ================================================== */}
        {/* PAGE HEADER */}
        {/* ================================================== */}

        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">

          <div>
            <div className="flex items-center gap-2 text-sm text-slate-500">
              <span>Quản trị hệ thống</span>

              <ChevronRight size={14} />

              <span className="font-medium text-blue-600">
                Quản lý đơn hàng
              </span>
            </div>

            <h1 className="mt-3 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
              Quản lý đơn hàng
            </h1>

            <p className="mt-1 text-sm text-slate-500">
              Theo dõi đơn hàng toàn chuỗi, chi nhánh xử lý, thanh toán và quá trình giao nhận.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              resetFilters();
              retryLoad();
              setBranchRefreshKey((key) => key + 1);
              notify("info", "Đã đặt lại bộ lọc.");
            }}
            className="group inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 shadow-sm transition-all hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 active:scale-[0.98]"
          >
            <RefreshCw size={16} className="transition-transform duration-500 motion-safe:group-hover:rotate-180" />
            Đặt lại bộ lọc
          </button>

        </div>

        {/* ================================================== */}
        {/* STATISTICS */}
        {/* ================================================== */}

        <div className="flex items-center gap-2 text-sm font-medium text-slate-600">
          <Store size={17} className="shrink-0 text-blue-600" />
          <span>Phạm vi thống kê: {branchFilter === "ALL" ? "Toàn chuỗi" : getBranchLabel(branchFilter)}</span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">

          <StatCard
            title="Tổng đơn hàng"
            value={totalOrderCount}
            description={branchFilter === "ALL" ? "Tổng số đơn hàng toàn chuỗi" : getBranchLabel(branchFilter)}
            icon={<ShoppingBag size={23} />}
            color="blue"
            loading={statsLoading}
          />

          <StatCard
            title="Chờ xác nhận"
            value={pendingOrderCount}
            description="Đơn hàng đang chờ xác nhận"
            icon={<Clock3 size={23} />}
            color="amber"
            loading={statsLoading}
          />

          <StatCard
            title="Đang giao hàng"
            value={shippingOrderCount}
            description="Đơn hàng có trạng thái SHIPPING"
            icon={<Truck size={23} />}
            color="cyan"
            loading={statsLoading}
          />

          <StatCard
            title="Đã giao / hoàn thành"
            value={completedOrderCount}
            description="Đơn hàng đã giao hoặc hoàn thành"
            icon={<CheckCircle2 size={23} />}
            color="emerald"
            loading={statsLoading}
          />

        </div>

        {/* ================================================== */}
        {/* STATISTICS ERROR */}
        {/* ================================================== */}

        {statsError && (
          <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4">

            <AlertCircle
              size={20}
              className="mt-0.5 shrink-0 text-amber-600"
            />

            <div className="flex-1">
              <p className="text-sm font-medium text-amber-800">
                Không thể cập nhật thống kê
              </p>

              <p className="mt-1 text-sm text-amber-700">
                {statsError}
              </p>
            </div>

            <button
              type="button"
              onClick={retryLoad}
              className="text-sm font-semibold text-amber-800 hover:underline"
            >
              Thử lại
            </button>

          </div>
        )}

        {/* ================================================== */}
        {/* ORDER LIST */}
        {/* ================================================== */}

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">

          {/* SEARCH AND FILTER */}

          <div className="border-b border-slate-200 bg-gradient-to-r from-white to-slate-50 p-5">

            <div className="flex flex-col gap-5">

              <div>
                <h2 className="text-base font-bold text-slate-800">
                  Danh sách đơn hàng
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  Tìm kiếm, lọc và quản lý thông tin đơn hàng.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,1.5fr)_repeat(3,minmax(0,1fr))]">

                {/* SEARCH */}

                <div className="group relative sm:col-span-2 xl:col-span-1">

                  <Search
                    size={18}
                    className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 transition-colors group-focus-within:text-blue-600"
                  />

                  <input
                    value={keyword}
                    onChange={(event) =>
                      setKeyword(event.target.value)
                    }
                    placeholder="Mã đơn, người nhận, SĐT, SKU..."
                    aria-label="Tìm kiếm đơn hàng"
                    className={`${INPUT_CLASS} pl-11 pr-11`}
                  />
                  {keyword && <button type="button" aria-label="Xóa từ khóa" onClick={() => setKeyword("")} className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-200 hover:text-slate-700"><X size={16} /></button>}
                </div>

                {/* BRANCH FILTER */}

                <select
                  aria-label="Lọc theo chi nhánh"
                  value={branchFilter}
                  onChange={(event) => {
                    setBranchFilter(event.target.value);
                    setCurrentPage(1);
                  }}
                  className={INPUT_CLASS}
                >
                  <option value="ALL">Tất cả chi nhánh</option>
                  {branchOptions.map(([id, name]) => (
                    <option key={id} value={id}>
                      {name} 
                    </option>
                  ))}
                </select>

                {/* PROCESSING STATUS */}

                <select
                  aria-label="Lọc theo trạng thái đơn hàng"
                  value={processingStatusFilter}
                  onChange={(event) =>
                    setProcessingStatusFilter(event.target.value)
                  }
                  className={INPUT_CLASS}
                >
                  <option value="ALL">
                    Tất cả trạng thái đơn hàng
                  </option>

                  {PROCESSING_STATUS_OPTIONS.map((status) => (
                    <option
                      key={status.code}
                      value={status.code}
                    >
                      {status.label}
                    </option>
                  ))}
                </select>

                {/* PAYMENT STATUS */}

                <select
                  aria-label="Lọc theo trạng thái thanh toán"
                  value={paymentStatusFilter}
                  onChange={(event) =>
                    setPaymentStatusFilter(event.target.value)
                  }
                  className={INPUT_CLASS}
                >
                  <option value="ALL">
                    Tất cả thanh toán
                  </option>

                  <option value="PENDING">
                    Chưa thanh toán
                  </option>

                  <option value="PAID">
                    Đã thanh toán
                  </option>

                  <option value="FAILED">
                    Thanh toán thất bại
                  </option>

                  <option value="REFUNDED">
                    Đã hoàn tiền
                  </option>
                </select>

              </div>

              {branchesLoading ? (
                <p role="status" className="flex items-center gap-2 text-xs text-slate-500">
                  <LoaderCircle size={14} className="animate-spin" />
                  Đang tải danh sách chi nhánh...
                </p>
              ) : branchError ? (
                <div role="alert" className="flex flex-wrap items-center gap-2 text-xs text-amber-700">
                  <AlertCircle size={15} />
                  <span>{branchError} Vẫn có thể xem và lọc theo ID từ đơn hàng đã tải.</span>
                  <button
                    type="button"
                    onClick={() => setBranchRefreshKey((key) => key + 1)}
                    className="font-semibold underline hover:text-amber-900"
                  >
                    Thử lại
                  </button>
                </div>
              ) : null}
            </div>
          </div>

          {/* ================================================== */}
          {/* ORDER TABLE */}
          {/* ================================================== */}

          <div className="max-h-[65vh] overflow-auto overscroll-contain [scrollbar-color:#cbd5e1_transparent]">

            <table className="w-full min-w-[1380px] table-fixed border-separate border-spacing-0 text-left">
              <colgroup>
                <col className="w-[18%]" />
                <col className="w-[15%]" />
                <col className="w-[15%]" />
                <col className="w-[13%]" />
                <col className="w-[13%]" />
                <col className="w-[13%]" />
                <col className="w-[13%]" />
              </colgroup>

              <thead className="sticky top-0 z-10 bg-blue-50">
                <tr>
                  <TableHeading icon={<Hash size={16} />}>Mã đơn hàng</TableHeading>
                  <TableHeading icon={<Store size={16} />}>Chi nhánh</TableHeading>
                  <TableHeading icon={<UserRound size={16} />}>Người nhận</TableHeading>
                  <TableHeading icon={<WalletCards size={16} />}>Tổng thanh toán</TableHeading>
                  <TableHeading icon={<ClipboardList size={16} />}>Trạng thái đơn</TableHeading>
                  <TableHeading icon={<CreditCard size={16} />}>Thanh toán</TableHeading>
                  <TableHeading icon={<Settings2 size={16} />} center>Thao tác</TableHeading>
                </tr>
              </thead>

              <tbody className="[&>tr>td]:border-b [&>tr>td]:border-slate-100 [&>tr:last-child>td]:border-b-0">

                {loading ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-16 text-center">

                      <LoaderCircle
                        className="mx-auto animate-spin text-blue-600"
                        size={28}
                      />

                      <p className="mt-3 text-sm text-slate-500">
                        Đang tải danh sách đơn hàng...
                      </p>

                    </td>
                  </tr>
                ) : error ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-16 text-center">

                      <AlertCircle
                        size={26}
                        className="mx-auto text-rose-500"
                      />

                      <p className="mt-3 font-semibold text-rose-600">
                        {error}
                      </p>

                      <button
                        type="button"
                        onClick={retryLoad}
                        className="mt-3 text-sm font-semibold text-blue-600 hover:underline"
                      >
                        Thử tải lại
                      </button>

                    </td>
                  </tr>
                ) : paginatedOrders.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-16 text-center">

                      <Search
                        size={26}
                        className="mx-auto text-slate-400"
                      />

                      <p className="mt-3 font-semibold text-slate-700">
                        Không tìm thấy đơn hàng
                      </p>

                      <p className="mt-1 text-sm text-slate-500">
                        Thử thay đổi từ khóa hoặc điều kiện lọc.
                      </p>

                    </td>
                  </tr>
                ) : (
                  paginatedOrders.map((order) => {

                    const processingStatus =
                      order.order_processing_status
                        ?.order_processing_status_code ?? "";

                    const paymentStatus =
                      order.order_payment_status
                        ?.order_payment_status_code ?? "";

                    return (
                      <tr
                        key={order.order_id}
                        className="group bg-white transition-colors duration-200 even:bg-slate-50/60 hover:bg-blue-50/80 focus-within:bg-blue-50/80"
                      >

                        {/* ORDER CODE */}

                        <td className="px-4 py-4 align-middle">

                          <p className="text-sm font-semibold text-slate-800">
                            {order.order_code}
                          </p>

                          <p className="mt-1 text-xs text-slate-400">
                            ID: {order.order_id}
                          </p>

                          <p className="mt-1 text-xs text-slate-400">
                            {formatDateTime(order.order_created_at)}
                          </p>

                        </td>

                        {/* BRANCH */}

                        <td className="px-4 py-4 align-middle">
                          <div className="flex items-start gap-2">
                            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-blue-50 text-blue-600">
                              <Store size={16} />
                            </span>
                            <div className="min-w-0">
                              <p className="break-words text-sm font-semibold text-slate-800">
                                {getBranchName(order.order_branch_id)}
                              </p>
                              <p className="mt-1 text-xs text-slate-500">
                                ID: {normalizeBranchId(order.order_branch_id) ?? "—"}
                              </p>
                            </div>
                          </div>
                        </td>

                        {/* RECIPIENT */}

                        <td className="px-4 py-4 align-middle">

                          <p className="max-w-[180px] truncate text-sm font-semibold text-slate-800">
                            {order.order_recipient_name}
                          </p>

                          <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                            <Phone size={12} />

                            {order.order_recipient_phone}
                          </p>

                          <p className="mt-1 text-xs text-slate-400">
                            Khách hàng ID: {order.order_user_id}
                          </p>

                        </td>

                        {/* TOTAL AMOUNT */}

                        <td className="px-4 py-4 align-middle">

                          <p className="text-sm font-bold text-slate-800">
                            {formatCurrency(order.order_total_amount)}
                          </p>

                          <p className="mt-1 text-xs text-slate-400">
                            {order.order_item?.length ?? 0} loại sản phẩm
                          </p>

                        </td>

                        {/* PROCESSING STATUS */}

                        <td className="px-4 py-4 align-middle">

                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${getOrderStatusStyle(processingStatus)}`}
                          >

                            <span
                              className={`h-1.5 w-1.5 rounded-full ${getOrderStatusDot(processingStatus)}`}
                            />

                            {getOrderStatusLabel(
                              processingStatus,
                              order.order_processing_status
                                ?.order_processing_status_name,
                            )}

                          </span>

                        </td>

                        {/* PAYMENT STATUS */}

                        <td className="px-4 py-4 align-middle">

                          <span
                            className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${getPaymentStatusStyle(paymentStatus)}`}
                          >
                            {getPaymentStatusLabel(
                              paymentStatus,
                              order.order_payment_status
                                ?.order_payment_status_name,
                            )}
                          </span>

                          <p className="mt-1 text-xs text-slate-400">
                            {order.order_payment_method
                              ?.payment_method_name ?? "—"}
                          </p>

                        </td>

                        {/* ACTIONS */}

                        <td className="px-4 py-4 align-middle">

                          <div className="flex items-center justify-center gap-1.5">

                            {/* VIEW DETAIL */}

                            <button
                              type="button"
                              title="Xem chi tiết đơn hàng"
                              aria-label={`Xem chi tiết ${order.order_code}`}
                              onClick={() => handleOpenDetail(order)}
                              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-blue-100 bg-blue-50/70 text-blue-600 transition-all hover:border-blue-300 hover:bg-blue-100 motion-safe:hover:-translate-y-0.5 active:scale-95"
                            >
                              <Eye size={18} />
                            </button>

                            {/* EDIT ORDER INFORMATION */}

                            <button
                              type="button"
                              title="Chỉnh sửa thông tin đơn hàng"
                              aria-label={`Chỉnh sửa thông tin ${order.order_code}`}
                              onClick={() => handleOpenEditOrder(order)}
                              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-emerald-100 bg-emerald-50/70 text-emerald-600 transition-all hover:border-emerald-300 hover:bg-emerald-100 motion-safe:hover:-translate-y-0.5 active:scale-95"
                            >
                              <FilePenLine size={17} />
                            </button>

                            {/* UPDATE STATUS */}

                            <button
                              type="button"
                              title="Cập nhật trạng thái đơn hàng"
                              aria-label={`Cập nhật trạng thái ${order.order_code}`}
                              onClick={() =>
                                handleOpenUpdateStatus(order)
                              }
                              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-amber-100 bg-amber-50/70 text-amber-600 transition-all hover:border-amber-300 hover:bg-amber-100 motion-safe:hover:-translate-y-0.5 active:scale-95"
                            >
                              <Pencil size={17} />
                            </button>

                          </div>

                        </td>

                      </tr>
                    );
                  })
                )}

              </tbody>
            </table>

          </div>

          {/* ================================================== */}
          {/* PAGINATION */}
          {/* ================================================== */}

          <div className="flex flex-col justify-between gap-3 border-t border-slate-100 px-5 py-4 sm:flex-row sm:items-center">

            <p className="text-sm text-slate-500">

              Hiển thị{" "}

              <span className="font-semibold text-slate-700">

                {orders.length === 0
                  ? 0
                  : (safePage - 1) * PAGE_SIZE + 1}

                {" - "}

                {Math.min(
                  safePage * PAGE_SIZE,
                  orders.length,
                )}

              </span>

              {" "}trên{" "}

              <span className="font-semibold text-slate-700">
                {orders.length}
              </span>

              {" "}đơn hàng

            </p>

            <div className="flex items-center gap-2">

              <button
                type="button"
                disabled={safePage <= 1 || loading}
                onClick={() =>
                  setCurrentPage((page) => page - 1)
                }
                className="grid h-9 w-9 place-items-center rounded-lg border border-slate-200 text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronLeft size={17} />
              </button>

              <span className="min-w-20 text-center text-sm font-medium text-slate-600">
                Trang {safePage} / {totalPages}
              </span>

              <button
                type="button"
                disabled={safePage >= totalPages || loading}
                onClick={() =>
                  setCurrentPage((page) => page + 1)
                }
                className="grid h-9 w-9 place-items-center rounded-lg border border-slate-200 text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronRight size={17} />
              </button>

            </div>
          </div>

        </section>
      </div>

      {/* ================================================== */}
      {/* ORDER DETAIL MODAL */}
      {/* ================================================== */}

      {selectedOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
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
            className="order-dialog-enter w-full max-w-4xl max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl border border-white/70 bg-white shadow-2xl"
          >

            {/* MODAL HEADER */}

            <div className="flex items-start justify-between border-b border-slate-200 bg-gradient-to-r from-white to-blue-50/60 px-6 py-5">

              <div>

                <div className="flex flex-wrap items-center gap-2">

                  <h2
                    id="order-detail-title"
                    className="text-lg font-bold text-slate-800"
                  >
                    Chi tiết đơn hàng
                  </h2>

                  <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">
                    {selectedOrder.order_code}
                  </span>

                </div>

                <p className="mt-1 text-sm text-slate-500">
                  Thông tin đơn hàng, sản phẩm và thanh toán.
                </p>

              </div>

              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                aria-label="Đóng cửa sổ"
                className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              >
                <X size={20} />
              </button>

            </div>

            {/* MODAL CONTENT */}

            <div className="max-h-[70vh] space-y-6 overflow-y-auto p-6">

              {/* ORDER OVERVIEW */}

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">

                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">

                  <div>

                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                      Mã đơn hàng
                    </p>

                    <h3 className="mt-1 text-lg font-bold text-slate-800">
                      {selectedOrder.order_code}
                    </h3>

                    <p className="mt-1 text-xs text-slate-400">
                      Order ID: {selectedOrder.order_id}
                    </p>

                  </div>

                  <div className="flex flex-col items-start gap-2 sm:items-end">

                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ${getOrderStatusStyle(
                        selectedOrder.order_processing_status
                          ?.order_processing_status_code ?? "",
                      )}`}
                    >

                      <span
                        className={`h-1.5 w-1.5 rounded-full ${getOrderStatusDot(
                          selectedOrder.order_processing_status
                            ?.order_processing_status_code ?? "",
                        )}`}
                      />

                      {getOrderStatusLabel(
                        selectedOrder.order_processing_status
                          ?.order_processing_status_code ?? "",
                        selectedOrder.order_processing_status
                          ?.order_processing_status_name,
                      )}

                    </span>

                    <span
                      className={`rounded-full px-3 py-1.5 text-xs font-semibold ${getPaymentStatusStyle(
                        selectedOrder.order_payment_status
                          ?.order_payment_status_code ?? "",
                      )}`}
                    >
                      {getPaymentStatusLabel(
                        selectedOrder.order_payment_status
                          ?.order_payment_status_code ?? "",
                        selectedOrder.order_payment_status
                          ?.order_payment_status_name,
                      )}
                    </span>

                  </div>

                </div>
              </div>

              {/* RECIPIENT INFORMATION */}

              <section>

                <h3 className="mb-4 flex items-center gap-2 border-b border-slate-100 pb-2 text-sm font-bold text-slate-700">
                  <UserRound size={18} className="text-blue-600" />
                  Thông tin người nhận
                </h3>

                <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2">

                  <DetailRow
                    icon={<UserRound size={18} />}
                    label="Tên người nhận"
                    value={selectedOrder.order_recipient_name}
                  />

                  <DetailRow
                    icon={<Phone size={18} />}
                    label="Số điện thoại"
                    value={selectedOrder.order_recipient_phone}
                  />

                  <DetailRow
                    icon={<MapPin size={18} />}
                    label="Địa chỉ nhận hàng"
                    value={getFullAddress(selectedOrder)}
                  />

                  <DetailRow
                    icon={<Hash size={18} />}
                    label="ID tài khoản khách hàng"
                    value={String(selectedOrder.order_user_id)}
                  />

                </div>
              </section>

              {/* ORDER INFORMATION */}

              <section>

                <h3 className="mb-4 flex items-center gap-2 border-b border-slate-100 pb-2 text-sm font-bold text-slate-700">
                  <ClipboardList size={18} className="text-blue-600" />
                  Thông tin đơn hàng
                </h3>

                <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2">

                  <DetailRow
                    icon={<Hash size={18} />}
                    label="Mã đơn hàng"
                    value={selectedOrder.order_code}
                  />

                  <DetailRow
                    icon={<Hash size={18} />}
                    label="Order ID"
                    value={String(selectedOrder.order_id)}
                  />

                  <DetailRow
                    icon={<Store size={18} />}
                    label="Chi nhánh xử lý"
                    value={getBranchName(selectedOrder.order_branch_id)}
                  />

                  <DetailRow
                    icon={<Hash size={18} />}
                    label="Mã chi nhánh (Branch ID)"
                    value={normalizeBranchId(selectedOrder.order_branch_id) ?? "—"}
                  />

                  <DetailRow
                    icon={<Truck size={18} />}
                    label="Phương thức giao hàng"
                    value={getDeliveryMethodLabel(
                      selectedOrder.order_delivery_method
                        ?.delivery_method_code ?? "",
                      selectedOrder.order_delivery_method
                        ?.delivery_method_name,
                    )}
                  />

                  <DetailRow
                    icon={<Store size={18} />}
                    label="Mã phương thức giao hàng"
                    value={
                      selectedOrder.order_delivery_method
                        ?.delivery_method_code ?? "—"
                    }
                  />

                  <DetailRow
                    icon={<CreditCard size={18} />}
                    label="Phương thức thanh toán"
                    value={getPaymentMethodLabel(
                      selectedOrder.order_payment_method
                        ?.payment_method_code ?? "",
                      selectedOrder.order_payment_method
                        ?.payment_method_name,
                    )}
                  />

                  <DetailRow
                    icon={<WalletCards size={18} />}
                    label="Mã phương thức thanh toán"
                    value={
                      selectedOrder.order_payment_method
                        ?.payment_method_code ?? "—"
                    }
                  />

                  <DetailRow
                    icon={<CalendarDays size={18} />}
                    label="Ngày tạo đơn hàng"
                    value={formatDateTime(
                      selectedOrder.order_created_at,
                    )}
                  />

                  <DetailRow
                    icon={<CalendarDays size={18} />}
                    label="Cập nhật lần cuối"
                    value={formatDateTime(
                      selectedOrder.order_updated_at,
                    )}
                  />

                </div>
              </section>

              {/* PRODUCT LIST */}

              <section>

                <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-2">

                  <h3 className="flex items-center gap-2 text-sm font-bold text-slate-700">
                    <Package size={18} className="text-blue-600" />
                    Danh sách sản phẩm
                  </h3>

                  <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">
                    {selectedOrder.order_item?.length ?? 0} sản phẩm
                  </span>

                </div>

                {!selectedOrder.order_item ||
                selectedOrder.order_item.length === 0 ? (

                  <div className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center">

                    <Package
                      size={24}
                      className="mx-auto text-slate-300"
                    />

                    <p className="mt-2 text-sm font-medium text-slate-600">
                      Đơn hàng chưa có sản phẩm
                    </p>

                  </div>

                ) : (

                  <div className="space-y-3">

                    {selectedOrder.order_item.map((item, index) => (

                      <div
                        key={item.order_item_id}
                        className="rounded-xl border border-slate-200 bg-white p-4"
                      >

                        <div className="flex flex-col gap-4 sm:flex-row">

                          {/* PRODUCT IMAGE */}

                          <div className="grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-xl border border-slate-100 bg-slate-50">

                            {item.order_item_product_image ? (
                              <img
                                src={`/product/${item.order_item_product_image}`}
                                alt={item.order_item_product_name}
                                className="h-full w-full object-contain"
                              />
                            ) : (
                              <ImageIcon
                                size={30}
                                className="text-slate-300"
                              />
                            )}

                          </div>

                          {/* PRODUCT INFORMATION */}

                          <div className="min-w-0 flex-1">

                            <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">

                              <div className="min-w-0">

                                <p className="text-xs font-semibold text-slate-400">
                                  Sản phẩm #{index + 1}
                                </p>

                                <h4 className="mt-1 break-words text-sm font-bold text-slate-800">
                                  {item.order_item_product_name}
                                </h4>

                                <p className="mt-1 text-xs text-slate-500">
                                  SKU: {item.order_item_sku}
                                </p>

                                {item.order_item_serial_number && (
                                  <p className="mt-1 break-all text-xs text-slate-500">
                                    Serial Number: {item.order_item_serial_number}
                                  </p>
                                )}

                              </div>

                              <p className="shrink-0 text-sm font-bold text-slate-800">
                                {formatCurrency(item.order_item_subtotal)}
                              </p>

                            </div>

                            <div className="mt-3 grid grid-cols-1 gap-3 border-t border-slate-100 pt-3 sm:grid-cols-3">

                              <div>
                                <p className="text-xs text-slate-400">
                                  Đơn giá
                                </p>

                                <p className="mt-1 text-sm font-medium text-slate-700">
                                  {formatCurrency(
                                    item.order_item_unit_price,
                                  )}
                                </p>
                              </div>

                              <div>
                                <p className="text-xs text-slate-400">
                                  Số lượng
                                </p>

                                <p className="mt-1 text-sm font-medium text-slate-700">
                                  {item.order_item_quantity}
                                </p>
                              </div>

                              <div>
                                <p className="text-xs text-slate-400">
                                  Thành tiền
                                </p>

                                <p className="mt-1 text-sm font-semibold text-slate-800">
                                  {formatCurrency(
                                    item.order_item_subtotal,
                                  )}
                                </p>
                              </div>

                            </div>

                            {/* DIRECT PROMOTION */}

                            {item.order_item_promotion_name && (
                              <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-emerald-50 p-3">

                                <Tag
                                  size={16}
                                  className="shrink-0 text-emerald-600"
                                />

                                <div className="min-w-0 flex-1">
                                  <p className="text-xs font-semibold text-emerald-700">
                                    {item.order_item_promotion_name}
                                  </p>
                                </div>

                                {item.order_item_direct_discount_amount !== null && (
                                  <p className="text-xs font-semibold text-emerald-700">
                                    -{formatCurrency(
                                      item.order_item_direct_discount_amount,
                                    )}
                                  </p>
                                )}

                              </div>
                            )}

                          </div>

                        </div>

                      </div>

                    ))}

                  </div>

                )}

              </section>

              {/* PAYMENT INFORMATION */}

              <section>

                <h3 className="mb-4 flex items-center gap-2 border-b border-slate-100 pb-2 text-sm font-bold text-slate-700">
                  <ReceiptText size={18} className="text-blue-600" />
                  Chi tiết thanh toán
                </h3>

                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">

                  <div className="space-y-3">

                    {/* SUBTOTAL */}

                    <div className="flex items-center justify-between gap-3">

                      <p className="text-sm text-slate-500">
                        Tổng tiền sản phẩm
                      </p>

                      <p className="text-sm font-medium text-slate-700">
                        {formatCurrency(
                          selectedOrder.order_subtotal,
                        )}
                      </p>

                    </div>

                    {/* SHIPPING FEE */}

                    <div className="flex items-center justify-between gap-3">

                      <p className="text-sm text-slate-500">
                        Phí vận chuyển
                      </p>

                      <p className="text-sm font-medium text-slate-700">
                        {formatCurrency(
                          selectedOrder.order_shipping_fee,
                        )}
                      </p>

                    </div>

                    {/* TOTAL DISCOUNT */}

                    <div className="flex items-center justify-between gap-3">

                      <p className="text-sm text-slate-500">
                        Tổng giảm giá
                      </p>

                      <p className="text-sm font-semibold text-emerald-600">
                        -{formatCurrency(
                          selectedOrder.order_discount_amount,
                        )}
                      </p>

                    </div>

                    {/* COUPON */}

                    <div className="flex items-center justify-between gap-3">

                      <p className="text-sm text-slate-500">
                        Coupon áp dụng
                      </p>

                      <p className="text-right text-sm font-medium text-slate-700">
                        {selectedOrder.order_coupon_name || "Không áp dụng"}
                      </p>

                    </div>

                    {/* COUPON DISCOUNT */}

                    {selectedOrder.order_coupon_discount_amount !== null && (
                      <div className="flex items-center justify-between gap-3">

                        <p className="text-sm text-slate-500">
                          Giảm giá Coupon
                        </p>

                        <p className="text-sm font-semibold text-emerald-600">
                          -{formatCurrency(
                            selectedOrder.order_coupon_discount_amount,
                          )}
                        </p>

                      </div>
                    )}

                    {/* TOTAL */}

                    <div className="border-t border-dashed border-slate-300 pt-3">

                      <div className="flex items-center justify-between gap-3">

                        <p className="text-sm font-bold text-slate-700">
                          Tổng thanh toán
                        </p>

                        <p className="text-xl font-bold text-blue-600">
                          {formatCurrency(
                            selectedOrder.order_total_amount,
                          )}
                        </p>

                      </div>

                    </div>

                  </div>

                </div>
              </section>

            </div>

            {/* MODAL FOOTER */}

            <div className="flex justify-end border-t border-slate-100 bg-slate-50 px-6 py-4">

              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700"
              >
                Đóng
              </button>

            </div>

          </section>
        </div>
      )}

      {/* ================================================== */}
      {/* UPDATE ORDER PROCESSING STATUS MODAL */}
      {/* ================================================== */}

      {showUpdateStatusModal && updatingOrder && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (
              event.target === event.currentTarget &&
              !isUpdating
            ) {
              handleCloseUpdateStatus();
            }
          }}
        >

          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="update-order-status-title"
            className="order-dialog-enter w-full max-w-xl max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl border border-white/70 bg-white shadow-2xl"
          >

            {/* MODAL HEADER */}

            <div className="flex items-start justify-between border-b border-slate-200 bg-gradient-to-r from-white to-blue-50/60 px-6 py-5">

              <div>

                <div className="mb-2 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                  <RefreshCw size={20} />
                </div>

                <h2
                  id="update-order-status-title"
                  className="text-lg font-bold text-slate-800"
                >
                  Cập nhật trạng thái đơn hàng
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  Thay đổi trạng thái xử lý của đơn hàng.
                </p>

              </div>

              <button
                type="button"
                onClick={handleCloseUpdateStatus}
                disabled={isUpdating}
                aria-label="Đóng cửa sổ"
                className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <X size={20} />
              </button>

            </div>

            <form onSubmit={handleUpdateStatusSubmit} onInvalidCapture={(event) => {
              event.preventDefault();
              const field = event.target as HTMLInputElement | HTMLSelectElement;
              const firstInvalid = event.currentTarget.querySelector("input:invalid, select:invalid, textarea:invalid");
              if (field !== firstInvalid) return;
              const label = field.labels?.[0]?.textContent?.replace(/\s*\*\s*$/, "").trim() || "thông tin đơn hàng";
              field.focus();
              notify("error", `Vui lòng kiểm tra ${label.toLowerCase()}. ${field.validationMessage}`);
            }}>

              <div className="space-y-5 p-6">

                {/* ORDER SUMMARY */}

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">

                  <p className="mb-3 text-xs font-bold uppercase tracking-wide text-slate-500">
                    Thông tin đơn hàng
                  </p>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">

                    <div>

                      <p className="text-xs text-slate-400">
                        Mã đơn hàng
                      </p>

                      <p className="mt-1 break-all text-sm font-semibold text-slate-800">
                        {updatingOrder.order_code}
                      </p>

                    </div>

                    <div>
                      <p className="text-xs text-slate-400">Chi nhánh xử lý</p>
                      <p className="mt-1 break-words text-sm font-semibold text-slate-800">
                        {getBranchLabel(updatingOrder.order_branch_id)}
                      </p>
                    </div>

                    <div>

                      <p className="text-xs text-slate-400">
                        Người nhận
                      </p>

                      <p className="mt-1 text-sm font-semibold text-slate-800">
                        {updatingOrder.order_recipient_name}
                      </p>

                    </div>

                    <div>

                      <p className="text-xs text-slate-400">
                        Tổng thanh toán
                      </p>

                      <p className="mt-1 text-sm font-semibold text-slate-800">
                        {formatCurrency(
                          updatingOrder.order_total_amount,
                        )}
                      </p>

                    </div>

                    <div>

                      <p className="text-xs text-slate-400">
                        Trạng thái hiện tại
                      </p>

                      <span
                        className={`mt-1 inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${getOrderStatusStyle(
                          updatingOrder.order_processing_status
                            ?.order_processing_status_code ?? "",
                        )}`}
                      >
                        {getOrderStatusLabel(
                          updatingOrder.order_processing_status
                            ?.order_processing_status_code ?? "",
                          updatingOrder.order_processing_status
                            ?.order_processing_status_name,
                        )}
                      </span>

                    </div>

                  </div>

                </div>

                {/* NEW STATUS */}

                <div className="group">
                      <label
                    htmlFor="order-processing-status"
                    className="mb-2 block text-sm font-semibold text-slate-700 transition-colors group-focus-within:text-blue-600"
                  >
                    Trạng thái mới{" "}
                    <span className="text-rose-500">*</span>
                  </label>

                  <select
                    id="order-processing-status"
                    value={selectedProcessingStatus}
                    onChange={(event) => {
                      setSelectedProcessingStatus(event.target.value);

                    }}
                    disabled={isUpdating}
                    className={INPUT_CLASS}
                  >

                    <option value="" disabled>
                      -- Chọn trạng thái đơn hàng --
                    </option>

                    {PROCESSING_STATUS_OPTIONS.map((status) => (

                      <option
                        key={status.code}
                        value={status.code}
                      >
                        {status.label}
                      </option>

                    ))}

                  </select>

                  <p className="mt-2 text-xs text-slate-400">
                    Chọn trạng thái xử lý mới cho đơn hàng.
                  </p>

                </div>

                {/* NEW STATUS PREVIEW */}

                {selectedProcessingStatus && (
                  <div className="rounded-xl border border-blue-100 bg-blue-50/60 p-4">

                    <p className="mb-2 text-xs font-semibold text-blue-700">
                      Trạng thái sau khi cập nhật
                    </p>

                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ${getOrderStatusStyle(
                        selectedProcessingStatus,
                      )}`}
                    >

                      <span
                        className={`h-1.5 w-1.5 rounded-full ${getOrderStatusDot(
                          selectedProcessingStatus,
                        )}`}
                      />

                      {getOrderStatusLabel(selectedProcessingStatus)}

                    </span>

                  </div>
                )}

                {/* BUSINESS WARNING */}

                {(selectedProcessingStatus === "CANCELLED" ||
                  selectedProcessingStatus === "FAILED") && (
                  <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3">

                    <CircleAlert
                      size={18}
                      className="mt-0.5 shrink-0 text-amber-600"
                    />

                    <p className="text-xs leading-5 text-amber-800">
                      Bạn đang chọn trạng thái{" "}
                      <strong>
                        {getOrderStatusLabel(selectedProcessingStatus)}
                      </strong>
                      . Hãy kiểm tra kỹ đơn hàng trước khi xác nhận.
                    </p>

                  </div>
                )}

                

              </div>

              {/* MODAL FOOTER */}

              <div className="flex flex-col-reverse gap-2 border-t border-slate-100 bg-slate-50 px-6 py-4 sm:flex-row sm:justify-end">

                <button
                  type="button"
                  onClick={handleCloseUpdateStatus}
                  disabled={isUpdating}
                  className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Hủy
                </button>

                <button
                  type="submit"
                  disabled={
                    isUpdating ||
                    !selectedProcessingStatus ||
                    selectedProcessingStatus ===
                      updatingOrder.order_processing_status
                        ?.order_processing_status_code
                  }
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                >

                  {isUpdating ? (
                    <>
                      <LoaderCircle
                        size={16}
                        className="animate-spin"
                      />
                      Đang cập nhật...
                    </>
                  ) : (
                    <>
                      <Save size={16} />
                      Cập nhật trạng thái
                    </>
                  )}

                </button>

              </div>

            </form>

          </section>
        </div>
      )}

      {/* ================================================== */}
      {/* EDIT ORDER INFORMATION MODAL */}
      {/* ================================================== */}

      {showEditOrderModal && editingOrder && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (
              event.target === event.currentTarget &&
              !isSavingOrder
            ) {
              handleCloseEditOrder();
            }
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-order-title"
            className="order-dialog-enter w-full max-w-3xl max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl border border-white/70 bg-white shadow-2xl"
          >
            {/* MODAL HEADER */}

            <div className="flex items-start justify-between border-b border-slate-200 bg-gradient-to-r from-white to-blue-50/60 px-6 py-5">
              <div>
                <div className="mb-2 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                  <FilePenLine size={20} />
                </div>

                <h2
                  id="edit-order-title"
                  className="text-lg font-bold text-slate-800"
                >
                  Chỉnh sửa thông tin đơn hàng
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  Cập nhật thông tin người nhận, giao hàng và giá trị đơn hàng.
                </p>
              </div>

              <button
                type="button"
                onClick={handleCloseEditOrder}
                disabled={isSavingOrder}
                aria-label="Đóng cửa sổ"
                className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleEditOrderSubmit} onInvalidCapture={(event) => {
              event.preventDefault();
              const field = event.target as HTMLInputElement | HTMLSelectElement;
              const firstInvalid = event.currentTarget.querySelector("input:invalid, select:invalid, textarea:invalid");
              if (field !== firstInvalid) return;
              const label = field.labels?.[0]?.textContent?.replace(/\s*\*\s*$/, "").trim() || "thông tin đơn hàng";
              field.focus();
              notify("error", `Vui lòng kiểm tra ${label.toLowerCase()}. ${field.validationMessage}`);
            }}>
              <div className="max-h-[65vh] space-y-6 overflow-y-auto p-6">
                {/* ORDER SUMMARY */}

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <p className="mb-3 text-xs font-bold uppercase tracking-wide text-slate-500">
                    Thông tin định danh đơn hàng
                  </p>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <p className="text-xs text-slate-400">Mã đơn hàng</p>
                      <p className="mt-1 break-all text-sm font-semibold text-slate-800">
                        {editingOrder.order_code}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-slate-400">Order ID</p>
                      <p className="mt-1 text-sm font-semibold text-slate-800">
                        {editingOrder.order_id}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-slate-400">Customer ID</p>
                      <p className="mt-1 text-sm font-semibold text-slate-800">
                        {editingOrder.order_user_id}
                      </p>
                    </div>

                    <div className="sm:col-span-3">
                      <p className="text-xs text-slate-400">Chi nhánh xử lý</p>
                      <p className="mt-1 break-words text-sm font-semibold text-slate-800">
                        {getBranchLabel(editingOrder.order_branch_id)}
                      </p>
                    </div>
                  </div>
                </div>

                {/* RECIPIENT INFORMATION */}

                <section>
                  <h3 className="mb-4 flex items-center gap-2 border-b border-slate-100 pb-2 text-sm font-bold text-slate-700">
                    <UserRound size={18} className="text-blue-600" />
                    Thông tin người nhận
                  </h3>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="group">
                      <label htmlFor="edit-recipient-name" className="mb-2 block text-sm font-semibold text-slate-700 transition-colors group-focus-within:text-blue-600">
                        Tên người nhận <span className="text-rose-500">*</span>
                      </label>
                      <input
                        id="edit-recipient-name"
                        value={editOrderForm.order_recipient_name}
                        onChange={(event) => handleEditOrderFieldChange("order_recipient_name", event.target.value)}
                        required
                        maxLength={150}
                        disabled={isSavingOrder}
                        className={INPUT_CLASS}
                      />
                    </div>

                    <div className="group">
                      <label htmlFor="edit-recipient-phone" className="mb-2 block text-sm font-semibold text-slate-700 transition-colors group-focus-within:text-blue-600">
                        Số điện thoại <span className="text-rose-500">*</span>
                      </label>
                      <input
                        id="edit-recipient-phone"
                        type="tel"
                        value={editOrderForm.order_recipient_phone}
                        onChange={(event) => handleEditOrderFieldChange("order_recipient_phone", event.target.value)}
                        required
                        maxLength={20}
                        disabled={isSavingOrder}
                        className={INPUT_CLASS}
                      />
                    </div>

                    <div className="group sm:col-span-2">
                      <label htmlFor="edit-address-line" className="mb-2 block text-sm font-semibold text-slate-700 transition-colors group-focus-within:text-blue-600">
                        Địa chỉ <span className="text-rose-500">*</span>
                      </label>
                      <input
                        id="edit-address-line"
                        value={editOrderForm.order_address_line}
                        onChange={(event) => handleEditOrderFieldChange("order_address_line", event.target.value)}
                        required
                        maxLength={255}
                        disabled={isSavingOrder}
                        className={INPUT_CLASS}
                      />
                    </div>

                    <div className="group">
                      <label htmlFor="edit-ward" className="mb-2 block text-sm font-semibold text-slate-700 transition-colors group-focus-within:text-blue-600">
                        Phường / xã <span className="text-rose-500">*</span>
                      </label>
                      <input
                        id="edit-ward"
                        value={editOrderForm.order_ward}
                        onChange={(event) => handleEditOrderFieldChange("order_ward", event.target.value)}
                        required
                        maxLength={150}
                        disabled={isSavingOrder}
                        className={INPUT_CLASS}
                      />
                    </div>

                    <div className="group">
                      <label htmlFor="edit-province" className="mb-2 block text-sm font-semibold text-slate-700 transition-colors group-focus-within:text-blue-600">
                        Tỉnh / thành phố <span className="text-rose-500">*</span>
                      </label>
                      <input
                        id="edit-province"
                        value={editOrderForm.order_province}
                        onChange={(event) => handleEditOrderFieldChange("order_province", event.target.value)}
                        required
                        maxLength={150}
                        disabled={isSavingOrder}
                        className={INPUT_CLASS}
                      />
                    </div>
                  </div>
                </section>

                {/* DELIVERY AND PAYMENT */}

                <section>
                  <h3 className="mb-4 flex items-center gap-2 border-b border-slate-100 pb-2 text-sm font-bold text-slate-700">
                    <Truck size={18} className="text-blue-600" />
                    Giao hàng và thanh toán
                  </h3>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="group">
                      <label htmlFor="edit-delivery-method" className="mb-2 block text-sm font-semibold text-slate-700 transition-colors group-focus-within:text-blue-600">
                        Phương thức giao hàng <span className="text-rose-500">*</span>
                      </label>
                      <select
                        id="edit-delivery-method"
                        value={editOrderForm.order_order_delivery_method_id}
                        onChange={(event) => handleEditOrderFieldChange("order_order_delivery_method_id", event.target.value)}
                        disabled={isSavingOrder}
                        className={INPUT_CLASS}
                      >
                        <option value="1">Giao hàng tận nơi</option>
                        <option value="2">Nhận tại cửa hàng</option>
                      </select>
                    </div>

                    <div className="group">
                      <label htmlFor="edit-payment-method" className="mb-2 block text-sm font-semibold text-slate-700 transition-colors group-focus-within:text-blue-600">
                        Phương thức thanh toán <span className="text-rose-500">*</span>
                      </label>
                      <select
                        id="edit-payment-method"
                        value={editOrderForm.order_order_payment_method_id}
                        onChange={(event) => handleEditOrderFieldChange("order_order_payment_method_id", event.target.value)}
                        disabled={isSavingOrder}
                        className={INPUT_CLASS}
                      >
                        <option value="1">Thanh toán khi nhận hàng (COD)</option>
                        <option value="2">Thanh toán qua MOMO</option>
                        <option value="3">Thanh toán qua VNPAY</option>
                      </select>
                    </div>
                  </div>

                  {editingOrder.order_payment_status?.order_payment_status_code === "PAID" ||
                  editingOrder.order_payment_status?.order_payment_status_code === "REFUNDED" ? (
                    <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-800">
                      Đơn hàng đã thanh toán hoặc hoàn tiền. Backend sẽ từ chối thay đổi phương thức thanh toán nếu phương thức mới khác phương thức hiện tại.
                    </p>
                  ) : null}
                </section>

                {/* COUPON INFORMATION */}

                <section>
                  <h3 className="mb-4 flex items-center gap-2 border-b border-slate-100 pb-2 text-sm font-bold text-slate-700">
                    <Tag size={18} className="text-blue-600" />
                    Thông tin Coupon
                  </h3>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="group">
                      <label htmlFor="edit-coupon-id" className="mb-2 block text-sm font-semibold text-slate-700 transition-colors group-focus-within:text-blue-600">
                        Coupon ID
                      </label>
                      <input
                        id="edit-coupon-id"
                        type="number"
                        min="1"
                        step="1"
                        value={editOrderForm.order_coupon_id}
                        onChange={(event) => handleEditOrderFieldChange("order_coupon_id", event.target.value)}
                        placeholder="Để trống nếu không áp dụng"
                        disabled={isSavingOrder}
                        className={INPUT_CLASS}
                      />
                    </div>

                    <div className="group">
                      <label htmlFor="edit-coupon-name" className="mb-2 block text-sm font-semibold text-slate-700 transition-colors group-focus-within:text-blue-600">
                        Tên Coupon
                      </label>
                      <input
                        id="edit-coupon-name"
                        value={editOrderForm.order_coupon_name}
                        onChange={(event) => handleEditOrderFieldChange("order_coupon_name", event.target.value)}
                        placeholder="Tên coupon"
                        disabled={isSavingOrder}
                        className={INPUT_CLASS}
                      />
                    </div>

                    <div className="group sm:col-span-2">
                      <label htmlFor="edit-coupon-discount" className="mb-2 block text-sm font-semibold text-slate-700 transition-colors group-focus-within:text-blue-600">
                        Số tiền giảm từ Coupon (₫)
                      </label>
                      <input
                        id="edit-coupon-discount"
                        type="number"
                        min="0"
                        step="0.01"
                        value={editOrderForm.order_coupon_discount_amount}
                        onChange={(event) => handleEditOrderFieldChange("order_coupon_discount_amount", event.target.value)}
                        placeholder="Để trống nếu không áp dụng"
                        disabled={isSavingOrder}
                        className={INPUT_CLASS}
                      />
                    </div>
                  </div>
                </section>

                {/* ORDER AMOUNTS */}

                <section>
                  <h3 className="mb-4 flex items-center gap-2 border-b border-slate-100 pb-2 text-sm font-bold text-slate-700">
                    <ReceiptText size={18} className="text-blue-600" />
                    Giá trị đơn hàng
                  </h3>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="group">
                      <label htmlFor="edit-subtotal" className="mb-2 block text-sm font-semibold text-slate-700 transition-colors group-focus-within:text-blue-600">
                        Tổng tiền sản phẩm (₫) <span className="text-rose-500">*</span>
                      </label>
                      <input
                        id="edit-subtotal"
                        type="number"
                        min="0"
                        step="0.01"
                        required
                        value={editOrderForm.order_subtotal}
                        onChange={(event) => handleEditOrderFieldChange("order_subtotal", event.target.value)}
                        disabled={isSavingOrder}
                        className={INPUT_CLASS}
                      />
                    </div>

                    <div className="group">
                      <label htmlFor="edit-shipping-fee" className="mb-2 block text-sm font-semibold text-slate-700 transition-colors group-focus-within:text-blue-600">
                        Phí vận chuyển (₫) <span className="text-rose-500">*</span>
                      </label>
                      <input
                        id="edit-shipping-fee"
                        type="number"
                        min="0"
                        step="0.01"
                        required
                        value={editOrderForm.order_shipping_fee}
                        onChange={(event) => handleEditOrderFieldChange("order_shipping_fee", event.target.value)}
                        disabled={isSavingOrder}
                        className={INPUT_CLASS}
                      />
                    </div>

                    <div className="group">
                      <label htmlFor="edit-discount-amount" className="mb-2 block text-sm font-semibold text-slate-700 transition-colors group-focus-within:text-blue-600">
                        Tổng giảm giá (₫) <span className="text-rose-500">*</span>
                      </label>
                      <input
                        id="edit-discount-amount"
                        type="number"
                        min="0"
                        step="0.01"
                        required
                        value={editOrderForm.order_discount_amount}
                        onChange={(event) => handleEditOrderFieldChange("order_discount_amount", event.target.value)}
                        disabled={isSavingOrder}
                        className={INPUT_CLASS}
                      />
                    </div>

                    <div className="group">
                      <label htmlFor="edit-total-amount" className="mb-2 block text-sm font-semibold text-slate-700 transition-colors group-focus-within:text-blue-600">
                        Tổng thanh toán (₫) <span className="text-rose-500">*</span>
                      </label>
                      <input
                        id="edit-total-amount"
                        type="number"
                        min="0"
                        step="0.01"
                        required
                        value={editOrderForm.order_total_amount}
                        onChange={(event) => handleEditOrderFieldChange("order_total_amount", event.target.value)}
                        disabled={isSavingOrder}
                        className={INPUT_CLASS}
                      />
                    </div>
                  </div>
                </section>

                

                
              </div>

              {/* MODAL FOOTER */}

              <div className="flex flex-col-reverse gap-2 border-t border-slate-100 bg-slate-50 px-6 py-4 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={handleCloseEditOrder}
                  disabled={isSavingOrder}
                  className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Hủy
                </button>

                <button
                  type="submit"
                  disabled={isSavingOrder}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isSavingOrder ? (
                    <>
                      <LoaderCircle size={16} className="animate-spin" />
                      Đang lưu...
                    </>
                  ) : (
                    <>
                      <Save size={16} />
                      Lưu thay đổi
                    </>
                  )}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  );
}

// ======================================================
// DETAIL ROW COMPONENT
// ======================================================

function DetailRow({
  icon,
  label,
  value,
}: {
  icon: ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-slate-100 bg-slate-50/60 p-3 transition-colors hover:border-blue-200 hover:bg-blue-50/50">

      <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white text-blue-600 shadow-sm">
        {icon}
      </div>

      <div className="min-w-0 flex-1">

        <p className="text-sm font-medium text-slate-500">
          {label}
        </p>

        <p className="mt-1 break-words text-sm font-semibold text-slate-800">
          {value || "—"}
        </p>

      </div>

    </div>
  );
}

// ======================================================
// STAT CARD COMPONENT
// ======================================================

function StatCard({
  title,
  value,
  description,
  icon,
  color,
  loading,
}: {
  title: string;
  value: number;
  description: string;
  icon: ReactNode;
  color: "blue" | "amber" | "cyan" | "emerald";
  loading: boolean;
}) {
  const styles = {
    blue: {
      icon: "bg-blue-50 text-blue-600",
      value: "text-slate-800",
    },

    amber: {
      icon: "bg-amber-50 text-amber-600",
      value: "text-amber-600",
    },

    cyan: {
      icon: "bg-cyan-50 text-cyan-600",
      value: "text-cyan-600",
    },

    emerald: {
      icon: "bg-emerald-50 text-emerald-600",
      value: "text-emerald-600",
    },
  };

  return (
    <div className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-all duration-200 hover:border-blue-200 hover:shadow-md motion-safe:hover:-translate-y-0.5">

      <div className="flex items-center justify-between gap-3">

        <div>

          <p className="text-sm font-medium text-slate-500">
            {title}
          </p>

          {loading ? (
            <LoaderCircle
              size={24}
              className="mt-3 animate-spin text-slate-400"
            />
          ) : (
            <p className={`mt-2 text-3xl font-bold ${styles[color].value}`}>
              {value.toLocaleString("vi-VN")}
            </p>
          )}

        </div>

        <div
          className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl transition-transform duration-200 motion-safe:group-hover:scale-110 ${styles[color].icon}`}
        >
          {icon}
        </div>

      </div>

      <p className="mt-3 text-xs text-slate-400">
        {description}
      </p>

    </div>
  );
}


// Tiêu đề cột dùng chung, nền sáng đồng bộ Admin.
function TableHeading({ icon, children, center = false }: { icon: ReactNode; children: ReactNode; center?: boolean }) {
  return (
    <th scope="col" className={`border-b-2 border-b-blue-200 border-r border-r-blue-100 bg-blue-50 px-4 py-4 last:border-r-0 ${center ? "text-center" : "text-left"}`}>
      <div className={`flex items-center gap-2 whitespace-nowrap ${center ? "justify-center" : ""}`}>
        <span aria-hidden="true" className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-blue-200 bg-white text-blue-600">{icon}</span>
        <span className="text-[13px] font-semibold text-slate-700">{children}</span>
      </div>
    </th>
  );
}

const TOAST_STYLES = {
  success: { title: "Thành công", icon: CheckCircle2, iconClass: "bg-emerald-50 text-emerald-600", ring: "text-emerald-500" },
  error: { title: "Thất bại", icon: CircleAlert, iconClass: "bg-rose-50 text-rose-600", ring: "text-rose-500" },
  info: { title: "Thông báo", icon: Info, iconClass: "bg-blue-50 text-blue-600", ring: "text-blue-500" },
};

function OrderToast({ data, onClose }: { data: ToastData; onClose: (id: number) => void }) {
  useEffect(() => {
    const timer = window.setTimeout(() => onClose(data.id), TOAST_DURATION);
    return () => window.clearTimeout(timer);
  }, [data.id, onClose]);
  const style = TOAST_STYLES[data.type];
  const Icon = style.icon;
  return createPortal(
    <div className="pointer-events-none fixed right-3 top-4 z-[9999] w-[calc(100%_-_1.5rem)] max-w-[390px] sm:right-6 sm:top-6">
      <div role={data.type === "error" ? "alert" : "status"} aria-atomic="true" className="order-toast-enter pointer-events-auto flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xl shadow-slate-900/10">
        <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${style.iconClass}`}><Icon size={21} /></div>
        <div className="min-w-0 flex-1 py-0.5">
          <p className="text-sm font-semibold text-slate-900">{style.title}</p>
          <p className="mt-1 max-h-32 overflow-y-auto break-words text-sm leading-5 text-slate-600">{data.message}</p>
        </div>
        <button type="button" onClick={() => onClose(data.id)} aria-label="Đóng thông báo" title="Đóng thông báo" className="relative grid h-8 w-8 shrink-0 place-items-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-blue-500">
          <svg viewBox="0 0 32 32" aria-hidden="true" className={`pointer-events-none absolute inset-0 h-8 w-8 -rotate-90 ${style.ring}`}>
            <circle cx="16" cy="16" r="13" fill="none" stroke="currentColor" strokeWidth="2" opacity=".15" />
            <circle cx="16" cy="16" r="13" pathLength="100" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeDasharray="100 100" style={{ animation: `order-toast-countdown ${TOAST_DURATION}ms linear forwards` }} />
          </svg>
          <X size={15} />
        </button>
      </div>
    </div>, document.body,
  );
}

