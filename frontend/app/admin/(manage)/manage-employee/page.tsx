"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import axios from "axios";
import { createPortal } from "react-dom";
import {
  Search,
  Users,
  UserCheck,
  UserX,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  LoaderCircle,
  AlertCircle,
  FilterX,
  Pencil,
  X,
  Save,
  CheckCircle2,
  Info,
  UserRound,
  ContactRound,
  ShieldCheck,
  CalendarDays,
  Clock,
  Power,
  Settings2,
  ChevronDown,
  MapPin,
  IdCard,
  Store,
} from "lucide-react";

import { adminUserService } from "@/lib/axios/services/admin-services/user_service";
import { adminBranchService, type BranchStatus } from "@/lib/axios/services/admin-services/branch_service";

type Branch = {
  branch_id: string;
  branch_name: string;
  branch_code: string;
  branch_status: BranchStatus;
};

// User Service lưu employee_branch_id bằng Int, Branch Service trả ID dạng string.
function isAssignableBranchId(id: string): boolean {
  const value = Number(id);
  return /^[1-9]\d*$/.test(id) && Number.isInteger(value) && value <= 2147483647;
}

function branchStatusLabel(status: BranchStatus) {
  if (status === "ACTIVE") return "Hoạt động";
  if (status === "CLOSED") return "Đã đóng cửa";
  return "Không hoạt động";
}

type Employee = {
  employee_id: string;
  employee_code: string;
  employee_full_name: string;
  employee_gender: string;
  employee_date_of_birth: string;
  employee_address: string;
  employee_status: string;
  employee_branch_id: number | null;
  employee_created_at: string;
  employee_updated_at: string;
  user: {
    user_id: string;
    user_name: string;
    user_email: string;
    user_phone: string;
    user_status: string;
    roles: string[];
  };
};

type EmployeeForm = {
  employee_code: string;
  employee_full_name: string;
  employee_gender: string;
  employee_date_of_birth: string;
  employee_address: string;
  employee_status: string;
  employee_branch_id: number | null;
  roles: string[];
};

const PAGE_SIZE = 8;
const TOAST_DURATION = 5000;
type ToastType = "success" | "error" | "info";
type ToastData = { id: number; type: ToastType; message: string };

const INPUT_CLASS =
  "h-12 w-full min-w-0 rounded-xl border border-slate-300 bg-slate-50/70 px-4 text-sm text-slate-800 shadow-sm outline-none transition-all duration-200 placeholder:text-slate-400 hover:border-blue-400 hover:bg-white focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-500/10 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500";

const LABEL_CLASS = "mb-2 block text-sm font-semibold text-slate-700 transition-colors group-focus-within:text-blue-600";

const INITIAL_FORM: EmployeeForm = {
  employee_code: "",
  employee_full_name: "",
  employee_gender: "MALE",
  employee_date_of_birth: "",
  employee_address: "",
  employee_status: "ACTIVE",
  employee_branch_id: null,
  roles: [],
};

function formatDate(value: string) {
  if (!value) return "—";

  // Tránh lệch ngày khi dữ liệu ngày sinh có dạng YYYY-MM-DD.
  const dateOnly = value.slice(0, 10);
  const date = new Date(`${dateOnly}T00:00:00`);

  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleDateString("vi-VN");
}

function getGenderLabel(gender: string) {
  switch (gender?.toUpperCase()) {
    case "MALE":
      return "Nam";
    case "FEMALE":
      return "Nữ";
    case "OTHER":
      return "Khác";
    default:
      return gender || "—";
  }
}

function getStatusStyle(status: string) {
  switch (status?.toUpperCase()) {
    case "ACTIVE":
      return "bg-emerald-50 text-emerald-700 ring-emerald-600/20";
    case "INACTIVE":
      return "bg-slate-100 text-slate-600 ring-slate-500/20";
    case "BLOCKED":
      return "bg-red-50 text-red-700 ring-red-600/20";
    default:
      return "bg-slate-100 text-slate-600 ring-slate-500/20";
  }
}

function getStatusLabel(status: string) {
  switch (status?.toUpperCase()) {
    case "ACTIVE":
      return "Hoạt động";
    case "INACTIVE":
      return "Không hoạt động";
    case "BLOCKED":
      return "Đã khóa";
    default:
      return status || "Không xác định";
  }
}

function getRoleLabel(role: string) {
  switch (role) {
    case "EMPLOYEE":
      return "Nhân viên";
    case "MANAGER":
      return "Quản lý";
    case "ADMIN":
      return "Quản trị viên";
    case "CUSTOMER":
      return "Khách hàng";
    default:
      return role;
  }
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError(error)) {
    const message = error.response?.data?.message;

    if (Array.isArray(message)) {
      return message.join(", ");
    }

    if (typeof message === "string" && message.trim()) {
      return message;
    }
  }

  if (error instanceof Error) {
    return error.message;
  }

  return fallback;
}

