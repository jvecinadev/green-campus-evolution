"use client";

import { useState, type ReactNode } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import type { UseFormRegisterReturn } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Leaf,
  Loader2,
  Lock,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api";
import { useAuth } from "@/context/auth-context";
import { toast } from "sonner";

/* ------------------------------------------------------------------ */
/*  Schema                                                             */
/* ------------------------------------------------------------------ */

const MIN_PASSWORD_LENGTH = 8;

const changePasswordSchema = z
  .object({
    current_password: z.string().min(1, "Current password is required"),
    new_password: z
      .string()
      .min(
        MIN_PASSWORD_LENGTH,
        `New password must be at least ${MIN_PASSWORD_LENGTH} characters`,
      ),
    confirm_password: z.string().min(1, "Please confirm your new password"),
  })
  .refine((data) => data.new_password === data.confirm_password, {
    message: "Passwords do not match",
    path: ["confirm_password"],
  })
  .refine((data) => data.new_password !== data.current_password, {
    message: "New password must be different from your current password.",
    path: ["new_password"],
  });

type ChangePasswordValues = z.infer<typeof changePasswordSchema>;

/* ------------------------------------------------------------------ */
/*  Static content                                                     */
/* ------------------------------------------------------------------ */

const DTECH_LOGO = "/images/dtech-logo.png";

const SECURITY_BENEFITS = [
  { Icon: Lock, text: "At least 8 characters — longer is stronger" },
  { Icon: ShieldCheck, text: "Sessions stay protected and expire on their own" },
  { Icon: Sparkles, text: "Your Eco-Points stay tied to your verified logs" },
] as const;

/* ------------------------------------------------------------------ */
/*  Brand lockup — identical to the login screen                       */
/* ------------------------------------------------------------------ */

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
          <Leaf className="h-11 w-11 sm:h-14 sm:w-14" aria-hidden="true" />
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

/* ------------------------------------------------------------------ */
/*  Password status pinger                                             */
/* ------------------------------------------------------------------ */

function PasswordStatus({ value }: { value: string }) {
  const length = value.length;
  const remaining = MIN_PASSWORD_LENGTH - length;
  const isEnough = length >= MIN_PASSWORD_LENGTH;

  let dotClass = "bg-slate-300";
  let textClass = "text-slate-500";
  let message = `At least ${MIN_PASSWORD_LENGTH} characters`;

  if (length > 0 && !isEnough) {
    dotClass = "bg-ai-medium animate-pulse";
    textClass = "text-ai-medium";
    message = `${remaining} more character${remaining === 1 ? "" : "s"} needed`;
  } else if (isEnough) {
    dotClass = "bg-emerald-500";
    textClass = "text-emerald-700";
    message = "Long enough — good to go";
  }

  return (
    <p
      role="status"
      aria-live="polite"
      className={`mt-1.5 inline-flex items-center gap-1.5 text-xs font-semibold ${textClass}`}
    >
      <span
        aria-hidden="true"
        className={`h-1.5 w-1.5 shrink-0 rounded-full ${dotClass}`}
      />
      {message}
    </p>
  );
}

/* ------------------------------------------------------------------ */
/*  Password field                                                     */
/* ------------------------------------------------------------------ */

type PasswordFieldProps = {
  id: string;
  label: string;
  placeholder: string;
  autoComplete: "current-password" | "new-password";
  enterKeyHint?: "next" | "go";
  registration: UseFormRegisterReturn;
  error?: string;
  helperText?: string;
  successText?: string;
  footer?: ReactNode;
  isVisible: boolean;
  onToggleVisibility: () => void;
};

