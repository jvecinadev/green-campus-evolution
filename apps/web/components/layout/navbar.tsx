"use client";

import React from "react";
import Link from "next/link";
import { Leaf, LogOut, Menu, User } from "lucide-react";
import { useAuth } from "@/context/auth-context";
import { NotificationsPopover } from "./notifications-popover";

interface NavbarProps {
  onToggleMobileMenu: () => void;
}

export function Navbar({ onToggleMobileMenu }: NavbarProps) {
  const { user, logout, getRoleHomePath } = useAuth();

  return (
    <header className="sticky top-0 z-30 flex h-16 w-full items-center justify-between bg-brand-blue px-4 text-white shadow-md sm:px-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onToggleMobileMenu}
          aria-label="Open navigation menu"
          className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-white hover:bg-white/10 lg:hidden"
        >
          <Menu className="h-6 w-6" />
        </button>

        <Link
          href={user ? getRoleHomePath(user.role) : "/"}
          className="flex items-center gap-2.5 focus:outline-none focus:ring-2 focus:ring-brand-gold rounded-lg px-1"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-gold text-brand-blue shadow-sm">
            <Leaf className="h-5 w-5 fill-current" />
          </div>
          <div>
            <span className="block text-base font-bold tracking-tight leading-none">
              Green Campus
            </span>
            <span className="block text-[11px] font-medium text-brand-gold">
              Evolution Tracker
            </span>
          </div>
        </Link>
      </div>

      {user && (
        <div className="flex items-center gap-2 sm:gap-4">
          <NotificationsPopover />

          <div className="hidden sm:flex items-center gap-2.5 border-l border-white/20 pl-4">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15">
              <User className="h-4 w-4 text-brand-gold" />
            </div>
            <div className="text-xs">
              <p className="font-semibold leading-none">{user.full_name}</p>
              <p className="mt-0.5 text-[11px] text-brand-gold font-medium">
                {user.role} {user.section_name ? `• ${user.section_name}` : ""}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={logout}
            aria-label="Sign out"
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/20 focus:outline-none focus:ring-2 focus:ring-brand-gold"
          >
            <LogOut className="h-4 w-4" />
            <span className="hidden md:inline">Sign Out</span>
          </button>
        </div>
      )}
    </header>
  );
}