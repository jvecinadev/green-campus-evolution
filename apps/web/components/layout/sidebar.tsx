"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Award,
  BarChart3,
  Camera,
  CheckSquare,
  FileSpreadsheet,
  Flower2,
  History,
  Layers,
  LayoutDashboard,
  LogOut,
  Settings,
  ShieldAlert,
  Sparkles,
  User,
  Users,
  X,
} from "lucide-react";
import { useAuth, normalizeRole } from "@/context/auth-context";
import { UserRole } from "@/types/api";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

const ROLE_NAV_ITEMS: Record<UserRole, NavItem[]> = {
  LEARNER: [
    { label: "Dashboard", href: "/learner/dashboard", icon: LayoutDashboard },
    { label: "Submit Eco-Log", href: "/learner/submit", icon: Camera },
    { label: "My Quest Logs", href: "/learner/logs", icon: History },
    { label: "Section Feed", href: "/learner/feed", icon: Sparkles },
    { label: "Virtual Garden", href: "/learner/garden", icon: Flower2 },
  ],
  OFFICER: [
    {
      label: "Officer Overview",
      href: "/officer/dashboard",
      icon: LayoutDashboard,
    },
    { label: "Verification Queue", href: "/officer/queue", icon: CheckSquare },
  ],
  ADMIN: [
    { label: "Dashboard & KPIs", href: "/admin/dashboard", icon: BarChart3 },
    { label: "Sections", href: "/admin/sections", icon: Layers },
    { label: "Users & CSV Import", href: "/admin/users", icon: Users },
    { label: "Certificates", href: "/admin/certificates", icon: Award },
    {
      label: "Reports & Collusion",
      href: "/admin/reports",
      icon: FileSpreadsheet,
    },
    { label: "System Settings", href: "/admin/settings", icon: Settings },
    { label: "Audit Trail", href: "/admin/audit", icon: ShieldAlert },
  ],
};

interface SidebarProps {
  isOpenMobile: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({ isOpenMobile, onCloseMobile }: SidebarProps) {
  const { user, logout } = useAuth();
  const pathname = usePathname();

  const activeRole: UserRole = user?.role
    ? normalizeRole(user.role)
    : pathname.startsWith("/admin")
    ? "ADMIN"
    : pathname.startsWith("/officer")
    ? "OFFICER"
    : "LEARNER";

  const navItems = ROLE_NAV_ITEMS[activeRole] || ROLE_NAV_ITEMS.LEARNER;

  const renderNavContent = () => (
    <div className="flex h-full flex-col justify-between bg-[#000098] text-white">
      <div>
        {/* Polished Top-Left User Profile Block */}
        <div className="p-4 border-b border-white/20">
          <Link
            href="/profile"
            onClick={onCloseMobile}
            className="flex items-center gap-3.5 rounded-xl p-2 transition-colors hover:bg-white/10"
          >
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#FFD700] text-[#000098] shadow-sm">
              <User className="h-5 w-5 stroke-[2.5]" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-white">
                {user?.full_name || "Authenticated User"}
              </p>
              <span className="mt-1 inline-block rounded-md bg-[#FFD700] px-2 py-0.5 text-xs font-bold tracking-wider uppercase text-[#000098]">
                {activeRole}
              </span>
            </div>
          </Link>
        </div>

        {/* Navigation Links */}
        <nav className="space-y-1.5 p-4" aria-label="Sidebar Navigation">
          <p className="px-3 pb-2 text-xs font-bold uppercase tracking-wider text-white/60">
            {activeRole} Menu
          </p>
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive =
              pathname === item.href || pathname.startsWith(`${item.href}/`);

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onCloseMobile}
                aria-current={isActive ? "page" : undefined}
                className={`flex items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-bold transition-all ${
                  isActive
                    ? "bg-[#FFD700] text-[#000098] shadow-md"
                    : "text-white hover:bg-white/10"
                }`}
              >
                <Icon
                  className={`h-5 w-5 shrink-0 ${
                    isActive ? "text-[#000098]" : "text-[#FFD700]"
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Sidebar Footer */}
      <div className="border-t border-white/20 p-4 space-y-3">
        <button
          type="button"
          onClick={() => {
            onCloseMobile();
            logout();
          }}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-bold text-white hover:bg-red-600 lg:hidden"
        >
          <LogOut className="h-4 w-4 text-[#FFD700]" />
          <span>Sign Out</span>
        </button>
        <div className="text-xs text-white/70">
          <p className="font-bold text-[#FFD700]">Asia/Manila (UTC+8)</p>
          <p className="mt-0.5">Green Campus Evolution v1.0</p>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Persistent Sidebar (Sits cleanly below the h-16 top Navbar) */}
      <aside className="hidden lg:fixed lg:top-16 lg:bottom-0 lg:left-0 lg:z-20 lg:flex lg:w-64 lg:flex-col bg-[#000098] text-white shadow-xl border-r border-white/10">
        {renderNavContent()}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {isOpenMobile && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="fixed inset-0 bg-slate-950/65 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative flex w-72 max-w-[85vw] flex-1 flex-col bg-[#000098] text-white shadow-2xl">
            <div className="flex h-16 items-center justify-between border-b border-white/20 px-4">
              <span className="text-xs font-bold uppercase tracking-wider text-[#FFD700]">
                Navigation Menu
              </span>
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close navigation menu"
                className="rounded-lg p-1.5 text-white hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">{renderNavContent()}</div>
          </div>
        </div>
      )}
    </>
  );
}