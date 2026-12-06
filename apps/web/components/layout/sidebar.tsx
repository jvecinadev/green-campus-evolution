"use client";

import { useEffect, useId, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Award,
  BarChart3,
  Camera,
  ClipboardCheck,
  FileSpreadsheet,
  Flower2,
  History,
  Info,
  Layers3,
  LayoutDashboard,
  Leaf,
  LifeBuoy,
  LogOut,
  Settings2,
  ShieldCheck,
  Sparkles,
  UsersRound,
  X,
  type LucideIcon,
} from "lucide-react";

import { normalizeRole, useAuth } from "@/context/auth-context";
import type { UserRole } from "@/types/api";

interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

interface SidebarProps {
  isOpenMobile: boolean;
  onCloseMobile: () => void;
}

const ROLE_NAV_GROUPS: Record<UserRole, NavGroup[]> = {
  LEARNER: [
    {
      label: "Overview",
      items: [
        {
          label: "Dashboard",
          href: "/learner/dashboard",
          icon: LayoutDashboard,
        },
      ],
    },
    {
      label: "Participation",
      items: [
        { label: "Submit Eco-Log", href: "/learner/submit", icon: Camera },
        { label: "My Quest Logs", href: "/learner/logs", icon: History },
        { label: "Section Feed", href: "/learner/feed", icon: Sparkles },
      ],
    },
    {
      label: "Progress",
      items: [
        {
          label: "Virtual Garden",
          href: "/learner/garden",
          icon: Flower2,
        },
      ],
    },
  ],

  OFFICER: [
    {
      label: "Overview",
      items: [
        {
          label: "Officer Overview",
          href: "/officer/dashboard",
          icon: LayoutDashboard,
        },
      ],
    },
    {
      label: "Verification",
      items: [
        {
          label: "Verification Queue",
          href: "/officer/queue",
          icon: ClipboardCheck,
        },
      ],
    },
  ],

  ADMIN: [
    {
      label: "Overview",
      items: [
        {
          label: "Dashboard & KPIs",
          href: "/admin/dashboard",
          icon: BarChart3,
        },
      ],
    },
    {
      label: "Manage campus",
      items: [
        { label: "Sections", href: "/admin/sections", icon: Layers3 },
        { label: "Users & CSV Import", href: "/admin/users", icon: UsersRound },
        { label: "Certificates", href: "/admin/certificates", icon: Award },
      ],
    },
    {
      label: "Governance",
      items: [
        {
          label: "Reports & Collusion",
          href: "/admin/reports",
          icon: FileSpreadsheet,
        },
        {
          label: "System Settings",
          href: "/admin/settings",
          icon: Settings2,
        },
        {
          label: "Audit Trail",
          href: "/admin/audit",
          icon: ShieldCheck,
        },
      ],
    },
  ],
};

const UTILITY_LINKS: NavItem[] = [
  { label: "Help", href: "/help", icon: LifeBuoy },
  { label: "Privacy Consent", href: "/privacy", icon: ShieldCheck },
  { label: "About", href: "/about", icon: Info },
];

function isRouteActive(pathname: string, href: string) {
  if (pathname === href || pathname.startsWith(`${href}/`)) {
    return true;
  }

  // Review pages belong to the verification queue workflow.
  if (href === "/officer/queue" && pathname.startsWith("/officer/review/")) {
    return true;
  }

  return false;
}

function SidebarBrand() {
  const [logoFailed, setLogoFailed] = useState(false);

  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <span className="relative flex h-9 shrink-0 items-center justify-center">
        {logoFailed ? (
          <Leaf
            className="h-6 w-6 text-[#FFD700]"
            strokeWidth={2.1}
            aria-hidden="true"
          />
        ) : (
          <Image
            src="/images/logo.png"
            alt=""
            width={480}
            height={160}
            draggable={false}
            onError={() => setLogoFailed(true)}
            className="h-full w-auto max-w-[6.5rem] object-contain object-left drop-shadow-[0_1px_2px_rgba(0,0,0,0.35)]"
          />
        )}
      </span>

      <span className="flex min-w-0 flex-col justify-center leading-none">
        <span className="text-[9px] font-black uppercase tracking-[0.18em] text-[#FFD700]">
          Jvecinadev
        </span>
        <span className="mt-1 truncate text-[11px] font-bold tracking-tight text-white">
          Green Campus Evolution
        </span>
      </span>
    </span>
  );
}

