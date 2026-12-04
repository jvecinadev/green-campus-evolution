"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Award,
  CheckCircle2,
  Crown,
  Flower2,
  Leaf,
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

/* ------------------------------------------------------------------ */
/* API shapes                                                          */
/* ------------------------------------------------------------------ */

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

/* ------------------------------------------------------------------ */
/* Stage configuration                                                 */
/* ------------------------------------------------------------------ */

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
    subtitle:
      "Freshly tilled soil. Every verified Eco-Point plants your first seed.",
    minPoints: 0,
    nextPoints: 250,
  },
  Seedling_Bed: {
    step: 2,
    title: "Seedling Bed",
    subtitle:
      "Tender shoots are taking root. Keep logging to fill the whole bed.",
    minPoints: 250,
    nextPoints: 600,
  },
  Blooming_Garden: {
    step: 3,
    title: "Blooming Garden",
    subtitle:
      "Flowers are opening across your section's bed — keep the momentum going.",
    minPoints: 600,
    nextPoints: 1200,
  },
  Eco_Sanctuary: {
    step: 4,
    title: "Eco-Sanctuary",
    subtitle:
      "A lush, self-sustaining garden in full bloom. The pride of your section.",
    minPoints: 1200,
    nextPoints: null,
  },
};

/* ------------------------------------------------------------------ */
/* Scene palettes                                                      */
/* ------------------------------------------------------------------ */

type ScenePalette = {
  sky: string;
  ridgeFar: string;
  ridgeNear: string;
  hillLeft: string;
  hillRight: string;
  meadow: string;
  ground: string;
  sun: string;
  sunGlow: string;
  cloud: string;
  cloudOpacity: number;
  haze: string;
  title: string;
  subtitle: string;
  grass: string;
  grassDark: string;
  wing: string;
};

const SCENE_PALETTE: Record<GardenStage, ScenePalette> = {
  Barren_Plot: {
    sky: "linear-gradient(180deg, #C9E4F2 0%, #E3EDDC 52%, #F3E7C8 100%)",
    ridgeFar: "#B4C3B0",
    ridgeNear: "#C3CFA8",
    hillLeft: "#C9D6A4",
    hillRight: "#B9C892",
    meadow: "linear-gradient(180deg, #C2CE9E 0%, #9FAD76 100%)",
    ground: "linear-gradient(180deg, #93A169 0%, #6C7A47 100%)",
    sun: "#FCD34D",
    sunGlow: "rgba(252, 211, 77, 0.55)",
    cloud: "#FFFFFF",
    cloudOpacity: 0.92,
    haze: "rgba(255, 255, 255, 0.32)",
    title: "text-slate-900",
    subtitle: "text-slate-700",
    grass: "#6C7A47",
    grassDark: "#566139",
    wing: "#F472B6",
  },
  Seedling_Bed: {
    sky: "linear-gradient(180deg, #9CD9F4 0%, #CDEEDA 55%, #EAF6C9 100%)",
    ridgeFar: "#8FC183",
    ridgeNear: "#A3CE8C",
    hillLeft: "#B2D98F",
    hillRight: "#9BC97A",
    meadow: "linear-gradient(180deg, #A6D57C 0%, #77AF52 100%)",
    ground: "linear-gradient(180deg, #67A247 0%, #427A2F 100%)",
    sun: "#FDE68A",
    sunGlow: "rgba(253, 230, 138, 0.6)",
    cloud: "#FFFFFF",
    cloudOpacity: 0.92,
    haze: "rgba(255, 255, 255, 0.38)",
    title: "text-slate-900",
    subtitle: "text-emerald-950/80",
    grass: "#427A2F",
    grassDark: "#2F5C21",
    wing: "#FB7185",
  },
  Blooming_Garden: {
    sky: "linear-gradient(180deg, #3BB9F0 0%, #A5E1F2 42%, #D8F2C3 76%, #F7F0C0 100%)",
    ridgeFar: "#7FB877",
    ridgeNear: "#95C97E",
    hillLeft: "#A8DA84",
    hillRight: "#8FC96C",
    meadow: "linear-gradient(180deg, #96CE6C 0%, #63A845 100%)",
    ground: "linear-gradient(180deg, #529739 0%, #2F6E26 100%)",
    sun: "#FEF3C7",
    sunGlow: "rgba(254, 240, 138, 0.7)",
    cloud: "#FFFFFF",
    cloudOpacity: 0.94,
    haze: "rgba(255, 255, 255, 0.42)",
    title: "text-slate-900",
    subtitle: "text-emerald-950/80",
    grass: "#2F6E26",
    grassDark: "#215419",
    wing: "#F97316",
  },
  Eco_Sanctuary: {
    sky: "linear-gradient(180deg, #16203A 0%, #1F3A52 26%, #2E6B63 56%, #7FB07A 82%, #F3D69B 100%)",
    ridgeFar: "#2F5A4C",
    ridgeNear: "#356B54",
    hillLeft: "#2C5B46",
    hillRight: "#27503E",
    meadow: "linear-gradient(180deg, #35734F 0%, #1F4A33 100%)",
    ground: "linear-gradient(180deg, #1F4A33 0%, #12301F 100%)",
    sun: "#FDE9B0",
    sunGlow: "rgba(253, 233, 176, 0.45)",
    cloud: "#FDE9B0",
    cloudOpacity: 0.3,
    haze: "rgba(253, 233, 176, 0.22)",
    title: "text-white",
    subtitle: "text-emerald-50/90",
    grass: "#12301F",
    grassDark: "#0B2115",
    wing: "#FDE68A",
  },
};

/* ------------------------------------------------------------------ */
/* Flowers                                                             */
/* ------------------------------------------------------------------ */

type BloomPalette = "gold" | "rose" | "coral" | "violet" | "sky";

const BLOOM_PALETTES: Record<
  BloomPalette,
  {
    petalLight: string;
    petal: string;
    centerLight: string;
    center: string;
  }
