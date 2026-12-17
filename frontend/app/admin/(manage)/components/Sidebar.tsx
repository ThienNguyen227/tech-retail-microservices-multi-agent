
// "use client";

// import Link from "next/link";
// import { usePathname } from "next/navigation";
// import { useState } from "react";

// import {
//   LayoutDashboard,
//   Users,
//   ShieldCheck,
//   ChevronRight,
//   UserPlus,
//   PanelLeftClose,
//   PanelLeftOpen,
//   ContactRound,
//   UserCog,
//   UserRound,
//   ShoppingBag,
//   Warehouse,
//   Boxes,
//   Store,
//   Tags,
//   Package,
//   FolderTree,
//   Tag,
//   Wallet,
// } from "lucide-react";

// import type { LucideIcon } from "lucide-react";

// // ======================================================
// // TYPES
// // ======================================================

// type MenuItem = {
//   title: string;
//   href: string;
//   icon: LucideIcon;
//   children?: MenuItem[];
// };

// type MenuGroup = {
//   title: string;
//   items: MenuItem[];
// };

// // ======================================================
// // MENU CONFIGURATION
// // ======================================================

// const menuGroups: MenuGroup[] = [
//   {
//     title: "Tổng quan",
//     items: [
//       {
//         title: "Dashboard",
//         href: "/admin/dashboard",
//         icon: LayoutDashboard,
//       },
//     ],
//   },

//   {
//     title: "Người dùng & nhân sự",
//     items: [
//       {
//         title: "Quản lý tài khoản",
//         href: "/admin/manage-account",
//         icon: UserCog,
//         children: [
//           {
//             title: "Tạo tài khoản nhân viên",
//             href: "/admin/create-employee",
//             icon: UserPlus,
//           },
//         ],
//       },
//       {
//         title: "Quản lý nhân viên",
//         href: "/admin/manage-employee",
//         icon: Users,
//       },
//       {
//         title: "Thông tin nhân viên",
//         href: "/admin/employee-information",
//         icon: ContactRound,
//       },
//       {
//         title: "Quản lý khách hàng",
//         href: "/admin/manage-customer",
//         icon: UserRound,
//       },
//     ],
//   },

//   {
//     title: "Sản phẩm & vận hành",
//     items: [
//       {
//         title: "Quản lý sản phẩm",
//         href: "/admin/manage-product",
//         icon: Package,
//         children: [
//           {
//             title: "Quản lý danh mục",
//             href: "/admin/manage-product/category",
//             icon: FolderTree,
//           },
//           {
//             title: "Quản lý thương hiệu",
//             href: "/admin/manage-product/brand",
//             icon: Tag,
//           },
//         ],
//       },
//       {
//         title: "Quản lý chi nhánh",
//         href: "/admin/manage-branch",
//         icon: Store,
//       },
//       {
//         title: "Quản lý kho hàng",
//         href: "/admin/manage-inventory",
//         icon: Warehouse,
//         children: [
//           {
//             title: "Kho tổng",
//             href: "/admin/manage-inventory/central-warehouse",
//             icon: Boxes,
//           },
//           {
//             title: "Kho 1",
//             href: "/admin/manage-inventory/warehouse-1",
//             icon: Store,
//           },
//         ],
//       },
//     ],
//   },

//   {
//     title: "Kinh doanh & dịch vụ",
//     items: [
//       {
//         title: "Quản lý đơn hàng",
//         href: "/admin/manage-order",
//         icon: ShoppingBag,
//       },
//       {
//         title: "Quản lý khuyến mãi",
//         href: "/admin/manage-promotion",
//         icon: Tags,
//       },
//       {
//         title: "Quản lý thanh toán",
//         href: "/admin/manage-payment",
//         icon: Wallet,
//       },
//       {
//         title: "Quản lý bảo hành",
//         href: "/admin/manage-warranty",
//         icon: ShieldCheck,
//       },
//     ],
//   },
// ];

// // ======================================================
// // SIDEBAR COMPONENT
// // ======================================================

// export default function Sidebar() {
//   const pathname = usePathname();

//   const [collapsed, setCollapsed] = useState(false);

//   const [submenuStates, setSubmenuStates] = useState<
//     Record<string, boolean>
//   >({});

//   // ========================================
//   // CHECK ACTIVE ROUTE
//   // ========================================

