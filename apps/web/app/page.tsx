"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/auth-context";
import { Loader2 } from "lucide-react";

export default function HomePage() {
  const { user, isLoading, getRoleHomePath } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (isLoading) return;
    if (!user) {
      router.replace("/auth/login");
    } else if (user.must_change_password) {
      router.replace("/auth/change-password");
    } else {
      router.replace(getRoleHomePath(user.role));
    }
  }, [user, isLoading, router, getRoleHomePath]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50">
      <Loader2 className="h-10 w-10 animate-spin text-brand-blue" />
      <p className="mt-3 text-sm font-semibold text-slate-700">
        Loading Green Campus Evolution...
      </p>
    </div>
  );
}