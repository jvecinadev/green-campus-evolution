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
    <header className="sticky top-0 z-30 h-16 w-full border-b border-white/10 bg-[#000098] text-white shadow-[0_2px_14px_rgba(0,0,0,0.18)]">
      <div className="mx-auto flex h-full w-full items-center justify-between gap-2 px-3 sm:px-5 lg:px-8">
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-2.5">
          {handleMenuClick ? (
            <button
              type="button"
              onClick={handleMenuClick}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-white transition-colors hover:bg-white/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD700] focus-visible:ring-offset-2 focus-visible:ring-offset-[#000098] active:scale-95 lg:hidden sm:h-10 sm:w-10"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" strokeWidth={2.2} aria-hidden="true" />
            </button>
          ) : null}

          <Link
            href="/"
            aria-label="jvecinadev Green Campus Evolution home"
            className="group flex min-w-0 items-center gap-2 rounded-xl px-0.5 py-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD700] focus-visible:ring-offset-2 focus-visible:ring-offset-[#000098] sm:gap-2.5"
          >
            {/* Unframed, oversized logo — no plate around the PNG */}
            <span className="relative flex h-10 shrink-0 items-center justify-center sm:h-14">
              {logoFailed ? (
                <Leaf
                  className="h-6 w-6 text-[#FFD700] sm:h-8 sm:w-8"
                  strokeWidth={2.1}
                  aria-hidden="true"
                />
              ) : (
                <Image
                  src="/images/logo.png"
                  alt=""
                  width={480}
                  height={160}
                  priority
                  draggable={false}
                  sizes="(max-width: 640px) 150px, 260px"
                  onError={() => setLogoFailed(true)}
                  className="h-full w-auto max-w-[9rem] object-contain object-left drop-shadow-[0_1px_2px_rgba(0,0,0,0.35)] transition-transform duration-200 group-hover:scale-[1.02] sm:max-w-[16rem]"
                />
              )}
            </span>

            <span
              aria-hidden="true"
              className="hidden h-8 w-px bg-white/20 sm:block"
            />

            <span className="flex min-w-0 flex-col justify-center leading-none">
              <span className="flex items-center gap-1.5">
                <span className="text-[9px] font-black uppercase tracking-[0.18em] text-[#FFD700] sm:text-[10px]">
                  Jvecinadev
                </span>

                <span
                  aria-hidden="true"
                  className="hidden h-1 w-1 rounded-full bg-[#FFD700] sm:block"
                />
              </span>

              <span className="mt-1 hidden truncate text-[13px] font-bold tracking-tight text-white sm:block">
                Green Campus Evolution
              </span>
            </span>
          </Link>
        </div>

        {user ? (
          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            <NotificationsPopover />

            <span
              aria-hidden="true"
              className="hidden h-8 w-px bg-white/20 md:block"
            />

            <Link
              href="/profile"
              title="View my profile"
              aria-label={`Open profile for ${displayName}`}
              className="flex min-w-0 items-center gap-2.5 rounded-xl py-1 pl-1 transition-colors hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD700] focus-visible:ring-offset-2 focus-visible:ring-offset-[#000098] sm:pl-2"
            >
              <span className="hidden min-w-0 flex-col items-end leading-tight md:flex">
                <span className="max-w-44 truncate text-sm font-bold text-white">
                  {displayName}
                </span>

                {roleLabel ? (
                  <span className="mt-1 rounded bg-[#FFD700] px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-[#000098] sm:text-xs">
                    {roleLabel}
                  </span>
                ) : null}
              </span>

              <span
                aria-hidden="true"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#FFD700] text-[11px] font-black text-[#000098] shadow-sm ring-1 ring-black/10 sm:h-10 sm:w-10 sm:text-xs"
              >
                {initials || <UserRound className="h-4 w-4" strokeWidth={2.4} />}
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