//   const isRouteActive = (href: string) => {
//     return (
//       pathname === href ||
//       pathname.startsWith(`${href}/`)
//     );
//   };

//   // ========================================
//   // TOGGLE SUBMENU
//   // ========================================

//   const toggleSubmenu = (
//     href: string,
//     currentState: boolean,
//   ) => {
//     setSubmenuStates((prev) => ({
//       ...prev,
//       [href]: !currentState,
//     }));
//   };

//   // ========================================
//   // RENDER
//   // ========================================

//   return (
//     <aside
//       className={`
//         sticky top-0 z-30
//         flex h-dvh min-h-0 shrink-0 self-start flex-col
//         border-r border-slate-200
//         bg-white
//         shadow-[3px_0_20px_rgba(15,23,42,0.025)]
//         transition-[width] duration-300 ease-in-out
//         motion-reduce:transition-none
//         ${collapsed ? "w-[80px]" : "w-[280px]"}
//       `}
//     >
//       {/* ========================================
//           HEADER
//       ======================================== */}

//       <div
//         className={`
//           shrink-0 border-b border-slate-100
//           bg-gradient-to-br from-white to-blue-50/50
//           ${collapsed ? "px-3 py-5" : "px-4 py-5"}
//         `}
//       >
//         <div
//           className={`
//             flex items-center
//             ${
//               collapsed
//                 ? "flex-col gap-4"
//                 : "justify-between gap-2"
//             }
//           `}
//         >
//           {/* Logo */}

//           <Link
//             href="/admin/dashboard"
//             title="SmartHub Admin"
//             className="group flex min-w-0 items-center gap-3"
//           >
//             <div
//               className="
//                 grid h-11 w-11 shrink-0 place-items-center
//                 rounded-2xl
//                 bg-gradient-to-br from-blue-500 to-blue-700
//                 text-white
//                 shadow-md shadow-blue-600/20
//                 transition-all duration-300
//                 group-hover:-translate-y-0.5
//                 group-hover:shadow-lg
//               "
//             >
//               <ShieldCheck size={24} strokeWidth={2} />
//             </div>

//             {!collapsed && (
//               <div className="min-w-0 overflow-hidden">
//                 <h2 className="whitespace-nowrap text-[17px] font-extrabold tracking-tight text-slate-800">
//                   Smart<span className="text-blue-600">Hub</span>
//                 </h2>

//                 <p className="mt-0.5 whitespace-nowrap text-[11px] font-medium text-slate-500">
//                   Administration
//                 </p>
//               </div>
//             )}
//           </Link>

//           {/* Collapse button */}

//           <button
//             type="button"
//             onClick={() => setCollapsed((prev) => !prev)}
//             title={
//               collapsed
//                 ? "Mở rộng sidebar"
//                 : "Thu gọn sidebar"
//             }
//             aria-label={
//               collapsed
//                 ? "Mở rộng sidebar"
//                 : "Thu gọn sidebar"
//             }
//             aria-expanded={!collapsed}
//             aria-controls="admin-sidebar-navigation"
//             className="
//               grid h-9 w-9 shrink-0 place-items-center
//               rounded-xl border border-slate-200
//               bg-white text-slate-500
//               transition-all duration-200
//               hover:border-blue-200
//               hover:bg-blue-50
//               hover:text-blue-600
//               active:scale-95
//               focus-visible:outline-2
//               focus-visible:outline-blue-500
//             "
//           >
//             {collapsed ? (
//               <PanelLeftOpen size={19} />
//             ) : (
//               <PanelLeftClose size={19} />
//             )}
//           </button>
//         </div>
//       </div>

//       {/* ========================================
//           NAVIGATION
//       ======================================== */}

//       <nav
//         id="admin-sidebar-navigation"
//         aria-label="Menu quản trị"
//         className={`
//           sidebar-scroll
//           min-h-0 flex-1
//           overflow-x-hidden overflow-y-auto
//           overscroll-y-contain
//           py-4
//           ${collapsed ? "px-3" : "px-3"}
//         `}
//       >
//         <div className="space-y-5">
//           {menuGroups.map((group, groupIndex) => (
//             <div key={group.title}>
//               {/* Group title */}

