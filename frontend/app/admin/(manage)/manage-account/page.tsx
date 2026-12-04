"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Check,
  CircleAlert,
  Info,
  ChevronDown,
  Search,
  Users,
  UserCheck,
  UserX,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
  Eye,
  RefreshCw,
  LoaderCircle,
  X,
  Mail,
  Phone,
  CalendarDays,
  Clock,
  UserRound,
  LockKeyhole,
  UnlockKeyhole,
  Power,
  Pencil,
  Settings2,
} from "lucide-react";
import { adminUserService } from "@/lib/axios/services/admin-services/user_service";
import axios from "axios";

interface UserAccount {
  user_id: string;
  user_name: string;
  user_email: string;
  user_phone: string;
  user_status: string;
  user_created_at: string;
  user_updated_at: string;
  roles: string[];
}

const PAGE_SIZE = 8;
const TOAST_DURATION = 5000;
type ToastType = "success" | "error" | "info";
type ToastData = { id: number; type: ToastType; message: string };

const inputClass = "h-12 w-full min-w-0 rounded-xl border border-slate-300 bg-slate-50/70 px-4 text-sm text-slate-800 shadow-sm outline-none transition-all duration-200 placeholder:text-slate-400 hover:border-blue-400 hover:bg-white focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-500/10 disabled:cursor-not-allowed disabled:opacity-60";

function getErrorMessage(err: unknown, fallback: string) {
  if (axios.isAxiosError(err)) {
    const message = err.response?.data?.message;
    return Array.isArray(message) ? message.join(", ") || fallback : typeof message === "string" && message ? message : fallback;
  }
  return "Đã xảy ra lỗi không xác định.";
}

