"use client";

import React, { Suspense, useState } from "react";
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

export default function ProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // usePathname() (here and in Navbar/Sidebar) cannot be resolved while prerendering
  // dynamic routes such as /officer/review/[id], so the shell must sit in Suspense.
  return (
    <Suspense fallback={null}>
      <ProtectedShell>{children}</ProtectedShell>
    </Suspense>
  );
}

function ProtectedShell({ children }: { children: React.ReactNode }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const pathname = usePathname();
  const { user } = useAuth();

  const isLearner =
    String(user?.role || "")
      .toUpperCase()
      .includes("LEARNER") || pathname.startsWith("/learner");

  return (
    <RoleGuard>
      <div className="min-h-screen bg-slate-50 flex flex-col">
        <Navbar
          onToggleMobileMenu={() => setMobileMenuOpen((prev) => !prev)}
        />
        <div className="flex flex-1">
          <Sidebar
            isOpenMobile={mobileMenuOpen}
            onCloseMobile={() => setMobileMenuOpen(false)}
          />
          <main
            className={`flex-1 lg:pl-64 min-w-0 ${
              isLearner ? "pb-24 lg:pb-8" : "pb-8"
            }`}
          >
            <div className="w-full px-4 sm:px-6 lg:px-8 py-6">{children}</div>
          </main>
        </div>

        {/* Mobile Bottom Navigation Bar for Learners */}
        {isLearner && (
          <nav
            aria-label="Learner mobile navigation"
            className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-[#000098] text-white border-t border-white/20 shadow-lg px-2 py-1.5"
          >
            <div className="grid grid-cols-5 items-center max-w-md mx-auto">
              <Link
                href="/learner/dashboard"
                className={`flex flex-col items-center justify-center py-1 rounded-xl text-[11px] font-bold transition-colors ${
                  pathname === "/learner/dashboard"
                    ? "text-[#FFD700]"
                    : "text-white/80 hover:text-white"
                }`}
              >
                <LayoutDashboard className="w-5 h-5 mb-0.5" />
                <span>Home</span>
              </Link>

              <Link
                href="/learner/logs"
                className={`flex flex-col items-center justify-center py-1 rounded-xl text-[11px] font-bold transition-colors ${
                  pathname.startsWith("/learner/logs")
                    ? "text-[#FFD700]"
                    : "text-white/80 hover:text-white"
                }`}
              >
                <FileCheck2 className="w-5 h-5 mb-0.5" />
                <span>My Logs</span>
              </Link>

              <div className="flex justify-center">
                <Link
                  href="/learner/submit"
                  className="flex flex-col items-center justify-center -mt-5 w-14 h-14 rounded-2xl bg-[#FFD700] text-[#000098] shadow-lg border-2 border-white active:scale-95 transition-transform"
                  aria-label="Log Eco-Action Photo"
                >
                  <Camera className="w-6 h-6 stroke-[2.5]" />
                  <span className="text-[9px] font-black uppercase leading-none mt-0.5">
                    Log
                  </span>
                </Link>
              </div>

              <Link
                href="/learner/feed"
                className={`flex flex-col items-center justify-center py-1 rounded-xl text-[11px] font-bold transition-colors ${
                  pathname.startsWith("/learner/feed")
                    ? "text-[#FFD700]"
                    : "text-white/80 hover:text-white"
                }`}
              >
                <Users className="w-5 h-5 mb-0.5" />
                <span>Feed</span>
              </Link>

              <Link
                href="/learner/garden"
                className={`flex flex-col items-center justify-center py-1 rounded-xl text-[11px] font-bold transition-colors ${
                  pathname.startsWith("/learner/garden")
                    ? "text-[#FFD700]"
                    : "text-white/80 hover:text-white"
                }`}
              >
                <Sprout className="w-5 h-5 mb-0.5" />
                <span>Garden</span>
              </Link>
            </div>
          </nav>
        )}
      </div>
    </RoleGuard>
  );
}