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

export function normalizeRole(rawRole: string): UserRole {
  const upper = rawRole.toUpperCase();
  if (upper === "ADMIN") return "ADMIN";
  if (upper === "OFFICER") return "OFFICER";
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
      const data = await apiFetch<UserMe>("/me");
      const normalizedUser: UserMe = {
        ...data,
        role: normalizeRole(data.role),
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
      // Ignore network errors on logout and clear local state
    } finally {
      setUser(null);
      router.replace("/login");
    }
  }, [router]);

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        refreshUser,
        logout,
        getRoleHomePath,
      }}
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