> = {
  gold: {
    petalLight: "#FDE68A",
    petal: "#FBBF24",
    centerLight: "#D97706",
    center: "#78350F",
  },
  rose: {
    petalLight: "#FDA4AF",
    petal: "#FB7185",
    centerLight: "#FDE68A",
    center: "#B45309",
  },
  coral: {
    petalLight: "#FDBA74",
    petal: "#FB923C",
    centerLight: "#FEF08A",
    center: "#C2410C",
  },
  violet: {
    petalLight: "#DDD6FE",
    petal: "#A78BFA",
    centerLight: "#FDE68A",
    center: "#6D28D9",
  },
  sky: {
    petalLight: "#BAE6FD",
    petal: "#38BDF8",
    centerLight: "#FEF08A",
    center: "#0369A1",
  },
};

const BLOOM_ORDER: BloomPalette[] = [
  "gold",
  "rose",
  "coral",
  "violet",
  "sky",
  "rose",
  "gold",
  "coral",
  "violet",
];

/* ------------------------------------------------------------------ */
/* Layout generation                                                   */
/* ------------------------------------------------------------------ */

type PlantKind = "sprout" | "leafy" | "bloom";

type PlantSlot = {
  left: number;
  bottom: number;
  scale: number;
  layer: 0 | 1 | 2;
};

/** Fixed slots in fill order: front → mid → back, spreading from centre out. */
const PLANT_SLOTS: PlantSlot[] = [
  { left: 50, bottom: 17, scale: 1.08, layer: 0 },
  { left: 30, bottom: 16, scale: 1.0, layer: 0 },
  { left: 70, bottom: 16, scale: 1.0, layer: 0 },
  { left: 40, bottom: 24, scale: 0.82, layer: 1 },
  { left: 61, bottom: 24, scale: 0.82, layer: 1 },
  { left: 12, bottom: 15, scale: 1.04, layer: 0 },
  { left: 88, bottom: 15, scale: 1.02, layer: 0 },
  { left: 22, bottom: 23, scale: 0.8, layer: 1 },
  { left: 79, bottom: 23, scale: 0.8, layer: 1 },
  { left: 47, bottom: 30, scale: 0.58, layer: 2 },
  { left: 60, bottom: 30, scale: 0.58, layer: 2 },
  { left: 36, bottom: 14, scale: 1.12, layer: 0 },
  { left: 64, bottom: 14, scale: 1.1, layer: 0 },
  { left: 51, bottom: 23, scale: 0.74, layer: 1 },
  { left: 33, bottom: 31, scale: 0.54, layer: 2 },
  { left: 71, bottom: 31, scale: 0.54, layer: 2 },
  { left: 6, bottom: 22, scale: 0.78, layer: 1 },
  { left: 94, bottom: 22, scale: 0.76, layer: 1 },
];

const LAYER_PREFERENCE: Record<0 | 1 | 2, PlantKind[]> = {
  0: ["bloom", "leafy", "sprout"],
  1: ["leafy", "bloom", "sprout"],
  2: ["sprout", "leafy", "bloom"],
};

type PlantSpec = PlantSlot & {
  key: string;
  kind: PlantKind;
  palette: BloomPalette;
  delay: number;
};

type TreeSpec = {
  key: string;
  kind: "canopy" | "sapling";
  left: number;
  bottom: number;
  scale: number;
  mobileHidden?: boolean;
};

type GardenLayout = {
  plants: PlantSpec[];
  trees: TreeSpec[];
  plantCount: number;
  bloomCount: number;
  nextGrowthIn: number | null;
  growthUnit: "sprout" | "bloom";
};

const GROWTH = {
  pointsPerPlant: 90,
  pointsPerSprout: 260,
  pointsPerBloom: 130,
  bloomStart: 250,
  maxPlants: PLANT_SLOTS.length,
  maxSprouts: 5,
  maxBlooms: 9,
};

