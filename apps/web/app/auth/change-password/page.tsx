"use client";


import { useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import type { UseFormRegisterReturn } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import {
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api";
import { useAuth } from "@/context/auth-context";
import { toast } from "sonner";


const changePasswordSchema = z
  .object({
    current_password: z.string().min(1, "Current password is required"),
    new_password: z
      .string()
      .min(8, "New password must be at least 8 characters"),
    confirm_password: z.string().min(1, "Please confirm your new password"),
  })
  .refine((data) => data.new_password === data.confirm_password, {
    message: "Passwords do not match",
    path: ["confirm_password"],
  });


type ChangePasswordValues = z.infer<typeof changePasswordSchema>;


type PasswordFieldProps = {
  id: string;
  label: string;
  placeholder: string;
  autoComplete: "current-password" | "new-password";
  enterKeyHint?: "next" | "go";
  registration: UseFormRegisterReturn;
  error?: string;
  helperText?: string;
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
  isVisible,
  onToggleVisibility,
}: PasswordFieldProps) {
  const errorId = `${id}-error`;
  const helperId = `${id}-helper`;
  const describedBy =
    [error ? errorId : null, helperText ? helperId : null]
      .filter(Boolean)
      .join(" ") || undefined;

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
          className={`block h-12 w-full rounded-xl border bg-slate-50/60 pl-11 pr-14 text-base font-medium text-slate-900 placeholder:text-slate-400 shadow-2xs outline-none transition-colors focus:bg-white focus:ring-2 sm:text-sm ${
            error
              ? "border-ai-low focus:border-ai-low focus:ring-ai-low/20"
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
    </div>
  );
}


export default function ChangePasswordPage() {
  const router = useRouter();
  const { refreshUser, getRoleHomePath } = useAuth();
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);


  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordValues>({
    resolver: zodResolver(changePasswordSchema),
  });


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
      {/* School background (blurred + blue wash) — same as login */}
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
          className="scale-110 object-cover object-center blur-md"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-brand-blue/90 via-brand-blue/75 to-brand-blue-muted/90" />
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-brand-gold/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 -left-24 h-80 w-80 rounded-full bg-white/10 blur-3xl" />
      </div>


      {/* Foreground content */}
      <div className="relative z-10 mx-auto flex w-full max-w-md flex-col justify-center px-4 py-6 sm:px-6 sm:py-10">
        {/* Brand lockup — trimmed tile matches login */}
        <header className="mb-4 text-center text-white">
          <div className="mx-auto flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl bg-white p-1 shadow-lg ring-2 ring-white/30">
            <Image
              src="/images/logo.png"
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
              Account security
            </p>
            <h1
              id="change-password-heading"
              className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-[26px] sm:leading-tight"
            >
              Set a new password
            </h1>
            <p className="mt-1 text-sm leading-6 text-slate-600">
              Your account requires a new password before you can continue.
            </p>
          </div>


          <form
            onSubmit={handleSubmit(onSubmit)}
            aria-labelledby="change-password-heading"
            className="space-y-4 px-5 pb-5 pt-4 sm:px-7 sm:pb-6 sm:pt-5"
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
              helperText="Use at least 8 characters."
              registration={register("new_password")}
              error={errors.new_password?.message}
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
          </form>


          {/* Footer strip */}
          <div className="border-t border-slate-100 bg-slate-50/80 px-5 py-3 text-center sm:px-7">
            <p className="inline-flex items-center justify-center gap-1.5 text-[11px] font-semibold leading-5 text-slate-500">
              <ShieldCheck
                className="h-3.5 w-3.5 shrink-0 text-emerald-600"
                aria-hidden="true"
              />
              Choose a strong, unique password for your Green Campus account
            </p>
          </div>
        </div>


        {/* Support hint */}
        <p className="mt-3 text-center text-[11px] leading-5 text-white/80 sm:text-xs">
          Need help? Contact your school&apos;s ICT coordinator.
        </p>
      </div>
    </main>
  );
}