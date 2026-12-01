"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/context/auth-context";
import { NotificationsPopover } from "@/components/layout/notifications-popover";
import { Leaf, LogOut, Menu, Sparkles } from "lucide-react";

interface NavbarProps {
  onToggleMobileMenu?: () => void;
  onOpenMobileMenu?: () => void;
}

export function Navbar({
  onToggleMobileMenu,
  onOpenMobileMenu,
}: NavbarProps) {
  const pathname = usePathname();
  const { user: authenticatedUser, logout: handleSignOut } = useAuth();

  const handleMobileDrawerToggle = onToggleMobileMenu || onOpenMobileMenu;
  const isProfilePageActive = pathname === "/profile";

  const userInitials = (
    authenticatedUser?.full_name ||
    authenticatedUser?.username ||
    "EC"
  )
    .slice(0, 2)
    .toUpperCase();

  return (
    <header className="sticky top-0 z-30 w-full bg-white/90 backdrop-blur-md border-b border-slate-200/80 shadow-2xs">
      {/* Subtle 30% Brand Blue + 10% Gold + Garden Top Accent Ribbon */}
      <div
        aria-hidden="true"
        className="h-1 w-full bg-linear-to-r from-brand-blue via-brand-gold to-garden-foliage"
      />

      <div className="mx-auto flex h-15 max-w-7xl items-center justify-between gap-3 px-3 sm:px-6 lg:px-8">
        {/* Left: Mobile Drawer Trigger + Brand Identity */}
        <div className="flex items-center gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={handleMobileDrawerToggle}
            className="inline-flex lg:hidden h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-brand-blue transition-all hover:bg-brand-blue-light/50 active:scale-95 focus:outline-none focus:ring-2 focus:ring-brand-blue/20"
            aria-label="Toggle navigation menu"
          >
            <Menu className="h-5 w-5" />
          </button>

          <Link
            href="/"
            className="group flex items-center gap-2.5 focus:outline-none"
          >
            {/* 30% Brand Blue Emblem with 10% Gold & Garden Leaf */}
            <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-blue text-brand-gold shadow-xs ring-2 ring-brand-blue/10 transition-transform group-hover:scale-105">
              <Leaf className="h-5 w-5 fill-brand-gold text-brand-gold" />
            </div>

            <div className="leading-tight">
              <span className="block text-sm sm:text-base font-extrabold tracking-tight text-brand-blue">
                Green Campus
              </span>
              <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-garden-foliage">
                <Sparkles className="h-2.5 w-2.5 text-ai-medium" />
                Evolution
              </span>
            </div>
          </Link>
        </div>

        {/* Right: Notifications Capsule, Gamified Player Pill & Sign Out */}
        {authenticatedUser && (
          <div className="flex items-center gap-2 sm:gap-2.5">
            {/* Brand-Blue Capsule keeps NotificationsPopover icon crisp & visible */}
            <div className="flex items-center justify-center rounded-xl bg-brand-blue text-white shadow-2xs">
              <NotificationsPopover />
            </div>

            {/* Clickable Player / User Profile Pill */}
            <Link
              href="/profile"
              title="View My Eco-Passport & Account Settings"
              className={`group flex items-center gap-2.5 rounded-xl border p-1 pr-2.5 transition-all active:scale-[0.98] ${
                isProfilePageActive
                  ? "border-brand-blue bg-brand-blue-light/40 ring-2 ring-brand-blue/15"
                  : "border-slate-200/90 bg-slate-50/70 hover:border-brand-blue/30 hover:bg-white"
              }`}
            >
              {/* Initials Avatar Badge */}
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-gold text-xs font-black text-brand-gold-foreground shadow-2xs ring-1 ring-amber-400/50">
                {userInitials}
              </div>

              <div className="hidden sm:flex flex-col items-start leading-none">
                <span className="max-w-36 truncate text-xs font-extrabold text-slate-900 group-hover:text-brand-blue transition-colors">
                  {authenticatedUser.full_name || authenticatedUser.username}
                </span>
                <span className="mt-1 inline-flex items-center rounded-md bg-brand-blue/10 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-brand-blue">
                  {authenticatedUser.role}
                </span>
              </div>
            </Link>

            {/* Clean Sign Out Button */}
            <button
              type="button"
              onClick={() => handleSignOut()}
              title="Sign out"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 sm:px-3 text-xs font-extrabold text-slate-600 shadow-2xs transition-all hover:border-red-200 hover:bg-red-50 hover:text-ai-low active:scale-95 focus:outline-none focus:ring-2 focus:ring-red-500/20"
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden md:inline">Sign Out</span>
            </button>
          </div>
        )}
      </div>
    </header>
  );
}