const TREES_BY_STAGE: Record<GardenStage, TreeSpec[]> = {
  Barren_Plot: [],
  Seedling_Bed: [
    { key: "sapling-l", kind: "sapling", left: 9, bottom: 25, scale: 0.72 },
  ],
  Blooming_Garden: [
    { key: "sapling-l", kind: "sapling", left: 9, bottom: 25, scale: 0.76 },
    {
      key: "canopy-r",
      kind: "canopy",
      left: 92,
      bottom: 21,
      scale: 0.8,
      mobileHidden: true,
    },
    { key: "sapling-r", kind: "sapling", left: 82, bottom: 27, scale: 0.62 },
  ],
  Eco_Sanctuary: [
    {
      key: "canopy-l",
      kind: "canopy",
      left: 7,
      bottom: 22,
      scale: 1,
      mobileHidden: true,
    },
    { key: "canopy-r", kind: "canopy", left: 93, bottom: 20, scale: 1.05 },
    { key: "sapling-l", kind: "sapling", left: 22, bottom: 26, scale: 0.7 },
    { key: "sapling-r", kind: "sapling", left: 79, bottom: 26, scale: 0.68 },
  ],
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function buildGardenLayout({
  stage,
  points,
  seed,
}: {
  stage: GardenStage;
  points: number;
  seed: number;
}): GardenLayout {
  const safePoints = Math.max(0, Math.round(Number.isFinite(points) ? points : 0));

  const plantCount = clamp(
    1 + Math.floor(safePoints / GROWTH.pointsPerPlant),
    1,
    GROWTH.maxPlants
  );
  const sproutTarget = clamp(
    1 + Math.floor(safePoints / GROWTH.pointsPerSprout),
    1,
    GROWTH.maxSprouts
  );
  const bloomTarget =
    stage === "Barren_Plot"
      ? 0
      : clamp(
          1 +
            Math.floor(
              Math.max(0, safePoints - GROWTH.bloomStart) / GROWTH.pointsPerBloom
            ),
          1,
          GROWTH.maxBlooms
        );

  const budget: Record<PlantKind, number> = {
    bloom: bloomTarget,
    sprout: sproutTarget,
    leafy: 0,
  };

  const placed: PlantSpec[] = PLANT_SLOTS.slice(0, plantCount).map(
    (slot, index) => {
      const preference = LAYER_PREFERENCE[slot.layer];
      const kind = preference.find((candidate) => budget[candidate] > 0) ?? "sprout";

      if (budget[kind] > 0) budget[kind] -= 1;

      return {
        ...slot,
        key: `plant-${slot.layer}-${slot.left}-${index}`,
        kind,
        palette: BLOOM_ORDER[index % BLOOM_ORDER.length],
        delay: -(((seed % 7) + index * 3) % 11) * 0.32,
      };
    }
  );

  const bloomCount = placed.filter((plant) => plant.kind === "bloom").length;

  let nextGrowthIn: number | null;
  let growthUnit: "sprout" | "bloom";

  if (stage === "Barren_Plot") {
    growthUnit = "sprout";
    nextGrowthIn =
      plantCount >= GROWTH.maxPlants
        ? null
        : GROWTH.pointsPerPlant * plantCount - safePoints;
  } else if (bloomCount < GROWTH.maxBlooms) {
    growthUnit = "bloom";
    nextGrowthIn =
      GROWTH.bloomStart + GROWTH.pointsPerBloom * (bloomCount + 1) - safePoints;
  } else if (plantCount < GROWTH.maxPlants) {
    growthUnit = "sprout";
    nextGrowthIn =
      GROWTH.pointsPerPlant * (plantCount + 1) - safePoints;
  } else {
    growthUnit = "sprout";
    nextGrowthIn = null;
  }

  return {
    plants: placed,
    trees: TREES_BY_STAGE[stage] ?? [],
    plantCount: placed.length,
    bloomCount,
    nextGrowthIn:
      nextGrowthIn === null ? null : Math.max(1, Math.round(nextGrowthIn)),
    growthUnit,
  };
}

function getStagePreviewPoints(stage: GardenStage): number {
  const config = GARDEN_STAGE_CONFIG[stage];
  if (config.nextPoints === null) return config.minPoints + 780;
  return Math.round(
    config.minPoints + (config.nextPoints - config.minPoints) * 0.86
  );
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

function toFiniteNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;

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

  const normalized = String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");

  if (normalized.includes("forest")) return "Forest_Guardian";
  if (normalized.includes("sprout")) return "Sprout";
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
    sectionId: toPositiveInteger(response.section_id) ?? fallbackSectionId,
    sectionName:
      response.section_name?.trim() || fallbackSectionName || "Your Section",
    totalPoints: toFiniteNumber(response.total_points) ?? 0,
    stage,
    nextStage,
    pointsToNextStage,
    progressPercentage:
      progressPercentage === undefined
        ? undefined
        : clamp(progressPercentage, 0, 100),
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
    totalPoints: toFiniteNumber(entry.total_points ?? entry.points) ?? 0,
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
    totalLearners: toFiniteNumber(objectResponse?.total_learners) ?? null,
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
        totalPoints: toFiniteNumber(item.total_points ?? item.points) ?? 0,
        gardenStage: normalizeGardenStage(item.garden_stage),
      },
    ];
  });
}

/* ------------------------------------------------------------------ */
/* Scene atoms                                                         */
/* ------------------------------------------------------------------ */

function SkyCloud({
  left,
  top,
  scale,
  className = "",
  color,
  opacity,
}: {
  left: number;
  top: number;
  scale: number;
  className?: string;
  color: string;
  opacity: number;
}) {
  return (
    <div
      className={`absolute ${className}`}
      style={{
        left: `${left}%`,
        top: `${top}%`,
        opacity,
        transform: `translateX(-50%) scale(${scale})`,
      }}
    >
      <div className="relative h-5 w-16 sm:h-6 sm:w-20">
        <span
          className="absolute bottom-0 left-0 h-3.5 w-14 rounded-full sm:h-4 sm:w-16"
          style={{ background: color }}
        />
        <span
          className="absolute bottom-0.5 left-2.5 h-5 w-6 rounded-full sm:h-6 sm:w-7"
          style={{ background: color }}
        />
        <span
          className="absolute bottom-0.5 left-6 h-4 w-6 rounded-full sm:h-5 sm:w-7"
          style={{ background: color }}
        />
      </div>
    </div>
  );
}

function SkyBird({
  left,
  top,
  scale,
  color,
}: {
  left: number;
  top: number;
  scale: number;
  color: string;
}) {
  return (
    <div
      className="absolute opacity-50"
      style={{
        left: `${left}%`,
        top: `${top}%`,
        transform: `scale(${scale})`,
      }}
    >
      <span
        className="absolute h-[1.5px] w-2.5 rounded-full"
        style={{ background: color, transform: "rotate(-22deg)" }}
      />
      <span
        className="absolute left-[7px] h-[1.5px] w-2.5 rounded-full"
        style={{ background: color, transform: "rotate(22deg)" }}
      />
    </div>
  );
}

function Butterfly({
  left,
  top,
  scale,
  delay,
  wing,
}: {
  left: number;
  top: number;
  scale: number;
  delay: number;
  wing: string;
}) {
  return (
    <div
      className="absolute animate-sway-slow motion-reduce:animate-none"
      style={{
        left: `${left}%`,
        top: `${top}%`,
        zIndex: 16,
        transform: `translate(-50%, -50%) scale(${scale})`,
        animationDelay: `${delay}s`,
      }}
    >
      <span
        className="absolute left-1/2 top-1/2 h-2.5 w-2 rounded-full opacity-90"
        style={{
          background: wing,
          transform: "translate(-100%, -50%) rotate(-20deg)",
        }}
      />
      <span
        className="absolute left-1/2 top-1/2 h-2.5 w-2 rounded-full opacity-90"
        style={{
          background: wing,
          transform: "translate(0, -50%) rotate(20deg)",
        }}
      />
      <span className="absolute left-1/2 top-1/2 h-2.5 w-[1.5px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-slate-900/70" />
    </div>
  );
}

function GlowMote({
  left,
  top,
  size,
  delay,
  color,
  glow,
}: {
  left: number;
  top: number;
  size: number;
  delay: number;
  color: string;
  glow: string;
}) {
  return (
    <span
      className="absolute animate-float-up rounded-full motion-reduce:animate-none"
      style={{
        left: `${left}%`,
        top: `${top}%`,
        zIndex: 16,
        width: `${size}px`,
        height: `${size}px`,
        background: color,
        boxShadow: glow,
        animationDelay: `${delay}s`,
      }}
    />
  );
}

