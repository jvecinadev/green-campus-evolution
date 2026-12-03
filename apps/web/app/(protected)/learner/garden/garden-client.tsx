"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Award,
  CheckCircle2,
  Crown,
  Flower2,
  Loader2,
  Lock,
  Sparkles,
  Sprout,
  Trees,
  Trophy,
  Users,
} from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api";
import {
  EcoProfile,
  LeaderboardEntry,
  SectionGardenState,
} from "@/types/api";
import { LEARNER_RANK_META, LearnerRank, GardenStage } from "@/lib/constants";
import { useAuth } from "@/context/auth-context";
import { toast } from "sonner";

interface SectionStandingItem {
  rank?: number;
  section_id: number;
  section_name: string;
  total_points: number;
  garden_stage: string;
}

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
    skyGradient: string;
    badgeBg: string;
  }
> = {
  Barren_Plot: {
    step: 1,
    title: "Barren Plot",
    subtitle: "Freshly tilled campus soil waiting for your section's first seeds.",
    minPoints: 0,
    nextPoints: 250,
    skyGradient: "from-sky-200 via-amber-50 to-orange-100",
    badgeBg: "bg-amber-900/80 text-amber-100",
  },
  Seedling_Bed: {
    step: 2,
    title: "Seedling Bed",
    subtitle: "Young green shoots are sprouting across your section plot!",
    minPoints: 250,
    nextPoints: 600,
    skyGradient: "from-sky-300 via-sky-100 to-lime-100",
    badgeBg: "bg-lime-800/85 text-lime-100",
  },
  Blooming_Garden: {
    step: 3,
    title: "Blooming Garden",
    subtitle: "Vibrant native flowers and pollinators thrive in your garden!",
    minPoints: 600,
    nextPoints: 1200,
    skyGradient: "from-sky-400 via-sky-200 to-emerald-100",
    badgeBg: "bg-emerald-800/85 text-emerald-100",
  },
  Eco_Sanctuary: {
    step: 4,
    title: "Eco-Sanctuary",
    subtitle: "A lush, self-sustaining campus forest sanctuary in full glory!",
    minPoints: 1200,
    nextPoints: null,
    skyGradient: "from-indigo-900 via-teal-700 to-emerald-400",
    badgeBg: "bg-[#000098] text-[#FFD700]",
  },
};

function normalizeGardenStage(raw?: string): GardenStage {
  if (!raw) return "Barren_Plot";
  if (raw.includes("Sanctuary")) return "Eco_Sanctuary";
  if (raw.includes("Blooming")) return "Blooming_Garden";
  if (raw.includes("Seedling")) return "Seedling_Bed";
  return "Barren_Plot";
}

/**
 * High-Fidelity Layered SVG Diorama for the 4 Virtual Garden Stages
 */
