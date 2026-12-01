"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { AlertTriangle, Leaf, Lock, Loader2, ShieldAlert } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api";
import { useAuth } from "@/context/auth-context";
import { toast } from "sonner";

const loginSchema = z.object({
  username: z.string().trim().min(1, "Username is required"),
  password: z.string().min(1, "Password is required"),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export default function LoginPage() {
  const router = useRouter();
  const { refreshUser, getRoleHomePath } = useAuth();
  const [authError, setAuthError] = useState<string | null>(null);
  const [isLockedOut, setIsLockedOut] = useState<boolean>(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (values: LoginFormValues) => {
    setAuthError(null);
    setIsLockedOut(false);

    try {
      await apiFetch("/auth/login", {
        method: "POST",
        body: values,
        skipAuthRefresh: true,
      });

      const me = await refreshUser();
      if (!me) {
        setAuthError("Unable to verify user session after sign-in.");
        return;
      }

      toast.success(`Welcome back, ${me.full_name}!`);

      if (me.must_change_password) {
        router.replace("/change-password");
        return;
      }

      router.replace(getRoleHomePath(me.role));
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 429 || err.code === "ACCOUNT_LOCKED") {
          setIsLockedOut(true);
          setAuthError(
            err.detail ||
              "Your account has been temporarily locked for 15 minutes due to 5 failed sign-in attempts."
          );
          toast.error("Account temporarily locked.");
          return;
        }

        if (err.status === 401) {
          setAuthError("Invalid username or password. Please try again.");
          return;
        }

        setAuthError(err.detail || err.title);
        toast.error(err.detail || err.title);
      } else {
        setAuthError("Unable to connect to the Green Campus server.");
      }
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-linear-to-br from-brand-blue via-brand-blue-muted to-slate-900 px-4 py-12">
      <div className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl border border-white/10">
        <div className="bg-brand-blue px-6 py-8 text-center text-white">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-gold text-brand-blue shadow-lg">
            <Leaf className="h-8 w-8 fill-current" />
          </div>
          <h1 className="mt-4 text-2xl font-extrabold tracking-tight">
            Green Campus Evolution
          </h1>
          <p className="mt-1 text-sm text-brand-gold font-medium">
            Eco-School &amp; Section Action Tracker
          </p>
        </div>

        <form
          onSubmit={handleSubmit(onSubmit)}
          className="space-y-5 p-6 sm:p-8"
          noValidate
        >
          {isLockedOut && (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-xl border-2 border-red-600 bg-red-50 p-4 text-red-900"
            >
              <ShieldAlert className="h-6 w-6 shrink-0 text-red-600 mt-0.5" />
              <div className="text-xs leading-relaxed">
                <p className="font-bold text-sm text-red-800">
                  Account Temporarily Locked
                </p>
                <p className="mt-1">{authError}</p>
              </div>
            </div>
          )}

          {!isLockedOut && authError && (
            <div
              role="alert"
              className="flex items-center gap-2.5 rounded-xl border border-amber-400 bg-amber-50 p-3.5 text-xs font-medium text-amber-950"
            >
              <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" />
              <span>{authError}</span>
            </div>
          )}

          <div>
            <label
              htmlFor="username"
              className="block text-sm font-semibold text-slate-800"
            >
              Username
            </label>
            <input
              id="username"
              type="text"
              autoComplete="username"
              {...register("username")}
              className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 shadow-xs focus:border-brand-blue focus:outline-none focus:ring-2 focus:ring-brand-blue"
              placeholder="e.g. jdelacruz"
            />
            {errors.username && (
              <p className="mt-1 text-xs font-medium text-red-600">
                {errors.username.message}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="password"
              className="block text-sm font-semibold text-slate-800"
            >
              Password
            </label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              {...register("password")}
              className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 shadow-xs focus:border-brand-blue focus:outline-none focus:ring-2 focus:ring-brand-blue"
              placeholder="••••••••"
            />
            {errors.password && (
              <p className="mt-1 text-xs font-medium text-red-600">
                {errors.password.message}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-blue px-4 py-3 text-sm font-bold text-white shadow-md transition hover:bg-brand-blue-hover focus:outline-none focus:ring-2 focus:ring-brand-gold focus:ring-offset-2 disabled:opacity-60"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Signing in...
              </>
            ) : (
              <>
                <Lock className="h-4 w-4 text-brand-gold" />
                Sign In to Green Campus
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}