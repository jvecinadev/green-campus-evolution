"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { KeyRound, Loader2 } from "lucide-react";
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

export default function ChangePasswordPage() {
  const router = useRouter();
  const { refreshUser, getRoleHomePath } = useAuth();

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
    <div className="flex min-h-screen items-center justify-center bg-slate-100 p-4">
      <div className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-xl border border-slate-200">
        <div className="bg-brand-blue px-6 py-6 text-white">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-gold text-brand-blue">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-extrabold">Change Your Password</h1>
              <p className="text-xs text-brand-gold">
                Required before accessing your Green Campus account
              </p>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 p-6">
          <div>
            <label className="block text-xs font-bold text-slate-700">
              Current / Temporary Password
            </label>
            <input
              type="password"
              {...register("current_password")}
              className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
            {errors.current_password && (
              <p className="mt-1 text-xs text-red-600">
                {errors.current_password.message}
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700">
              New Password
            </label>
            <input
              type="password"
              {...register("new_password")}
              className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
            {errors.new_password && (
              <p className="mt-1 text-xs text-red-600">
                {errors.new_password.message}
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700">
              Confirm New Password
            </label>
            <input
              type="password"
              {...register("confirm_password")}
              className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
            {errors.confirm_password && (
              <p className="mt-1 text-xs text-red-600">
                {errors.confirm_password.message}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-blue px-4 py-3 text-sm font-bold text-white hover:bg-brand-blue-hover disabled:opacity-50"
          >
            {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
            Save New Password
          </button>
        </form>
      </div>
    </div>
  );
}