function HighFidelityGardenScene({ stage }: { stage: GardenStage }) {
  const isSeedlingOrAbove =
    stage === "Seedling_Bed" ||
    stage === "Blooming_Garden" ||
    stage === "Eco_Sanctuary";
  const isBloomingOrAbove =
    stage === "Blooming_Garden" || stage === "Eco_Sanctuary";
  const isSanctuary = stage === "Eco_Sanctuary";

  return (
    <div className="relative h-56 sm:h-68 w-full overflow-hidden select-none">
      <svg
        viewBox="0 0 800 320"
        preserveAspectRatio="xMidYMax slice"
        className="h-full w-full"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="sunGlow" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFD700" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#FB923C" stopOpacity="0.8" />
          </linearGradient>
          <linearGradient id="farHills" x1="0" y1="0" x2="0" y2="1">
            <stop
              offset="0%"
              stopColor={
                stage === "Barren_Plot"
                  ? "#D6D3D1"
                  : isSanctuary
                  ? "#065F46"
                  : "#86EFAC"
              }
            />
            <stop
              offset="100%"
              stopColor={
                stage === "Barren_Plot"
                  ? "#A8A29E"
                  : isSanctuary
                  ? "#064E3B"
                  : "#4ADE80"
              }
            />
          </linearGradient>
          <linearGradient id="midMeadow" x1="0" y1="0" x2="0" y2="1">
            <stop
              offset="0%"
              stopColor={
                stage === "Barren_Plot"
                  ? "#B45309"
                  : isBloomingOrAbove
                  ? "#16A34A"
                  : "#65A30D"
              }
            />
            <stop
              offset="100%"
              stopColor={
                stage === "Barren_Plot"
                  ? "#78350F"
                  : isBloomingOrAbove
                  ? "#15803D"
                  : "#4D7C0F"
              }
            />
          </linearGradient>
          <linearGradient id="richSoil" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#92400E" />
            <stop offset="100%" stopColor="#451A03" />
          </linearGradient>
        </defs>

        {/* Sun / Sanctuary Golden Moon */}
        <circle
          cx="680"
          cy="72"
          r={isSanctuary ? "42" : "36"}
          fill="url(#sunGlow)"
        />
        <circle
          cx="680"
          cy="72"
          r="56"
          fill="#FFD700"
          opacity={isSanctuary ? "0.22" : "0.15"}
        />

        {/* Soft Drifting Clouds */}
        <g opacity="0.85" fill="#FFFFFF">
          <rect x="90" y="48" width="84" height="22" rx="11" />
          <circle cx="115" cy="46" r="16" />
          <circle cx="142" cy="42" r="20" />
          <rect x="420" y="34" width="96" height="24" rx="12" opacity="0.7" />
          <circle cx="450" cy="32" r="18" opacity="0.7" />
          <circle cx="480" cy="30" r="21" opacity="0.7" />
        </g>

        {/* Far Background Hills */}
        <path
          d="M0,220 Q180,145 380,205 T800,185 L800,320 L0,320 Z"
          fill="url(#farHills)"
        />

        {/* Stage 4: Eco-Sanctuary Background Canopy Trees & Eco-Pond */}
        {isSanctuary && (
          <g>
            {/* Left Majestic Canopy Tree */}
            <rect x="92" y="120" width="16" height="95" rx="6" fill="#78350F" />
            <circle cx="100" cy="105" r="46" fill="#047857" />
            <circle cx="75" cy="122" r="34" fill="#059669" />
            <circle cx="125" cy="120" r="36" fill="#10B981" />
            <circle cx="100" cy="82" r="30" fill="#34D399" />
            {/* Golden Fruit / Orbs on Tree */}
            <circle cx="85" cy="105" r="4.5" fill="#FFD700" />
            <circle cx="118" cy="95" r="4.5" fill="#FFD700" />
            <circle cx="104" cy="125" r="4.5" fill="#FFD700" />

            {/* Right Majestic Canopy Tree */}
            <rect x="652" y="112" width="18" height="105" rx="6" fill="#78350F" />
            <circle cx="661" cy="98" r="48" fill="#065F46" />
            <circle cx="634" cy="116" r="36" fill="#047857" />
            <circle cx="688" cy="114" r="36" fill="#10B981" />
            <circle cx="661" cy="74" r="32" fill="#34D399" />
            <circle cx="648" cy="92" r="4.5" fill="#FFD700" />
            <circle cx="678" cy="106" r="4.5" fill="#FFD700" />
          </g>
        )}

        {/* Midground Meadow Slope */}
        <path
          d="M0,235 Q260,190 520,230 T800,215 L800,320 L0,320 Z"
          fill="url(#midMeadow)"
        />

        {/* Raised Wooden / Stone Campus Garden Planter Bed */}
        <path
          d="M110,255 Q400,235 690,255 L730,320 L70,320 Z"
          fill="url(#richSoil)"
        />
        {/* Soil Furrows / Tilled Mounds */}
        <ellipse cx="220" cy="278" rx="65" ry="12" fill="#78350F" />
        <ellipse cx="400" cy="274" rx="75" ry="13" fill="#78350F" />
        <ellipse cx="580" cy="278" rx="65" ry="12" fill="#78350F" />

        {/* Stage 1: Barren Plot — Dormant Seeds & Little Signpost */}
        {stage === "Barren_Plot" && (
          <g>
            {/* Tiny Seeds & First Tiny Shoot */}
            <circle cx="220" cy="274" r="5" fill="#FDE68A" />
            <circle cx="580" cy="274" r="5" fill="#FDE68A" />
            {/* Center First Tiny Sprout */}
            <path
              d="M400,274 L400,252"
              stroke="#84CC16"
              strokeWidth="4"
              strokeLinecap="round"
            />
            <ellipse
              cx="392"
              cy="252"
              rx="8"
              ry="5"
              transform="rotate(-20 392 252)"
              fill="#84CC16"
            />
            <ellipse
              cx="408"
              cy="252"
              rx="8"
              ry="5"
              transform="rotate(20 408 252)"
              fill="#A3E635"
            />
            {/* Wooden Plot Marker */}
            <rect x="275" y="232" width="5" height="36" fill="#78350F" />
            <rect
              x="252"
              y="220"
              width="52"
              height="20"
              rx="4"
              fill="#FDE68A"
              stroke="#92400E"
              strokeWidth="2"
            />
          </g>
        )}

        {/* Stage 2+: Lush Green Seedlings Across All 3 Mounds */}
        {isSeedlingOrAbove && (
          <g className="animate-sway-slow" style={{ transformOrigin: "400px 280px" }}>
            {[200, 240, 370, 405, 435, 560, 600].map((xPos, idx) => {
              const stemHeight = idx % 2 === 0 ? 36 : 44;
              return (
                <g key={xPos} transform={`translate(${xPos}, 274)`}>
                  <path
                    d={`M0,0 Q-3,-${stemHeight / 2} 0,-${stemHeight}`}
                    stroke="#65A30D"
                    strokeWidth="4.5"
                    fill="none"
                    strokeLinecap="round"
                  />
                  <ellipse
                    cx="-11"
                    cy={-stemHeight + 6}
                    rx="13"
                    ry="7"
                    transform={`rotate(-25 -11 ${-stemHeight + 6})`}
                    fill="#84CC16"
                  />
                  <ellipse
                    cx="11"
                    cy={-stemHeight + 3}
                    rx="13"
                    ry="7"
                    transform={`rotate(25 11 ${-stemHeight + 3})`}
                    fill="#A3E635"
                  />
                </g>
              );
            })}
          </g>
        )}

        {/* Stage 3+: Blooming Flowers & Pollinators */}
        {isBloomingOrAbove && (
          <g className="animate-sway-slow" style={{ transformOrigin: "400px 270px" }}>
            {[
              { x: 220, y: 215, petal: "#F43F5E", center: "#FFD700" },
              { x: 340, y: 205, petal: "#FB923C", center: "#FEF08A" },
              { x: 405, y: 196, petal: "#FFD700", center: "#78350F" },
              { x: 465, y: 208, petal: "#EC4899", center: "#FFD700" },
              { x: 580, y: 214, petal: "#A855F7", center: "#FFD700" },
            ].map((flower, i) => (
              <g key={i}>
                <path
                  d={`M${flower.x},274 Q${flower.x - 4},${flower.y + 25} ${
                    flower.x
                  },${flower.y}`}
                  stroke="#15803D"
                  strokeWidth="5"
                  fill="none"
                />
                {/* Flower Petals */}
                <circle cx={flower.x - 10} cy={flower.y} r="9" fill={flower.petal} />
                <circle cx={flower.x + 10} cy={flower.y} r="9" fill={flower.petal} />
                <circle cx={flower.x} cy={flower.y - 10} r="9" fill={flower.petal} />
                <circle cx={flower.x} cy={flower.y + 10} r="9" fill={flower.petal} />
                <circle cx={flower.x} cy={flower.y} r="8" fill={flower.center} />
              </g>
            ))}

            {/* Floating Butterflies / Sparkles */}
            <g className="animate-float-up">
              <circle cx="290" cy="155" r="4" fill="#FFD700" />
              <circle cx="510" cy="145" r="4.5" fill="#FFD700" />
              <circle cx="395" cy="130" r="3.5" fill="#FEF08A" />
            </g>
          </g>
        )}

        {/* Stage 4: Sanctuary Crystal Fountain / Eco-Totem in Center */}
        {isSanctuary && (
          <g className="animate-float-up">
            <circle cx="180" cy="140" r="3.5" fill="#FFD700" />
            <circle cx="610" cy="135" r="4" fill="#FFD700" />
            <circle cx="400" cy="95" r="5" fill="#FFD700" />
          </g>
        )}
      </svg>
    </div>
  );
}

