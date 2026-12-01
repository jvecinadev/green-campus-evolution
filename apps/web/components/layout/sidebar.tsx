"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Award,
  BarChart3,
  Camera,
  CheckSquare,
  ChevronRight,
  Clock,
  FileSpreadsheet,
  Flower2,
  History,
  Layers,
  LayoutDashboard,
  Leaf,
  LogOut,
  Settings,
  ShieldAlert,
  Sparkles,
  UserCircle,
  Users,
  X,
} from "lucide-react";
import { useAuth, normalizeRole } from "@/context/auth-context";
import { UserRole } from "@/types/api";

interface SidebarNavigationItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  badgeText?: string;
}

const ROLE_NAVIGATION_ITEMS: Record<UserRole, SidebarNavigationItem[]> = {
  LEARNER: [
    {
      label: "Dashboard",
      href: "/learner/dashboard",
      icon: LayoutDashboard,
    },
    {
      label: "Submit Eco-Log",
      href: "/learner/submit",
      icon: Camera,
      badgeText: "+XP",
    },
    {
      label: "My Quest Logs",
      href: "/learner/logs",
      icon: History,
    },
    {
      label: "Section Feed",
      href: "/learner/feed",
      icon: Sparkles,
    },
    {
      label: "Virtual Garden",
      href: "/learner/garden",
      icon: Flower2,
    },
  ],
  OFFICER: [
    {
      label: "Officer Overview",
      href: "/officer/dashboard",
      icon: LayoutDashboard,
    },
    {
      label: "Verification Queue",
      href: "/officer/queue",
      icon: CheckSquare,
    },
  ],
  ADMIN: [
    {
      label: "Dashboard & KPIs",
      href: "/admin/dashboard",
      icon: BarChart3,
    },
    {
      label: "Sections",
      href: "/admin/sections",
      icon: Layers,
    },
    {
      label: "Users & CSV Import",
      href: "/admin/users",
      icon: Users,
    },
    {
      label: "Certificates",
      href: "/admin/certificates",
      icon: Award,
    },
    {
      label: "Reports & Collusion",
      href: "/admin/reports",
      icon: FileSpreadsheet,
    },
    {
      label: "System Settings",
      href: "/admin/settings",
      icon: Settings,
    },
    {
      label: "Audit Trail",
      href: "/admin/audit",
      icon: ShieldAlert,
    },
  ],
};

const ROLE_PORTAL_LABELS: Record<UserRole, string> = {
  LEARNER: "Learner Eco-Portal",
  OFFICER: "Eco-Officer Workspace",
  ADMIN: "Administration Console",
};