//               {!collapsed ? (
//                 <div className="mb-2 px-3">
//                   <p
//                     className="
//                       text-[10px] font-bold
//                       uppercase tracking-[0.13em]
//                       text-slate-400
//                     "
//                   >
//                     {group.title}
//                   </p>
//                 </div>
//               ) : (
//                 groupIndex > 0 && (
//                   <div className="mx-2 mb-4 border-t border-slate-200" />
//                 )
//               )}

//               {/* Group items */}

//               <div className="space-y-1">
//                 {group.items.map((item) => {
//                   const Icon = item.icon;

//                   const isParentActive =
//                     isRouteActive(item.href) ||
//                     (item.children?.some((child) =>
//                       isRouteActive(child.href),
//                     ) ?? false);

//                   const isSubmenuOpen =
//                     submenuStates[item.href] ??
//                     isParentActive;

//                   const submenuId = `submenu-${item.href.replace(
//                     /[^a-zA-Z0-9]/g,
//                     "-",
//                   )}`;

//                   return (
//                     <div key={item.href}>
//                       {/* Parent menu */}

//                       <div
//                         className={`
//                           group relative flex min-h-[46px]
//                           items-center rounded-xl
//                           transition-all duration-200
//                           ${
//                             isParentActive
//                               ? "bg-blue-50 text-blue-700"
//                               : "text-slate-600 hover:bg-slate-50 hover:text-blue-600"
//                           }
//                         `}
//                       >
//                         {/* Active indicator */}

//                         {isParentActive && (
//                           <span
//                             className="
//                               absolute bottom-3 left-0 top-3
//                               w-[3px] rounded-r-full
//                               bg-blue-600
//                             "
//                           />
//                         )}

//                         <Link
//                           href={item.href}
//                           title={
//                             collapsed ? item.title : undefined
//                           }
//                           aria-current={
//                             pathname === item.href
//                               ? "page"
//                               : undefined
//                           }
//                           className={`
//                             flex min-w-0 flex-1 items-center
//                             rounded-xl
//                             text-[13px]
//                             focus-visible:outline-2
//                             focus-visible:outline-blue-500
//                             ${
//                               collapsed
//                                 ? "justify-center py-2"
//                                 : "gap-3 py-2 pl-3 pr-2"
//                             }
//                             ${
//                               isParentActive
//                                 ? "font-semibold"
//                                 : "font-medium"
//                             }
//                           `}
//                         >
//                           {/* Menu icon */}

//                           <span
//                             className={`
//                               grid h-9 w-9 shrink-0
//                               place-items-center rounded-lg
//                               transition-all duration-200
//                               motion-safe:group-hover:scale-105
//                               ${
//                                 isParentActive
//                                   ? "bg-blue-100 text-blue-600"
//                                   : "bg-slate-50 text-slate-500 group-hover:bg-white group-hover:text-blue-600"
//                               }
//                             `}
//                           >
//                             <Icon size={18} strokeWidth={1.9} />
//                           </span>

//                           {/* Menu title */}

//                           {!collapsed && (
//                             <span className="min-w-0 flex-1 leading-5">
//                               {item.title}
//                             </span>
//                           )}
//                         </Link>

//                         {/* Submenu toggle */}

//                         {!collapsed && item.children && (
//                           <button
//                             type="button"
//                             aria-label={`${
//                               isSubmenuOpen ? "Đóng" : "Mở"
//                             } ${item.title}`}
//                             aria-expanded={isSubmenuOpen}
//                             aria-controls={submenuId}
//                             onClick={() =>
//                               toggleSubmenu(
//                                 item.href,
//                                 isSubmenuOpen,
//                               )
//                             }
//                             className="
//                               mr-2 grid h-7 w-7 shrink-0
//                               place-items-center rounded-lg
//                               transition-colors
//                               hover:bg-blue-100
//                               hover:text-blue-700
//                               focus-visible:outline-2
//                               focus-visible:outline-blue-500
//                             "
//                           >
//                             <ChevronRight
//                               size={15}
//                               className={`
//                                 transition-transform duration-300
//                                 ${
//                                   isSubmenuOpen
//                                     ? "rotate-90"
//                                     : ""
//                                 }
//                               `}
//                             />
//                           </button>
//                         )}
//                       </div>

//                       {/* ========================================
//                           SUBMENU
//                       ======================================== */}

