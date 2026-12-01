"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { RoleGuard } from "@/components/layout/role-guard";
import { Navbar } from "@/components/layout/navbar";
import { Sidebar } from "@/components/layout/sidebar";
import { useAuth } from "@/context/auth-context";
import {
  Camera,
  FileCheck2,
  LayoutDashboard,
  Sprout,
  Users,
} from "lucide-react";

interface LearnerDockItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  isExactMatch?: boolean;
  isGardenTheme?: boolean;
}

const LEFT_DOCK_ITEMS: LearnerDockItem[] = [
  {
    label: "Home",
    href: "/learner/dashboard",
    icon: LayoutDashboard,
    isExactMatch: true,
  },
  {
    label: "My Logs",
    href: "/learner/logs",
    icon: FileCheck2,
  },
];

const RIGHT_DOCK_ITEMS: LearnerDockItem[] = [
  {
    label: "Class Feed",
    href: "/learner/feed",
    icon: Users,
  },
  {
    label: "Garden",
    href: "/learner/garden",
    icon: Sprout,
    isGardenTheme: true,
  },
];

export default function ProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] =
    useState<boolean>(false);
  const currentPathname = usePathname();
  const { user: authenticatedUser } = useAuth();

  const isLearnerPortal =
    String(authenticatedUser?.role || "")
      .toUpperCase()
      .includes("LEARNER") || currentPathname.startsWith("/learner");

  const isSubmitQuestActive = currentPathname.startsWith("/learner/submit");

  const checkIsDockItemActive = (item: LearnerDockItem): boolean => {
    if (item.isExactMatch) {
      return currentPathname === item.href;
    }
    return currentPathname.startsWith(item.href);
  };

  return (
    <RoleGuard>
      {/* 60% Neutral Light Canvas */}
      <div className="flex min-h-dvh flex-col bg-slate-50 text-slate-900">
        {/* Top Frosted Header */}
        <Navbar
          onToggleMobileMenu={() =>
            setIsMobileSidebarOpen((previousState) => !previousState)
          }
        />

        {/* Main Body Shell */}
        <div className="flex flex-1">
          <Sidebar
            isOpenMobile={isMobileSidebarOpen}
            onCloseMobile={() => setIsMobileSidebarOpen(false)}
          />

          <main
            className={`min-w-0 flex-1 lg:pl-64 ${
              isLearnerPortal ? "pb-28 lg:pb-10" : "pb-10"
            }`}
          >
            <div className="mx-auto w-full max-w-[1600px] p-4 sm:p-6 lg:p-8">
              {children}
            </div>
          </main>
        </div>

        {/* ===================================================================
            MOBILE-FIRST GAMIFIED BOTTOM NAVIGATION DOCK (LEARNERS ONLY)
        =================================================================== */}
        {isLearnerPortal && (
          <nav
            aria-label="Learner mobile navigation"
            className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200/90 bg-white/95 px-2 pb-2 pt-1.5 backdrop-blur-md shadow-[0_-8px_24px_rgba(0,0,152,0.06)] lg:hidden"
          >
            <div className="mx-auto grid max-w-md grid-cols-5 items-center gap-1">
              {/* Left 2 Dock Tabs (Home, My Logs) */}
              {LEFT_DOCK_ITEMS.map((dockItem) => {
                const DockIcon = dockItem.icon;
                const isActive = checkIsDockItemActive(dockItem);

                return (
                  <Link
                    key={dockItem.href}
                    href={dockItem.href}
                    aria-current={isActive ? "page" : undefined}
                    className={`relative flex flex-col items-center justify-center rounded-2xl py-1.5 text-[11px] font-extrabold transition-all active:scale-95 ${
                      isActive
                        ? "bg-brand-blue-light/65 text-brand-blue"
                        : "text-slate-500 hover:text-slate-900"
                    }`}
                  >
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="absolute -top-1.5 h-1 w-6 rounded-full bg-brand-blue"
                      />
                    )}
                    <DockIcon className="mb-0.5 h-5 w-5" />
                    <span className="truncate">{dockItem.label}</span>
                  </Link>
                );
              })}

              {/* Center 10% Brand Gold Raised Action Button (Log Photo) */}
              <div className="flex justify-center">
                <Link
                  href="/learner/submit"
                  aria-label="Log Eco-Action Photo"
                  aria-current={isSubmitQuestActive ? "page" : undefined}
                  className={`group -mt-6 flex h-14 w-14 flex-col items-center justify-center rounded-2xl bg-brand-gold text-brand-gold-foreground shadow-lg ring-4 ring-white transition-all active:scale-95 ${
                    isSubmitQuestActive
                      ? "ring-brand-blue scale-105 shadow-brand-blue/25"
                      : "hover:bg-brand-gold-hover"
                  }`}
                >
                  <Camera className="h-6 w-6 stroke-[2.5] text-brand-blue transition-transform group-hover:scale-105" />
                  <span className="mt-0.5 text-[9px] font-black uppercase leading-none tracking-wider text-slate-950">
                    Quest
                  </span>
                </Link>
              </div>

              {/* Right 2 Dock Tabs (Class Feed, Virtual Garden) */}
              {RIGHT_DOCK_ITEMS.map((dockItem) => {
                const DockIcon = dockItem.icon;
                const isActive = checkIsDockItemActive(dockItem);

                const activeColorClasses = dockItem.isGardenTheme
                  ? "bg-emerald-50 text-garden-foliage"
                  : "bg-brand-blue-light/65 text-brand-blue";

                const activeIndicatorColor = dockItem.isGardenTheme
                  ? "bg-garden-foliage"
                  : "bg-brand-blue";

                return (
                  <Link
                    key={dockItem.href}
                    href={dockItem.href}
                    aria-current={isActive ? "page" : undefined}
                    className={`relative flex flex-col items-center justify-center rounded-2xl py-1.5 text-[11px] font-extrabold transition-all active:scale-95 ${
                      isActive
                        ? activeColorClasses
                        : "text-slate-500 hover:text-slate-900"
                    }`}
                  >
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className={`absolute -top-1.5 h-1 w-6 rounded-full ${activeIndicatorColor}`}
                      />
                    )}
                    <DockIcon className="mb-0.5 h-5 w-5" />
                    <span className="truncate">{dockItem.label}</span>
                  </Link>
                );
              })}
            </div>
          </nav>
        )}
      </div>
    </RoleGuard>
  );
}