"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Check,
  Eye,
  HeartHandshake,
  Loader2,
  Sparkles,
  User,
  X,
} from "lucide-react";
import { ACTIVITY_LABELS, ActivityType } from "@/lib/constants";
import { apiFetch, ApiError } from "@/lib/api";
import { EcoLog, PaginatedLogsResponse } from "@/types/api";
import { useAuth } from "@/context/auth-context";
import { toast } from "sonner";

export default function LearnerSectionFeedPage() {
  const { user } = useAuth();
  const [feedLogs, setFeedLogs] = useState<EcoLog[]>([]);
  const [remaining, setRemaining] = useState<number>(5);
  const [dailyLimit, setDailyLimit] = useState<number>(5);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [endorsingId, setEndorsingId] = useState<number | null>(null);
  const [photoModalUrl, setPhotoModalUrl] = useState<string | null>(null);

  const loadFeedAndAllowance = useCallback(async () => {
    try {
      setIsLoading(true);
      const [feedData, allowanceData] = await Promise.all([
        apiFetch<PaginatedLogsResponse | EcoLog[]>("/sections/me/feed", {
          params: { limit: 30, offset: 0 },
        }),
        apiFetch<Record<string, number>>("/endorsements/allowance"),
      ]);

      setFeedLogs(Array.isArray(feedData) ? feedData : feedData.items ?? []);

      const rem =
        allowanceData.remaining ??
        allowanceData.remaining_today ??
        allowanceData.allowance_remaining ??
        5;
      const lim = allowanceData.daily_limit ?? allowanceData.limit ?? 5;
      setRemaining(rem);
      setDailyLimit(lim);
    } catch (err) {
      if (err instanceof ApiError) toast.error(err.detail);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadFeedAndAllowance();
  }, [loadFeedAndAllowance]);

  const handleEndorse = async (logId: number) => {
    if (remaining <= 0) {
      toast.error("You have used all your endorsements for today.");
      return;
    }

    setEndorsingId(logId);
    try {
      await apiFetch(`/logs/${logId}/endorsements`, { method: "POST" });
      toast.success("Classmate endorsed! +1 Eco-Spirit!");
      setRemaining((prev) => Math.max(0, prev - 1));
      setFeedLogs((prev) =>
        prev.map((item) =>
          item.id === logId
            ? {
                ...item,
                has_endorsed: true,
                endorsement_count: (item.endorsement_count ?? 0) + 1,
              }
            : item
        )
      );
    } catch (err) {
      if (err instanceof ApiError) toast.error(err.detail);
    } finally {
      setEndorsingId(null);
    }
  };

  const handleOpenPhoto = async (logId: number) => {
    try {
      const res = await apiFetch<Record<string, string>>(`/logs/${logId}/photo`);
      const url = res.url || res.signed_url || res.photo_url;
      if (url) setPhotoModalUrl(url);
    } catch (err) {
      if (err instanceof ApiError) toast.error(err.detail);
    }
  };

  return (
    <div className="mx-auto max-w-xl space-y-4">
      {/* Sticky Mobile Allowance Banner */}
      <div className="sticky top-16 z-20 flex items-center justify-between rounded-2xl bg-[#000098] px-4 py-3.5 text-white shadow-md">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FFD700] text-[#000098]">
            <Sparkles className="h-5 w-5 fill-current" />
          </div>
          <div>
            <h1 className="text-sm font-extrabold leading-tight">
              Section Verified Feed
            </h1>
            <p className="text-[11px] text-white/80">
              Cheer on your classmates&apos; verified eco-actions
            </p>
          </div>
        </div>

        <div
          aria-live="polite"
          className="rounded-xl bg-[#FFD700] px-3 py-1.5 text-right text-slate-950 shadow-xs"
        >
          <span className="block text-[10px] font-extrabold uppercase tracking-wider">
            Endorsements remaining today
          </span>
          <span className="text-base font-black">
            {remaining}/{dailyLimit}
          </span>
        </div>
      </div>

      {/* Feed Cards */}
      {isLoading ? (
        <div className="flex flex-col items-center justify-center py-16">
          <Loader2 className="h-8 w-8 animate-spin text-[#000098]" />
          <p className="mt-2 text-xs font-semibold text-slate-500">
            Loading classmates&apos; verified eco-logs...
          </p>
        </div>
      ) : feedLogs.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
          <p className="text-sm font-bold text-slate-800">
            No verified section logs in the feed yet.
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Once an Officer approves logs from your section, they will appear
            here for peer endorsement!
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {feedLogs.map((log) => {
            const isOwnLog = user?.id === log.learner_id;
            const alreadyEndorsed = Boolean(log.has_endorsed);
            const isDisabled =
              remaining <= 0 ||
              alreadyEndorsed ||
              isOwnLog ||
              endorsingId === log.id;

            return (
              <article
                key={log.id}
                className="overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
              >
                {/* Card Author Header */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#000098]/10 text-[#000098] font-bold">
                      <User className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-sm font-extrabold text-slate-900">
                        {log.learner_name || `Classmate #${log.learner_id}`}
                        {isOwnLog && (
                          <span className="ml-1.5 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                            You
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] font-medium text-slate-500">
                        {log.activity_date}
                      </p>
                    </div>
                  </div>

                  <span className="rounded-full bg-[#FFD700] px-3 py-1 text-xs font-black text-slate-950">
                    +{log.points} Eco-Pts
                  </span>
                </div>

                {/* Activity Pill & Description */}
                <div className="mt-3">
                  <span className="inline-block rounded-lg bg-[#000098]/10 px-2.5 py-1 text-xs font-extrabold text-[#000098]">
                    {ACTIVITY_LABELS[log.activity_type as ActivityType] ??
                      log.activity_type}
                  </span>
                  {log.description && (
                    <p className="mt-2 text-sm text-slate-700 leading-relaxed">
                      {log.description}
                    </p>
                  )}
                </div>

                {/* Card Actions: View Photo + Gold (#FFD700) Endorse CTA */}
                <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={() => handleOpenPhoto(log.id)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
                  >
                    <Eye className="h-3.5 w-3.5 text-[#000098]" />
                    Photo
                  </button>

                  <button
                    type="button"
                    disabled={isDisabled}
                    onClick={() => handleEndorse(log.id)}
                    className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-black shadow-xs transition active:scale-95 ${
                      alreadyEndorsed
                        ? "bg-emerald-100 text-emerald-900 border border-emerald-300"
                        : "bg-[#FFD700] text-slate-950 hover:bg-brand-gold-hover disabled:opacity-45 disabled:cursor-not-allowed"
                    }`}
                  >
                    {endorsingId === log.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : alreadyEndorsed ? (
                      <Check className="h-4 w-4 text-emerald-700" />
                    ) : (
                      <HeartHandshake className="h-4 w-4 text-[#000098]" />
                    )}
                    <span>
                      {alreadyEndorsed
                        ? "Endorsed"
                        : isOwnLog
                        ? "Your Log"
                        : "Endorse"}
                    </span>
                    <span className="rounded-full bg-black/10 px-2 py-0.5 text-[11px]">
                      {log.endorsement_count ?? 0}
                    </span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Photo Modal */}
      {photoModalUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg overflow-hidden rounded-2xl bg-slate-900 shadow-2xl">
            <div className="flex items-center justify-between bg-[#000098] px-4 py-3 text-white">
              <span className="text-sm font-bold">Classmate Eco-Photo</span>
              <button
                type="button"
                onClick={() => setPhotoModalUrl(null)}
                className="rounded-lg bg-white/10 p-1 text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex max-h-[75vh] items-center justify-center bg-black p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={photoModalUrl}
                alt="Classmate verified eco-action"
                className="max-h-[70vh] w-auto object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}