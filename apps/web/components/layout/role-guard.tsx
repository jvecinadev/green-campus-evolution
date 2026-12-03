"use client";

import React, { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/context/auth-context";
import { Loader2 } from "lucide-react";

export function RoleGuard({ children }: { children: React.ReactNode }) {
  const { user, isLoading, getRoleHomePath } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (isLoading) return;

    if (!user) {
      router.replace("/auth/login");
      return;
    }

    if (user.must_change_password && pathname !== "/change-password") {
      router.replace("/auth/change-password");
      return;
    }

    if (pathname.startsWith("/learner") && user.role !== "LEARNER") {
      router.replace(getRoleHomePath(user.role));
    } else if (pathname.startsWith("/officer") && user.role !== "OFFICER") {
      router.replace(getRoleHomePath(user.role));
    } else if (pathname.startsWith("/admin") && user.role !== "ADMIN") {
      router.replace(getRoleHomePath(user.role));
    }
  }, [user, isLoading, pathname, router, getRoleHomePath]);

  if (isLoading || !user) {
    return (
      <div
        className="flex min-h-screen flex-col items-center justify-center bg-slate-50"
        role="status"
        aria-live="polite"
      >
        <Loader2 className="h-10 w-10 animate-spin text-brand-blue" />
        <p className="mt-3 text-sm font-medium text-slate-700">
          Verifying Green Campus session...
        </p>
      </div>
    );
  }

  return <>{children}</>;
}