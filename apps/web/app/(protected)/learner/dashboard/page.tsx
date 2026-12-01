"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Award,
  Camera,
  CheckCircle2,
  Clock,
  Flower2,
  Loader2,
  Sparkles,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { EcoLog, EcoProfile, PaginatedLogsResponse } from "@/types/api";
import { ACTIVITY_LABELS, LEARNER_RANK_META } from "@/lib/constants";

export default function LearnerDashboardPage() {
  const [profile, setProfile] = useState<EcoProfile | null>(null);
  const [recentLogs, setRecentLogs] = useState<EcoLog[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    async function loadDashboard() {
      try {
        const [profData, logsData] = await Promise.all([
          apiFetch<EcoProfile>("/profiles/me"),
          apiFetch<PaginatedLogsResponse | EcoLog[]>("/logs/mine", {
            params: { limit: 5, offset: 0 },
          }),
        ]);
        setProfile(profData);
        setRecentLogs(Array.isArray(logsData) ? logsData : logsData.items ?? []);
      } catch {
        // Handled gracefully
      } finally {
        setIsLoading(false);
      }
    }
    loadDashboard();
  }, []);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-brand-blue" />
      </div>
    );
  }

  const rankMeta =
    LEARNER_RANK_META[profile?.rank ?? "Eco_Seed"] ??
    LEARNER_RANK_META.Eco_Seed;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-2xl bg-brand-blue p-6 text-white shadow-lg sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-xs font-bold ${rankMeta.badgeClass}`}
          >
            <Award className="h-3.5 w-3.5" />
            {rankMeta.label}
          </span>
          <h1 className="mt-2 text-2xl font-extrabold">
            Hello, {profile?.full_name || "Eco-Learner"}!
          </h1>
          <p className="text-xs text-white/80 mt-0.5">
            {profile?.section_name || "Assigned Section"} •{" "}
            {rankMeta.description}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-brand-gold px-4 py-2.5 text-brand-gold-foreground shadow">
            <span className="block text-[10px] font-bold uppercase">
              My Eco-Points
            </span>
            <span className="text-2xl font-black">
              {profile?.total_points ?? 0}
            </span>
          </div>

          <Link
            href="/learner/submit"
            className="inline-flex items-center gap-2 rounded-xl border border-brand-gold bg-white/10 px-4 py-3 text-xs font-bold text-white transition hover:bg-white/20"
          >
            <Camera className="h-4 w-4 text-brand-gold" />
            Log Action
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase">
              Verified Logs
            </span>
            <CheckCircle2 className="h-5 w-5 text-emerald-600" />
          </div>
          <p className="mt-2 text-3xl font-black text-brand-blue">
            {profile?.verified_logs_count ?? 0}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase">
              Pending Review
            </span>
            <Clock className="h-5 w-5 text-amber-500" />
          </div>
          <p className="mt-2 text-3xl font-black text-brand-blue">
            {profile?.pending_logs_count ?? 0}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase">
              Peer Endorsements
            </span>
            <Sparkles className="h-5 w-5 text-brand-gold" />
          </div>
          <p className="mt-2 text-3xl font-black text-brand-blue">
            {profile?.endorsements_received ?? 0}
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-extrabold text-brand-blue">
            Recent Eco-Logs
          </h2>
          <Link
            href="/learner/garden"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 hover:underline"
          >
            <Flower2 className="h-4 w-4" />
            Visit Virtual Garden
          </Link>
        </div>

        {recentLogs.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-500">
            No eco-logs submitted yet. Click &ldquo;Log Action&rdquo; above to
            submit your first photo!
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {recentLogs.map((log) => (
              <div
                key={log.id}
                className="flex items-center justify-between py-3 text-sm"
              >
                <div>
                  <p className="font-bold text-slate-900">
                    {ACTIVITY_LABELS[log.activity_type] ?? log.activity_type}
                  </p>
                  <p className="text-xs text-slate-500">{log.activity_date}</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="rounded-full bg-brand-gold px-2.5 py-0.5 text-xs font-extrabold text-brand-gold-foreground">
                    +{log.points} pts
                  </span>
                  <span className="text-xs font-bold text-slate-700">
                    {log.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}