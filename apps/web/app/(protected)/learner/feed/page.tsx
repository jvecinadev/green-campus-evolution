"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Check,
  Eye,
  HeartHandshake,
  Loader2,
  RefreshCw,
  Recycle,
  Sparkles,
  Sprout,
  Trash2,
  User,
  Users,
  X,
} from "lucide-react";
import {
  ACTIVITY_LABELS,
  ACTIVITY_POINTS,
  ACTIVITY_TYPES,
  ActivityType,
} from "@/lib/constants";
import { apiFetch, ApiError } from "@/lib/api";
import { EcoLog, PaginatedLogsResponse } from "@/types/api";
import { useAuth } from "@/context/auth-context";
import { toast } from "sonner";

type FeedLogItem = EcoLog & {
  log_id?: number;
  points_value?: number;
  points_awarded?: number;
  endorsed_by_me?: boolean;
  author_name?: string;
  full_name?: string;
};

const ACTIVITY_BADGE_META: Record<
  ActivityType,
  {
    icon: React.ComponentType<{ className?: string }>;
    pillClass: string;
  }
> = {
  Segregation: {
    icon: Trash2,
    pillClass: "bg-sky-50 text-sky-800 border-sky-200",
  },
  Recycling: {
    icon: Recycle,
    pillClass: "bg-teal-50 text-teal-800 border-teal-200",
  },
  Gardening: {
    icon: Sprout,
    pillClass: "bg-lime-50 text-lime-800 border-lime-200",
  },
  Clean_Up: {
    icon: Sparkles,
    pillClass: "bg-amber-50 text-amber-800 border-amber-200",
  },
};

function resolveLogId(log: FeedLogItem): number {
  return log.log_id ?? log.id;
}

function resolvePoints(log: FeedLogItem): number {
  const activityKey = log.activity_type as ActivityType;
  return (
    log.points_value ??
    log.points_awarded ??
    log.points ??
    ACTIVITY_POINTS[activityKey] ??
    0
  );
}

