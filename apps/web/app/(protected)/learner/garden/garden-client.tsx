"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Award,
  CheckCircle2,
  Crown,
  Flower2,
  Loader2,
  Lock,
  RefreshCw,
  Sparkles,
  Sprout,
  Trees,
  Trophy,
  Users,
} from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api";
import { useAuth } from "@/context/auth-context";
import { LEARNER_RANK_META } from "@/lib/constants";
import type { GardenStage, LearnerRank } from "@/lib/constants";

type MeApiResponse = {
  user_id?: string | number | null;
  id?: string | number | null;
  username?: string | null;
  full_name?: string | null;
  section_id?: number | string | null;
  section_name?: string | null;
};

type ProfileSectionResponse = {
  section_id?: number | string | null;
  section_name?: string | null;
};

type GardenApiResponse = {
  section_id?: number | string | null;
  section_name?: string | null;
  total_points?: number | string | null;
  garden_stage?: string | null;
  next_stage?: string | null;
  points_to_next_stage?: number | string | null;
  progress_percentage?: number | string | null;
};

type GardenData = {
  sectionId: number | null;
  sectionName: string;
  totalPoints: number;
  stage: GardenStage;
  nextStage: GardenStage | null;
  pointsToNextStage?: number;
  progressPercentage?: number;
};

type ApiLeaderboardEntry = {
  rank?: number | string | null;
  rank_position?: number | string | null;
  user_id?: string | number | null;
  learner_id?: string | number | null;
  id?: string | number | null;
  full_name?: string | null;
  learner_name?: string | null;
  username?: string | null;
  total_points?: number | string | null;
  points?: number | string | null;
  eco_rank?: string | null;
  current_rank?: string | null;
  learner_rank?: string | null;
};

type LeaderboardApiResponse =
  | ApiLeaderboardEntry[]
  | {
      top_10?: ApiLeaderboardEntry[] | null;
      items?: ApiLeaderboardEntry[] | null;
      leaderboard?: ApiLeaderboardEntry[] | null;
      entries?: ApiLeaderboardEntry[] | null;
      my_position?: ApiLeaderboardEntry | null;
      total_learners?: number | string | null;
      section_name?: string | null;
    };

type LeaderboardRow = {
  key: string;
  userId: string | null;
  username: string | null;
  fullName: string;
  rankPosition: number;
  learnerRank: LearnerRank;
  totalPoints: number;
};

type LeaderboardData = {
  entries: LeaderboardRow[];
  myPosition: LeaderboardRow | null;
  totalLearners: number | null;
  sectionName: string | null;
};

type ApiSectionStanding = {
  rank?: number | string | null;
  rank_position?: number | string | null;
  section_id?: number | string | null;
  section_name?: string | null;
  total_points?: number | string | null;
  points?: number | string | null;
  garden_stage?: string | null;
};

type SectionStandingsResponse =
  | ApiSectionStanding[]
  | {
      items?: ApiSectionStanding[] | null;
      standings?: ApiSectionStanding[] | null;
      sections?: ApiSectionStanding[] | null;
    };

type SectionStanding = {
  rank: number;
  sectionId: number;
  sectionName: string;
  totalPoints: number;
  gardenStage: GardenStage;
};

type AuthUserLike = {
  id?: string | number | null;
  user_id?: string | number | null;
  username?: string | null;
  section_id?: string | number | null;
  section_name?: string | null;
};

const GARDEN_STAGES_ORDER: GardenStage[] = [
  "Barren_Plot",
  "Seedling_Bed",
  "Blooming_Garden",
  "Eco_Sanctuary",
];

const GARDEN_STAGE_CONFIG: Record<
  GardenStage,
  {
    step: number;
    title: string;
    subtitle: string;
    minPoints: number;
    nextPoints: number | null;
  }
> = {
  Barren_Plot: {
    step: 1,
    title: "Barren Plot",
    subtitle: "Freshly tilled soil, ready for your section's first seeds.",
    minPoints: 0,
    nextPoints: 250,
  },
  Seedling_Bed: {
    step: 2,
    title: "Seedling Bed",
    subtitle: "Young shoots are taking root across your section garden.",
    minPoints: 250,
    nextPoints: 600,
  },
  Blooming_Garden: {
    step: 3,
    title: "Blooming Garden",
    subtitle: "Flowers and pollinators are bringing your garden to life.",
    minPoints: 600,
    nextPoints: 1200,
  },
  Eco_Sanctuary: {
    step: 4,
    title: "Eco-Sanctuary",
    subtitle: "A thriving, self-sustaining campus garden in full bloom.",
    minPoints: 1200,
    nextPoints: null,
  },
};

const GARDEN_SCENE_PALETTE: Record<
  GardenStage,
  {
    sky: string;
    hills: string;
    meadow: string;
    foreground: string;
    header: string;
    subtitle: string;
    cloud: string;
    sun: string;
  }
