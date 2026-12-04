"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ElementType,
  type ReactNode,
} from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Copy,
  Expand,
  ExternalLink,
  FileText,
  Flower2,
  ImageOff,
  Leaf,
  Loader2,
  Recycle,
  RefreshCw,
  RotateCcw,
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
import { apiFetch } from "@/lib/api";
import {
  ACTIVITY_LABELS,
  ACTIVITY_POINTS,
  REJECTION_REASONS,
  getAIConfidenceBand,
} from "@/lib/constants";
import type { ActivityType } from "@/lib/constants";

type DataRecord = Record<string, unknown>;
type ConfidenceBand = "HIGH" | "MEDIUM" | "LOW";

type ReviewLog = {
  id: string | null;
  status: string;
  learnerName: string;
  sectionName: string | null;
  activityKey: string;
  activityLabel: string;
  points: number;
  description: string | null;
  activityDate: string | null;
  submittedAt: string | null;
  aiScore: number | null;
  aiBand: ConfidenceBand | null;
  aiLabels: string[];
  aiModel: string | null;
  aiStatus: string | null;
  isDuplicate: boolean;
  duplicateOfLogId: string | null;
  rejectionReason: string | null;
  rejectionNote: string | null;
  reviewedAt: string | null;
  reviewedByName: string | null;
  endorsementCount: number;
  photoUrlHint: string | null;
};

const ACTIVITY_VISUALS: Record<
  string,
  { icon: ElementType; chipBg: string; chipText: string; chipBorder: string }
> = {
  Segregation: {
    icon: Trash2,
    chipBg: "bg-sky-50",
    chipText: "text-sky-800",
    chipBorder: "border-sky-200",
  },
  Recycling: {
    icon: Recycle,
    chipBg: "bg-teal-50",
    chipText: "text-teal-800",
    chipBorder: "border-teal-200",
  },
  Gardening: {
    icon: Flower2,
    chipBg: "bg-emerald-50",
    chipText: "text-emerald-800",
    chipBorder: "border-emerald-200",
  },
  Clean_Up: {
    icon: Sparkles,
    chipBg: "bg-indigo-50",
    chipText: "text-indigo-800",
    chipBorder: "border-indigo-200",
  },
};

const FALLBACK_VISUAL = {
  icon: Leaf,
  chipBg: "bg-slate-50",
  chipText: "text-slate-800",
  chipBorder: "border-slate-200",
};

const REVIEW_CHECKS = [
  "The photo clearly shows the declared eco-action",
  "The photo is original and not reused from another log",
  "The details match the learner's reflection",
] as const;

/* ---------------------------------------------- rejection request plumbing */

/**
 * Mirrors the backend's PRESET_REJECTION_REASONS. The reject endpoint validates
 * `reason` against these exact display strings.
 */
const PRESET_REJECTION_REASONS = [
  "Photo unclear",
  "Not an eco-activity",
  "Does not match the activity type",
  "Duplicate or reused photo",
  "Inappropriate content",
  "Other",
] as const;

type PresetReason = (typeof PRESET_REJECTION_REASONS)[number];

const PRESET_REASON_SET = new Set<string>(PRESET_REJECTION_REASONS);

/**
 * Options for the modal. Uses whatever the app constants expose that the API
 * also accepts, and falls back to the canonical backend list otherwise.
 */
const REASON_OPTIONS: string[] = (() => {
  const source: readonly unknown[] = Array.isArray(REJECTION_REASONS)
    ? REJECTION_REASONS
    : [];

  const usable = source.filter(
    (reason): reason is string =>
      typeof reason === "string" && PRESET_REASON_SET.has(reason),
  );

  return usable.length > 0 ? usable : [...PRESET_REJECTION_REASONS];
})();

function coerceReason(value: string): PresetReason {
  return PRESET_REASON_SET.has(value) ? (value as PresetReason) : "Other";
}

/* ---------------------------------------------------------------- helpers */

function isRecord(value: unknown): value is DataRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getText(value: unknown): string | null {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return null;
}

function toFiniteNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

function humanize(value: string): string {
  return value
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b[a-z]/gi, (letter) => letter.toUpperCase());
}

function resolveActivityKey(raw: string | null): string {
  if (!raw) return "Segregation";
  const key = raw.trim();
  const known = Object.keys(ACTIVITY_LABELS) as string[];
  return known.find((candidate) => candidate === key) ?? key;
}

function resolveActivityLabel(key: string): string {
  const labels = ACTIVITY_LABELS as unknown as Record<string, unknown>;
  const label = labels[key];
  if (typeof label === "string" && label.trim()) return label.trim();
  return humanize(key) || "Eco-Action";
}

function parseConfidence(value: unknown): number | null {
  const numeric = toFiniteNumber(value);
  if (numeric === undefined) return null;
  if (numeric < 0) return 0;
  if (numeric > 1 && numeric <= 100) return numeric / 100;
  return Math.min(1, numeric);
}

function normalizeBand(value: unknown): ConfidenceBand | null {
  const text = getText(value)?.toUpperCase();
  if (text === "HIGH" || text === "MEDIUM" || text === "LOW") return text;
  return null;
}

