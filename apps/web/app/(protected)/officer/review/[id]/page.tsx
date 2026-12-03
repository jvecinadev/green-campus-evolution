"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Copy,
  Expand,
  FileText,
  Flower2,
  ImageOff,
  Loader2,
  Recycle,
  RotateCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  User,
  Users,
  X,
  XCircle,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api";
import {
  ACTIVITY_LABELS,
  ACTIVITY_POINTS,
  ActivityType,
  REJECTION_REASONS,
  getAIConfidenceBand,
} from "@/lib/constants";
import { EcoLog, SignedPhotoResponse } from "@/types/api";

const ACTIVITY_META: Record<
  ActivityType,
  {
    icon: React.ElementType;
    badgeBg: string;
    badgeText: string;
    badgeBorder: string;
  }
> = {
  Segregation: {
    icon: Trash2,
    badgeBg: "bg-sky-50",
    badgeText: "text-sky-700",
    badgeBorder: "border-sky-200",
  },
  Recycling: {
    icon: Recycle,
    badgeBg: "bg-teal-50",
    badgeText: "text-teal-700",
    badgeBorder: "border-teal-200",
  },
  Gardening: {
    icon: Flower2,
    badgeBg: "bg-emerald-50",
    badgeText: "text-emerald-700",
    badgeBorder: "border-emerald-200",
  },
  Clean_Up: {
    icon: Sparkles,
    badgeBg: "bg-indigo-50",
    badgeText: "text-indigo-700",
    badgeBorder: "border-indigo-200",
  },
};

function resolveLogId(log: EcoLog): number {
  return log.log_id ?? log.id;
}

function resolvePoints(log: EcoLog): number {
  const activityKey = (log.activity_type as ActivityType) || "Segregation";
  return (
    log.points_value ??
    log.points_awarded ??
    log.points ??
    ACTIVITY_POINTS[activityKey] ??
    5
  );
}

function resolveAiScore(log: EcoLog): number | null {
  if (typeof log.ai_confidence_score === "number") {
    return log.ai_confidence_score;
  }
  if (typeof log.ai_score === "number") {
    return log.ai_score;
  }
  return null;
}

