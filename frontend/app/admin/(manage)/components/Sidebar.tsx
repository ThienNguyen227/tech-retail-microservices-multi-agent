"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  LayoutDashboard, Users, ShieldCheck, ChevronRight, UserPlus,
  PanelLeftClose, PanelLeftOpen, ContactRound, UserCog, UserRound,
  ShoppingBag, Warehouse, Boxes, Store, Tags, Package, FolderTree,
  Tag, Wallet, BarChart3, type LucideIcon,
} from "lucide-react";

import { adminUserService } from "@/lib/axios/services/admin-services/user_service";
import {
  adminInventoryService,
  type WarehouseReference,
} from "@/lib/axios/services/admin-services/inventory_service";

// 1. TYPES

type MenuItem = {
  title: string;
  href: string;
  icon: LucideIcon;
  children?: MenuItem[];
};

type MenuGroup = {
  title: string;
  items: MenuItem[];
};

const ROLE_MENU_PATHS = {
  ADMIN: [
    "/admin/dashboard",
    "/admin/report",
    "/admin/manage-account",
    "/admin/create-employee",
    "/admin/manage-employee",
    "/admin/manage-customer",
    "/admin/manage-product",
    "/admin/manage-product/category",
    "/admin/manage-product/brand",
    "/admin/manage-branch",
    "/admin/manage-inventory",
    "/admin/manage-order",
    "/admin/manage-promotion",
    "/admin/manage-payment",
    "/admin/manage-warranty",
  ],
  MANAGER: [
    "/admin/report",
    "/admin/employee-information",
    "/admin/manage-branch-employee",
    "/admin/manage-customer",
    "/admin/manage-inventory",
    "/admin/manage-order",
    "/admin/manage-payment",
    "/admin/manage-warranty",
    
  ],
  EMPLOYEE: [
    "/admin/employee-information",
    "/admin/manage-customer",
    "/admin/manage-inventory",
    "/admin/manage-order",
    "/admin/manage-payment",
    "/admin/manage-warranty",
  ],
};

type Role = keyof typeof ROLE_MENU_PATHS;
const ROLE_PRIORITY: Role[] = ["ADMIN", "MANAGER", "EMPLOYEE"];
const DASHBOARD_PATH = "/admin/dashboard";
const WAREHOUSE_PATH = "/admin/manage-inventory";

function getMenuPaths(roles: string[]): string[] {
  const role = ROLE_PRIORITY.find((role) => roles.includes(role));
  return role ? ROLE_MENU_PATHS[role] : [];
}

// 3. DANH SÁCH MENU: khai báo tên, đường dẫn, icon và menu con một lần.

const MENU_GROUPS: MenuGroup[] = [
  {
    title: "Tổng quan",
    items: [
      { title: "Dashboard", href: DASHBOARD_PATH, icon: LayoutDashboard },
      { title: "Báo cáo", href: "/admin/report", icon: BarChart3 },
    ],
  },
  {
    title: "Người dùng & nhân sự",
    items: [
      {
        title: "Quản lý tài khoản",
        href: "/admin/manage-account",
        icon: UserCog,
        children: [
          { title: "Tạo tài khoản nhân viên", href: "/admin/create-employee", icon: UserPlus },
        ],
      },
      { title: "Quản lý nhân viên", href: "/admin/manage-employee", icon: Users },
      { title: "Nhân viên chi nhánh", href: "/admin/manage-branch-employee", icon: Users },
      { title: "Thông tin nhân viên", href: "/admin/employee-information", icon: ContactRound },
      { title: "Quản lý khách hàng", href: "/admin/manage-customer", icon: UserRound },
    ],
  },
  {
    title: "Sản phẩm & vận hành",
    items: [
      {
        title: "Quản lý sản phẩm",
        href: "/admin/manage-product",
        icon: Package,
        children: [
          { title: "Quản lý danh mục", href: "/admin/manage-product/category", icon: FolderTree },
          { title: "Quản lý thương hiệu", href: "/admin/manage-product/brand", icon: Tag },
        ],
      },
      { title: "Quản lý chi nhánh", href: "/admin/manage-branch", icon: Store },
      { title: "Quản lý kho hàng", href: WAREHOUSE_PATH, icon: Warehouse },
    ],
  },
  {
    title: "Kinh doanh & dịch vụ",
    items: [
      { title: "Quản lý đơn hàng", href: "/admin/manage-order", icon: ShoppingBag },
      { title: "Quản lý khuyến mãi", href: "/admin/manage-promotion", icon: Tags },
      { title: "Quản lý thanh toán", href: "/admin/manage-payment", icon: Wallet },
      { title: "Quản lý bảo hành", href: "/admin/manage-warranty", icon: ShieldCheck },
    ],
  },
];