//                       {!collapsed && item.children && (
//                         <div
//                           id={submenuId}
//                           inert={!isSubmenuOpen}
//                           aria-hidden={!isSubmenuOpen}
//                           className={`
//                             grid transition-[grid-template-rows,opacity]
//                             duration-300 ease-in-out
//                             motion-reduce:transition-none
//                             ${
//                               isSubmenuOpen
//                                 ? "grid-rows-[1fr] opacity-100"
//                                 : "grid-rows-[0fr] opacity-0"
//                             }
//                           `}
//                         >
//                           <div className="min-h-0 overflow-hidden">
//                             <div
//                               className="
//                                 ml-[29px] mt-1 space-y-1
//                                 border-l border-slate-200
//                                 py-1 pl-3
//                               "
//                             >
//                               {item.children.map((child) => {
//                                 const ChildIcon = child.icon;

//                                 const isChildActive =
//                                   isRouteActive(child.href);

//                                 return (
//                                   <Link
//                                     key={child.href}
//                                     href={child.href}
//                                     aria-current={
//                                       isChildActive
//                                         ? "page"
//                                         : undefined
//                                     }
//                                     className={`
//                                       group/child
//                                       relative flex items-center
//                                       gap-2.5 rounded-lg
//                                       px-3 py-2.5
//                                       text-[12px] leading-5
//                                       transition-all duration-200
//                                       ${
//                                         isChildActive
//                                           ? "bg-blue-50 font-semibold text-blue-700"
//                                           : "font-medium text-slate-500 hover:bg-slate-50 hover:text-blue-600"
//                                       }
//                                     `}
//                                   >
//                                     <span
//                                       className="
//                                         absolute -left-3 top-1/2
//                                         h-px w-3 bg-slate-200
//                                       "
//                                     />

//                                     <ChildIcon
//                                       size={15}
//                                       strokeWidth={1.9}
//                                       className="
//                                         shrink-0
//                                         transition-transform
//                                         group-hover/child:scale-110
//                                       "
//                                     />

//                                     <span className="min-w-0 flex-1">
//                                       {child.title}
//                                     </span>

//                                     {isChildActive && (
//                                       <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-blue-500" />
//                                     )}
//                                   </Link>
//                                 );
//                               })}
//                             </div>
//                           </div>
//                         </div>
//                       )}
//                     </div>
//                   );
//                 })}
//               </div>
//             </div>
//           ))}
//         </div>
//       </nav>

//       {/* ========================================
//           FOOTER
//       ======================================== */}

//       <div
//         className={`
//           shrink-0 border-t border-slate-100
//           bg-white
//           ${collapsed ? "p-3" : "p-4"}
//         `}
//       >
//         <div
//           title="SmartHub - Hệ thống quản lý bán lẻ"
//           className={`
//             flex items-center gap-3
//             rounded-xl border border-blue-100
//             bg-gradient-to-br from-slate-50 to-blue-50
//             ${
//               collapsed
//                 ? "justify-center p-2.5"
//                 : "p-3"
//             }
//           `}
//         >
//           <div
//             className="
//               grid h-9 w-9 shrink-0 place-items-center
//               rounded-xl border border-blue-100
//               bg-white text-blue-600 shadow-sm
//             "
//           >
//             <Store size={19} strokeWidth={1.9} />
//           </div>

//           {!collapsed && (
//             <div className="min-w-0 flex-1">
//               <p className="text-xs font-bold text-slate-700">
//                 SmartHub Admin
//               </p>

//               <p className="mt-1 text-[10px] text-slate-500">
//                 Hệ thống quản lý bán lẻ
//               </p>
//             </div>
//           )}
//         </div>
//       </div>

//       {/* ========================================
//           CUSTOM SCROLLBAR
//       ======================================== */}

//       <style>{`
//         .sidebar-scroll {
//           scrollbar-width: thin;
//           scrollbar-color: #cbd5e1 transparent;
//         }

//         .sidebar-scroll::-webkit-scrollbar {
//           width: 5px;
//         }

//         .sidebar-scroll::-webkit-scrollbar-track {
//           background: transparent;
//         }

//         .sidebar-scroll::-webkit-scrollbar-thumb {
//           background: #cbd5e1;
//           border-radius: 10px;
//         }

//         .sidebar-scroll::-webkit-scrollbar-thumb:hover {
//           background: #94a3b8;
//         }
//       `}</style>
//     </aside>
//   );
// }

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import {
  adminInventoryService,
  type WarehouseReference,
} from "@/lib/axios/services/admin-services/inventory_service";