export function Sidebar({ isOpenMobile, onCloseMobile }: SidebarProps) {
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const drawerTitleId = useId();

  const panelRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onCloseMobile);

  useEffect(() => {
    onCloseRef.current = onCloseMobile;
  }, [onCloseMobile]);

  const activeRole: UserRole = user?.role
    ? normalizeRole(user.role)
    : pathname.startsWith("/admin")
      ? "ADMIN"
      : pathname.startsWith("/officer")
        ? "OFFICER"
        : "LEARNER";

  const navGroups = ROLE_NAV_GROUPS[activeRole] ?? ROLE_NAV_GROUPS.LEARNER;

  const workspaceLabel =
    activeRole.charAt(0) + activeRole.slice(1).toLowerCase();

  useEffect(() => {
    if (!isOpenMobile) {
      return;
    }

    const panel = panelRef.current;
    const previousOverflow = document.body.style.overflow;
    const previouslyFocused =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    document.body.style.overflow = "hidden";

    const focusTimer = window.setTimeout(() => {
      closeButtonRef.current?.focus({ preventScroll: true });
    }, 30);

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }

      if (event.key !== "Tab" || !panel) {
        return;
      }

      const focusable = Array.from(
        panel.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => element.offsetParent !== null);

      if (focusable.length === 0) {
        event.preventDefault();
        panel.focus({ preventScroll: true });
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (!first || !last) {
        return;
      }

      if (!panel.contains(document.activeElement)) {
        event.preventDefault();
        first.focus();
        return;
      }

      if (
        event.shiftKey &&
        (document.activeElement === first || document.activeElement === panel)
      ) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus({ preventScroll: true });
    };
  }, [isOpenMobile]);

  function renderNavContent() {
    return (
      <div className="flex h-full min-h-0 flex-col bg-[#000098] text-white">
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3">
          <nav
            className="space-y-5 pt-1"
            aria-label={`${workspaceLabel} workspace navigation`}
          >
            {navGroups.map((group) => (
              <div key={group.label}>
                <p className="px-3 pb-2 text-[10px] font-bold uppercase tracking-[0.16em] text-white/60">
                  {group.label}
                </p>

                <ul className="space-y-1" aria-label={group.label}>
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const isActive = isRouteActive(pathname, item.href);

                    return (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          onClick={onCloseMobile}
                          aria-current={isActive ? "page" : undefined}
                          className={`group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD700] focus-visible:ring-offset-2 focus-visible:ring-offset-[#000098] ${
                            isActive
                              ? "bg-[#FFD700] font-bold text-[#000098] shadow-md"
                              : "font-medium text-white/85 hover:bg-white/10 hover:text-white"
                          }`}
                        >
                          <Icon
                            className={`h-5 w-5 shrink-0 ${
                              isActive
                                ? "text-[#000098]"
                                : "text-[#FFD700] transition-transform group-hover:scale-105"
                            }`}
                            strokeWidth={2.2}
                            aria-hidden="true"
                          />

                          <span className="min-w-0 flex-1 truncate">
                            {item.label}
                          </span>

                          {isActive ? (
                            <span
                              aria-hidden="true"
                              className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#000098]"
                            />
                          ) : null}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </nav>
        </div>

        <div className="shrink-0 border-t border-white/15 p-3 pb-4">
          <nav aria-label="Help and information">
            <ul className="space-y-0.5">
              {UTILITY_LINKS.map((item) => {
                const Icon = item.icon;
                const isActive = isRouteActive(pathname, item.href);

                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onCloseMobile}
                      aria-current={isActive ? "page" : undefined}
                      className={`group flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD700] focus-visible:ring-offset-2 focus-visible:ring-offset-[#000098] ${
                        isActive
                          ? "bg-white/10 font-bold text-white"
                          : "font-medium text-white/65 hover:bg-white/10 hover:text-white"
                      }`}
                    >
                      <Icon
                        className={`h-4 w-4 shrink-0 ${
                          isActive
                            ? "text-[#FFD700]"
                            : "text-[#FFD700]/70 transition-colors group-hover:text-[#FFD700]"
                        }`}
                        strokeWidth={2.1}
                        aria-hidden="true"
                      />

                      <span className="min-w-0 flex-1 truncate">
                        {item.label}
                      </span>

                      {isActive ? (
                        <span
                          aria-hidden="true"
                          className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#FFD700]"
                        />
                      ) : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>

          <button
            type="button"
            onClick={() => {
              onCloseMobile();
              void logout();
            }}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-bold text-white transition-colors hover:border-red-500/40 hover:bg-red-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD700] focus-visible:ring-offset-2 focus-visible:ring-offset-[#000098] lg:hidden"
          >
            <LogOut
              className="h-4 w-4 text-[#FFD700]"
              strokeWidth={2.2}
              aria-hidden="true"
            />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      <aside className="hidden border-r border-white/10 bg-[#000098] text-white shadow-[4px_0_24px_-18px_rgba(15,23,42,0.6)] lg:fixed lg:bottom-0 lg:left-0 lg:top-16 lg:z-20 lg:flex lg:w-64 lg:flex-col">
        {renderNavContent()}
      </aside>

      {isOpenMobile ? (
        <div
          className="fixed inset-0 z-50 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-labelledby={drawerTitleId}
        >
          <div
            className="absolute inset-0 bg-slate-950/70 backdrop-blur-[2px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />

          <div
            ref={panelRef}
            tabIndex={-1}
            className="relative flex h-full w-80 max-w-[85vw] flex-col overflow-hidden bg-[#000098] text-white shadow-2xl outline-none"
          >
            <h2 id={drawerTitleId} className="sr-only">
              Navigation menu
            </h2>

            <div className="flex h-16 shrink-0 items-center justify-between gap-3 border-b border-white/15 px-4">
              <Link
                href="/"
                onClick={onCloseMobile}
                className="min-w-0 rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD700] focus-visible:ring-offset-2 focus-visible:ring-offset-[#000098]"
                aria-label="Jvecinadev Green Campus Evolution home"
              >
                <SidebarBrand />
              </Link>

              <button
                ref={closeButtonRef}
                type="button"
                onClick={onCloseMobile}
                aria-label="Close navigation menu"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-white/10 text-white transition-colors hover:bg-white/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD700] focus-visible:ring-offset-2 focus-visible:ring-offset-[#000098] active:scale-95"
              >
                <X className="h-5 w-5" strokeWidth={2.2} aria-hidden="true" />
              </button>
            </div>

            <div className="flex min-h-0 flex-1 flex-col">
              {renderNavContent()}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}