"use client";

import React, { useEffect, useState } from "react";
import { Award, Crown, Flower2, Loader2, Trophy, Users } from "lucide-react";
import { VirtualGardenBanner } from "@/components/garden/virtual-garden-banner";
import { apiFetch, ApiError } from "@/lib/api";
import {
  EcoProfile,
  LeaderboardEntry,
  SectionGardenState,
} from "@/types/api";
import { LEARNER_RANK_META } from "@/lib/constants";
import { useAuth } from "@/context/auth-context";
import { toast } from "sonner";

interface SectionStandingItem {
  rank?: number;
  section_id: number;
  section_name: string;
  total_points: number;
  garden_stage: string;
}

export default function LearnerVirtualGardenPage() {
  const { user } = useAuth();
  const [garden, setGarden] = useState<SectionGardenState | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [standings, setStandings] = useState<SectionStandingItem[]>([]);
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
        }
      } catch (err) {
        if (err instanceof ApiError) toast.error(err.detail);
      } finally {
        setIsLoading(false);
      }
    }

    loadGardenAndLeaderboards();
  }, [user?.section_id]);

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-emerald-700" />
        <p className="mt-2 text-xs font-semibold text-slate-600">
          Growing your section&apos;s Virtual Garden...
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      {/* Natural Virtual Garden Visual Banner */}
      {garden ? (
        <VirtualGardenBanner garden={garden} />
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center">
          <Flower2 className="mx-auto h-10 w-10 text-emerald-600" />
          <p className="mt-2 text-sm font-bold text-slate-800">
            Section Garden Unavailable
          </p>
          <p className="text-xs text-slate-500">
            Your account is not yet assigned to a class section.
          </p>
        </div>
      )}

      {/* Mobile Segmented Control: Classmates Top 10 vs School Standings */}
      <div className="grid grid-cols-2 rounded-2xl bg-slate-200/80 p-1">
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

      {/* Tab 1: Top 10 Learners in Section */}
      {activeTab === "CLASSMATES" ? (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="bg-[#000098] px-4 py-3 text-white flex items-center justify-between">
            <span className="text-xs font-extrabold uppercase tracking-wider">
              Top 10 Eco-Stewards
            </span>
            <span className="text-[11px] font-bold text-[#FFD700]">
              {garden?.section_name}
            </span>
          </div>

          {leaderboard.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-500">
              No verified points recorded in this section yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {leaderboard.slice(0, 10).map((entry, idx) => {
                const rankPos = entry.rank_position ?? idx + 1;
                const rankMeta =
                  LEARNER_RANK_META[entry.learner_rank] ??
                  LEARNER_RANK_META.Eco_Seed;

                return (
                  <div
                    key={entry.learner_id ?? idx}
                    className="flex items-center justify-between px-4 py-3.5 hover:bg-slate-50"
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
                        <p className="truncate text-sm font-extrabold text-slate-900">
                          {entry.full_name}
                        </p>
                        <span
                          className={`mt-0.5 inline-flex items-center gap-1 rounded-full border px-2 py-0.2 text-[10px] font-bold ${rankMeta.badgeClass}`}
                        >
                          <Award className="h-2.5 w-2.5" />
                          {rankMeta.label}
                        </span>
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      <span className="inline-block rounded-full bg-[#FFD700] px-3 py-1 text-xs font-black text-slate-950">
                        {entry.total_points} pts
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* Tab 2: School-Wide Section Standings */
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="bg-[#000098] px-4 py-3 text-white">
            <span className="text-xs font-extrabold uppercase tracking-wider">
              School-Wide Section Standings
            </span>
          </div>

          {standings.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-500">
              No school standings available yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {standings.map((sec, idx) => (
                <div
                  key={sec.section_id}
                  className="flex items-center justify-between px-4 py-3.5"
                >
                  <div className="flex items-center gap-3">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-100 text-xs font-black text-[#000098]">
                      #{sec.rank ?? idx + 1}
                    </span>
                    <div>
                      <p className="text-sm font-extrabold text-slate-900">
                        {sec.section_name}
                      </p>
                      <p className="text-[11px] font-semibold text-emerald-700">
                        {String(sec.garden_stage || "Barren_Plot").replace(
                          "_",
                          " "
                        )}
                      </p>
                    </div>
                  </div>
                  <span className="rounded-full bg-[#FFD700] px-3 py-1 text-xs font-black text-slate-950">
                    {sec.total_points} pts
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}