export default function LearnerSectionFeedPage() {
  const { user } = useAuth();
  const [feedLogs, setFeedLogs] = useState<FeedLogItem[]>([]);
  const [selectedActivity, setSelectedActivity] = useState<string>("ALL");
  const [remaining, setRemaining] = useState<number>(5);
  const [dailyLimit, setDailyLimit] = useState<number>(5);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [endorsingId, setEndorsingId] = useState<number | null>(null);
  const [loadingPhotoId, setLoadingPhotoId] = useState<number | null>(null);
  const [photoModal, setPhotoModal] = useState<{
    url: string;
    author: string;
    activity: string;
    date: string;
  } | null>(null);

  const loadFeedAndAllowance = useCallback(async () => {
    try {
      setIsLoading(true);
      const [feedData, allowanceData] = await Promise.all([
        apiFetch<PaginatedLogsResponse | FeedLogItem[]>("/sections/me/feed", {
          params: { limit: 48, offset: 0 },
        }),
        apiFetch<Record<string, number>>("/endorsements/allowance"),
      ]);

      const items = Array.isArray(feedData)
        ? feedData
        : (feedData.items as FeedLogItem[]) ?? [];
      setFeedLogs(items);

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

  const filteredLogs = useMemo(() => {
    if (selectedActivity === "ALL") return feedLogs;
    return feedLogs.filter((log) => log.activity_type === selectedActivity);
  }, [feedLogs, selectedActivity]);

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
        prev.map((item) => {
          const currentId = resolveLogId(item);
          if (currentId !== logId) return item;
          return {
            ...item,
            has_endorsed: true,
            endorsed_by_me: true,
            endorsement_count: (item.endorsement_count ?? 0) + 1,
          };
        })
      );
    } catch (err) {
      if (err instanceof ApiError) toast.error(err.detail);
    } finally {
      setEndorsingId(null);
    }
  };

  const handleOpenPhoto = async (log: FeedLogItem) => {
    const logId = resolveLogId(log);
    setLoadingPhotoId(logId);
    try {
      const res = await apiFetch<Record<string, string>>(`/logs/${logId}/photo`);
      const url = res.url || res.signed_url || res.photo_url;
      if (url) {
        setPhotoModal({
          url,
          author:
            log.learner_name ||
            log.full_name ||
            log.author_name ||
            `Classmate #${log.learner_id}`,
          activity:
            ACTIVITY_LABELS[log.activity_type as ActivityType] ??
            log.activity_type,
          date: log.activity_date,
        });
      } else {
        toast.error("Photo URL could not be loaded.");
      }
    } catch (err) {
      if (err instanceof ApiError) toast.error(err.detail);
    } finally {
      setLoadingPhotoId(null);
    }
  };

  return (
    <div className="w-full space-y-5 pb-6">
      {/* =====================================================================
          LIGHTWEIGHT HEADER & GOLD ALLOWANCE PILL
      ===================================================================== */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-2xl bg-[#000098] px-4 py-3.5 sm:px-5 sm:py-4 text-white shadow-sm">
        <div className="flex items-center justify-between sm:justify-start gap-3">
          <div>
            <h1 className="text-lg sm:text-xl font-bold tracking-tight text-white">
              Section Feed
            </h1>
            <p className="text-xs text-white/75">
              Cheer on classmates&apos; verified eco-actions
            </p>
          </div>

          <button
            type="button"
            onClick={loadFeedAndAllowance}
            disabled={isLoading}
            className="sm:hidden inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-white hover:bg-white/20"
            aria-label="Refresh Feed"
          >
            <RefreshCw
              className={`h-4 w-4 ${isLoading ? "animate-spin" : ""}`}
            />
          </button>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-2.5">
          <div
            aria-live="polite"
            className="flex w-full sm:w-auto items-center justify-between sm:justify-start gap-2.5 rounded-xl bg-[#FFD700] px-3.5 py-2 text-slate-950 shadow-2xs"
          >
            <span className="text-xs font-extrabold">
              Endorsements remaining today:
            </span>
            <span className="rounded-md bg-[#000098] px-2 py-0.5 text-xs font-black text-[#FFD700]">
              {remaining}/{dailyLimit}
            </span>
          </div>

          <button
            type="button"
            onClick={loadFeedAndAllowance}
            disabled={isLoading}
            className="hidden sm:inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 text-xs font-bold text-white hover:bg-white/20 transition-colors"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`}
            />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* =====================================================================
          SINGLE-ROW SWIPEABLE ACTIVITY FILTER TABS
      ===================================================================== */}
      <div
        role="tablist"
        aria-label="Filter feed by eco-activity"
        className="flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={selectedActivity === "ALL"}
          onClick={() => setSelectedActivity("ALL")}
          className={`shrink-0 text-xs font-bold transition-all ${
            selectedActivity === "ALL"
              ? "bg-[#000098] text-white rounded-full px-4 py-1.5 shadow-xs"
              : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 rounded-full px-4 py-1.5"
          }`}
        >
          All ({feedLogs.length})
        </button>

        {ACTIVITY_TYPES.map((activityKey) => {
          const isActive = selectedActivity === activityKey;
          return (
            <button
              key={activityKey}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setSelectedActivity(activityKey)}
              className={`shrink-0 text-xs font-bold transition-all ${
                isActive
                  ? "bg-[#000098] text-white rounded-full px-4 py-1.5 shadow-xs"
                  : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 rounded-full px-4 py-1.5"
              }`}
            >
              {ACTIVITY_LABELS[activityKey]}
            </button>
          );
        })}
      </div>

      {/* =====================================================================
          RESPONSIVE FEED GRID (1 Col Mobile • 2 Col Tablet • 3 Col Desktop)
      ===================================================================== */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
          {[1, 2, 3, 4, 5, 6].map((skeleton) => (
            <div
              key={skeleton}
              className="h-48 rounded-xl border border-slate-200 bg-white p-4 shadow-xs animate-pulse flex flex-col justify-between"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="h-9 w-9 rounded-full bg-slate-200" />
                  <div className="space-y-1.5">
                    <div className="h-3.5 w-24 rounded bg-slate-200" />
                    <div className="h-2.5 w-16 rounded bg-slate-100" />
                  </div>
                </div>
                <div className="h-6 w-14 rounded-full bg-slate-200" />
              </div>
              <div className="h-4 w-32 rounded bg-slate-100" />
              <div className="h-9 w-full rounded-xl bg-slate-200" />
            </div>
          ))}
        </div>
      ) : filteredLogs.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center shadow-xs">
          <div className="mx-auto mb-2.5 flex h-11 w-11 items-center justify-center rounded-2xl bg-[#000098]/10 text-[#000098]">
            <Users className="h-5 w-5" />
          </div>
          <p className="text-sm font-bold text-slate-900">
            No verified section logs yet
          </p>
          <p className="mt-1 text-xs text-slate-500 max-w-sm mx-auto">
            {selectedActivity === "ALL"
              ? "Approved logs from your section will appear here for peer endorsement."
              : "No logs match this filter. Try switching back to All."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
          {filteredLogs.map((log) => {
            const logId = resolveLogId(log);
            const pointsValue = resolvePoints(log);
            const isOwnLog = user?.id === log.learner_id;
            const alreadyEndorsed = Boolean(
              log.has_endorsed ?? log.endorsed_by_me
            );
            const isDisabled =
              remaining <= 0 ||
              alreadyEndorsed ||
              isOwnLog ||
              endorsingId === logId;

            const activityKey =
              (log.activity_type as ActivityType) || "Segregation";
            const badgeMeta =
              ACTIVITY_BADGE_META[activityKey] ??
              ACTIVITY_BADGE_META.Segregation;
            const ActivityIcon = badgeMeta.icon;
            const displayAuthor =
              log.learner_name ||
              log.full_name ||
              log.author_name ||
              `Classmate #${log.learner_id}`;

            return (
              <article
                key={logId}
                className="bg-white shadow-xs border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col justify-between transition-shadow hover:shadow-md"
              >
                <div>
                  {/* Top Row: Classmate Name + Gold Points Pill */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#000098]/10 text-[#000098]">
                        <User className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="truncate text-sm font-bold text-slate-900">
                            {displayAuthor}
                          </p>
                          {isOwnLog && (
                            <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                              You
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] font-medium text-slate-400">
                          {log.activity_date}
                        </p>
                      </div>
                    </div>

                    <span className="shrink-0 rounded-full bg-[#FFD700] px-2.5 py-0.5 text-xs font-black text-slate-950">
                      +{pointsValue} pts
                    </span>
                  </div>

                  {/* Middle: Activity Pill & Optional Description */}
                  <div className="mt-3">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-0.5 text-xs font-bold ${badgeMeta.pillClass}`}
                    >
                      <ActivityIcon className="h-3.5 w-3.5" />
                      <span>
                        {ACTIVITY_LABELS[activityKey] ?? log.activity_type}
                      </span>
                    </span>

                    {log.description && (
                      <p className="mt-2 text-xs sm:text-sm text-slate-600 leading-relaxed line-clamp-2">
                        {log.description}
                      </p>
                    )}
                  </div>
                </div>

                {/* Bottom Actions: View Photo + Gold (#FFD700) Endorse CTA */}
                <div className="mt-4 flex items-center gap-2 border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={() => handleOpenPhoto(log)}
                    disabled={loadingPhotoId === logId}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#000098] px-3 py-2 text-xs font-bold text-white transition hover:bg-blue-900 active:scale-95 disabled:opacity-60"
                  >
                    {loadingPhotoId === logId ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#FFD700]" />
                    ) : (
                      <Eye className="h-3.5 w-3.5 text-[#FFD700]" />
                    )}
                    <span>Photo</span>
                  </button>

                  <button
                    type="button"
                    disabled={isDisabled}
                    onClick={() => handleEndorse(logId)}
                    className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-black transition active:scale-95 ${
                      alreadyEndorsed
                        ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                        : isOwnLog
                        ? "bg-slate-100 text-slate-400 cursor-not-allowed"
                        : "bg-[#FFD700] text-slate-950 hover:bg-brand-gold-hover disabled:opacity-45 disabled:cursor-not-allowed"
                    }`}
                  >
                    {endorsingId === logId ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : alreadyEndorsed ? (
                      <Check className="h-3.5 w-3.5 text-emerald-700 stroke-[2.5]" />
                    ) : (
                      <HeartHandshake className="h-3.5 w-3.5 text-[#000098]" />
                    )}
                    <span>
                      {alreadyEndorsed
                        ? "Endorsed"
                        : isOwnLog
                        ? "Your Log"
                        : "Endorse"}
                    </span>
                    <span className="rounded-full bg-black/10 px-1.5 py-0.5 text-[10px] font-black">
                      {log.endorsement_count ?? 0}
                    </span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* =====================================================================
          PHOTO PREVIEW MODAL
      ===================================================================== */}
      {photoModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Classmate Eco-Photo Preview"
          onClick={() => setPhotoModal(null)}
        >
          <div
            className="w-full max-w-lg overflow-hidden rounded-2xl bg-slate-900 shadow-2xl border border-white/10"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between bg-[#000098] px-4 py-3 text-white">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-white">
                  {photoModal.author} • {photoModal.activity}
                </p>
                <p className="text-[11px] text-white/75">{photoModal.date}</p>
              </div>
              <button
                type="button"
                onClick={() => setPhotoModal(null)}
                className="rounded-lg bg-white/10 p-1.5 text-white hover:bg-white/20"
                aria-label="Close photo preview"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex max-h-[75vh] items-center justify-center bg-black p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={photoModal.url}
                alt={`${photoModal.author} verified eco-action`}
                className="max-h-[70vh] w-auto object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}



