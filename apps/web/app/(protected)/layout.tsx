"use client";

import React, { useState } from "react";
import { RoleGuard } from "@/components/layout/role-guard";
import { Navbar } from "@/components/layout/navbar";
import { Sidebar } from "@/components/layout/sidebar";

export default function ProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <RoleGuard>
      <div className="min-h-screen bg-slate-50 flex flex-col">
        <Navbar onToggleMobileMenu={() => setMobileMenuOpen(true)} />
        <div className="flex flex-1">
          <Sidebar
            isOpenMobile={mobileMenuOpen}
            onCloseMobile={() => setMobileMenuOpen(false)}
          />
          <main className="flex-1 lg:pl-64 min-w-0">
            <div className="mx-auto max-w-7xl p-4 sm:p-6 lg:p-8">{children}</div>
          </main>
        </div>
      </div>
    </RoleGuard>
  );
}