function buildMenuGroups(paths: string[], warehouses: WarehouseReference[]): MenuGroup[] {
  const allowedPaths = new Set(paths);

  function filterItems(items: MenuItem[]): MenuItem[] {
    return items.flatMap((item): MenuItem[] => {
      const children = filterItems(item.children ?? []);

      // Nếu chỉ được cấp menu con, hiển thị menu con độc lập.
      if (!allowedPaths.has(item.href)) return children;

      // Kho hàng là menu động: chỉ hiển thị kho API trả về.
      if (item.href === WAREHOUSE_PATH) {
        return [{
          ...item,
          children: warehouses.map((warehouse) => ({
            title: warehouse.warehouse_name,
            href: `${WAREHOUSE_PATH}/${warehouse.inventory_id}`,
            icon: Boxes,
          })),
        }];
      }

      return [{ ...item, children: children.length ? children : undefined }];
    })
      // Sắp xếp theo thứ tự trong ROLE_MENU_PATHS, kể cả menu con tĩnh.
      .sort((a, b) => paths.indexOf(a.href) - paths.indexOf(b.href));
  }

  return MENU_GROUPS.map((group) => ({
    ...group,
    items: filterItems(group.items),
  })).filter((group) => group.items.length > 0);
}

// 4. HOOK LẤY ROLE VÀ DANH SÁCH KHO

