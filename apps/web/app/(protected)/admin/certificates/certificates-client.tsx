"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  AlertCircle,
  Award,
  CalendarDays,
  Download,
  Eye,
  FileBadge2,
  Loader2,
  RefreshCw,
  Sparkles,
  Trophy,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { apiDownloadFile, apiFetch, ApiError } from "@/lib/api";

type DataRecord = Record<string, unknown>;
type RankingBasis = "TOTAL_POINTS" | "PER_LEARNER";
type RankingView = "WINNERS" | "STANDINGS";

type RankingRow = {
  key: string;
  sectionName: string;
  gradeLevel: number | null;
  schoolYear: string | null;
  placement: number | null;
  totalPoints: number;
  perLearnerPoints: number | null;
  verifiedLogsCount: number | null;
  activeLearners: number | null;
  participatingLearners: number | null;
};

type RankingPreview = {
  month: string | null;
  rankingBasis: string | null;
  topN: number | null;
  winners: RankingRow[];
  standings: RankingRow[];
};

type CertificateItem = {
  key: string;
  id: string | null;
  certificateNo: string | null;
  sectionName: string;
  periodMonth: string | null;
  placement: number | null;
  totalPoints: number | null;
  rankingBasis: string | null;
  revision: number;
  generatedAt: string | null;
};

const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

const RANKING_VIEWS = [
  { value: "WINNERS" as const, label: "Top winners", icon: Trophy },
  { value: "STANDINGS" as const, label: "All standings", icon: Users },
];

const EMPTY_ROWS: RankingRow[] = [];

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

function currentManilaMonth(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date());

  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;

  if (year && month) return `${year}-${month}`;

  return new Date().toISOString().slice(0, 7);
}

function formatMonthLabel(value: string | null | undefined): string {
  if (!value) return "—";

  const match = /^(\d{4})-(\d{2})/.exec(value.trim());
  if (!match) return value;

  const year = Number(match[1]);
  const month = Number(match[2]);

  if (month < 1 || month > 12) return value;

  const date = new Date(Date.UTC(year, month - 1, 1, 12));

  return new Intl.DateTimeFormat("en-PH", {
    month: "long",
    year: "numeric",
    timeZone: "Asia/Manila",
  }).format(date);
}

function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";

  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return value;

  return new Intl.DateTimeFormat("en-PH", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Manila",
  }).format(date);
}

function formatPoints(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "—";
  }

  return new Intl.NumberFormat("en-PH", {
    maximumFractionDigits: 1,
  }).format(value);
}

function formatBasis(value: string | null | undefined): string {
  const normalized = (value ?? "").toUpperCase();

  if (normalized === "TOTAL_POINTS") return "Total points";
  if (normalized === "PER_LEARNER") return "Points per learner";
  if (!value) return "—";

  return value
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b[a-z]/gi, (letter) => letter.toUpperCase());
}

function describeRankingRow(row: RankingRow): string {
  const parts: string[] = [];

  if (row.gradeLevel !== null) {
    parts.push(`Grade ${row.gradeLevel}`);
  }

  if (row.schoolYear) {
    parts.push(row.schoolYear);
  }

  if (row.activeLearners !== null) {
    parts.push(
      `${row.activeLearners} active ${
        row.activeLearners === 1 ? "learner" : "learners"
      }`,
    );
  }

  return parts.join(" · ") || "Section";
}

function safeFileSegment(value: string): string {
  const cleaned = value
    .replace(/\.pdf$/i, "")
    .replace(/[^a-z0-9._-]+/gi, "-")
    .replace(/-+/g, "-")
    .replace(/^[-_.]+|[-_.]+$/g, "");

  return cleaned || "certificate";
}

function getApiErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError && error.detail) {
    return error.detail;
  }

  if (isRecord(error)) {
    for (const field of ["detail", "title", "message"] as const) {
      const message = getText(error[field]);
      if (message) return message;
    }
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  return fallback;
}

function normalizeRankingRow(
  value: unknown,
  index: number,
): RankingRow | null {
  if (!isRecord(value)) return null;

  const sectionId = getText(value.section_id) ?? getText(value.id);
  const sectionName = getText(value.section_name) ?? getText(value.name);

  if (!sectionName && !sectionId) return null;

  const placement = toFiniteNumber(
    value.placement ??
      value.rank_position ??
      value.rank ??
      value.position,
  );

  return {
    key: `${sectionId ?? sectionName}-${placement ?? index}`,
    sectionName: sectionName ?? `Section ${sectionId}`,
    gradeLevel: toFiniteNumber(value.grade_level) ?? null,
    schoolYear: getText(value.school_year),
    placement: placement ?? null,
    totalPoints: toFiniteNumber(value.total_points ?? value.points) ?? 0,
    perLearnerPoints:
      toFiniteNumber(
        value.per_learner_points ?? value.points_per_learner,
      ) ?? null,
    verifiedLogsCount:
      toFiniteNumber(
        value.verified_logs_count ?? value.verified_log_count,
      ) ?? null,
    activeLearners: toFiniteNumber(value.active_learners) ?? null,
    participatingLearners:
      toFiniteNumber(value.participating_learners) ?? null,
  };
}

function normalizeRankingRows(value: unknown): RankingRow[] {
  if (!Array.isArray(value)) return [];

  return value
    .map((item, index) => normalizeRankingRow(item, index))
    .filter((row): row is RankingRow => row !== null);
}

