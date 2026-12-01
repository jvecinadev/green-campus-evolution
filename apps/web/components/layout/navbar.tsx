"use client";

import React from "react";
import Link from "next/link";
import { useAuth } from "@/context/auth-context";
import { NotificationsPopover } from "@/components/layout/notifications-popover";
import { Leaf, LogOut, Menu, User } from "lucide-react";

interface NavbarProps {
  onToggleMobileMenu?: () => void;
  onOpenMobileMenu?: () => void;
}

export function Navbar({
  onToggleMobileMenu,
  onOpenMobileMenu,
}: NavbarProps) {
  const { user, logout } = useAuth();
  const handleMenuClick = onToggleMobileMenu || onOpenMobileMenu;

  return (
    <header className="sticky top-0 z-30 h-16 w-full bg-[#000098] text-white shadow-md border-b border-white/20">
      <div className="h-full max-w-[1600px] mx-auto px-4 sm:px-6 flex items-center justify-between gap-3">
        {/* Left: Hamburger + Brand */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleMenuClick}
            className="lg:hidden p-2 rounded-xl text-white hover:bg-white/15 active:scale-95 transition-all focus:outline-none focus:ring-2 focus:ring-[#FFD700]"
            aria-label="Toggle navigation menu"
          >
            <Menu className="w-6 h-6" />
          </button>

          <Link
            href="/"
            className="flex items-center gap-2.5 group focus:outline-none"
          >
            <div className="w-9 h-9 rounded-xl bg-[#FFD700] text-[#000098] flex items-center justify-center shadow-sm font-black shrink-0">
              <Leaf className="w-5 h-5 fill-emerald-700 text-emerald-950" />
            </div>
            <div className="leading-tight">
              <span className="font-bold tracking-tight text-sm sm:text-base block text-white">
                Green Campus
              </span>
              <span className="text-xs text-[#FFD700] font-bold tracking-wider uppercase block">
                Evolution
              </span>
            </div>
          </Link>
        </div>

        {/* Right: Notifications, User Identity & Logout */}
        {user && (
          <div className="flex items-center gap-2.5 sm:gap-3">
            <NotificationsPopover />

            <Link
              href="/profile"
              title="View My Profile"
              className="flex items-center gap-2.5 pl-3 border-l border-white/20 hover:opacity-90 transition-opacity"
            >
              <div className="hidden sm:flex flex-col items-end leading-tight">
                <span className="text-sm font-bold text-white truncate max-w-44">
                  {user.full_name || user.username}
                </span>
                <span className="text-xs font-bold tracking-wider px-2 py-0.5 rounded bg-[#FFD700] text-[#000098] uppercase mt-0.5">
                  {user.role}
                </span>
              </div>

              <div className="w-9 h-9 rounded-full bg-[#FFD700] text-[#000098] flex items-center justify-center font-bold shadow-xs">
                <User className="w-4 h-4 stroke-[2.5]" />
              </div>
            </Link>

            <button
              type="button"
              onClick={() => logout()}
              title="Sign out"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-red-600 text-white text-xs font-bold transition-colors focus:outline-none focus:ring-2 focus:ring-[#FFD700]"
            >
              <LogOut className="w-4 h-4 text-[#FFD700]" />
              <span className="hidden md:inline">Logout</span>
            </button>
          </div>
        )}
      </div>
    </header>
  );
}