interface SidebarProps {
  isOpenMobile: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({ isOpenMobile, onCloseMobile }: SidebarProps) {
  const { user: authenticatedUser, logout: handleSignOut } = useAuth();
  const currentPathname = usePathname();

  const resolvedUserRole: UserRole = authenticatedUser?.role
    ? normalizeRole(authenticatedUser.role)
    : currentPathname.startsWith("/admin")
    ? "ADMIN"
    : currentPathname.startsWith("/officer")
    ? "OFFICER"
    : "LEARNER";

  const navigationLinks =
    ROLE_NAVIGATION_ITEMS[resolvedUserRole] || ROLE_NAVIGATION_ITEMS.LEARNER;

  const userInitials = (
    authenticatedUser?.full_name ||
    authenticatedUser?.username ||
    "EC"
  )
    .slice(0, 2)
    .toUpperCase();

  const isProfileActive = currentPathname === "/profile";

  const renderSidebarBody = () => (
    <div className="flex h-full flex-col justify-between bg-white text-slate-900">
      {/* Top Section: Identity Card + Role Navigation */}
      <div className="space-y-5 p-4">
        {/* Compact User Identity Card */}
        <Link
          href="/profile"
          onClick={onCloseMobile}
          className={`group flex items-center justify-between gap-3 rounded-2xl border p-3 transition-all ${
            isProfileActive
              ? "border-brand-blue bg-brand-blue-light/40 ring-2 ring-brand-blue/10"
              : "border-slate-200/80 bg-slate-50/70 hover:border-brand-blue/30 hover:bg-white"
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-blue text-xs font-black text-brand-gold shadow-2xs">
              {userInitials}
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-extrabold text-slate-900 group-hover:text-brand-blue transition-colors">
                {authenticatedUser?.full_name || "Authenticated User"}
              </p>
              <span className="mt-0.5 inline-flex items-center rounded-md bg-brand-gold/40 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-900">
                {resolvedUserRole}
              </span>
            </div>
          </div>
          <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 group-hover:translate-x-0.5 group-hover:text-brand-blue transition-transform" />
        </Link>

        {/* Primary Navigation List */}
        <nav className="space-y-1" aria-label="Sidebar Navigation">
          <div className="px-3 pb-1.5 flex items-center justify-between">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
              {ROLE_PORTAL_LABELS[resolvedUserRole]}
            </span>
          </div>

          {navigationLinks.map((navItem) => {
            const NavIcon = navItem.icon;
            const isRouteActive =
              currentPathname === navItem.href ||
              currentPathname.startsWith(`${navItem.href}/`);

            return (
              <Link
                key={navItem.href}
                href={navItem.href}
                onClick={onCloseMobile}
                aria-current={isRouteActive ? "page" : undefined}
                className={`group relative flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-bold transition-all ${
                  isRouteActive
                    ? "bg-brand-blue text-white shadow-sm shadow-brand-blue/15"
                    : "text-slate-600 hover:bg-slate-100/80 hover:text-slate-950"
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <NavIcon
                    className={`h-4 w-4 shrink-0 transition-colors ${
                      isRouteActive
                        ? "text-brand-gold"
                        : "text-slate-400 group-hover:text-brand-blue"
                    }`}
                  />
                  <span className="truncate">{navItem.label}</span>
                </div>

                {/* 10% Gold Accent Badge or Active Indicator Dot */}
                {navItem.badgeText ? (
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[10px] font-black uppercase ${
                      isRouteActive
                        ? "bg-brand-gold text-brand-gold-foreground"
                        : "bg-brand-gold/35 text-slate-900"
                    }`}
                  >
                    {navItem.badgeText}
                  </span>
                ) : isRouteActive ? (
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 rounded-full bg-brand-gold"
                  />
                ) : null}
              </Link>
            );
          })}
        </nav>

        {/* Secondary Account Section */}
        <div className="pt-2 border-t border-slate-100">
          <p className="px-3 pb-1.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
            Account
          </p>
          <Link
            href="/profile"
            onClick={onCloseMobile}
            className={`group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-bold transition-all ${
              isProfileActive
                ? "bg-brand-blue text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-100/80 hover:text-slate-950"
            }`}
          >
            <UserCircle
              className={`h-4 w-4 shrink-0 ${
                isProfileActive
                  ? "text-brand-gold"
                  : "text-slate-400 group-hover:text-brand-blue"
              }`}
            />
            <span className="truncate">My Eco-Passport</span>
          </Link>
        </div>
      </div>

      {/* Bottom Section: System Timezone Info & Mobile Sign Out */}
      <div className="border-t border-slate-200/80 bg-slate-50/60 p-4 space-y-3">
        <button
          type="button"
          onClick={() => {
            onCloseMobile();
            handleSignOut();
          }}
          className="flex lg:hidden w-full items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50/70 px-4 py-2.5 text-xs font-extrabold text-ai-low transition-colors hover:bg-red-100"
        >
          <LogOut className="h-4 w-4" />
          <span>Sign Out</span>
        </button>

        <div className="flex items-center justify-between text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-600">
            <Clock className="h-3.5 w-3.5 text-garden-foliage" />
            Asia/Manila (UTC+8)
          </span>
          <span className="font-bold text-brand-blue">v1.0</span>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* =====================================================================
          DESKTOP SIDEBAR: SITS STRICTLY BELOW NAVBAR (top-16, z-20)
      ===================================================================== */}
      <aside
        aria-label="Desktop Sidebar"
        className="hidden lg:fixed lg:top-16 lg:bottom-0 lg:left-0 lg:z-20 lg:flex lg:w-64 lg:flex-col border-r border-slate-200/80 bg-white"
      >
        {renderSidebarBody()}
      </aside>

      {/* =====================================================================
          MOBILE SLIDE-OVER DRAWER (z-50 when opened)
      ===================================================================== */}
      {isOpenMobile && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile Navigation Drawer"
        >
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs transition-opacity"
            onClick={onCloseMobile}
            aria-hidden="true"
          />

          {/* Slide-over Panel */}
          <div className="relative flex w-72 max-w-[85vw] flex-1 flex-col bg-white shadow-2xl">
            {/* Drawer Top Header */}
            <div className="flex h-16 items-center justify-between border-b border-slate-200/80 px-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-blue text-brand-gold">
                  <Leaf className="h-4 w-4 fill-current" />
                </div>
                <span className="text-sm font-extrabold tracking-tight text-brand-blue">
                  Green Campus
                </span>
              </div>

              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close navigation menu"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto">{renderSidebarBody()}</div>
          </div>
        </div>
      )}
    </>
  );
}