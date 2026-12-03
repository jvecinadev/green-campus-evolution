"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertCircle,
  ArrowUpRight,
  BrainCircuit,
  CheckCircle2,
  Clock3,
  GraduationCap,
  Leaf,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  ThumbsUp,
  Users,
  XCircle,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import { apiFetch } from "@/lib/api";

type DataRecord = Record<string, unknown>;
type ChartMetric = "count" | "points";

type ActivityChartRow = {
  activity_type: string;
  count: number;
  points: number;
};

const COUNT_FIELDS = [
  "count",
  "log_count",
  "logs_count",
  "verified_log_count",
  "verified_logs_count",
  "verified_count",
  "total_verified_logs",
  "total_logs",
  "total_count",
  "activity_count",
  "logs",
  "total",
  "value",
] as const;

const POINT_FIELDS = [
  "points",
  "total_points",
  "points_awarded",
  "points_value",
  "eco_points",
  "points_total",
  "total_eco_points",
] as const;

function isRecord(value: unknown): value is DataRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asRecord(value: unknown): DataRecord | null {
  return isRecord(value) ? value : null;
}

function toFiniteNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : undefined;
  }

  return undefined;
}

function readFirstNumber(
  record: DataRecord,
  fields: readonly string[],
): number | undefined {
  for (const field of fields) {
    const value = toFiniteNumber(record[field]);
    if (value !== undefined) return value;
  }

  return undefined;
}

function readMetric(
  sources: Array<DataRecord | null>,
  fields: readonly string[],
): number {
  for (const source of sources) {
    if (!source) continue;

    const value = readFirstNumber(source, fields);
    if (value !== undefined) return Math.max(0, value);
  }

  return 0;
}

function formatNumber(value: number): string {
  return value.toLocaleString("en-PH");
}

function formatActivityLabel(value: string): string {
  return value
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
}

function getActivityLabel(record: DataRecord): string | undefined {
  const candidates = [
    record.activity_type,
    record.activity,
    record.type,
    record.name,
    record.label,
    record.category,
  ];

  for (const candidate of candidates) {
    if (typeof candidate === "string" && candidate.trim()) {
      return candidate.trim();
    }

    if (typeof candidate === "number" && Number.isFinite(candidate)) {
      return String(candidate);
    }
  }

  return undefined;
}

function normalizeActivityRow(
  value: unknown,
  fallbackLabel: string,
  index: number,
): ActivityChartRow {
  const record = asRecord(value);
  const label = record ? getActivityLabel(record) : undefined;

  const count = record
    ? readFirstNumber(record, COUNT_FIELDS) ?? 0
    : toFiniteNumber(value) ?? 0;

  const points = record ? readFirstNumber(record, POINT_FIELDS) ?? 0 : 0;

  return {
    activity_type: formatActivityLabel(
      label || fallbackLabel || `Activity ${index + 1}`,
    ),
    count: Math.max(0, count),
    points: Math.max(0, points),
  };
}

/**
 * Handles the API's keyed shape:
 * {
 *   Clean_Up: { count: 4, points: 80 },
 *   Recycling: { count: 3, points: 30 }
 * }
 *
 * Also accepts array and common envelope shapes for compatibility.
 */
function normalizeActivityBreakdown(value: unknown): ActivityChartRow[] {
  if (Array.isArray(value)) {
    return value.map((item, index) =>
      normalizeActivityRow(item, `Activity ${index + 1}`, index),
    );
  }

  if (!isRecord(value)) return [];

  const wrapperKeys = [
    "activity_breakdown",
    "items",
    "results",
    "data",
    "breakdown",
    "categories",
    "activities",
    "by_activity",
    "activity_counts",
  ] as const;

  for (const key of wrapperKeys) {
    const nested = value[key];

    if (Array.isArray(nested) || isRecord(nested)) {
      return normalizeActivityBreakdown(nested);
    }
  }

  const hasDirectMetrics =
    readFirstNumber(value, COUNT_FIELDS) !== undefined ||
    readFirstNumber(value, POINT_FIELDS) !== undefined;

  if (getActivityLabel(value) || hasDirectMetrics) {
    return [normalizeActivityRow(value, "Activity", 0)];
  }

  return Object.entries(value).map(([label, item], index) =>
    normalizeActivityRow(item, label, index),
  );
}

