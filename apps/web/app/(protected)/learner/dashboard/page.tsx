"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Award,
  Camera,
  CheckCircle2,
  ChevronRight,
  Clock,
  Flower2,
  Heart,
  Leaf,
  Recycle,
  ShieldCheck,
  Sparkles,
  Sprout,
  Trash2,
  Trees,
  Users,
  XCircle,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { EcoLog, EcoProfile, PaginatedLogsResponse } from "@/types/api";
import {
  ACTIVITY_LABELS,
  ACTIVITY_POINTS,
  ACTIVITY_TYPES,
  ActivityType,
  LEARNER_RANK_META,
  LearnerRank,
} from "@/lib/constants";

const QUEST_ACTIVITY_STYLE: Record<
  ActivityType,
  {
    icon: React.ComponentType<{ className?: string }>;
    accentBg: string;
    iconColor: string;
    shortTag: string;
  }
> = {
  Segregation: {
    icon: Trash2,
    accentBg: "bg-sky-50 border-sky-200/80 hover:border-sky-400",
    iconColor: "text-sky-600 bg-sky-100",
    shortTag: "Sort Waste",
  },
  Recycling: {
    icon: Recycle,
    accentBg: "bg-teal-50 border-teal-200/80 hover:border-teal-400",
    iconColor: "text-teal-700 bg-teal-100",
    shortTag: "Upcycle Items",
  },
  Gardening: {
    icon: Sprout,
    accentBg: "bg-lime-50 border-lime-200/80 hover:border-lime-400",
    iconColor: "text-garden-foliage bg-lime-100",
    shortTag: "Plant & Care",
  },
  Clean_Up: {
    icon: Sparkles,
    accentBg: "bg-amber-50 border-amber-200/80 hover:border-amber-400",
    iconColor: "text-amber-700 bg-amber-100",
    shortTag: "Campus Sweep",
  },
};

const RANK_PROGRESSION_THRESHOLDS: Record<
  LearnerRank,
  {
    minPoints: number;
    nextRankPoints: number | null;
    nextRankLabel: string;
    rankImagePath: string;
  }
> = {
  Eco_Seed: {
    minPoints: 0,
    nextRankPoints: 100,
    nextRankLabel: "Green Sprout",
    rankImagePath: "/images/ranks/eco-seed.png",
  },
  Sprout: {
    minPoints: 100,
    nextRankPoints: 300,
    nextRankLabel: "Forest Guardian",
    rankImagePath: "/images/ranks/sprout.png",
  },
  Forest_Guardian: {
    minPoints: 300,
    nextRankPoints: null,
    nextRankLabel: "Max Rank Reached",
    rankImagePath: "/images/ranks/forest-guardian.png",
  },
};

