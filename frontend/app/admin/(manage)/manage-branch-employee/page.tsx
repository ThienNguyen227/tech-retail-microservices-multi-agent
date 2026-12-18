"use client";

import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import axios from "axios";
import {
  AlertCircle, CalendarDays, ChevronDown, ChevronLeft, ChevronRight,
  ContactRound, FilterX, LoaderCircle, Power, RefreshCw, Search,
  ShieldCheck, Store, UserCheck, UserRound, Users, UserX,
} from "lucide-react";
import {
  adminUserService,
  type BranchEmployee,
  type BranchEmployeeListResponse,
} from "@/lib/axios/services/admin-services/user_service";

const PAGE_SIZE = 8;
const INPUT_CLASS = "h-12 w-full min-w-0 rounded-xl border border-slate-300 bg-slate-50/70 pl-11 pr-4 text-sm text-slate-800 shadow-sm outline-none transition-all placeholder:text-slate-400 hover:border-blue-400 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-500/10";

function getRoleLabel(role: string) {
  const labels: Record<string, string> = {
    ADMIN: "Quản trị viên", MANAGER: "Quản lý", EMPLOYEE: "Nhân viên", CUSTOMER: "Khách hàng",
  };
  return labels[role] ?? role;
}

function getGenderLabel(gender: string) {
  const labels: Record<string, string> = { MALE: "Nam", FEMALE: "Nữ", OTHER: "Khác" };
  return labels[gender] ?? gender;
}

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, { label: string; className: string }> = {
    ACTIVE: { label: "Hoạt động", className: "bg-emerald-50 text-emerald-700 ring-emerald-600/20" },
    INACTIVE: { label: "Không hoạt động", className: "bg-slate-100 text-slate-600 ring-slate-500/20" },
    BLOCKED: { label: "Đã khóa", className: "bg-red-50 text-red-700 ring-red-600/20" },
  };
  const style = styles[status] ?? { label: status || "Không xác định", className: "bg-slate-100 text-slate-600 ring-slate-500/20" };
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${style.className}`}>
      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-current" />{style.label}
    </span>
  );
}

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString("vi-VN");
}

function getErrorMessage(error: unknown) {
  if (axios.isAxiosError(error)) {
    const message = error.response?.data?.message;
    if (Array.isArray(message)) return message.join(", ");
    if (typeof message === "string" && message.trim()) return message;
    if (error.response?.status === 403) return "Bạn không có quyền xem nhân viên chi nhánh hoặc chưa được phân công chi nhánh.";
    if (error.response?.status === 401) return "Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại.";
  }
  return error instanceof Error ? error.message : "Không thể tải danh sách nhân viên chi nhánh.";
}

function StatCard({ title, value, icon, tone }: { title: string; value: number; icon: ReactNode; tone: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-blue-200 hover:shadow-md">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-slate-500">{title}</p>
          <p className="mt-2 text-3xl font-semibold tabular-nums text-slate-900">{value}</p>
          <p className="mt-1 text-xs text-slate-500">Trong chi nhánh của bạn</p>
        </div>
        <div className={`rounded-xl p-3 ${tone}`}>{icon}</div>
      </div>
    </div>
  );
}

function InputShell({ icon, children, select = false }: { icon: ReactNode; children: ReactNode; select?: boolean }) {
  return (
    <div className="group relative min-w-0">
      <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-4 z-10 flex items-center text-slate-500 group-focus-within:text-blue-600">{icon}</span>
      {children}
      {select && <ChevronDown size={16} aria-hidden="true" className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-slate-500" />}
    </div>
  );
}

function TableHeading({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <th scope="col" className="border-b-2 border-b-blue-200 border-r border-r-blue-100 px-3 py-3.5 first:pl-4 last:border-r-0">
      <div className="flex items-center gap-2">
        <span aria-hidden="true" className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-blue-100 bg-white text-blue-600">{icon}</span>
        <span className="text-[13px] font-semibold leading-5 text-slate-700">{children}</span>
      </div>
    </th>
  );
}

export default function ManageBranchEmployeePage() {
  const [response, setResponse] = useState<BranchEmployeeListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [genderFilter, setGenderFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [currentPage, setCurrentPage] = useState(1);

  // Backend tự xác định chi nhánh; không truyền branchId.
  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;

    async function loadEmployees() {
      setLoading(true);
      setError("");
      setResponse(null);
      setCurrentPage(1);
      try {
        const result = await adminUserService.getBranchEmployeeList(controller.signal);
        if (
          !result || !Number.isInteger(result.employee_branch_id) || result.employee_branch_id <= 0 ||
          !Array.isArray(result.data) ||
          !result.data.every((employee) =>
            employee && typeof employee.employee_id === "string" &&
            employee.employee_branch_id === result.employee_branch_id &&
            employee.user && Array.isArray(employee.user.roles)
          )
        ) {
          throw new Error("Dữ liệu danh sách nhân viên chi nhánh không hợp lệ.");
        }
        if (!cancelled) setResponse(result);
      } catch (err) {
        if (!cancelled) setError(getErrorMessage(err));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadEmployees();
    return () => { cancelled = true; controller.abort(); };
  }, [refresh]);

  const employees = useMemo(() => response?.data ?? [], [response]);
  const roles = useMemo(() => [...new Set(employees.flatMap((employee) => employee.user.roles))].sort(), [employees]);
  const filteredEmployees = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    return employees.filter((employee) => {
      const matchesSearch = !keyword || [employee.employee_code, employee.employee_full_name, employee.user.user_name, employee.user.user_email, employee.user.user_phone].some((value) => (value ?? "").toLowerCase().includes(keyword));
      return matchesSearch &&
        (!roleFilter || employee.user.roles.includes(roleFilter)) &&
        (!genderFilter || employee.employee_gender === genderFilter) &&
        (!statusFilter || employee.employee_status === statusFilter);
    });
  }, [employees, search, roleFilter, genderFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredEmployees.length / PAGE_SIZE));
  const page = Math.min(currentPage, totalPages);
  const pageEmployees = filteredEmployees.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const activeCount = employees.filter((employee) => employee.employee_status === "ACTIVE").length;
  const inactiveCount = employees.filter((employee) => employee.employee_status === "INACTIVE").length;
  const blockedCount = employees.filter((employee) => employee.employee_status === "BLOCKED").length;

  function clearFilters() {
    setSearch(""); setRoleFilter(""); setGenderFilter(""); setStatusFilter(""); setCurrentPage(1);
  }

  return (
    <div className="min-h-full min-w-0 space-y-6 bg-slate-50/40">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="mb-3 flex items-center gap-2 text-sm text-slate-500">
            <span>Quản lý chi nhánh</span><ChevronRight size={14} /><span className="font-medium text-blue-600">Nhân viên chi nhánh</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">Danh sách nhân viên chi nhánh</h1>
          <p className="mt-1 text-sm text-slate-500">Theo dõi thông tin nhân viên thuộc chi nhánh bạn quản lý.</p>
        </div>
        <button type="button" onClick={() => setRefresh((value) => value + 1)} disabled={loading} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 shadow-sm transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-60">
          <RefreshCw size={16} className={loading ? "animate-spin" : ""} /> Làm mới
        </button>
      </div>

      {loading ? (
        <div role="status" className="flex min-h-64 flex-col items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white shadow-sm">
          <LoaderCircle size={32} className="animate-spin text-blue-600" /><p className="text-sm text-slate-500">Đang tải nhân viên chi nhánh...</p>
        </div>
      ) : error ? (
        <div role="alert" className="flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2 text-sm text-red-700"><AlertCircle size={18} className="mt-0.5 shrink-0" /><span>{error}</span></div>
          <button type="button" onClick={() => setRefresh((value) => value + 1)} className="self-start whitespace-nowrap text-sm font-semibold text-red-700 hover:underline sm:self-auto">Thử lại</button>
        </div>
      ) : response && (
        <>
          <div className="flex items-center gap-3 rounded-2xl border border-blue-100 bg-white p-4 shadow-sm">
            <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-600"><Store size={22} /></div>
            <div><p className="text-xs font-medium text-slate-500">Chi nhánh đang quản lý</p><p className="mt-1 font-semibold text-slate-900">Mã chi nhánh: {response.employee_branch_id}</p></div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard title="Tổng nhân viên" value={employees.length} icon={<Users size={22} />} tone="bg-blue-50 text-blue-600" />
            <StatCard title="Đang hoạt động" value={activeCount} icon={<UserCheck size={22} />} tone="bg-emerald-50 text-emerald-600" />
            <StatCard title="Không hoạt động" value={inactiveCount} icon={<UserX size={22} />} tone="bg-slate-100 text-slate-600" />
            <StatCard title="Đã khóa" value={blockedCount} icon={<ShieldCheck size={22} />} tone="bg-red-50 text-red-600" />
          </div>

          <div className="rounded-2xl border border-slate-200 bg-gradient-to-r from-white to-slate-50 p-4 shadow-sm md:p-5">
            <h2 className="text-base font-semibold text-slate-900">Danh sách nhân viên</h2>
            <p className="mt-1 text-sm text-slate-500">Tìm kiếm và lọc nhân viên trong chi nhánh.</p>
            <div className="mt-4 grid grid-cols-1 items-end gap-3 sm:grid-cols-2 lg:grid-cols-4 2xl:grid-cols-[minmax(0,1.7fr)_repeat(3,minmax(0,1fr))_auto]">
              <div className="sm:col-span-2 lg:col-span-4 2xl:col-span-1">
                <InputShell icon={<Search size={18} />}><input type="search" value={search} onChange={(event) => { setSearch(event.target.value); setCurrentPage(1); }} placeholder="Mã NV, họ tên, email, SĐT..." aria-label="Tìm kiếm nhân viên" className={INPUT_CLASS} /></InputShell>
              </div>
              <InputShell icon={<ShieldCheck size={17} />} select>
                <select aria-label="Lọc theo vai trò" value={roleFilter} onChange={(event) => { setRoleFilter(event.target.value); setCurrentPage(1); }} className={`${INPUT_CLASS} appearance-none pr-10`}>
                  <option value="">Tất cả vai trò</option>{roles.map((role) => <option key={role} value={role}>{getRoleLabel(role)}</option>)}
                </select>
              </InputShell>
              <InputShell icon={<UserRound size={17} />} select>
                <select aria-label="Lọc theo giới tính" value={genderFilter} onChange={(event) => { setGenderFilter(event.target.value); setCurrentPage(1); }} className={`${INPUT_CLASS} appearance-none pr-10`}>
                  <option value="">Tất cả giới tính</option><option value="MALE">Nam</option><option value="FEMALE">Nữ</option><option value="OTHER">Khác</option>
                </select>
              </InputShell>
              <InputShell icon={<Power size={17} />} select>
                <select aria-label="Lọc theo trạng thái" value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setCurrentPage(1); }} className={`${INPUT_CLASS} appearance-none pr-10`}>
                  <option value="">Tất cả trạng thái</option><option value="ACTIVE">Hoạt động</option><option value="INACTIVE">Không hoạt động</option><option value="BLOCKED">Đã khóa</option>
                </select>
              </InputShell>
              <button type="button" onClick={clearFilters} className="inline-flex h-12 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-600 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"><FilterX size={16} /> Xóa lọc</button>
            </div>
            <p className="mt-4 text-sm text-slate-500">Tìm thấy <span className="font-semibold text-slate-900">{filteredEmployees.length}</span> nhân viên</p>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            {pageEmployees.length === 0 ? (
              <div className="flex min-h-64 flex-col items-center justify-center px-4 text-center">
                <div className="rounded-full bg-slate-100 p-4"><Users size={28} className="text-slate-400" /></div>
                <p className="mt-4 font-medium text-slate-800">Không tìm thấy nhân viên</p>
                <p className="mt-1 text-sm text-slate-500">Thử thay đổi từ khóa hoặc điều kiện lọc.</p>
              </div>
            ) : (
              <>
                <div className="overflow-x-auto overscroll-x-contain [scrollbar-color:#cbd5e1_transparent]">
                  <table className="w-full min-w-[1000px] table-fixed border-separate border-spacing-0 text-left">
                    <colgroup><col className="w-[22%]" /><col className="w-[25%]" /><col className="w-[16%]" /><col className="w-[10%]" /><col className="w-[15%]" /><col className="w-[12%]" /></colgroup>
                    <thead className="bg-blue-50"><tr>
                      <TableHeading icon={<UserRound size={16} />}>Nhân viên</TableHeading>
                      <TableHeading icon={<ContactRound size={16} />}>Thông tin tài khoản</TableHeading>
                      <TableHeading icon={<ShieldCheck size={16} />}>Vai trò</TableHeading>
                      <TableHeading icon={<Users size={16} />}>Giới tính</TableHeading>
                      <TableHeading icon={<Power size={16} />}>Trạng thái</TableHeading>
                      <TableHeading icon={<CalendarDays size={16} />}>Ngày tạo</TableHeading>
                    </tr></thead>
                    <tbody className="[&>tr>td]:border-b [&>tr>td]:border-slate-100 [&>tr:last-child>td]:border-b-0">
                      {pageEmployees.map((employee: BranchEmployee) => (
                        <tr key={employee.employee_id} className="group bg-white transition-colors even:bg-slate-50/50 hover:bg-blue-50/70">
                          <td className="px-3 py-4 pl-4 align-middle"><div className="flex items-center gap-3">
                            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-blue-100 bg-blue-50 text-sm font-semibold text-blue-700">{employee.employee_full_name?.trim().charAt(0).toUpperCase() || "N"}</div>
                            <div className="min-w-0"><p className="break-words font-semibold text-slate-900">{employee.employee_full_name || "—"}</p><p className="mt-1 break-all text-xs text-slate-500">Mã NV: {employee.employee_code || "—"}</p></div>
                          </div></td>
                          <td className="px-3 py-4 align-middle"><p className="break-words text-sm font-semibold text-slate-800">{employee.user.user_name || "—"}</p><p className="mt-1 break-all text-sm text-slate-500">{employee.user.user_email || "—"}</p><p className="mt-1 text-xs text-slate-500">{employee.user.user_phone || "—"}</p></td>
                          <td className="px-3 py-4 align-middle"><div className="flex flex-wrap gap-1.5">{employee.user.roles.length ? employee.user.roles.map((role) => <span key={role} className="inline-flex rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700 ring-1 ring-inset ring-blue-600/20">{getRoleLabel(role)}</span>) : <span className="text-sm text-slate-400">Chưa có vai trò</span>}</div></td>
                          <td className="px-3 py-4 text-sm text-slate-600">{getGenderLabel(employee.employee_gender)}</td>
                          <td className="px-3 py-4"><StatusBadge status={employee.employee_status} /></td>
                          <td className="whitespace-nowrap px-3 py-4 text-sm tabular-nums text-slate-600">{formatDate(employee.employee_created_at)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="flex flex-col gap-3 border-t border-slate-200 bg-slate-50/60 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-sm text-slate-500">Hiển thị <span className="font-medium text-slate-900">{(page - 1) * PAGE_SIZE + 1} - {Math.min(page * PAGE_SIZE, filteredEmployees.length)}</span> trong tổng số <span className="font-medium text-slate-900">{filteredEmployees.length}</span> nhân viên</p>
                  <div className="flex items-center justify-end gap-2">
                    <button type="button" disabled={page <= 1} onClick={() => setCurrentPage(page - 1)} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-40"><ChevronLeft size={16} /> Trước</button>
                    <span className="whitespace-nowrap px-2 text-sm text-slate-600">Trang {page}/{totalPages}</span>
                    <button type="button" disabled={page >= totalPages} onClick={() => setCurrentPage(page + 1)} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-40">Sau <ChevronRight size={16} /></button>
                  </div>
                </div>
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}
