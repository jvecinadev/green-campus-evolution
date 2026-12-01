"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Camera, Flower2, History, LayoutDashboard, Sparkles } from "lucide-react";
import { RoleGuard } from "@/components/layout/role-guard";
import { Navbar } from "@/components/layout/navbar";
import { Sidebar } from "@/components/layout/sidebar";
import { useAuth } from "@/context/auth-context";

export default function ProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { user } = useAuth();
  const pathname = usePathname();

  const isLearner = user?.role === "LEARNER" || pathname.startsWith("/learner");

  return (
    <RoleGuard>
      <div className="min-h-screen bg-slate-50 flex flex-col">
        <Navbar onToggleMobileMenu={() => setMobileMenuOpen(true)} />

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
            <div className="mx-auto max-w-5xl p-3.5 sm:p-6 lg:p-8">
              {children}
            </div>
          </main>
        </div>

        {/* Native App Bottom Navigation Bar for Learners on Mobile (< lg) */}
        {isLearner && (
          <nav
            aria-label="Learner Mobile Navigation"
            className="fixed bottom-0 inset-x-0 z-40 flex h-16 items-center justify-around border-t border-slate-200 bg-white px-2 shadow-[0_-4px_20px_rgba(0,0,0,0.08)] lg:hidden"
          >
            <Link
              href="/learner/dashboard"
              className={`flex flex-col items-center justify-center gap-0.5 px-2 py-1 text-[11px] font-bold transition ${
                pathname === "/learner/dashboard"
                  ? "text-[#000098]"
                  : "text-slate-400 hover:text-slate-700"
              }`}
            >
              <LayoutDashboard className="h-5 w-5" />
              <span>Home</span>
            </Link>

            <Link
              href="/learner/logs"
              className={`flex flex-col items-center justify-center gap-0.5 px-2 py-1 text-[11px] font-bold transition ${
                pathname.startsWith("/learner/logs")
                  ? "text-[#000098]"
                  : "text-slate-400 hover:text-slate-700"
              }`}
            >
              <History className="h-5 w-5" />
              <span>My Logs</span>
            </Link>

            {/* Center Raised Gold Camera Action Button */}
            <Link
              href="/learner/submit"
              aria-label="Submit Eco-Log Photo"
              className="-mt-6 flex flex-col items-center justify-center"
            >
              <div
                className={`flex h-14 w-14 items-center justify-center rounded-full border-4 border-white shadow-lg transition active:scale-95 ${
                  pathname === "/learner/submit"
                    ? "bg-[#000098] text-[#FFD700]"
                    : "bg-[#FFD700] text-[#000098]"
                }`}
              >
                <Camera className="h-6 w-6 stroke-[2.5]" />
              </div>
              <span className="mt-0.5 text-[10px] font-extrabold text-[#000098]">
                Log Photo
              </span>
            </Link>

            <Link
              href="/learner/feed"
              className={`flex flex-col items-center justify-center gap-0.5 px-2 py-1 text-[11px] font-bold transition ${
                pathname.startsWith("/learner/feed")
                  ? "text-[#000098]"
                  : "text-slate-400 hover:text-slate-700"
              }`}
            >
              <Sparkles className="h-5 w-5" />
              <span>Feed</span>
            </Link>

            <Link
              href="/learner/garden"
              className={`flex flex-col items-center justify-center gap-0.5 px-2 py-1 text-[11px] font-bold transition ${
                pathname.startsWith("/learner/garden")
                  ? "text-emerald-700"
                  : "text-slate-400 hover:text-slate-700"
              }`}
            >
              <Flower2 className="h-5 w-5" />
              <span>Garden</span>
            </Link>
          </nav>
        )}
      </div>
    </RoleGuard>
  );
}