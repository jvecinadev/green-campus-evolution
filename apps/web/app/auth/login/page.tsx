"use client";


import { useState } from "react";
import Image from "next/image";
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


const BRAND_BENEFITS = [
  { Icon: Leaf, text: "Track verified eco-actions in one place" },
  { Icon: Sparkles, text: "Earn Eco-Points for your section garden" },
  { Icon: ShieldCheck, text: "Secure, school-verified account access" },
] as const;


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
    <main className="relative flex min-h-dvh overflow-x-hidden bg-brand-blue">
      {/* ============ School background (blurred + blue wash) ============ */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      >
        {/* Drop your photo at: public/image/school-bg.jpg */}
        <Image
          src="/images/school-bg.jpg"
          alt=""
          fill
          priority
          sizes="100vw"
          className="scale-110 object-cover object-center blur-xs"
        />


        {/* Blue brand tint layer — ensures text stays readable on any school photo */}
        <div className="absolute inset-0 bg-gradient-to-br from-brand-blue/90 via-brand-blue/75 to-brand-blue-muted/90" />


        {/* Subtle soft glows for depth */}
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-brand-gold/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 -left-24 h-80 w-80 rounded-full bg-white/10 blur-3xl" />
      </div>


      {/* ============ Foreground content ============ */}
      <div className="relative z-10 mx-auto flex w-full max-w-7xl items-center justify-center px-4 py-5 sm:px-6 sm:py-8 lg:px-8 lg:py-6">
        <div className="grid w-full items-stretch gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,460px)] lg:gap-8">
          {/* Brand Panel (desktop only) */}
          <section
            aria-label="About Green Campus"
            className="relative hidden overflow-hidden rounded-3xl bg-linear-to-br from-brand-blue via-brand-blue to-brand-blue-muted p-8 text-white shadow-2xl shadow-brand-blue/40 ring-1 ring-white/10 lg:flex lg:flex-col lg:justify-between xl:p-10"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-white/5 blur-3xl"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-24 -left-16 h-64 w-64 rounded-full bg-brand-gold/10 blur-3xl"
            />


            <div className="relative">
              <div className="flex items-center gap-3">
                {/* Trimmed pill: less inner padding = bigger logo */}
                <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-white p-1 shadow-lg ring-2 ring-white/30 xl:h-16 xl:w-16">
                  <Image
                    src="/images/logo.png"
                    alt=""
                    width={96}
                    height={96}
                    priority
                    sizes="64px"
                    className="h-full w-full object-contain"
                  />
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/70">
                    Department of Education
                  </p>
                  <p className="mt-0.5 text-lg font-extrabold tracking-tight text-white">
                    Green Campus
                  </p>
                </div>
              </div>


              <div className="mt-8 max-w-md xl:mt-10">
                <p className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.14em] text-brand-gold ring-1 ring-inset ring-brand-gold/30">
                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                  Eco-Quest Portal
                </p>
                <p className="mt-4 text-2xl font-extrabold leading-tight tracking-tight text-white xl:text-3xl">
                  Grow a greener campus, one action at a time.
                </p>
                <p className="mt-3 text-sm leading-6 text-brand-blue-light/90">
                  Log eco-actions, earn Eco-Points, and watch your section&apos;s
                  Virtual Garden flourish with every verified submission.
                </p>
              </div>


              <ul className="mt-6 space-y-2.5 text-sm xl:mt-8 xl:space-y-3">
                {BRAND_BENEFITS.map(({ Icon, text }) => (
                  <li
                    key={text}
                    className="flex items-start gap-3 text-brand-blue-light/90"
                  >
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/10 ring-1 ring-white/15">
                      <Icon
                        className="h-4 w-4 text-brand-gold"
                        aria-hidden="true"
                      />
                    </span>
                    <span className="pt-0.5 font-medium leading-5">{text}</span>
                  </li>
                ))}
              </ul>
            </div>


            <p className="relative mt-6 text-[11px] font-semibold text-white/60">
              Department of Education · Green Campus Program
            </p>
          </section>


          {/* Form Column */}
          <div className="mx-auto flex w-full max-w-md flex-col justify-center lg:mx-0 lg:max-w-none">
            {/* Mobile / tablet brand lockup */}
            <header className="mb-4 text-center text-white lg:hidden">
              {/* Trimmed pill: less inner padding = bigger logo */}
              <div className="mx-auto flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl bg-white p-1 shadow-lg ring-2 ring-white/30">
                <Image
                  src="/image/logo.png"
                  alt=""
                  width={96}
                  height={96}
                  priority
                  sizes="56px"
                  className="h-full w-full object-contain"
                />
              </div>
              <p className="mt-2.5 text-[10px] font-bold uppercase tracking-[0.2em] text-white/80">
                Department of Education
              </p>
              <p className="mt-0.5 text-lg font-extrabold tracking-tight text-white">
                Green Campus
              </p>
              <p className="mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.14em] text-brand-gold ring-1 ring-inset ring-brand-gold/30 backdrop-blur-sm">
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                Eco-Quest Portal
              </p>
            </header>


            {/* Card */}
            <div className="overflow-hidden rounded-3xl bg-white shadow-2xl ring-1 ring-slate-900/10 animate-in fade-in duration-300">
              <div className="px-5 pt-5 sm:px-7 sm:pt-6">
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-brand-blue">
                  Account sign-in
                </p>
                <h1
                  id="login-heading"
                  className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-[26px] sm:leading-tight"
                >
                  Sign in
                </h1>
                <p className="mt-1 text-sm leading-6 text-slate-600">
                  Enter your Green Campus account credentials to continue.
                </p>
              </div>


              <form
                onSubmit={handleSubmit(onSubmit)}
                aria-labelledby="login-heading"
                className="space-y-4 px-5 pb-5 pt-4 sm:px-7 sm:pb-6 sm:pt-5"
                noValidate
              >
                {/* 429 Lockout Banner */}
                {isLockedOut && (
                  <div
                    role="alert"
                    className="flex items-start gap-3 rounded-2xl border-2 border-ai-low bg-red-50 p-3.5 text-red-950 shadow-xs animate-in fade-in duration-200"
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-red-100">
                      <ShieldAlert
                        className="h-5 w-5 text-ai-low"
                        aria-hidden="true"
                      />
                    </span>
                    <div className="min-w-0 text-xs leading-5">
                      <p className="text-sm font-extrabold text-red-900">
                        Account temporarily locked
                      </p>
                      <p className="mt-0.5 text-red-800">{authError}</p>
                    </div>
                  </div>
                )}


                {/* Standard Auth Error Banner */}
                {!isLockedOut && authError && (
                  <div
                    role="alert"
                    className="flex items-start gap-3 rounded-2xl border border-amber-300 bg-brand-gold-light p-3.5 text-xs font-semibold text-amber-950 shadow-xs animate-in fade-in duration-200"
                  >
                    <AlertTriangle
                      className="mt-0.5 h-5 w-5 shrink-0 text-ai-medium"
                      aria-hidden="true"
                    />
                    <p className="leading-5">{authError}</p>
                  </div>
                )}


                {/* Username */}
                <div>
                  <label
                    htmlFor="username"
                    className="block text-xs font-extrabold uppercase tracking-[0.09em] text-slate-700"
                  >
                    Username
                  </label>
                  <div className="relative mt-1.5">
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400"
                    >
                      <User className="h-5 w-5" />
                    </span>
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
                      className={`block h-12 w-full rounded-xl border bg-slate-50/60 pl-11 pr-3.5 text-base font-medium text-slate-900 placeholder:text-slate-400 shadow-2xs outline-none transition-colors focus:bg-white focus:ring-2 sm:text-sm ${
                        errors.username
                          ? "border-ai-low focus:border-ai-low focus:ring-ai-low/20"
                          : "border-slate-200 focus:border-brand-blue focus:ring-brand-blue/20"
                      }`}
                      placeholder="Enter your username"
                    />
                  </div>
                  {errors.username && (
                    <p
                      id="username-error"
                      role="alert"
                      className="mt-1.5 text-xs font-semibold text-ai-low"
                    >
                      {errors.username.message}
                    </p>
                  )}
                </div>


                {/* Password */}
                <div>
                  <label
                    htmlFor="password"
                    className="block text-xs font-extrabold uppercase tracking-[0.09em] text-slate-700"
                  >
                    Password
                  </label>
                  <div className="relative mt-1.5">
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400"
                    >
                      <KeyRound className="h-5 w-5" />
                    </span>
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
                      className={`block h-12 w-full rounded-xl border bg-slate-50/60 pl-11 pr-14 text-base font-medium text-slate-900 placeholder:text-slate-400 shadow-2xs outline-none transition-colors focus:bg-white focus:ring-2 sm:text-sm ${
                        errors.password
                          ? "border-ai-low focus:border-ai-low focus:ring-ai-low/20"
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
                      className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-xl text-slate-400 transition-colors hover:text-brand-blue focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-blue"
                    >
                      {showPassword ? (
                        <EyeOff className="h-5 w-5" aria-hidden="true" />
                      ) : (
                        <Eye className="h-5 w-5" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  {errors.password && (
                    <p
                      id="password-error"
                      role="alert"
                      className="mt-1.5 text-xs font-semibold text-ai-low"
                    >
                      {errors.password.message}
                    </p>
                  )}
                </div>


                {/* Submit */}
                <div className="pt-0.5">
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    aria-busy={isSubmitting}
                    className="flex h-12 w-full items-center justify-center gap-2.5 rounded-xl bg-brand-blue px-4 text-sm font-extrabold text-white shadow-md shadow-brand-blue/20 transition-all hover:bg-brand-blue-hover active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold focus-visible:ring-offset-2 disabled:cursor-progress disabled:opacity-70"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2
                          className="h-5 w-5 animate-spin text-brand-gold"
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
                </div>


                {/* Security micro-note */}
                <p className="flex items-center justify-center gap-1.5 text-[11px] font-medium text-slate-500">
                  <ShieldCheck
                    className="h-3.5 w-3.5 shrink-0 text-emerald-600"
                    aria-hidden="true"
                  />
                  Secure sign-in. Your session is protected.
                </p>
              </form>


              {/* Footer strip */}
              <div className="border-t border-slate-100 bg-slate-50/80 px-5 py-3 text-center sm:px-7">
                <p className="text-[11px] font-semibold leading-5 text-slate-500">
                  <span aria-hidden="true">🌱 </span>
                  Every verified eco-action grows your section&apos;s Virtual
                  Garden
                </p>
              </div>
            </div>


            {/* Support hint — now white so it reads on the school background */}
            <p className="mt-3 text-center text-[11px] leading-5 text-white/80 sm:text-xs">
              Need help signing in? Contact your school&apos;s ICT coordinator.
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}