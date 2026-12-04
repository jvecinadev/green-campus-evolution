"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import {
  AlertTriangle,
  Eye,
  EyeOff,
  KeyRound,
  Leaf,
  Loader2,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  User,
} from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api";
import { useAuth } from "@/context/auth-context";
import { toast } from "sonner";

const loginSchema = z.object({
  username: z.string().trim().min(1, "Username is required"),
  password: z.string().min(1, "Password is required"),
});

type LoginFormValues = z.infer<typeof loginSchema>;

const DTECH_LOGO = "/images/dtech-logo.png";

const BRAND_BENEFITS = [
  { Icon: Leaf, text: "Track verified eco-actions in one place" },
  { Icon: Sparkles, text: "Earn Eco-Points for your section garden" },
  { Icon: ShieldCheck, text: "Secure, school-verified account access" },
] as const;

/**
 * Brand lockup — logo sits directly beside the name on the card surface,
 * no plate or frame. A drop shadow lifts it off the white background.
 * `on-blue` is only used for the mobile hero over the photo wash.
 */
function BrandLockup({
  tone = "on-white",
  align = "start",
}: {
  tone?: "on-white" | "on-blue";
  align?: "start" | "center";
}) {
  const [failed, setFailed] = useState(false);
  const onBlue = tone === "on-blue";

  return (
    <div
      className={`flex items-center gap-3 ${
        align === "center" ? "justify-center" : ""
      }`}
    >
      {failed ? (
        <span
          className={`flex shrink-0 items-center justify-center ${
            onBlue ? "text-brand-gold" : "text-[#000098]"
          }`}
        >
          <Leaf
            className="h-11 w-11 sm:h-14 sm:w-14"
            aria-hidden="true"
          />
        </span>
      ) : (
        <Image
          src={DTECH_LOGO}
          alt=""
          width={320}
          height={96}
          priority
          sizes="(min-width: 640px) 160px, 120px"
          onError={() => setFailed(true)}
          className={`h-11 w-auto max-w-[6.75rem] shrink-0 object-contain sm:h-14 sm:max-w-[9rem] lg:h-16 lg:max-w-[10rem] ${
            onBlue
              ? "drop-shadow-[0_2px_10px_rgba(0,0,0,0.6)]"
              : "drop-shadow-[0_4px_10px_rgba(15,23,42,0.24)]"
          }`}
        />
      )}

      <div className="min-w-0">
        <p
          className={`text-[10px] font-bold uppercase leading-none tracking-[0.2em] ${
            onBlue ? "text-brand-gold" : "text-[#000098]/55"
          }`}
        >
          DTech
        </p>
        <p
          className={`mt-1 text-[15px] font-extrabold leading-tight tracking-tight sm:text-base lg:text-lg ${
            onBlue ? "text-white" : "text-[#000098]"
          }`}
        >
          Green Campus Evolution
        </p>
      </div>
    </div>
  );
}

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
        router.replace("/auth/change-password");
        return;
      }

      router.replace(getRoleHomePath(me.role));
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 429 || err.code === "ACCOUNT_LOCKED") {
          setIsLockedOut(true);
          setAuthError(
            err.detail ||
              "Your account has been temporarily locked for 15 minutes due to 5 failed sign-in attempts.",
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
    <main className="relative flex min-h-dvh overflow-x-hidden bg-brand-blue">
      {/* ============ School background (blurred + blue wash) ============ */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      >
        {/* Drop your photo at: public/images/school-bg.jpg */}
        <Image
          src="/images/school-bg.jpg"
          alt=""
          fill
          priority
          sizes="100vw"
          className="scale-110 object-cover object-center blur-xs"
        />

        {/* Flat wash first, gradient second — readable on any school photo.
            Heavier on mobile (text sits on the photo), lighter from lg up
            (only the two white cards overlay it). */}
        <div className="absolute inset-0 bg-brand-blue/85 lg:bg-brand-blue/50" />
        <div className="absolute inset-0 bg-linear-to-br from-brand-blue/90 via-brand-blue/75 to-[#00006e]/95 lg:from-brand-blue/80 lg:via-brand-blue/40 lg:to-[#00006e]/80" />

        {/* Subtle soft glows for depth */}
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-brand-gold/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 -left-24 h-80 w-80 rounded-full bg-white/10 blur-3xl" />
      </div>

      {/* ============ Foreground content ============ */}
      <div className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-center px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        <div className="grid w-full items-stretch gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] lg:gap-8">
          {/* ================= Brand panel (desktop) ================= */}
          <section
            aria-label="About Green Campus Evolution"
            className="relative hidden overflow-hidden rounded-3xl bg-white shadow-2xl shadow-black/25 ring-1 ring-white/60 lg:flex lg:flex-col lg:justify-between lg:p-7 xl:p-9"
          >
            {/* Gold accent rule — the only saturated colour on the panel */}
            <div
              aria-hidden="true"
              className="absolute inset-x-0 top-0 h-1 bg-linear-to-r from-brand-gold via-brand-gold/60 to-transparent"
            />

            <div>
              <BrandLockup tone="on-white" />

              <div className="mt-7 xl:mt-9">
                <p className="inline-flex items-center gap-1.5 rounded-full bg-brand-gold px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#000098] ring-1 ring-inset ring-[#000098]/10">
                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                  Eco-Quest Portal
                </p>

                <p className="mt-4 text-balance text-[26px] font-extrabold leading-[1.15] tracking-tight text-[#000098] xl:text-[30px]">
                  Grow a greener campus, one action at a time.
                </p>

                <p className="mt-3.5 max-w-lg text-sm leading-6 text-slate-600">
                  Log eco-actions, earn Eco-Points, and watch your section&apos;s
                  Virtual Garden flourish with every verified submission.
                </p>
              </div>

              <ul className="mt-7 space-y-3">
                {BRAND_BENEFITS.map(({ Icon, text }) => (
                  <li key={text} className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#000098]/[0.06] ring-1 ring-[#000098]/10">
                      <Icon
                        className="h-4 w-4 text-[#000098]"
                        aria-hidden="true"
                      />
                    </span>
                    <span className="pt-1 text-sm font-medium leading-5 text-slate-700">
                      {text}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <p className="mt-8 border-t border-slate-100 pt-5 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
              Department of Education · YES-O &amp; Gulayan sa Paaralan
            </p>
          </section>

          {/* ================= Form column ================= */}
          <div className="flex w-full flex-col">
            {/* Mobile / tablet hero */}
            <header className="mb-4 lg:hidden">
              <BrandLockup tone="on-blue" align="center" />
              <p className="mt-3 text-center text-[13px] font-medium leading-5 text-white/75">
                Log eco-actions, earn Eco-Points, and grow your section&apos;s
                Virtual Garden.
              </p>
            </header>

            {/* Card — flex-1 so it matches the brand panel height exactly */}
            <div className="flex flex-1 flex-col overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-black/10 sm:rounded-3xl">
              <div className="flex-1 p-5 sm:p-7">
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-brand-blue">
                  Account sign-in
                </p>
                <h1
                  id="login-heading"
                  className="mt-1.5 text-2xl font-extrabold leading-tight tracking-tight text-slate-900 sm:text-[26px]"
                >
                  Sign in
                </h1>
                <p className="mt-1 text-sm leading-6 text-slate-600">
                  Enter your Green Campus account credentials to continue.
                </p>

                <form
                  onSubmit={handleSubmit(onSubmit)}
                  aria-labelledby="login-heading"
                  className="mt-5 space-y-4"
                  noValidate
                >
                  {/* 429 Lockout banner */}
                  {isLockedOut && (
                    <div
                      role="alert"
                      className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-3"
                    >
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-rose-100">
                        <ShieldAlert
                          className="h-4 w-4 text-rose-700"
                          aria-hidden="true"
                        />
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-extrabold text-rose-900">
                          Account temporarily locked
                        </p>
                        <p className="mt-0.5 text-xs leading-5 text-rose-800">
                          {authError}
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Standard auth error */}
                  {!isLockedOut && authError && (
                    <div
                      role="alert"
                      className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-brand-gold-light p-3"
                    >
                      <AlertTriangle
                        className="mt-0.5 h-4 w-4 shrink-0 text-ai-medium"
                        aria-hidden="true"
                      />
                      <p className="text-xs font-semibold leading-5 text-amber-950">
                        {authError}
                      </p>
                    </div>
                  )}

                  {/* Username */}
                  <div>
                    <label
                      htmlFor="username"
                      className="block text-[11px] font-bold uppercase tracking-[0.08em] text-slate-600"
                    >
                      Username
                    </label>
                    <div className="relative mt-1.5">
                      <User
                        className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                        aria-hidden="true"
                      />
                      <input
                        id="username"
                        type="text"
                        autoComplete="username"
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        enterKeyHint="next"
                        {...register("username")}
                        aria-invalid={Boolean(errors.username)}
                        aria-describedby={
                          errors.username ? "username-error" : undefined
                        }
                        className={`block h-11 w-full rounded-xl border bg-slate-50/60 pl-10 pr-3.5 text-base font-medium text-slate-900 outline-none transition-colors placeholder:text-slate-400 focus:bg-white focus:ring-2 sm:text-sm ${
                          errors.username
                            ? "border-rose-300 focus:border-rose-500 focus:ring-rose-500/20"
                            : "border-slate-200 focus:border-brand-blue focus:ring-brand-blue/20"
                        }`}
                        placeholder="Enter your username"
                      />
                    </div>
                    {errors.username && (
                      <p
                        id="username-error"
                        role="alert"
                        className="mt-1.5 text-xs font-semibold text-rose-700"
                      >
                        {errors.username.message}
                      </p>
                    )}
                  </div>

                  {/* Password */}
                  <div>
                    <label
                      htmlFor="password"
                      className="block text-[11px] font-bold uppercase tracking-[0.08em] text-slate-600"
                    >
                      Password
                    </label>
                    <div className="relative mt-1.5">
                      <KeyRound
                        className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                        aria-hidden="true"
                      />
                      <input
                        id="password"
                        type={showPassword ? "text" : "password"}
                        autoComplete="current-password"
                        enterKeyHint="go"
                        {...register("password")}
                        aria-invalid={Boolean(errors.password)}
                        aria-describedby={
                          errors.password ? "password-error" : undefined
                        }
                        className={`block h-11 w-full rounded-xl border bg-slate-50/60 pl-10 pr-11 text-base font-medium text-slate-900 outline-none transition-colors placeholder:text-slate-400 focus:bg-white focus:ring-2 sm:text-sm ${
                          errors.password
                            ? "border-rose-300 focus:border-rose-500 focus:ring-rose-500/20"
                            : "border-slate-200 focus:border-brand-blue focus:ring-brand-blue/20"
                        }`}
                        placeholder="Enter your password"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={
                          showPassword ? "Hide password" : "Show password"
                        }
                        aria-pressed={showPassword}
                        aria-controls="password"
                        className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-xl text-slate-400 transition-colors hover:text-brand-blue focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-blue"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                    {errors.password && (
                      <p
                        id="password-error"
                        role="alert"
                        className="mt-1.5 text-xs font-semibold text-rose-700"
                      >
                        {errors.password.message}
                      </p>
                    )}
                  </div>

                  {/* Submit */}
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    aria-busy={isSubmitting}
                    className="flex h-12 w-full items-center justify-center gap-2.5 rounded-xl bg-brand-blue px-4 text-sm font-extrabold text-white shadow-md shadow-brand-blue/20 transition-colors hover:bg-brand-blue-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold focus-visible:ring-offset-2 disabled:cursor-progress disabled:opacity-70"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2
                          className="h-4 w-4 animate-spin text-brand-gold"
                          aria-hidden="true"
                        />
                        <span>Signing in…</span>
                      </>
                    ) : (
                      <>
                        <Lock
                          className="h-4 w-4 text-brand-gold"
                          aria-hidden="true"
                        />
                        <span>Sign in</span>
                      </>
                    )}
                  </button>

                  {/* Meta row — security note + help link */}
                  <div className="flex flex-col items-center gap-1.5 sm:flex-row sm:justify-between">
                    <p className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                      <ShieldCheck
                        className="h-3.5 w-3.5 shrink-0 text-emerald-600"
                        aria-hidden="true"
                      />
                      Secure, session-protected sign-in
                    </p>
                    <Link
                      href="/help"
                      className="rounded text-[11px] font-bold text-brand-blue underline-offset-2 transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue focus-visible:ring-offset-2"
                    >
                      Need help signing in?
                    </Link>
                  </div>
                </form>
              </div>

              {/* Footer strip — pinned to the bottom of the card */}
              <div className="mt-auto border-t border-slate-100 bg-slate-50/80 px-5 py-3 text-center sm:px-7">
                <p className="text-[11px] font-semibold leading-5 text-slate-500">
                  <span aria-hidden="true">🌱 </span>
                  Every verified eco-action grows your section&apos;s Virtual
                  Garden
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}