function normalizeLog(payload: unknown): ReviewLog | null {
  const root = isRecord(payload) ? payload : null;
  if (!root) return null;

  const record = isRecord(root.data) ? root.data : root;
  const aiLabelsRoot = isRecord(record.ai_labels) ? record.ai_labels : null;

  const id = getText(record.log_id) ?? getText(record.id) ?? getText(root.log_id);

  const rawActivity = getText(record.activity_type);
  const activityKey = resolveActivityKey(rawActivity);

  const points =
    toFiniteNumber(record.points_value) ??
    toFiniteNumber(record.points_awarded) ??
    toFiniteNumber(record.points) ??
    toFiniteNumber(ACTIVITY_POINTS[activityKey as ActivityType]) ??
    0;

  const aiScore =
    parseConfidence(record.ai_confidence) ??
    parseConfidence(record.ai_confidence_score) ??
    parseConfidence(record.ai_score);

  const aiBand = normalizeBand(record.ai_band) ?? normalizeBand(aiLabelsRoot?.band);
  const bandInfo = aiScore === null ? null : getAIConfidenceBand(aiScore);

  const labelList = Array.isArray(aiLabelsRoot?.labels)
    ? aiLabelsRoot.labels
        .map((entry) => getText(entry))
        .filter((entry): entry is string => Boolean(entry))
        .slice(0, 6)
    : [];

  const verifiedFlag = toFiniteNumber(record.is_verified);
  const status = (
    getText(record.status) ?? (verifiedFlag === 1 ? "VERIFIED" : "PENDING")
  ).toUpperCase();

  return {
    id,
    status,
    learnerName:
      getText(record.learner_name) ??
      getText(record.submitter_name) ??
      getText(record.learner_full_name) ??
      getText(record.submitter_username) ??
      getText(record.learner_username) ??
      (getText(record.learner_id)
        ? `Learner ${getText(record.learner_id)}`
        : "Learner"),
    sectionName:
      getText(record.section_name) ??
      (getText(record.section_id)
        ? `Section ${getText(record.section_id)}`
        : null),
    activityKey,
    activityLabel: resolveActivityLabel(activityKey),
    points,
    description: getText(record.description) ?? getText(record.reflection),
    activityDate: getText(record.activity_date),
    submittedAt:
      getText(record.submitted_at) ?? getText(record.created_at) ?? null,
    aiScore,
    aiBand: aiBand ?? ((bandInfo?.band as ConfidenceBand | undefined) ?? null),
    aiLabels: labelList,
    aiModel: getText(record.ai_model),
    aiStatus: getText(record.ai_status),
    isDuplicate: Boolean(
      record.is_duplicate_photo ||
        record.is_duplicate_flag ||
        record.is_duplicate ||
        getText(record.duplicate_of_log_id),
    ),
    duplicateOfLogId: getText(record.duplicate_of_log_id),
    rejectionReason: getText(record.rejection_reason),
    rejectionNote: getText(record.rejection_note),
    reviewedAt: getText(record.reviewed_at),
    reviewedByName:
      getText(record.reviewed_by_name) ?? getText(record.reviewed_by),
    endorsementCount: toFiniteNumber(record.endorsement_count) ?? 0,
    photoUrlHint:
      getText(record.photo_url) ??
      getText(record.signed_photo_url) ??
      getText(record.photo_signed_url),
  };
}

function getSignedPhotoUrl(payload: unknown): {
  url: string;
  expiresAt: string | null;
} | null {
  if (typeof payload === "string" && payload.trim()) {
    return { url: payload.trim(), expiresAt: null };
  }

  if (!isRecord(payload)) return null;

  const url =
    getText(payload.url) ??
    getText(payload.photo_url) ??
    getText(payload.signed_url) ??
    getText(payload.file_url);

  if (url) {
    return { url, expiresAt: getText(payload.expires_at) };
  }

  for (const key of ["data", "result", "photo"] as const) {
    const nested = getSignedPhotoUrl(payload[key]);
    if (nested) return nested;
  }

  return null;
}

/**
 * Turns the backend-relative signed path into an absolute URL.
 *
 * NEXT_PUBLIC_API_URL = http://localhost:8000/api/v1
 * API returns          = /api/v1/logs/76/photo/file?expires=…&sig=…
 * Result               = http://localhost:8000/api/v1/logs/76/photo/file?…
 *
 * If the backend returns /logs/76/photo/file, the configured /api/v1
 * prefix is added once (never twice).
 */
function resolveBackendPhotoUrl(value: string): string | null {
  const raw = value.trim();
  if (!raw) return null;

  const configuredApiUrl =
    process.env.NEXT_PUBLIC_API_URL?.trim() || "http://localhost:8000/api/v1";

  const fallbackOrigin =
    typeof window !== "undefined"
      ? window.location.origin
      : "http://localhost:8000";

  try {
    const apiBase = new URL(configuredApiUrl, fallbackOrigin);
    const apiPath = apiBase.pathname.replace(/\/+$/, "");
    const baseWithSlash = `${apiBase.origin}${apiPath || ""}/`;
    const isAbsolute =
      /^[a-z][\da-z+\-.]*:/i.test(raw) || raw.startsWith("//");

    const resolved = new URL(raw, baseWithSlash);

    if (resolved.protocol !== "http:" && resolved.protocol !== "https:") {
      return null;
    }

    if (!isAbsolute && raw.startsWith("/") && apiPath) {
      const hasApiPrefix =
        resolved.pathname === apiPath ||
        resolved.pathname.startsWith(`${apiPath}/`);

      if (!hasApiPrefix) {
        resolved.pathname = `${apiPath}${resolved.pathname}`;
      }
    }

    return resolved.toString();
  } catch {
    return null;
  }
}

function formatManilaDateTime(value: string | null): string {
  if (!value) return "Not available";

  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
  const date = new Date(dateOnly ? `${value}T12:00:00+08:00` : value);

  if (!Number.isFinite(date.getTime())) return value;

  return new Intl.DateTimeFormat("en-PH", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: dateOnly ? undefined : "numeric",
    minute: dateOnly ? undefined : "2-digit",
    timeZone: "Asia/Manila",
  }).format(date);
}

function readValidationIssues(value: unknown): string[] {
  const issues: string[] = [];

  if (Array.isArray(value)) {
    for (const entry of value) {
      if (isRecord(entry)) {
        const message =
          getText(entry.msg) ?? getText(entry.message) ?? getText(entry.detail);
        if (!message) continue;

        const loc = Array.isArray(entry.loc)
          ? entry.loc
              .map((part) => getText(part))
              .filter((part): part is string => Boolean(part) && part !== "body")
          : [];

        issues.push(loc.length ? `${loc.join(".")}: ${message}` : message);
      } else {
        const text = getText(entry);
        if (text) issues.push(text);
      }
    }
    return issues;
  }

  if (isRecord(value)) {
    for (const [field, fieldValue] of Object.entries(value)) {
      const text =
        getText(fieldValue) ??
        (Array.isArray(fieldValue) ? getText(fieldValue[0]) : null);
      if (text) issues.push(`${field}: ${text}`);
    }
  }

  return issues;
}

function describeValidationError(error: unknown): string | null {
  if (!isRecord(error)) return null;

  const issues: string[] = [];

  for (const key of ["detail", "errors", "issues", "validation_errors"] as const) {
    issues.push(...readValidationIssues(error[key]));
  }

  const unique = Array.from(new Set(issues));
  return unique.length ? unique.slice(0, 3).join(" · ") : null;
}

function getApiErrorMessage(error: unknown, fallback: string): string {
  if (isRecord(error)) {
    const detail = getText(error.detail);
    if (detail) return detail;

    const validation = describeValidationError(error);
    if (validation) return validation;

    const title = getText(error.title);
    if (title) return title;

    const message = getText(error.message);
    if (message) return message;
  }

  if (error instanceof Error) {
    const message = getText(error.message);
    if (message) return message;
  }

  return fallback;
}

function getErrorStatus(error: unknown): number | null {
  if (!isRecord(error)) return null;
  return toFiniteNumber(error.status) ?? toFiniteNumber(error.status_code) ?? null;
}