function resolveDashboardPayload(value: unknown): DataRecord | null {
  const root = asRecord(value);
  if (!root) return null;

  const nested = asRecord(root.data);
  if (
    nested &&
    ("totals" in nested ||
      "kpis" in nested ||
      "ai_metrics" in nested ||
      "activity_breakdown" in nested)
  ) {
    return nested;
  }

  return root;
}

function getApiErrorMessage(error: unknown): string {
  if (isRecord(error)) {
    for (const field of ["detail", "title", "message"] as const) {
      const value = error[field];

      if (typeof value === "string" && value.trim()) {
        return value;
      }
    }
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  return "Unable to load the school impact data. Please try again.";
}

export default function AdminDashboardPage() {
  const [data, setData] = useState<unknown>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [chartMetric, setChartMetric] = useState<ChartMetric>("count");

  useEffect(() => {
    let isActive = true;

    async function loadDashboard() {
      setIsLoading(true);
      setErrorMessage(null);

      try {
        const response = await apiFetch<unknown>("/admin/dashboard");

        if (isActive) {
          setData(response);
        }
      } catch (error: unknown) {
        if (isActive) {
          const message = getApiErrorMessage(error);
          setErrorMessage(message);
          toast.error(message);
        }
      } finally {
        if (isActive) {
          setIsLoading(false);
        }
      }
    }

    void loadDashboard();

    return () => {
      isActive = false;
    };
  }, [reloadKey]);

  function refreshDashboard() {
    setIsLoading(true);
    setErrorMessage(null);
    setReloadKey((current) => current + 1);
  }

  if (isLoading && data === null) {
    return (
      <main className="w-full">
        <div
          className="flex min-h-[42vh] w-full items-center justify-center"
          role="status"
          aria-live="polite"
        >
          <div className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-blue-light">
              <Loader2
                className="h-6 w-6 animate-spin text-brand-blue"
                aria-hidden="true"
              />
            </div>
            <div>
              <p className="font-bold text-brand-blue">
                Preparing the school snapshot
              </p>
              <p className="mt-1 text-sm text-slate-600">
                Loading eco-actions and review metrics…
              </p>
            </div>
          </div>
        </div>
      </main>
    );
  }

  if (!isLoading && errorMessage && data === null) {
    return (
      <main className="w-full space-y-5">
        <header>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-slate-500">
            Green Campus Evolution · School Operations
          </p>
          <h1 className="mt-1 text-2xl font-bold text-[#000098]">
            Campus Stewardship Overview
          </h1>
        </header>

        <section
          className="flex flex-col gap-4 rounded-2xl border border-rose-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between"
          role="alert"
        >
          <div className="flex items-start gap-3">
            <AlertCircle
              className="mt-0.5 h-5 w-5 shrink-0 text-rose-700"
              aria-hidden="true"
            />
            <div>
              <p className="font-bold text-slate-900">
                The school snapshot could not be loaded.
              </p>
              <p className="mt-1 text-sm text-slate-600">{errorMessage}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={refreshDashboard}
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-brand-blue px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-brand-blue-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold focus-visible:ring-offset-2"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Try again
          </button>
        </section>
      </main>
    );
  }

  const dashboard = resolveDashboardPayload(data);
  const totals = asRecord(dashboard?.totals);
  const kpis = asRecord(dashboard?.kpis);
  const aiMetrics = asRecord(dashboard?.ai_metrics);
  const metricSources = [totals, kpis, dashboard];

  const totalUsers = readMetric(metricSources, [
    "total_users",
    "users_count",
    "user_count",
  ]);
  const activeLearners = readMetric(metricSources, [
    "active_learners",
    "active_learner_count",
    "learner_count",
  ]);
  const activeOfficers = readMetric(metricSources, [
    "active_officers",
    "active_officer_count",
    "officer_count",
  ]);
  const totalLogs = readMetric(metricSources, [
    "total_logs",
    "total_log_count",
    "logs_count",
  ]);
  const verifiedLogs = readMetric(metricSources, [
    "verified_logs",
    "verified_log_count",
    "verified_logs_count",
  ]);
  const pendingLogs = readMetric(metricSources, [
    "pending_logs",
    "pending_log_count",
    "pending_count",
  ]);
  const rejectedLogs = readMetric(metricSources, [
    "rejected_logs",
    "rejected_log_count",
    "rejected_logs_count",
  ]);
  const totalSchoolPoints = readMetric(metricSources, [
    "total_school_points",
    "total_points",
    "total_eco_points",
    "eco_points",
    "points_total",
  ]);
  const totalEndorsements = readMetric(metricSources, [
    "total_endorsements",
    "endorsements_count",
    "endorsement_count",
  ]);

  const evaluatedLogs = readMetric([aiMetrics], [
    "evaluated_count",
    "evaluated_logs_count",
    "total_evaluated_logs",
  ]);
  const highConfidenceRejectedOverrides = readMetric([aiMetrics], [
    "high_confidence_rejected_overrides",
    "high_confidence_overrides",
    "high_confidence_override_count",
  ]);

  const activityChartData = normalizeActivityBreakdown(
    dashboard?.activity_breakdown,
  );

  const statusTotal = verifiedLogs + pendingLogs + rejectedLogs;
  const statusDenominator = Math.max(totalLogs, statusTotal);

  function statusWidth(value: number): string {
    if (statusDenominator <= 0) return "0%";
    return `${Math.min(100, (value / statusDenominator) * 100)}%`;
  }

  const aiCoveragePercent =
    totalLogs > 0
      ? Math.min(100, Math.round((evaluatedLogs / totalLogs) * 100))
      : 0;

  const reviewStatuses = [
    {
      label: "Verified",
      value: verifiedLogs,
      icon: CheckCircle2,
      iconClassName: "text-emerald-200",
    },
    {
      label: "Pending",
      value: pendingLogs,
      icon: Clock3,
      iconClassName: "text-brand-gold",
    },
    {
      label: "Rejected",
      value: rejectedLogs,
      icon: XCircle,
      iconClassName: "text-rose-200",
    },
  ];

  const summaryCards = [
    {
      label: "School accounts",
      value: totalUsers,
      detail: "Registered users across the school",
      icon: Users,
      iconClassName: "text-brand-blue",
    },
    {
      label: "Active learners",
      value: activeLearners,
      detail: "Learners participating in the program",
      icon: GraduationCap,
      iconClassName: "text-emerald-700",
    },
    {
      label: "Active officers",
      value: activeOfficers,
      detail: "Staff supporting activity verification",
      icon: ShieldCheck,
      iconClassName: "text-brand-blue",
    },
    {
      label: "Peer endorsements",
      value: totalEndorsements,
      detail:
        totalEndorsements === 0
          ? "No peer recognition recorded yet"
          : "Recognition shared across the school",
      icon: ThumbsUp,
      iconClassName: "text-amber-700",
    },
  ];

  const aiCoverageLabel =
    totalLogs > 0
      ? `${formatNumber(evaluatedLogs)} of ${formatNumber(totalLogs)} submitted logs`
      : `${formatNumber(evaluatedLogs)} logs evaluated`;

  return (
    <main className="w-full space-y-6 pb-8">
      <header className="flex w-full flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-slate-500">
            <span
              className="h-2 w-2 rounded-full bg-brand-gold"
              aria-hidden="true"
            />
            Green Campus Evolution · School Operations
          </p>
          <h1 className="mt-1 text-2xl font-bold leading-tight text-[#000098]">
            Campus Stewardship Overview
          </h1>
          <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-600">
            See how learner participation, verified eco-actions, and school
            points are moving the campus forward.
          </p>
        </div>

        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
          <button
            type="button"
            onClick={refreshDashboard}
            disabled={isLoading}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-wait disabled:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue focus-visible:ring-offset-2 sm:px-4 sm:text-sm"
            aria-label={isLoading ? "Refreshing school data" : "Refresh data"}
          >
            {isLoading ? (
              <Loader2
                className="h-4 w-4 animate-spin text-brand-blue"
                aria-hidden="true"
              />
            ) : (
              <RefreshCw
                className="h-4 w-4 text-brand-blue"
                aria-hidden="true"
              />
            )}
            <span>{isLoading ? "Refreshing" : "Refresh"}</span>
          </button>

          <Link
            href="/admin/users"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-brand-blue px-3 py-2.5 text-xs font-bold text-white shadow-sm transition-colors hover:bg-brand-blue-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold focus-visible:ring-offset-2 sm:px-4 sm:text-sm"
          >
            <Users
              className="h-4 w-4 shrink-0 text-brand-gold"
              aria-hidden="true"
            />
            <span>Users &amp; CSV import</span>
          </Link>
        </div>
      </header>

      {errorMessage && data !== null && (
        <div
          className="flex flex-col gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 sm:flex-row sm:items-center sm:justify-between"
          role="alert"
        >
          <div className="flex items-start gap-3">
            <AlertCircle
              className="mt-0.5 h-5 w-5 shrink-0"
              aria-hidden="true"
            />
            <p>
              <span className="font-bold">Refresh failed.</span>{" "}
              Showing the last available snapshot. {errorMessage}
            </p>
          </div>
          <button
            type="button"
            onClick={refreshDashboard}
            className="shrink-0 font-bold underline underline-offset-2 hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue"
          >
            Try again
          </button>
        </div>
      )}

      <section
        aria-labelledby="school-impact-title"
        className="relative isolate w-full overflow-hidden rounded-3xl bg-[#000098] shadow-md"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-14 -top-20 h-64 w-64 rounded-full border-[30px] border-white/5"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 right-1/4 h-52 w-52 rounded-full border-[24px] border-white/5"
        />

        <div className="relative grid gap-6 p-5 sm:p-7 xl:grid-cols-2 xl:items-center">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5">
              <Leaf
                className="h-4 w-4 text-brand-gold"
                aria-hidden="true"
              />
              <span className="text-[10px] font-bold uppercase tracking-[0.15em] text-white">
                School-wide eco impact
              </span>
            </div>

            <h2
              id="school-impact-title"
              className="mt-5 max-w-2xl text-xl font-bold leading-snug text-white sm:text-2xl"
            >
              Every verified action moves the campus forward.
            </h2>

            <div className="mt-5 flex flex-wrap items-end gap-x-3 gap-y-1">
              <Sparkles
                className="mb-2 h-6 w-6 text-brand-gold"
                aria-hidden="true"
              />
              <p className="text-5xl font-black tracking-tight text-white sm:text-6xl">
                {formatNumber(totalSchoolPoints)}
              </p>
              <p className="mb-2 text-sm font-bold text-blue-100 sm:text-base">
                school eco-points
              </p>
            </div>

            <p className="mt-2 max-w-xl text-sm leading-6 text-blue-100">
              Points earned through the school&apos;s verified environmental
              activities.
            </p>
          </div>

          <div className="rounded-2xl border border-white/20 bg-white/10 p-4 sm:p-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm font-bold text-white">
                  Activity review
                </p>
                <p className="mt-1 text-xs text-blue-100">
                  {formatNumber(totalLogs)} total submitted logs
                </p>
              </div>

              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-gold">
                <ShieldCheck
                  className="h-5 w-5 text-brand-blue"
                  aria-hidden="true"
                />
              </div>
            </div>

            <div
              role="img"
              aria-label={`${formatNumber(verifiedLogs)} verified, ${formatNumber(pendingLogs)} pending, and ${formatNumber(rejectedLogs)} rejected logs out of ${formatNumber(totalLogs)} total logs`}
              className="mt-5 flex h-3 w-full overflow-hidden rounded-full bg-white/15"
            >
              <span
                className="h-full bg-emerald-400 transition-[width]"
                style={{ width: statusWidth(verifiedLogs) }}
              />
              <span
                className="h-full bg-brand-gold transition-[width]"
                style={{ width: statusWidth(pendingLogs) }}
              />
              <span
                className="h-full bg-rose-400 transition-[width]"
                style={{ width: statusWidth(rejectedLogs) }}
              />
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2">
              {reviewStatuses.map((status) => {
                const Icon = status.icon;

                return (
                  <div key={status.label} className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <Icon
                        className={`h-3.5 w-3.5 shrink-0 ${status.iconClassName}`}
                        aria-hidden="true"
                      />
                      <span className="truncate text-[11px] font-semibold text-blue-100">
                        {status.label}
                      </span>
                    </div>
                    <p className="mt-1 text-xl font-black tabular-nums text-white">
                      {formatNumber(status.value)}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      <section
        aria-label="School participation and recognition"
        className="grid w-full grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        {summaryCards.map((card) => {
          const Icon = card.icon;

          return (
            <article
              key={card.label}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition-shadow hover:shadow-md sm:p-5"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                    {card.label}
                  </p>
                  <p className="mt-2 text-3xl font-black tabular-nums text-brand-blue">
                    {formatNumber(card.value)}
                  </p>
                </div>

                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-blue-light">
                  <Icon
                    className={`h-5 w-5 ${card.iconClassName}`}
                    aria-hidden="true"
                  />
                </div>
              </div>

              <p className="mt-3 text-xs leading-5 text-slate-600">
                {card.detail}
              </p>
            </article>
          );
        })}
      </section>

      <section className="grid w-full grid-cols-1 gap-6 lg:grid-cols-3">
        <article className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6 lg:col-span-2">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-blue-light">
                <Activity
                  className="h-5 w-5 text-brand-blue"
                  aria-hidden="true"
                />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-bold text-brand-blue">
                  Eco-actions by activity
                </h2>
                <p className="mt-1 text-xs leading-5 text-slate-500">
                  Compare verified logs with the eco-points they earned.
                </p>
              </div>
            </div>

            <div
              className="inline-flex w-full rounded-xl border border-slate-200 bg-slate-50 p-1 sm:w-auto"
              role="group"
              aria-label="Choose activity chart measure"
            >
              <button
                type="button"
                aria-pressed={chartMetric === "count"}
                onClick={() => setChartMetric("count")}
                className={`min-h-9 flex-1 rounded-lg px-3 py-2 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue sm:flex-none ${
                  chartMetric === "count"
                    ? "bg-brand-gold text-slate-950 shadow-sm"
                    : "text-slate-600 hover:bg-white"
                }`}
              >
                Verified logs
              </button>
              <button
                type="button"
                aria-pressed={chartMetric === "points"}
                onClick={() => setChartMetric("points")}
                className={`min-h-9 flex-1 rounded-lg px-3 py-2 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue sm:flex-none ${
                  chartMetric === "points"
                    ? "bg-brand-gold text-slate-950 shadow-sm"
                    : "text-slate-600 hover:bg-white"
                }`}
              >
                Eco-points
              </button>
            </div>
          </div>

          {activityChartData.length === 0 ? (
            <div className="mt-5 flex min-h-64 flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 text-center">
              <Activity
                className="mb-3 h-8 w-8 text-slate-400"
                aria-hidden="true"
              />
              <p className="text-sm font-bold text-slate-700">
                No verified activity breakdown yet
              </p>
              <p className="mt-1 max-w-sm text-xs leading-5 text-slate-500">
                Activity totals will appear here when the school has verified
                eco-action logs.
              </p>
            </div>
          ) : (
            <>
              <div
                className="mt-4 h-64 w-full sm:h-72"
                role="img"
                aria-label={`Bar chart showing ${
                  chartMetric === "count" ? "verified logs" : "eco-points"
                } for each activity`}
              >
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={activityChartData}
                    margin={{ top: 12, right: 8, left: -18, bottom: 4 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="#e2e8f0"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="activity_type"
                      tick={{ fontSize: 11, fill: "#475569" }}
                      tickLine={false}
                      axisLine={{ stroke: "#cbd5e1" }}
                      minTickGap={12}
                      interval="preserveStartEnd"
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fontSize: 11, fill: "#64748b" }}
                      tickLine={false}
                      axisLine={false}
                      width={42}
                    />
                    <Tooltip
                      cursor={{ fill: "#f1f5f9" }}
                      contentStyle={{
                        border: "1px solid #e2e8f0",
                        borderRadius: "12px",
                        boxShadow: "0 8px 24px rgba(15, 23, 42, 0.08)",
                        fontSize: "12px",
                      }}
                      labelFormatter={(label) =>
                        formatActivityLabel(String(label))
                      }
                      formatter={(value) => [
                        formatNumber(Number(value ?? 0)),
                        chartMetric === "count"
                          ? "Verified logs"
                          : "Eco-points",
                      ]}
                    />
                    <Bar
                      dataKey={chartMetric}
                      name={
                        chartMetric === "count"
                          ? "Verified logs"
                          : "Eco-points"
                      }
                      fill={chartMetric === "count" ? "#000098" : "#B48A00"}
                      radius={[7, 7, 0, 0]}
                      maxBarSize={64}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="mt-2 overflow-hidden rounded-xl border border-slate-200">
                <div className="grid grid-cols-[minmax(0,1fr)_4rem_4rem] items-center gap-2 bg-slate-50 px-3 py-2 text-[10px] font-bold uppercase tracking-wide text-slate-500 sm:grid-cols-[minmax(0,1fr)_5.5rem_5.5rem] sm:px-4">
                  <span>Activity</span>
                  <span className="text-right">Logs</span>
                  <span className="text-right">Points</span>
                </div>

                <div className="divide-y divide-slate-100">
                  {activityChartData.map((activity, index) => (
                    <div
                      key={`${activity.activity_type}-${index}`}
                      className="grid grid-cols-[minmax(0,1fr)_4rem_4rem] items-center gap-2 px-3 py-3 text-sm sm:grid-cols-[minmax(0,1fr)_5.5rem_5.5rem] sm:px-4"
                    >
                      <span className="min-w-0 break-words font-semibold text-slate-800">
                        {activity.activity_type}
                      </span>
                      <span className="text-right font-semibold tabular-nums text-slate-700">
                        {formatNumber(activity.count)}
                      </span>
                      <span className="text-right font-bold tabular-nums text-brand-blue">
                        {formatNumber(activity.points)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </article>

        <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-blue-light">
              <BrainCircuit
                className="h-5 w-5 text-brand-blue"
                aria-hidden="true"
              />
            </div>
            <div>
              <h2 className="text-base font-bold text-brand-blue">
                AI screening pulse
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                School-wide review signals
              </p>
            </div>
          </div>

          <div className="mt-5 rounded-2xl bg-brand-blue p-4 text-white">
            <div className="flex items-end justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-blue-100">
                  AI-evaluated logs
                </p>
                <p className="mt-1 text-4xl font-black tabular-nums">
                  {formatNumber(evaluatedLogs)}
                </p>
              </div>
              <BrainCircuit
                className="mb-1 h-7 w-7 text-brand-gold"
                aria-hidden="true"
              />
            </div>

            <div
              className="mt-4 h-2 overflow-hidden rounded-full bg-white/20"
              role="progressbar"
              aria-label="AI screening coverage"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={aiCoveragePercent}
              aria-valuetext={`${aiCoverageLabel} evaluated`}
            >
              <div
                className="h-full rounded-full bg-brand-gold transition-[width]"
                style={{ width: `${aiCoveragePercent}%` }}
              />
            </div>

            <p className="mt-2 text-[11px] text-blue-100">
              {aiCoverageLabel}
            </p>
          </div>

          <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-wide text-slate-600">
                  High-confidence rejected overrides
                </p>
                <p className="mt-1 text-xs leading-5 text-slate-500">
                  AI screening audit metric for this school snapshot.
                </p>
              </div>
              <p className="shrink-0 text-2xl font-black tabular-nums text-brand-blue">
                {formatNumber(highConfidenceRejectedOverrides)}
              </p>
            </div>
          </div>

          <Link
            href="/admin/reports"
            className="mt-5 inline-flex min-h-10 items-center gap-2 text-sm font-bold text-brand-blue transition-colors hover:text-brand-blue-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue focus-visible:ring-offset-2"
          >
            Explore school reports
            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </article>
      </section>
    </main>
  );
}