function PasswordField({
  id,
  label,
  placeholder,
  autoComplete,
  enterKeyHint,
  registration,
  error,
  helperText,
  successText,
  footer,
  isVisible,
  onToggleVisibility,
}: PasswordFieldProps) {
  const errorId = `${id}-error`;
  const helperId = `${id}-helper`;
  const footerId = `${id}-footer`;

  const describedBy =
    [
      error ? errorId : null,
      helperText ? helperId : null,
      footer ? footerId : null,
    ]
      .filter(Boolean)
      .join(" ") || undefined;

  const hasSuccess = Boolean(successText) && !error;

  return (
    <div>
      <label
        htmlFor={id}
        className="block text-xs font-extrabold uppercase tracking-[0.09em] text-slate-700"
      >
        {label}
      </label>
      <div className="relative mt-1.5">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400"
        >
          <KeyRound className="h-5 w-5" />
        </span>
        <input
          id={id}
          type={isVisible ? "text" : "password"}
          autoComplete={autoComplete}
          enterKeyHint={enterKeyHint}
          {...registration}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          className={`block h-12 w-full rounded-xl border bg-slate-50/60 pl-11 pr-14 text-base font-medium text-slate-900 shadow-2xs outline-none transition-colors placeholder:text-slate-400 focus:bg-white focus:ring-2 sm:text-sm ${
            error
              ? "border-ai-low focus:border-ai-low focus:ring-ai-low/20"
              : hasSuccess
                ? "border-emerald-300 focus:border-emerald-500 focus:ring-emerald-500/20"
                : "border-slate-200 focus:border-brand-blue focus:ring-brand-blue/20"
          }`}
          placeholder={placeholder}
        />
        <button
          type="button"
          onClick={onToggleVisibility}
          aria-label={isVisible ? "Hide password" : "Show password"}
          aria-pressed={isVisible}
          aria-controls={id}
          className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-xl text-slate-400 transition-colors hover:text-brand-blue focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-blue"
        >
          {isVisible ? (
            <EyeOff className="h-5 w-5" aria-hidden="true" />
          ) : (
            <Eye className="h-5 w-5" aria-hidden="true" />
          )}
        </button>
      </div>

      {helperText && (
        <p id={helperId} className="mt-1.5 text-xs font-medium text-slate-500">
          {helperText}
        </p>
      )}

      {error && (
        <p
          id={errorId}
          role="alert"
          className="mt-1.5 text-xs font-semibold text-ai-low"
        >
          {error}
        </p>
      )}

      {hasSuccess && (
        <p className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          {successText}
        </p>
      )}

      {footer && <div id={footerId}>{footer}</div>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Page                                                               */
/* ------------------------------------------------------------------ */

export default function ChangePasswordPage() {
  const router = useRouter();
  const { refreshUser, getRoleHomePath } = useAuth();
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordValues>({
    resolver: zodResolver(changePasswordSchema),
    mode: "onTouched",
  });

  const newPassword = watch("new_password") ?? "";
  const confirmPassword = watch("confirm_password") ?? "";
  const passwordsMatch =
    confirmPassword.length > 0 && newPassword === confirmPassword;

  const onSubmit = async (values: ChangePasswordValues) => {
    try {
      await apiFetch("/auth/change-password", {
        method: "POST",
        body: {
          current_password: values.current_password,
          new_password: values.new_password,
        },
      });

      toast.success("Password updated! Please sign in with your new password.");
      const me = await refreshUser();
      if (me) {
        router.replace(getRoleHomePath(me.role));
      } else {
        router.replace("/login");
      }
    } catch (err) {
      if (err instanceof ApiError) {
        toast.error(err.detail || err.title);
      } else {
        toast.error("Failed to update password.");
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
            Heavier on mobile, lighter from lg up where only the cards sit. */}
        <div className="absolute inset-0 bg-brand-blue/85 lg:bg-brand-blue/50" />
        <div className="absolute inset-0 bg-linear-to-br from-brand-blue/90 via-brand-blue/75 to-[#00006e]/95 lg:from-brand-blue/80 lg:via-brand-blue/40 lg:to-[#00006e]/80" />

        {/* Subtle soft glows for depth */}
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-brand-gold/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 -left-24 h-80 w-80 rounded-full bg-white/10 blur-3xl" />
      </div>

      {/* ============ Foreground content ============ */}
      <div className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-center px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        {/* items-stretch = both columns are forced to the same height */}
        <div className="grid w-full items-stretch gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] lg:gap-8">
          {/* ================= Brand panel (desktop) ================= */}
          <section
            aria-label="About Green Campus Evolution account security"
            className="relative hidden overflow-hidden rounded-3xl bg-white shadow-2xl shadow-black/25 ring-1 ring-white/60 lg:flex lg:flex-col lg:justify-between lg:p-7 xl:p-9"
          >
            <div
              aria-hidden="true"
              className="absolute inset-x-0 top-0 h-1 bg-linear-to-r from-brand-gold via-brand-gold/60 to-transparent"
            />

            <div>
              <BrandLockup tone="on-white" />

              <div className="mt-7 xl:mt-9">
                <p className="inline-flex items-center gap-1.5 rounded-full bg-brand-gold px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#000098] ring-1 ring-inset ring-[#000098]/10">
                  <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                  Account security
                </p>

                <p className="mt-4 text-balance text-[26px] font-extrabold leading-[1.15] tracking-tight text-[#000098] xl:text-[30px]">
                  One new password protects your whole eco-quest.
                </p>

                <p className="mt-3.5 max-w-lg text-sm leading-6 text-slate-600">
                  Your verified eco-logs, Eco-Points, and section garden are tied
                  to this account. Choose a password only you know before you
                  continue.
                </p>
              </div>

              <ul className="mt-7 space-y-3">
                {SECURITY_BENEFITS.map(({ Icon, text }) => (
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
                Choose a new password to unlock your eco-quest.
              </p>
            </header>

            {/* Card — flex-1 + footer mt-auto = stretches to the brand panel */}
            <div className="flex flex-1 flex-col overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-black/10 sm:rounded-3xl">
              <div className="p-5 sm:p-7">
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-brand-blue">
                  Account security
                </p>
                <h1
                  id="change-password-heading"
                  className="mt-1.5 text-2xl font-extrabold leading-tight tracking-tight text-slate-900 sm:text-[26px]"
                >
                  Set a new password
                </h1>
                <p className="mt-1 text-sm leading-6 text-slate-600">
                  Your account requires a new password before you can continue.
                </p>

                <form
                  onSubmit={handleSubmit(onSubmit)}
                  aria-labelledby="change-password-heading"
                  className="mt-5 space-y-3.5"
                  noValidate
                >
                  <PasswordField
                    id="current_password"
                    label="Current / Temporary Password"
                    placeholder="Enter your current password"
                    autoComplete="current-password"
                    enterKeyHint="next"
                    registration={register("current_password")}
                    error={errors.current_password?.message}
                    isVisible={showCurrent}
                    onToggleVisibility={() => setShowCurrent((prev) => !prev)}
                  />

                  <PasswordField
                    id="new_password"
                    label="New Password"
                    placeholder="Enter your new password"
                    autoComplete="new-password"
                    enterKeyHint="next"
                    registration={register("new_password")}
                    error={errors.new_password?.message}
                    footer={<PasswordStatus value={newPassword} />}
                    isVisible={showNew}
                    onToggleVisibility={() => setShowNew((prev) => !prev)}
                  />

                  <PasswordField
                    id="confirm_password"
                    label="Confirm New Password"
                    placeholder="Re-enter your new password"
                    autoComplete="new-password"
                    enterKeyHint="go"
                    registration={register("confirm_password")}
                    error={errors.confirm_password?.message}
                    successText={
                      passwordsMatch ? "Passwords match" : undefined
                    }
                    isVisible={showConfirm}
                    onToggleVisibility={() => setShowConfirm((prev) => !prev)}
                  />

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
                          <span>Saving…</span>
                        </>
                      ) : (
                        <>
                          <Lock
                            className="h-4 w-4 text-brand-gold"
                            aria-hidden="true"
                          />
                          <span>Save new password</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Security note */}
                  <p className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                    <ShieldCheck
                      className="h-3.5 w-3.5 shrink-0 text-emerald-600"
                      aria-hidden="true"
                    />
                    Secure, session-protected account
                  </p>
                </form>
              </div>

              {/* Footer strip — mt-auto pins it to the stretched bottom edge */}
              <div className="mt-auto border-t border-slate-100 bg-slate-50/80 px-5 py-3 text-center sm:px-7">
                <p className="inline-flex items-center justify-center gap-1.5 text-[11px] font-semibold leading-5 text-slate-500">
                  <Lock
                    className="h-3.5 w-3.5 shrink-0 text-[#000098]"
                    aria-hidden="true"
                  />
                  You&apos;ll be taken straight to your dashboard after saving
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}