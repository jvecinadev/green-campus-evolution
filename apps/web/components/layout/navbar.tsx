"use client";

import React from "react";
import Link from "next/link";
import { Leaf, LogOut, Menu, ShieldCheck } from "lucide-react";
import { useAuth } from "@/context/auth-context";
import { NotificationsPopover } from "./notifications-popover";

interface NavbarProps {
  onToggleMobileMenu: () => void;
}

export function Navbar({ onToggleMobileMenu }: NavbarProps) {
  const { user, logout, getRoleHomePath } = useAuth();

  return (
    <header className="sticky top-0 z-40 flex h-16 w-full items-center justify-between border-b border-white/15 bg-[#000098] px-3 text-white shadow-md sm:px-6">
      {/* Left: Hamburger (Mobile) + Brand Logo */}
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={onToggleMobileMenu}
          aria-label="Open navigation drawer"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-white/10 text-white transition active:scale-95 hover:bg-white/20 lg:hidden"
        >
          <Menu className="h-5 w-5" />
        </button>

        <Link
          href={user ? getRoleHomePath(user.role) : "/"}
          className="flex items-center gap-2.5 truncate rounded-lg py-1 focus:outline-none focus:ring-2 focus:ring-[#FFD700]"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FFD700] text-[#000098] shadow-sm">
            <Leaf className="h-5 w-5 fill-current" />
          </div>
          <div className="truncate">
            <span className="block truncate text-sm font-extrabold tracking-tight text-white sm:text-base">
              Green Campus
            </span>
            <span className="block truncate text-[10px] font-bold uppercase tracking-wider text-[#FFD700]">
              Evolution Tracker
            </span>
          </div>
        </Link>
      </div>

      {/* Right: Notifications, User Badge & Logout */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        <NotificationsPopover />

        {user && (
          <div className="hidden md:flex items-center gap-2.5 rounded-xl bg-white/10 px-3 py-1.5 border border-white/15">
            <ShieldCheck className="h-4 w-4 text-[#FFD700] shrink-0" />
            <div className="text-xs leading-tight">
              <p className="font-bold text-white truncate max-w-[140px]">
                {user.full_name}
              </p>
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#FFD700]">
                {user.role}
                {user.section_name ? ` • ${user.section_name}` : ""}
              </p>
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={logout}
          aria-label="Sign out"
          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3 text-xs font-bold text-white transition hover:bg-red-600 hover:border-red-500 focus:outline-none focus:ring-2 focus:ring-[#FFD700]"
        >
          <LogOut className="h-4 w-4 text-[#FFD700]" />
          <span className="hidden sm:inline">Sign Out</span>
        </button>
      </div>
    </header>
  );
}