export default function LearnerVirtualGardenPage() {
  const { user } = useAuth();
  const [garden, setGarden] = useState<SectionGardenState | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [standings, setStandings] = useState<SectionStandingItem[]>([]);
  const [previewStage, setPreviewStage] = useState<GardenStage | null>(null);
  const [activeTab, setActiveTab] = useState<"CLASSMATES" | "SCHOOL">(
    "CLASSMATES"
  );
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    async function loadGardenAndLeaderboards() {
      try {
        setIsLoading(true);
        let sectionId = user?.section_id;

        if (!sectionId) {
          const prof = await apiFetch<EcoProfile>("/profiles/me");
          sectionId = prof.section_id;
        }

        const standingsPromise = apiFetch<
          SectionStandingItem[] | { items: SectionStandingItem[] }
        >("/sections/standings").catch(() => []);

        if (sectionId) {
          const [gardenRes, lbRes, standingsRes] = await Promise.all([
            apiFetch<SectionGardenState>(`/sections/${sectionId}/garden`),
            apiFetch<LeaderboardEntry[] | { items: LeaderboardEntry[] }>(
              `/sections/${sectionId}/leaderboard`
            ),
            standingsPromise,
          ]);

          setGarden(gardenRes);
          setLeaderboard(Array.isArray(lbRes) ? lbRes : lbRes.items ?? []);
          setStandings(
            Array.isArray(standingsRes)
              ? standingsRes
              : standingsRes.items ?? []
          );
        } else {
          const standingsRes = await standingsPromise;
          setStandings(
            Array.isArray(standingsRes)
              ? standingsRes
              : standingsRes.items ?? []
          );
        }
      } catch (err) {
        if (err instanceof ApiError) toast.error(err.detail);
      } finally {
        setIsLoading(false);
      }
    }

    loadGardenAndLeaderboards();
  }, [user?.section_id]);

  const actualStage: GardenStage = useMemo(
    () => normalizeGardenStage(garden?.garden_stage),
    [garden?.garden_stage]
  );

  const displayedStage: GardenStage = previewStage ?? actualStage;
  const stageMeta = GARDEN_STAGE_CONFIG[displayedStage];
  const actualStageMeta = GARDEN_STAGE_CONFIG[actualStage];
  const sectionPoints = garden?.total_points ?? 0;

  const progressStats = useMemo(() => {
    const nextThreshold =
      garden?.points_to_next_stage ?? actualStageMeta.nextPoints;
    if (!nextThreshold) {
      return {
        percent: 100,
        remaining: 0,
        nextThreshold: null,
      };
    }

    const minPts = actualStageMeta.minPoints;
    const span = Math.max(1, nextThreshold - minPts);
    const earnedInStage = Math.max(0, sectionPoints - minPts);
    const percent = Math.min(
      100,
      Math.max(6, Math.round((earnedInStage / span) * 100))
    );
    const remaining =
      garden?.points_to_next_stage ?? Math.max(0, nextThreshold - sectionPoints);

    return {
      percent,
      remaining,
      nextThreshold,
    };
  }, [garden, actualStageMeta, sectionPoints]);

  if (isLoading) {
    return (
      <div className="w-full space-y-5 pb-6">
        <div className="h-80 rounded-3xl bg-emerald-900/10 animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-72 rounded-2xl bg-slate-200/70 animate-pulse" />
          <div className="h-72 rounded-2xl bg-slate-200/70 animate-pulse" />
        </div>
      </div>
    );
  }

  return (
    <div className="w-full space-y-6 pb-8">
      {/* =====================================================================
          HIGH-FIDELITY VIRTUAL GARDEN SANCTUARY SHOWCASE
      ===================================================================== */}
      {garden ? (
        <section
          aria-label="Section Virtual Garden"
          className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-md"
        >
          {/* Visual Sky + Animated Biome Scene */}
          <div
            className={`relative bg-linear-to-b ${stageMeta.skyGradient} transition-colors duration-500`}
          >
            {/* Top Overlay HUD: Section Identity + Gold Total Points */}
            <div className="relative z-10 flex flex-wrap items-start justify-between gap-3 p-4 sm:p-6">
              <div>
                <div className="inline-flex items-center gap-1.5 rounded-full bg-slate-950/65 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-[#FFD700] backdrop-blur-xs">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>
                    Stage {stageMeta.step} of 4 • {stageMeta.title}
                  </span>
                  {previewStage && previewStage !== actualStage && (
                    <span className="ml-1 rounded bg-white/20 px-1.5 py-0.2 text-[9px] text-white">
                      Preview
                    </span>
                  )}
                </div>

                <h1
                  className={`mt-1.5 text-xl sm:text-2xl font-black tracking-tight ${
                    displayedStage === "Eco_Sanctuary"
                      ? "text-white drop-shadow-xs"
                      : "text-slate-950"
                  }`}
                >
                  {garden.section_name || "Section Virtual Garden"}
                </h1>
                <p
                  className={`text-xs sm:text-sm font-semibold max-w-md ${
                    displayedStage === "Eco_Sanctuary"
                      ? "text-emerald-100"
                      : "text-slate-700"
                  }`}
                >
                  {stageMeta.subtitle}
                </p>
              </div>

              {/* 10% Gold Accent: Section Total Points Badge */}
              <div className="rounded-2xl bg-[#FFD700] px-4 py-2.5 text-right text-slate-950 shadow-md ring-2 ring-white/50">
                <span className="block text-[10px] font-black uppercase tracking-wider text-slate-800">
                  Section Eco-Points
                </span>
                <span className="text-xl sm:text-2xl font-black leading-none tracking-tight text-[#000098]">
                  {sectionPoints.toLocaleString()} pts
                </span>
              </div>
            </div>

            {/* Layered SVG Garden Scene */}
            <HighFidelityGardenScene stage={displayedStage} />
          </div>

          {/* Bottom Garden Control Bar: Evolution Progress + Stage Switcher */}
          <div className="border-t border-slate-200 bg-white p-4 sm:p-5">
            {/* Progress Bar to Next Evolution */}
            <div className="mb-4">
              <div className="flex items-center justify-between text-xs font-bold mb-1.5">
                <span className="text-slate-700 flex items-center gap-1.5">
                  <Sprout className="h-4 w-4 text-emerald-600" />
                  <span>
                    Current Stage:{" "}
                    <strong className="text-[#000098]">
                      {actualStageMeta.title}
                    </strong>
                  </span>
                </span>
                <span className="text-emerald-700 font-extrabold">
                  {progressStats.nextThreshold
                    ? `${progressStats.remaining.toLocaleString()} pts to next stage`
                    : "Max Evolution Reached! 🌟"}
                </span>
              </div>

              <div
                role="progressbar"
                aria-valuenow={progressStats.percent}
                aria-valuemin={0}
                aria-valuemax={100}
                className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100"
              >
                <div
                  className="h-full rounded-full bg-linear-to-r from-[#000098] via-emerald-500 to-[#FFD700] transition-all duration-500"
                  style={{ width: `${progressStats.percent}%` }}
                />
              </div>
            </div>

            {/* Interactive 4-Stage Evolution Stepper (Tap to Preview Any Stage) */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {GARDEN_STAGES_ORDER.map((stageKey) => {
                const cfg = GARDEN_STAGE_CONFIG[stageKey];
                const isCurrentActual = stageKey === actualStage;
                const isSelected = stageKey === displayedStage;
                const isUnlocked = cfg.step <= actualStageMeta.step;

                return (
                  <button
                    key={stageKey}
                    type="button"
                    onClick={() =>
                      setPreviewStage(
                        stageKey === actualStage ? null : stageKey
                      )
                    }
                    className={`flex items-center justify-between rounded-xl border px-3 py-2 text-left transition-all ${
                      isSelected
                        ? "border-[#000098] bg-[#000098] text-white shadow-xs"
                        : isCurrentActual
                        ? "border-emerald-300 bg-emerald-50/70 text-slate-900"
                        : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    <div className="min-w-0">
                      <p
                        className={`text-[10px] font-extrabold uppercase tracking-wider ${
                          isSelected ? "text-[#FFD700]" : "text-slate-400"
                        }`}
                      >
                        Stage {cfg.step}
                      </p>
                      <p className="truncate text-xs font-bold">{cfg.title}</p>
                    </div>

                    {isCurrentActual ? (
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
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xs">
          <Flower2 className="mx-auto h-10 w-10 text-emerald-600" />
          <p className="mt-2 text-base font-bold text-slate-900">
            Section Garden Unavailable
          </p>
          <p className="text-xs text-slate-500">
            Your account is not yet assigned to a class section.
          </p>
        </div>
      )}

      {/* =====================================================================
          MOBILE SEGMENTED CONTROL (Hidden on Desktop where both show side-by-side)
      ===================================================================== */}
      <div className="grid grid-cols-2 rounded-2xl bg-slate-200/80 p-1 lg:hidden">
        <button
          type="button"
          onClick={() => setActiveTab("CLASSMATES")}
          className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-extrabold transition ${
            activeTab === "CLASSMATES"
              ? "bg-[#000098] text-white shadow-xs"
              : "text-slate-700 hover:text-slate-900"
          }`}
        >
          <Trophy className="h-4 w-4 text-[#FFD700]" />
          Section Top 10
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("SCHOOL")}
          className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-extrabold transition ${
            activeTab === "SCHOOL"
              ? "bg-[#000098] text-white shadow-xs"
              : "text-slate-700 hover:text-slate-900"
          }`}
        >
          <Users className="h-4 w-4 text-[#FFD700]" />
          School Standings
        </button>
      </div>

      {/* =====================================================================
          LEADERBOARDS GRID (1 Tab on Mobile • 2 Columns Side-by-Side on Desktop)
      ===================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* COLUMN 1: Top 10 Learners in Section */}
        <section
          className={`overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs ${
            activeTab === "CLASSMATES" ? "block" : "hidden lg:block"
          }`}
        >
          <div className="bg-[#000098] px-5 py-3.5 text-white flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Trophy className="h-4 w-4 text-[#FFD700]" />
              <h2 className="text-xs sm:text-sm font-extrabold uppercase tracking-wider">
                Section Top 10 Eco-Stewards
              </h2>
            </div>
            <span className="text-xs font-bold text-[#FFD700]">
              {garden?.section_name}
            </span>
          </div>

          {leaderboard.length === 0 ? (
            <p className="py-12 text-center text-xs text-slate-500">
              No verified points recorded in this section yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {leaderboard.slice(0, 10).map((entry, idx) => {
                const rawEntry = entry as LeaderboardEntry & {
                  rank?: LearnerRank;
                  points?: number;
                };
                const rankPos = entry.rank_position ?? idx + 1;
                const rankKey: LearnerRank =
                  entry.learner_rank ?? rawEntry.rank ?? "Eco_Seed";
                const rankMeta =
                  LEARNER_RANK_META[rankKey] ?? LEARNER_RANK_META.Eco_Seed;
                const learnerPts = entry.total_points ?? rawEntry.points ?? 0;
                const isCurrentUser = user?.id === entry.learner_id;

                return (
                  <div
                    key={entry.learner_id ?? idx}
                    className={`flex items-center justify-between px-4 sm:px-5 py-3.5 transition-colors ${
                      isCurrentUser
                        ? "bg-[#000098]/5"
                        : "hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-black ${
                          rankPos === 1
                            ? "bg-[#FFD700] text-slate-950 shadow-xs"
                            : rankPos === 2
                            ? "bg-slate-200 text-slate-800"
                            : rankPos === 3
                            ? "bg-amber-200 text-amber-950"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {rankPos === 1 ? (
                          <Crown className="h-4 w-4 text-[#000098]" />
                        ) : (
                          `#${rankPos}`
                        )}
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="truncate text-sm font-bold text-slate-900">
                            {entry.full_name}
                          </p>
                          {isCurrentUser && (
                            <span className="rounded bg-[#000098] px-1.5 py-0.5 text-[10px] font-bold text-white">
                              You
                            </span>
                          )}
                        </div>
                        <span
                          className={`mt-0.5 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${rankMeta.badgeClass}`}
                        >
                          <Award className="h-2.5 w-2.5" />
                          {rankMeta.label}
                        </span>
                      </div>
                    </div>

                    <span className="shrink-0 rounded-full bg-[#FFD700] px-3 py-1 text-xs font-black text-slate-950">
                      {learnerPts.toLocaleString()} pts
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* COLUMN 2: School-Wide Section Standings */}
        <section
          className={`overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs ${
            activeTab === "SCHOOL" ? "block" : "hidden lg:block"
          }`}
        >
          <div className="bg-[#000098] px-5 py-3.5 text-white flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-[#FFD700]" />
              <h2 className="text-xs sm:text-sm font-extrabold uppercase tracking-wider">
                School-Wide Section Standings
              </h2>
            </div>
            <span className="text-xs font-bold text-white/80">
              All Sections
            </span>
          </div>

          {standings.length === 0 ? (
            <p className="py-12 text-center text-xs text-slate-500">
              No school standings available yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {standings.map((sec, idx) => {
                const pos = sec.rank ?? idx + 1;
                const secStage = normalizeGardenStage(sec.garden_stage);
                const secStageTitle = GARDEN_STAGE_CONFIG[secStage].title;
                const isMySection = garden?.section_id === sec.section_id;

                return (
                  <div
                    key={sec.section_id}
                    className={`flex items-center justify-between px-4 sm:px-5 py-3.5 transition-colors ${
                      isMySection ? "bg-emerald-50/60" : "hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-black ${
                          pos === 1
                            ? "bg-[#FFD700] text-[#000098]"
                            : "bg-slate-100 text-[#000098]"
                        }`}
                      >
                        #{pos}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="truncate text-sm font-bold text-slate-900">
                            {sec.section_name}
                          </p>
                          {isMySection && (
                            <span className="rounded bg-emerald-700 px-1.5 py-0.5 text-[10px] font-bold text-white">
                              Your Section
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-semibold text-emerald-700 flex items-center gap-1 mt-0.5">
                          <Sprout className="h-3 w-3" />
                          <span>{secStageTitle}</span>
                        </p>
                      </div>
                    </div>

                    <span className="shrink-0 rounded-full bg-[#FFD700] px-3 py-1 text-xs font-black text-slate-950">
                      {(sec.total_points ?? 0).toLocaleString()} pts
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