function formatManilaDateTime(isoString?: string | null): string {
  if (!isoString) return "—";
  try {
    const date = new Date(isoString);
    return new Intl.DateTimeFormat("en-PH", {
      timeZone: "Asia/Manila",
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(date);
  } catch {
    return isoString;
  }
}

export default function OfficerReviewDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const logIdParam = params?.id;

  const [log, setLog] = useState<EcoLog | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [photoLoading, setPhotoLoading] = useState<boolean>(true);

  // Image Inspector Controls
  const [zoom, setZoom] = useState<number>(1);
  const [rotation, setRotation] = useState<number>(0);
  const [lightboxOpen, setLightboxOpen] = useState<boolean>(false);

  // Action & Modal States
  const [isApproving, setIsApproving] = useState<boolean>(false);
  const [rejectModalOpen, setRejectModalOpen] = useState<boolean>(false);
  const [selectedReason, setSelectedReason] = useState<string>(
    REJECTION_REASONS[0]
  );
  const [rejectionNote, setRejectionNote] = useState<string>("");
  const [isRejecting, setIsRejecting] = useState<boolean>(false);

  const loadLogAndPhoto = useCallback(async () => {
    if (!logIdParam || logIdParam === "undefined") {
      toast.error("Invalid submission ID.");
      router.replace("/officer/queue");
      return;
    }

    setLoading(true);
    setPhotoLoading(true);

    try {
      const logData = await apiFetch<EcoLog>(`/logs/${logIdParam}`);
      setLog(logData);

      try {
        const photoRes = await apiFetch<SignedPhotoResponse>(
          `/logs/${logIdParam}/photo`
        );
        const resolvedUrl =
          photoRes?.url ||
          photoRes?.signed_url ||
          photoRes?.photo_url ||
          logData?.photo_url ||
          logData?.thumbnail_url ||
          null;
        setPhotoUrl(resolvedUrl);
      } catch {
        setPhotoUrl(logData?.photo_url || logData?.thumbnail_url || null);
      } finally {
        setPhotoLoading(false);
      }
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.detail
          : "Unable to load eco-log submission.";
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, [logIdParam, router]);

  useEffect(() => {
    loadLogAndPhoto();
  }, [loadLogAndPhoto]);

  const handleApprove = async () => {
    if (!log || isApproving || isRejecting) return;
    const targetId = resolveLogId(log);
    setIsApproving(true);

    try {
      await apiFetch(`/verification/logs/${targetId}/approve`, {
        method: "POST",
      });
      toast.success(
        `Log #${targetId} approved! +${resolvePoints(log)} Eco-Points awarded.`
      );
      router.push("/officer/queue");
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        toast.warning(
          err.detail ||
            "This submission was already reviewed by another officer."
        );
        await loadLogAndPhoto();
      } else {
        const message =
          err instanceof ApiError
            ? err.detail
            : "Failed to approve submission.";
        toast.error(message);
      }
    } finally {
      setIsApproving(false);
    }
  };

  const handleConfirmReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!log || isRejecting || isApproving) return;

    const trimmedNote = rejectionNote.trim();
    const combinedReason = trimmedNote
      ? `${selectedReason} — ${trimmedNote}`
      : selectedReason;

    const targetId = resolveLogId(log);
    setIsRejecting(true);

    try {
      await apiFetch(`/verification/logs/${targetId}/reject`, {
        method: "POST",
        body: JSON.stringify({
          reason: selectedReason,
          rejection_reason: combinedReason.slice(0, 255),
          note: trimmedNote ? trimmedNote.slice(0, 255) : undefined,
        }),
      });
      toast.success(`Log #${targetId} has been rejected.`);
      setRejectModalOpen(false);
      router.push("/officer/queue");
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        toast.warning(
          err.detail ||
            "This submission was already reviewed by another officer."
        );
        setRejectModalOpen(false);
        await loadLogAndPhoto();
      } else {
        const message =
          err instanceof ApiError
            ? err.detail
            : "Failed to reject submission.";
        toast.error(message);
      }
    } finally {
      setIsRejecting(false);
    }
  };

  if (loading) {
    return (
      <div className="w-full space-y-6">
        <div className="h-10 w-48 animate-pulse rounded-xl bg-slate-200" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="h-115 animate-pulse rounded-xl border border-slate-200 bg-white lg:col-span-7" />
          <div className="h-115 animate-pulse rounded-xl border border-slate-200 bg-white lg:col-span-5" />
        </div>
      </div>
    );
  }

  if (!log) {
    return (
      <div className="w-full rounded-xl border border-slate-200 bg-white p-10 text-center shadow-sm">
        <ShieldAlert className="mx-auto h-12 w-12 text-rose-500" />
        <h1 className="mt-3 text-xl font-bold text-[#000098]">
          Submission Not Found
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          This eco-action log may have been removed or you do not have access to
          review it.
        </p>
        <Link
          href="/officer/queue"
          className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#000098] px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-blue-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Return to Verification Queue
        </Link>
      </div>
    );
  }

  const resolvedId = resolveLogId(log);
  const activityKey = (log.activity_type as ActivityType) || "Segregation";
  const activityMeta = ACTIVITY_META[activityKey] || ACTIVITY_META.Segregation;
  const ActivityIcon = activityMeta.icon;
  const pointsValue = resolvePoints(log);
  const aiScore = resolveAiScore(log);
  const aiBandInfo = getAIConfidenceBand(aiScore);
  const isDuplicate = Boolean(log.is_duplicate_flag || log.is_duplicate);
  const isPending = log.status === "PENDING";

  const learnerDisplay =
    log.learner_name ||
    log.learner_full_name ||
    log.learner_username ||
    `Learner #${log.learner_id}`;

  return (
    <div className="w-full space-y-6 pb-8">
      {/* Top Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            href="/officer/queue"
            className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500 transition hover:text-[#000098]"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Verification Queue
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold text-[#000098]">
              Review Submission #{resolvedId}
            </h1>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold tracking-wider uppercase ${
                log.status === "VERIFIED"
                  ? " border border-emerald-200 bg-emerald-50 text-emerald-700"
                  : log.status === "REJECTED"
                  ? "border border-rose-200 bg-rose-50 text-rose-700"
                  : "border border-amber-200 bg-amber-50 text-amber-800"
              }`}
            >
              {log.status === "VERIFIED" && (
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              )}
              {log.status === "REJECTED" && (
                <XCircle className="h-3.5 w-3.5 text-rose-600" />
              )}
              {log.status === "PENDING" && (
                <Clock className="h-3.5 w-3.5 text-amber-600" />
              )}
              {log.status}
            </span>
          </div>
        </div>

        {/* Points Pill */}
        <div className="inline-flex items-center gap-2 self-start rounded-xl border border-amber-300 bg-[#FFD700] px-4 py-2 text-slate-900 shadow-xs sm:self-auto">
          <Sparkles className="h-4 w-4 text-[#000098]" />
          <span className="text-xs font-bold uppercase tracking-wider text-slate-800">
            Reward Value:
          </span>
          <span className="text-base font-extrabold text-[#000098]">
            +{pointsValue} pts
          </span>
        </div>
      </div>

      {/* Prominent Alert Banners for Duplicate or Low AI Confidence */}
      {(isDuplicate || aiBandInfo.band === "LOW") && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {isDuplicate && (
            <div className="flex items-start gap-3 rounded-xl border border-rose-300 bg-rose-50 p-4 text-rose-900 shadow-xs">
              <Copy className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
              <div className="text-xs sm:text-sm">
                <p className="font-bold text-rose-800">
                  Duplicate Photograph Flagged
                </p>
                <p className="mt-0.5 text-rose-700">
                  Perceptual hash screening detected a potential match
                  {log.duplicate_of_log_id
                    ? ` with Log #${log.duplicate_of_log_id}`
                    : " with an earlier submission"}
                  . Verify carefully before approving.
                </p>
              </div>
            </div>
          )}

          {aiBandInfo.band === "LOW" && (
            <div className="flex items-start gap-3 rounded-xl border border-rose-300 bg-rose-50 p-4 text-rose-900 shadow-xs">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
              <div className="text-xs sm:text-sm">
                <p className="font-bold text-rose-800">
                  Low AI Confidence Score ({aiBandInfo.percentage})
                </p>
                <p className="mt-0.5 text-rose-700">
                  Automated screening scored below 40%. Inspect the photograph
                  closely to confirm it matches{" "}
                  <strong>{ACTIVITY_LABELS[activityKey]}</strong>.
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Side-by-Side 12-Column Workspace */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* LEFT COLUMN (7 cols): Photo Evidence Inspector */}
        <div className="flex flex-col rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-7">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#000098]/10 text-[#000098]">
                <Sparkles className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-sm font-bold text-[#000098]">
                  Photograph Evidence
                </h2>
                <p className="text-xs text-slate-500">
                  Inspect clarity, authenticity, and activity alignment
                </p>
              </div>
            </div>

            {/* Image Controls */}
            {photoUrl && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setZoom((z) => Math.max(1, Number((z - 0.25).toFixed(2))))
                  }
                  disabled={zoom <= 1}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 transition hover:bg-slate-100 disabled:opacity-40"
                  title="Zoom Out"
                >
                  <ZoomOut className="h-4 w-4" />
                </button>
                <span className="min-w-12 text-center text-xs font-bold text-slate-700">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setZoom((z) => Math.min(2.5, Number((z + 0.25).toFixed(2))))
                  }
                  disabled={zoom >= 2.5}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 transition hover:bg-slate-100 disabled:opacity-40"
                  title="Zoom In"
                >
                  <ZoomIn className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setRotation((r) => (r + 90) % 360)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 transition hover:bg-slate-100"
                  title="Rotate 90°"
                >
                  <RotateCw className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setLightboxOpen(true)}
                  className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#000098] px-2.5 text-xs font-bold text-white transition hover:bg-blue-900"
                  title="Full Screen"
                >
                  <Expand className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Expand</span>
                </button>
              </div>
            )}
          </div>

          {/* Photo Viewport */}
          <div className="relative flex min-h-85 flex-1 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-900 sm:min-h-110">
            {photoLoading ? (
              <div className="flex flex-col items-center gap-2 text-slate-300">
                <Loader2 className="h-8 w-8 animate-spin text-[#FFD700]" />
                <span className="text-xs font-medium">
                  Fetching signed evidence photo...
                </span>
              </div>
            ) : photoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={photoUrl}
                alt={`Evidence for Log #${resolvedId}`}
                style={{
                  transform: `scale(${zoom}) rotate(${rotation}deg)`,
                }}
                className="max-h-120 w-auto max-w-full object-contain transition-transform duration-200"
              />
            ) : (
              <div className="flex flex-col items-center gap-2 p-6 text-center text-slate-400">
                <ImageOff className="h-10 w-10 text-slate-500" />
                <p className="text-sm font-semibold text-slate-300">
                  Photograph Unavailable
                </p>
                <p className="max-w-xs text-xs text-slate-400">
                  The signed photo URL could not be retrieved for this log.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN (5 cols): Submission Details, AI Band & Officer Decision */}
        <div className="flex flex-col gap-5 lg:col-span-5">
          {/* AI Screening Card */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                AI Screening Assessment
              </span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                  aiBandInfo.band === "HIGH"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                    : aiBandInfo.band === "MEDIUM"
                    ? "border-amber-200 bg-amber-50 text-amber-800"
                    : aiBandInfo.band === "LOW"
                    ? "border-rose-200 bg-rose-50 text-rose-700"
                    : "border-slate-200 bg-slate-100 text-slate-600"
                }`}
              >
                {aiBandInfo.band === "HIGH" && (
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                )}
                {aiBandInfo.band === "MEDIUM" && (
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                )}
                {aiBandInfo.band === "LOW" && (
                  <ShieldAlert className="h-3.5 w-3.5 text-rose-600" />
                )}
                {aiBandInfo.label}
              </span>
            </div>

            <div className="mt-3 flex items-baseline justify-between">
              <span className="text-2xl font-extrabold text-[#000098]">
                {aiScore !== null
                  ? aiBandInfo.percentage
                  : "AI screening unavailable"}
              </span>
              {aiScore !== null && (
                <span className="text-xs font-medium text-slate-500">
                  Raw score: {aiScore.toFixed(3)}
                </span>
              )}
            </div>

            {aiScore !== null && (
              <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full rounded-full transition-all ${
                    aiBandInfo.band === "HIGH"
                      ? "bg-ai-high"
                      : aiBandInfo.band === "MEDIUM"
                      ? "bg-ai-medium"
                      : "bg-ai-low"
                  }`}
                  style={{
                    width: `${Math.min(
                      100,
                      Math.max(4, Math.round(aiScore * 100))
                    )}%`,
                  }}
                />
              </div>
            )}
          </div>

          {/* Metadata Card */}
          <div className="flex-1 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="border-b border-slate-100 pb-3 text-sm font-bold text-[#000098]">
              Submission Details
            </h2>

            <dl className="mt-4 space-y-3.5 text-sm">
              <div className="flex items-center justify-between gap-2">
                <dt className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                  <User className="h-4 w-4 text-slate-400" />
                  Learner
                </dt>
                <dd className="font-bold text-slate-900">{learnerDisplay}</dd>
              </div>

              <div className="flex items-center justify-between gap-2">
                <dt className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                  <Users className="h-4 w-4 text-slate-400" />
                  Section
                </dt>
                <dd className="font-semibold text-slate-800">
                  {log.section_name || `Section #${log.section_id}`}
                </dd>
              </div>

              <div className="flex items-center justify-between gap-2">
                <dt className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                  <ActivityIcon className="h-4 w-4 text-slate-400" />
                  Activity Type
                </dt>
                <dd>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-xs font-bold ${activityMeta.badgeBg} ${activityMeta.badgeText} ${activityMeta.badgeBorder}`}
                  >
                    <ActivityIcon className="h-3.5 w-3.5" />
                    {ACTIVITY_LABELS[activityKey]}
                  </span>
                </dd>
              </div>

              <div className="flex items-center justify-between gap-2">
                <dt className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                  <Calendar className="h-4 w-4 text-slate-400" />
                  Activity Date
                </dt>
                <dd className="font-semibold text-slate-800">
                  {log.activity_date}
                </dd>
              </div>

              <div className="flex items-center justify-between gap-2">
                <dt className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                  <Clock className="h-4 w-4 text-slate-400" />
                  Submitted At
                </dt>
                <dd className="text-xs font-medium text-slate-600">
                  {formatManilaDateTime(log.submitted_at || log.created_at)}
                </dd>
              </div>

              <div className="pt-2">
                <dt className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                  <FileText className="h-4 w-4 text-slate-400" />
                  Learner Reflection / Description
                </dt>
                <dd className="mt-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm leading-relaxed text-slate-700">
                  {log.description ? (
                    log.description
                  ) : (
                    <span className="italic text-slate-400">
                      No description provided by learner.
                    </span>
                  )}
                </dd>
              </div>
            </dl>

            {/* Previous Review Info if already verified/rejected */}
            {!isPending && (
              <div
                className={`mt-5 rounded-xl border p-4 ${
                  log.status === "VERIFIED"
                    ? "border-emerald-200 bg-emerald-50/70 text-emerald-900"
                    : "border-rose-200 bg-rose-50/70 text-rose-900"
                }`}
              >
                <p className="text-xs font-bold uppercase tracking-wider">
                  {log.status === "VERIFIED"
                    ? "Verified Submission"
                    : "Rejected Submission"}
                </p>
                {log.rejection_reason && (
                  <p className="mt-1 text-sm font-semibold">
                    Reason: {log.rejection_reason}
                  </p>
                )}
                {log.rejection_note && (
                  <p className="mt-0.5 text-xs">Note: {log.rejection_note}</p>
                )}
                {log.reviewed_at && (
                  <p className="mt-1 text-xs opacity-80">
                    Reviewed on {formatManilaDateTime(log.reviewed_at)}
                    {log.reviewed_by_name ? ` by ${log.reviewed_by_name}` : ""}
                  </p>
                )}
              </div>
            )}

            {/* Officer Decision Buttons */}
            {isPending && (
              <div className="mt-6 flex flex-col gap-3 border-t border-slate-100 pt-5 sm:flex-row">
                <button
                  type="button"
                  onClick={handleApprove}
                  disabled={isApproving || isRejecting}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#000098] px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-blue-900 disabled:opacity-50"
                >
                  {isApproving ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4 text-[#FFD700]" />
                  )}
                  Approve (+{pointsValue} pts)
                </button>

                <button
                  type="button"
                  onClick={() => setRejectModalOpen(true)}
                  disabled={isApproving || isRejecting}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border-2 border-rose-600 bg-white px-5 py-3 text-sm font-bold text-rose-600 transition hover:bg-rose-50 disabled:opacity-50"
                >
                  <XCircle className="h-4 w-4" />
                  Reject
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Fullscreen Lightbox Modal */}
      {lightboxOpen && photoUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-4"
          onClick={() => setLightboxOpen(false)}
        >
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            className="fixed top-5 right-5 inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20"
            aria-label="Close full screen preview"
          >
            <X className="h-5 w-5" />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={photoUrl}
            alt={`Full size evidence for Log #${resolvedId}`}
            className="max-h-[90vh] max-w-[92vw] rounded-lg object-contain shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}

      {/* Reject Reason Modal */}
      {rejectModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
                  <XCircle className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="text-lg font-bold text-[#000098]">
                    Reject Submission #{resolvedId}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Select a clear reason so the learner can improve next time.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRejectModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmReject} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                  Preset Rejection Reason
                </label>
                <select
                  value={selectedReason}
                  onChange={(e) => setSelectedReason(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:border-[#000098] focus:outline-none"
                >
                  {REJECTION_REASONS.map((reason) => (
                    <option key={reason} value={reason}>
                      {reason}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                    Additional Officer Note (Optional)
                  </label>
                  <span className="text-xs text-slate-400">
                    {rejectionNote.length}/255
                  </span>
                </div>
                <textarea
                  rows={3}
                  maxLength={255}
                  value={rejectionNote}
                  onChange={(e) => setRejectionNote(e.target.value)}
                  placeholder="Provide constructive feedback for the learner..."
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white p-3 text-sm text-slate-900 focus:border-[#000098] focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setRejectModalOpen(false)}
                  disabled={isRejecting}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isRejecting}
                  className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-rose-700 disabled:opacity-50"
                >
                  {isRejecting && <Loader2 className="h-4 w-4 animate-spin" />}
                  Confirm Rejection
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}