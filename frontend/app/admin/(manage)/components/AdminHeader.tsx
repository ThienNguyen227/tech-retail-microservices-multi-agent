
"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createPortal } from "react-dom";

import {
  Store,
  User,
  LogOut,
  ChevronRight,
  ShieldCheck,
  LoaderCircle,
  X,
} from "lucide-react";

import { clearAccessToken } from "@/lib/access_token/access_token";
import { adminUserService } from "@/lib/axios/services/admin-services/user_service";

export default function AdminHeader() {
  const router = useRouter();

  const [userName, setUserName] = useState("");
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  // ======================================================
  // 1. SYNC USERNAME
  // ======================================================

  useEffect(() => {
    function syncUserName() {
      setUserName(
        sessionStorage.getItem("userName") ?? "",
      );
    }

    syncUserName();

    window.addEventListener(
      "admin-profile-updated",
      syncUserName,
    );

    return () => {
      window.removeEventListener(
        "admin-profile-updated",
        syncUserName,
      );
    };
  }, []);

  // ======================================================
  // 2. HANDLE ESCAPE KEY
  // ======================================================

  useEffect(() => {
    if (!showLogoutModal) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isLoggingOut) {
        setShowLogoutModal(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [showLogoutModal, isLoggingOut]);

  // ======================================================
  // 3. LOGOUT
  // ======================================================

  async function handleLogout() {
    if (isLoggingOut) return;

    setIsLoggingOut(true);

    try {
      await adminUserService.logout();
    } catch (error) {
      console.error("ADMIN LOGOUT ERROR:", error);
    } finally {
      const keys = [
        "userName",
        "userId",
        "adminSessionId",
      ];

      clearAccessToken();

      keys.forEach((key) => {
        localStorage.removeItem(key);
        sessionStorage.removeItem(key);
      });

      setUserName("");
      setShowLogoutModal(false);

      router.replace("/admin/login");
    }
  }

  // ======================================================
  // 4. AVATAR INITIALS
  // ======================================================

  const avatarInitials = userName
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(-2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");

  // ======================================================
  // 5. RENDER
  // ======================================================

  return (
    <>
      <header
        className="
          sticky top-0 z-50
          shrink-0
          border-b border-slate-200
          bg-white/95
          shadow-[0_2px_12px_rgba(15,23,42,0.025)]
          backdrop-blur-xl
        "
      >
        <div
          className="
            mx-auto flex h-[72px]
            w-full items-center justify-between
            gap-3 px-4 sm:px-6 lg:px-8
          "
        >
          {/* ========================================
              LOGO
          ======================================== */}

          <Link
            href="/admin/dashboard"
            className="group flex min-w-0 items-center gap-3"
          >
            <div
              className="
                relative grid h-11 w-11
                shrink-0 place-items-center
                overflow-hidden rounded-2xl
                bg-gradient-to-br
                from-blue-500 to-blue-700
                text-white
                shadow-md shadow-blue-600/20
                transition-all duration-300
                motion-safe:group-hover:-translate-y-0.5
                group-hover:shadow-lg
              "
            >
              <div
                className="
                  pointer-events-none absolute
                  -right-3 -top-3 h-10 w-10
                  rounded-full bg-white/15
                "
              />

              <Store
                size={23}
                strokeWidth={2}
                className="relative"
              />
            </div>

            <div className="min-w-0">
              <p
                className="
                  whitespace-nowrap
                  text-xl font-extrabold
                  tracking-tight text-slate-800
                "
              >
                Smart
                <span className="text-blue-600">
                  Hub
                </span>
              </p>

              <p
                className="
                  mt-0.5 whitespace-nowrap
                  text-[10px] font-medium
                  tracking-wide text-slate-500
                "
              >
                Administration Console
              </p>
            </div>
          </Link>

          {/* ========================================
              CENTER INFORMATION
          ======================================== */}

          <div
            className="
              hidden min-w-0 flex-1
              justify-center xl:flex
            "
          >
            <div className="text-center">
              <p className="text-sm font-semibold text-slate-700">
                Hệ thống quản trị bán lẻ
              </p>

              <p className="mt-1 text-xs text-slate-400">
                Quản lý và theo dõi hoạt động kinh doanh
              </p>
            </div>
          </div>

          {/* ========================================
              ADMIN INFORMATION
          ======================================== */}

          <div className="flex shrink-0 items-center gap-2 sm:gap-4">

            {/* Admin role */}

            <div
              className="
                hidden items-center gap-2
                rounded-xl border border-blue-100
                bg-blue-50/70 px-3 py-2
                lg:flex
              "
            >
              <ShieldCheck
                size={17}
                strokeWidth={2}
                className="text-blue-600"
              />

              <span className="text-xs font-semibold text-blue-700">
                Quản trị viên
              </span>
            </div>

            {/* Divider */}

            <div className="hidden h-8 w-px bg-slate-200 lg:block" />

            {/* ========================================
                USER PROFILE
            ======================================== */}

            {userName && (
              <Link
                href="/admin/profile"
                aria-label="Thông tin tài khoản"
                title={userName}
                className="
                  group flex items-center
                  gap-3 rounded-xl
                  px-2 py-1.5
                  transition-all duration-200
                  hover:bg-blue-50/70
                  focus-visible:outline-2
                  focus-visible:outline-blue-500
                "
              >
                {/* Avatar */}

                <div
                  className="
                    grid h-10 w-10
                    shrink-0 place-items-center
                    rounded-xl border border-blue-100
                    bg-gradient-to-br
                    from-blue-50 to-blue-100
                    text-sm font-bold text-blue-700
                    transition-transform duration-200
                    motion-safe:group-hover:scale-105
                  "
                >
                  {avatarInitials || <User size={19} />}
                </div>

                {/* Username */}

                <div className="hidden max-w-[160px] sm:block">
                  <p className="text-[11px] font-medium text-slate-400">
                    Xin chào,
                  </p>

                  <p
                    className="
                      mt-0.5 truncate text-sm
                      font-bold text-slate-700
                      transition-colors
                      group-hover:text-blue-600
                    "
                  >
                    {userName}
                  </p>
                </div>

                <ChevronRight
                  size={16}
                  className="
                    hidden shrink-0 text-slate-400
                    transition-all
                    group-hover:translate-x-0.5
                    group-hover:text-blue-600
                    sm:block
                  "
                />
              </Link>
            )}

            {/* Divider */}

            <div className="hidden h-8 w-px bg-slate-200 sm:block" />

            {/* ========================================
                LOGOUT BUTTON
            ======================================== */}

            <button
              type="button"
              onClick={() => setShowLogoutModal(true)}
              disabled={isLoggingOut}
              aria-label="Đăng xuất"
              title="Đăng xuất"
              className="
                group flex h-10 items-center
                justify-center gap-2
                rounded-xl border border-slate-200
                bg-white px-3
                text-slate-500
                transition-all duration-200
                hover:border-rose-200
                hover:bg-rose-50
                hover:text-rose-600
                active:scale-95
                disabled:cursor-not-allowed
                disabled:opacity-50
                focus-visible:outline-2
                focus-visible:outline-rose-500
              "
            >
              <LogOut
                size={18}
                strokeWidth={1.9}
                className="
                  shrink-0 transition-transform
                  group-hover:translate-x-0.5
                "
              />

              <span className="hidden text-xs font-semibold md:inline">
                Đăng xuất
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* ========================================
          LOGOUT CONFIRMATION MODAL
      ======================================== */}

      {showLogoutModal &&
        createPortal(
          <div
            onClick={() => {
              if (!isLoggingOut) {
                setShowLogoutModal(false);
              }
            }}
            className="
              admin-modal-overlay
              fixed inset-0 z-[9999]
              flex items-center justify-center
              bg-slate-900/35
              p-4 backdrop-blur-[3px]
            "
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="logout-title"
              aria-describedby="logout-description"
              aria-busy={isLoggingOut}
              onClick={(event) => event.stopPropagation()}
              className="
                admin-logout-modal
                relative w-full max-w-[420px]
                overflow-hidden rounded-2xl
                border border-slate-200
                bg-white shadow-2xl shadow-slate-900/15
              "
            >
              {/* Modal Header */}

              <div
                className="
                  flex items-center justify-between
                  border-b border-slate-100
                  bg-slate-50/70 px-5 py-4
                "
              >
                <div className="flex items-center gap-3">
                  <span
                    className="
                      grid h-10 w-10
                      place-items-center rounded-xl
                      border border-slate-200
                      bg-white text-slate-600
                    "
                  >
                    <LogOut size={19} />
                  </span>

                  <h2
                    id="logout-title"
                    className="text-base font-bold text-slate-800"
                  >
                    Xác nhận đăng xuất
                  </h2>
                </div>

                <button
                  type="button"
                  disabled={isLoggingOut}
                  onClick={() => setShowLogoutModal(false)}
                  aria-label="Đóng cửa sổ"
                  className="
                    grid h-8 w-8 place-items-center
                    rounded-lg text-slate-400
                    transition-colors
                    hover:bg-slate-200
                    hover:text-slate-700
                    disabled:opacity-50
                  "
                >
                  <X size={19} />
                </button>
              </div>

              {/* Modal Body */}

              <div className="px-6 py-8 text-center">
                <div
                  className="
                    mx-auto mb-5 grid
                    h-[76px] w-[76px]
                    place-items-center rounded-[24px]
                    border border-rose-100
                    bg-rose-50 text-rose-500
                  "
                >
                  <LogOut size={32} strokeWidth={1.7} />
                </div>

                <h3 className="text-lg font-bold text-slate-800">
                  Đăng xuất khỏi hệ thống?
                </h3>

                <p
                  id="logout-description"
                  className="
                    mx-auto mt-2 max-w-[300px]
                    text-sm leading-6 text-slate-500
                  "
                >
                  Bạn sẽ cần đăng nhập lại để tiếp tục
                  sử dụng hệ thống quản trị.
                </p>
              </div>

              {/* Modal Footer */}

              <div
                className="
                  flex items-center gap-3
                  border-t border-slate-100
                  bg-slate-50/70 px-5 py-4
                "
              >
                <button
                  type="button"
                  autoFocus
                  disabled={isLoggingOut}
                  onClick={() => setShowLogoutModal(false)}
                  className="
                    flex h-11 flex-1 items-center
                    justify-center rounded-xl
                    border border-slate-300
                    bg-white text-sm font-semibold
                    text-slate-600
                    shadow-sm transition-all
                    hover:bg-slate-100
                    active:scale-[0.98]
                    disabled:cursor-not-allowed
                    disabled:opacity-50
                  "
                >
                  Hủy bỏ
                </button>

                <button
                  type="button"
                  disabled={isLoggingOut}
                  onClick={handleLogout}
                  className="
                    flex h-11 flex-1 items-center
                    justify-center gap-2 rounded-xl
                    bg-rose-600 text-sm
                    font-semibold text-white
                    shadow-sm shadow-rose-600/15
                    transition-all
                    hover:bg-rose-700
                    active:scale-[0.98]
                    disabled:cursor-not-allowed
                    disabled:opacity-70
                  "
                >
                  {isLoggingOut ? (
                    <>
                      <LoaderCircle
                        size={17}
                        className="animate-spin"
                      />
                      Đang đăng xuất...
                    </>
                  ) : (
                    <>
                      <LogOut size={17} />
                      Đăng xuất
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}

      {/* ========================================
          ANIMATION
      ======================================== */}

      <style>{`
        .admin-modal-overlay {
          animation: adminOverlayEnter 180ms ease-out;
        }

        .admin-logout-modal {
          animation: adminModalEnter 250ms
            cubic-bezier(0.16, 1, 0.3, 1);
        }

        @keyframes adminOverlayEnter {
          from {
            opacity: 0;
          }

          to {
            opacity: 1;
          }
        }

        @keyframes adminModalEnter {
          from {
            opacity: 0;
            transform: translateY(12px) scale(0.97);
          }

          to {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }

        @media (prefers-reduced-motion: reduce) {
          .admin-modal-overlay,
          .admin-logout-modal {
            animation: none;
          }
        }
      `}</style>
    </>
  );
}