function normalizeRankingResponse(value: unknown): RankingPreview {
  if (Array.isArray(value)) {
    const rows = normalizeRankingRows(value);

    return {
      month: null,
      rankingBasis: null,
      topN: null,
      winners: rows,
      standings: rows,
    };
  }

  const root = isRecord(value) ? value : {};
  const data = isRecord(root.data) ? root.data : root;

  let winners = normalizeRankingRows(
    data.winners ?? root.winners,
  );
  let standings = normalizeRankingRows(
    data.standings ?? root.standings,
  );

  if (winners.length === 0 && standings.length === 0) {
    const legacyItems = data.items ?? root.items;

    if (Array.isArray(legacyItems)) {
      const rows = normalizeRankingRows(legacyItems);
      winners = rows;
      standings = rows;
    }
  }

  return {
    month: getText(data.month ?? root.month),
    rankingBasis: getText(
      data.ranking_basis ?? root.ranking_basis,
    ),
    topN: toFiniteNumber(data.top_n ?? root.top_n) ?? null,
    winners,
    standings,
  };
}

function normalizeCertificate(
  value: unknown,
  index: number,
): CertificateItem | null {
  if (!isRecord(value)) return null;

  const id =
    getText(value.certificate_id) ?? getText(value.id);

  const certificateNo =
    getText(value.certificate_no) ??
    getText(value.certificate_number);

  const sectionName =
    getText(value.section_name) ??
    getText(value.section) ??
    "Unnamed section";

  if (!id && !certificateNo && !sectionName) {
    return null;
  }

  return {
    key: id ?? certificateNo ?? `${sectionName}-${index}`,
    id,
    certificateNo,
    sectionName,
    periodMonth:
      getText(value.period_month) ?? getText(value.month),
    placement:
      toFiniteNumber(
        value.placement ??
          value.rank_position ??
          value.rank,
      ) ?? null,
    totalPoints:
      toFiniteNumber(value.total_points ?? value.points) ??
      null,
    rankingBasis:
      getText(value.ranking_basis) ?? getText(value.basis),
    revision: toFiniteNumber(value.revision) ?? 1,
    generatedAt:
      getText(value.generated_at) ?? getText(value.created_at),
  };
}

function normalizeCertificatesResponse(value: unknown): {
  items: CertificateItem[];
  total: number;
} {
  let rawItems: unknown[] = [];

  if (Array.isArray(value)) {
    rawItems = value;
  } else if (isRecord(value)) {
    for (const key of [
      "items",
      "certificates",
      "generated",
      "results",
      "data",
    ] as const) {
      const candidate = value[key];

      if (Array.isArray(candidate)) {
        rawItems = candidate;
        break;
      }
    }

    if (rawItems.length === 0 && isRecord(value.data)) {
      return normalizeCertificatesResponse(value.data);
    }
  }

  const items = rawItems
    .map((item, index) => normalizeCertificate(item, index))
    .filter(
      (item): item is CertificateItem => item !== null,
    );

  let total = items.length;

  if (isRecord(value)) {
    total =
      toFiniteNumber(value.total) ??
      toFiniteNumber(value.count) ??
      total;
  }

  return {
    items,
    total: Math.max(0, Math.trunc(total)),
  };
}

function RankBadge({ placement }: { placement: number }) {
  const tone =
    placement === 1
      ? "border-brand-gold bg-brand-gold text-slate-950"
      : placement === 2
        ? "border-slate-300 bg-slate-100 text-slate-800"
        : placement === 3
          ? "border-amber-300 bg-amber-100 text-amber-950"
          : "border-brand-blue/10 bg-brand-blue-light text-brand-blue";

  return (
    <span
      className={`inline-flex h-8 min-w-8 items-center justify-center rounded-lg border px-2 text-sm font-black tabular-nums ${tone}`}
    >
      #{placement}
    </span>
  );
}