function CanopyTree({
  left,
  bottom,
  scale,
  className = "",
}: {
  left: number;
  bottom: number;
  scale: number;
  className?: string;
}) {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute ${className}`}
      style={{
        left: `${left}%`,
        bottom: `${bottom}%`,
        zIndex: 3,
        transform: `translateX(-50%) scale(${scale})`,
        transformOrigin: "bottom center",
      }}
    >
      <div className="relative h-[104px] w-[78px] sm:h-[132px] sm:w-[98px]">
        <div
          className="absolute bottom-0 left-1/2 h-[54%] w-2 -translate-x-1/2 rounded-t-[3px]"
          style={{
            background:
              "linear-gradient(90deg, #4A2E13 0%, #8A5A2B 46%, #3E2710 100%)",
          }}
        />
        <div
          className="absolute bottom-[36%] left-1/2 h-[46%] w-[80%] -translate-x-1/2 rounded-full"
          style={{
            background:
              "radial-gradient(circle at 38% 30%, #3F9A5F 0%, #1B6B42 72%)",
          }}
        />
        <div
          className="absolute bottom-[28%] left-0 h-[36%] w-[54%] rounded-full"
          style={{
            background:
              "radial-gradient(circle at 42% 30%, #4CAF6C 0%, #23804C 74%)",
          }}
        />
        <div
          className="absolute bottom-[26%] right-0 h-[38%] w-[56%] rounded-full"
          style={{
            background:
              "radial-gradient(circle at 40% 30%, #3E9A5E 0%, #1E6E45 74%)",
          }}
        />
        <div
          className="absolute bottom-[56%] left-1/2 h-[32%] w-[60%] -translate-x-1/2 rounded-full"
          style={{
            background:
              "radial-gradient(circle at 40% 30%, #6BC98A 0%, #2F8B57 74%)",
          }}
        />
        <span className="absolute bottom-[52%] left-[24%] h-1.5 w-1.5 rounded-full bg-[#FFD700] shadow-sm" />
        <span className="absolute bottom-[42%] right-[28%] h-1.5 w-1.5 rounded-full bg-[#FFD700] shadow-sm" />
      </div>
    </div>
  );
}

function Sapling({
  left,
  bottom,
  scale,
  className = "",
}: {
  left: number;
  bottom: number;
  scale: number;
  className?: string;
}) {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute ${className}`}
      style={{
        left: `${left}%`,
        bottom: `${bottom}%`,
        zIndex: 3,
        transform: `translateX(-50%) scale(${scale})`,
        transformOrigin: "bottom center",
      }}
    >
      <div className="relative h-[74px] w-[46px] sm:h-[90px] sm:w-[54px]">
        <div
          className="absolute bottom-0 left-1/2 h-[60%] w-[4px] -translate-x-1/2 rounded-t-[2px]"
          style={{
            background:
              "linear-gradient(90deg, #5B3A1A 0%, #A9713A 46%, #4A2E13 100%)",
          }}
        />
        <div
          className="absolute bottom-[32%] left-1/2 h-[34%] w-[56%] -translate-x-1/2 rounded-full"
          style={{
            background:
              "radial-gradient(circle at 38% 32%, #5BC17F 0%, #237A4B 74%)",
          }}
        />
        <div
          className="absolute bottom-[50%] left-[4%] h-[26%] w-[46%] rounded-full"
          style={{
            background:
              "radial-gradient(circle at 40% 30%, #6FD394 0%, #2A8A55 74%)",
          }}
        />
        <div
          className="absolute bottom-[48%] right-[2%] h-[28%] w-[48%] rounded-full"
          style={{
            background:
              "radial-gradient(circle at 40% 30%, #59BE7C 0%, #1F7448 74%)",
          }}
        />
      </div>
    </div>
  );
}

function PlantArt({
  kind,
  palette,
}: {
  kind: PlantKind;
  palette: BloomPalette;
}) {
  const bloom = BLOOM_PALETTES[palette];

  if (kind === "sprout") {
    return (
      <>
        <span className="absolute bottom-0 left-1/2 h-[52%] w-[2px] -translate-x-1/2 rounded-full bg-emerald-700" />
        <span
          className="absolute bottom-[40%] left-1/2 h-[24%] w-[54%]"
          style={{
            borderRadius: "100% 0 100% 0",
            background: "linear-gradient(135deg, #86EFAC 0%, #16A34A 100%)",
            transform: "translateX(-100%) rotate(-16deg)",
            transformOrigin: "100% 100%",
          }}
        />
        <span
          className="absolute bottom-[52%] left-1/2 h-[22%] w-[50%]"
          style={{
            borderRadius: "0 100% 0 100%",
            background: "linear-gradient(225deg, #4ADE80 0%, #15803D 100%)",
            transform: "translateX(0) rotate(16deg)",
            transformOrigin: "0% 100%",
          }}
        />
      </>
    );
  }

  if (kind === "leafy") {
    return (
      <>
        <span className="absolute bottom-0 left-1/2 h-[74%] w-[2.5px] -translate-x-1/2 rounded-full bg-emerald-700" />
        <span
          className="absolute bottom-[26%] left-1/2 h-[22%] w-[56%]"
          style={{
            borderRadius: "100% 0 100% 0",
            background: "linear-gradient(135deg, #A3E635 0%, #4D7C0F 100%)",
            transform: "translateX(-100%) rotate(-14deg)",
            transformOrigin: "100% 100%",
          }}
        />
        <span
          className="absolute bottom-[38%] left-1/2 h-[21%] w-[52%]"
          style={{
            borderRadius: "0 100% 0 100%",
            background: "linear-gradient(225deg, #84CC16 0%, #3F6212 100%)",
            transform: "translateX(0) rotate(14deg)",
            transformOrigin: "0% 100%",
          }}
        />
        <span
          className="absolute bottom-[52%] left-1/2 h-[20%] w-[48%]"
          style={{
            borderRadius: "100% 0 100% 0",
            background: "linear-gradient(135deg, #BEF264 0%, #4D7C0F 100%)",
            transform: "translateX(-100%) rotate(-18deg)",
            transformOrigin: "100% 100%",
          }}
        />
        <span
          className="absolute bottom-[62%] left-1/2 h-[18%] w-[44%]"
          style={{
            borderRadius: "0 100% 0 100%",
            background: "linear-gradient(225deg, #A3E635 0%, #3F6212 100%)",
            transform: "translateX(0) rotate(18deg)",
            transformOrigin: "0% 100%",
          }}
        />
        <span
          className="absolute bottom-[74%] left-1/2 h-[12%] w-[26%] -translate-x-1/2 rounded-full bg-lime-300"
          style={{ opacity: 0.9 }}
        />
      </>
    );
  }

  return (
    <>
      <span className="absolute bottom-0 left-1/2 h-[56%] w-[2.5px] -translate-x-1/2 rounded-full bg-emerald-700" />
      <span
        className="absolute bottom-[18%] left-1/2 h-[20%] w-[54%]"
        style={{
          borderRadius: "100% 0 100% 0",
          background: "linear-gradient(135deg, #86EFAC 0%, #15803D 100%)",
          transform: "translateX(-100%) rotate(-16deg)",
          transformOrigin: "100% 100%",
        }}
      />
      <span
        className="absolute bottom-[30%] left-1/2 h-[19%] w-[50%]"
        style={{
          borderRadius: "0 100% 0 100%",
          background: "linear-gradient(225deg, #4ADE80 0%, #166534 100%)",
          transform: "translateX(0) rotate(16deg)",
          transformOrigin: "0% 100%",
        }}
      />
      <span
        className="absolute bottom-[46%] left-1/2 h-[42%] w-[86%] -translate-x-1/2"
        style={{ transformOrigin: "50% 100%" }}
      >
        {[0, 72, 144, 216, 288].map((angle) => (
          <span
            key={angle}
            className="absolute left-1/2 top-1/2 h-[48%] w-[34%] rounded-full"
            style={{
              background: `linear-gradient(160deg, ${bloom.petalLight} 0%, ${bloom.petal} 100%)`,
              transform: `translate(-50%, -50%) rotate(${angle}deg) translateY(-58%)`,
            }}
          />
        ))}
        <span
          className="absolute left-1/2 top-1/2 h-[30%] w-[30%] rounded-full"
          style={{
            background: `radial-gradient(circle at 34% 30%, ${bloom.centerLight} 0%, ${bloom.center} 100%)`,
            transform: "translate(-50%, -50%)",
          }}
        />
      </span>
    </>
  );
}