import {
  LayoutDashboard,
  Users,
  ShieldCheck,
  ChevronRight,
  UserPlus,
  PanelLeftClose,
  PanelLeftOpen,
  ContactRound,
  UserCog,
  UserRound,
  ShoppingBag,
  Warehouse,
  Boxes,
  Store,
  Tags,
  Package,
  FolderTree,
  Tag,
  Wallet,
} from "lucide-react";

import type { LucideIcon } from "lucide-react";

// ======================================================
// TYPES
// ======================================================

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

// ======================================================
// MENU CONFIGURATION
// ======================================================

const WAREHOUSE_PATH = "/admin/manage-inventory";

const staticMenuGroups: MenuGroup[] = [
  {
    title: "Tổng quan",
    items: [
      {
        title: "Dashboard",
        href: "/admin/dashboard",
        icon: LayoutDashboard,
      },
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
          {
            title: "Tạo tài khoản nhân viên",
            href: "/admin/create-employee",
            icon: UserPlus,
          },
        ],
      },
      {
        title: "Quản lý nhân viên",
        href: "/admin/manage-employee",
        icon: Users,
      },
      {
        title: "Thông tin nhân viên",
        href: "/admin/employee-information",
        icon: ContactRound,
      },
      {
        title: "Quản lý khách hàng",
        href: "/admin/manage-customer",
        icon: UserRound,
      },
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
          {
            title: "Quản lý danh mục",
            href: "/admin/manage-product/category",
            icon: FolderTree,
          },
          {
            title: "Quản lý thương hiệu",
            href: "/admin/manage-product/brand",
            icon: Tag,
          },
        ],
      },
      {
        title: "Quản lý chi nhánh",
        href: "/admin/manage-branch",
        icon: Store,
      },
      {
        title: "Quản lý kho hàng",
        href: WAREHOUSE_PATH,
        icon: Warehouse,
        children: [],
      },
    ],
  },

  {
    title: "Kinh doanh & dịch vụ",
    items: [
      {
        title: "Quản lý đơn hàng",
        href: "/admin/manage-order",
        icon: ShoppingBag,
      },
      {
        title: "Quản lý khuyến mãi",
        href: "/admin/manage-promotion",
        icon: Tags,
      },
      {
        title: "Quản lý thanh toán",
        href: "/admin/manage-payment",
        icon: Wallet,
      },
      {
        title: "Quản lý bảo hành",
        href: "/admin/manage-warranty",
        icon: ShieldCheck,
      },
    ],
  },
];

// ======================================================
// SIDEBAR COMPONENT
// ======================================================

