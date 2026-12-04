"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertCircle,
  ArrowUpRight,
  Award,
  BarChart3,
  BrainCircuit,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  GraduationCap,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  UsersRound,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api";
import { ACTIVITY_LABELS } from "@/lib/constants";

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

type UnknownRecord = Record<string, unknown>;

type DashboardSnapshot = {
  totalUsers: number;
  activeLearners: number;
  activeOfficers: number;
  totalLogs: number;
  verifiedLogs: number;
  pendingLogs: number;
  rejectedLogs: number;
  ecoPoints: number;
  endorsements: number;
  aiEvaluated: number;
  aiOverrides: number;
};

type ActivityRow = {
  key: string;
  label: string;
  count: number;
  points: number;
};

type Metric = "points" | "logs";

/* ------------------------------------------------------------------ */
/* Primitive helpers                                                   */
/* ------------------------------------------------------------------ */

const numberFormatter = new Intl.NumberFormat("en-PH");

function formatNumber(value: number): string {
  if (!Number.isFinite(value)) return "0";
  return numberFormatter.format(Math.round(value));
}

function sharePercent(part: number, total: number): number {
  if (!Number.isFinite(part) || !Number.isFinite(total) || total <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((part / total) * 100)));
}

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function toNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;

  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }

  return undefined;
}

function pickNumber(
  source: UnknownRecord | null,
  keys: readonly string[]
): number | undefined {
  if (!source) return undefined;

  for (const key of keys) {
    const value = toNumber(source[key]);
    if (value !== undefined) return value;
  }

  return undefined;
}

