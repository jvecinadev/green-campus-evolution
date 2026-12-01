"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertOctagon,
  CheckCircle2,
  Copy,
  Eye,
  Filter,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import {
  ACTIVITY_LABELS,
  ACTIVITY_TYPES,
  getAIConfidenceBand,
} from "@/lib/constants";
import { apiFetch, ApiError } from "@/lib/api";
import {
  BulkApproveResponse,
  EcoLog,
  PaginatedLogsResponse,
} from "@/types/api";
import { toast } from "sonner";
import { formatDistanceToNow } from "date-fns";

export default function OfficerVerificationQueuePage() {
  const [logs, setLogs] = useState<EcoLog[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const [sectionId, setSectionId] = useState<string>("");
  const [activityType, setActivityType] = useState<string>("");
  const [aiBand, setAiBand] = useState<string>("");
  const [dateFrom, setDateFrom] = useState<string>("");

  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [confirmDialogOpen, setConfirmDialogOpen] = useState<boolean>(false);
  const [isBulkApproving, setIsBulkApproving] = useState<boolean>(false);

  const isEligibleForBulkApprove = useCallback((log: EcoLog): boolean => {
    const isLowAi =
      log.ai_band === "LOW" ||
      (log.ai_score !== null &&
        log.ai_score !== undefined &&
        log.ai_score < 0.4);
    const isDuplicate = Boolean(
      log.is_duplicate_flag || log.duplicate_of_log_id
    );
    return !isLowAi && !isDuplicate;
  }, []);

  const fetchQueue = useCallback(async () => {
    try {
      setIsLoading(true);
      const data = await apiFetch<PaginatedLogsResponse | EcoLog[]>(
        "/verification/queue",
        {
          params: {
            section_id: sectionId || undefined,
            activity_type: activityType || undefined,
            ai_band: aiBand || undefined,
            date_from: dateFrom || undefined,
            status: "PENDING",
            limit: 50,
            offset: 0,
          },
        }
      );

      const items = Array.isArray(data) ? data : data.items ?? [];
      setLogs(items);
      setSelectedIds([]);
    } catch (err) {
      if (err instanceof ApiError) {
        toast.error(err.detail);
      }
    } finally {
      setIsLoading(false);
    }
  }, [sectionId, activityType, aiBand, dateFrom]);

  useEffect(() => {
    fetchQueue();
  }, [fetchQueue]);

  const eligibleLogs = useMemo(
    () => logs.filter(isEligibleForBulkApprove),
    [logs, isEligibleForBulkApprove]
  );

  const handleToggleRow = (log: EcoLog) => {
    if (!isEligibleForBulkApprove(log)) return;
    setSelectedIds((prev) =>
      prev.includes(log.id)
        ? prev.filter((id) => id !== log.id)
        : [...prev, log.id]
    );
  };

  const handleToggleSelectAllEligible = () => {
    if (selectedIds.length === eligibleLogs.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(eligibleLogs.map((l) => l.id));
    }
  };

  const handleBulkApproveConfirm = async () => {
    if (selectedIds.length === 0) return;
    setIsBulkApproving(true);

    try {
      const result = await apiFetch<BulkApproveResponse>(
        "/verification/bulk-approve",
        {
          method: "POST",
          body: { log_ids: selectedIds },
        }
      );

      const approvedCount = result.approved_ids?.length ?? 0;
      const failedCount = result.failed?.length ?? 0;

      if (approvedCount > 0 && failedCount === 0) {
        toast.success(`Successfully approved ${approvedCount} eco-logs!`);
      } else if (approvedCount > 0 && failedCount > 0) {
        toast.warning(
          `Approved ${approvedCount} logs, but ${failedCount} could not be approved (${result.failed
            .map((f) => `#${f.log_id}: ${f.reason}`)
            .join(", ")}).`
        );
      } else if (failedCount > 0) {
        toast.error(
          `Bulk approval failed for all ${failedCount} selected logs.`
        );
      }

      setConfirmDialogOpen(false);
      await fetchQueue();
    } catch (err) {
      if (err instanceof ApiError) {
        toast.error(err.detail);
      }
    } finally {
      setIsBulkApproving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-brand-blue">
            Verification Queue
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Review learner eco-logs. Logs with{" "}
            <span className="font-semibold text-red-700">
              LOW AI confidence (&lt;40%)
            </span>{" "}
            or{" "}
            <span className="font-semibold text-red-700">Duplicate flags</span>{" "}
            require individual inspection.
          </p>
        </div>

        <button
          type="button"
          disabled={selectedIds.length === 0}
          onClick={() => setConfirmDialogOpen(true)}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand-blue px-5 py-2.5 text-sm font-bold text-white shadow-md transition hover:bg-brand-blue-hover focus:outline-none focus:ring-2 focus:ring-brand-gold disabled:cursor-not-allowed disabled:opacity-50"
        >
          <ShieldCheck className="h-4 w-4 text-brand-gold" />
          Bulk Approve ({selectedIds.length})
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:grid-cols-4">
        <div>
          <label className="block text-xs font-bold text-slate-700">
            Activity Type
          </label>
          <select
            value={activityType}
            onChange={(e) => setActivityType(e.target.value)}
            className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-900"
          >
            <option value="">All Activities</option>
            {ACTIVITY_TYPES.map((type) => (
              <option key={type} value={type}>
                {ACTIVITY_LABELS[type]}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700">
            AI Confidence Band
          </label>
          <select
            value={aiBand}
            onChange={(e) => setAiBand(e.target.value)}
            className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-900"
          >
            <option value="">All Bands</option>
            <option value="HIGH">HIGH (≥ 75%)</option>
            <option value="MEDIUM">MEDIUM (40% – 74.9%)</option>
            <option value="LOW">LOW (&lt; 40%)</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700">
            From Date
          </label>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
          />
        </div>

        <div className="flex items-end">
          <button
            type="button"
            onClick={() => {
              setSectionId("");
              setActivityType("");
              setAiBand("");
              setDateFrom("");
            }}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            <Filter className="h-3.5 w-3.5" />
            Reset Filters
          </button>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-brand-blue text-xs font-bold uppercase tracking-wider text-white">
              <tr>
                <th scope="col" className="px-4 py-3.5">
                  <input
                    type="checkbox"
                    aria-label="Select all eligible logs for bulk approval"
                    checked={
                      eligibleLogs.length > 0 &&
                      selectedIds.length === eligibleLogs.length
                    }
                    onChange={handleToggleSelectAllEligible}
                    className="h-4 w-4 rounded border-white/40 text-brand-gold focus:ring-brand-gold"
                  />
                </th>
                <th scope="col" className="px-4 py-3.5">
                  Learner &amp; Section
                </th>
                <th scope="col" className="px-4 py-3.5">
                  Activity &amp; Points
                </th>
                <th scope="col" className="px-4 py-3.5">
                  Elapsed
                </th>
                <th scope="col" className="px-4 py-3.5">
                  AI Confidence
                </th>
                <th scope="col" className="px-4 py-3.5">
                  Flags
                </th>
                <th scope="col" className="px-4 py-3.5 text-right">
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 bg-white">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-500">
                    <Loader2 className="mx-auto h-6 w-6 animate-spin text-brand-blue" />
                    <p className="mt-2 text-xs font-medium">
                      Loading verification queue...
                    </p>
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-500">
                    <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-500" />
                    <p className="mt-2 font-semibold text-slate-800">
                      All caught up! No pending eco-logs match your filters.
                    </p>
                  </td>
                </tr>
              ) : (
                logs.map((log) => {
                  const aiInfo = getAIConfidenceBand(log.ai_score);
                  const eligible = isEligibleForBulkApprove(log);
                  const isDuplicate = Boolean(
                    log.is_duplicate_flag || log.duplicate_of_log_id
                  );

                  return (
                    <tr
                      key={log.id}
                      className={`transition ${
                        !eligible
                          ? "bg-red-50/40 hover:bg-red-50/70"
                          : "hover:bg-slate-50"
                      }`}
                    >
                      <td className="px-4 py-3.5">
                        <input
                          type="checkbox"
                          disabled={!eligible}
                          checked={selectedIds.includes(log.id)}
                          onChange={() => handleToggleRow(log)}
                          aria-label={`Select log #${log.id} by ${
                            log.learner_name || "Learner"
                          }`}
                          title={
                            !eligible
                              ? "Excluded from bulk approve due to LOW AI confidence or Duplicate flag"
                              : "Select for bulk approve"
                          }
                          className="h-4 w-4 rounded border-slate-300 text-brand-blue focus:ring-brand-blue disabled:cursor-not-allowed disabled:opacity-35"
                        />
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-bold text-slate-900">
                          {log.learner_name || `Learner #${log.learner_id}`}
                        </p>
                        <p className="text-xs text-slate-500">
                          {log.section_name || `Section #${log.section_id}`}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="font-semibold text-slate-800">
                          {ACTIVITY_LABELS[log.activity_type] ??
                            log.activity_type}
                        </span>
                        <span className="ml-2 inline-flex items-center rounded-full bg-brand-gold px-2 py-0.5 text-xs font-extrabold text-brand-gold-foreground">
                          +{log.points} pts
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600">
                        {formatDistanceToNow(new Date(log.created_at), {
                          addSuffix: true,
                        })}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs ${aiInfo.badgeClass}`}
                        >
                          {aiInfo.band === "LOW" && (
                            <AlertOctagon className="h-3.5 w-3.5 text-red-700" />
                          )}
                          {aiInfo.label}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        {isDuplicate ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-red-500 bg-red-100 px-2.5 py-0.5 text-xs font-extrabold text-red-900">
                            <Copy className="h-3 w-3" />
                            DUPLICATE PHOTO
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <Link
                          href={`/officer/review/${log.id}`}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-brand-blue px-3 py-1.5 text-xs font-bold text-white shadow-2xs transition hover:bg-brand-blue-hover"
                        >
                          <Eye className="h-3.5 w-3.5 text-brand-gold" />
                          Inspect
                        </Link>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {confirmDialogOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="bulk-approve-title"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <h2
              id="bulk-approve-title"
              className="text-lg font-extrabold text-brand-blue"
            >
              Confirm Bulk Approval
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              You are about to approve{" "}
              <span className="font-bold text-slate-900">
                {selectedIds.length} eco-log(s)
              </span>{" "}
              and award Eco-Points to their respective learners and sections.
            </p>
            <p className="mt-2 rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-900">
              All selected logs passed MEDIUM/HIGH AI confidence checks and have
              zero duplicate photo flags.
            </p>

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                disabled={isBulkApproving}
                onClick={() => setConfirmDialogOpen(false)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isBulkApproving}
                onClick={handleBulkApproveConfirm}
                className="inline-flex items-center gap-2 rounded-xl bg-brand-blue px-4 py-2 text-xs font-bold text-white shadow hover:bg-brand-blue-hover disabled:opacity-50"
              >
                {isBulkApproving ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Approving...
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-4 w-4 text-brand-gold" />
                    Approve {selectedIds.length} Logs
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}