/**
 * POSTs the rejection.
 *
 * IMPORTANT: apiFetch already calls JSON.stringify and sets
 * Content-Type: application/json on the body. Never pass a pre-stringified
 * body — the backend then receives a JSON *string* instead of an object and
 * answers 422 with loc ["body"] / model_attributes_type.
 */
async function submitRejection(
  logId: string,
  reason: string,
  note: string,
): Promise<void> {
  const cleanedReason = coerceReason(reason);
  const cleanedNote = note.trim().slice(0, 255);

  const payloads: Record<string, unknown>[] = [];
  const seen = new Set<string>();

  const push = (payload: Record<string, unknown>) => {
    const cleaned: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(payload)) {
      if (value === undefined || value === null || value === "") continue;
      cleaned[key] = value;
    }

    const keys = Object.keys(cleaned);
    if (keys.length === 0) return;

    const signature = keys
      .sort()
      .map((key) => `${key}=${String(cleaned[key])}`)
      .join("&");

    if (seen.has(signature)) return;
    seen.add(signature);
    payloads.push(cleaned);
  };

  push({ reason: cleanedReason, note: cleanedNote });
  push({ reason: cleanedReason });
  push({ rejection_reason: cleanedReason, note: cleanedNote });
  push({ rejection_reason: cleanedReason });

  let lastError: unknown = null;

  for (const payload of payloads) {
    try {
      await apiFetch(`/verification/logs/${encodeURIComponent(logId)}/reject`, {
        method: "POST",
        body: payload,
      });
      return;
    } catch (error: unknown) {
      lastError = error;

      // 400 / 422 mean the schema or the reason value was refused and nothing
      // was persisted, so trying the next key name is safe. Any other status
      // is a real failure and is surfaced immediately.
      const status = getErrorStatus(error);
      if (status !== 400 && status !== 422) throw error;
    }
  }

  throw lastError ?? new Error("The server rejected every payload shape.");
}

/* ------------------------------------------------------------- components */

function StatusPill({ status }: { status: string }) {
  const normalized = status.toUpperCase();

  if (normalized === "VERIFIED" || normalized === "APPROVED") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold uppercase tracking-wide text-emerald-800">
        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
        Verified
      </span>
    );
  }

  if (normalized === "REJECTED") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-bold uppercase tracking-wide text-rose-800">
        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
        Rejected
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-brand-gold-light px-3 py-1 text-xs font-bold uppercase tracking-wide text-slate-900">
      <Clock3 className="h-3.5 w-3.5" aria-hidden="true" />
      Awaiting review
    </span>
  );
}

function BandPill({ band }: { band: ConfidenceBand | null }) {
  if (band === "HIGH") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-800">
        <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
        High confidence
      </span>
    );
  }

  if (band === "MEDIUM") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-900">
        <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
        Needs review
      </span>
    );
  }

  if (band === "LOW") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-800">
        <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
        Low confidence
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700">
      <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
      Not scored
    </span>
  );
}

function Fact({
  icon: Icon,
  label,
  value,
}: {
  icon: ElementType;
  label: string;
  value: string;
}) {
  return (
    <div className="min-w-0">
      <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-500">
        <Icon className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
        {label}
      </p>
      <p className="mt-1 truncate text-sm font-bold text-slate-900" title={value}>
        {value}
      </p>
    </div>
  );
}

function MetaRow({
  icon: Icon,
  label,
  children,
}: {
  icon: ElementType;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-3 py-2.5">
      <dt className="flex shrink-0 items-center gap-2 text-xs font-semibold text-slate-500">
        <Icon className="h-4 w-4 text-slate-400" aria-hidden="true" />
        {label}
      </dt>
      <dd className="min-w-0 break-words text-right text-sm font-semibold text-slate-900">
        {children}
      </dd>
    </div>
  );
}

/* ------------------------------------------------------------------- page */