> = {
  Barren_Plot: {
    sky: "bg-linear-to-b from-sky-200 via-amber-50 to-orange-100",
    hills: "bg-stone-400",
    meadow: "bg-linear-to-b from-amber-700 via-lime-800 to-lime-900",
    foreground: "bg-linear-to-b from-lime-800 to-emerald-950",
    header: "text-slate-950",
    subtitle: "text-slate-700",
    cloud: "bg-white/85",
    sun: "bg-amber-300",
  },
  Seedling_Bed: {
    sky: "bg-linear-to-b from-sky-300 via-sky-100 to-lime-100",
    hills: "bg-lime-400",
    meadow: "bg-linear-to-b from-lime-600 via-green-700 to-emerald-900",
    foreground: "bg-linear-to-b from-green-700 to-emerald-950",
    header: "text-slate-950",
    subtitle: "text-slate-700",
    cloud: "bg-white/80",
    sun: "bg-amber-300",
  },
  Blooming_Garden: {
    sky: "bg-linear-to-b from-sky-400 via-sky-200 to-emerald-100",
    hills: "bg-emerald-400",
    meadow: "bg-linear-to-b from-emerald-500 via-green-700 to-emerald-950",
    foreground: "bg-linear-to-b from-green-700 to-emerald-950",
    header: "text-slate-950",
    subtitle: "text-slate-700",
    cloud: "bg-white/75",
    sun: "bg-amber-300",
  },
  Eco_Sanctuary: {
    sky: "bg-linear-to-b from-indigo-950 via-teal-800 to-emerald-500",
    hills: "bg-emerald-800",
    meadow: "bg-linear-to-b from-emerald-600 via-emerald-800 to-emerald-950",
    foreground: "bg-linear-to-b from-emerald-800 to-slate-950",
    header: "text-white",
    subtitle: "text-emerald-100",
    cloud: "bg-white/30",
    sun: "bg-amber-200",
  },
};

const EMPTY_LEADERBOARD: LeaderboardData = {
  entries: [],
  myPosition: null,
  totalLearners: null,
  sectionName: null,
};

function toFiniteNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }

  return undefined;
}

function toPositiveInteger(value: unknown): number | undefined {
  const parsed = toFiniteNumber(value);
  if (parsed === undefined || parsed <= 0) return undefined;
  return Math.floor(parsed);
}

function normalizeIdentifier(value: unknown): string | null {
  if (value === null || value === undefined) return null;

  const normalized = String(value).trim().toLowerCase();
  return normalized.length > 0 ? normalized : null;
}

function normalizeRank(value: unknown): LearnerRank {
  if (
    value === "Eco_Seed" ||
    value === "Sprout" ||
    value === "Forest_Guardian"
  ) {
    return value;
  }

  return "Eco_Seed";
}

function normalizeGardenStage(value: unknown): GardenStage {
  const stage = String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");

  if (stage.includes("sanctuary")) return "Eco_Sanctuary";
  if (stage.includes("blooming")) return "Blooming_Garden";
  if (stage.includes("seedling")) return "Seedling_Bed";

  return "Barren_Plot";
}

function getApiErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    return error.detail || error.message || fallback;
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  return fallback;
}

function normalizeGardenResponse(
  response: GardenApiResponse,
  fallbackSectionId: number,
  fallbackSectionName: string | null
): GardenData {
  const stage = normalizeGardenStage(response.garden_stage);
  const stageIndex = GARDEN_STAGES_ORDER.indexOf(stage);
  const inferredNextStage =
    stageIndex >= 0 ? GARDEN_STAGES_ORDER[stageIndex + 1] ?? null : null;

  const suppliedNextStage =
    typeof response.next_stage === "string" && response.next_stage.trim()
      ? normalizeGardenStage(response.next_stage)
      : undefined;

  const nextStage =
    stage === "Eco_Sanctuary"
      ? null
      : suppliedNextStage ?? inferredNextStage;

  const pointsToNextStage = toFiniteNumber(response.points_to_next_stage);
  const progressPercentage = toFiniteNumber(response.progress_percentage);

  return {
    sectionId:
      toPositiveInteger(response.section_id) ?? fallbackSectionId,
    sectionName:
      response.section_name?.trim() ||
      fallbackSectionName ||
      "Your Section",
    totalPoints: toFiniteNumber(response.total_points) ?? 0,
    stage,
    nextStage,
    pointsToNextStage,
    progressPercentage:
      progressPercentage === undefined
        ? undefined
        : Math.min(100, Math.max(0, progressPercentage)),
  };
}

function normalizeLeaderboardRow(
  entry: ApiLeaderboardEntry,
  index: number
): LeaderboardRow {
  const userId = normalizeIdentifier(
    entry.user_id ?? entry.learner_id ?? entry.id
  );
  const username = entry.username?.trim() || null;
  const rankPosition =
    toFiniteNumber(entry.rank_position ?? entry.rank) ?? index + 1;

  return {
    key: userId ?? username?.toLowerCase() ?? `learner-${index}`,
    userId,
    username,
    fullName:
      entry.full_name?.trim() ||
      entry.learner_name?.trim() ||
      username ||
      "Learner",
    rankPosition: Math.max(1, Math.floor(rankPosition)),
    learnerRank: normalizeRank(
      entry.eco_rank ?? entry.current_rank ?? entry.learner_rank
    ),
    totalPoints:
      toFiniteNumber(entry.total_points ?? entry.points) ?? 0,
  };
}

function normalizeLeaderboardResponse(
  response: LeaderboardApiResponse
): LeaderboardData {
  const objectResponse = Array.isArray(response) ? null : response;

  const rawEntries = Array.isArray(response)
    ? response
    : response.top_10 ??
      response.items ??
      response.leaderboard ??
      response.entries ??
      [];

  const entries = rawEntries.map(normalizeLeaderboardRow);

  const myPosition =
    objectResponse?.my_position != null
      ? normalizeLeaderboardRow(objectResponse.my_position, -1)
      : null;

  return {
    entries,
    myPosition,
    totalLearners:
      toFiniteNumber(objectResponse?.total_learners) ?? null,
    sectionName: objectResponse?.section_name?.trim() || null,
  };
}