function useUserRoles() {
  const [roles, setRoles] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function loadRoles() {
      setLoading(true);
      setError("");
      setRoles([]);

      try {
        const response = await adminUserService.getMyPermissions();
        if (!Array.isArray(response?.roles) ||
            !response.roles.every((role) => typeof role === "string")) {
          throw new Error("Danh sách vai trò không hợp lệ.");
        }
        if (!cancelled) setRoles(response.roles);
      } catch {
        if (!cancelled) {
          setRoles([]);
          setError("Không thể tải vai trò tài khoản.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadRoles();
    return () => { cancelled = true; };
  }, [refresh]);

  return { roles, loading, error, retry: () => setRefresh((prev) => prev + 1) };
}

function useWarehouses(enabled: boolean, pathname: string) {
  const [warehouses, setWarehouses] = useState<WarehouseReference[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    if (!enabled) {
      setWarehouses([]);
      setLoading(false);
      setError("");
      return;
    }

    const controller = new AbortController();
    let inFlight = false;

    async function loadWarehouses() {
      if (controller.signal.aborted || inFlight) return;
      inFlight = true;
      setLoading(true);
      setError("");

      try {
        const response = await adminInventoryService.getWarehouses(controller.signal);
        if (controller.signal.aborted) return;
        if (!response.success || !Array.isArray(response.data) ||
            !response.data.every((warehouse) =>
              Number.isSafeInteger(warehouse.inventory_id) &&
              warehouse.inventory_id > 0 &&
              typeof warehouse.warehouse_name === "string")) {
          throw new Error("Danh sách kho không hợp lệ.");
        }
        setWarehouses(response.data);
      } catch {
        if (!controller.signal.aborted) {
          setWarehouses([]);
          setError("Không thể tải danh sách kho.");
        }
      } finally {
        inFlight = false;
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void loadWarehouses();
    window.addEventListener("focus", loadWarehouses);
    return () => {
      controller.abort();
      window.removeEventListener("focus", loadWarehouses);
    };
  }, [enabled, pathname, refresh]);

  return { warehouses, loading, error, retry: () => setRefresh((prev) => prev + 1) };
}

// 5. COMPONENTS GIAO DIỆN

function SidebarHeader({ collapsed, canViewDashboard, onToggle }: {
  collapsed: boolean;
  canViewDashboard: boolean;
  onToggle: () => void;
}) {
  const logo = (
    <>
      <div className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-blue-500 to-blue-700 text-white shadow-md shadow-blue-600/20 transition-all duration-300 group-hover:-translate-y-0.5 group-hover:shadow-lg">
        <ShieldCheck size={24} strokeWidth={2} />
      </div>
      {!collapsed && (
        <div className="min-w-0 overflow-hidden">
          <h2 className="whitespace-nowrap text-[17px] font-extrabold tracking-tight text-slate-800">
            Smart<span className="text-blue-600">Hub</span>
          </h2>
          <p className="mt-0.5 whitespace-nowrap text-[11px] font-medium text-slate-500">Administration</p>
        </div>
      )}
    </>
  );
  const toggleLabel = collapsed ? "Mở rộng sidebar" : "Thu gọn sidebar";

  return (
    <div className={`shrink-0 border-b border-slate-100 bg-gradient-to-br from-white to-blue-50/50 ${collapsed ? "px-3 py-5" : "px-4 py-5"}`}>
      <div className={`flex items-center ${collapsed ? "flex-col gap-4" : "justify-between gap-2"}`}>
        {canViewDashboard ? (
          <Link href={DASHBOARD_PATH} title="SmartHub Admin" className="group flex min-w-0 items-center gap-3">{logo}</Link>
        ) : (
          <div className="group flex min-w-0 items-center gap-3">{logo}</div>
        )}
        <button type="button" onClick={onToggle} title={toggleLabel} aria-label={toggleLabel}
          aria-expanded={!collapsed} aria-controls="admin-sidebar-navigation"
          className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-slate-200 bg-white text-slate-500 transition-all duration-200 hover:border-blue-200 hover:bg-blue-50 hover:text-blue-600 active:scale-95 focus-visible:outline-2 focus-visible:outline-blue-500">
          {collapsed ? <PanelLeftOpen size={19} /> : <PanelLeftClose size={19} />}
        </button>
      </div>
    </div>
  );
}

function SidebarFooter({ collapsed }: { collapsed: boolean }) {
  return (
    <div className={`shrink-0 border-t border-slate-100 bg-white ${collapsed ? "p-3" : "p-4"}`}>
      <div title="SmartHub - Hệ thống quản lý bán lẻ" className={`flex items-center gap-3 rounded-xl border border-blue-100 bg-gradient-to-br from-slate-50 to-blue-50 ${collapsed ? "justify-center p-2.5" : "p-3"}`}>
        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-blue-100 bg-white text-blue-600 shadow-sm">
          <Store size={19} strokeWidth={1.9} />
        </div>
        {!collapsed && (
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-slate-700">SmartHub Admin</p>
            <p className="mt-1 text-[10px] text-slate-500">Hệ thống quản lý bán lẻ</p>
          </div>
        )}
      </div>
    </div>
  );
}

function isRouteActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function SidebarMenuItem({ item, pathname, collapsed, warehouseState }: {
  item: MenuItem;
  pathname: string;
  collapsed: boolean;
  warehouseState: ReturnType<typeof useWarehouses>;
}) {
  const [expanded, setExpanded] = useState<boolean>();
  const Icon = item.icon;
  const active = isRouteActive(pathname, item.href) ||
    (item.children?.some((child) => isRouteActive(pathname, child.href)) ?? false);
  const open = expanded ?? active;
  const hasSubmenu = item.children !== undefined;
  const submenuId = `submenu-${item.href.replace(/[^a-zA-Z0-9]/g, "-")}`;

  return (
    <div>
      <div className={`group relative flex min-h-[46px] items-center rounded-xl transition-all duration-200 ${active ? "bg-blue-50 text-blue-700" : "text-slate-600 hover:bg-slate-50 hover:text-blue-600"}`}>
        {active && <span className="absolute bottom-3 left-0 top-3 w-[3px] rounded-r-full bg-blue-600" />}
        <Link href={item.href} title={collapsed ? item.title : undefined}
          aria-current={pathname === item.href ? "page" : undefined}
          className={`flex min-w-0 flex-1 items-center rounded-xl text-[13px] focus-visible:outline-2 focus-visible:outline-blue-500 ${collapsed ? "justify-center py-2" : "gap-3 py-2 pl-3 pr-2"} ${active ? "font-semibold" : "font-medium"}`}>
          <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg transition-all duration-200 motion-safe:group-hover:scale-105 ${active ? "bg-blue-100 text-blue-600" : "bg-slate-50 text-slate-500 group-hover:bg-white group-hover:text-blue-600"}`}>
            <Icon size={18} strokeWidth={1.9} />
          </span>
          {!collapsed && <span className="min-w-0 flex-1 leading-5">{item.title}</span>}
        </Link>
        {!collapsed && hasSubmenu && (
          <button type="button" aria-label={`${open ? "Đóng" : "Mở"} ${item.title}`}
            aria-expanded={open} aria-controls={submenuId} onClick={() => setExpanded(!open)}
            className="mr-2 grid h-7 w-7 shrink-0 place-items-center rounded-lg transition-colors hover:bg-blue-100 hover:text-blue-700 focus-visible:outline-2 focus-visible:outline-blue-500">
            <ChevronRight size={15} className={`transition-transform duration-300 ${open ? "rotate-90" : ""}`} />
          </button>
        )}
      </div>

      {!collapsed && item.children && (
        <div id={submenuId} inert={!open} aria-hidden={!open}
          className={`grid transition-[grid-template-rows,opacity] duration-300 ease-in-out motion-reduce:transition-none ${open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}>
          <div className="min-h-0 overflow-hidden">
            <div className="ml-[29px] mt-1 space-y-1 border-l border-slate-200 py-1 pl-3">
              {item.href === WAREHOUSE_PATH && item.children.length === 0 && (
                <div className="px-3 py-2 text-xs leading-5 text-slate-500" role="status">
                  {warehouseState.loading ? "Đang tải danh sách kho..." : warehouseState.error ? (
                    <>
                      <p>{warehouseState.error}</p>
                      <button type="button" onClick={warehouseState.retry} className="mt-1 font-semibold text-blue-600 hover:underline">Thử lại</button>
                    </>
                  ) : "Không có kho được cấp quyền."}
                </div>
              )}
              {item.children.map((child) => {
                const ChildIcon = child.icon;
                const childActive = isRouteActive(pathname, child.href);
                return (
                  <Link key={child.href} href={child.href} aria-current={childActive ? "page" : undefined}
                    className={`group/child relative flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-[12px] leading-5 transition-all duration-200 ${childActive ? "bg-blue-50 font-semibold text-blue-700" : "font-medium text-slate-500 hover:bg-slate-50 hover:text-blue-600"}`}>
                    <span className="absolute -left-3 top-1/2 h-px w-3 bg-slate-200" />
                    <ChildIcon size={15} strokeWidth={1.9} className="shrink-0 transition-transform group-hover/child:scale-110" />
                    <span className="min-w-0 flex-1">{child.title}</span>
                    {childActive && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-blue-500" />}
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// 6. SIDEBAR CHÍNH: lấy role -> chọn menu -> hiển thị.

export default function Sidebar() {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const roleState = useUserRoles();

  const paths = roleState.loading || roleState.error ? [] : getMenuPaths(roleState.roles);
  const warehouseState = useWarehouses(paths.includes(WAREHOUSE_PATH), pathname);
  const menuGroups = buildMenuGroups(paths, warehouseState.warehouses);

  return (
    <aside className={`sticky top-0 z-30 flex h-dvh min-h-0 shrink-0 self-start flex-col border-r border-slate-200 bg-white shadow-[3px_0_20px_rgba(15,23,42,0.025)] transition-[width] duration-300 ease-in-out motion-reduce:transition-none ${collapsed ? "w-[80px]" : "w-[280px]"}`}>
      <SidebarHeader collapsed={collapsed} canViewDashboard={paths.includes(DASHBOARD_PATH)} onToggle={() => setCollapsed((prev) => !prev)} />

      <nav id="admin-sidebar-navigation" aria-label="Menu quản trị" className="sidebar-scroll min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-y-contain px-3 py-4">
        <div className="space-y-5">
          {roleState.loading ? (
            <p role="status" className="px-2 py-3 text-xs text-slate-500">{collapsed ? "..." : "Đang tải vai trò..."}</p>
          ) : roleState.error ? (
            <div role="alert" className="px-2 py-3 text-xs text-slate-500">
              {!collapsed && <p>{roleState.error}</p>}
              <button type="button" onClick={roleState.retry} className="mt-1 font-semibold text-blue-600 hover:underline">Thử lại</button>
            </div>
          ) : menuGroups.length === 0 ? (
            <p role="status" className="px-2 py-3 text-xs text-slate-500">{collapsed ? "—" : "Chưa có menu cho vai trò này."}</p>
          ) : null}

          {menuGroups.map((group, index) => (
            <div key={group.title}>
              {!collapsed ? (
                <div className="mb-2 px-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.13em] text-slate-400">{group.title}</p>
                </div>
              ) : index > 0 ? <div className="mx-2 mb-4 border-t border-slate-200" /> : null}

              <div className="space-y-1">
                {group.items.map((item) => (
                  <SidebarMenuItem key={item.href} item={item} pathname={pathname} collapsed={collapsed} warehouseState={warehouseState} />
                ))}
              </div>
            </div>
          ))}
        </div>
      </nav>

      <SidebarFooter collapsed={collapsed} />
      <style>{`
        .sidebar-scroll { scrollbar-width: thin; scrollbar-color: #cbd5e1 transparent; }
        .sidebar-scroll::-webkit-scrollbar { width: 5px; }
        .sidebar-scroll::-webkit-scrollbar-track { background: transparent; }
        .sidebar-scroll::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 10px; }
        .sidebar-scroll::-webkit-scrollbar-thumb:hover { background: #94a3b8; }
      `}</style>
    </aside>
  );
}
