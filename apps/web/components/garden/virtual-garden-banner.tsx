"use client";

import React from "react";
import { Bird, Flower2, Sprout, Sun, Trees } from "lucide-react";
import { SectionGardenState } from "@/types/api";
import { GardenStage } from "@/lib/constants";

const STAGE_CONFIG: Record<
  GardenStage,
  {
    title: string;
    subtitle: string;
    skyGradient: string;
    groundGradient: string;
  }
> = {
  Barren_Plot: {
    title: "Barren Plot",
    subtitle: "Dry soil awaiting your section's first verified eco-actions.",
    skyGradient: "from-amber-100 via-orange-50 to-amber-100",
    groundGradient: "from-amber-900 via-amber-800 to-yellow-900",
  },
  Seedling_Bed: {
    title: "Seedling Bed",
    subtitle: "Fresh green shoots are emerging across the plot!",
    skyGradient: "from-sky-100 via-emerald-50 to-lime-100",
    groundGradient: "from-amber-800 via-lime-800 to-emerald-800",
  },
  Blooming_Garden: {
    title: "Blooming Garden",
    subtitle: "Vibrant blossoms and pollinators thrive thanks to your section!",
    skyGradient: "from-sky-200 via-teal-50 to-emerald-100",
    groundGradient: "from-emerald-700 via-green-700 to-lime-700",
  },
  Eco_Sanctuary: {
    title: "Lush Eco-Sanctuary",
    subtitle: "Peak ecological harmony! A thriving canopy of biodiversity.",
    skyGradient: "from-sky-300 via-emerald-100 to-green-200",
    groundGradient: "from-emerald-900 via-green-800 to-teal-900",
  },
};

export function VirtualGardenBanner({
  garden,
}: {
  garden: SectionGardenState;
}) {
  const stageMeta =
    STAGE_CONFIG[garden.garden_stage] ?? STAGE_CONFIG.Barren_Plot;

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-md">
      <div
        className={`relative h-56 sm:h-64 w-full bg-linear-to-b ${stageMeta.skyGradient} flex flex-col justify-between overflow-hidden`}
      >
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 p-4 sm:p-6">
          <div className="rounded-xl bg-white/90 px-3.5 py-2 backdrop-blur-xs shadow-xs">
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-800">
              {garden.section_name} • Stage
            </span>
            <h2 className="text-lg font-extrabold text-slate-900">
              {stageMeta.title}
            </h2>
          </div>

          <div className="rounded-xl bg-brand-gold px-4 py-2 text-brand-gold-foreground shadow-md border border-amber-400">
            <span className="block text-[10px] font-bold uppercase tracking-wider">
              Section Total
            </span>
            <span className="text-xl font-black">
              {garden.total_points.toLocaleString()} Eco-Pts
            </span>
          </div>
        </div>

        <div className="relative z-10 flex items-end justify-around px-6 pb-2">
          {garden.garden_stage === "Barren_Plot" && (
            <div className="flex items-center gap-8 text-amber-800/60">
              <Sun className="h-12 w-12 text-amber-500 animate-pulse" />
              <span className="text-xs font-semibold text-amber-950 bg-amber-200/70 px-3 py-1 rounded-full">
                Submit verified logs to sprout seeds!
              </span>
            </div>
          )}

          {garden.garden_stage === "Seedling_Bed" && (
            <>
              <Sprout className="h-10 w-10 text-lime-600 animate-sway-slow" />
              <Sprout className="h-14 w-14 text-emerald-600 animate-sway-slow" />
              <Sprout className="h-11 w-11 text-lime-700 animate-sway-slow" />
            </>
          )}

          {garden.garden_stage === "Blooming_Garden" && (
            <>
              <Sprout className="h-12 w-12 text-emerald-700 animate-sway-slow" />
              <Flower2 className="h-16 w-16 text-rose-500 animate-sway-slow" />
              <Flower2 className="h-14 w-14 text-orange-500 animate-sway-slow" />
              <Flower2 className="h-16 w-16 text-pink-600 animate-sway-slow" />
              <Sprout className="h-12 w-12 text-green-700 animate-sway-slow" />
            </>
          )}

          {garden.garden_stage === "Eco_Sanctuary" && (
            <>
              <Trees className="h-20 w-20 text-emerald-800 animate-sway-slow" />
              <Flower2 className="h-14 w-14 text-rose-500 animate-float-up" />
              <Bird className="h-10 w-10 text-teal-800 animate-float-up" />
              <Trees className="h-24 w-24 text-green-900 animate-sway-slow" />
              <Flower2 className="h-16 w-16 text-amber-500 animate-sway-slow" />
            </>
          )}
        </div>

        <div
          className={`h-8 w-full bg-linear-to-r ${stageMeta.groundGradient}`}
        />
      </div>

      <div className="flex flex-col gap-3 bg-white p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p className="text-xs font-medium text-slate-600">
          {stageMeta.subtitle}
        </p>

        {garden.next_stage ? (
          <div className="w-full sm:w-72">
            <div className="flex justify-between text-xs font-bold text-emerald-900 mb-1">
              <span>Next: {garden.next_stage.replace("_", " ")}</span>
              <span>{garden.points_to_next_stage} pts needed</span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-emerald-100">
              <div
                className="h-full bg-emerald-600 transition-all duration-500"
                style={{
                  width: `${Math.min(
                    100,
                    Math.max(5, garden.progress_percentage)
                  )}%`,
                }}
              />
            </div>
          </div>
        ) : (
          <span className="inline-flex items-center rounded-full bg-emerald-100 px-3 py-1 text-xs font-extrabold text-emerald-900">
            Maximum Garden Stage Unlocked!
          </span>
        )}
      </div>
    </div>
  );
}