function formatDate(date?: string) {
  if (!date) return "—";

  const parsedDate = new Date(date);

  if (Number.isNaN(parsedDate.getTime())) return "—";

  return parsedDate.toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getStatusStyle(status: string) {
  if (status === "ACTIVE") {
    return "bg-emerald-50 text-emerald-700";
  }

  return "bg-rose-50 text-rose-700";
}

function getRoleStyle(role: string) {
  switch (role) {
    case "ADMIN":
      return "bg-violet-50 text-violet-700";
    case "MANAGER":
      return "bg-blue-50 text-blue-700";
    case "EMPLOYEE":
      return "bg-amber-50 text-amber-700";
    default:
      return "bg-slate-100 text-slate-600";
  }
}

export default function ManageAccountPage() {
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [statsUsers, setStatsUsers] = useState<UserAccount[]>([]);

  const [keyword, setKeyword] = useState("");
  const [roleFilter, setRoleFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [currentPage, setCurrentPage] = useState(1);

  const [selectedUser, setSelectedUser] = useState<UserAccount | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [toast, setToast] = useState<ToastData | null>(null);
  const toastId = useRef(0);

  const notify = useCallback((type: ToastType, message: string) => {
    setToast({ id: ++toastId.current, type, message });
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToast((prev) => prev?.id === id ? null : prev);
  }, []);

  // Lấy dữ liệu tổng để thống kê
  useEffect(() => {
    let cancelled = false;

    adminUserService
      .getUserList()
      .then((data: UserAccount[]) => {
        if (!cancelled) {
          setStatsUsers(data);
        }
      })
      .catch((err: unknown) => {
        console.error("Get user statistics error:", err);
      });

    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  // Tìm kiếm và lọc bằng API backend
  useEffect(() => {
    let cancelled = false;

    const timer = setTimeout(async () => {
      setLoading(true);
      setError("");

      try {
        const params: {
          search?: string;
          role?: string;
          status?: string;
        } = {};

        if (keyword.trim()) params.search = keyword.trim();
        if (roleFilter !== "ALL") params.role = roleFilter;
        if (statusFilter !== "ALL") params.status = statusFilter;

        const data: UserAccount[] =
          await adminUserService.getUserList(params);

        if (!cancelled) {
          setUsers(data);
          setCurrentPage(1);
        }
      } catch (err: unknown) {
        if (!cancelled) {
          setUsers([]);

          const message = getErrorMessage(err, "Không thể tải danh sách tài khoản.");
          setError(message);
          notify("error", message);

          console.error("Get user list error:", err);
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
  }, [keyword, roleFilter, statusFilter, refreshKey, notify]);

  // Đóng modal bằng phím Escape
  useEffect(() => {
    if (!selectedUser) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setSelectedUser(null);
      }
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [selectedUser]);

  const totalPages = Math.max(1, Math.ceil(users.length / PAGE_SIZE));

  const safePage = Math.min(currentPage, totalPages);

  const paginatedUsers = users.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  );

  const activeCount = statsUsers.filter(
    (user) => user.user_status === "ACTIVE",
  ).length;

  const inactiveCount = statsUsers.length - activeCount;

  const resetFilters = useCallback(() => {
    setKeyword("");
    setRoleFilter("ALL");
    setStatusFilter("ALL");
    setCurrentPage(1);
  }, []);

  function retryLoad() {
    setRefreshKey((key) => key + 1);
  }

  // UPDATE USER STATUS
  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null);
  const [confirmUser, setConfirmUser] = useState<UserAccount | null>(null);

  async function handleToggleStatus(user: UserAccount) {
    if (updatingUserId !== null) return;
    const nextStatus = user.user_status === "ACTIVE" ? "BLOCKED" : "ACTIVE";

    setUpdatingUserId(user.user_id);

    try {
      await adminUserService.updateUserStatus({
        targetUserId: user.user_id,
        status: nextStatus,
      });

      if (selectedUser?.user_id === user.user_id) {
        setSelectedUser({ ...user, user_status: nextStatus });
      }

      setConfirmUser(null);
      setRefreshKey((key) => key + 1);
      notify("success", nextStatus === "BLOCKED" ? "Khóa tài khoản thành công." : user.user_status === "BLOCKED" ? "Mở khóa tài khoản thành công." : "Kích hoạt tài khoản thành công.");
    } catch (err: unknown) {
      notify("error", getErrorMessage(err, "Không thể cập nhật trạng thái tài khoản."));

      console.error("Update user status error:", err);
    } finally {
      setUpdatingUserId(null);
    }
  }

  // UPDATE USER ACCOUNT
  type EditAccountForm = {
    user_name: string;
    user_email: string;
    user_phone: string;
    roles: string[];
  };

  const [editingUser, setEditingUser] = useState<UserAccount | null>(null);
  const [editForm, setEditForm] = useState<EditAccountForm | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleUpdateAccount() {
    if (!editingUser || !editForm || saving || editForm.roles.length === 0) return;

    setSaving(true);

    try {
      await adminUserService.updateUser({
        targetUserId: editingUser.user_id,
        user_name: editForm.user_name.trim(),
        user_email: editForm.user_email.trim(),
        user_phone: editForm.user_phone.trim(),
        roles: editForm.roles,
      });

      // Cập nhật danh sách trên giao diện
      setUsers((prev) =>
        prev.map((user) =>
          user.user_id === editingUser.user_id
            ? {
                ...user,
                ...editForm,
                user_name: editForm.user_name.trim(),
                user_email: editForm.user_email.trim(),
                user_phone: editForm.user_phone.trim(),
              }
            : user,
        ),
      );

      setEditingUser(null);
      setEditForm(null);
      notify("success", "Cập nhật tài khoản thành công.");
    } catch (err: unknown) {
      notify("error", getErrorMessage(err, "Không thể cập nhật tài khoản."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <style>{`
        @keyframes account-page-in { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes account-dialog-in { from { opacity: 0; transform: translateY(8px) scale(.98); } to { opacity: 1; transform: translateY(0) scale(1); } }
        @keyframes account-toast-countdown { from { stroke-dashoffset: 0; } to { stroke-dashoffset: 100; } }
        @media (prefers-reduced-motion: no-preference) {
          .account-page-in { animation: account-page-in .35s ease-out both; }
          .account-dialog-in { animation: account-dialog-in .2s ease-out both; }
        }
      `}</style>
      {toast && <Toast key={toast.id} data={toast} onClose={dismissToast} />}
      <div className="min-h-full space-y-6 account-page-in">
        {/* Tiêu đề */}
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-2 text-sm text-slate-500">
              <span>Quản trị hệ thống</span>
              <ChevronRight size={14} />
              <span className="font-medium text-blue-600">
                Quản lý tài khoản
              </span>
            </div>

            <h1 className="mt-3 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
              Quản lý tài khoản
            </h1>

            <p className="mt-1 text-sm text-slate-500">
              Theo dõi và quản lý tài khoản người dùng trong hệ thống.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              resetFilters();
              retryLoad();
              notify("info", "Đã đặt lại bộ lọc.");
            }}
            className="group inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 shadow-sm transition-all hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 active:scale-[0.98]"
          >
            <RefreshCw size={16} className="transition-transform duration-500 group-hover:rotate-180 motion-reduce:transform-none" />
            Đặt lại bộ lọc
          </button>
        </div>

        {/* Thống kê */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <StatCard
            title="Tổng tài khoản"
            value={statsUsers.length}
            description="Tổng số tài khoản trong hệ thống"
            icon={<Users size={23} />}
            color="blue"
          />

          <StatCard
            title="Đang hoạt động"
            value={activeCount}
            description="Tài khoản có trạng thái ACTIVE"
            icon={<UserCheck size={23} />}
            color="emerald"
          />

          <StatCard
            title="Không hoạt động"
            value={inactiveCount}
            description="Tài khoản không có trạng thái ACTIVE"
            icon={<UserX size={23} />}
            color="rose"
          />
        </div>

        {/* Danh sách tài khoản */}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-200 bg-gradient-to-r from-white to-slate-50 p-5">
            <div className="flex flex-col gap-5">
              <div>
                <h2 className="text-base font-bold text-slate-800">
                  Danh sách tài khoản
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Tìm kiếm, lọc và theo dõi thông tin tài khoản.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
                <div className="group relative sm:col-span-2 xl:col-span-1">
                  <Search
                    size={18}
                    className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 transition-colors group-focus-within:text-blue-600"
                  />
                  <input
                    value={keyword}
                    onChange={(event) => setKeyword(event.target.value)}
                    placeholder="Tên, email hoặc số điện thoại..."
                    aria-label="Tìm kiếm tài khoản"
                    className={`${inputClass} pl-11 pr-10`}
                  />
                  {keyword && <button type="button" aria-label="Xóa từ khóa" onClick={() => setKeyword("")} className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-200 hover:text-slate-700"><X size={16} /></button>}
                </div>

                <div className="group relative">
                <ShieldCheck size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 transition-colors group-focus-within:text-blue-600" />
                <select
                  aria-label="Lọc theo vai trò"
                  value={roleFilter}
                  onChange={(event) => setRoleFilter(event.target.value)}
                  className={`${inputClass} appearance-none pl-11 pr-10`}
                >
                  <option value="ALL">Tất cả vai trò</option>
                  <option value="ADMIN">ADMIN</option>
                  <option value="MANAGER">MANAGER</option>
                  <option value="EMPLOYEE">EMPLOYEE</option>
                  <option value="CUSTOMER">CUSTOMER</option>
                </select>
                <ChevronDown size={16} className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-slate-500 group-focus-within:text-blue-600" />
                </div>

                <div className="group relative">
                <Power size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 transition-colors group-focus-within:text-blue-600" />
                <select
                  aria-label="Lọc theo trạng thái"
                  value={statusFilter}
                  onChange={(event) => setStatusFilter(event.target.value)}
                  className={`${inputClass} appearance-none pl-11 pr-10`}
                >
                  <option value="ALL">Tất cả trạng thái</option>
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="INACTIVE">INACTIVE</option>
                  {/* <option value="LOCKED">LOCKED</option> */}
                  <option value="BLOCKED">BLOCKED</option>
                </select>
                <ChevronDown size={16} className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-slate-500 group-focus-within:text-blue-600" />
                </div>
              </div>
            </div>
          </div>

          {/* Bảng */}
          <div className="overflow-x-auto overscroll-x-contain [scrollbar-color:#cbd5e1_transparent]">
            <table className="w-full min-w-[1160px] table-fixed border-separate border-spacing-0 text-left">
              <colgroup>
                <col className="w-[27%]" />
                <col className="w-[14%]" />
                <col className="w-[18%]" />
                <col className="w-[15%]" />
                <col className="w-[12%]" />
                <col className="w-[14%]" />
              </colgroup>
              <thead className="bg-blue-50 text-slate-700">
                <tr>
                  <TableHeading icon={<UserRound size={17} />}>Tài khoản</TableHeading>
                  <TableHeading icon={<Phone size={17} />}>Số điện thoại</TableHeading>
                  <TableHeading icon={<ShieldCheck size={17} />}>Vai trò</TableHeading>
                  <TableHeading icon={<CalendarDays size={17} />}>Ngày tạo</TableHeading>
                  <TableHeading icon={<Power size={17} />}>Trạng thái</TableHeading>
                  <TableHeading icon={<Settings2 size={17} />} center>Thao tác</TableHeading>
                </tr>
              </thead>

              <tbody className="[&>tr>td]:border-b [&>tr>td]:border-slate-100 [&>tr:last-child>td]:border-b-0">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-16 text-center">
                      <LoaderCircle
                        className="mx-auto animate-spin text-blue-600"
                        size={28}
                      />
                      <p className="mt-3 text-sm text-slate-500">
                        Đang tải danh sách tài khoản...
                      </p>
                    </td>
                  </tr>
                ) : error ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-16 text-center">
                      <p className="font-semibold text-rose-600">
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
                ) : paginatedUsers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-16 text-center">
                      <Search
                        size={24}
                        className="mx-auto text-slate-400"
                      />
                      <p className="mt-3 font-semibold text-slate-700">
                        Không tìm thấy tài khoản
                      </p>
                      <p className="mt-1 text-sm text-slate-500">
                        Thử thay đổi từ khóa hoặc điều kiện lọc.
                      </p>
                    </td>
                  </tr>
                ) : (
                  paginatedUsers.map((user) => (
                    <tr
                      key={user.user_id}
                      className="group bg-white transition-colors duration-200 even:bg-slate-50/60 hover:bg-blue-50/80"
                    >
                      <td className="px-4 py-4 align-middle first:pl-5">
                        <div className="flex items-center gap-3">
                          <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-blue-100 bg-blue-50 text-sm font-semibold text-blue-700 transition-colors group-hover:bg-blue-100">
                            {user.user_name?.charAt(0).toUpperCase() ?? "?"}
                          </div>

                          <div className="min-w-0">
                            <p className="break-words font-semibold text-slate-800">
                              {user.user_name}
                            </p>
                            <p className="mt-1 break-all text-sm text-slate-500">
                              {user.user_email}
                            </p>
                            <p className="mt-1 break-all text-xs text-slate-400">
                              ID: {user.user_id}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="break-words px-4 py-4 align-middle text-sm tabular-nums text-slate-600">
                        {user.user_phone}
                      </td>

                      <td className="px-4 py-4 align-middle first:pl-5">
                        <div className="flex flex-wrap gap-1.5">
                          {user.roles.map((role) => (
                            <span
                              key={role}
                              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold ${getRoleStyle(role)}`}
                            >
                              {role === "ADMIN" && (
                                <ShieldCheck size={13} />
                              )}
                              {role}
                            </span>
                          ))}
                        </div>
                      </td>

                      <td className="break-words px-4 py-4 align-middle text-sm tabular-nums text-slate-600">
                        {formatDate(user.user_created_at)}
                      </td>

                      <td className="px-3 py-4 align-middle">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${getStatusStyle(user.user_status)}`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              user.user_status === "ACTIVE"
                                ? "bg-emerald-500"
                                : "bg-rose-500"
                            }`}
                          />
                          {user.user_status}
                        </span>
                      </td>

                      <td className="px-3 py-4 text-center align-middle">
                        <div className="flex items-center justify-center gap-1.5">
                          {/* Xem chi tiết */}
                          <button
                            type="button"
                            title="Xem chi tiết"
                            aria-label={`Xem chi tiết ${user.user_name}`}
                            onClick={() => setSelectedUser(user)}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-blue-100 bg-blue-50/60 text-blue-600 transition-all hover:border-blue-200 hover:bg-blue-100 active:scale-95"
                          >
                            <Eye size={18} />
                          </button>

                          {/* Khóa / mở khóa / kích hoạt */}
                          <button
                            type="button"
                            title={
                              user.user_status === "ACTIVE"
                                ? "Khóa tài khoản"
                                : user.user_status === "BLOCKED"
                                  ? "Mở khóa tài khoản"
                                  : "Kích hoạt tài khoản"
                            }
                            aria-label={`Cập nhật trạng thái ${user.user_name}`}
                            disabled={updatingUserId !== null}
                            onClick={() => setConfirmUser(user)}
                            className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border transition-all active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 ${
                              user.user_status === "ACTIVE"
                                ? "border-rose-100 bg-rose-50/60 text-rose-600 hover:bg-rose-100"
                                : "border-emerald-100 bg-emerald-50/60 text-emerald-600 hover:bg-emerald-100"
                            }`}
                          >
                            {updatingUserId === user.user_id ? (
                              <LoaderCircle size={18} className="animate-spin" />
                            ) : user.user_status === "ACTIVE" ? (
                              <LockKeyhole size={18} />
                            ) : user.user_status === "BLOCKED" ? (
                              <UnlockKeyhole size={18} />
                            ) : (
                              <Power size={18} />
                            )}
                          </button>

                          {/* Chỉnh sửa tài khoản */}
                          <button
                            type="button"
                            title="Chỉnh sửa tài khoản"
                            aria-label={`Chỉnh sửa tài khoản ${user.user_name}`}
                            onClick={() => {
                              setEditingUser(user);
                              setEditForm({
                                user_name: user.user_name,
                                user_email: user.user_email,
                                user_phone: user.user_phone,
                                roles: [...user.roles],
                              });
                            }}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-amber-100 bg-amber-50/60 text-amber-600 transition-all hover:border-amber-200 hover:bg-amber-100 active:scale-95"
                          >
                            <Pencil size={18} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Phân trang */}
          <div className="flex flex-col justify-between gap-3 border-t border-slate-200 bg-slate-50/60 px-5 py-4 sm:flex-row sm:items-center">
            <p className="text-sm text-slate-500">
              Hiển thị{" "}
              <span className="font-semibold text-slate-700">
                {users.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1}
                {" - "}
                {Math.min(safePage * PAGE_SIZE, users.length)}
              </span>{" "}
              trên{" "}
              <span className="font-semibold text-slate-700">
                {users.length}
              </span>{" "}
              tài khoản
            </p>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1 || loading}
                onClick={() => setCurrentPage((page) => page - 1)}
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
                onClick={() => setCurrentPage((page) => page + 1)}
                className="grid h-9 w-9 place-items-center rounded-lg border border-slate-200 text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronRight size={17} />
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Modal chi tiết tài khoản */}
      {selectedUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setSelectedUser(null);
            }
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="user-detail-title"
            className="account-dialog-in w-full max-w-lg overflow-hidden rounded-2xl border border-white/70 bg-white shadow-2xl"
          >
            {/* Header modal */}
            <div className="flex items-start justify-between border-b border-slate-200 bg-gradient-to-r from-white to-blue-50/60 px-6 py-5">
              <div>
                <h2
                  id="user-detail-title"
                  className="text-lg font-bold text-slate-800"
                >
                  Chi tiết tài khoản
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Thông tin tài khoản người dùng trong hệ thống.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setSelectedUser(null)}
                aria-label="Đóng cửa sổ"
                className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              >
                <X size={20} />
              </button>
            </div>

            {/* Thông tin người dùng */}
            <div className="max-h-[70vh] space-y-5 overflow-y-auto p-6">
              <div className="flex items-center gap-4">
                <div className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-blue-50 text-2xl font-bold text-blue-600">
                  {selectedUser.user_name?.charAt(0).toUpperCase() ?? "?"}
                </div>

                <div className="min-w-0">
                  <h3 className="break-words text-lg font-bold text-slate-800">
                    {selectedUser.user_name}
                  </h3>
                  <p className="mt-1 text-sm text-slate-500">
                    Mã tài khoản: {selectedUser.user_id}
                  </p>
                  <span
                    className={`mt-2 inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${getStatusStyle(selectedUser.user_status)}`}
                  >
                    {selectedUser.user_status}
                  </span>
                </div>
              </div>

              <div className="space-y-4">
                <DetailRow
                  icon={<UserRound size={18} />}
                  label="ID tài khoản"
                  value={selectedUser.user_id}
                />

                <DetailRow
                  icon={<Mail size={18} />}
                  label="Email"
                  value={selectedUser.user_email}
                />

                <DetailRow
                  icon={<Phone size={18} />}
                  label="Số điện thoại"
                  value={selectedUser.user_phone}
                />

                <div>
                  <p className="mb-2 text-sm font-medium text-slate-500">
                    Vai trò
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {selectedUser.roles.length > 0 ? (
                      selectedUser.roles.map((role) => (
                        <span
                          key={role}
                          className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold ${getRoleStyle(role)}`}
                        >
                          {role === "ADMIN" && <ShieldCheck size={14} />}
                          {role}
                        </span>
                      ))
                    ) : (
                      <span className="text-sm text-slate-400">
                        Chưa được gán vai trò
                      </span>
                    )}
                  </div>
                </div>

                <DetailRow
                  icon={<CalendarDays size={18} />}
                  label="Ngày tạo tài khoản"
                  value={formatDate(selectedUser.user_created_at)}
                />

                <DetailRow
                  icon={<Clock size={18} />}
                  label="Cập nhật lần cuối"
                  value={formatDate(selectedUser.user_updated_at)}
                />
              </div>
            </div>

            {/* Footer modal */}
            <div className="flex justify-end border-t border-slate-100 bg-slate-50 px-6 py-4">
              <button
                type="button"
                onClick={() => setSelectedUser(null)}
                className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700"
              >
                Đóng
              </button>
            </div>
          </section>
        </div>
      )}

      {/* MODAL xác nhận khóa tài khoản */}
      {confirmUser && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (
              event.target === event.currentTarget &&
              updatingUserId === null
            ) {
              setConfirmUser(null);
            }
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-status-title"
            className="account-dialog-in w-full max-w-md rounded-2xl border border-white/70 bg-white p-6 shadow-2xl"
          >
            <div
              className={`mx-auto grid h-14 w-14 place-items-center rounded-full ${
                confirmUser.user_status === "ACTIVE"
                  ? "bg-rose-50 text-rose-600"
                  : "bg-emerald-50 text-emerald-600"
              }`}
            >
              {confirmUser.user_status === "ACTIVE" ? (
                <LockKeyhole size={26} />
              ) : (
                <UnlockKeyhole size={26} />
              )}
            </div>

            <h2
              id="confirm-status-title"
              className="mt-4 text-center text-lg font-bold text-slate-800"
            >
              {confirmUser.user_status === "ACTIVE"
                ? "Xác nhận khóa tài khoản"
                : "Xác nhận mở khóa tài khoản"}
            </h2>

            <p className="mt-2 text-center text-sm leading-6 text-slate-500">
              Bạn có chắc chắn muốn{" "}
              <span className="font-semibold text-slate-800">
                {confirmUser.user_status === "ACTIVE" ? "khóa" : "mở khóa"}
              </span>{" "}
              tài khoản <span className="font-semibold text-slate-800">
                {confirmUser.user_name}
              </span>
              ?
            </p>

            {confirmUser.user_status === "ACTIVE" && (
              <p className="mt-3 rounded-xl bg-rose-50 p-3 text-xs leading-5 text-rose-700">
                Tài khoản sẽ chuyển sang trạng thái BLOCKED.
              </p>
            )}

            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                disabled={updatingUserId !== null}
                onClick={() => setConfirmUser(null)}
                className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
              >
                Hủy
              </button>

              <button
                type="button"
                disabled={updatingUserId !== null}
                onClick={() => handleToggleStatus(confirmUser)}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white transition disabled:opacity-50 ${
                  confirmUser.user_status === "ACTIVE"
                    ? "bg-rose-600 hover:bg-rose-700"
                    : "bg-emerald-600 hover:bg-emerald-700"
                }`}
              >
                {updatingUserId !== null && (
                  <LoaderCircle size={16} className="animate-spin" />
                )}
                {updatingUserId !== null
                  ? "Đang xử lý..."
                  : confirmUser.user_status === "ACTIVE"
                    ? "Xác nhận khóa"
                    : "Xác nhận mở khóa"}
              </button>
            </div>
          </section>
        </div>
      )}
      
      {/* MODAL CHỈNH SỬA TÀI KHOẢN */}
      {editingUser && editForm && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !saving) {
              setEditingUser(null);
              setEditForm(null);
            }
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-account-title"
            className="account-dialog-in w-full max-w-lg overflow-hidden rounded-2xl border border-white/70 bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 bg-gradient-to-r from-white to-blue-50/60 px-6 py-5">
              <div>
                <h2
                  id="edit-account-title"
                  className="text-lg font-bold text-slate-800"
                >
                  Chỉnh sửa tài khoản
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Mã tài khoản: {editingUser.user_id}
                </p>
              </div>

              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  setEditingUser(null);
                  setEditForm(null);
                }}
                className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 disabled:opacity-50"
              >
                <X size={20} />
              </button>
            </div>

            <form
              noValidate
              onSubmit={(event) => {
                event.preventDefault();
                if (saving) return;
                const invalid = event.currentTarget.querySelector<HTMLInputElement>("input:invalid");
                if (invalid) {
                  invalid.focus();
                  notify("error", invalid.validity.typeMismatch ? "Email không hợp lệ." : `Vui lòng kiểm tra ${invalid.dataset.label || "thông tin tài khoản"}.`);
                  return;
                }
                void handleUpdateAccount();
              }}
            >
              <div className="max-h-[65vh] space-y-5 overflow-y-auto p-6">
                {/* Tên tài khoản */}
                <div className="group">
                  <label htmlFor="edit_user_name" className="mb-2 block text-sm font-semibold text-slate-700 transition-colors group-focus-within:text-blue-600">
                    Tên tài khoản <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                  <UserRound size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 transition-colors group-focus-within:text-blue-600" />
                  <input
                    id="edit_user_name"
                    data-label="tên tài khoản"
                    disabled={saving}
                    required
                    maxLength={50}
                    value={editForm.user_name}
                    onChange={(event) =>
                      setEditForm({
                        ...editForm,
                        user_name: event.target.value,
                      })
                    }
                    className={`${inputClass} pl-11`}
                  />
                  </div>
                </div>

                {/* Email */}
                <div className="group">
                  <label htmlFor="edit_user_email" className="mb-2 block text-sm font-semibold text-slate-700 transition-colors group-focus-within:text-blue-600">
                    Email <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                  <Mail size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 transition-colors group-focus-within:text-blue-600" />
                  <input
                    id="edit_user_email"
                    data-label="email"
                    disabled={saving}
                    type="email"
                    required
                    maxLength={255}
                    value={editForm.user_email}
                    onChange={(event) =>
                      setEditForm({
                        ...editForm,
                        user_email: event.target.value,
                      })
                    }
                    className={`${inputClass} pl-11`}
                  />
                  </div>
                </div>

                {/* Số điện thoại */}
                <div className="group">
                  <label htmlFor="edit_user_phone" className="mb-2 block text-sm font-semibold text-slate-700 transition-colors group-focus-within:text-blue-600">
                    Số điện thoại <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                  <Phone size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 transition-colors group-focus-within:text-blue-600" />
                  <input
                    id="edit_user_phone"
                    data-label="số điện thoại"
                    disabled={saving}
                    required
                    maxLength={20}
                    value={editForm.user_phone}
                    onChange={(event) =>
                      setEditForm({
                        ...editForm,
                        user_phone: event.target.value,
                      })
                    }
                    className={`${inputClass} pl-11`}
                  />
                  </div>
                </div>

                {/* Vai trò */}
                <div>
                  <h3 className="mb-3 border-b border-slate-100 pb-2 text-sm font-bold text-slate-700">
                    Phân quyền tài khoản
                  </h3>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {(["ADMIN", "MANAGER", "EMPLOYEE", "CUSTOMER"] as const).map((role) => (
                      <label
                        key={role}
                        className={`flex cursor-pointer items-center gap-2.5 rounded-xl border p-3 transition-all duration-200 focus-within:ring-2 focus-within:ring-blue-200 ${
                          editForm.roles.includes(role)
                            ? "border-blue-400 bg-blue-50 shadow-sm"
                            : "border-slate-300 bg-slate-50/60 hover:border-blue-300 hover:bg-white"
                        }`}
                      >
                        <input
                          type="checkbox"
                          disabled={saving}
                          checked={editForm.roles.includes(role)}
                          onChange={() => {
                            setEditForm({
                              ...editForm,
                              roles: editForm.roles.includes(role)
                                ? editForm.roles.filter((item) => item !== role)
                                : [...editForm.roles, role],
                            });
                          }}
                          className="h-4 w-4 shrink-0 accent-blue-600"
                        />

                        <div className="flex-1">
                          <p className="text-sm font-semibold text-slate-700">
                            {role}
                          </p>
                          <p className="mt-1 text-xs text-slate-500">
                            {{
                              ADMIN: "Quản trị hệ thống",
                              MANAGER: "Quản lý cửa hàng",
                              EMPLOYEE: "Nhân viên cửa hàng",
                              CUSTOMER: "Khách hàng",
                            }[role]}
                          </p>
                        </div>

                        {editForm.roles.includes(role) && (
                          <ShieldCheck size={18} className="text-blue-600" />
                        )}
                      </label>
                    ))}
                  </div>
                </div>

              </div>

              <div className="flex justify-end gap-3 border-t border-slate-100 bg-slate-50 px-6 py-4">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => {
                    setEditingUser(null);
                    setEditForm(null);
                  }}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-white disabled:opacity-50"
                >
                  Hủy
                </button>

                <button
                  type="submit"
                  disabled={saving || editForm.roles.length === 0}
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {saving ? (
                    <LoaderCircle size={16} className="animate-spin" />
                  ) : (
                    <Pencil size={16} />
                  )}
                  {saving ? "Đang lưu..." : "Lưu thay đổi"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  );
}

// Tiêu đề dùng chung: đồng bộ kích thước, độ tương phản và icon.
function TableHeading({
  icon,
  children,
  center = false,
}: {
  icon: React.ReactNode;
  children: React.ReactNode;
  center?: boolean;
}) {
  return (
    <th
      scope="col"
      className={`border-b-2 border-b-blue-200 border-r border-r-blue-100 px-4 py-4 last:border-r-0 first:pl-5 ${center ? "text-center" : "text-left"}`}
    >
      <div className={`flex items-center gap-2.5 whitespace-nowrap ${center ? "justify-center" : ""}`}>
        <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-blue-200 bg-white text-blue-600">
          {icon}
        </span>
        <span className="text-sm font-semibold tracking-normal text-slate-700">
          {children}
        </span>
      </div>
    </th>
  );
}

function DetailRow({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-slate-100 bg-slate-50/60 p-3 transition-colors hover:border-blue-100 hover:bg-blue-50/30">
      <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white text-slate-500 shadow-sm">{icon}</div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-slate-500">{label}</p>
        <p className="mt-1 break-words text-sm font-semibold text-slate-800">
          {value || "—"}
        </p>
      </div>
    </div>
  );
}

function StatCard({
  title,
  value,
  description,
  icon,
  color,
}: {
  title: string;
  value: number;
  description: string;
  icon: React.ReactNode;
  color: "blue" | "emerald" | "rose";
}) {
  const styles = {
    blue: {
      icon: "bg-blue-50 text-blue-600",
      value: "text-slate-800",
    },
    emerald: {
      icon: "bg-emerald-50 text-emerald-600",
      value: "text-emerald-600",
    },
    rose: {
      icon: "bg-rose-50 text-rose-600",
      value: "text-rose-600",
    },
  };

  return (
    <div className="group relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-all duration-200 hover:border-slate-300 hover:shadow-md motion-safe:hover:-translate-y-0.5">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-medium text-slate-500">{title}</p>
          <p className={`mt-2 text-3xl font-bold ${styles[color].value}`}>
            {value}
          </p>
        </div>

        <div
          className={`grid h-12 w-12 place-items-center rounded-xl transition-transform duration-200 motion-safe:group-hover:scale-110 ${styles[color].icon}`}
        >
          {icon}
        </div>
      </div>

      <p className="mt-3 text-xs text-slate-400">{description}</p>
    </div>
  );
}


// Toast: tự đóng sau 5 giây, có nút X và vòng tròn đếm ngược.
const toastStyles = {
  success: { title: "Thành công", icon: Check, iconClass: "bg-emerald-50 text-emerald-600", ringClass: "text-emerald-500" },
  error: { title: "Thất bại", icon: CircleAlert, iconClass: "bg-red-50 text-red-600", ringClass: "text-red-500" },
  info: { title: "Thông báo", icon: Info, iconClass: "bg-blue-50 text-blue-600", ringClass: "text-blue-500" },
};

function Toast({ data, onClose }: { data: ToastData; onClose: (id: number) => void }) {
  const [visible, setVisible] = useState(false);
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; }, [onClose]);
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => setVisible(true));
    const timer = window.setTimeout(() => closeRef.current(data.id), TOAST_DURATION);
    return () => { window.cancelAnimationFrame(frame); window.clearTimeout(timer); };
  }, [data.id]);

  const style = toastStyles[data.type];
  const Icon = style.icon;
  return createPortal(
    <div className="pointer-events-none fixed right-3 top-4 z-[9999] w-[calc(100%_-_1.5rem)] max-w-[390px] sm:right-6 sm:top-6">

      <div role={data.type === "error" ? "alert" : "status"} aria-atomic="true" className={`pointer-events-auto flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xl shadow-slate-900/10 transition-all duration-200 motion-reduce:transition-none ${visible ? "translate-x-0 opacity-100" : "translate-x-3 opacity-0"}`}>
        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${style.iconClass}`}><Icon size={21} strokeWidth={2} /></div>
        <div className="min-w-0 flex-1 py-0.5">
          <p className="text-sm font-semibold text-slate-900">{style.title}</p>
          <p className="mt-1 max-h-32 overflow-y-auto break-words text-sm leading-5 text-slate-600">{data.message}</p>
        </div>
        <button type="button" aria-label="Đóng thông báo" title="Đóng thông báo" onClick={() => onClose(data.id)} className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-50 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-blue-500">
          <svg viewBox="0 0 32 32" className={`pointer-events-none absolute inset-0 h-8 w-8 -rotate-90 ${style.ringClass}`} aria-hidden="true">
            <circle cx="16" cy="16" r="13" fill="none" stroke="currentColor" strokeWidth="2" opacity="0.15" />
            <circle cx="16" cy="16" r="13" pathLength="100" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeDasharray="100 100" style={{ animation: `account-toast-countdown ${TOAST_DURATION}ms linear forwards` }} />
          </svg>
          <X size={15} />
        </button>
      </div>
    </div>, document.body,
  );
}