export default function AdminCertificatesPage() {
  const [month, setMonth] = useState<string>(() =>
    currentManilaMonth(),
  );
  const [rankingBasis, setRankingBasis] =
    useState<RankingBasis>("TOTAL_POINTS");
  const [topNInput, setTopNInput] = useState("3");
  const [appliedTopN, setAppliedTopN] = useState(3);
  const [reissue, setReissue] = useState(false);

  const [preview, setPreview] = useState<RankingPreview | null>(
    null,
  );
  const [certificates, setCertificates] = useState<
    CertificateItem[]
  >([]);
  const [certsTotal, setCertsTotal] = useState(0);

  const [isPreviewLoading, setIsPreviewLoading] =
    useState(false);
  const [isCertsLoading, setIsCertsLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(
    null,
  );
  const [certsError, setCertsError] = useState<string | null>(
    null,
  );

  const [refreshToken, setRefreshToken] = useState(0);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isZipping, setIsZipping] = useState(false);
  const [downloadingId, setDownloadingId] = useState<
    string | null
  >(null);
  const [activeView, setActiveView] =
    useState<RankingView>("WINNERS");

  const trimmedTopN = topNInput.trim();
  const parsedTopN = Number.parseInt(trimmedTopN, 10);
  const isTopNValid =
    /^\d{1,2}$/.test(trimmedTopN) &&
    parsedTopN >= 1 &&
    parsedTopN <= 10;
  const isMonthValid = MONTH_PATTERN.test(month);

  const winners = preview?.winners ?? EMPTY_ROWS;
  const standings = preview?.standings ?? EMPTY_ROWS;
  const visibleRows =
    activeView === "WINNERS" ? winners : standings;
  const topSection = winners[0] ?? standings[0] ?? null;

  const basisLabel = formatBasis(
    preview?.rankingBasis ?? rankingBasis,
  );

  useEffect(() => {
    if (!isTopNValid) return;

    const timeout = window.setTimeout(() => {
      setAppliedTopN(parsedTopN);
    }, 300);

    return () => window.clearTimeout(timeout);
  }, [topNInput, isTopNValid, parsedTopN]);

  useEffect(() => {
    if (!isMonthValid) {
      setPreview(null);
      setCertificates([]);
      setCertsTotal(0);
      setPreviewError(null);
      setCertsError(null);
      setIsPreviewLoading(false);
      setIsCertsLoading(false);
      return;
    }

    let isActive = true;

    setIsPreviewLoading(true);
    setIsCertsLoading(true);
    setPreviewError(null);
    setCertsError(null);

    async function loadData() {
      const [rankingResult, certificatesResult] =
        await Promise.allSettled([
          apiFetch<unknown>("/admin/certificates/ranking", {
            params: {
              month,
              ranking_basis: rankingBasis,
              top_n: appliedTopN,
            },
          }),
          apiFetch<unknown>("/admin/certificates", {
            params: { month },
          }),
        ]);

      if (!isActive) return;

      if (rankingResult.status === "fulfilled") {
        setPreview(normalizeRankingResponse(rankingResult.value));
      } else {
        setPreview(null);
        setPreviewError(
          getApiErrorMessage(
            rankingResult.reason,
            "Unable to load the ranking preview.",
          ),
        );
      }

      setIsPreviewLoading(false);

      if (certificatesResult.status === "fulfilled") {
        const page = normalizeCertificatesResponse(
          certificatesResult.value,
        );

        setCertificates(page.items);
        setCertsTotal(page.total);
      } else {
        setCertificates([]);
        setCertsTotal(0);
        setCertsError(
          getApiErrorMessage(
            certificatesResult.reason,
            "Unable to load issued certificates.",
          ),
        );
      }

      setIsCertsLoading(false);
    }

    void loadData();

    return () => {
      isActive = false;
    };
  }, [
    month,
    rankingBasis,
    appliedTopN,
    refreshToken,
    isMonthValid,
  ]);

  function refreshAll() {
    setRefreshToken((current) => current + 1);
  }

  async function handleGenerate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (isGenerating) return;

    if (!isMonthValid) {
      toast.error("Choose a valid certificate month.");
      return;
    }

    if (!isTopNValid) {
      toast.error(
        "Top N must be a whole number from 1 to 10.",
      );
      return;
    }

    setIsGenerating(true);

    try {
      const response = await apiFetch<unknown>(
        "/admin/certificates/generate",
        {
          method: "POST",
          body: {
            month,
            ranking_basis: rankingBasis,
            top_n: parsedTopN,
            reissue,
          },
        },
      );

      const generatedPage =
        normalizeCertificatesResponse(response);
      const generatedCount = generatedPage.items.length;

      toast.success(
        generatedCount > 0
          ? `Generated ${generatedCount} ${
              generatedCount === 1
                ? "certificate"
                : "certificates"
            } for ${formatMonthLabel(month)}.`
          : `Certificate generation completed for ${formatMonthLabel(month)}.`,
      );

      setReissue(false);
      refreshAll();
    } catch (error: unknown) {
      toast.error(
        getApiErrorMessage(
          error,
          "Certificate generation failed. Please try again.",
        ),
      );
    } finally {
      setIsGenerating(false);
    }
  }

  async function handleDownloadZip() {
    if (!isMonthValid) {
      toast.error("Choose a valid certificate month.");
      return;
    }

    if (isZipping) return;

    if (certsError) {
      toast.error(
        "The certificate list is unavailable. Refresh before downloading the ZIP.",
      );
      return;
    }

    if (certificates.length === 0) {
      toast.error(
        `No certificates have been issued for ${formatMonthLabel(month)} yet.`,
      );
      return;
    }

    setIsZipping(true);

    try {
      await apiDownloadFile(
        "/admin/certificates/download",
        `GCE-certificates-${month}.zip`,
        { month },
      );

      toast.success(
        `Downloaded the ${formatMonthLabel(month)} certificate archive.`,
      );
    } catch (error: unknown) {
      toast.error(
        getApiErrorMessage(
          error,
          "The certificate ZIP could not be downloaded.",
        ),
      );
    } finally {
      setIsZipping(false);
    }
  }

  async function handleDownloadCertificate(
    certificate: CertificateItem,
  ) {
    if (!certificate.id) {
      toast.error(
        "This certificate does not expose a downloadable certificate ID.",
      );
      return;
    }

    if (downloadingId !== null) return;

    setDownloadingId(certificate.id);

    const baseName =
      certificate.certificateNo ??
      `GCE-${certificate.periodMonth ?? month}-${certificate.sectionName}-R${certificate.revision}`;

    try {
      await apiDownloadFile(
        `/admin/certificates/${encodeURIComponent(
          certificate.id,
        )}/download`,
        `${safeFileSegment(baseName)}.pdf`,
      );

      toast.success(
        `Downloaded the certificate PDF for ${certificate.sectionName}.`,
      );
    } catch (error: unknown) {
      toast.error(
        getApiErrorMessage(
          error,
          "The certificate PDF could not be downloaded.",
        ),
      );
    } finally {
      setDownloadingId(null);
    }
  }

  return (
    <main className="w-full space-y-5 pb-8">
      <header className="flex w-full flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-500">
            Recognition · Monthly awards
          </p>
          <h1 className="mt-1 text-2xl font-bold text-[#000098]">
            Monthly Eco-Certificates
          </h1>
          <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-600">
            Preview section rankings, generate official PDF certificates,
            and download the month&apos;s recognition archive.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleDownloadZip()}
          disabled={isZipping || !isMonthValid || isCertsLoading}
          className="inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-brand-gold px-4 text-sm font-bold text-slate-950 shadow-sm transition-colors hover:bg-brand-gold-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
        >
          {isZipping ? (
            <Loader2
              className="h-4 w-4 animate-spin text-brand-blue"
              aria-hidden="true"
            />
          ) : (
            <Download
              className="h-4 w-4 text-brand-blue"
              aria-hidden="true"
            />
          )}
          {isZipping
            ? "Preparing ZIP…"
            : "Download monthly ZIP"}
        </button>
      </header>

      <div className="grid w-full grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <section
          aria-labelledby="generate-certificates-title"
          className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
        >
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-blue-light">
              <Award
                className="h-5 w-5 text-brand-blue"
                aria-hidden="true"
              />
            </div>
            <div className="min-w-0">
              <h2
                id="generate-certificates-title"
                className="text-base font-bold text-brand-blue"
              >
                Generate certificates
              </h2>
              <p className="mt-1 text-xs leading-5 text-slate-500">
                Choose the month, ranking method, and number of top
                sections to recognize.
              </p>
            </div>
          </div>

          <form
            onSubmit={handleGenerate}
            noValidate
            className="mt-5 space-y-4"
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="certificate-month"
                  className="block text-xs font-bold uppercase tracking-wide text-slate-700"
                >
                  Certificate month{" "}
                  <span className="text-rose-600">*</span>
                </label>
                <input
                  id="certificate-month"
                  type="month"
                  required
                  value={month}
                  disabled={isGenerating}
                  aria-invalid={!isMonthValid}
                  aria-describedby={
                    !isMonthValid
                      ? "certificate-month-error"
                      : "certificate-month-hint"
                  }
                  onChange={(event) =>
                    setMonth(event.target.value)
                  }
                  className={`mt-1.5 min-h-11 w-full rounded-xl border bg-white px-3 text-sm text-slate-900 outline-none transition disabled:bg-slate-50 ${
                    !isMonthValid
                      ? "border-rose-400 focus:border-rose-500 focus:ring-2 focus:ring-rose-200"
                      : "border-slate-300 focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/20"
                  }`}
                />
                {!isMonthValid ? (
                  <p
                    id="certificate-month-error"
                    className="mt-1 flex items-start gap-1.5 text-xs font-medium text-rose-700"
                  >
                    <AlertCircle
                      className="mt-0.5 h-3.5 w-3.5 shrink-0"
                      aria-hidden="true"
                    />
                    Choose a valid month.
                  </p>
                ) : (
                  <p
                    id="certificate-month-hint"
                    className="mt-1 text-[11px] text-slate-500"
                  >
                    Certificates are issued for this period.
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="ranking-basis"
                  className="block text-xs font-bold uppercase tracking-wide text-slate-700"
                >
                  Ranking basis
                </label>
                <select
                  id="ranking-basis"
                  value={rankingBasis}
                  disabled={isGenerating}
                  onChange={(event) =>
                    setRankingBasis(
                      event.target.value as RankingBasis,
                    )
                  }
                  className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none transition focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/20 disabled:bg-slate-50"
                >
                  <option value="TOTAL_POINTS">
                    Total eco-points
                  </option>
                  <option value="PER_LEARNER">
                    Points per learner
                  </option>
                </select>
                <p className="mt-1 text-[11px] text-slate-500">
                  How sections are ordered for this award cycle.
                </p>
              </div>

              <div>
                <label
                  htmlFor="top-n"
                  className="block text-xs font-bold uppercase tracking-wide text-slate-700"
                >
                  Top sections{" "}
                  <span className="text-rose-600">*</span>
                </label>
                <input
                  id="top-n"
                  type="number"
                  min={1}
                  max={10}
                  step={1}
                  inputMode="numeric"
                  value={topNInput}
                  disabled={isGenerating}
                  aria-invalid={!isTopNValid}
                  aria-describedby={
                    !isTopNValid
                      ? "top-n-error"
                      : "top-n-hint"
                  }
                  onChange={(event) =>
                    setTopNInput(event.target.value)
                  }
                  className={`mt-1.5 min-h-11 w-full rounded-xl border bg-white px-3 text-sm text-slate-900 outline-none transition disabled:bg-slate-50 ${
                    !isTopNValid
                      ? "border-rose-400 focus:border-rose-500 focus:ring-2 focus:ring-rose-200"
                      : "border-slate-300 focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/20"
                  }`}
                />
                {!isTopNValid ? (
                  <p
                    id="top-n-error"
                    className="mt-1 flex items-start gap-1.5 text-xs font-medium text-rose-700"
                  >
                    <AlertCircle
                      className="mt-0.5 h-3.5 w-3.5 shrink-0"
                      aria-hidden="true"
                    />
                    Enter a whole number from 1 to 10.
                  </p>
                ) : (
                  <p
                    id="top-n-hint"
                    className="mt-1 text-[11px] text-slate-500"
                  >
                    The top {parsedTopN} section
                    {parsedTopN === 1 ? "" : "s"} will receive
                    certificates.
                  </p>
                )}
              </div>

              <div className="flex items-end">
                <label
                  htmlFor="reissue-certificates"
                  className="flex w-full cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 transition-colors hover:bg-slate-100"
                >
                  <input
                    id="reissue-certificates"
                    type="checkbox"
                    checked={reissue}
                    disabled={isGenerating}
                    onChange={(event) =>
                      setReissue(event.target.checked)
                    }
                    className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 accent-[#000098]"
                  />
                  <span className="min-w-0">
                    <span className="block text-sm font-bold text-slate-800">
                      Reissue certificates
                    </span>
                    <span className="mt-0.5 block text-[11px] leading-5 text-slate-600">
                      Increment the revision for sections that
                      already have a certificate this month.
                    </span>
                  </span>
                </label>
              </div>
            </div>

            <div className="flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs leading-5 text-slate-500">
                Top{" "}
                <span className="font-bold text-slate-700">
                  {isTopNValid ? parsedTopN : "—"}
                </span>{" "}
                section
                {isTopNValid && parsedTopN === 1 ? "" : "s"} by{" "}
                <span className="font-bold text-slate-700">
                  {basisLabel.toLowerCase()}
                </span>
                .
              </p>

              <button
                type="submit"
                disabled={isGenerating}
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-brand-blue px-5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-brand-blue-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
              >
                {isGenerating ? (
                  <Loader2
                    className="h-4 w-4 animate-spin text-brand-gold"
                    aria-hidden="true"
                  />
                ) : (
                  <Award
                    className="h-4 w-4 text-brand-gold"
                    aria-hidden="true"
                  />
                )}
                {isGenerating
                  ? "Generating PDFs…"
                  : "Generate PDFs"}
              </button>
            </div>
          </form>
        </section>

        <aside
          aria-label="Certificate cycle summary"
          aria-busy={isPreviewLoading}
          className="relative isolate overflow-hidden rounded-2xl bg-brand-blue p-5 text-white shadow-sm sm:p-6"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-10 -top-14 h-40 w-40 rounded-full border-[22px] border-white/5"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-16 -left-10 h-36 w-36 rounded-full border-[18px] border-white/5"
          />

          <div className="relative">
            <div className="flex items-center gap-2">
              <Sparkles
                className="h-4 w-4 text-brand-gold"
                aria-hidden="true"
              />
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-brand-gold">
                Recognition cycle
              </p>
            </div>

            <p className="mt-3 text-2xl font-black leading-tight">
              {formatMonthLabel(month)}
            </p>
            <p className="mt-1 text-sm leading-6 text-blue-100">
              Ranked by {basisLabel.toLowerCase()}.
            </p>

            <dl className="mt-5 grid grid-cols-2 gap-2.5">
              <div className="rounded-xl border border-white/15 bg-white/10 p-3">
                <dt className="text-[10px] font-bold uppercase tracking-wide text-blue-100">
                  Winners
                </dt>
                <dd className="mt-1 text-2xl font-black tabular-nums">
                  {isPreviewLoading
                    ? "…"
                    : winners.length}
                </dd>
              </div>

              <div className="rounded-xl border border-white/15 bg-white/10 p-3">
                <dt className="text-[10px] font-bold uppercase tracking-wide text-blue-100">
                  Issued
                </dt>
                <dd className="mt-1 text-2xl font-black tabular-nums">
                  {isCertsLoading ? "…" : certsTotal}
                </dd>
              </div>

              <div className="rounded-xl border border-white/15 bg-white/10 p-3">
                <dt className="text-[10px] font-bold uppercase tracking-wide text-blue-100">
                  Top N
                </dt>
                <dd className="mt-1 text-2xl font-black tabular-nums">
                  {appliedTopN}
                </dd>
              </div>

              <div className="rounded-xl border border-white/15 bg-white/10 p-3">
                <dt className="text-[10px] font-bold uppercase tracking-wide text-blue-100">
                  Standings
                </dt>
                <dd className="mt-1 text-2xl font-black tabular-nums">
                  {isPreviewLoading
                    ? "…"
                    : standings.length}
                </dd>
              </div>
            </dl>

            {topSection ? (
              <div className="mt-4 rounded-xl border border-brand-gold/70 bg-white/10 p-3">
                <div className="flex items-start gap-2">
                  <Trophy
                    className="mt-0.5 h-4 w-4 shrink-0 text-brand-gold"
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-blue-100">
                      Leading section
                    </p>
                    <p className="mt-0.5 break-words text-sm font-bold text-white">
                      {topSection.sectionName}
                    </p>
                    <p className="mt-0.5 text-xs text-blue-100">
                      {formatPoints(topSection.totalPoints)}{" "}
                      eco-points
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-4 rounded-xl border border-white/15 bg-white/10 p-3 text-xs leading-5 text-blue-100">
                Rankings will appear after sections receive verified
                eco-points.
              </div>
            )}
          </div>
        </aside>
      </div>

      <section
        aria-labelledby="ranking-preview-title"
        className="rounded-2xl border border-slate-200 bg-white shadow-sm"
      >
        <header className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-blue-light">
              <Eye
                className="h-5 w-5 text-brand-blue"
                aria-hidden="true"
              />
            </div>
            <div className="min-w-0">
              <h2
                id="ranking-preview-title"
                className="text-base font-bold text-brand-blue"
              >
                Ranking preview
              </h2>
              <p className="mt-1 text-xs leading-5 text-slate-500">
                Review the expected winners before generating
                official PDFs.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-700">
              <CalendarDays
                className="h-3.5 w-3.5 text-brand-blue"
                aria-hidden="true"
              />
              {formatMonthLabel(preview?.month ?? month)}
            </span>

            <span className="inline-flex min-h-8 items-center rounded-full border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-700">
              {basisLabel}
            </span>

            <button
              type="button"
              onClick={refreshAll}
              disabled={isPreviewLoading || isCertsLoading}
              className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${
                  isPreviewLoading || isCertsLoading
                    ? "animate-spin"
                    : ""
                }`}
                aria-hidden="true"
              />
              Refresh
            </button>
          </div>
        </header>

        <div className="space-y-4 p-4 sm:p-6">
          <div
            role="group"
            aria-label="Choose ranking table"
            className="flex w-full rounded-xl border border-slate-200 bg-slate-50 p-1 sm:w-auto"
          >
            {RANKING_VIEWS.map((view) => {
              const Icon = view.icon;
              const isActive = activeView === view.value;
              const count =
                view.value === "WINNERS"
                  ? winners.length
                  : standings.length;

              return (
                <button
                  key={view.value}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => setActiveView(view.value)}
                  className={`inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-lg px-3 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue sm:flex-none ${
                    isActive
                      ? "bg-brand-gold text-slate-950 shadow-sm"
                      : "text-slate-600 hover:bg-white"
                  }`}
                >
                  <Icon
                    className="h-4 w-4"
                    aria-hidden="true"
                  />
                  {view.label} (
                  {isPreviewLoading ? "…" : count})
                </button>
              );
            })}
          </div>

          {isPreviewLoading ? (
            <div
              className="space-y-2"
              role="status"
              aria-live="polite"
            >
              <span className="sr-only">
                Loading ranking preview…
              </span>
              {Array.from({ length: 5 }, (_, index) => (
                <div
                  key={index}
                  aria-hidden="true"
                  className="h-14 animate-pulse rounded-xl bg-slate-100"
                />
              ))}
            </div>
          ) : previewError ? (
            <div
              role="alert"
              className="flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-2">
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0 text-rose-700"
                  aria-hidden="true"
                />
                <div>
                  <p className="text-sm font-bold text-rose-900">
                    Ranking preview unavailable
                  </p>
                  <p className="mt-1 text-xs leading-5 text-rose-800">
                    {previewError}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={refreshAll}
                className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-brand-blue px-4 text-xs font-bold text-white transition-colors hover:bg-brand-blue-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold focus-visible:ring-offset-2"
              >
                <RefreshCw
                  className="h-4 w-4 text-brand-gold"
                  aria-hidden="true"
                />
                Retry
              </button>
            </div>
          ) : visibleRows.length === 0 ? (
            <div className="flex flex-col items-center rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-10 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white shadow-sm">
                {activeView === "WINNERS" ? (
                  <Trophy
                    className="h-6 w-6 text-brand-blue"
                    aria-hidden="true"
                  />
                ) : (
                  <Users
                    className="h-6 w-6 text-brand-blue"
                    aria-hidden="true"
                  />
                )}
              </div>
              <p className="mt-3 text-sm font-bold text-slate-800">
                No{" "}
                {activeView === "WINNERS"
                  ? "winning sections"
                  : "section standings"}{" "}
                for {formatMonthLabel(month)}
              </p>
              <p className="mt-1 max-w-md text-xs leading-5 text-slate-600">
                Sections appear here after they receive verified
                eco-points. Try another month or verify learner
                submissions first.
              </p>

              {activeView === "WINNERS" &&
                standings.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setActiveView("STANDINGS")}
                    className="mt-4 inline-flex min-h-10 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue focus-visible:ring-offset-2"
                  >
                    View all standings
                  </button>
                )}
            </div>
          ) : (
            <>
              <div className="hidden overflow-x-auto rounded-xl border border-slate-200 md:block">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <caption className="sr-only">
                    {activeView === "WINNERS"
                      ? "Top winning sections for the selected month"
                      : "All section standings for the selected month"}
                  </caption>
                  <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wide text-slate-600">
                    <tr>
                      <th
                        scope="col"
                        className="px-4 py-3 text-left"
                      >
                        Rank
                      </th>
                      <th
                        scope="col"
                        className="px-4 py-3 text-left"
                      >
                        Section
                      </th>
                      <th
                        scope="col"
                        className="px-4 py-3 text-right"
                      >
                        Total points
                      </th>
                      <th
                        scope="col"
                        className="px-4 py-3 text-right"
                      >
                        Per learner
                      </th>
                      <th
                        scope="col"
                        className="px-4 py-3 text-right"
                      >
                        Verified logs
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {visibleRows.map((row, index) => {
                      const placement =
                        row.placement ?? index + 1;

                      return (
                        <tr
                          key={row.key}
                          className="transition-colors hover:bg-slate-50"
                        >
                          <td className="px-4 py-3">
                            <RankBadge placement={placement} />
                          </td>
                          <td className="px-4 py-3">
                            <p className="break-words font-bold text-slate-900">
                              {row.sectionName}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-500">
                              {describeRankingRow(row)}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <span className="inline-flex items-center rounded-lg bg-brand-gold-light px-2.5 py-1 text-xs font-extrabold text-brand-blue">
                              {formatPoints(row.totalPoints)} pts
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right text-sm font-semibold tabular-nums text-slate-700">
                            {formatPoints(row.perLearnerPoints)}
                          </td>
                          <td className="px-4 py-3 text-right text-sm font-semibold tabular-nums text-slate-700">
                            {row.verifiedLogsCount ?? "—"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="grid grid-cols-1 gap-3 md:hidden">
                {visibleRows.map((row, index) => {
                  const placement = row.placement ?? index + 1;

                  return (
                    <article
                      key={row.key}
                      className="rounded-xl border border-slate-200 bg-white p-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="break-words font-bold text-slate-900">
                            {row.sectionName}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {describeRankingRow(row)}
                          </p>
                        </div>
                        <RankBadge placement={placement} />
                      </div>

                      <div className="mt-3 grid grid-cols-2 gap-2">
                        <div className="rounded-lg bg-slate-50 p-2.5">
                          <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                            Total points
                          </p>
                          <p className="mt-0.5 font-extrabold text-brand-blue">
                            {formatPoints(row.totalPoints)} pts
                          </p>
                        </div>

                        <div className="rounded-lg bg-slate-50 p-2.5">
                          <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                            Per learner
                          </p>
                          <p className="mt-0.5 font-extrabold text-slate-800">
                            {formatPoints(row.perLearnerPoints)}
                          </p>
                        </div>
                      </div>

                      <p className="mt-2 text-xs text-slate-500">
                        Verified logs:{" "}
                        <span className="font-bold text-slate-700">
                          {row.verifiedLogsCount ?? "—"}
                        </span>
                      </p>
                    </article>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </section>

      <section
        aria-labelledby="issued-certificates-title"
        className="rounded-2xl border border-slate-200 bg-white shadow-sm"
      >
        <header className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-blue-light">
              <FileBadge2
                className="h-5 w-5 text-brand-blue"
                aria-hidden="true"
              />
            </div>
            <div className="min-w-0">
              <h2
                id="issued-certificates-title"
                className="text-base font-bold text-brand-blue"
              >
                Issued certificates
              </h2>
              <p className="mt-1 text-xs leading-5 text-slate-500">
                Official PDFs issued for{" "}
                {formatMonthLabel(month)}.
              </p>
            </div>
          </div>

          <span className="inline-flex min-h-8 items-center self-start rounded-full border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-700 sm:self-auto">
            {isCertsLoading
              ? "Loading…"
              : `${certsTotal} ${
                  certsTotal === 1
                    ? "certificate"
                    : "certificates"
                }`}
          </span>
        </header>

        <div className="p-4 sm:p-6">
          {isCertsLoading ? (
            <div
              className="space-y-2"
              role="status"
              aria-live="polite"
            >
              <span className="sr-only">
                Loading issued certificates…
              </span>
              {Array.from({ length: 3 }, (_, index) => (
                <div
                  key={index}
                  aria-hidden="true"
                  className="h-16 animate-pulse rounded-xl bg-slate-100"
                />
              ))}
            </div>
          ) : certsError ? (
            <div
              role="alert"
              className="flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-2">
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0 text-rose-700"
                  aria-hidden="true"
                />
                <div>
                  <p className="text-sm font-bold text-rose-900">
                    Issued certificates could not be loaded
                  </p>
                  <p className="mt-1 text-xs leading-5 text-rose-800">
                    {certsError}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={refreshAll}
                className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-brand-blue px-4 text-xs font-bold text-white transition-colors hover:bg-brand-blue-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold focus-visible:ring-offset-2"
              >
                <RefreshCw
                  className="h-4 w-4 text-brand-gold"
                  aria-hidden="true"
                />
                Retry
              </button>
            </div>
          ) : certificates.length === 0 ? (
            <div className="flex flex-col items-center rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-10 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white shadow-sm">
                <FileBadge2
                  className="h-6 w-6 text-brand-blue"
                  aria-hidden="true"
                />
              </div>
              <p className="mt-3 text-sm font-bold text-slate-800">
                No certificates issued for{" "}
                {formatMonthLabel(month)}
              </p>
              <p className="mt-1 max-w-md text-xs leading-5 text-slate-600">
                Generate PDFs for the top sections to see their
                certificate numbers, revisions, and download actions
                here.
              </p>
            </div>
          ) : (
            <>
              <div className="hidden overflow-x-auto rounded-xl border border-slate-200 lg:block">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <caption className="sr-only">
                    Issued certificates for the selected month
                  </caption>
                  <thead className="bg-brand-blue text-[11px] font-bold uppercase tracking-wide text-white">
                    <tr>
                      <th
                        scope="col"
                        className="px-4 py-3.5 text-left"
                      >
                        Certificate
                      </th>
                      <th
                        scope="col"
                        className="px-4 py-3.5 text-left"
                      >
                        Placement
                      </th>
                      <th
                        scope="col"
                        className="px-4 py-3.5 text-left"
                      >
                        Basis
                      </th>
                      <th
                        scope="col"
                        className="px-4 py-3.5 text-right"
                      >
                        Points
                      </th>
                      <th
                        scope="col"
                        className="px-4 py-3.5 text-left"
                      >
                        Revision
                      </th>
                      <th
                        scope="col"
                        className="px-4 py-3.5 text-left"
                      >
                        Generated
                      </th>
                      <th
                        scope="col"
                        className="px-4 py-3.5 text-right"
                      >
                        PDF
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {certificates.map((certificate) => {
                      const isDownloadingThis =
                        downloadingId === certificate.id;

                      return (
                        <tr
                          key={certificate.key}
                          className="transition-colors hover:bg-slate-50"
                        >
                          <td className="px-4 py-3">
                            <p className="break-all font-mono text-xs font-bold text-brand-blue">
                              {certificate.certificateNo ??
                                (certificate.id
                                  ? `Certificate #${certificate.id}`
                                  : "Certificate")}
                            </p>
                            <p className="mt-0.5 break-words text-sm font-bold text-slate-900">
                              {certificate.sectionName}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-500">
                              {formatMonthLabel(
                                certificate.periodMonth ?? month,
                              )}
                            </p>
                          </td>
                          <td className="px-4 py-3">
                            {certificate.placement ? (
                              <RankBadge
                                placement={certificate.placement}
                              />
                            ) : (
                              <span className="text-xs font-semibold text-slate-400">
                                —
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-xs font-medium text-slate-700">
                            {formatBasis(certificate.rankingBasis)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <span className="inline-flex items-center rounded-lg bg-brand-gold-light px-2.5 py-1 text-xs font-extrabold text-brand-blue">
                              {formatPoints(
                                certificate.totalPoints,
                              )}{" "}
                              pts
                            </span>
                          </td>
                          <td className="px-4 py-3 text-xs font-bold text-slate-700">
                            R{certificate.revision}
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-600">
                            {formatDateTime(
                              certificate.generatedAt,
                            )}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                void handleDownloadCertificate(
                                  certificate,
                                )
                              }
                              disabled={
                                !certificate.id ||
                                downloadingId !== null
                              }
                              title={
                                certificate.id
                                  ? undefined
                                  : "No certificate ID available"
                              }
                              aria-label={`Download certificate PDF for ${certificate.sectionName}`}
                              className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg bg-brand-blue px-3 text-xs font-bold text-white transition-colors hover:bg-brand-blue-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              {isDownloadingThis ? (
                                <Loader2
                                  className="h-3.5 w-3.5 animate-spin text-brand-gold"
                                  aria-hidden="true"
                                />
                              ) : (
                                <Download
                                  className="h-3.5 w-3.5 text-brand-gold"
                                  aria-hidden="true"
                                />
                              )}
                              {isDownloadingThis
                                ? "Preparing…"
                                : "Download"}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:hidden">
                {certificates.map((certificate) => {
                  const isDownloadingThis =
                    downloadingId === certificate.id;

                  return (
                    <article
                      key={certificate.key}
                      className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="break-all font-mono text-xs font-bold text-brand-blue">
                            {certificate.certificateNo ??
                              (certificate.id
                                ? `Certificate #${certificate.id}`
                                : "Certificate")}
                          </p>
                          <p className="mt-1 break-words text-sm font-bold text-slate-900">
                            {certificate.sectionName}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {formatMonthLabel(
                              certificate.periodMonth ?? month,
                            )}
                          </p>
                        </div>

                        {certificate.placement ? (
                          <RankBadge
                            placement={certificate.placement}
                          />
                        ) : null}
                      </div>

                      <dl className="mt-3 grid grid-cols-2 gap-2">
                        <div className="rounded-lg bg-slate-50 p-2.5">
                          <dt className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                            Points
                          </dt>
                          <dd className="mt-0.5 font-extrabold text-brand-blue">
                            {formatPoints(
                              certificate.totalPoints,
                            )}{" "}
                            pts
                          </dd>
                        </div>

                        <div className="rounded-lg bg-slate-50 p-2.5">
                          <dt className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                            Basis
                          </dt>
                          <dd className="mt-0.5 text-xs font-semibold text-slate-800">
                            {formatBasis(
                              certificate.rankingBasis,
                            )}
                          </dd>
                        </div>
                      </dl>

                      <div className="mt-2 flex items-center justify-between gap-2 text-xs text-slate-500">
                        <span>
                          Revision{" "}
                          <span className="font-mono font-bold text-slate-700">
                            R{certificate.revision}
                          </span>
                        </span>
                        <span className="text-right">
                          {formatDateTime(
                            certificate.generatedAt,
                          )}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          void handleDownloadCertificate(
                            certificate,
                          )
                        }
                        disabled={
                          !certificate.id ||
                          downloadingId !== null
                        }
                        title={
                          certificate.id
                            ? undefined
                            : "No certificate ID available"
                        }
                        aria-label={`Download certificate PDF for ${certificate.sectionName}`}
                        className="mt-3 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl bg-brand-blue px-3 text-xs font-bold text-white transition-colors hover:bg-brand-blue-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {isDownloadingThis ? (
                          <Loader2
                            className="h-4 w-4 animate-spin text-brand-gold"
                            aria-hidden="true"
                          />
                        ) : (
                          <Download
                            className="h-4 w-4 text-brand-gold"
                            aria-hidden="true"
                          />
                        )}
                        {isDownloadingThis
                          ? "Preparing PDF…"
                          : "Download PDF"}
                      </button>
                    </article>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </section>
    </main>
  );
}