export default function LearnerDashboardPage() {
  const [learnerProfile, setLearnerProfile] = useState<EcoProfile | null>(null);
  const [recentQuestLogs, setRecentQuestLogs] = useState<EcoLog[]>([]);
  const [isDashboardLoading, setIsDashboardLoading] = useState<boolean>(true);
  const [hasRankImageError, setHasRankImageError] = useState<boolean>(false);

  useEffect(() => {
    async function fetchLearnerDashboardData() {
      try {
        const [profileResponse, logsResponse] = await Promise.all([
          apiFetch<EcoProfile>("/profiles/me"),
          apiFetch<PaginatedLogsResponse | EcoLog[]>("/logs/mine", {
            params: { limit: 5, offset: 0 },
          }),
        ]);

        setLearnerProfile(profileResponse);
        setRecentQuestLogs(
          Array.isArray(logsResponse) ? logsResponse : logsResponse.items ?? []
        );
      } catch {
        // Handled gracefully by API client
      } finally {
        setIsDashboardLoading(false);
      }
    }

    fetchLearnerDashboardData();
  }, []);

  const currentRankKey: LearnerRank = learnerProfile?.rank ?? "Eco_Seed";
  const rankMetadata =
    LEARNER_RANK_META[currentRankKey] ?? LEARNER_RANK_META.Eco_Seed;
  const currentEcoPoints = learnerProfile?.total_points ?? 0;

  const rankCalculation = useMemo(() => {
    const stageConfig =
      RANK_PROGRESSION_THRESHOLDS[currentRankKey] ??
      RANK_PROGRESSION_THRESHOLDS.Eco_Seed;

    if (!stageConfig.nextRankPoints) {
      return {
        progressPercentage: 100,
        pointsRemaining: 0,
        nextRankLabel: stageConfig.nextRankLabel,
        nextRankPoints: null,
        rankImagePath: stageConfig.rankImagePath,
      };
    }

    const span = stageConfig.nextRankPoints - stageConfig.minPoints;
    const earnedInStage = Math.max(0, currentEcoPoints - stageConfig.minPoints);
    const percentage = Math.min(
      100,
      Math.max(6, Math.round((earnedInStage / span) * 100))
    );

    return {
      progressPercentage: percentage,
      pointsRemaining: Math.max(
        0,
        stageConfig.nextRankPoints - currentEcoPoints
      ),
      nextRankLabel: stageConfig.nextRankLabel,
      nextRankPoints: stageConfig.nextRankPoints,
      rankImagePath: stageConfig.rankImagePath,
    };
  }, [currentRankKey, currentEcoPoints]);

  if (isDashboardLoading) {
    return (
      <div className="w-full space-y-5 pb-6">
        <div className="h-56 rounded-3xl bg-brand-blue/10 animate-pulse" />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[1, 2, 3, 4].map((skeletonId) => (
            <div
              key={skeletonId}
              className="h-24 rounded-2xl bg-slate-200/70 animate-pulse"
            />
          ))}
        </div>
        <div className="h-64 rounded-3xl bg-slate-200/70 animate-pulse" />
      </div>
    );
  }

  return (
    <div className="w-full space-y-6 pb-6">
      {/* =====================================================================
          30% BRAND BLUE + 10% GOLD: GAMIFIED PLAYER HUD & LEVEL-UP CARD
      ===================================================================== */}
      <section
        aria-label="Learner Status HUD"
        className="relative overflow-hidden rounded-3xl bg-linear-to-br from-brand-blue via-brand-blue to-brand-blue-muted p-5 sm:p-6 text-white shadow-xl ring-1 ring-white/10"
      >
        {/* Subtle decorative background glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-16 -right-16 h-48 w-48 rounded-full bg-brand-gold/10 blur-2xl"
        />

        {/* Top Row: Player Avatar/Rank Emblem + Identity + Gold XP Counter */}
        <div className="relative z-10 flex items-start justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            {/* Rank Emblem Slot (Supports custom image or animated icon fallback) */}
            <div className="relative flex h-14 w-14 sm:h-16 sm:w-16 shrink-0 items-center justify-center rounded-2xl bg-white/10 ring-2 ring-brand-gold/60 shadow-inner overflow-hidden">
              {!hasRankImageError ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={rankCalculation.rankImagePath}
                  alt={rankMetadata.label}
                  onError={() => setHasRankImageError(true)}
                  className="h-full w-full object-contain p-1.5 animate-float-up"
                />
              ) : currentRankKey === "Forest_Guardian" ? (
                <Trees className="h-8 w-8 text-brand-gold animate-float-up" />
              ) : currentRankKey === "Sprout" ? (
                <Sprout className="h-8 w-8 text-garden-sprout animate-float-up" />
              ) : (
                <Leaf className="h-8 w-8 text-brand-gold animate-float-up" />
              )}
            </div>

            <div className="min-w-0">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-extrabold tracking-wide text-brand-gold uppercase ring-1 ring-brand-gold/30">
                <Award className="h-3 w-3 shrink-0" />
                <span className="truncate">{rankMetadata.label}</span>
              </div>
              <h1 className="mt-1 truncate text-lg sm:text-2xl font-extrabold tracking-tight text-white">
                {learnerProfile?.full_name || "Eco-Learner"}
              </h1>
              <p className="truncate text-xs text-brand-blue-light/85 font-medium">
                {learnerProfile?.section_name || "Assigned Section"}
              </p>
            </div>
          </div>

          {/* 10% Accent: Gold XP Counter Pill */}
          <div className="shrink-0 rounded-2xl bg-brand-gold px-3.5 py-2 text-right text-brand-gold-foreground shadow-md ring-2 ring-white/20">
            <div className="flex items-center justify-end gap-1 text-[10px] font-black uppercase tracking-wider text-slate-800">
              <Sparkles className="h-3 w-3 fill-current" />
              <span>Eco-XP</span>
            </div>
            <p className="text-xl sm:text-2xl font-black leading-none tracking-tight text-slate-950 mt-0.5">
              {currentEcoPoints.toLocaleString()}
            </p>
          </div>
        </div>

        {/* Middle Row: Rank XP Level-Up Progress Bar */}
        <div className="relative z-10 mt-5 rounded-2xl bg-slate-950/25 p-3.5 ring-1 ring-white/10">
          <div className="flex items-center justify-between text-xs font-bold mb-1.5">
            <span className="text-brand-blue-light flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-brand-gold" />
              <span>Rank Progress</span>
            </span>
            <span className="text-brand-gold font-extrabold">
              {rankCalculation.nextRankPoints
                ? `${rankCalculation.pointsRemaining} XP to ${rankCalculation.nextRankLabel}`
                : "Max Rank Unlocked! 🌟"}
            </span>
          </div>

          <div
            role="progressbar"
            aria-valuenow={rankCalculation.progressPercentage}
            aria-valuemin={0}
            aria-valuemax={100}
            className="h-2.5 w-full overflow-hidden rounded-full bg-white/15 p-0.5"
          >
            <div
              className="h-full rounded-full bg-linear-to-r from-brand-gold via-amber-300 to-garden-sprout transition-all duration-500"
              style={{ width: `${rankCalculation.progressPercentage}%` }}
            />
          </div>
        </div>

        {/* Bottom Row: Compact 3-Column Mobile Stats HUD */}
        <div className="relative z-10 mt-3.5 grid grid-cols-3 gap-2 sm:gap-3">
          <div className="rounded-xl bg-white/10 px-3 py-2.5 text-center backdrop-blur-xs ring-1 ring-white/10">
            <div className="flex items-center justify-center gap-1 text-[11px] font-bold text-brand-blue-light">
              <CheckCircle2 className="h-3.5 w-3.5 text-garden-sprout shrink-0" />
              <span className="truncate">Verified</span>
            </div>
            <p className="mt-0.5 text-lg sm:text-xl font-black text-white">
              {learnerProfile?.verified_logs_count ?? 0}
            </p>
          </div>

          <div className="rounded-xl bg-white/10 px-3 py-2.5 text-center backdrop-blur-xs ring-1 ring-white/10">
            <div className="flex items-center justify-center gap-1 text-[11px] font-bold text-brand-blue-light">
              <Clock className="h-3.5 w-3.5 text-brand-gold shrink-0" />
              <span className="truncate">Pending</span>
            </div>
            <p className="mt-0.5 text-lg sm:text-xl font-black text-white">
              {learnerProfile?.pending_logs_count ?? 0}
            </p>
          </div>

          <div className="rounded-xl bg-white/10 px-3 py-2.5 text-center backdrop-blur-xs ring-1 ring-white/10">
            <div className="flex items-center justify-center gap-1 text-[11px] font-bold text-brand-blue-light">
              <Heart className="h-3.5 w-3.5 fill-brand-gold text-brand-gold shrink-0" />
              <span className="truncate">Endorsed</span>
            </div>
            <p className="mt-0.5 text-lg sm:text-xl font-black text-white">
              {learnerProfile?.endorsements_received ?? 0}
            </p>
          </div>
        </div>
      </section>

      {/* =====================================================================
          60% NEUTRAL SURFACE: INTERACTIVE "DAILY ECO-QUESTS" LAUNCHPAD
      ===================================================================== */}
      <section aria-label="Daily Eco-Quests">
        <div className="flex items-center justify-between px-1 mb-3">
          <div>
            <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
              Active Eco-Quests
            </h2>
            <p className="text-xs text-slate-500">
              Tap an activity below to snap a photo &amp; claim Eco-XP
            </p>
          </div>
          <Link
            href="/learner/submit"
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-blue px-3.5 py-2 text-xs font-extrabold text-white shadow-xs transition hover:bg-brand-blue-hover active:scale-95"
          >
            <Camera className="h-3.5 w-3.5 text-brand-gold" />
            <span>Snap Photo</span>
          </Link>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3.5">
          {ACTIVITY_TYPES.map((activityKey) => {
            const questStyle = QUEST_ACTIVITY_STYLE[activityKey];
            const QuestIcon = questStyle.icon;
            const pointReward = ACTIVITY_POINTS[activityKey];

            return (
              <Link
                key={activityKey}
                href={`/learner/submit?type=${activityKey}`}
                className={`group relative flex flex-col justify-between rounded-2xl border p-3.5 transition-all active:scale-[0.98] shadow-2xs ${questStyle.accentBg}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-xl ${questStyle.iconColor}`}
                  >
                    <QuestIcon className="h-5 w-5" />
                  </div>
                  <span className="rounded-full bg-brand-gold px-2.5 py-0.5 text-[11px] font-black text-brand-gold-foreground shadow-2xs">
                    +{pointReward} XP
                  </span>
                </div>

                <div className="mt-3">
                  <p className="text-xs sm:text-sm font-extrabold text-slate-900 group-hover:text-brand-blue transition-colors">
                    {ACTIVITY_LABELS[activityKey]}
                  </p>
                  <p className="text-[11px] font-medium text-slate-500 mt-0.5 flex items-center justify-between">
                    <span>{questStyle.shortTag}</span>
                    <ChevronRight className="h-3.5 w-3.5 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* =====================================================================
          30% NATURAL GARDEN THEME: VIRTUAL GARDEN & CLASSMATE FEED PORTALS
      ===================================================================== */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <Link
          href="/learner/garden"
          className="group relative overflow-hidden rounded-2xl bg-linear-to-r from-garden-canopy to-garden-foliage p-4 text-white shadow-md transition-transform active:scale-[0.99]"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15 text-garden-sprout ring-1 ring-white/20">
                <Flower2 className="h-6 w-6 animate-sway-slow" />
              </div>
              <div>
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-garden-sprout">
                  Section Sanctuary
                </span>
                <h3 className="text-sm sm:text-base font-extrabold text-white">
                  Visit Virtual Garden
                </h3>
                <p className="text-xs text-emerald-100/90 mt-0.5">
                  See your section&apos;s stage &amp; Top 10 leaderboard
                </p>
              </div>
            </div>
            <ChevronRight className="h-5 w-5 text-white/70 group-hover:translate-x-1 transition-transform shrink-0" />
          </div>
        </Link>

        <Link
          href="/learner/feed"
          className="group relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs transition-all hover:border-brand-blue/40 active:scale-[0.99]"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-brand-gold/25 text-slate-900 ring-1 ring-brand-gold">
                <Users className="h-6 w-6 text-brand-blue" />
              </div>
              <div>
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-brand-blue">
                  Peer Boost • 5/Day
                </span>
                <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                  Endorse Classmates
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Cheer on verified eco-actions from your section
                </p>
              </div>
            </div>
            <ChevronRight className="h-5 w-5 text-slate-400 group-hover:translate-x-1 transition-transform shrink-0" />
          </div>
        </Link>
      </section>

      {/* =====================================================================
          60% CLEAN WHITE CARD: RECENT QUEST LOG HISTORY
      ===================================================================== */}
      <section className="rounded-3xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-2xs">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              Recent Quest Logs
            </h2>
            <p className="text-xs text-slate-500">
              Your latest 5 eco-action photo submissions
            </p>
          </div>
          <Link
            href="/learner/logs"
            className="inline-flex items-center gap-1 rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-extrabold text-brand-blue hover:bg-brand-blue-light transition-colors"
          >
            <span>View All</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {recentQuestLogs.length === 0 ? (
          <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/50 py-10 px-4 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-blue-light text-brand-blue mb-3">
              <Camera className="h-6 w-6" />
            </div>
            <p className="text-sm font-extrabold text-slate-800">
              Your Quest Log is Empty!
            </p>
            <p className="mt-1 text-xs text-slate-500 max-w-xs mx-auto">
              Complete your first eco-action today to start earning Eco-XP for
              yourself and your section garden.
            </p>
            <Link
              href="/learner/submit"
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-brand-gold px-4 py-2.5 text-xs font-black text-brand-gold-foreground shadow-xs hover:bg-brand-gold-hover"
            >
              <Camera className="h-4 w-4" />
              Log Your First Eco-Action
            </Link>
          </div>
        ) : (
          <div className="space-y-2.5">
            {recentQuestLogs.map((questLog) => {
              const rawLog = questLog as EcoLog & {
                log_id?: number;
                points_value?: number;
                points_awarded?: number;
              };
              const logId = rawLog.log_id ?? questLog.id;
              const pointsValue =
                rawLog.points_value ??
                rawLog.points_awarded ??
                questLog.points ??
                ACTIVITY_POINTS[questLog.activity_type] ??
                0;

              const activityConfig =
                QUEST_ACTIVITY_STYLE[questLog.activity_type] ??
                QUEST_ACTIVITY_STYLE.Segregation;
              const ActivityIcon = activityConfig.icon;
              const normalizedStatus = String(
                questLog.status || "PENDING"
              ).toUpperCase();

              const questStatusConfig =
                normalizedStatus === "VERIFIED" ||
                normalizedStatus === "APPROVED"
                  ? {
                      label: "Verified",
                      badgeClass:
                        "bg-emerald-100 text-emerald-900 border-emerald-300",
                      icon: CheckCircle2,
                    }
                  : normalizedStatus === "REJECTED"
                  ? {
                      label: "Rejected",
                      badgeClass: "bg-red-100 text-red-900 border-red-300",
                      icon: XCircle,
                    }
                  : {
                      label: "Pending",
                      badgeClass:
                        "bg-brand-gold/30 text-amber-950 border-amber-400",
                      icon: Clock,
                    };

              const StatusIcon = questStatusConfig.icon;

              return (
                <div
                  key={logId}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-slate-50/70 p-3.5 transition-colors hover:bg-slate-100/70"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${activityConfig.iconColor}`}
                    >
                      <ActivityIcon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-extrabold text-slate-900">
                        {ACTIVITY_LABELS[questLog.activity_type] ??
                          questLog.activity_type}
                      </p>
                      <p className="text-xs font-medium text-slate-500">
                        {questLog.activity_date}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="rounded-lg bg-brand-gold px-2.5 py-1 text-xs font-black text-brand-gold-foreground shadow-2xs">
                      +{pointsValue} XP
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold ${questStatusConfig.badgeClass}`}
                    >
                      <StatusIcon className="h-3 w-3" />
                      <span className="hidden xs:inline">
                        {questStatusConfig.label}
                      </span>
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}