/** First non-empty value wins: earlier sources take priority. */
function mergeSources(...sources: Array<UnknownRecord | null>): UnknownRecord {
  const merged: UnknownRecord = {};

  for (const source of sources) {
    if (!source) continue;

    for (const [key, value] of Object.entries(source)) {
      if (merged[key] === undefined || merged[key] === null) {
        merged[key] = value;
      }
    }
  }

  return merged;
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

/* ------------------------------------------------------------------ */
/* Activity breakdown normalization                                    */
/* ------------------------------------------------------------------ */

const ACTIVITY_LABEL_MAP: Record<string, string> = (() => {
  const map: Record<string, string> = {};
  const source: unknown = ACTIVITY_LABELS;

  if (source && typeof source === "object") {
    for (const [key, value] of Object.entries(source as UnknownRecord)) {
      if (typeof value === "string" && value.trim() !== "") {
        map[key] = value.trim();
      }
    }
  }

  return map;
})();

function humanizeActivity(key: string): string {
  const cleaned = key.replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
  if (!cleaned) return "Other activity";

  return cleaned
    .toLowerCase()
    .replace(/\b[a-z]/g, (character) => character.toUpperCase());
}

function resolveActivityLabel(key: string): string {
  return (
    ACTIVITY_LABEL_MAP[key] ??
    ACTIVITY_LABEL_MAP[key.toLowerCase()] ??
    humanizeActivity(key)
  );
}

/**
 * Accepts every shape the endpoint has been seen in:
 *  1. [{ activity_type, count, points }]
 *  2. { Clean_Up: { count, points }, Recycling: { count, points } }
 *  3. { Clean_Up: 4 }                       (counts only)
 *  4. { items: [...] } / { breakdown: ... } (envelope)
 */
function normalizeActivityBreakdown(raw: unknown): ActivityRow[] {
  const bucket = new Map<string, { key: string; count: number; points: number }>();

  const add = (rawKey: unknown, rawCount: unknown, rawPoints: unknown) => {
    const key = typeof rawKey === "string" ? rawKey.trim() : "";
    if (!key) return;

    const normalizedKey = key.toLowerCase();
    const count = toNumber(rawCount) ?? 0;
    const points = toNumber(rawPoints) ?? 0;

    if (count <= 0 && points <= 0) return;

    const existing = bucket.get(normalizedKey);
    if (existing) {
      existing.count += count;
      existing.points += points;
    } else {
      bucket.set(normalizedKey, { key, count, points });
    }
  };

  const walk = (value: unknown, depth: number) => {
    if (depth > 3 || value === null || value === undefined) return;

    if (Array.isArray(value)) {
      for (const item of value) {
        if (!isRecord(item)) continue;

        add(
          item.activity_type ?? item.activity ?? item.type ?? item.name ?? item.key ?? item.label,
          item.count ?? item.logs ?? item.verified_logs ?? item.total ?? item.value,
          item.points ?? item.eco_points ?? item.points_value ?? item.points_awarded
        );
      }
      return;
    }

    if (isRecord(value)) {
      const envelope =
        value.items ??
        value.breakdown ??
        value.data ??
        value.activities ??
        value.activity_breakdown ??
        value.results;

      if (Array.isArray(envelope)) {
        walk(envelope, depth + 1);
        return;
      }

      for (const [key, entry] of Object.entries(value)) {
        if (isRecord(entry)) {
          add(
            key,
            entry.count ?? entry.logs ?? entry.total ?? entry.value,
            entry.points ?? entry.eco_points
          );
        } else {
          add(key, entry, undefined);
        }
      }
    }
  };

  walk(raw, 0);

  return Array.from(bucket.values())
    .map((row) => ({
      key: row.key,
      label: resolveActivityLabel(row.key),
      count: row.count,
      points: row.points,
    }))
    .sort(
      (a, b) =>
        b.points - a.points ||
        b.count - a.count ||
        a.label.localeCompare(b.label)
    );
}

/* ------------------------------------------------------------------ */
/* Dashboard normalization                                             */
/* ------------------------------------------------------------------ */

function normalizeDashboard(raw: unknown): {
  snapshot: DashboardSnapshot;
  activities: ActivityRow[];
} {
  const root = isRecord(raw) ? raw : {};

  const merged = mergeSources(
    isRecord(root.totals) ? root.totals : null,
    isRecord(root.kpis) ? root.kpis : null,
    root
  );

  const verifiedLogs =
    pickNumber(merged, ["verified_logs", "verified", "logs_verified", "verified_count"]) ?? 0;
  const pendingLogs =
    pickNumber(merged, ["pending_logs", "pending", "logs_pending", "pending_count"]) ?? 0;
  const rejectedLogs =
    pickNumber(merged, ["rejected_logs", "rejected", "logs_rejected", "rejected_count"]) ?? 0;

  const statusSum = verifiedLogs + pendingLogs + rejectedLogs;
  const totalLogs =
    pickNumber(merged, ["total_logs", "logs", "logs_total"]) ?? statusSum;

  const aiMetrics = isRecord(root.ai_metrics) ? root.ai_metrics : null;

  return {
    snapshot: {
      totalUsers:
        pickNumber(merged, ["total_users", "total_accounts", "users", "accounts"]) ?? 0,
      activeLearners:
        pickNumber(merged, ["active_learners", "learners", "total_learners"]) ?? 0,
      activeOfficers:
        pickNumber(merged, ["active_officers", "officers", "total_officers"]) ?? 0,
      totalLogs,
      verifiedLogs,
      pendingLogs,
      rejectedLogs,
      ecoPoints:
        pickNumber(merged, [
          "total_school_points",
          "total_points",
          "school_points",
          "eco_points",
        ]) ?? 0,
      endorsements:
        pickNumber(merged, ["total_endorsements", "endorsements"]) ?? 0,
      aiEvaluated:
        pickNumber(aiMetrics, [
          "evaluated_count",
          "evaluated",
          "total_evaluated",
          "ai_evaluated",
        ]) ?? 0,
      aiOverrides:
        pickNumber(aiMetrics, [
          "high_confidence_rejected_overrides",
          "high_confidence_overrides",
          "overrides",
          "rejected_overrides",
        ]) ?? 0,
    },
    activities: normalizeActivityBreakdown(
      root.activity_breakdown ?? root.activities ?? root.activityBreakdown
    ),
  };
}

/* ------------------------------------------------------------------ */
/* UI atoms                                                            */
/* ------------------------------------------------------------------ */

function KpiTile({
  icon: Icon,
  label,
  value,
  caption,
  accent,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  caption: string;
  accent: string;
}) {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:shadow-md sm:p-5">
      <span aria-hidden="true" className={`absolute inset-x-0 top-0 h-1 ${accent}`} />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            {label}
          </p>
          <p className="mt-1.5 text-2xl font-black leading-none text-[#000098] sm:text-3xl">
            {value}
          </p>
          <p className="mt-1.5 text-[11px] font-medium leading-snug text-slate-500">
            {caption}
          </p>
        </div>
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-50 text-[#000098] ring-1 ring-slate-100">
          <Icon className="h-5 w-5" />
        </span>
      </div>
    </div>
  );
}

function VerificationRing({
  verified,
  pending,
  rejected,
}: {
  verified: number;
  pending: number;
  rejected: number;
}) {
  const total = verified + pending + rejected;
  const verifiedShare = total > 0 ? (verified / total) * 100 : 0;
  const pendingShare = total > 0 ? (pending / total) * 100 : 0;
  const rejectedShare = total > 0 ? (rejected / total) * 100 : 0;
  const verifiedPercent = Math.round(verifiedShare);

  const ringBackground =
    total === 0
      ? "conic-gradient(#E2E8F0 0% 100%)"
      : `conic-gradient(#10B981 0% ${verifiedShare}%, #F59E0B ${verifiedShare}% ${
          verifiedShare + pendingShare
        }%, #F43F5E ${verifiedShare + pendingShare}% 100%)`;

  const rows = [
    { label: "Verified", value: verified, share: verifiedShare, dot: "bg-emerald-500" },
    { label: "Pending", value: pending, share: pendingShare, dot: "bg-amber-500" },
    { label: "Rejected", value: rejected, share: rejectedShare, dot: "bg-rose-500" },
  ];

  return (
    <div>
      <div className="flex items-center gap-4">
        <div
          role="img"
          aria-label={`Verification mix: ${verified} verified, ${pending} pending, ${rejected} rejected out of ${total} logs`}
          className="relative h-24 w-24 shrink-0 rounded-full"
          style={{ background: ringBackground }}
        >
          <div className="absolute inset-[9px] flex flex-col items-center justify-center rounded-full bg-white">
            <span className="text-xl font-black leading-none text-[#000098]">
              {verifiedPercent}%
            </span>
            <span className="mt-1 text-[9px] font-bold uppercase tracking-wider text-slate-500">
              verified
            </span>
          </div>
        </div>

        <div className="min-w-0 flex-1 space-y-2">
          {rows.map((row) => (
            <div key={row.label} className="flex items-center justify-between gap-2">
              <span className="flex min-w-0 items-center gap-1.5 text-[11px] font-semibold text-slate-600">
                <span className={`h-2 w-2 shrink-0 rounded-full ${row.dot}`} />
                <span className="truncate">{row.label}</span>
              </span>
              <span className="shrink-0 text-[11px] font-bold text-slate-900">
                {formatNumber(row.value)}
                <span className="ml-1 font-medium text-slate-400">
                  {Math.round(row.share)}%
                </span>
              </span>
            </div>
          ))}
        </div>
      </div>

      <p className="mt-3 border-t border-slate-100 pt-2.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
        {formatNumber(total)} logs tracked
      </p>
    </div>
  );
}

function DashboardHeader({
  isRefreshing,
  onRefresh,
}: {
  isRefreshing: boolean;
  onRefresh: () => void;
}) {
  return (
    <header className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
      <div>
        <p className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.16em] text-emerald-700">
          <BarChart3 className="h-3.5 w-3.5" />
          Campus intelligence
        </p>
        <h1 className="mt-1 text-2xl font-bold text-[#000098]">
          School-Wide Dashboard
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-slate-600">
          Live participation, verification health, and eco-activity mix across
          every section.
        </p>
      </div>

      <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
        <button
          type="button"
          onClick={onRefresh}
          disabled={isRefreshing}
          className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-[#000098] shadow-sm transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isRefreshing ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <RefreshCw className="h-3.5 w-3.5" />
          )}
          {isRefreshing ? "Refreshing" : "Refresh"}
        </button>

        <Link
          href="/admin/users"
          className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-[#000098] px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-blue-900"
        >
          <UsersRound className="h-4 w-4 text-[#FFD700]" />
          Manage users
        </Link>

        <Link
          href="/admin/certificates"
          className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-[#000098]/20 bg-white px-3.5 py-2 text-xs font-bold text-[#000098] shadow-sm transition hover:bg-[#000098]/5"
        >
          <Award className="h-4 w-4" />
          Certificates
        </Link>
      </div>
    </header>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-4 sm:space-y-6" aria-busy="true">
      <div className="h-48 animate-pulse rounded-3xl bg-[#000098]/10 sm:h-56" />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((key) => (
          <div key={key} className="h-28 animate-pulse rounded-2xl bg-slate-200/70" />
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3 lg:gap-6">
        <div className="h-80 animate-pulse rounded-2xl bg-slate-200/70 lg:col-span-2" />
        <div className="h-80 animate-pulse rounded-2xl bg-slate-200/70" />
      </div>
    </div>
  );
}

function FatalError({
  message,
  onRetry,
}: {
  message: string | null;
  onRetry: () => void;
}) {
  return (
    <div
      role="alert"
      className="rounded-2xl border border-rose-200 bg-white p-6 text-center shadow-sm"
    >
      <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
        <AlertCircle className="h-6 w-6" />
      </span>
      <h2 className="mt-3 text-base font-bold text-slate-900">
        Dashboard unavailable
      </h2>
      <p className="mx-auto mt-1 max-w-md text-sm text-slate-600">
        {message || "The school-wide dashboard could not be loaded."}
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-4 inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-[#000098] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-blue-900"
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

export default function AdminDashboardPage() {
  const [snapshot, setSnapshot] = useState<DashboardSnapshot | null>(null);
  const [activities, setActivities] = useState<ActivityRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [metric, setMetric] = useState<Metric>("points");
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const load = useCallback(async (mode: "initial" | "refresh") => {
    if (mode === "initial") {
      setIsLoading(true);
    } else {
      setIsRefreshing(true);
    }
    setError(null);

    try {
      const response = await apiFetch<unknown>("/admin/dashboard");
      const normalized = normalizeDashboard(response);

      if (!mountedRef.current) return;

      setSnapshot(normalized.snapshot);
      setActivities(normalized.activities);
    } catch (loadError) {
      if (!mountedRef.current) return;

      setError(
        getApiErrorMessage(
          loadError,
          "The school-wide dashboard could not be loaded."
        )
      );
    } finally {
      if (mountedRef.current) {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    void load("initial");
  }, [load]);

  const hasPoints = activities.some((row) => row.points > 0);
  const activeMetric: Metric =
    metric === "points" && !hasPoints ? "logs" : metric;

  const chartSummary = useMemo(() => {
    let shownCount = 0;
    let shownPoints = 0;
    let topActivity: ActivityRow | null = null;

    for (const row of activities) {
      shownCount += row.count;
      shownPoints += row.points;
      if (!topActivity || row.points > topActivity.points) {
        topActivity = row;
      }
    }

    return { shownCount, shownPoints, topActivity };
  }, [activities]);

  const maxMetricValue = useMemo(() => {
    let max = 1;
    for (const row of activities) {
      const value = activeMetric === "points" ? row.points : row.count;
      if (value > max) max = value;
    }
    return max;
  }, [activities, activeMetric]);

  if (!snapshot) {
    return (
      <div className="w-full space-y-6 pb-8">
        <DashboardHeader
          isRefreshing={isRefreshing}
          onRefresh={() => void load("refresh")}
        />
        {isLoading ? (
          <DashboardSkeleton />
        ) : (
          <FatalError message={error} onRetry={() => void load("initial")} />
        )}
      </div>
    );
  }

  const aiCoverage = sharePercent(snapshot.aiEvaluated, snapshot.totalLogs);

  return (
    <div className="w-full space-y-4 pb-8 sm:space-y-6">
      <DashboardHeader
        isRefreshing={isRefreshing}
        onRefresh={() => void load("refresh")}
      />

      {error ? (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-rose-900 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <p className="text-sm">{error}</p>
          </div>
          <button
            type="button"
            onClick={() => void load("refresh")}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-2 text-xs font-bold text-rose-800 transition hover:bg-rose-100"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Try again
          </button>
        </div>
      ) : null}

      {/* -------------------------------- hero -------------------------------- */}
      <section className="overflow-hidden rounded-3xl bg-[#000098] text-white shadow-[0_20px_50px_-30px_rgba(0,0,152,0.9)]">
        <div className="grid gap-5 p-5 sm:p-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)] lg:items-center lg:gap-8">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[#FFD700]">
              <Sparkles className="h-3 w-3" />
              School-wide eco-points
            </span>

            <p className="mt-3 text-4xl font-black leading-none tracking-tight sm:text-5xl">
              {formatNumber(snapshot.ecoPoints)}
            </p>

            <p className="mt-2 max-w-md text-sm text-blue-100">
              Awarded from {formatNumber(snapshot.verifiedLogs)} verified log
              {snapshot.verifiedLogs === 1 ? "" : "s"} across every section.
            </p>

            <Link
              href="/admin/certificates"
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#FFD700] px-3.5 py-2 text-xs font-extrabold text-[#000098] shadow-sm transition hover:bg-[#e6c200]"
            >
              Prepare monthly certificates
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="rounded-2xl bg-white p-4 text-slate-900 shadow-sm">
            <VerificationRing
              verified={snapshot.verifiedLogs}
              pending={snapshot.pendingLogs}
              rejected={snapshot.rejectedLogs}
            />
          </div>
        </div>

        <div className="flex flex-col gap-2 border-t border-white/10 bg-white/5 px-5 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          {snapshot.pendingLogs > 0 ? (
            <p className="flex items-center gap-2 text-xs font-semibold text-amber-100">
              <Clock className="h-4 w-4 shrink-0 text-[#FFD700]" />
              {formatNumber(snapshot.pendingLogs)} log
              {snapshot.pendingLogs === 1 ? "" : "s"} waiting for a YES-O
              officer to verify.
            </p>
          ) : (
            <p className="flex items-center gap-2 text-xs font-semibold text-emerald-100">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" />
              Verification queue is clear — nothing pending review.
            </p>
          )}

          <span className="text-[11px] font-semibold text-blue-200">
            {formatNumber(snapshot.totalLogs)} total logs ·{" "}
            {formatNumber(snapshot.totalUsers)} accounts
          </span>
        </div>
      </section>

      {/* -------------------------------- KPIs -------------------------------- */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <KpiTile
          icon={UsersRound}
          label="Total accounts"
          value={formatNumber(snapshot.totalUsers)}
          caption="Learners, officers, and admins"
          accent="bg-[#000098]"
        />
        <KpiTile
          icon={GraduationCap}
          label="Active learners"
          value={formatNumber(snapshot.activeLearners)}
          caption={`${sharePercent(
            snapshot.activeLearners,
            snapshot.totalUsers
          )}% of all accounts`}
          accent="bg-emerald-500"
        />
        <KpiTile
          icon={ClipboardCheck}
          label="Active officers"
          value={formatNumber(snapshot.activeOfficers)}
          caption={`${sharePercent(
            snapshot.activeOfficers,
            snapshot.totalUsers
          )}% of all accounts`}
          accent="bg-sky-500"
        />
        <KpiTile
          icon={Award}
          label="Endorsements"
          value={formatNumber(snapshot.endorsements)}
          caption="Peer endorsements recorded"
          accent="bg-[#FFD700]"
        />
      </div>

      {/* ---------------------- activity mix + AI metrics ---------------------- */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3 lg:gap-6">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#000098]">
                <BarChart3 className="h-4 w-4" />
                Verified activity breakdown
              </h2>
              <p className="mt-0.5 text-[11px] text-slate-500">
                What sections are logging most, by verified points.
              </p>
            </div>

            <div
              role="group"
              aria-label="Chart metric"
              className="inline-flex shrink-0 rounded-xl bg-slate-100 p-1"
            >
              {(["points", "logs"] as const).map((option) => {
                const isActive = activeMetric === option;
                const isDisabled = option === "points" && !hasPoints;

                return (
                  <button
                    key={option}
                    type="button"
                    aria-pressed={isActive}
                    disabled={isDisabled}
                    onClick={() => setMetric(option)}
                    className={`min-h-8 rounded-lg px-3 text-[11px] font-extrabold transition disabled:cursor-not-allowed disabled:opacity-40 ${
                      isActive
                        ? "bg-white text-[#000098] shadow-sm"
                        : "text-slate-500 hover:text-slate-700"
                    }`}
                  >
                    {option === "points" ? "Eco-points" : "Logs"}
                  </button>
                );
              })}
            </div>
          </div>

          {activities.length === 0 ? (
            <div className="mt-6 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-12 text-center">
              <BarChart3 className="h-8 w-8 text-slate-300" />
              <p className="mt-2 text-sm font-bold text-slate-700">
                No verified activity yet
              </p>
              <p className="mt-1 max-w-xs text-xs text-slate-500">
                Once officers verify learner logs, the activity mix will appear
                here.
              </p>
            </div>
          ) : (
            <>
              <table className="sr-only">
                <caption>Verified activity breakdown</caption>
                <thead>
                  <tr>
                    <th scope="col">Activity</th>
                    <th scope="col">Verified logs</th>
                    <th scope="col">Eco-points</th>
                  </tr>
                </thead>
                <tbody>
                  {activities.map((row) => (
                    <tr key={row.key}>
                      <th scope="row">{row.label}</th>
                      <td>{row.count}</td>
                      <td>{row.points}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div
                role="img"
                aria-label={`Bar chart of ${
                  activeMetric === "points" ? "eco-points" : "verified logs"
                } by activity type`}
                className="mt-4 hidden h-64 w-full sm:block lg:h-72"
              >
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={activities}
                    margin={{ top: 8, right: 4, bottom: 0, left: -16 }}
                  >
                    <defs>
                      <linearGradient id="adminLogsFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#3B82F6" />
                        <stop offset="100%" stopColor="#000098" />
                      </linearGradient>
                      <linearGradient id="adminPointsFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#FFD700" />
                        <stop offset="100%" stopColor="#EAB308" />
                      </linearGradient>
                    </defs>

                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="#E2E8F0"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="label"
                      interval={0}
                      tickFormatter={(value) => {
                        const text = String(value ?? "");
                        return text.length > 14 ? `${text.slice(0, 13)}…` : text;
                      }}
                      tick={{ fontSize: 11, fill: "#475569" }}
                      tickLine={false}
                      axisLine={{ stroke: "#E2E8F0" }}
                    />
                    <YAxis
                      width={44}
                      allowDecimals={false}
                      tickFormatter={(value) => formatNumber(Number(value))}
                      tick={{ fontSize: 11, fill: "#94A3B8" }}
                      tickLine={false}
                      axisLine={false}
                    />
                    <Tooltip
                      cursor={{ fill: "rgba(15, 23, 42, 0.04)" }}
                      contentStyle={{
                        borderRadius: 12,
                        border: "1px solid #E2E8F0",
                        boxShadow: "0 12px 30px -12px rgba(15, 23, 42, 0.35)",
                        fontSize: 12,
                        padding: "8px 12px",
                      }}
                      labelStyle={{
                        color: "#000098",
                        fontWeight: 700,
                        marginBottom: 2,
                      }}
                      itemStyle={{ fontWeight: 600 }}
                    />
                    <Bar
                      dataKey={activeMetric === "points" ? "points" : "count"}
                      name={
                        activeMetric === "points" ? "Eco-points" : "Verified logs"
                      }
                      unit={activeMetric === "points" ? " pts" : " logs"}
                      fill={
                        activeMetric === "points"
                          ? "url(#adminPointsFill)"
                          : "url(#adminLogsFill)"
                      }
                      radius={[8, 8, 0, 0]}
                      maxBarSize={72}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <ul className="mt-4 space-y-2.5 sm:hidden">
                {activities.map((row) => {
                  const value =
                    activeMetric === "points" ? row.points : row.count;
                  const width = Math.max(
                    6,
                    Math.round((value / maxMetricValue) * 100)
                  );

                  return (
                    <li
                      key={row.key}
                      className="rounded-xl border border-slate-200 bg-white p-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs font-bold text-slate-800">
                          {row.label}
                        </span>
                        <span className="shrink-0 rounded-full bg-[#FFD700]/20 px-2 py-0.5 text-[11px] font-black text-[#000098]">
                          {formatNumber(value)}
                          {activeMetric === "points" ? " pts" : " logs"}
                        </span>
                      </div>

                      <div
                        role="progressbar"
                        aria-label={`${row.label} share`}
                        aria-valuenow={width}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100"
                      >
                        <div
                          className={`h-full rounded-full ${
                            activeMetric === "points"
                              ? "bg-[#FFD700]"
                              : "bg-linear-to-r from-[#000098] to-blue-500"
                          }`}
                          style={{ width: `${width}%` }}
                        />
                      </div>

                      <p className="mt-1.5 text-[10px] font-medium text-slate-500">
                        {activeMetric === "points"
                          ? `${formatNumber(row.count)} verified log${
                              row.count === 1 ? "" : "s"
                            }`
                          : `${formatNumber(row.points)} eco-points`}
                      </p>
                    </li>
                  );
                })}
              </ul>

              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                {chartSummary.topActivity ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800 ring-1 ring-emerald-100">
                    <TrendingUp className="h-3 w-3" />
                    Top: {chartSummary.topActivity.label}
                  </span>
                ) : null}
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-700">
                  {formatNumber(chartSummary.shownCount)} logs in view
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#FFD700]/20 px-2.5 py-1 text-[11px] font-bold text-[#000098]">
                  {formatNumber(chartSummary.shownPoints)} pts in view
                </span>
              </div>
            </>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-start gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#000098]/5 text-[#000098]">
              <BrainCircuit className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm font-extrabold text-[#000098]">
                AI pre-screening
              </h2>
              <p className="text-[11px] text-slate-500">
                Automated photo screening — advisory only.
              </p>
            </div>
          </div>

          <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50 p-4">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Logs screened
            </p>
            <p className="mt-1 flex items-baseline gap-1.5">
              <span className="text-2xl font-black text-[#000098]">
                {formatNumber(snapshot.aiEvaluated)}
              </span>
              <span className="text-xs font-semibold text-slate-500">
                of {formatNumber(snapshot.totalLogs)} logs
              </span>
            </p>

            <div
              role="progressbar"
              aria-label="Share of logs screened by AI"
              aria-valuenow={aiCoverage}
              aria-valuemin={0}
              aria-valuemax={100}
              className="mt-2 h-1.5 overflow-hidden rounded-full bg-white ring-1 ring-slate-200"
            >
              <div
                className="h-full rounded-full bg-[#000098] transition-all duration-500"
                style={{ width: `${aiCoverage}%` }}
              />
            </div>

            <p className="mt-1.5 text-[10px] font-semibold text-slate-500">
              {aiCoverage}% coverage
            </p>
          </div>

          <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
            <p className="text-[10px] font-bold uppercase tracking-wider text-amber-900">
              High-confidence overrides
            </p>
            <p className="mt-1 text-2xl font-black text-[#000098]">
              {formatNumber(snapshot.aiOverrides)}
            </p>
            <p className="mt-1 text-[11px] leading-snug text-amber-900/80">
              Officer decisions that reversed a high-confidence AI call.
            </p>
          </div>

          <p className="mt-3 flex items-start gap-1.5 text-[11px] leading-relaxed text-slate-500">
            <ShieldCheck className="mt-px h-3.5 w-3.5 shrink-0 text-emerald-600" />
            Screening never awards points. Every log still needs a human
            verification decision.
          </p>
        </section>
      </div>
    </div>
  );
}