function StatCard({
  title,
  value,
  icon,
  description,
  tone = "blue",
}: {
  title: string;
  value: number;
  icon: ReactNode;
  description: string;
  tone?: "blue" | "emerald" | "slate";
}) {
  const tones = { blue: "bg-blue-50 text-blue-600", emerald: "bg-emerald-50 text-emerald-600", slate: "bg-slate-100 text-slate-600" };
  return (
    <div className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-all duration-200 hover:border-blue-200 hover:shadow-md motion-safe:hover:-translate-y-0.5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-slate-500">{title}</p>
          <p className="mt-2 text-3xl font-semibold tabular-nums text-slate-900">{value}</p>
          <p className="mt-1 text-xs text-slate-500">{description}</p>
        </div>

        <div className={`rounded-xl p-3 transition-transform duration-200 motion-safe:group-hover:scale-110 ${tones[tone]}`}>
          {icon}
        </div>
      </div>
    </div>
  );
}

export default function ManageEmployeePage() {
  const [employees, setEmployees] = useState<Employee[]>([]);

  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [genderFilter, setGenderFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [branchFilter, setBranchFilter] = useState("");
  const [branches, setBranches] = useState<Branch[]>([]);
  const [branchesLoading, setBranchesLoading] = useState(true);
  const [branchError, setBranchError] = useState("");
  const employeeRequestId = useRef(0);
  const branchRequestId = useRef(0);

  const [currentPage, setCurrentPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState<ToastData | null>(null);
  const toastId = useRef(0);
  const notify = useCallback((type: ToastType, message: string) => {
    setToast({ id: ++toastId.current, type, message });
  }, []);
  const dismissToast = useCallback((id: number) => {
    setToast((previous) => previous?.id === id ? null : previous);
  }, []);

  const [selectedEmployee, setSelectedEmployee] =
    useState<Employee | null>(null);

  const [editForm, setEditForm] = useState<EmployeeForm>(INITIAL_FORM);
  const [saving, setSaving] = useState(false);

  // Tải tất cả chi nhánh (kể cả chi nhánh đã đóng để hiển thị nhân viên cũ).
  const loadBranches = useCallback(async () => {
    const requestId = ++branchRequestId.current;
    setBranchesLoading(true);
    setBranchError("");
    try {
      const branchMap = new Map<string, Branch>();
      let page = 1;
      let totalPages = 1;
      do {
        const result = await adminBranchService.getBranchList(undefined, undefined, page, 100);
        if (requestId !== branchRequestId.current) return;
        if (
          result?.success !== true ||
          !Array.isArray(result.data) ||
          !Number.isInteger(result.pagination?.totalPages) ||
          result.pagination.totalPages < 0 ||
          result.pagination.page !== page
        ) {
          throw new Error("Dữ liệu danh sách chi nhánh không hợp lệ.");
        }
        for (const branch of result.data as Branch[]) {
          if (typeof branch.branch_id !== "string" || typeof branch.branch_name !== "string") {
            throw new Error("Thông tin chi nhánh không hợp lệ.");
          }
          branchMap.set(branch.branch_id, branch);
        }
        totalPages = result.pagination.totalPages;
        page += 1;
      } while (page <= totalPages);
      setBranches(Array.from(branchMap.values()));
    } catch (err: unknown) {
      if (requestId !== branchRequestId.current) return;
      setBranchError(getErrorMessage(err, "Không thể tải danh sách chi nhánh."));
    } finally {
      if (requestId === branchRequestId.current) setBranchesLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBranches();
    return () => { branchRequestId.current += 1; };
  }, [loadBranches]);

  const branchById = useMemo(
    () => new Map(branches.map((branch) => [branch.branch_id, branch])),
    [branches],
  );

  // Tải danh sách nhân viên theo bộ lọc.
  const loadEmployees = useCallback(async (showSuccess = false) => {
    const requestId = ++employeeRequestId.current;
    try {
      setLoading(true);
      setError("");

      const result = await adminUserService.getEmployeeList({
        search: search || undefined,
        role: roleFilter || undefined,
        gender: genderFilter || undefined,
        status: statusFilter || undefined,
        branchId: branchFilter && branchFilter !== "unassigned" ? Number(branchFilter) : undefined,
      });

      if (requestId !== employeeRequestId.current) return;

      if (!Array.isArray(result) || result.some((employee) =>
        !employee || (employee.employee_branch_id !== null &&
          (typeof employee.employee_branch_id !== "number" || !isAssignableBranchId(String(employee.employee_branch_id))))
      )) {
        throw new Error("Dữ liệu danh sách nhân viên không hợp lệ. Hãy kiểm tra API đã trả về employee_branch_id.");
      }

      setEmployees(result as Employee[]);
      if (showSuccess) notify("success", "Đã làm mới danh sách nhân viên.");
    } catch (err: unknown) {
      if (requestId !== employeeRequestId.current) return;
      const message = getErrorMessage(err, "Không thể tải danh sách nhân viên.");
      setError(message);
      notify("error", message);
    } finally {
      if (requestId === employeeRequestId.current) setLoading(false);
    }
  }, [search, roleFilter, genderFilter, statusFilter, branchFilter, notify]);

  useEffect(() => {
    void loadEmployees();
    return () => { employeeRequestId.current += 1; };
  }, [loadEmployees]);

  // Debounce tìm kiếm 300ms.
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim().toLowerCase());
    }, 300);

    return () => clearTimeout(timer);
  }, [searchInput]);

  // Đưa về trang đầu khi thay đổi bộ lọc.
  useEffect(() => {
    setCurrentPage(1);
  }, [search, roleFilter, genderFilter, statusFilter, branchFilter]);

  // Backend đã lọc search/role/gender/status/branchId.
  // Riêng "Chưa phân công" được lọc tại giao diện vì API chưa có bộ lọc null.
  const filteredEmployees = useMemo(() => {
    if (branchFilter === "unassigned") {
      return employees.filter((employee) => employee.employee_branch_id === null);
    }
    return employees;
  }, [employees, branchFilter]);

  const totalEmployees = filteredEmployees.length;
  const activeEmployees = filteredEmployees.filter(
    (employee) => employee.employee_status?.toUpperCase() === "ACTIVE",
  ).length;
  const inactiveEmployees = filteredEmployees.filter(
    (employee) => employee.employee_status?.toUpperCase() === "INACTIVE",
  ).length;

  const totalPages = Math.max(
    1,
    Math.ceil(filteredEmployees.length / PAGE_SIZE),
  );

  const safeCurrentPage = Math.min(currentPage, totalPages);

  const paginatedEmployees = filteredEmployees.slice(
    (safeCurrentPage - 1) * PAGE_SIZE,
    safeCurrentPage * PAGE_SIZE,
  );

  const clearFilters = () => {
    setSearchInput("");
    setSearch("");
    setRoleFilter("");
    setGenderFilter("");
    setStatusFilter("");
    setBranchFilter("");
    setCurrentPage(1);
    notify("info", "Đã xóa bộ lọc.");
  };

  const handleOpenEditModal = (employee: Employee) => {
    setSelectedEmployee(employee);

    setEditForm({
      employee_code: employee.employee_code ?? "",
      employee_full_name: employee.employee_full_name ?? "",
      employee_gender: employee.employee_gender ?? "MALE",
      employee_date_of_birth: employee.employee_date_of_birth
        ? employee.employee_date_of_birth.slice(0, 10)
        : "",
      employee_address: employee.employee_address ?? "",
      employee_status: employee.employee_status ?? "ACTIVE",
      employee_branch_id: employee.employee_branch_id ?? null,
      roles: employee.user?.roles ?? [],
    });
  };

  const handleCloseEditModal = () => {
    if (saving) return;

    setSelectedEmployee(null);
  };

  const handleRoleChange = (role: string, checked: boolean) => {
    setEditForm((previous) => ({
      ...previous,
      roles: checked
        ? [...new Set([...previous.roles, role])]
        : previous.roles.filter((item) => item !== role),
    }));
  };

  const handleSaveEmployee = async (
    event: FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();

    if (!selectedEmployee || saving) return;


    if (!editForm.employee_code.trim()) {
      notify("error", "Vui lòng nhập mã nhân viên.");
      return;
    }

    if (!editForm.employee_full_name.trim()) {
      notify("error", "Vui lòng nhập họ và tên.");
      return;
    }

    if (!editForm.employee_date_of_birth) {
      notify("error", "Vui lòng chọn ngày sinh.");
      return;
    }

    if (!editForm.employee_address.trim()) {
      notify("error", "Vui lòng nhập địa chỉ.");
      return;
    }

    if (editForm.roles.length === 0) {
      notify("error", "Vui lòng chọn ít nhất một vai trò.");
      return;
    }

    const requiresBranch = editForm.roles.some((role) => role === "EMPLOYEE" || role === "MANAGER");
    if (requiresBranch && editForm.employee_branch_id === null) {
      notify("error", "Vui lòng phân công chi nhánh cho nhân viên.");
      return;
    }

    const branchChanged = editForm.employee_branch_id !== selectedEmployee.employee_branch_id;
    if (branchChanged && (branchesLoading || branchError)) {
      notify("error", "Vui lòng tải lại danh sách chi nhánh trước khi thay đổi chi nhánh.");
      return;
    }
    if (branchChanged && editForm.employee_branch_id !== null) {
      const id = String(editForm.employee_branch_id);
      if (!isAssignableBranchId(id) || branchById.get(id)?.branch_status !== "ACTIVE") {
        notify("error", "Vui lòng chọn chi nhánh đang hoạt động và có ID hợp lệ.");
        return;
      }
    }

    const invalid = event.currentTarget.querySelector<HTMLInputElement | HTMLSelectElement>("input:invalid, select:invalid");
    if (invalid) {
      invalid.focus();
      notify("error", `Vui lòng kiểm tra ${invalid.dataset.label || "thông tin nhân viên"}.`);
      return;
    }

    try {
      setSaving(true);

      await adminUserService.updateEmployee(
        selectedEmployee.employee_id,
        {
          ...editForm,
          employee_code: editForm.employee_code.trim(),
          employee_full_name: editForm.employee_full_name.trim(),
          employee_address: editForm.employee_address.trim(),
        },
      );

      setSelectedEmployee(null);
      notify("success", "Cập nhật thông tin nhân viên thành công!");

      await loadEmployees();
    } catch (err: unknown) {
      notify("error",
        getErrorMessage(
          err,
          "Đã xảy ra lỗi khi cập nhật thông tin nhân viên.",
        ),
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-full min-w-0 bg-slate-50/40">
      <style>{`
        @keyframes employee-manage-page-in { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes employee-manage-dialog-in { from { opacity: 0; transform: translateY(8px) scale(.98); } to { opacity: 1; transform: translateY(0) scale(1); } }
        @keyframes employee-manage-toast-countdown { from { stroke-dashoffset: 0; } to { stroke-dashoffset: 100; } }
        @media (prefers-reduced-motion: no-preference) {
          .employee-manage-page-in { animation: employee-manage-page-in .35s ease-out both; }
          .employee-manage-dialog-in { animation: employee-manage-dialog-in .22s ease-out both; }
        }
      `}</style>
      {toast && <Toast key={toast.id} data={toast} onClose={dismissToast} />}
      <div className="mx-auto w-full min-w-0 space-y-6 employee-manage-page-in">
        {/* Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="mb-3 flex items-center gap-2 text-sm text-slate-500">
              <span>Quản trị hệ thống</span><ChevronRight size={14} /><span className="font-medium text-blue-600">Quản lý nhân viên</span>
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
              Quản lý nhân viên
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Theo dõi, tra cứu và phân công nhân viên theo chi nhánh trong hệ thống.
            </p>
          </div>

          <button
            type="button"
            onClick={() => { void loadEmployees(true); void loadBranches(); }}
            disabled={loading || branchesLoading}
            className="group inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 shadow-sm transition-all hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <RefreshCw
              size={16}
              className={loading ? "animate-spin" : "transition-transform duration-500 motion-safe:group-hover:rotate-180"}
            />
            Làm mới
          </button>
        </div>

        {/* Statistics */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <StatCard
            title="Tổng nhân viên"
            value={totalEmployees}
            icon={<Users size={22} />}
            description="Nhân viên trong danh sách đã tải"
          />

          <StatCard
            title="Đang hoạt động"
            value={activeEmployees}
            icon={<UserCheck size={22} />}
            tone="emerald"
            description="Trạng thái ACTIVE"
          />

          <StatCard
            title="Không hoạt động"
            value={inactiveEmployees}
            icon={<UserX size={22} />}
            tone="slate"
            description="Trạng thái INACTIVE"
          />
        </div>

        {/* Filters */}
        <div className="rounded-2xl border border-slate-200 bg-gradient-to-r from-white to-slate-50 p-4 shadow-sm md:p-5">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-slate-900">
              Danh sách nhân viên
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Tìm kiếm và lọc thông tin nhân viên.
            </p>
          </div>

          <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 lg:grid-cols-5 2xl:grid-cols-[minmax(0,1.7fr)_repeat(4,minmax(0,1fr))_auto]">
            {/* Search */}
            <div className="group relative sm:col-span-2 lg:col-span-5 2xl:col-span-1">
              <Search
                size={18}
                className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 transition-colors group-focus-within:text-blue-600"
              />
              <input
                type="text"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Mã NV, họ tên, email, số điện thoại..."
                aria-label="Tìm kiếm nhân viên"
                className={`${INPUT_CLASS} pl-11 pr-10`}
              />
              {searchInput && <button type="button" aria-label="Xóa từ khóa" onClick={() => setSearchInput("")} className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-200 hover:text-slate-700"><X size={16} /></button>}
            </div>

            {/* Role filter */}
            <InputShell icon={<ShieldCheck size={17} />} select>
              <select
              aria-label="Lọc theo vai trò"
              value={roleFilter}
              onChange={(event) => setRoleFilter(event.target.value)}
              className={`${INPUT_CLASS} appearance-none pl-11 pr-10`}
            >
              <option value="">Tất cả vai trò</option>
              <option value="EMPLOYEE">Nhân viên</option>
              <option value="MANAGER">Quản lý</option>
            </select>
            </InputShell>

            {/* Gender filter */}
            <InputShell icon={<UserRound size={17} />} select>
              <select
              aria-label="Lọc theo giới tính"
              value={genderFilter}
              onChange={(event) => setGenderFilter(event.target.value)}
              className={`${INPUT_CLASS} appearance-none pl-11 pr-10`}
            >
              <option value="">Tất cả giới tính</option>
              <option value="MALE">Nam</option>
              <option value="FEMALE">Nữ</option>
              <option value="OTHER">Khác</option>
            </select>
            </InputShell>

            {/* Branch filter */}
            <InputShell icon={<Store size={17} />} select>
              <select
                aria-label="Lọc theo chi nhánh"
                value={branchFilter}
                onChange={(event) => setBranchFilter(event.target.value)}
                disabled={branchesLoading || Boolean(branchError)}
                className={`${INPUT_CLASS} appearance-none pl-11 pr-10`}
              >
                <option value="">Tất cả chi nhánh</option>
                <option value="unassigned">Chưa phân công</option>
                {branches.filter((branch) => isAssignableBranchId(branch.branch_id)).map((branch) => (
                  <option key={branch.branch_id} value={branch.branch_id}>
                    {branch.branch_name}{branch.branch_status !== "ACTIVE" ? ` (${branchStatusLabel(branch.branch_status)})` : ""}
                  </option>
                ))}
              </select>
            </InputShell>

            {/* Status filter */}
            <InputShell icon={<Power size={17} />} select>
              <select
              aria-label="Lọc theo trạng thái"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              className={`${INPUT_CLASS} appearance-none pl-11 pr-10`}
            >
              <option value="">Tất cả trạng thái</option>
              <option value="ACTIVE">Hoạt động</option>
              <option value="INACTIVE">Không hoạt động</option>
              <option value="BLOCKED">Đã khóa</option>
            </select>
            </InputShell>

            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex h-12 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-600 transition-all hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 active:scale-[0.98]"
            >
              <FilterX size={16} />
              Xóa lọc
            </button>
          </div>

          <div className="mt-4 text-sm text-slate-500">
            Tìm thấy{" "}
            <span className="font-semibold text-slate-900">
              {filteredEmployees.length}
            </span>{" "}
            nhân viên
          </div>
        </div>

        {branchError && (
          <div role="alert" className="flex flex-col gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2">
              <AlertCircle size={18} className="mt-0.5 shrink-0" />
              <span>{branchError} Bạn vẫn có thể xem nhân viên, nhưng chưa thể thay đổi chi nhánh.</span>
            </div>
            <button type="button" onClick={() => void loadBranches()} disabled={branchesLoading} className="shrink-0 font-semibold hover:underline disabled:opacity-50">Thử lại</button>
          </div>
        )}

        {/* Loading / Error */}
        {error && (
          <div className="flex flex-col gap-3 rounded-lg border border-red-200 bg-red-50 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2 text-sm text-red-700">
              <AlertCircle size={18} className="mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>

            <button
              type="button"
              onClick={() => void loadEmployees(true)}
              className="self-start text-sm font-semibold text-red-700 hover:underline sm:self-auto"
            >
              Thử lại
            </button>
          </div>
        )}

        {/* Employee table */}
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          {loading ? (
            <div className="flex min-h-64 flex-col items-center justify-center gap-3">
              <LoaderCircle
                size={32}
                className="animate-spin text-blue-600"
              />
              <p className="text-sm text-slate-500">
                Đang tải danh sách nhân viên...
              </p>
            </div>
          ) : error ? (
            <div className="flex min-h-48 items-center justify-center px-4 text-sm text-slate-500">
              Không thể hiển thị danh sách nhân viên.
            </div>
          ) : paginatedEmployees.length === 0 ? (
            <div className="flex min-h-64 flex-col items-center justify-center px-4 text-center">
              <div className="rounded-full bg-slate-100 p-4">
                <Users size={28} className="text-slate-400" />
              </div>

              <p className="mt-4 font-medium text-slate-800">
                Không tìm thấy nhân viên
              </p>
              <p className="mt-1 text-sm text-slate-500">
                Thử thay đổi từ khóa tìm kiếm hoặc điều kiện lọc.
              </p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto overscroll-x-contain [scrollbar-color:#cbd5e1_transparent]">
                <table className="w-full min-w-[1500px] table-fixed border-separate border-spacing-0 text-left">
                  <colgroup>
                    <col className="w-[17%]" /><col className="w-[19%]" />
                    <col className="w-[10%]" /><col className="w-[13%]" />
                    <col className="w-[8%]" /><col className="w-[8%]" />
                    <col className="w-[10%]" /><col className="w-[9%]" />
                    <col className="w-[6%]" />
                  </colgroup>
                  <thead className="bg-blue-50 text-slate-700">
                    <tr>
                      <TableHeading icon={<UserRound size={16} />}>Nhân viên</TableHeading>
                      <TableHeading icon={<ContactRound size={16} />}>Thông tin tài khoản</TableHeading>
                      <TableHeading icon={<ShieldCheck size={16} />}>Vai trò</TableHeading>
                      <TableHeading icon={<Store size={16} />}>Chi nhánh</TableHeading>
                      <TableHeading icon={<Users size={16} />}>Giới tính</TableHeading>
                      <TableHeading icon={<CalendarDays size={16} />}>Ngày sinh</TableHeading>
                      <TableHeading icon={<Power size={16} />}>Trạng thái</TableHeading>
                      <TableHeading icon={<Clock size={16} />}>Ngày tạo</TableHeading>
                      <TableHeading icon={<Settings2 size={16} />} center>Thao tác</TableHeading>
                    </tr>
                  </thead>

                  <tbody className="[&>tr>td]:border-b [&>tr>td]:border-slate-100 [&>tr:last-child>td]:border-b-0">
                    {paginatedEmployees.map((employee) => (
                      <tr
                        key={employee.employee_id}
                        className="group bg-white transition-colors duration-200 even:bg-slate-50/50 hover:bg-blue-50/70 even:hover:bg-blue-50/70"
                      >
                        {/* Employee */}
                        <td className="px-3 py-4 align-middle first:pl-4">
                          <div className="flex items-center gap-3">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-blue-100 bg-blue-50 text-sm font-semibold text-blue-700 transition-colors group-hover:bg-blue-100">
                              {employee.employee_full_name
                                ?.trim()
                                .charAt(0)
                                .toUpperCase() || "N"}
                            </div>

                            <div className="min-w-0">
                              <p className="break-words font-semibold text-slate-900">
                                {employee.employee_full_name || "—"}
                              </p>
                              <p className="mt-1 break-all text-xs text-slate-500">
                                Mã NV: {employee.employee_code || "—"}
                              </p>
                            </div>
                          </div>
                        </td>

                        {/* Account */}
                        <td className="px-3 py-4 align-middle first:pl-4">
                          <p className="break-words text-sm font-semibold text-slate-800">
                            {employee.user?.user_name || "—"}
                          </p>
                          <p className="mt-1 break-all text-sm text-slate-500">
                            {employee.user?.user_email || "—"}
                          </p>
                          <p className="mt-1 text-xs text-slate-500">
                            {employee.user?.user_phone || "—"}
                          </p>
                        </td>

                        {/* Roles */}
                        <td className="px-3 py-4 align-middle first:pl-4">
                          <div className="flex flex-wrap gap-1.5">
                            {employee.user?.roles?.length ? (
                              employee.user.roles.map((role) => (
                                <span
                                  key={role}
                                  className="inline-flex rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700 ring-1 ring-inset ring-blue-600/20"
                                >
                                  {getRoleLabel(role)}
                                </span>
                              ))
                            ) : (
                              <span className="text-sm text-slate-400">
                                Chưa có vai trò
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Branch */}
                        <td className="px-3 py-4 align-middle">
                          {employee.employee_branch_id === null ? (
                            <span className="text-sm text-slate-500">Chưa phân công</span>
                          ) : (
                            <>
                              <p className="break-words text-sm font-semibold text-slate-800">
                                {branchById.get(String(employee.employee_branch_id))?.branch_name ??
                                  (branchesLoading ? "Đang tải..." : `Chi nhánh #${employee.employee_branch_id}`)}
                              </p>
                              {branchById.get(String(employee.employee_branch_id))?.branch_code && (
                                <p className="mt-1 text-xs text-slate-500">{branchById.get(String(employee.employee_branch_id))?.branch_code}</p>
                              )}
                            </>
                          )}
                        </td>

                        {/* Gender */}
                        <td className="whitespace-nowrap px-3 py-4 text-sm tabular-nums text-slate-600">
                          {getGenderLabel(employee.employee_gender)}
                        </td>

                        {/* Date of birth */}
                        <td className="whitespace-nowrap px-3 py-4 text-sm tabular-nums text-slate-600">
                          {formatDate(employee.employee_date_of_birth)}
                        </td>

                        {/* Status */}
                        <td className="px-3 py-4 align-middle first:pl-4">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${getStatusStyle(employee.employee_status)}`}
                          >
                            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-current" />
                            {getStatusLabel(employee.employee_status)}
                          </span>
                        </td>

                        {/* Created date */}
                        <td className="whitespace-nowrap px-3 py-4 text-sm tabular-nums text-slate-600">
                          {formatDate(employee.employee_created_at)}
                        </td>

                        {/* Action */}
                        <td className="px-2 py-4 text-center align-middle">
                          <button
                            type="button"
                            onClick={() => handleOpenEditModal(employee)}
                            title="Chỉnh sửa nhân viên"
                            aria-label={`Chỉnh sửa ${employee.employee_full_name}`}
                            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-blue-100 bg-blue-50 text-blue-700 transition-all hover:border-blue-300 hover:bg-blue-100 active:scale-95"
                          >
                            <Pencil size={16} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              <div className="flex flex-col gap-3 border-t border-slate-200 bg-slate-50/60 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-slate-500">
                  Hiển thị{" "}
                  <span className="font-medium text-slate-900">
                    {(safeCurrentPage - 1) * PAGE_SIZE + 1}
                  </span>
                  {" - "}
                  <span className="font-medium text-slate-900">
                    {Math.min(
                      safeCurrentPage * PAGE_SIZE,
                      filteredEmployees.length,
                    )}
                  </span>{" "}
                  trong tổng số{" "}
                  <span className="font-medium text-slate-900">
                    {filteredEmployees.length}
                  </span>{" "}
                  nhân viên
                </p>

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={safeCurrentPage <= 1}
                    onClick={() =>
                      setCurrentPage((page) => Math.max(1, page - 1))
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronLeft size={16} />
                    Trước
                  </button>

                  <span className="whitespace-nowrap px-2 text-sm text-slate-600">
                    Trang {safeCurrentPage}/{totalPages}
                  </span>

                  <button
                    type="button"
                    disabled={safeCurrentPage >= totalPages}
                    onClick={() =>
                      setCurrentPage((page) =>
                        Math.min(totalPages, page + 1),
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Sau
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* (MODAL) PATCH EMPLOYEE-LIST  */}
      {selectedEmployee && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/45 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              handleCloseEditModal();
            }
          }}
        >
          <div role="dialog" aria-modal="true" aria-labelledby="employee-edit-title" className="employee-manage-dialog-in my-auto w-full max-w-2xl overflow-hidden rounded-2xl border border-white/70 bg-white shadow-2xl">
            {/* Modal header */}
            <div className="flex items-center justify-between border-b border-slate-200 bg-gradient-to-r from-white to-blue-50/70 px-6 py-5">
              <div>
                <h2 id="employee-edit-title" className="text-lg font-semibold text-slate-900">
                  Chỉnh sửa thông tin nhân viên
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Cập nhật thông tin, vai trò và chi nhánh nhân viên.
                </p>
              </div>

              <button
                type="button"
                onClick={handleCloseEditModal}
                disabled={saving}
                aria-label="Đóng modal"
                className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50"
              >
                <X size={20} />
              </button>
            </div>

            {/* Modal form */}
            <form onSubmit={handleSaveEmployee} noValidate>
              <fieldset disabled={saving} className="m-0 min-w-0 border-0 p-0">
              <div className="max-h-[65vh] space-y-5 overflow-y-auto bg-white px-5 py-5 [scrollbar-color:#cbd5e1_transparent] sm:px-6">
                {/* Employee identity */}
                <div className="rounded-xl border border-blue-100 bg-blue-50/70 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">
                    Đang chỉnh sửa
                  </p>
                  <p className="mt-1 font-semibold text-slate-900">
                    {selectedEmployee.employee_full_name}
                  </p>
                  <p className="mt-1 text-sm text-slate-600">
                    Mã nhân viên hiện tại: {selectedEmployee.employee_code}
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {/* Employee code */}
                  <div className="group min-w-0">
                    <label htmlFor="edit_employee_code" className={LABEL_CLASS}>Mã nhân viên <span className="text-rose-500">*</span></label>
                    <InputShell icon={<IdCard size={17} />}>
                    <input
                      id="edit_employee_code"
                      data-label="mã nhân viên"
                      type="text"
                      required
                      maxLength={20}
                      value={editForm.employee_code}
                      onChange={(event) =>
                        setEditForm((previous) => ({
                          ...previous,
                          employee_code: event.target.value,
                        }))
                      }
                      className={`${INPUT_CLASS} pl-11`}
                      placeholder="Nhập mã nhân viên"
                    />
                    </InputShell>
                  </div>

                  {/* Full name */}
                  <div className="group min-w-0">
                    <label htmlFor="edit_employee_full_name" className={LABEL_CLASS}>Họ và tên <span className="text-rose-500">*</span></label>
                    <InputShell icon={<UserRound size={17} />}>
                    <input
                      id="edit_employee_full_name"
                      data-label="họ và tên"
                      type="text"
                      required
                      maxLength={100}
                      value={editForm.employee_full_name}
                      onChange={(event) =>
                        setEditForm((previous) => ({
                          ...previous,
                          employee_full_name: event.target.value,
                        }))
                      }
                      className={`${INPUT_CLASS} pl-11`}
                      placeholder="Nhập họ và tên"
                    />
                    </InputShell>
                  </div>

                  {/* Gender */}
                  <div className="group min-w-0">
                    <label htmlFor="edit_employee_gender" className={LABEL_CLASS}>Giới tính</label>
                    <InputShell icon={<Users size={17} />} select>
                    <select
                      id="edit_employee_gender"
                      data-label="giới tính"
                      value={editForm.employee_gender}
                      onChange={(event) =>
                        setEditForm((previous) => ({
                          ...previous,
                          employee_gender: event.target.value,
                        }))
                      }
                      className={`${INPUT_CLASS} pl-11 appearance-none pr-10`}
                    >
                      <option value="MALE">Nam</option>
                      <option value="FEMALE">Nữ</option>
                      <option value="OTHER">Khác</option>
                    </select>
                    </InputShell>
                  </div>

                  {/* Date of birth */}
                  <div className="group min-w-0">
                    <label htmlFor="edit_employee_date_of_birth" className={LABEL_CLASS}>Ngày sinh <span className="text-rose-500">*</span></label>
                    <InputShell icon={<CalendarDays size={17} />}>
                    <input
                      id="edit_employee_date_of_birth"
                      data-label="ngày sinh"
                      type="date"
                      required
                      value={editForm.employee_date_of_birth}
                      onChange={(event) =>
                        setEditForm((previous) => ({
                          ...previous,
                          employee_date_of_birth: event.target.value,
                        }))
                      }
                      className={`${INPUT_CLASS} pl-11`}
                    />
                    </InputShell>
                  </div>

                  {/* Status */}
                  <div className="group min-w-0">
                    <label htmlFor="edit_employee_status" className={LABEL_CLASS}>Trạng thái</label>
                    <InputShell icon={<Power size={17} />} select>
                    <select
                      id="edit_employee_status"
                      data-label="trạng thái"
                      value={editForm.employee_status}
                      onChange={(event) =>
                        setEditForm((previous) => ({
                          ...previous,
                          employee_status: event.target.value,
                        }))
                      }
                      className={`${INPUT_CLASS} pl-11 appearance-none pr-10`}
                    >
                      <option value="ACTIVE">Hoạt động</option>
                      <option value="INACTIVE">Không hoạt động</option>
                      <option value="BLOCKED">Đã khóa</option>
                    </select>
                    </InputShell>
                  </div>

                  {/* Branch */}
                  <div className="group min-w-0">
                    <label htmlFor="edit_employee_branch_id" className={LABEL_CLASS}>
                      Chi nhánh làm việc {editForm.roles.some((role) => role === "EMPLOYEE" || role === "MANAGER") && <span className="text-rose-500">*</span>}
                    </label>
                    <InputShell icon={<Store size={17} />} select>
                      <select
                        id="edit_employee_branch_id"
                        data-label="chi nhánh"
                        value={editForm.employee_branch_id === null ? "" : String(editForm.employee_branch_id)}
                        onChange={(event) => setEditForm((previous) => ({
                          ...previous,
                          employee_branch_id: event.target.value === "" ? null : Number(event.target.value),
                        }))}
                        disabled={branchesLoading || Boolean(branchError)}
                        className={`${INPUT_CLASS} pl-11 appearance-none pr-10`}
                      >
                        <option value="">{branchesLoading ? "Đang tải chi nhánh..." : "Chưa phân công"}</option>
                        {selectedEmployee.employee_branch_id !== null && !branchById.has(String(selectedEmployee.employee_branch_id)) && (
                          <option value={String(selectedEmployee.employee_branch_id)} disabled>
                            Chi nhánh hiện tại #{selectedEmployee.employee_branch_id}
                          </option>
                        )}
                        {branches.filter((branch) => isAssignableBranchId(branch.branch_id)).map((branch) => (
                          <option
                            key={branch.branch_id}
                            value={branch.branch_id}
                            disabled={branch.branch_status !== "ACTIVE" && branch.branch_id !== String(selectedEmployee.employee_branch_id)}
                          >
                            {branch.branch_name}{branch.branch_status !== "ACTIVE" ? ` (${branchStatusLabel(branch.branch_status)})` : ""}
                          </option>
                        ))}
                      </select>
                    </InputShell>
                    <p className="mt-2 text-xs text-slate-500">Chỉ có thể phân công mới vào chi nhánh đang hoạt động.</p>
                    {branchError && <button type="button" onClick={() => void loadBranches()} className="mt-1 text-xs font-semibold text-blue-600 hover:underline">Tải lại chi nhánh</button>}
                  </div>

                  {/* Address */}
                  <div className="group min-w-0 sm:col-span-2">
                    <label htmlFor="edit_employee_address" className={LABEL_CLASS}>Địa chỉ <span className="text-rose-500">*</span></label>
                    <InputShell icon={<MapPin size={17} />}>
                    <input
                      id="edit_employee_address"
                      data-label="địa chỉ"
                      type="text"
                      required
                      maxLength={255}
                      value={editForm.employee_address}
                      onChange={(event) =>
                        setEditForm((previous) => ({
                          ...previous,
                          employee_address: event.target.value,
                        }))
                      }
                      className={`${INPUT_CLASS} pl-11`}
                      placeholder="Nhập địa chỉ"
                    />
                    </InputShell>
                  </div>
                </div>

                {/* Roles */}
                <div>
                  <label className={LABEL_CLASS}>Vai trò</label>

                  <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
                    {["EMPLOYEE", "MANAGER"].map((role) => {
                      const checked = editForm.roles.includes(role);

                      return (
                        <label
                          key={role}
                          className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 text-sm transition-all duration-200 focus-within:ring-2 focus-within:ring-blue-200 ${
                            checked
                              ? "border-blue-400 bg-blue-50 text-blue-800 shadow-sm"
                              : "border-slate-300 bg-white text-slate-700 hover:border-blue-300 hover:bg-blue-50/50"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(event) =>
                              handleRoleChange(role, event.target.checked)
                            }
                            className="h-4 w-4 rounded border-slate-300 accent-blue-600 focus:ring-blue-500"
                          />

                          <span className="font-medium">
                            {getRoleLabel(role)}
                          </span>

                          {checked && (
                            <CheckCircle2
                              size={16}
                              className="ml-auto text-blue-600"
                            />
                          )}
                        </label>
                      );
                    })}
                  </div>

                  <p className="mt-2 text-xs leading-5 text-slate-500">
                    Có thể chọn nhiều vai trò. Danh sách vai trò sau khi lưu
                    sẽ thay thế các vai trò hiện tại của tài khoản.
                  </p>
                </div>


              </div>

              </fieldset>

              {/* Modal footer */}
              <div className="flex flex-col-reverse gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={handleCloseEditModal}
                  disabled={saving}
                  className="rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-medium text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Hủy
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition-all hover:bg-blue-700 hover:shadow-md active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {saving ? (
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
          </div>
        </div>
      )}
    </div>
  );
}

function InputShell({ icon, children, select = false }: { icon: ReactNode; children: ReactNode; select?: boolean }) {
  return (
    <div className="group relative min-w-0">
      <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-4 z-10 flex items-center text-slate-500 transition-colors group-focus-within:text-blue-600">{icon}</span>
      {children}
      {select && <ChevronDown size={16} aria-hidden="true" className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-slate-500 group-focus-within:text-blue-600" />}
    </div>
  );
}

function TableHeading({ icon, children, center = false }: { icon: ReactNode; children: ReactNode; center?: boolean }) {
  return (
    <th scope="col" className={`border-b-2 border-b-blue-200 border-r border-r-blue-100 px-3 py-3.5 last:border-r-0 first:pl-4 ${center ? "text-center" : "text-left"}`}>
      <div className={`flex items-center gap-2 ${center ? "justify-center" : ""}`}>
        <span aria-hidden="true" className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-blue-100 bg-white text-blue-600">{icon}</span>
        <span className="text-[13px] font-semibold leading-5 text-slate-700">{children}</span>
      </div>
    </th>
  );
}

// Toast: tự đóng sau 5 giây, có nút X và vòng tròn đếm ngược.
const toastStyles = {
  success: { title: "Thành công", icon: CheckCircle2, iconClass: "bg-emerald-50 text-emerald-600", ringClass: "text-emerald-500" },
  error: { title: "Thất bại", icon: AlertCircle, iconClass: "bg-red-50 text-red-600", ringClass: "text-red-500" },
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
            <circle cx="16" cy="16" r="13" pathLength="100" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeDasharray="100 100" style={{ animation: `employee-manage-toast-countdown ${TOAST_DURATION}ms linear forwards` }} />
          </svg>
          <X size={15} />
        </button>
      </div>
    </div>, document.body,
  );
}
