"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { Leaf, LogOut, Menu, UserRound } from "lucide-react";

import { useAuth } from "@/context/auth-context";
import { NotificationsPopover } from "@/components/layout/notifications-popover";

interface NavbarProps {
  onToggleMobileMenu?: () => void;
  onOpenMobileMenu?: () => void;
}

function getInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);

  if (parts.length === 0) {
    return "";
  }

  const first = parts[0]?.charAt(0) ?? "";
  const last = parts.length > 1 ? (parts[parts.length - 1]?.charAt(0) ?? "") : "";

  return `${first}${last}`.toUpperCase();
}

export function Navbar({
  onToggleMobileMenu,
  onOpenMobileMenu,
}: NavbarProps) {
  const { user, logout } = useAuth();
  const [logoFailed, setLogoFailed] = useState(false);

  const handleMenuClick = onToggleMobileMenu ?? onOpenMobileMenu;

  const fullName =
    typeof user?.full_name === "string" ? user.full_name.trim() : "";
  const username =
    typeof user?.username === "string" ? user.username.trim() : "";
  const displayName = fullName || username || "Account";
  const initials = getInitials(displayName);

  const roleLabel =
    typeof user?.role === "string"
      ? user.role.replace(/_/g, " ").toUpperCase()
      : "";

  return (
    <header className="sticky top-0 z-30 h-16 w-full border-b border-white/15 bg-[#000098] text-white shadow-[0_2px_14px_rgba(0,0,0,0.16)]">
      <div className="flex h-full w-full items-center justify-between gap-2 px-3 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-3">
          {handleMenuClick ? (
            <button
              type="button"
              onClick={handleMenuClick}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/10 text-white transition-colors hover:bg-white/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD700] focus-visible:ring-offset-2 focus-visible:ring-offset-[#000098] active:scale-95 lg:hidden sm:h-10 sm:w-10"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" strokeWidth={2.2} aria-hidden="true" />
            </button>
          ) : null}

          <Link
            href="/"
            aria-label="DTech Green Campus Evolution home"
            className="group flex min-w-0 items-center gap-2 rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD700] focus-visible:ring-offset-2 focus-visible:ring-offset-[#000098]"
          >
            <span className="relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-white/50 sm:h-10 sm:w-10">
              {logoFailed ? (
                <Leaf
                  className="h-5 w-5 text-[#000098]"
                  strokeWidth={2.2}
                  aria-hidden="true"
                />
              ) : (
                <Image
                  src="/images/dtech-logo.png"
                  alt="DTech logo"
                  width={80}
                  height={80}
                  priority
                  onError={() => setLogoFailed(true)}
                  className="h-full w-full object-contain p-0.5"
                />
              )}
            </span>

            <span className="flex min-w-0 flex-col justify-center leading-none">
              <span className="text-[9px] font-black uppercase tracking-[0.18em] text-[#FFD700] sm:text-[10px]">
                DTech
              </span>
              <span className="mt-1 truncate text-[11px] font-bold tracking-tight text-white sm:text-[13px]">
                Green Campus Evolution
              </span>
            </span>
          </Link>
        </div>

        {user ? (
          <div className="flex shrink-0 items-center gap-1 sm:gap-2.5">
            <NotificationsPopover />

            <Link
              href="/profile"
              title="View my profile"
              aria-label={`Open profile for ${displayName}`}
              className="flex min-w-0 items-center gap-2.5 rounded-xl border-l border-white/20 pl-2.5 transition-opacity hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD700] sm:pl-3"
            >
              <span className="hidden min-w-0 flex-col items-end leading-tight md:flex">
                <span className="max-w-44 truncate text-sm font-bold text-white">
                  {displayName}
                </span>

                {roleLabel ? (
                  <span className="mt-0.5 rounded bg-[#FFD700] px-2 py-0.5 text-xs font-bold uppercase tracking-wider text-[#000098]">
                    {roleLabel}
                  </span>
                ) : null}
              </span>

              <span
                aria-hidden="true"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#FFD700] text-[11px] font-black text-[#000098] shadow-sm ring-1 ring-black/10 sm:h-10 sm:w-10 sm:text-xs"
              >
                {initials || (
                  <UserRound className="h-4 w-4" strokeWidth={2.4} />
                )}
              </span>
            </Link>

            <button
              type="button"
              onClick={() => void logout()}
              title="Sign out"
              aria-label="Sign out"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-white/10 text-white transition-colors hover:bg-red-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD700] focus-visible:ring-offset-2 focus-visible:ring-offset-[#000098] active:scale-95 sm:h-10 sm:w-auto sm:gap-2 sm:px-3"
            >
              <LogOut
                className="h-4 w-4 text-[#FFD700]"
                strokeWidth={2.2}
                aria-hidden="true"
              />
              <span className="hidden text-xs font-bold xl:inline">
                Sign out
              </span>
            </button>
          </div>
        ) : null}
      </div>
    </header>
  );
}