export default function Sidebar() {
  const pathname = usePathname();

  const [collapsed, setCollapsed] = useState(false);

  const [submenuStates, setSubmenuStates] = useState<
    Record<string, boolean>
  >({});

  // ========================================
  // LOAD ACCESSIBLE WAREHOUSES
  // ========================================

  const [warehouses, setWarehouses] = useState<WarehouseReference[]>([]);
  const [warehouseLoading, setWarehouseLoading] = useState(true);
  const [warehouseError, setWarehouseError] = useState("");
  const [warehouseRefresh, setWarehouseRefresh] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let inFlight = false;

    async function loadWarehouses() {
      if (controller.signal.aborted || inFlight) return;

      inFlight = true;
      setWarehouseLoading(true);
      setWarehouseError("");

      try {
        const response = await adminInventoryService.getWarehouses(
          controller.signal,
        );

        if (controller.signal.aborted) return;

        if (
          !response.success ||
          !Array.isArray(response.data) ||
          !response.data.every(
            (warehouse) =>
              Number.isSafeInteger(warehouse.inventory_id) &&
              warehouse.inventory_id > 0 &&
              typeof warehouse.warehouse_name === "string",
          )
        ) {
          throw new Error("Danh sách kho không hợp lệ.");
        }

        setWarehouses(response.data);
      } catch {
        if (controller.signal.aborted) return;

        // Không giữ danh sách quyền cũ khi không xác minh được quyền.
        setWarehouses([]);
        setWarehouseError("Không thể tải danh sách kho.");
      } finally {
        inFlight = false;
        if (!controller.signal.aborted) {
          setWarehouseLoading(false);
        }
      }
    }

    function handleFocus() {
      void loadWarehouses();
    }

    void loadWarehouses();
    window.addEventListener("focus", handleFocus);

    return () => {
      controller.abort();
      window.removeEventListener("focus", handleFocus);
    };
  }, [pathname, warehouseRefresh]);

  // Chỉ thay submenu quản lý kho; các menu khác giữ nguyên.
  const menuGroups: MenuGroup[] = staticMenuGroups.map((group) => ({
    ...group,
    items: group.items.map((item) =>
      item.href === WAREHOUSE_PATH
        ? {
            ...item,
            children: warehouses.map((warehouse) => ({
              title: warehouse.warehouse_name,
              href: `${WAREHOUSE_PATH}/${warehouse.inventory_id}`,
              icon: Boxes,
            })),
          }
        : item,
    ),
  }));

  // ========================================
  // CHECK ACTIVE ROUTE
  // ========================================

  const isRouteActive = (href: string) => {
    return (
      pathname === href ||
      pathname.startsWith(`${href}/`)
    );
  };

  // ========================================
  // TOGGLE SUBMENU
  // ========================================

  const toggleSubmenu = (
    href: string,
    currentState: boolean,
  ) => {
    setSubmenuStates((prev) => ({
      ...prev,
      [href]: !currentState,
    }));
  };

  // ========================================
  // RENDER
  // ========================================

  return (
    <aside
      className={`
        sticky top-0 z-30
        flex h-dvh min-h-0 shrink-0 self-start flex-col
        border-r border-slate-200
        bg-white
        shadow-[3px_0_20px_rgba(15,23,42,0.025)]
        transition-[width] duration-300 ease-in-out
        motion-reduce:transition-none
        ${collapsed ? "w-[80px]" : "w-[280px]"}
      `}
    >
      {/* ========================================
          HEADER
      ======================================== */}

      <div
        className={`
          shrink-0 border-b border-slate-100
          bg-gradient-to-br from-white to-blue-50/50
          ${collapsed ? "px-3 py-5" : "px-4 py-5"}
        `}
      >
        <div
          className={`
            flex items-center
            ${
              collapsed
                ? "flex-col gap-4"
                : "justify-between gap-2"
            }
          `}
        >
          {/* Logo */}

          <Link
            href="/admin/dashboard"
            title="SmartHub Admin"
            className="group flex min-w-0 items-center gap-3"
          >
            <div
              className="
                grid h-11 w-11 shrink-0 place-items-center
                rounded-2xl
                bg-gradient-to-br from-blue-500 to-blue-700
                text-white
                shadow-md shadow-blue-600/20
                transition-all duration-300
                group-hover:-translate-y-0.5
                group-hover:shadow-lg
              "
            >
              <ShieldCheck size={24} strokeWidth={2} />
            </div>

            {!collapsed && (
              <div className="min-w-0 overflow-hidden">
                <h2 className="whitespace-nowrap text-[17px] font-extrabold tracking-tight text-slate-800">
                  Smart<span className="text-blue-600">Hub</span>
                </h2>

                <p className="mt-0.5 whitespace-nowrap text-[11px] font-medium text-slate-500">
                  Administration
                </p>
              </div>
            )}
          </Link>

          {/* Collapse button */}

          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            title={
              collapsed
                ? "Mở rộng sidebar"
                : "Thu gọn sidebar"
            }
            aria-label={
              collapsed
                ? "Mở rộng sidebar"
                : "Thu gọn sidebar"
            }
            aria-expanded={!collapsed}
            aria-controls="admin-sidebar-navigation"
            className="
              grid h-9 w-9 shrink-0 place-items-center
              rounded-xl border border-slate-200
              bg-white text-slate-500
              transition-all duration-200
              hover:border-blue-200
              hover:bg-blue-50
              hover:text-blue-600
              active:scale-95
              focus-visible:outline-2
              focus-visible:outline-blue-500
            "
          >
            {collapsed ? (
              <PanelLeftOpen size={19} />
            ) : (
              <PanelLeftClose size={19} />
            )}
          </button>
        </div>
      </div>

      {/* ========================================
          NAVIGATION
      ======================================== */}

      <nav
        id="admin-sidebar-navigation"
        aria-label="Menu quản trị"
        className={`
          sidebar-scroll
          min-h-0 flex-1
          overflow-x-hidden overflow-y-auto
          overscroll-y-contain
          py-4
          ${collapsed ? "px-3" : "px-3"}
        `}
      >
        <div className="space-y-5">
          {menuGroups.map((group, groupIndex) => (
            <div key={group.title}>
              {/* Group title */}

              {!collapsed ? (
                <div className="mb-2 px-3">
                  <p
                    className="
                      text-[10px] font-bold
                      uppercase tracking-[0.13em]
                      text-slate-400
                    "
                  >
                    {group.title}
                  </p>
                </div>
              ) : (
                groupIndex > 0 && (
                  <div className="mx-2 mb-4 border-t border-slate-200" />
                )
              )}

              {/* Group items */}

              <div className="space-y-1">
                {group.items.map((item) => {
                  const Icon = item.icon;

                  const isParentActive =
                    isRouteActive(item.href) ||
                    (item.children?.some((child) =>
                      isRouteActive(child.href),
                    ) ?? false);

                  const isSubmenuOpen =
                    submenuStates[item.href] ??
                    isParentActive;

                  const submenuId = `submenu-${item.href.replace(
                    /[^a-zA-Z0-9]/g,
                    "-",
                  )}`;

                  return (
                    <div key={item.href}>
                      {/* Parent menu */}

                      <div
                        className={`
                          group relative flex min-h-[46px]
                          items-center rounded-xl
                          transition-all duration-200
                          ${
                            isParentActive
                              ? "bg-blue-50 text-blue-700"
                              : "text-slate-600 hover:bg-slate-50 hover:text-blue-600"
                          }
                        `}
                      >
                        {/* Active indicator */}

                        {isParentActive && (
                          <span
                            className="
                              absolute bottom-3 left-0 top-3
                              w-[3px] rounded-r-full
                              bg-blue-600
                            "
                          />
                        )}

                        <Link
                          href={item.href}
                          title={
                            collapsed ? item.title : undefined
                          }
                          aria-current={
                            pathname === item.href
                              ? "page"
                              : undefined
                          }
                          className={`
                            flex min-w-0 flex-1 items-center
                            rounded-xl
                            text-[13px]
                            focus-visible:outline-2
                            focus-visible:outline-blue-500
                            ${
                              collapsed
                                ? "justify-center py-2"
                                : "gap-3 py-2 pl-3 pr-2"
                            }
                            ${
                              isParentActive
                                ? "font-semibold"
                                : "font-medium"
                            }
                          `}
                        >
                          {/* Menu icon */}

                          <span
                            className={`
                              grid h-9 w-9 shrink-0
                              place-items-center rounded-lg
                              transition-all duration-200
                              motion-safe:group-hover:scale-105
                              ${
                                isParentActive
                                  ? "bg-blue-100 text-blue-600"
                                  : "bg-slate-50 text-slate-500 group-hover:bg-white group-hover:text-blue-600"
                              }
                            `}
                          >
                            <Icon size={18} strokeWidth={1.9} />
                          </span>

                          {/* Menu title */}

                          {!collapsed && (
                            <span className="min-w-0 flex-1 leading-5">
                              {item.title}
                            </span>
                          )}
                        </Link>

                        {/* Submenu toggle */}

                        {!collapsed && item.children && (
                          <button
                            type="button"
                            aria-label={`${
                              isSubmenuOpen ? "Đóng" : "Mở"
                            } ${item.title}`}
                            aria-expanded={isSubmenuOpen}
                            aria-controls={submenuId}
                            onClick={() =>
                              toggleSubmenu(
                                item.href,
                                isSubmenuOpen,
                              )
                            }
                            className="
                              mr-2 grid h-7 w-7 shrink-0
                              place-items-center rounded-lg
                              transition-colors
                              hover:bg-blue-100
                              hover:text-blue-700
                              focus-visible:outline-2
                              focus-visible:outline-blue-500
                            "
                          >
                            <ChevronRight
                              size={15}
                              className={`
                                transition-transform duration-300
                                ${
                                  isSubmenuOpen
                                    ? "rotate-90"
                                    : ""
                                }
                              `}
                            />
                          </button>
                        )}
                      </div>

                      {/* ========================================
                          SUBMENU
                      ======================================== */}

                      {!collapsed && item.children && (
                        <div
                          id={submenuId}
                          inert={!isSubmenuOpen}
                          aria-hidden={!isSubmenuOpen}
                          className={`
                            grid transition-[grid-template-rows,opacity]
                            duration-300 ease-in-out
                            motion-reduce:transition-none
                            ${
                              isSubmenuOpen
                                ? "grid-rows-[1fr] opacity-100"
                                : "grid-rows-[0fr] opacity-0"
                            }
                          `}
                        >
                          <div className="min-h-0 overflow-hidden">
                            <div
                              className="
                                ml-[29px] mt-1 space-y-1
                                border-l border-slate-200
                                py-1 pl-3
                              "
                            >
                              {item.href === WAREHOUSE_PATH &&
                                item.children.length === 0 && (
                                  <div
                                    className="px-3 py-2 text-xs leading-5 text-slate-500"
                                    role="status"
                                  >
                                    {warehouseLoading ? (
                                      "Đang tải danh sách kho..."
                                    ) : warehouseError ? (
                                      <>
                                        <p>{warehouseError}</p>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setWarehouseRefresh((prev) => prev + 1)
                                          }
                                          className="mt-1 font-semibold text-blue-600 hover:underline"
                                        >
                                          Thử lại
                                        </button>
                                      </>
                                    ) : (
                                      "Không có kho được cấp quyền."
                                    )}
                                  </div>
                                )}

                              {item.children.map((child) => {
                                const ChildIcon = child.icon;

                                const isChildActive =
                                  isRouteActive(child.href);

                                return (
                                  <Link
                                    key={child.href}
                                    href={child.href}
                                    aria-current={
                                      isChildActive
                                        ? "page"
                                        : undefined
                                    }
                                    className={`
                                      group/child
                                      relative flex items-center
                                      gap-2.5 rounded-lg
                                      px-3 py-2.5
                                      text-[12px] leading-5
                                      transition-all duration-200
                                      ${
                                        isChildActive
                                          ? "bg-blue-50 font-semibold text-blue-700"
                                          : "font-medium text-slate-500 hover:bg-slate-50 hover:text-blue-600"
                                      }
                                    `}
                                  >
                                    <span
                                      className="
                                        absolute -left-3 top-1/2
                                        h-px w-3 bg-slate-200
                                      "
                                    />

                                    <ChildIcon
                                      size={15}
                                      strokeWidth={1.9}
                                      className="
                                        shrink-0
                                        transition-transform
                                        group-hover/child:scale-110
                                      "
                                    />

                                    <span className="min-w-0 flex-1">
                                      {child.title}
                                    </span>

                                    {isChildActive && (
                                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-blue-500" />
                                    )}
                                  </Link>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </nav>

      {/* ========================================
          FOOTER
      ======================================== */}

      <div
        className={`
          shrink-0 border-t border-slate-100
          bg-white
          ${collapsed ? "p-3" : "p-4"}
        `}
      >
        <div
          title="SmartHub - Hệ thống quản lý bán lẻ"
          className={`
            flex items-center gap-3
            rounded-xl border border-blue-100
            bg-gradient-to-br from-slate-50 to-blue-50
            ${
              collapsed
                ? "justify-center p-2.5"
                : "p-3"
            }
          `}
        >
          <div
            className="
              grid h-9 w-9 shrink-0 place-items-center
              rounded-xl border border-blue-100
              bg-white text-blue-600 shadow-sm
            "
          >
            <Store size={19} strokeWidth={1.9} />
          </div>

          {!collapsed && (
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-slate-700">
                SmartHub Admin
              </p>

              <p className="mt-1 text-[10px] text-slate-500">
                Hệ thống quản lý bán lẻ
              </p>
            </div>
          )}
        </div>
      </div>

      {/* ========================================
          CUSTOM SCROLLBAR
      ======================================== */}

      <style>{`
        .sidebar-scroll {
          scrollbar-width: thin;
          scrollbar-color: #cbd5e1 transparent;
        }

        .sidebar-scroll::-webkit-scrollbar {
          width: 5px;
        }

        .sidebar-scroll::-webkit-scrollbar-track {
          background: transparent;
        }

        .sidebar-scroll::-webkit-scrollbar-thumb {
          background: #cbd5e1;
          border-radius: 10px;
        }

        .sidebar-scroll::-webkit-scrollbar-thumb:hover {
          background: #94a3b8;
        }
      `}</style>
    </aside>
  );
}