export default function OfficerReviewDetailPage() {
  const params = useParams<{ id: string | string[] }>();
  const router = useRouter();

  const routeId = Array.isArray(params?.id) ? params.id[0] : params?.id;
  const logId = routeId && routeId !== "undefined" ? routeId : null;

  const [log, setLog] = useState<ReviewLog | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [photoExpiresAt, setPhotoExpiresAt] = useState<string | null>(null);
  const [isPhotoLoading, setIsPhotoLoading] = useState(true);
  const [photoError, setPhotoError] = useState<string | null>(null);

  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxZoom, setLightboxZoom] = useState(1);

  const [checks, setChecks] = useState<boolean[]>(() =>
    REVIEW_CHECKS.map(() => false),
  );

  const [isApproving, setIsApproving] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [selectedReason, setSelectedReason] = useState<string>(
    REASON_OPTIONS[0] ?? "Photo unclear",
  );
  const [rejectionNote, setRejectionNote] = useState("");
  const [isRejecting, setIsRejecting] = useState(false);
  const [rejectError, setRejectError] = useState<string | null>(null);

  const lightboxRef = useRef<HTMLDivElement>(null);
  const lightboxCloseRef = useRef<HTMLButtonElement>(null);
  const rejectModalRef = useRef<HTMLDivElement>(null);
  const rejectSelectRef = useRef<HTMLSelectElement>(null);
  const photoRequestRef = useRef(0);

  const loadPhoto = useCallback(
    async (rawPhotoUrl?: string | null) => {
      photoRequestRef.current += 1;
      const requestId = photoRequestRef.current;

      if (!logId) {
        setIsPhotoLoading(false);
        setPhotoError("No submission ID was available for the photo request.");
        return;
      }

      setIsPhotoLoading(true);
      setPhotoError(null);
      setPhotoUrl(null);
      setPhotoExpiresAt(null);

      try {
        const response = await apiFetch<unknown>(
          `/logs/${encodeURIComponent(logId)}/photo`,
        );

        if (photoRequestRef.current !== requestId) return;

        const signed = getSignedPhotoUrl(response);
        const rawUrl = signed?.url ?? rawPhotoUrl ?? null;

        if (!rawUrl) {
          throw new Error(
            "The photo service did not return a signed preview URL.",
          );
        }

        const absolute = resolveBackendPhotoUrl(rawUrl);

        if (!absolute) {
          throw new Error(
            "The photo URL returned by the server could not be resolved.",
          );
        }

        setPhotoUrl(absolute);
        setPhotoExpiresAt(signed?.expiresAt ?? null);
      } catch (error: unknown) {
        if (photoRequestRef.current !== requestId) return;
        setPhotoError(
          getApiErrorMessage(
            error,
            "Could not retrieve the evidence photo for this log.",
          ),
        );
      } finally {
        if (photoRequestRef.current === requestId) setIsPhotoLoading(false);
      }
    },
    [logId],
  );

  useEffect(() => {
    if (!logId) {
      setIsLoading(false);
      setLoadError("This submission link does not contain a valid log ID.");
      return;
    }

    let isActive = true;

    async function load() {
      setIsLoading(true);
      setLoadError(null);

      try {
        const response = await apiFetch<unknown>(
          `/logs/${encodeURIComponent(logId as string)}`,
        );

        if (!isActive) return;

        const normalized = normalizeLog(response);

        if (!normalized) {
          setLog(null);
          setLoadError(
            "The submission could not be read from the server response.",
          );
          setIsPhotoLoading(false);
          return;
        }

        setLog(normalized);
        void loadPhoto(normalized.photoUrlHint);
      } catch (error: unknown) {
        if (!isActive) return;

        const message = getApiErrorMessage(
          error,
          "Unable to load this eco-log submission.",
        );

        setLog(null);
        setLoadError(message);
        setIsPhotoLoading(false);
        toast.error(message);
      } finally {
        if (isActive) setIsLoading(false);
      }
    }

    void load();

    return () => {
      isActive = false;
    };
  }, [logId, reloadKey, loadPhoto]);

  useEffect(() => {
    setChecks(REVIEW_CHECKS.map(() => false));
    setActionError(null);
    setRejectError(null);
  }, [logId, reloadKey]);

  const closeLightbox = useCallback(() => setLightboxOpen(false), []);
  const closeRejectModal = useCallback(() => {
    setRejectModalOpen(false);
    setRejectError(null);
  }, []);

  useEffect(() => {
    const anyModalOpen = lightboxOpen || rejectModalOpen;
    if (!anyModalOpen) return;

    const previousOverflow = document.body.style.overflow;
    const previousFocus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    document.body.style.overflow = "hidden";

    const frame = window.requestAnimationFrame(() => {
      if (lightboxOpen) {
        lightboxCloseRef.current?.focus();
      } else {
        rejectSelectRef.current?.focus();
      }
    });

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        if (lightboxOpen) closeLightbox();
        if (rejectModalOpen) closeRejectModal();
        return;
      }

      if (event.key !== "Tab") return;

      const container = lightboxOpen
        ? lightboxRef.current
        : rejectModalRef.current;

      const focusable = container?.querySelectorAll<HTMLElement>(
        'button:not(:disabled), select:not(:disabled), textarea:not(:disabled), input:not(:disabled), [href], [tabindex]:not([tabindex="-1"])',
      );

      if (!focusable?.length) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (
        event.shiftKey &&
        (document.activeElement === first ||
          !container?.contains(document.activeElement))
      ) {
        event.preventDefault();
        last.focus();
      } else if (
        !event.shiftKey &&
        (document.activeElement === last ||
          !container?.contains(document.activeElement))
      ) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", onKeyDown);

    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, [lightboxOpen, rejectModalOpen, closeLightbox, closeRejectModal]);

  const refresh = useCallback(() => {
    setReloadKey((current) => current + 1);
  }, []);

  const toggleCheck = useCallback((index: number) => {
    setChecks((current) => {
      const next = [...current];
      next[index] = !next[index];
      return next;
    });
  }, []);

  const confirmedCount = checks.filter(Boolean).length;
  const allConfirmed = confirmedCount === REVIEW_CHECKS.length;

  const copyLogId = useCallback(async () => {
    if (!log?.id) return;
    try {
      await navigator.clipboard.writeText(log.id);
      toast.success(`Log ID ${log.id} copied.`);
    } catch {
      toast.error("Could not copy the log ID on this device.");
    }
  }, [log?.id]);

  function resetPhotoView() {
    setZoom(1);
    setRotation(0);
  }

  function openLightbox() {
    setLightboxZoom(1);
    setLightboxOpen(true);
  }

  async function handleApprove() {
    if (!log?.id || isApproving || isRejecting) return;
    if (!allConfirmed) {
      toast.warning("Confirm the review checks before approving.");
      return;
    }

    setIsApproving(true);
    setActionError(null);

    try {
      await apiFetch(
        `/verification/logs/${encodeURIComponent(log.id)}/approve`,
        { method: "POST" },
      );

      toast.success(
        `Log #${log.id} approved. +${log.points} Eco-Points awarded.`,
      );
      router.push("/officer/queue");
    } catch (error: unknown) {
      if (getErrorStatus(error) === 409) {
        toast.warning(
          getApiErrorMessage(
            error,
            "This submission was already reviewed by another officer.",
          ),
        );
        refresh();
      } else {
        const message = getApiErrorMessage(
          error,
          "Failed to approve this submission.",
        );
        setActionError(message);
        toast.error(message);
      }
    } finally {
      setIsApproving(false);
    }
  }

  async function handleConfirmReject(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!log?.id || isRejecting || isApproving) return;

    const trimmedNote = rejectionNote.trim();
    const reason = coerceReason(selectedReason);

    if (reason === "Other" && !trimmedNote) {
      setRejectError(
        "Describe the problem in the note when you choose “Other”.",
      );
      return;
    }

    setIsRejecting(true);
    setRejectError(null);

    try {
      await submitRejection(log.id, reason, trimmedNote);

      toast.success(
        `Log #${log.id} rejected. The learner can resubmit with clearer evidence.`,
      );
      setRejectModalOpen(false);
      router.push("/officer/queue");
    } catch (error: unknown) {
      if (getErrorStatus(error) === 409) {
        toast.warning(
          getApiErrorMessage(
            error,
            "This submission was already reviewed by another officer.",
          ),
        );
        setRejectModalOpen(false);
        refresh();
        return;
      }

      const base = getApiErrorMessage(
        error,
        "Failed to reject this submission.",
      );
      const validation = describeValidationError(error);
      const message =
        validation && !base.includes(validation)
          ? `${base} — ${validation}`
          : base;

      setRejectError(message);
      toast.error(message);
    } finally {
      setIsRejecting(false);
    }
  }

  /* -------------------------------------------------------------- states */

  if (isLoading) {
    return (
      <main className="w-full space-y-4" role="status" aria-live="polite">
        <span className="sr-only">Loading submission…</span>
        <div
          aria-hidden="true"
          className="h-32 animate-pulse rounded-2xl border border-slate-200 bg-white"
        />
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          <div
            aria-hidden="true"
            className="h-[420px] animate-pulse rounded-2xl border border-slate-200 bg-white xl:col-span-7"
          />
          <div
            aria-hidden="true"
            className="h-[420px] animate-pulse rounded-2xl border border-slate-200 bg-white xl:col-span-5"
          />
        </div>
      </main>
    );
  }

  if (!log) {
    return (
      <main className="w-full">
        <section className="mx-auto flex w-full max-w-2xl flex-col items-center rounded-2xl border border-slate-200 bg-white px-5 py-12 text-center shadow-sm">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50">
            <ShieldAlert className="h-7 w-7 text-rose-700" aria-hidden="true" />
          </div>

          <h1 className="mt-4 text-xl font-bold text-[#000098]">
            Submission unavailable
          </h1>
          <p className="mt-2 max-w-md text-sm leading-6 text-slate-600">
            {loadError ??
              "This eco-action log may have been removed, already reviewed, or is outside your assigned sections."}
          </p>

          <div className="mt-6 flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
            <button
              type="button"
              onClick={refresh}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue focus-visible:ring-offset-2"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Try again
            </button>

            <Link
              href="/officer/queue"
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-brand-blue px-4 text-sm font-bold text-white transition-colors hover:bg-brand-blue-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold focus-visible:ring-offset-2"
            >
              <ArrowLeft className="h-4 w-4 text-brand-gold" aria-hidden="true" />
              Back to queue
            </Link>
          </div>
        </section>
      </main>
    );
  }

  const visual = ACTIVITY_VISUALS[log.activityKey] ?? FALLBACK_VISUAL;
  const ActivityIcon = visual.icon;
  const isPending = log.status === "PENDING";
  const isVerified = log.status === "VERIFIED" || log.status === "APPROVED";
  const isLowConfidence = log.aiBand === "LOW";
  const showFlags = log.isDuplicate || isLowConfidence;
  const aiPercentValue = log.aiScore === null ? 0 : Math.round(log.aiScore * 100);
  const hasFlagsOnPhoto = Boolean(photoUrl) && showFlags;
  const viewModified = zoom !== 1 || rotation !== 0;

  /* --------------------------------------------------------------- render */

  return (
    <main className="w-full space-y-4 pb-28 lg:pb-10">
      {/* Header ------------------------------------------------------- */}
      <header className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <Link
              href="/officer/queue"
              className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-500 transition-colors hover:text-brand-blue focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue focus-visible:ring-offset-2"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Verification queue
            </Link>

            <div className="mt-2 flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold text-[#000098]">
                Review submission
                {log.id ? ` #${log.id}` : ""}
              </h1>
              <StatusPill status={log.status} />
            </div>

            <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600">
              Confirm the photograph matches the declared activity, then approve
              or reject the learner&apos;s submission.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-2 rounded-xl border border-brand-gold bg-brand-gold-light px-3 py-2">
              <Sparkles className="h-4 w-4 text-brand-blue" aria-hidden="true" />
              <span className="text-[10px] font-bold uppercase tracking-wide text-slate-600">
                Reward
              </span>
              <span className="text-sm font-extrabold text-brand-blue">
                +{log.points} pts
              </span>
            </div>

            <button
              type="button"
              onClick={refresh}
              disabled={isLoading}
              className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-3 text-sm font-bold text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue focus-visible:ring-offset-2 disabled:opacity-60"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Reload
            </button>

            {log.id && (
              <button
                type="button"
                onClick={() => void copyLogId()}
                aria-label="Copy log ID"
                title="Copy log ID"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-600 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue focus-visible:ring-offset-2"
              >
                <Copy className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-4">
          <Fact icon={User} label="Learner" value={log.learnerName} />
          <Fact icon={Users} label="Section" value={log.sectionName ?? "Not set"} />
          <Fact icon={ActivityIcon} label="Activity" value={log.activityLabel} />
          <Fact
            icon={Clock3}
            label="Submitted"
            value={formatManilaDateTime(log.submittedAt)}
          />
        </div>
      </header>

      {/* Review flags ------------------------------------------------- */}
      {showFlags && (
        <section
          aria-label="Review flags"
          className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4"
        >
          <h2 className="flex items-center gap-2 text-sm font-bold text-amber-900">
            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            Inspect before deciding
          </h2>

          <ul className="mt-2.5 space-y-2">
            {log.isDuplicate && (
              <li className="flex items-start gap-2.5">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-rose-100">
                  <Copy className="h-3.5 w-3.5 text-rose-700" aria-hidden="true" />
                </span>
                <p className="text-xs leading-5 text-rose-900">
                  <span className="font-bold">Duplicate photograph.</span>{" "}
                  Perceptual hashing found a near-match
                  {log.duplicateOfLogId
                    ? ` with log #${log.duplicateOfLogId}`
                    : " with an earlier submission"}
                  .
                </p>
              </li>
            )}

            {isLowConfidence && (
              <li className="flex items-start gap-2.5">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-amber-100">
                  <ShieldAlert
                    className="h-3.5 w-3.5 text-amber-800"
                    aria-hidden="true"
                  />
                </span>
                <p className="text-xs leading-5 text-amber-900">
                  <span className="font-bold">Low AI confidence.</span> Automated
                  screening scored this photo below the review threshold. Confirm
                  the image clearly shows{" "}
                  <span className="font-bold">{log.activityLabel}</span>.
                </p>
              </li>
            )}
          </ul>
        </section>
      )}

      {/* Main grid ---------------------------------------------------- */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Photo inspector ------------------------------------------- */}
        <section className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm xl:col-span-7">
          <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:p-5">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-blue-light">
                <ActivityIcon
                  className="h-5 w-5 text-brand-blue"
                  aria-hidden="true"
                />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-bold text-brand-blue">
                  Photograph evidence
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Check clarity, authenticity, and activity match
                </p>
              </div>
            </div>

            {photoUrl && (
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1">
                  <button
                    type="button"
                    onClick={() =>
                      setZoom((value) =>
                        Math.max(1, Number((value - 0.25).toFixed(2))),
                      )
                    }
                    disabled={zoom <= 1}
                    aria-label="Zoom out"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-700 transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ZoomOut className="h-4 w-4" aria-hidden="true" />
                  </button>

                  <span
                    className="min-w-10 text-center text-[11px] font-bold tabular-nums text-slate-700"
                    aria-live="polite"
                  >
                    {Math.round(zoom * 100)}%
                  </span>

                  <button
                    type="button"
                    onClick={() =>
                      setZoom((value) =>
                        Math.min(2.5, Number((value + 0.25).toFixed(2))),
                      )
                    }
                    disabled={zoom >= 2.5}
                    aria-label="Zoom in"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-700 transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ZoomIn className="h-4 w-4" aria-hidden="true" />
                  </button>

                  <span // divider
                    className="mx-0.5 h-5 w-px bg-slate-200"
                    aria-hidden="true"
                  />

                  <button
                    type="button"
                    onClick={() => setRotation((value) => (value + 90) % 360)}
                    aria-label="Rotate photo 90 degrees"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-700 transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue"
                  >
                    <RotateCw className="h-4 w-4" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    onClick={resetPhotoView}
                    disabled={!viewModified}
                    aria-label="Reset zoom and rotation"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-700 transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  </button>

                  <a
                    href={photoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Open original photo in a new tab"
                    title="Open original"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-700 transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue"
                  >
                    <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  </a>
                </div>

                <button
                  type="button"
                  onClick={openLightbox}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-brand-blue px-3 text-xs font-bold text-white transition-colors hover:bg-brand-blue-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold focus-visible:ring-offset-2"
                >
                  <Expand
                    className="h-3.5 w-3.5 text-brand-gold"
                    aria-hidden="true"
                  />
                  <span className="hidden sm:inline">Full screen</span>
                  <span className="sr-only sm:hidden">Open full screen</span>
                </button>
              </div>
            )}
          </div>

          <div
            className="relative flex min-h-[320px] flex-1 items-center justify-center overflow-hidden bg-[radial-gradient(circle_at_center,#1e293b_0%,#020617_100%)] sm:min-h-[460px]"
            aria-busy={isPhotoLoading}
          >
            {hasFlagsOnPhoto && (
              <div className="pointer-events-none absolute left-3 top-3 z-10 flex flex-wrap gap-1.5">
                {log.isDuplicate && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-white shadow-sm">
                    <Copy className="h-3 w-3" aria-hidden="true" />
                    Duplicate
                  </span>
                )}
                {isLowConfidence && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-amber-950 shadow-sm">
                    <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                    Low confidence
                  </span>
                )}
              </div>
            )}

            {isPhotoLoading ? (
              <div
                className="flex flex-col items-center gap-3 px-5 text-center"
                role="status"
                aria-live="polite"
              >
                <Loader2
                  className="h-8 w-8 animate-spin text-brand-gold"
                  aria-hidden="true"
                />
                <p className="text-sm font-semibold text-white">
                  Securing photo link…
                </p>
                <p className="text-xs text-slate-400">
                  Requesting a temporary signed URL.
                </p>
              </div>
            ) : photoError ? (
              <div className="flex max-w-sm flex-col items-center gap-3 px-5 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white/10">
                  <ImageOff
                    className="h-6 w-6 text-slate-300"
                    aria-hidden="true"
                  />
                </div>
                <p className="text-sm font-semibold text-white">
                  Photo unavailable
                </p>
                <p className="text-xs leading-5 text-slate-300">{photoError}</p>
                <button
                  type="button"
                  onClick={() => void loadPhoto(log.photoUrlHint)}
                  className="mt-1 inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-brand-gold px-4 text-sm font-bold text-slate-950 transition-colors hover:bg-brand-gold-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950"
                >
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  Request a fresh link
                </button>
              </div>
            ) : photoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={photoUrl}
                alt={`Submitted evidence for log ${log.id ?? "unknown"} — ${log.activityLabel}`}
                style={{ transform: `scale(${zoom}) rotate(${rotation}deg)` }}
                className="max-h-[72vh] w-auto max-w-full object-contain transition-transform duration-200"
                decoding="async"
                referrerPolicy="no-referrer"
                onError={() => {
                  setPhotoUrl(null);
                  setPhotoError(
                    "The signed photo link could not be opened. It may have expired — request a fresh link to try again.",
                  );
                }}
              />
            ) : (
              <p className="px-5 text-center text-sm text-slate-300">
                No photograph is attached to this submission.
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-4 py-3 text-xs text-slate-500 sm:px-5">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck
                className="h-3.5 w-3.5 text-emerald-700"
                aria-hidden="true"
              />
              {photoExpiresAt
                ? `Signed link expires ${formatManilaDateTime(photoExpiresAt)}`
                : "Secure, time-limited access"}
            </span>

            {log.aiModel && (
              <span className="font-semibold text-slate-600">
                Model: {log.aiModel}
              </span>
            )}
          </div>
        </section>

        {/* Right column ---------------------------------------------- */}
        <div className="flex min-w-0 flex-col gap-4 xl:col-span-5">
          {/* AI screening ------------------------------------------- */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                AI screening
              </h2>
              <BandPill band={log.aiBand} />
            </div>

            <div className="mt-3 flex flex-wrap items-end justify-between gap-2">
              <p className="text-3xl font-black tabular-nums text-brand-blue">
                {log.aiScore === null
                  ? "Not scored"
                  : `${Math.round(log.aiScore * 100)}%`}
              </p>
              {log.aiScore !== null && (
                <p className="text-xs font-medium text-slate-500">
                  Raw score {log.aiScore.toFixed(3)}
                </p>
              )}
            </div>

            {log.aiScore !== null ? (
              <>
                <div
                  className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-100"
                  role="progressbar"
                  aria-label="AI confidence score"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={aiPercentValue}
                  aria-valuetext={`${aiPercentValue} percent confidence`}
                >
                  <div
                    className={`h-full rounded-full transition-[width] ${
                      log.aiBand === "HIGH"
                        ? "bg-ai-high"
                        : log.aiBand === "MEDIUM"
                          ? "bg-ai-medium"
                          : "bg-ai-low"
                    }`}
                    style={{ width: `${Math.max(4, aiPercentValue)}%` }}
                  />
                </div>

                <div className="mt-2 flex items-center justify-between text-[11px] font-semibold text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    <span
                      className="h-1.5 w-1.5 rounded-full bg-ai-low"
                      aria-hidden="true"
                    />
                    Low
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span
                      className="h-1.5 w-1.5 rounded-full bg-ai-medium"
                      aria-hidden="true"
                    />
                    Medium
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span
                      className="h-1.5 w-1.5 rounded-full bg-ai-high"
                      aria-hidden="true"
                    />
                    High
                  </span>
                </div>
              </>
            ) : (
              <p className="mt-3 rounded-xl bg-slate-50 p-3 text-xs leading-5 text-slate-600">
                Automated screening has not produced a score for this log. Rely
                on your own inspection of the photograph.
              </p>
            )}

            {log.aiLabels.length > 0 && (
              <div className="mt-4">
                <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                  Detected labels
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {log.aiLabels.map((label) => (
                    <span
                      key={label}
                      className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700"
                    >
                      {label}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-100 pt-3 text-[11px] font-semibold text-slate-500">
              {log.aiModel && <span>Model: {log.aiModel}</span>}
              {log.aiStatus && <span>Status: {log.aiStatus}</span>}
              {!log.aiModel && !log.aiStatus && <span>No model metadata</span>}
            </div>
          </section>

          {/* Reflection -------------------------------------------- */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <h2 className="text-base font-bold text-brand-blue">
              Learner reflection
            </h2>

            <p
              className={`mt-3 rounded-xl border p-3 text-sm leading-6 ${
                log.description
                  ? "border-slate-200 bg-slate-50 text-slate-700"
                  : "border-dashed border-slate-200 bg-white italic text-slate-400"
              }`}
            >
              {log.description ?? "No description was provided."}
            </p>

            <dl className="mt-3 divide-y divide-slate-100">
              <MetaRow icon={ActivityIcon} label="Activity">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold ${visual.chipBg} ${visual.chipText} ${visual.chipBorder}`}
                >
                  <ActivityIcon className="h-3.5 w-3.5" aria-hidden="true" />
                  {log.activityLabel}
                </span>
              </MetaRow>

              <MetaRow icon={CalendarDays} label="Activity date">
                {formatManilaDateTime(log.activityDate)}
              </MetaRow>

              <MetaRow icon={Users} label="Endorsements">
                <span className="tabular-nums">{log.endorsementCount}</span>
              </MetaRow>

              <MetaRow icon={FileText} label="Log reference">
                {log.id ? `#${log.id}` : "Not assigned"}
              </MetaRow>
            </dl>
          </section>

          {/* Decision ---------------------------------------------- */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base font-bold text-brand-blue">Decision</h2>
              {isPending ? (
                <span className="text-[11px] font-bold tabular-nums text-slate-500">
                  {confirmedCount}/{REVIEW_CHECKS.length} confirmed
                </span>
              ) : null}
            </div>

            {isPending ? (
              <>
                <p className="mt-1 text-xs leading-5 text-slate-600">
                  Confirm each check, then approve or reject this submission.
                </p>

                <ul className="mt-3 space-y-2">
                  {REVIEW_CHECKS.map((label, index) => (
                    <li key={label}>
                      <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3 transition-colors hover:bg-slate-50 focus-within:border-brand-blue focus-within:ring-2 focus-within:ring-brand-blue/20">
                        <input
                          type="checkbox"
                          checked={checks[index] ?? false}
                          onChange={() => toggleCheck(index)}
                          disabled={isApproving || isRejecting}
                          className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border-slate-300 accent-[#000098] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue focus-visible:ring-offset-1"
                        />
                        <span className="text-xs font-semibold leading-5 text-slate-700">
                          {label}
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>

                {!allConfirmed && (
                  <p className="mt-2 text-[11px] font-semibold text-amber-700">
                    Confirm all {REVIEW_CHECKS.length} checks to enable approval.
                  </p>
                )}

                {actionError && (
                  <div
                    role="alert"
                    className="mt-3 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3"
                  >
                    <AlertTriangle
                      className="mt-0.5 h-4 w-4 shrink-0 text-rose-700"
                      aria-hidden="true"
                    />
                    <p className="text-xs leading-5 text-rose-800">
                      {actionError}
                    </p>
                  </div>
                )}

                <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => void handleApprove()}
                    disabled={
                      isApproving || isRejecting || !log.id || !allConfirmed
                    }
                    className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-brand-blue px-4 text-sm font-bold text-white shadow-sm transition-colors hover:bg-brand-blue-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {isApproving ? (
                      <Loader2
                        className="h-4 w-4 animate-spin text-brand-gold"
                        aria-hidden="true"
                      />
                    ) : (
                      <CheckCircle2
                        className="h-4 w-4 text-brand-gold"
                        aria-hidden="true"
                      />
                    )}
                    {isApproving ? "Approving…" : `Approve +${log.points} pts`}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setRejectError(null);
                      setRejectModalOpen(true);
                    }}
                    disabled={isApproving || isRejecting || !log.id}
                    className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border-2 border-rose-600 bg-white px-4 text-sm font-bold text-rose-700 transition-colors hover:bg-rose-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <XCircle className="h-4 w-4" aria-hidden="true" />
                    Reject
                  </button>
                </div>

                <p className="mt-2.5 text-[11px] leading-5 text-slate-500">
                  Approving awards +{log.points} Eco-Points to the learner and
                  updates their section garden.
                </p>
              </>
            ) : (
              <div
                className={`mt-3 rounded-xl border p-3.5 ${
                  isVerified
                    ? "border-emerald-200 bg-emerald-50"
                    : "border-rose-200 bg-rose-50"
                }`}
              >
                <p
                  className={`text-xs font-bold uppercase tracking-wide ${
                    isVerified ? "text-emerald-800" : "text-rose-800"
                  }`}
                >
                  {isVerified
                    ? "Verified by an officer"
                    : "Rejected by an officer"}
                </p>

                {log.rejectionReason && (
                  <p className="mt-1.5 text-sm font-bold text-slate-900">
                    Reason: {humanize(log.rejectionReason)}
                  </p>
                )}

                {log.rejectionNote && (
                  <p className="mt-1 text-xs leading-5 text-slate-700">
                    {log.rejectionNote}
                  </p>
                )}

                <p className="mt-1.5 text-xs text-slate-600">
                  {log.reviewedAt
                    ? `Reviewed ${formatManilaDateTime(log.reviewedAt)}`
                    : "Review time not recorded"}
                  {log.reviewedByName ? ` by ${log.reviewedByName}` : ""}
                </p>

                <p className="mt-2.5 text-[11px] font-semibold text-slate-500">
                  This submission is closed. No further action is required.
                </p>
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Mobile decision bar ------------------------------------------ */}
      {isPending && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 px-3 pb-[max(0.625rem,env(safe-area-inset-bottom))] pt-2.5 shadow-[0_-10px_28px_-20px_rgba(15,23,42,0.45)] backdrop-blur lg:hidden">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setRejectError(null);
                setRejectModalOpen(true);
              }}
              disabled={isApproving || isRejecting || !log.id}
              className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border-2 border-rose-600 bg-white px-3 text-sm font-bold text-rose-700 transition-colors hover:bg-rose-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600 focus-visible:ring-offset-2 disabled:opacity-60"
            >
              <XCircle className="h-4 w-4" aria-hidden="true" />
              Reject
            </button>

            <button
              type="button"
              onClick={() => void handleApprove()}
              disabled={isApproving || isRejecting || !log.id || !allConfirmed}
              className="inline-flex min-h-11 flex-[1.5] items-center justify-center gap-1.5 rounded-xl bg-brand-blue px-3 text-sm font-bold text-white transition-colors hover:bg-brand-blue-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold focus-visible:ring-offset-2 disabled:opacity-50"
            >
              {isApproving ? (
                <Loader2
                  className="h-4 w-4 animate-spin text-brand-gold"
                  aria-hidden="true"
                />
              ) : (
                <CheckCircle2
                  className="h-4 w-4 text-brand-gold"
                  aria-hidden="true"
                />
              )}
              {isApproving ? "Approving…" : `Approve +${log.points}`}
            </button>
          </div>
        </div>
      )}

      {/* Lightbox ----------------------------------------------------- */}
      {lightboxOpen && photoUrl && (
        <div
          ref={lightboxRef}
          role="dialog"
          aria-modal="true"
          aria-label={`Full size evidence for log ${log.id ?? ""}`}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/95 p-3 sm:p-6"
          onClick={closeLightbox}
        >
          <button
            ref={lightboxCloseRef}
            type="button"
            onClick={closeLightbox}
            aria-label="Close full screen preview"
            className="absolute right-3 top-3 z-10 inline-flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold sm:right-5 sm:top-5"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>

          <div
            className="absolute bottom-4 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1 rounded-full bg-white/10 p-1 backdrop-blur"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              onClick={() =>
                setLightboxZoom((value) =>
                  Math.max(1, Number((value - 0.25).toFixed(2))),
                )
              }
              disabled={lightboxZoom <= 1}
              aria-label="Zoom out in full screen"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full text-white transition-colors hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold disabled:opacity-40"
            >
              <ZoomOut className="h-4 w-4" aria-hidden="true" />
            </button>

            <span className="min-w-12 text-center text-xs font-bold tabular-nums text-white">
              {Math.round(lightboxZoom * 100)}%
            </span>

            <button
              type="button"
              onClick={() =>
                setLightboxZoom((value) =>
                  Math.min(3, Number((value + 0.25).toFixed(2))),
                )
              }
              disabled={lightboxZoom >= 3}
              aria-label="Zoom in in full screen"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full text-white transition-colors hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold disabled:opacity-40"
            >
              <ZoomIn className="h-4 w-4" aria-hidden="true" />
            </button>

            <span className="mx-1 h-5 w-px bg-white/20" aria-hidden="true" />

            <button
              type="button"
              onClick={() => setLightboxZoom(1)}
              disabled={lightboxZoom === 1}
              aria-label="Reset full screen zoom"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full text-white transition-colors hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold disabled:opacity-40"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={photoUrl}
            alt={`Full size evidence for log ${log.id ?? ""}`}
            style={{ transform: `scale(${lightboxZoom})` }}
            className="max-h-[88vh] max-w-full rounded-lg object-contain shadow-2xl transition-transform duration-200"
            onClick={(event) => event.stopPropagation()}
            referrerPolicy="no-referrer"
          />
        </div>
      )}

      {/* Reject modal -------------------------------------------------- */}
      {rejectModalOpen && (
        <div
          className="fixed inset-0 z-[100] flex items-end justify-center overflow-y-auto bg-slate-950/70 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={(event) => {
            if (event.target === event.currentTarget && !isRejecting) {
              closeRejectModal();
            }
          }}
        >
          <div
            ref={rejectModalRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="reject-dialog-title"
            className="w-full max-w-md rounded-t-2xl border border-slate-200 bg-white shadow-2xl sm:rounded-2xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 p-4 sm:p-5">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50">
                  <XCircle
                    className="h-5 w-5 text-rose-700"
                    aria-hidden="true"
                  />
                </div>
                <div className="min-w-0">
                  <h2
                    id="reject-dialog-title"
                    className="text-base font-bold text-brand-blue"
                  >
                    Reject submission
                    {log.id ? ` #${log.id}` : ""}
                  </h2>
                  <p className="mt-0.5 text-xs leading-5 text-slate-600">
                    Choose a clear reason so the learner knows what to fix.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={closeRejectModal}
                disabled={isRejecting}
                aria-label="Close rejection dialog"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue disabled:opacity-50"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleConfirmReject} noValidate>
              <div className="space-y-4 p-4 sm:p-5">
                <div>
                  <label
                    htmlFor="reject-reason"
                    className="block text-xs font-bold uppercase tracking-wide text-slate-700"
                  >
                    Rejection reason
                  </label>
                  <select
                    ref={rejectSelectRef}
                    id="reject-reason"
                    value={selectedReason}
                    onChange={(event) => setSelectedReason(event.target.value)}
                    disabled={isRejecting}
                    className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-900 outline-none transition focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/20 disabled:bg-slate-50"
                  >
                    {REASON_OPTIONS.map((reason) => (
                      <option key={reason} value={reason}>
                        {reason}
                      </option>
                    ))}
                  </select>

                  {selectedReason === "Other" && (
                    <p className="mt-1.5 text-[11px] font-semibold text-amber-700">
                      A short note is required so the learner knows what to
                      correct.
                    </p>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between gap-3">
                    <label
                      htmlFor="reject-note"
                      className="block text-xs font-bold uppercase tracking-wide text-slate-700"
                    >
                      Officer note (optional)
                    </label>
                    <span className="text-[11px] font-semibold tabular-nums text-slate-500">
                      {rejectionNote.length}/255
                    </span>
                  </div>
                  <textarea
                    id="reject-note"
                    rows={3}
                    maxLength={255}
                    value={rejectionNote}
                    disabled={isRejecting}
                    onChange={(event) => setRejectionNote(event.target.value)}
                    placeholder="Add constructive guidance for the learner…"
                    className="mt-1.5 w-full resize-y rounded-xl border border-slate-300 bg-white p-3 text-sm text-slate-900 outline-none transition focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/20 disabled:bg-slate-50"
                  />
                </div>

                {rejectError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3"
                  >
                    <AlertTriangle
                      className="mt-0.5 h-4 w-4 shrink-0 text-rose-700"
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-rose-900">
                        The server rejected this request
                      </p>
                      <p className="mt-0.5 break-words text-xs leading-5 text-rose-800">
                        {rejectError}
                      </p>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-col-reverse gap-2 border-t border-slate-100 p-4 sm:flex-row sm:justify-end sm:p-5">
                <button
                  type="button"
                  onClick={closeRejectModal}
                  disabled={isRejecting}
                  className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue focus-visible:ring-offset-2 disabled:opacity-60"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={isRejecting}
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-rose-600 px-5 text-sm font-bold text-white transition-colors hover:bg-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isRejecting ? (
                    <Loader2
                      className="h-4 w-4 animate-spin"
                      aria-hidden="true"
                    />
                  ) : (
                    <XCircle className="h-4 w-4" aria-hidden="true" />
                  )}
                  {isRejecting ? "Rejecting…" : "Confirm rejection"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}