function normalizeStandingsResponse(
  response: SectionStandingsResponse
): SectionStanding[] {
  const rawItems = Array.isArray(response)
    ? response
    : response.items ?? response.standings ?? response.sections ?? [];

  return rawItems.flatMap((item, index) => {
    const sectionId = toPositiveInteger(item.section_id);
    if (sectionId === undefined) return [];

    const position =
      toFiniteNumber(item.rank_position ?? item.rank) ?? index + 1;

    return [
      {
        rank: Math.max(1, Math.floor(position)),
        sectionId,
        sectionName: item.section_name?.trim() || `Section #${sectionId}`,
        totalPoints:
          toFiniteNumber(item.total_points ?? item.points) ?? 0,
        gardenStage: normalizeGardenStage(item.garden_stage),
      },
    ];
  });
}

function GardenTree({
  left,
  scale = 1,
  variant = 0,
}: {
  left: number;
  scale?: number;
  variant?: number;
}) {
  const treeColors = [
    { dark: "#065F46", mid: "#047857", light: "#10B981" },
    { dark: "#064E3B", mid: "#059669", light: "#34D399" },
    { dark: "#065F46", mid: "#15803D", light: "#22C55E" },
  ][variant % 3];

  return (
    <div
      aria-hidden="true"
      className="absolute z-2 h-40 w-24"
      style={{
        left: `${left}%`,
        bottom: "19%",
        transform: `translateX(-50%) scale(${scale})`,
        transformOrigin: "bottom center",
      }}
    >
      <div className="absolute bottom-0 left-1/2 h-24 w-4 -translate-x-1/2 rounded-t-full bg-linear-to-r from-amber-950 via-amber-800 to-amber-950" />
      <div
        className="absolute bottom-[48%] left-1/2 h-20 w-20 -translate-x-1/2 rounded-full shadow-inner"
        style={{ backgroundColor: treeColors.dark }}
      />
      <div
        className="absolute bottom-[57%] left-[4%] h-14 w-14 rounded-full"
        style={{ backgroundColor: treeColors.mid }}
      />
      <div
        className="absolute bottom-[54%] right-[2%] h-16 w-16 rounded-full"
        style={{ backgroundColor: treeColors.mid }}
      />
      <div
        className="absolute bottom-[67%] left-1/2 h-14 w-14 -translate-x-1/2 rounded-full"
        style={{ backgroundColor: treeColors.light }}
      />
      <div className="absolute bottom-[55%] left-[30%] h-2 w-2 rounded-full bg-[#FFD700]" />
      <div className="absolute bottom-[68%] right-[28%] h-2 w-2 rounded-full bg-[#FFD700]" />
    </div>
  );
}

function GardenPlant({
  left,
  height,
  flowerColor,
  scale = 1,
}: {
  left: number;
  height: number;
  flowerColor?: string;
  scale?: number;
}) {
  return (
    <div
      aria-hidden="true"
      className="absolute z-20 h-28 w-12 animate-sway-slow motion-reduce:animate-none"
      style={{
        left: `${left}%`,
        bottom: "24%",
        transform: `translateX(-50%) scale(${scale})`,
        transformOrigin: "bottom center",
      }}
    >
      <div
        className="absolute bottom-0 left-1/2 w-1.5 -translate-x-1/2 rounded-full bg-emerald-800"
        style={{ height: `${height}px` }}
      />
      <div
        className="absolute left-1/2 h-3.5 w-7 rounded-full bg-lime-500"
        style={{
          bottom: `${height * 0.46}px`,
          transform: "translateX(-100%) rotate(-30deg)",
        }}
      />
      <div
        className="absolute left-1/2 h-3.5 w-7 rounded-full bg-lime-400"
        style={{
          bottom: `${height * 0.64}px`,
          transform: "translateX(0) rotate(30deg)",
        }}
      />

      {flowerColor ? (
        <div
          className="absolute left-1/2 h-8 w-8"
          style={{
            bottom: `${height - 5}px`,
            transform: "translateX(-50%)",
          }}
        >
          <span
            className="absolute left-0 top-2 h-4 w-4 rounded-full"
            style={{ backgroundColor: flowerColor }}
          />
          <span
            className="absolute right-0 top-2 h-4 w-4 rounded-full"
            style={{ backgroundColor: flowerColor }}
          />
          <span
            className="absolute left-2 top-0 h-4 w-4 rounded-full"
            style={{ backgroundColor: flowerColor }}
          />
          <span
            className="absolute bottom-0 left-2 h-4 w-4 rounded-full"
            style={{ backgroundColor: flowerColor }}
          />
          <span className="absolute left-2.75 top-2.75 h-2.5 w-2.5 rounded-full bg-[#FFD700] shadow-sm" />
        </div>
      ) : null}
    </div>
  );
}

