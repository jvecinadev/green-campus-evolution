"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/api";
import { UserMe, UserRole } from "@/types/api";

interface AuthContextValue {
  user: UserMe | null;
  isLoading: boolean;
  refreshUser: () => Promise<UserMe | null>;
  logout: () => Promise<void>;
  getRoleHomePath: (role: UserRole) => string;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function normalizeRole(rawRole: unknown): UserRole {
  const str = String(rawRole || "").toUpperCase();
  if (str.includes("ADMIN")) return "ADMIN";
  if (str.includes("OFFICER")) return "OFFICER";
  return "LEARNER";
}

export function getRoleHomePath(role: UserRole): string {
  switch (role) {
    case "ADMIN":
      return "/admin/dashboard";
    case "OFFICER":
      return "/officer/dashboard";
    case "LEARNER":
    default:
      return "/learner/dashboard";
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserMe | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const router = useRouter();

  const refreshUser = useCallback(async (): Promise<UserMe | null> => {
    try {
      const raw = await apiFetch<Record<string, unknown>>("/me");
      const payload = (raw?.user as Record<string, unknown>) ?? raw;

      const normalizedUser: UserMe = {
        id: Number(payload.id ?? payload.user_id ?? 0),
        username: String(payload.username ?? ""),
        full_name: String(
          payload.full_name ?? payload.username ?? "Green Campus User"
        ),
        role: normalizeRole(payload.role),
        must_change_password: Boolean(payload.must_change_password),
        section_id:
          payload.section_id !== undefined && payload.section_id !== null
            ? Number(payload.section_id)
            : null,
        section_name: payload.section_name
          ? String(payload.section_name)
          : null,
        is_active: payload.is_active !== false,
      };

      setUser(normalizedUser);
      return normalizedUser;
    } catch {
      setUser(null);
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const logout = useCallback(async () => {
    try {
      await apiFetch("/auth/logout", { method: "POST", skipAuthRefresh: true });
    } catch {
      // Clear client state even if request fails
    } finally {
      setUser(null);
      router.replace("/auth/login");
    }
  }, [router]);

  return (
    <AuthContext.Provider
      value={{ user, isLoading, refreshUser, logout, getRoleHomePath }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}