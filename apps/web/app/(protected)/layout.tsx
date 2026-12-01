"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { RoleGuard } from "@/components/layout/role-guard";
import { Navbar } from "@/components/layout/navbar";
import { Sidebar } from "@/components/layout/sidebar";
import { useAuth } from "@/context/auth-context";
import {
  LayoutDashboard,
  Camera,
  FileCheck2,
  Users,
  Sprout,
} from "lucide-react";

export default function ProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const pathname = usePathname();
  const { user } = useAuth();

  const isLearner =
    user?.role === "LEARNER" || pathname.startsWith("/learner");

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
            <div className="mx-auto max-w-7xl p-4 sm:p-6 lg:p-8">
              {children}
            </div>
          </main>
        </div>

        {/* Native-style Mobile Bottom Navigation Bar for Learners */}
        {isLearner && (
          <nav
            aria-label="Learner mobile navigation"
            className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 shadow-[0_-4px_12px_rgba(0,0,0,0.06)] px-2 py-1.5"
          >
            <div className="grid grid-cols-5 items-center max-w-md mx-auto">
              <Link
                href="/learner/dashboard"
                className={`flex flex-col items-center justify-center py-1 rounded-xl text-[11px] font-bold transition-colors ${
                  pathname === "/learner/dashboard"
                    ? "text-[#000098]"
                    : "text-slate-500 hover:text-slate-900"
                }`}
              >
                <LayoutDashboard className="w-5 h-5 mb-0.5" />
                <span>Home</span>
              </Link>

              <Link
                href="/learner/logs"
                className={`flex flex-col items-center justify-center py-1 rounded-xl text-[11px] font-bold transition-colors ${
                  pathname.startsWith("/learner/logs")
                    ? "text-[#000098]"
                    : "text-slate-500 hover:text-slate-900"
                }`}
              >
                <FileCheck2 className="w-5 h-5 mb-0.5" />
                <span>My Logs</span>
              </Link>

              {/* Center Raised Gold CTA Button */}
              <div className="flex justify-center">
                <Link
                  href="/learner/submit"
                  className="flex flex-col items-center justify-center -mt-5 w-14 h-14 rounded-2xl bg-[#FFD700] text-slate-950 shadow-lg border-2 border-white active:scale-95 transition-transform"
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
                    ? "text-[#000098]"
                    : "text-slate-500 hover:text-slate-900"
                }`}
              >
                <Users className="w-5 h-5 mb-0.5" />
                <span>Feed</span>
              </Link>

              <Link
                href="/learner/garden"
                className={`flex flex-col items-center justify-center py-1 rounded-xl text-[11px] font-bold transition-colors ${
                  pathname.startsWith("/learner/garden")
                    ? "text-[#000098]"
                    : "text-slate-500 hover:text-slate-900"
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