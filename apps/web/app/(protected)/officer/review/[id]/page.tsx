"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Bot,
  Calendar,
  CheckCircle2,
  Clock,
  Copy,
  FileText,
  Loader2,
  Maximize2,
  RotateCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  User,
  Users,
  X,
  XCircle,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  ACTIVITY_LABELS,
  ACTIVITY_POINTS,
  ActivityType,
  getAIConfidenceBand,
  REJECTION_REASONS,
} from "@/lib/constants";
import { apiFetch, ApiError } from "@/lib/api";
import { EcoLog } from "@/types/api";
import { toast } from "sonner";

type DetailedEcoLog = EcoLog & {
  log_id?: number;
  points_value?: number;
  points_awarded?: number;
  full_name?: string;
  duplicate_of_log_id?: number | null;
  ai_label?: string | null;
  reviewed_by_name?: string | null;
};

export default function OfficerSingleLogReviewPage() {
  const params = useParams();
  const router = useRouter();
  const rawId = Array.isArray(params?.id) ? params.id[0] : params?.id;

  const [log, setLog] = useState<DetailedEcoLog | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isPhotoLoading, setIsPhotoLoading] = useState<boolean>(true);

  // Photo inspector controls
  const [zoom, setZoom] = useState<number>(1);
  const [rotation, setRotation] = useState<number>(0);
  const [isLightboxOpen, setIsLightboxOpen] = useState<boolean>(false);

  // Decision states
  const [isApproving, setIsApproving] = useState<boolean>(false);
  const [isRejectModalOpen, setIsRejectModalOpen] = useState<boolean>(false);
  const [selectedReason, setSelectedReason] = useState<string>(
    REJECTION_REASONS[0]
  );
  const [rejectionNote, setRejectionNote] = useState<string>("");
  const [isRejecting, setIsRejecting] = useState<boolean>(false);
  const [conflictBanner, setConflictBanner] = useState<string | null>(null);

  const loadLogAndPhoto = useCallback(async () => {
    if (!rawId) return;
    setIsLoading(true);
    setIsPhotoLoading(true);

    try {
      const logData = await apiFetch<DetailedEcoLog>(`/logs/${rawId}`);
      setLog(logData);

      try {
        const photoRes = await apiFetch<Record<string, string>>(
          `/logs/${rawId}/photo`
        );
        const signedUrl =
          photoRes.url ||
          photoRes.signed_url ||
          photoRes.photo_url ||
          null;
        setPhotoUrl(signedUrl);
      } catch {
      } finally {
        setIsPhotoLoading(false);
      }
    } catch (err) {
      if (err instanceof ApiError) {
        toast.error(err.detail);
      } else {
        toast.error("Could not load eco-log details.");
      }
      setIsPhotoLoading(false);
    } finally {
      setIsLoading(false);
    }
  }, [rawId]);

  useEffect(() => {
    loadLogAndPhoto();
  }, [loadLogAndPhoto]);

  if (isLoading) {
    return (
      <div className="w-full space-y-5 pb-8">
        <div className="h-12 w-48 rounded-xl bg-slate-200 animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 h-120 rounded-2xl bg-slate-200 animate-pulse" />
          <div className="lg:col-span-5 h-120 rounded-2xl bg-slate-200 animate-pulse" />
        </div>
      </div>
    );
  }

  if (!log) {
    return (
      <div className="w-full rounded-2xl border border-slate-200 bg-white p-12 text-center shadow-xs">
        <ShieldAlert className="mx-auto h-10 w-10 text-red-600" />
        <h1 className="mt-3 text-lg font-bold text-slate-900">
          Submission Not Found
        </h1>
        <p className="mt-1 text-xs text-slate-500">
          This eco-log may have been removed or is outside your assigned
          section.
        </p>
        <Link
          href="/officer/queue"
          className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#000098] px-4 py-2.5 text-xs font-bold text-white hover:bg-blue-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Verification Queue
        </Link>
      </div>
    );
  }

  const resolvedLogId = log.log_id ?? log.id;
  const activityKey = (log.activity_type as ActivityType) || "Segregation";
  const resolvedPoints =
    log.points_value ??
    log.points_awarded ??
    log.points ??
    ACTIVITY_POINTS[activityKey] ??
    0;
  const learnerDisplay =
    log.learner_name || log.full_name || `Learner #${log.learner_id}`;
  const sectionDisplay = log.section_name || `Section #${log.section_id}`;

  const normalizedStatus = String(log.status || "PENDING").toUpperCase();
  const isPending = normalizedStatus === "PENDING";
  const isVerified =
    normalizedStatus === "VERIFIED" || normalizedStatus === "APPROVED";
  const isRejected = normalizedStatus === "REJECTED";

  const aiBandInfo = getAIConfidenceBand(log.ai_score);
  const isLowConfidence = aiBandInfo.band === "LOW";
  const isDuplicateFlagged = Boolean(
    log.is_duplicate_flag || log.duplicate_of_log_id
  );

  const handleApprove = async () => {
    setIsApproving(true);
    setConflictBanner(null);
    try {
      await apiFetch(`/verification/logs/${resolvedLogId}/approve`, {
        method: "POST",
      });
      toast.success(
        `Log #${resolvedLogId} approved! +${resolvedPoints} Eco-Points awarded.`
      );
      router.push("/officer/queue");
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 409) {
          setConflictBanner(
            err.detail ||
              "Another Eco-Officer has already reviewed this submission."
          );
          toast.error("Conflict: Submission was already reviewed.");
          loadLogAndPhoto();
        } else {
          toast.error(err.detail);
        }
      }
    } finally {
      setIsApproving(false);
    }
  };

  const handleConfirmReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedReason) {
      toast.error("Please select a preset rejection reason.");
      return;
    }
    if (rejectionNote.length > 255) {
      toast.error("Optional note must be 255 characters or fewer.");
      return;
    }

    setIsRejecting(true);
    setConflictBanner(null);
    try {
      const trimmedNote = rejectionNote.trim();
      const combinedReason = trimmedNote
        ? `${selectedReason} — ${trimmedNote}`
        : selectedReason;

      await apiFetch(`/verification/logs/${resolvedLogId}/reject`, {
        method: "POST",
        body: JSON.stringify({
          reason: selectedReason,
          note: trimmedNote || undefined,
          rejection_reason: combinedReason,
        }),
      });

      toast.success(`Log #${resolvedLogId} rejected.`);
      setIsRejectModalOpen(false);
      router.push("/officer/queue");
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 409) {
          setIsRejectModalOpen(false);
          setConflictBanner(
            err.detail ||
              "Another Eco-Officer has already reviewed this submission."
          );
          toast.error("Conflict: Submission was already reviewed.");
          loadLogAndPhoto();
        } else {
          toast.error(err.detail);
        }
      }
    } finally {
      setIsRejecting(false);
    }
  };

  return (
    <div className="w-full space-y-5 pb-8">
      {/* =====================================================================
          TOP NAVIGATION BAR & STATUS PILL
      ===================================================================== */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/officer/queue"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 shadow-2xs hover:bg-slate-50 transition-colors"
          >
            <ArrowLeft className="h-4 w-4 text-[#000098]" />
            <span>Back to Queue</span>
          </Link>

          <div>
            <h1 className="text-lg sm:text-xl font-bold text-[#000098] tracking-tight">
              Review Eco-Log #{resolvedLogId}
            </h1>
            <p className="text-xs text-slate-500">
              Inspect photo evidence and AI screening before verifying
            </p>
          </div>
        </div>

        {/* Status Badge */}
        <div>
          {isVerified ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-100 px-3.5 py-1.5 text-xs font-extrabold text-emerald-900">
              <CheckCircle2 className="h-4 w-4 text-emerald-700" />
              Verified
            </span>
          ) : isRejected ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-red-300 bg-red-100 px-3.5 py-1.5 text-xs font-extrabold text-red-900">
              <XCircle className="h-4 w-4 text-red-700" />
              Rejected
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400 bg-[#FFD700]/30 px-3.5 py-1.5 text-xs font-extrabold text-amber-950">
              <Clock className="h-4 w-4 text-amber-800" />
              Pending Officer Review
            </span>
          )}
        </div>
      </div>

      {/* HTTP 409 Conflict Banner */}
      {conflictBanner && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-950 shadow-xs"
        >
          <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600 mt-0.5" />
          <div className="text-xs sm:text-sm">
            <p className="font-extrabold">Already Reviewed (HTTP 409)</p>
            <p className="mt-0.5 text-amber-800">{conflictBanner}</p>
          </div>
        </div>
      )}

      {/* =====================================================================
          SIDE-BY-SIDE WORKSPACE (Stacked on Mobile • 12-Col Grid on Desktop)
      ===================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN (7 Cols): FULL-SIZE PHOTO EVIDENCE INSPECTOR */}
        <section
          aria-label="Submitted Photo Evidence"
          className="lg:col-span-7 overflow-hidden rounded-2xl border border-slate-200 bg-slate-900 shadow-sm"
        >
          {/* Inspector Toolbar */}
          <div className="flex items-center justify-between border-b border-white/10 bg-[#000098] px-4 py-3 text-white">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#FFD700]" />
              <span className="text-xs font-extrabold uppercase tracking-wider">
                Submitted Photo Evidence
              </span>
            </div>

            {photoUrl && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(1, +(z - 0.25).toFixed(2)))}
                  disabled={zoom <= 1}
                  className="rounded-lg bg-white/10 p-1.5 text-white hover:bg-white/20 disabled:opacity-40"
                  title="Zoom Out"
                  aria-label="Zoom Out"
                >
                  <ZoomOut className="h-4 w-4" />
                </button>
                <span className="px-1.5 text-[11px] font-bold text-[#FFD700]">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(2.5, +(z + 0.25).toFixed(2)))}
                  disabled={zoom >= 2.5}
                  className="rounded-lg bg-white/10 p-1.5 text-white hover:bg-white/20 disabled:opacity-40"
                  title="Zoom In"
                  aria-label="Zoom In"
                >
                  <ZoomIn className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setRotation((r) => (r + 90) % 360)}
                  className="ml-1 rounded-lg bg-white/10 p-1.5 text-white hover:bg-white/20"
                  title="Rotate 90°"
                  aria-label="Rotate Photo"
                >
                  <RotateCw className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsLightboxOpen(true)}
                  className="ml-1 rounded-lg bg-[#FFD700] p-1.5 text-[#000098] hover:bg-brand-gold-hover"
                  title="Full Screen"
                  aria-label="Open Full Screen"
                >
                  <Maximize2 className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>

          {/* Photo Viewport */}
          <div className="relative flex min-h-85 sm:min-h-120 items-center justify-center overflow-hidden bg-slate-950 p-3">
            {isPhotoLoading ? (
              <div className="flex flex-col items-center gap-2 text-white/70">
                <Loader2 className="h-8 w-8 animate-spin text-[#FFD700]" />
                <span className="text-xs font-semibold">
                  Fetching signed photo URL...
                </span>
              </div>
            ) : photoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={photoUrl}
                alt={`Eco-action submission #${resolvedLogId}`}
                style={{
                  transform: `scale(${zoom}) rotate(${rotation}deg)`,
                }}
                className="max-h-125 w-auto rounded-lg object-contain transition-transform duration-200"
              />
            ) : (
              <div className="text-center text-slate-400 p-6">
                <AlertTriangle className="mx-auto h-8 w-8 text-amber-400 mb-2" />
                <p className="text-sm font-bold text-white">
                  Photo Unavailable
                </p>
                <p className="text-xs text-slate-400 mt-0.5">
                  Signed photo URL could not be retrieved for this log.
                </p>
              </div>
            )}
          </div>
        </section>

        {/* RIGHT COLUMN (5 Cols): DETAILS, AI CONFIDENCE & ACTIONS */}
        <div className="lg:col-span-5 space-y-4">
          {/* 1. Prominent Warning Banners for Low AI Confidence or Duplicate Flag */}
          {isDuplicateFlagged && (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-2xl border-2 border-red-500 bg-red-50 p-4 text-red-950 shadow-xs"
            >
              <Copy className="h-5 w-5 shrink-0 text-red-600 mt-0.5" />
              <div>
                <p className="text-xs sm:text-sm font-black uppercase tracking-wide text-red-800">
                  Duplicate Photo Flagged
                </p>
                <p className="mt-0.5 text-xs text-red-700 leading-relaxed">
                  Perceptual hash screening detected this image matches a
                  previously submitted photo
                  {log.duplicate_of_log_id
                    ? ` (Log #${log.duplicate_of_log_id})`
                    : ""}
                  . Inspect carefully before approving.
                </p>
              </div>
            </div>
          )}

          {isLowConfidence && (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-2xl border-2 border-red-400 bg-red-50/90 p-4 text-red-950 shadow-xs"
            >
              <ShieldAlert className="h-5 w-5 shrink-0 text-red-600 mt-0.5" />
              <div>
                <p className="text-xs sm:text-sm font-black uppercase tracking-wide text-red-800">
                  Low AI Confidence Warning (&lt; 40%)
                </p>
                <p className="mt-0.5 text-xs text-red-700 leading-relaxed">
                  The AI vision model scored this image below 40% for{" "}
                  <strong>
                    {ACTIVITY_LABELS[activityKey] ?? log.activity_type}
                  </strong>
                  . Verify manually.
                </p>
              </div>
            </div>
          )}

          {/* 2. AI Screening Card */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#000098]/10 text-[#000098]">
                  <Bot className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    AI Vision Screening
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Automated activity &amp; authenticity check
                  </p>
                </div>
              </div>

              <span
                className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-extrabold ${aiBandInfo.badgeClass}`}
              >
                {aiBandInfo.label}
              </span>
            </div>

            {log.ai_score !== null &&
            log.ai_score !== undefined ? (
              <div className="mt-4">
                <div className="flex items-baseline justify-between mb-1.5">
                  <span className="text-xs font-bold text-slate-600">
                    Confidence Score
                  </span>
                  <span className="text-xl font-black text-slate-900">
                    {aiBandInfo.percentage}
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      aiBandInfo.band === "HIGH"
                        ? "bg-emerald-600"
                        : aiBandInfo.band === "MEDIUM"
                        ? "bg-amber-500"
                        : "bg-red-600"
                    }`}
                    style={{
                      width: `${Math.min(
                        100,
                        Math.max(4, Math.round(log.ai_score * 100))
                      )}%`,
                    }}
                  />
                </div>
              </div>
            ) : (
              <p className="mt-3 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs font-semibold text-slate-600 border border-slate-200/80">
                AI screening unavailable — manual verification required.
              </p>
            )}
          </section>

          {/* 3. Submission Metadata Card */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                  Eco-Activity Type
                </span>
                <h3 className="mt-0.5 text-base font-extrabold text-[#000098]">
                  {ACTIVITY_LABELS[activityKey] ?? log.activity_type}
                </h3>
              </div>

              <span className="shrink-0 rounded-full bg-[#FFD700] px-3.5 py-1 text-xs font-black text-slate-950 shadow-2xs">
                +{resolvedPoints} pts
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-slate-50 p-3 border border-slate-100">
                <span className="flex items-center gap-1 text-[11px] font-semibold text-slate-400">
                  <User className="h-3.5 w-3.5 text-[#000098]" />
                  Learner
                </span>
                <p className="mt-1 font-bold text-slate-900 truncate">
                  {learnerDisplay}
                </p>
              </div>

              <div className="rounded-xl bg-slate-50 p-3 border border-slate-100">
                <span className="flex items-center gap-1 text-[11px] font-semibold text-slate-400">
                  <Users className="h-3.5 w-3.5 text-[#000098]" />
                  Section
                </span>
                <p className="mt-1 font-bold text-slate-900 truncate">
                  {sectionDisplay}
                </p>
              </div>

              <div className="col-span-2 rounded-xl bg-slate-50 p-3 border border-slate-100 flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                  <Calendar className="h-3.5 w-3.5 text-[#000098]" />
                  Activity Date (Asia/Manila)
                </span>
                <span className="font-bold text-slate-900">
                  {log.activity_date}
                </span>
              </div>
            </div>

            <div>
              <span className="flex items-center gap-1.5 text-xs font-bold text-slate-700 mb-1.5">
                <FileText className="h-3.5 w-3.5 text-[#000098]" />
                Learner Description
              </span>
              {log.description ? (
                <p className="rounded-xl bg-slate-50 p-3.5 text-xs sm:text-sm text-slate-700 leading-relaxed border border-slate-100">
                  &ldquo;{log.description}&rdquo;
                </p>
              ) : (
                <p className="rounded-xl bg-slate-50 p-3 text-xs italic text-slate-400 border border-slate-100">
                  No written description provided.
                </p>
              )}
            </div>

            {/* If Already Rejected, Display Rejection Reason */}
            {isRejected && log.rejection_reason && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3.5">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-red-800">
                  Recorded Rejection Reason
                </p>
                <p className="mt-1 text-xs font-semibold text-red-900">
                  {log.rejection_reason}
                </p>
              </div>
            )}
          </section>

          {/* 4. Officer Decision Bar (Approve in #000098 • Reject in Red Outline) */}
          {isPending && (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-xs font-bold text-slate-600 mb-3 flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-[#000098]" />
                <span>Officer Verification Decision</span>
              </p>

              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setIsRejectModalOpen(true)}
                  disabled={isApproving || isRejecting}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border-2 border-red-600 bg-white px-4 py-3 text-xs sm:text-sm font-extrabold text-red-700 transition hover:bg-red-50 active:scale-95 disabled:opacity-50"
                >
                  <XCircle className="h-4 w-4" />
                  <span>Reject</span>
                </button>

                <button
                  type="button"
                  onClick={handleApprove}
                  disabled={isApproving || isRejecting}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#000098] px-4 py-3 text-xs sm:text-sm font-extrabold text-white shadow-sm transition hover:bg-blue-900 active:scale-95 disabled:opacity-50"
                >
                  {isApproving ? (
                    <Loader2 className="h-4 w-4 animate-spin text-[#FFD700]" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4 text-[#FFD700]" />
                  )}
                  <span>{isApproving ? "Approving..." : "Approve"}</span>
                </button>
              </div>
            </section>
          )}
        </div>
      </div>

      {/* =====================================================================
          REJECT SUBMISSION MODAL (Preset Reasons + Optional Note max 255 chars)
      ===================================================================== */}
      {isRejectModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reject-modal-title"
        >
          <div className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between bg-[#000098] px-5 py-3.5 text-white">
              <h2 id="reject-modal-title" className="text-sm font-bold">
                Reject Eco-Log #{resolvedLogId}
              </h2>
              <button
                type="button"
                onClick={() => setIsRejectModalOpen(false)}
                className="rounded-lg bg-white/10 p-1 text-white hover:bg-white/20"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmReject} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-700 mb-2">
                  Select Preset Rejection Reason *
                </label>
                <div className="space-y-1.5">
                  {REJECTION_REASONS.map((reasonOption) => {
                    const isSelected = selectedReason === reasonOption;
                    return (
                      <label
                        key={reasonOption}
                        className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs font-bold transition ${
                          isSelected
                            ? "border-red-600 bg-red-50 text-red-950"
                            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        <input
                          type="radio"
                          name="rejectionReason"
                          value={reasonOption}
                          checked={isSelected}
                          onChange={() => setSelectedReason(reasonOption)}
                          className="h-3.5 w-3.5 accent-red-600"
                        />
                        <span>{reasonOption}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label
                    htmlFor="rejection-note"
                    className="text-xs font-bold text-slate-700"
                  >
                    Optional Reviewer Note
                  </label>
                  <span className="text-[11px] font-semibold text-slate-400">
                    {rejectionNote.length}/255
                  </span>
                </div>
                <textarea
                  id="rejection-note"
                  rows={3}
                  maxLength={255}
                  value={rejectionNote}
                  onChange={(e) => setRejectionNote(e.target.value)}
                  placeholder="Add helpful feedback so the learner knows how to fix their submission..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-900 focus:border-[#000098] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsRejectModalOpen(false)}
                  disabled={isRejecting}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isRejecting}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2.5 text-xs font-extrabold text-white shadow-xs hover:bg-red-700 disabled:opacity-50"
                >
                  {isRejecting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <XCircle className="h-4 w-4" />
                  )}
                  <span>Confirm Reject</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================================
          FULL-SCREEN PHOTO LIGHTBOX
      ===================================================================== */}
      {isLightboxOpen && photoUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setIsLightboxOpen(false)}
        >
          <button
            type="button"
            onClick={() => setIsLightboxOpen(false)}
            className="absolute top-4 right-4 rounded-xl bg-white/15 p-2 text-white hover:bg-white/25"
            aria-label="Close Full Screen"
          >
            <X className="h-6 w-6" />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={photoUrl}
            alt={`Full screen eco-log #${resolvedLogId}`}
            className="max-h-[90vh] max-w-[95vw] object-contain rounded-lg"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}