function GardenScene({
  stage,
  sectionName,
  totalPoints,
  isPreview,
}: {
  stage: GardenStage;
  sectionName: string;
  totalPoints: number;
  isPreview: boolean;
}) {
  const palette = GARDEN_SCENE_PALETTE[stage];
  const stageMeta = GARDEN_STAGE_CONFIG[stage];
  const isSanctuary = stage === "Eco_Sanctuary";
  const isBlooming =
    stage === "Blooming_Garden" || stage === "Eco_Sanctuary";
  const hasSeedlings =
    stage !== "Barren_Plot";

  const plants =
    stage === "Barren_Plot"
      ? [{ left: 49, height: 27, scale: 0.7 }]
      : stage === "Seedling_Bed"
        ? [
            { left: 23, height: 47, scale: 0.8 },
            { left: 36, height: 57, scale: 0.9 },
            { left: 50, height: 63, scale: 1 },
            { left: 64, height: 52, scale: 0.9 },
            { left: 77, height: 45, scale: 0.8 },
          ]
        : [
            {
              left: 22,
              height: 64,
              scale: 0.85,
              flowerColor: "#F43F5E",
            },
            {
              left: 34,
              height: 73,
              scale: 0.95,
              flowerColor: "#FB923C",
            },
            {
              left: 46,
              height: 84,
              scale: 1,
              flowerColor: "#FFD700",
            },
            {
              left: 58,
              height: 74,
              scale: 0.95,
              flowerColor: "#EC4899",
            },
            {
              left: 70,
              height: 62,
              scale: 0.85,
              flowerColor: "#A855F7",
            },
            {
              left: 82,
              height: 54,
              scale: 0.75,
              flowerColor: "#FB923C",
            },
          ];

  return (
    <div
      className={`relative isolate h-85 overflow-hidden transition-colors duration-500 sm:h-95 lg:h-102.5 ${palette.sky}`}
    >
      {/* CSS-only garden scenery */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 select-none"
      >
        <div className="absolute inset-x-0 top-0 h-2/3 bg-linear-to-b from-white/15 to-transparent" />

        <div
          className={`absolute right-[12%] top-[20%] h-14 w-14 rounded-full shadow-[0_0_50px_15px_rgba(255,215,0,0.25)] sm:h-16 sm:w-16 ${palette.sun}`}
        />

        <div className={`absolute left-[10%] top-[22%] h-4 w-20 rounded-full ${palette.cloud}`}>
          <span className={`absolute -top-3 left-4 h-7 w-8 rounded-full ${palette.cloud}`} />
          <span className={`absolute -top-4 left-9 h-9 w-10 rounded-full ${palette.cloud}`} />
        </div>
        <div className={`absolute left-[52%] top-[15%] h-3 w-16 rounded-full opacity-70 ${palette.cloud}`}>
          <span className={`absolute -top-3 left-3 h-6 w-7 rounded-full ${palette.cloud}`} />
          <span className={`absolute -top-4 left-7 h-8 w-9 rounded-full ${palette.cloud}`} />
        </div>

        <div className={`absolute bottom-[-1%] left-[-12%] h-[36%] w-[70%] rounded-[50%] opacity-80 ${palette.hills}`} />
        <div className={`absolute bottom-[-5%] -right-[16%] h-[40%] w-[78%] rounded-[50%] opacity-90 ${palette.hills}`} />

        {isSanctuary ? (
          <>
            <GardenTree left={10} scale={0.9} variant={0} />
            <GardenTree left={30} scale={0.65} variant={1} />
            <GardenTree left={72} scale={0.66} variant={2} />
            <GardenTree left={91} scale={0.95} variant={1} />
          </>
        ) : null}

        <div className={`absolute -bottom-[22%] -left-[12%] z-[4] h-[50%] w-[124%] rounded-[50%] ${palette.meadow}`} />
        <div className={`absolute -bottom-[42%] -left-[16%] z-[5] h-[58%] w-[132%] rounded-[50%] ${palette.foreground}`} />

        <div className="absolute bottom-[6%] left-[8%] right-[8%] z-[10] h-[31%]">
          <div
            className="absolute inset-0 bg-linear-to-b from-amber-700 via-amber-900 to-amber-950 shadow-lg"
            style={{
              clipPath: "polygon(5% 0, 95% 0, 100% 100%, 0 100%)",
            }}
          />
          <div className="absolute left-[7%] right-[7%] top-[7%] h-[47%] rounded-[50%] border-t-4 border-amber-300/80 bg-linear-to-b from-[#92400E] via-[#78350F] to-[#451A03]" />
          <div className="absolute left-[17%] right-[17%] top-[25%] h-px rounded-full bg-amber-950/50" />
          <div className="absolute left-[28%] right-[28%] top-[38%] h-px rounded-full bg-amber-950/40" />
          <div className="absolute left-[41%] top-[20%] h-2 w-2 rounded-full bg-amber-200/70" />
          <div className="absolute right-[25%] top-[33%] h-1.5 w-1.5 rounded-full bg-amber-200/70" />
        </div>

        {hasSeedlings
          ? plants.map((plant) => (
              <GardenPlant
                key={plant.left}
                left={plant.left}
                height={plant.height}
                scale={plant.scale}
                flowerColor={"flowerColor" in plant ? plant.flowerColor : undefined}
              />
            ))
          : null}

        {isBlooming ? (
          <>
            <div className="absolute left-[37%] top-[43%] h-1.5 w-1.5 animate-float-up rounded-full bg-[#FFD700] motion-reduce:animate-none" />
            <div className="absolute left-[62%] top-[39%] h-2 w-2 animate-float-up rounded-full bg-amber-100 motion-reduce:animate-none" />
            <div className="absolute left-[76%] top-[48%] h-1.5 w-1.5 animate-float-up rounded-full bg-[#FFD700] motion-reduce:animate-none" />
          </>
        ) : null}

        {stage === "Barren_Plot" ? (
          <div className="absolute bottom-[25%] left-[34%] z-[20]">
            <div className="mx-auto h-8 w-1 rounded-full bg-amber-950" />
            <div className="-mt-8 rounded-md border border-amber-900 bg-amber-200 px-2 py-1 text-[8px] font-black tracking-wider text-amber-950 shadow-sm">
              GROW
            </div>
          </div>
        ) : null}

        {isSanctuary ? (
          <>
            <div className="absolute bottom-[28%] left-[14%] h-2 w-5 rotate-12 rounded-full bg-sky-200/70 shadow-sm" />
            <div className="absolute bottom-[31%] right-[16%] h-2 w-6 -rotate-12 rounded-full bg-sky-200/70 shadow-sm" />
            <div className="absolute left-[49%] top-[37%] h-2 w-2 rounded-full bg-[#FFD700] shadow-[0_0_15px_4px_rgba(255,215,0,0.5)]" />
          </>
        ) : null}
      </div>

      {/* Accessible garden identity and points overlay */}
      <div className="relative z-[30] flex items-start justify-between gap-3 p-4 sm:p-6">
        <div className="min-w-0">
          <div className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-slate-950/70 px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider text-[#FFD700] shadow-sm backdrop-blur-sm sm:text-[11px]">
            <Sparkles className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">
              Stage {stageMeta.step} of 4 · {stageMeta.title}
            </span>
            {isPreview ? (
              <span className="ml-1 shrink-0 rounded bg-white/20 px-1.5 py-0.5 text-[9px] text-white">
                Preview
              </span>
            ) : null}
          </div>

          <h2
            className={`mt-2 break-words text-xl font-black tracking-tight drop-shadow-sm sm:text-2xl ${palette.header}`}
          >
            {sectionName}
          </h2>
          <p className={`mt-0.5 max-w-md text-xs font-semibold sm:text-sm ${palette.subtitle}`}>
            {stageMeta.subtitle}
          </p>
        </div>

        <div className="shrink-0 rounded-xl bg-[#FFD700] px-3 py-2 text-right text-slate-950 shadow-md ring-2 ring-white/60 sm:rounded-2xl sm:px-4 sm:py-2.5">
          <span className="block text-[9px] font-black uppercase tracking-wider text-slate-800 sm:text-[10px]">
            Section Eco-Points
          </span>
          <span className="block text-lg font-black leading-tight text-[#000098] sm:text-2xl">
            {totalPoints.toLocaleString()}
            <span className="ml-1 text-xs">pts</span>
          </span>
        </div>
      </div>
    </div>
  );
}

function InlineError({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-rose-900 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-2.5">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
        <p className="text-sm">{message}</p>
      </div>
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-2 text-xs font-bold text-rose-800 transition hover:bg-rose-100"
      >
        <RefreshCw className="h-3.5 w-3.5" />
        Try again
      </button>
    </div>
  );
}

export default function LearnerVirtualGardenPage() {
  const { user } = useAuth();

  const authUser = user as unknown as AuthUserLike | null;
  const authSectionId = toPositiveInteger(authUser?.section_id);
  const authSectionName = authUser?.section_name?.trim() || null;
  const authUserId = normalizeIdentifier(authUser?.user_id ?? authUser?.id);
  const authUsername = authUser?.username?.trim().toLowerCase() || null;

  const [garden, setGarden] = useState<GardenData | null>(null);
  const [leaderboard, setLeaderboard] =
    useState<LeaderboardData>(EMPTY_LEADERBOARD);
  const [standings, setStandings] = useState<SectionStanding[]>([]);
  const [sectionId, setSectionId] = useState<number | null>(authSectionId ?? null);
  const [sectionName, setSectionName] = useState<string | null>(authSectionName);
  const [apiIdentity, setApiIdentity] = useState<{
    userId: string | null;
    username: string | null;
  }>({ userId: null, username: null });

  const [previewStage, setPreviewStage] = useState<GardenStage | null>(null);
  const [activeTab, setActiveTab] = useState<"CLASSMATES" | "SCHOOL">(
    "CLASSMATES"
  );
  const [isLoading, setIsLoading] = useState(true);
  const [gardenError, setGardenError] = useState<string | null>(null);
  const [leaderboardError, setLeaderboardError] = useState<string | null>(null);
  const [standingsError, setStandingsError] = useState<string | null>(null);
  const [retryVersion, setRetryVersion] = useState(0);

  useEffect(() => {
    let isActive = true;

    async function loadGardenAndLeaderboards() {
      setIsLoading(true);
      setGardenError(null);
      setLeaderboardError(null);
      setStandingsError(null);

      try {
        const [meResult, standingsResult] = await Promise.allSettled([
          apiFetch<MeApiResponse>("/me"),
          apiFetch<SectionStandingsResponse>("/sections/standings"),
        ]);

        const me =
          meResult.status === "fulfilled" ? meResult.value : null;

        if (me && isActive) {
          setApiIdentity({
            userId: normalizeIdentifier(me.user_id ?? me.id),
            username: me.username?.trim().toLowerCase() || null,
          });
        }

        let resolvedSectionId =
          authSectionId ?? toPositiveInteger(me?.section_id);
        let resolvedSectionName =
          me?.section_name?.trim() || authSectionName;

        if (resolvedSectionId === undefined) {
          const profileResult = await Promise.allSettled([
            apiFetch<ProfileSectionResponse>("/profiles/me"),
          ]);

          if (
            profileResult[0].status === "fulfilled" &&
            profileResult[0].value
          ) {
            resolvedSectionId = toPositiveInteger(
              profileResult[0].value.section_id
            );
            resolvedSectionName =
              profileResult[0].value.section_name?.trim() ||
              resolvedSectionName;
          }
        }

        if (!isActive) return;

        setSectionId(resolvedSectionId ?? null);
        setSectionName(resolvedSectionName ?? null);

        if (standingsResult.status === "fulfilled") {
          setStandings(normalizeStandingsResponse(standingsResult.value));
        } else {
          setStandings([]);
          setStandingsError(
            getApiErrorMessage(
              standingsResult.reason,
              "School standings could not be loaded."
            )
          );
        }

        if (resolvedSectionId === undefined) {
          setGarden(null);
          setLeaderboard(EMPTY_LEADERBOARD);
          setGardenError(null);
          setLeaderboardError(null);
          return;
        }

        const [gardenResult, leaderboardResult] = await Promise.allSettled([
          apiFetch<GardenApiResponse>(
            `/sections/${resolvedSectionId}/garden`
          ),
          apiFetch<LeaderboardApiResponse>(
            `/sections/${resolvedSectionId}/leaderboard`
          ),
        ]);

        if (!isActive) return;

        if (gardenResult.status === "fulfilled") {
          const normalizedGarden = normalizeGardenResponse(
            gardenResult.value,
            resolvedSectionId,
            resolvedSectionName
          );
          setGarden(normalizedGarden);
          setSectionName(normalizedGarden.sectionName);
        } else {
          setGarden(null);
          setGardenError(
            getApiErrorMessage(
              gardenResult.reason,
              "Your section garden could not be loaded."
            )
          );
        }

        if (leaderboardResult.status === "fulfilled") {
          const normalizedLeaderboard = normalizeLeaderboardResponse(
            leaderboardResult.value
          );
          setLeaderboard(normalizedLeaderboard);

          if (normalizedLeaderboard.sectionName) {
            setSectionName(
              resolvedSectionName || normalizedLeaderboard.sectionName
            );
          }
        } else {
          setLeaderboard(EMPTY_LEADERBOARD);
          setLeaderboardError(
            getApiErrorMessage(
              leaderboardResult.reason,
              "The section leaderboard could not be loaded."
            )
          );
        }
      } catch (error) {
        if (!isActive) return;

        setGardenError(
          getApiErrorMessage(error, "The garden could not be loaded.")
        );
        setLeaderboardError(
          getApiErrorMessage(error, "The leaderboard could not be loaded.")
        );
      } finally {
        if (isActive) {
          setIsLoading(false);
        }
      }
    }

    void loadGardenAndLeaderboards();

    return () => {
      isActive = false;
    };
  }, [authSectionId, authSectionName, retryVersion]);

  const actualStage: GardenStage = garden?.stage ?? "Barren_Plot";
  const displayedStage: GardenStage = previewStage ?? actualStage;
  const sectionPoints = garden?.totalPoints ?? 0;
  const displayedSectionName =
    garden?.sectionName || sectionName || "Section Virtual Garden";
  const actualStageMeta = GARDEN_STAGE_CONFIG[actualStage];

  const progressStats = useMemo(() => {
    const stageIndex = GARDEN_STAGES_ORDER.indexOf(actualStage);
    const nextStage =
      garden?.nextStage ??
      (stageIndex >= 0
        ? GARDEN_STAGES_ORDER[stageIndex + 1] ?? null
        : null);

    if (!nextStage) {
      return {
        percent: 100,
        remaining: 0,
        nextStage: null,
      };
    }

    const nextThreshold = actualStageMeta.nextPoints;
    const fallbackRemaining =
      nextThreshold === null
        ? 0
        : Math.max(0, nextThreshold - sectionPoints);

    const fallbackProgress =
      nextThreshold === null || nextThreshold <= actualStageMeta.minPoints
        ? 0
        : Math.min(
            100,
            Math.max(
              0,
              Math.round(
                ((sectionPoints - actualStageMeta.minPoints) /
                  (nextThreshold - actualStageMeta.minPoints)) *
                  100
              )
            )
          );

    const apiProgress = garden?.progressPercentage;
    const percent =
      apiProgress !== undefined
        ? Math.min(100, Math.max(0, Math.round(apiProgress)))
        : fallbackProgress;

    return {
      percent,
      remaining: garden?.pointsToNextStage ?? fallbackRemaining,
      nextStage,
    };
  }, [actualStage, actualStageMeta, garden, sectionPoints]);

  const currentUserId = apiIdentity.userId ?? authUserId;
  const currentUsername = apiIdentity.username ?? authUsername;
  const myPositionId = leaderboard.myPosition?.userId;
  const myPositionUsername = leaderboard.myPosition?.username?.toLowerCase() ?? null;

  function isCurrentLearner(entry: LeaderboardRow): boolean {
    const rowId = normalizeIdentifier(entry.userId);
    const rowUsername = entry.username?.trim().toLowerCase() ?? null;

    const ids = [myPositionId, currentUserId]
      .map(normalizeIdentifier)
      .filter((value): value is string => value !== null);

    const usernames = [myPositionUsername, currentUsername].filter(
      (value): value is string => value !== null
    );

    return (
      (rowId !== null && ids.includes(rowId)) ||
      (rowUsername !== null && usernames.includes(rowUsername))
    );
  }

  const retryLoad = () => setRetryVersion((version) => version + 1);

  if (isLoading) {
    return (
      <div className="w-full space-y-5 pb-6" aria-busy="true">
        <div className="h-14 w-64 animate-pulse rounded-xl bg-slate-200/70" />
        <div className="h-[340px] animate-pulse rounded-3xl bg-emerald-900/10 sm:h-[380px]" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="h-72 animate-pulse rounded-2xl bg-slate-200/70" />
          <div className="h-72 animate-pulse rounded-2xl bg-slate-200/70" />
        </div>
      </div>
    );
  }

  return (
    <div className="w-full space-y-6 pb-8">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-emerald-700">
            Grow together
          </p>
          <h1 className="mt-1 text-2xl font-bold text-[#000098]">
            Virtual Garden
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            See your section&apos;s garden evolve as your community earns Eco-Points.
          </p>
        </div>

        <button
          type="button"
          onClick={retryLoad}
          className="inline-flex min-h-10 items-center justify-center gap-2 self-start rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-[#000098] shadow-sm transition hover:bg-slate-50 sm:self-auto"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </button>
      </header>

      {/* CSS-only Virtual Garden */}
      {garden ? (
        <section
          aria-label="Section Virtual Garden"
          className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm"
        >
          <GardenScene
            stage={displayedStage}
            sectionName={displayedSectionName}
            totalPoints={sectionPoints}
            isPreview={previewStage !== null && previewStage !== actualStage}
          />

          <div className="border-t border-slate-200 bg-white p-4 sm:p-5">
            <div className="mb-4">
              <div className="flex flex-col gap-1.5 text-xs font-bold sm:flex-row sm:items-center sm:justify-between">
                <span className="flex items-center gap-1.5 text-slate-700">
                  <Sprout className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span>
                    Current Stage:{" "}
                    <strong className="text-[#000098]">
                      {actualStageMeta.title}
                    </strong>
                  </span>
                </span>

                <span className="font-extrabold text-emerald-700">
                  {progressStats.nextStage
                    ? `${progressStats.remaining.toLocaleString()} pts to ${
                        GARDEN_STAGE_CONFIG[progressStats.nextStage].title
                      }`
                    : "Max Evolution Reached! 🌟"}
                </span>
              </div>

              <div
                role="progressbar"
                aria-label="Progress to next garden stage"
                aria-valuenow={progressStats.percent}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuetext={`${progressStats.percent}% complete`}
                className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-100"
              >
                <div
                  className="h-full rounded-full bg-linear-to-r from-[#000098] via-emerald-500 to-[#FFD700] transition-all duration-500"
                  style={{ width: `${progressStats.percent}%` }}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {GARDEN_STAGES_ORDER.map((stageKey) => {
                const config = GARDEN_STAGE_CONFIG[stageKey];
                const isCurrentStage = stageKey === actualStage;
                const isSelected = stageKey === displayedStage;
                const isUnlocked =
                  config.step <= actualStageMeta.step;

                return (
                  <button
                    key={stageKey}
                    type="button"
                    aria-pressed={isSelected}
                    aria-label={
                      isUnlocked
                        ? `Preview ${config.title} garden`
                        : `Preview locked future stage ${config.title}`
                    }
                    title={
                      isUnlocked
                        ? `Preview ${config.title}`
                        : "Future stage preview"
                    }
                    onClick={() =>
                      setPreviewStage(
                        stageKey === actualStage ? null : stageKey
                      )
                    }
                    className={`flex min-h-14 items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition ${
                      isSelected
                        ? "border-[#000098] bg-[#000098] text-white shadow-sm"
                        : isCurrentStage
                          ? "border-emerald-300 bg-emerald-50 text-slate-900"
                          : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    <span className="min-w-0">
                      <span
                        className={`block text-[9px] font-extrabold uppercase tracking-wider ${
                          isSelected ? "text-[#FFD700]" : "text-slate-400"
                        }`}
                      >
                        Stage {config.step}
                      </span>
                      <span className="block truncate text-xs font-bold">
                        {config.title}
                      </span>
                    </span>

                    {isCurrentStage ? (
                      <CheckCircle2
                        className={`h-4 w-4 shrink-0 ${
                          isSelected ? "text-[#FFD700]" : "text-emerald-600"
                        }`}
                      />
                    ) : isUnlocked ? (
                      <Trees
                        className={`h-4 w-4 shrink-0 ${
                          isSelected ? "text-white" : "text-emerald-600"
                        }`}
                      />
                    ) : (
                      <Lock
                        className={`h-3.5 w-3.5 shrink-0 ${
                          isSelected ? "text-white/80" : "text-slate-400"
                        }`}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      ) : sectionId ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <InlineError
            message={
              gardenError || "Your section garden could not be loaded."
            }
            onRetry={retryLoad}
          />
        </div>
      ) : (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-center">
          <Flower2 className="mx-auto h-9 w-9 text-emerald-700" />
          <h2 className="mt-2 text-base font-bold text-slate-900">
            No section assigned
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Your account needs to be assigned to a section before you can view its garden.
          </p>
        </div>
      )}

      {/* Mobile leaderboard tabs */}
      <div className="grid grid-cols-2 rounded-2xl bg-slate-200/80 p-1 lg:hidden">
        <button
          type="button"
          aria-pressed={activeTab === "CLASSMATES"}
          onClick={() => setActiveTab("CLASSMATES")}
          className={`flex min-h-11 items-center justify-center gap-2 rounded-xl px-2 text-xs font-extrabold transition ${
            activeTab === "CLASSMATES"
              ? "bg-[#000098] text-white shadow-sm"
              : "text-slate-700 hover:text-slate-900"
          }`}
        >
          <Trophy className="h-4 w-4 text-[#FFD700]" />
          Section Top 10
        </button>

        <button
          type="button"
          aria-pressed={activeTab === "SCHOOL"}
          onClick={() => setActiveTab("SCHOOL")}
          className={`flex min-h-11 items-center justify-center gap-2 rounded-xl px-2 text-xs font-extrabold transition ${
            activeTab === "SCHOOL"
              ? "bg-[#000098] text-white shadow-sm"
              : "text-slate-700 hover:text-slate-900"
          }`}
        >
          <Users className="h-4 w-4 text-[#FFD700]" />
          School Standings
        </button>
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        {/* Section Top 10 */}
        <section
          className={`overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm ${
            activeTab === "CLASSMATES" ? "block" : "hidden lg:block"
          }`}
        >
          <div className="flex items-center justify-between gap-3 bg-[#000098] px-4 py-4 text-white sm:px-5">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10">
                <Trophy className="h-4 w-4 text-[#FFD700]" />
              </span>
              <div className="min-w-0">
                <h2 className="truncate text-xs font-extrabold uppercase tracking-wider sm:text-sm">
                  Section Top 10 Eco-Stewards
                </h2>
                <p className="mt-0.5 truncate text-[11px] text-blue-100">
                  {garden?.sectionName || sectionName || "Your section"}
                </p>
              </div>
            </div>

            <span className="shrink-0 rounded-full bg-white/10 px-2.5 py-1 text-[10px] font-bold text-[#FFD700]">
              {leaderboard.totalLearners ??
                leaderboard.entries.length}{" "}
              learners
            </span>
          </div>

          {leaderboardError ? (
            <div className="p-4">
              <InlineError
                message={leaderboardError}
                onRetry={retryLoad}
              />
            </div>
          ) : leaderboard.entries.length === 0 ? (
            <div className="px-5 py-12 text-center">
              <Trophy className="mx-auto h-8 w-8 text-slate-300" />
              <p className="mt-2 text-sm font-bold text-slate-800">
                No leaderboard entries yet
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Verified section points will appear here.
              </p>
            </div>
          ) : (
            <>
              {leaderboard.myPosition ? (
                <div className="border-b border-emerald-100 bg-emerald-50/80 px-4 py-3 sm:px-5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <Award className="h-4 w-4 shrink-0 text-emerald-700" />
                      <span className="text-xs font-bold text-emerald-900">
                        Your section position
                      </span>
                    </div>
                    <span className="rounded-full bg-[#FFD700] px-2.5 py-1 text-xs font-black text-[#000098]">
                      #{leaderboard.myPosition.rankPosition}
                    </span>
                  </div>
                </div>
              ) : null}

              <div className="divide-y divide-slate-100">
                {leaderboard.entries.slice(0, 10).map((entry) => {
                  const rankMeta =
                    LEARNER_RANK_META[entry.learnerRank] ??
                    LEARNER_RANK_META.Eco_Seed;
                  const isCurrentUser = isCurrentLearner(entry);

                  return (
                    <div
                      key={entry.key}
                      className={`flex items-center justify-between gap-3 px-4 py-3.5 transition-colors sm:px-5 ${
                        isCurrentUser
                          ? "bg-[#000098]/5"
                          : "hover:bg-slate-50"
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-black ${
                            entry.rankPosition === 1
                              ? "bg-[#FFD700] text-[#000098] shadow-sm"
                              : entry.rankPosition === 2
                                ? "bg-slate-200 text-slate-800"
                                : entry.rankPosition === 3
                                  ? "bg-amber-200 text-amber-950"
                                  : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {entry.rankPosition === 1 ? (
                            <Crown className="h-4 w-4" />
                          ) : (
                            `#${entry.rankPosition}`
                          )}
                        </span>

                        <div className="min-w-0">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <p className="truncate text-sm font-bold text-slate-900">
                              {entry.fullName}
                            </p>
                            {isCurrentUser ? (
                              <span className="shrink-0 rounded bg-[#000098] px-1.5 py-0.5 text-[9px] font-bold text-white">
                                You
                              </span>
                            ) : null}
                          </div>
                          <span
                            className={`mt-1 inline-flex max-w-full items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${rankMeta.badgeClass}`}
                          >
                            <Award className="h-2.5 w-2.5 shrink-0" />
                            <span className="truncate">{rankMeta.label}</span>
                          </span>
                        </div>
                      </div>

                      <span className="shrink-0 rounded-full bg-[#FFD700] px-2.5 py-1 text-[11px] font-black text-slate-950 sm:px-3 sm:text-xs">
                        {entry.totalPoints.toLocaleString()} pts
                      </span>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </section>

        {/* School-wide section standings */}
        <section
          className={`overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm ${
            activeTab === "SCHOOL" ? "block" : "hidden lg:block"
          }`}
        >
          <div className="flex items-center justify-between gap-3 bg-[#000098] px-4 py-4 text-white sm:px-5">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10">
                <Users className="h-4 w-4 text-[#FFD700]" />
              </span>
              <div className="min-w-0">
                <h2 className="truncate text-xs font-extrabold uppercase tracking-wider sm:text-sm">
                  School-Wide Section Standings
                </h2>
                <p className="mt-0.5 text-[11px] text-blue-100">
                  All sections
                </p>
              </div>
            </div>
            <span className="shrink-0 rounded-full bg-white/10 px-2.5 py-1 text-[10px] font-bold text-[#FFD700]">
              {standings.length} sections
            </span>
          </div>

          {standingsError ? (
            <div className="p-4">
              <InlineError message={standingsError} onRetry={retryLoad} />
            </div>
          ) : standings.length === 0 ? (
            <div className="px-5 py-12 text-center">
              <Users className="mx-auto h-8 w-8 text-slate-300" />
              <p className="mt-2 text-sm font-bold text-slate-800">
                No school standings available yet
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Section rankings will appear here when points are recorded.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {standings.map((standing) => {
                const stageTitle =
                  GARDEN_STAGE_CONFIG[standing.gardenStage].title;
                const isMySection =
                  (garden?.sectionId ?? sectionId) === standing.sectionId;

                return (
                  <div
                    key={standing.sectionId}
                    className={`flex items-center justify-between gap-3 px-4 py-3.5 transition-colors sm:px-5 ${
                      isMySection
                        ? "bg-emerald-50/70"
                        : "hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-black ${
                          standing.rank === 1
                            ? "bg-[#FFD700] text-[#000098]"
                            : "bg-slate-100 text-[#000098]"
                        }`}
                      >
                        {standing.rank === 1 ? (
                          <Crown className="h-4 w-4" />
                        ) : (
                          `#${standing.rank}`
                        )}
                      </span>

                      <div className="min-w-0">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <p className="truncate text-sm font-bold text-slate-900">
                            {standing.sectionName}
                          </p>
                          {isMySection ? (
                            <span className="shrink-0 rounded bg-emerald-700 px-1.5 py-0.5 text-[9px] font-bold text-white">
                              Your Section
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-0.5 flex items-center gap-1 text-xs font-semibold text-emerald-700">
                          <Sprout className="h-3 w-3" />
                          {stageTitle}
                        </p>
                      </div>
                    </div>

                    <span className="shrink-0 rounded-full bg-[#FFD700] px-2.5 py-1 text-[11px] font-black text-slate-950 sm:px-3 sm:text-xs">
                      {standing.totalPoints.toLocaleString()} pts
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}