function GardenPlant({ plant }: { plant: PlantSpec }) {
  const zIndex = 6 + (2 - plant.layer) * 2;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute -translate-x-1/2"
      style={{
        left: `${plant.left}%`,
        bottom: `${plant.bottom}%`,
        zIndex,
      }}
    >
      <div
        className="relative h-[74px] w-[38px] sm:h-[88px] sm:w-[44px]"
        style={{
          transform: `scale(${plant.scale})`,
          transformOrigin: "bottom center",
        }}
      >
        <div
          className="h-full w-full animate-sway-slow motion-reduce:animate-none"
          style={{
            animationDelay: `${plant.delay}s`,
            transformOrigin: "bottom center",
          }}
        >
          <PlantArt kind={plant.kind} palette={plant.palette} />
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Scene                                                               */
/* ------------------------------------------------------------------ */

const BUTTERFLY_SPOTS = [
  { left: 26, top: 58, scale: 0.9, delay: 0 },
  { left: 68, top: 52, scale: 0.78, delay: 1.1 },
  { left: 84, top: 63, scale: 0.82, delay: 2.2 },
  { left: 44, top: 66, scale: 0.7, delay: 0.6 },
];

const FIREFLY_SPOTS = [
  { left: 18, top: 62, size: 5, delay: 0 },
  { left: 34, top: 48, size: 4, delay: 1.4 },
  { left: 52, top: 57, size: 6, delay: 0.7 },
  { left: 67, top: 44, size: 4, delay: 2.1 },
  { left: 81, top: 60, size: 5, delay: 1.8 },
  { left: 92, top: 51, size: 4, delay: 0.3 },
];

const POLLEN_SPOTS = [
  { left: 22, top: 54, size: 3, delay: 0.4 },
  { left: 39, top: 63, size: 2.5, delay: 1.6 },
  { left: 58, top: 49, size: 3, delay: 0.9 },
  { left: 73, top: 59, size: 2.5, delay: 2.4 },
  { left: 87, top: 46, size: 2, delay: 1.1 },
];

const SOIL_CLODS = [
  { left: 22, top: 46, size: 5 },
  { left: 37, top: 64, size: 4 },
  { left: 54, top: 40, size: 6 },
  { left: 63, top: 69, size: 4 },
  { left: 78, top: 52, size: 5 },
  { left: 88, top: 36, size: 3 },
  { left: 45, top: 78, size: 4 },
  { left: 16, top: 70, size: 3 },
];

function GardenScene({
  stage,
  sectionName,
  totalPoints,
  isPreview,
  layout,
}: {
  stage: GardenStage;
  sectionName: string;
  totalPoints: number;
  isPreview: boolean;
  layout: GardenLayout;
}) {
  const palette = SCENE_PALETTE[stage];
  const stageMeta = GARDEN_STAGE_CONFIG[stage];
  const step = stageMeta.step;

  const butterflyCount = step >= 4 ? 3 : step >= 3 ? 2 : 0;
  const showBirds = step >= 2;
  const showFireflies = stage === "Eco_Sanctuary";
  const showPollen = step >= 3;

  return (
    <div
      className="relative isolate h-[304px] overflow-hidden sm:h-[368px] lg:h-[428px]"
      style={{ background: palette.sky }}
    >
      {/* ------------------------------- scenery ------------------------------- */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 select-none">
        {/* horizon haze */}
        <div
          className="absolute inset-x-0 bottom-[28%] h-[26%]"
          style={{
            background: `linear-gradient(180deg, transparent 0%, ${palette.haze} 100%)`,
          }}
        />

        {/* sun */}
        <div
          className="absolute right-[7%] top-[30%] h-24 w-24 rounded-full blur-2xl sm:h-32 sm:w-32"
          style={{ background: palette.sunGlow }}
        />
        <div
          className="absolute right-[10%] top-[34%] h-11 w-11 rounded-full sm:h-14 sm:w-14"
          style={{
            background: palette.sun,
            boxShadow: "0 0 28px 6px rgba(255, 255, 255, 0.35)",
          }}
        />

        {/* clouds */}
        <SkyCloud
          left={12}
          top={18}
          scale={1}
          color={palette.cloud}
          opacity={palette.cloudOpacity}
        />
        <SkyCloud
          left={72}
          top={12}
          scale={0.74}
          color={palette.cloud}
          opacity={palette.cloudOpacity * 0.8}
          className="hidden xs:block"
        />
        <SkyCloud
          left={64}
          top={40}
          scale={0.58}
          color={palette.cloud}
          opacity={palette.cloudOpacity * 0.65}
          className="hidden sm:block"
        />

        {/* birds */}
        {showBirds ? (
          <>
            <SkyBird left={30} top={26} scale={1} color="#334155" />
            <SkyBird left={38} top={21} scale={0.8} color="#334155" />
            <SkyBird left={24} top={33} scale={0.7} color="#334155" />
          </>
        ) : null}

        {/* far ridge */}
        <div
          className="absolute -bottom-[14%] -left-[24%] h-[46%] w-[90%] rounded-[50%] opacity-60"
          style={{ background: palette.ridgeFar }}
        />
        <div
          className="absolute -bottom-[18%] -right-[26%] h-[50%] w-[96%] rounded-[50%] opacity-55"
          style={{ background: palette.ridgeFar }}
        />

        {/* near hills */}
        <div
          className="absolute -bottom-[16%] -left-[18%] h-[44%] w-[82%] rounded-[50%]"
          style={{ background: palette.hillLeft }}
        />
        <div
          className="absolute -bottom-[20%] -right-[20%] h-[48%] w-[88%] rounded-[50%]"
          style={{ background: palette.hillRight }}
        />

        {/* meadow */}
        <div
          className="absolute -bottom-[24%] -left-[12%] h-[48%] w-[124%] rounded-[50%]"
          style={{ background: palette.meadow }}
        />

        {/* trees behind the bed */}
        {layout.trees.map((tree) =>
          tree.kind === "canopy" ? (
            <CanopyTree
              key={tree.key}
              left={tree.left}
              bottom={tree.bottom}
              scale={tree.scale}
              className={tree.mobileHidden ? "hidden sm:block" : ""}
            />
          ) : (
            <Sapling
              key={tree.key}
              left={tree.left}
              bottom={tree.bottom}
              scale={tree.scale}
              className={tree.mobileHidden ? "hidden sm:block" : ""}
            />
          )
        )}

        {/* foreground ground */}
        <div
          className="absolute -bottom-[30%] -left-[10%] z-[4] h-[44%] w-[120%] rounded-[50%]"
          style={{ background: palette.ground }}
        />

        {/* ---------------------------- garden bed ---------------------------- */}
        <div className="absolute bottom-[5%] left-[3%] right-[3%] z-[5] h-[29%]">
          {/* contact shadow */}
          <div className="absolute inset-x-[8%] bottom-[-2%] h-[22%] rounded-[50%] bg-emerald-950/35 blur-[3px]" />

          {/* mound body */}
          <div
            className="absolute inset-x-0 bottom-0 h-full rounded-[50%]"
            style={{
              background:
                "linear-gradient(180deg, #A9713A 0%, #8A5526 40%, #5C3315 100%)",
              boxShadow:
                "inset 0 10px 16px rgba(255, 214, 153, 0.26), inset 0 -14px 22px rgba(45, 22, 6, 0.55)",
            }}
          />

          {/* tilled top surface */}
          <div
            className="absolute inset-x-[5%] top-0 h-[64%] rounded-[50%]"
            style={{
              background:
                "linear-gradient(180deg, #C08A4B 0%, #A06A2F 55%, #7A4A1D 100%)",
              boxShadow: "inset 0 6px 12px rgba(255, 226, 175, 0.32)",
            }}
          />

          {/* furrows */}
          <div className="absolute inset-x-[12%] top-[16%] h-[16%] rounded-[50%] border-t-2 border-[#3E230C]/30" />
          <div className="absolute inset-x-[20%] top-[30%] h-[13%] rounded-[50%] border-t-2 border-[#3E230C]/25" />
          <div className="absolute inset-x-[29%] top-[42%] h-[10%] rounded-[50%] border-t-2 border-[#3E230C]/20" />

          {/* clods */}
          {SOIL_CLODS.map((clod, index) => (
            <span
              key={`clod-${index}`}
              className="absolute rounded-full bg-[#4A2A10]/35"
              style={{
                left: `${clod.left}%`,
                top: `${clod.top}%`,
                width: `${clod.size}px`,
                height: `${clod.size * 0.7}px`,
              }}
            />
          ))}
        </div>

        {/* signs */}
        {stage === "Barren_Plot" ? (
          <div className="absolute bottom-[26%] left-[16%] z-[11] flex flex-col items-center">
            <div className="rounded-[4px] border border-amber-900/40 bg-[#F5E6C8] px-2 py-[3px] text-[8px] font-black tracking-[0.16em] text-amber-900 shadow-md">
              GROW
            </div>
            <div className="h-5 w-[3px] bg-amber-900/60" />
          </div>
        ) : null}

        {/* ----------------------------- plants ----------------------------- */}
        {layout.plants.map((plant) => (
          <GardenPlant key={plant.key} plant={plant} />
        ))}

        {/* --------------------------- atmosphere --------------------------- */}
        {showPollen
          ? POLLEN_SPOTS.map((spot, index) => (
              <GlowMote
                key={`pollen-${index}`}
                left={spot.left}
                top={spot.top}
                size={spot.size}
                delay={spot.delay}
                color="rgba(255, 251, 235, 0.95)"
                glow="0 0 8px 2px rgba(255, 251, 235, 0.55)"
              />
            ))
          : null}

        {showFireflies
          ? FIREFLY_SPOTS.map((spot, index) => (
              <GlowMote
                key={`firefly-${index}`}
                left={spot.left}
                top={spot.top}
                size={spot.size}
                delay={spot.delay}
                color="#FDE68A"
                glow="0 0 12px 4px rgba(253, 230, 138, 0.7)"
              />
            ))
          : null}

        {BUTTERFLY_SPOTS.slice(0, butterflyCount).map((spot, index) => (
          <Butterfly
            key={`butterfly-${index}`}
            left={spot.left}
            top={spot.top}
            scale={spot.scale}
            delay={spot.delay}
            wing={palette.wing}
          />
        ))}

        {/* grass fringe */}
        <div
          className="absolute inset-x-0 bottom-0 z-[15] h-9 sm:h-11"
          style={{
            background: palette.grassDark,
            clipPath:
              "polygon(0% 100%, 0% 62%, 3% 84%, 7% 46%, 11% 78%, 16% 38%, 21% 72%, 26% 50%, 31% 80%, 37% 42%, 43% 74%, 49% 48%, 55% 82%, 61% 44%, 67% 76%, 73% 46%, 79% 78%, 85% 40%, 91% 72%, 95% 50%, 100% 78%, 100% 100%)",
            opacity: 0.9,
          }}
        />
        <div
          className="absolute inset-x-0 bottom-0 z-[14] h-7 sm:h-9"
          style={{
            background: palette.grass,
            clipPath:
              "polygon(0% 100%, 0% 74%, 5% 88%, 10% 58%, 15% 84%, 21% 52%, 27% 80%, 33% 60%, 39% 86%, 46% 56%, 53% 82%, 60% 58%, 67% 86%, 74% 54%, 81% 82%, 88% 60%, 94% 84%, 100% 62%, 100% 100%)",
            opacity: 0.85,
          }}
        />

        {/* vignette + light wash */}
        <div
          className="absolute inset-0 z-[17]"
          style={{
            background:
              "radial-gradient(ellipse at 50% 42%, transparent 48%, rgba(15, 23, 42, 0.16) 100%)",
          }}
        />
        <div
          className="absolute inset-0 z-[16]"
          style={{
            background:
              "linear-gradient(115deg, rgba(255, 255, 255, 0.22) 0%, transparent 42%)",
          }}
        />
      </div>

      {/* --------------------------------- HUD --------------------------------- */}
      <div className="relative z-30 flex items-start justify-between gap-3 p-4 sm:p-5">
        <div className="min-w-0 max-w-[62%] sm:max-w-[68%]">
          <div className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-white/20 bg-slate-950/60 px-2.5 py-1 text-[9px] font-extrabold uppercase tracking-[0.14em] text-[#FFD700] shadow-sm backdrop-blur-md sm:text-[11px]">
            <Sparkles className="h-3 w-3 shrink-0" />
            <span className="truncate">
              Stage {step}/4 · {stageMeta.title}
            </span>
          </div>

          <h2
            className={`mt-2 truncate text-xl font-black tracking-tight drop-shadow-[0_1px_2px_rgba(255,255,255,0.3)] sm:text-2xl lg:text-3xl ${palette.title}`}
          >
            {sectionName}
          </h2>

          <p
            className={`mt-0.5 line-clamp-2 text-[11px] font-semibold leading-snug sm:text-[13px] ${palette.subtitle}`}
          >
            {stageMeta.subtitle}
          </p>
        </div>

        <div className="shrink-0 text-right">
          <div className="rounded-2xl bg-[#FFD700] px-3 py-2 text-slate-950 shadow-[0_10px_24px_-10px_rgba(0,0,0,0.6)] ring-1 ring-white/70 sm:px-4 sm:py-2.5">
            <span className="block text-[8px] font-black uppercase tracking-[0.12em] text-amber-900 sm:text-[9px]">
              Section Eco-Points
            </span>
            <span className="block text-base font-black leading-tight text-[#000098] sm:text-xl">
              {totalPoints.toLocaleString()}
            </span>
          </div>

          {isPreview ? (
            <span className="mt-1.5 inline-block rounded-full bg-slate-950/60 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[#FFD700] backdrop-blur-sm">
              Preview
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Inline error                                                        */
/* ------------------------------------------------------------------ */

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

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export default function LearnerVirtualGardenPage() {
  const { user } = useAuth();
  const EMPTY_LEADERBOARD: LeaderboardData = {
    entries: [],
    myPosition: null,
    totalLearners: null,
    sectionName: null,
  };

  const authUser = user as unknown as AuthUserLike | null;
  const authSectionId = toPositiveInteger(authUser?.section_id);
  const authSectionName = authUser?.section_name?.trim() || null;
  const authUserId = normalizeIdentifier(authUser?.user_id ?? authUser?.id);
  const authUsername = authUser?.username?.trim().toLowerCase() || null;

  const [garden, setGarden] = useState<GardenData | null>(null);
  const [leaderboard, setLeaderboard] =
    useState<LeaderboardData>(EMPTY_LEADERBOARD);
  const [standings, setStandings] = useState<SectionStanding[]>([]);
  const [sectionId, setSectionId] = useState<number | null>(
    authSectionId ?? null
  );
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
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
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

        const me = meResult.status === "fulfilled" ? meResult.value : null;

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
              profileResult[0].value.section_name?.trim() || resolvedSectionName;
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
          setHasLoadedOnce(true);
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
  const displayedStageMeta = GARDEN_STAGE_CONFIG[displayedStage];

  const seed = sectionId ?? 0;

  const actualLayout = useMemo(
    () => buildGardenLayout({ stage: actualStage, points: sectionPoints, seed }),
    [actualStage, sectionPoints, seed]
  );

  const previewLayout = useMemo(
    () =>
      previewStage && previewStage !== actualStage
        ? buildGardenLayout({
            stage: previewStage,
            points: getStagePreviewPoints(previewStage),
            seed,
          })
        : null,
    [previewStage, actualStage, seed]
  );

  const sceneLayout = previewLayout ?? actualLayout;

  const progressStats = useMemo(() => {
    const stageIndex = GARDEN_STAGES_ORDER.indexOf(actualStage);
    const nextStage =
      garden?.nextStage ??
      (stageIndex >= 0
        ? GARDEN_STAGES_ORDER[stageIndex + 1] ?? null
        : null);

    if (!nextStage) {
      return { percent: 100, remaining: 0, nextStage: null as GardenStage | null };
    }

    const nextThreshold = actualStageMeta.nextPoints;
    const fallbackRemaining =
      nextThreshold === null
        ? 0
        : Math.max(0, nextThreshold - sectionPoints);

    const fallbackProgress =
      nextThreshold === null || nextThreshold <= actualStageMeta.minPoints
        ? 0
        : clamp(
            Math.round(
              ((sectionPoints - actualStageMeta.minPoints) /
                (nextThreshold - actualStageMeta.minPoints)) *
                100
            ),
            0,
            100
          );

    const apiProgress = garden?.progressPercentage;
    const percent =
      apiProgress !== undefined ? clamp(Math.round(apiProgress), 0, 100) : fallbackProgress;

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

  if (isLoading && !hasLoadedOnce) {
    return (
      <div className="w-full space-y-5 pb-6" aria-busy="true">
        <div className="h-14 w-64 animate-pulse rounded-xl bg-slate-200/70" />
        <div className="h-[304px] animate-pulse rounded-3xl bg-emerald-900/10 sm:h-[368px] lg:h-[428px]" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="h-72 animate-pulse rounded-2xl bg-slate-200/70" />
          <div className="h-72 animate-pulse rounded-2xl bg-slate-200/70" />
        </div>
      </div>
    );
  }

  const growthHint =
    actualLayout.nextGrowthIn === null
      ? "Fully grown — keep earning for the monthly award"
      : `Next ${actualLayout.growthUnit} in ${actualLayout.nextGrowthIn} pts`;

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
            Every verified Eco-Point grows a new plant or bloom in your
            section&apos;s shared garden.
          </p>
        </div>

        <button
          type="button"
          onClick={retryLoad}
          disabled={isLoading}
          className="inline-flex min-h-10 items-center justify-center gap-2 self-start rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-[#000098] shadow-sm transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 sm:self-auto"
        >
          {isLoading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <RefreshCw className="h-3.5 w-3.5" />
          )}
          {isLoading ? "Refreshing" : "Refresh"}
        </button>
      </header>

      {/* ------------------------------ the garden ------------------------------ */}
      {garden ? (
        <section
          aria-label="Section Virtual Garden"
          className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm"
        >
          <GardenScene
            stage={displayedStage}
            sectionName={displayedSectionName}
            totalPoints={sectionPoints}
            isPreview={previewLayout !== null}
            layout={sceneLayout}
          />

          <div className="border-t border-slate-200 bg-white p-4 sm:p-5">
            <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between">
              <span className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                <Sprout className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>
                  Current stage:{" "}
                  <strong className="text-[#000098]">
                    {actualStageMeta.title}
                  </strong>
                </span>
              </span>

              <span className="text-xs font-extrabold text-emerald-700">
                {progressStats.nextStage
                  ? `${progressStats.remaining.toLocaleString()} pts to ${
                      GARDEN_STAGE_CONFIG[progressStats.nextStage].title
                    }`
                  : "Max evolution reached"}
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
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${progressStats.percent}%`,
                  background:
                    "linear-gradient(90deg, #000098 0%, #10B981 58%, #FFD700 100%)",
                }}
              />
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex flex-wrap items-center gap-x-2 gap-y-1 rounded-full bg-rose-50 px-2.5 py-1 ring-1 ring-rose-100">
                <span className="inline-flex items-center gap-1">
                  <Flower2 className="h-3 w-3 text-rose-500" />
                  <span className="text-[11px] font-extrabold text-rose-900">
                    {actualLayout.bloomCount} blooms
                  </span>
                </span>
                <span className="text-[10px] font-semibold text-rose-300">·</span>
                <span className="inline-flex items-center gap-1">
                  <Leaf className="h-3 w-3 text-emerald-600" />
                  <span className="text-[11px] font-extrabold text-emerald-800">
                    {actualLayout.plantCount} plants
                  </span>
                </span>
                <span className="text-[10px] font-semibold text-rose-300">·</span>
                <span className="text-[11px] font-bold text-slate-600">
                  {actualLayout.plantCount + actualLayout.bloomCount}
                </span>
              </div>

              <span className="text-[11px] font-bold text-slate-500">
                {growthHint}
              </span>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {GARDEN_STAGES_ORDER.map((stageKey) => {
                const config = GARDEN_STAGE_CONFIG[stageKey];
                const isCurrentStage = stageKey === actualStage;
                const isSelected = stageKey === displayedStage;
                const isUnlocked = config.step <= actualStageMeta.step;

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

            {previewLayout ? (
              <p className="mt-3 flex items-start gap-1.5 rounded-lg bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-900 ring-1 ring-amber-200">
                <Sparkles className="mt-px h-3.5 w-3.5 shrink-0 text-amber-500" />
                <span>
                  You&apos;re previewing the{" "}
                  <strong>{displayedStageMeta.title}</strong> garden. Your
                  section&apos;s real progress is still{" "}
                  {actualStageMeta.title}.
                </span>
              </p>
            ) : null}
          </div>
        </section>
      ) : sectionId ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <InlineError
            message={gardenError || "Your section garden could not be loaded."}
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
            Your account needs to be assigned to a section before you can view
            its garden.
          </p>
        </div>
      )}

      {/* --------------------------- mobile tabs --------------------------- */}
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
        {/* ------------------------ section top 10 ------------------------ */}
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
              {leaderboard.totalLearners ?? leaderboard.entries.length} learners
            </span>
          </div>

          {leaderboardError ? (
            <div className="p-4">
              <InlineError message={leaderboardError} onRetry={retryLoad} />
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
                        Your rank in this section
                      </span>
                    </div>
                    <span className="rounded-full bg-[#FFD700] px-2.5 py-1 text-xs font-black text-[#000098]">
                      #{leaderboard.myPosition.rankPosition}
                      {leaderboard.totalLearners
                        ? ` of ${leaderboard.totalLearners}`
                        : ""}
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

        {/* ----------------------- school-wide standings ----------------------- */}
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
                <p className="mt-0.5 text-[11px] text-blue-100">All sections</p>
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
                      isMySection ? "bg-emerald-50/70" : "hover:bg-slate-50"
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