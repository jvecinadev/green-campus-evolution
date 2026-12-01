"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import {
  AlertTriangle,
  Leaf,
  Lock,
  Loader2,
  ShieldAlert,
  User,
  KeyRound,
  Eye,
  EyeOff,
  Sparkles,
} from "lucide-react";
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
  const [showPassword, setShowPassword] = useState<boolean>(false);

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
    <div className="relative flex min-h-dvh flex-col justify-center bg-slate-50 px-4 py-8 sm:px-6 lg:px-8 overflow-hidden">
      {/* Subtle 30% Top Brand Backdrop Curve for Mobile-First Game Feel */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-linear-to-b from-brand-blue via-brand-blue-muted to-transparent opacity-95 sm:h-72"
      />

      <div className="relative z-10 mx-auto w-full max-w-md">
        {/* Main 60% Neutral Card with 30% Brand Header & 10% Gold Accents */}
        <div className="overflow-hidden rounded-3xl bg-white shadow-xl ring-1 ring-slate-900/5">
          {/* 30% Brand Blue Header */}
          <div className="relative bg-linear-to-br from-brand-blue via-brand-blue to-brand-blue-muted px-6 pt-8 pb-7 text-center text-white overflow-hidden">
            {/* Subtle decorative eco-ring */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-12 -right-12 h-36 w-36 rounded-full bg-white/5 blur-xl"
            />

            {/* 10% Gold Floating Emblem */}
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-gold text-brand-blue shadow-lg ring-4 ring-white/15 animate-float-up">
              <Leaf className="h-8 w-8 fill-garden-foliage text-garden-canopy animate-sway-slow" />
            </div>

            {/* 10% Gold Gamified Pill */}
            <div className="mt-3.5 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-extrabold tracking-wider text-brand-gold uppercase ring-1 ring-brand-gold/30">
              <Sparkles className="h-3 w-3" />
              Eco-Quest Portal
            </div>

            <h1 className="mt-2.5 text-2xl font-extrabold tracking-tight text-white">
              Green Campus Evolution
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-brand-blue-light/90 font-medium">
              Log eco-actions, grow your section garden &amp; earn points
            </p>
          </div>

          {/* 60% Clean White Form Surface */}
          <form
            onSubmit={handleSubmit(onSubmit)}
            className="space-y-5 p-6 sm:p-8"
            noValidate
          >
            {/* HTTP 429 Lockout Banner */}
            {isLockedOut && (
              <div
                role="alert"
                className="flex items-start gap-3 rounded-2xl border-2 border-ai-low bg-red-50 p-4 text-red-950 shadow-xs animate-in fade-in duration-200"
              >
                <ShieldAlert className="h-6 w-6 shrink-0 text-ai-low mt-0.5" />
                <div className="text-xs leading-relaxed">
                  <p className="font-extrabold text-sm text-red-900">
                    Account Temporarily Locked
                  </p>
                  <p className="mt-1 text-red-800">{authError}</p>
                </div>
              </div>
            )}

            {/* Standard Auth Error Banner */}
            {!isLockedOut && authError && (
              <div
                role="alert"
                className="flex items-center gap-3 rounded-2xl border border-amber-300 bg-brand-gold-light p-3.5 text-xs font-semibold text-amber-950 shadow-xs animate-in fade-in duration-200"
              >
                <AlertTriangle className="h-5 w-5 shrink-0 text-ai-medium" />
                <span>{authError}</span>
              </div>
            )}

            {/* Username Field */}
            <div>
              <label
                htmlFor="username"
                className="block text-xs font-extrabold uppercase tracking-wider text-slate-700"
              >
                Username
              </label>
              <div className="relative mt-1.5">
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400">
                  <User className="h-5 w-5" />
                </div>
                <input
                  id="username"
                  type="text"
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  {...register("username")}
                  aria-invalid={Boolean(errors.username)}
                  className="block w-full rounded-xl border border-slate-200 bg-slate-50/60 py-3 pl-11 pr-4 text-base sm:text-sm font-medium text-slate-900 placeholder:text-slate-400 shadow-2xs transition-colors focus:border-brand-blue focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-blue/20"
                  placeholder="Enter your username"
                />
              </div>
              {errors.username && (
                <p className="mt-1.5 text-xs font-semibold text-ai-low">
                  {errors.username.message}
                </p>
              )}
            </div>

            {/* Password Field with Mobile Show/Hide Toggle */}
            <div>
              <label
                htmlFor="password"
                className="block text-xs font-extrabold uppercase tracking-wider text-slate-700"
              >
                Password
              </label>
              <div className="relative mt-1.5">
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400">
                  <KeyRound className="h-5 w-5" />
                </div>
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  {...register("password")}
                  aria-invalid={Boolean(errors.password)}
                  className="block w-full rounded-xl border border-slate-200 bg-slate-50/60 py-3 pl-11 pr-12 text-base sm:text-sm font-medium text-slate-900 placeholder:text-slate-400 shadow-2xs transition-colors focus:border-brand-blue focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-blue/20"
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-slate-400 hover:text-brand-blue focus:outline-none"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? (
                    <EyeOff className="h-5 w-5" />
                  ) : (
                    <Eye className="h-5 w-5" />
                  )}
                </button>
              </div>
              {errors.password && (
                <p className="mt-1.5 text-xs font-semibold text-ai-low">
                  {errors.password.message}
                </p>
              )}
            </div>

            {/* Primary 30% Brand Blue Action Button with 10% Gold Accent */}
            <div className="pt-1">
              <button
                type="submit"
                disabled={isSubmitting}
                className="flex w-full items-center justify-center gap-2.5 rounded-xl bg-brand-blue px-4 py-3.5 text-sm font-extrabold text-white shadow-md shadow-brand-blue/20 transition-all hover:bg-brand-blue-hover active:scale-[0.99] focus:outline-none focus:ring-2 focus:ring-brand-gold focus:ring-offset-2 disabled:opacity-60"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin text-brand-gold" />
                    <span>Signing in...</span>
                  </>
                ) : (
                  <>
                    <Lock className="h-4 w-4 text-brand-gold" />
                    <span>Sign In to Green Campus</span>
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Subtle Gamified Footer Strip */}
          <div className="border-t border-slate-100 bg-slate-50/80 px-6 py-3.5 text-center">
            <p className="text-[11px] font-semibold text-slate-500">
              🌱 Every verified eco-action grows your section&apos;s Virtual Garden
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}