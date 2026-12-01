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
  LayoutDashboard,
  Layers,
  Settings,
  ShieldAlert,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "@/context/auth-context";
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
    { label: "My Logs", href: "/learner/logs", icon: History },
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
  const { user } = useAuth();
  const pathname = usePathname();

  if (!user) return null;

  const navItems = ROLE_NAV_ITEMS[user.role] || [];

  const renderLinks = () => (
    <nav className="space-y-1.5 px-3 py-4" aria-label="Main Navigation">
      {navItems.map((item) => {
        const Icon = item.icon;
        const isActive =
          pathname === item.href || pathname.startsWith(`${item.href}/`);

        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onCloseMobile}
            className={`group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-all ${
              isActive
                ? "bg-brand-gold text-brand-gold-foreground shadow-sm"
                : "text-white/85 hover:bg-white/10 hover:text-white"
            }`}
          >
            <Icon
              className={`h-5 w-5 shrink-0 ${
                isActive ? "text-brand-blue" : "text-brand-gold"
              }`}
            />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );

  return (
    <>
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 lg:pt-16 bg-brand-blue text-white shadow-xl">
        <div className="flex-1 overflow-y-auto">{renderLinks()}</div>
        <div className="border-t border-white/15 p-4 text-xs text-white/70">
          <p className="font-semibold text-brand-gold">Asia/Manila Timezone</p>
          <p className="mt-0.5">WCAG 2.1 AA Compliant</p>
        </div>
      </aside>

      {isOpenMobile && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative flex w-72 max-w-[85vw] flex-1 flex-col bg-brand-blue text-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/15 px-4 py-4">
              <span className="text-base font-bold text-brand-gold">
                Navigation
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
            <div className="flex-1 overflow-y-auto">{renderLinks()}</div>
          </div>
        </div>
      )}
    </>
  );
}