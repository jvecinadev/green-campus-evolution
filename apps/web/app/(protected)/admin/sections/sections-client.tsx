"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Layers3,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Users,
  X,
} from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api";
import { toast } from "sonner";

/* ------------------------------------------------------------------ */
/* Constants                                                           */
/* ------------------------------------------------------------------ */

const GRADE_LEVELS: number[] = [7, 8, 9, 10, 11, 12];

const SECTION_NAME_PATTERN = /^[A-Za-zÑñÁÉÍÓÚÜáéíóúü.'’\- ]+$/;
const LETTER_PATTERN = /[A-Za-zÑñÁÉÍÓÚÜáéíóúü]/;
const SCHOOL_YEAR_PATTERN = /^(\d{4})-(\d{4})$/;

const FIELD_ALIASES: Record<string, string> = {
  section_name: "name",
  name: "name",
  section: "name",
  title: "name",
  grade_level: "grade",
  grade: "grade",
  level: "grade",
  school_year: "schoolYear",
  schoolyear: "schoolYear",
  sy: "schoolYear",
  academic_year: "schoolYear",
};

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

type UnknownRecord = Record<string, unknown>;

type SectionRow = {
  key: string;
  sectionId: number | null;
  name: string;
  gradeLevel: number | null;
  schoolYear: string;
  isActive: boolean;
};

type StatusFilter = "ALL" | "ACTIVE" | "INACTIVE";

type FormValues = {
  name: string;
  grade: number;
  schoolYear: string;
};

/* ------------------------------------------------------------------ */
/* Primitives                                                          */
/* ------------------------------------------------------------------ */

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function toFiniteNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;

  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }

  return undefined;
}

function toPositiveInt(value: unknown): number | undefined {
  const parsed = toFiniteNumber(value);
  if (parsed === undefined || parsed <= 0) return undefined;
  return Math.floor(parsed);
}

function getText(
  source: UnknownRecord | null,
  keys: readonly string[]
): string | null {
  if (!source) return null;

  for (const key of keys) {
    const value = source[key];
    if (typeof value === "string" && value.trim() !== "") return value.trim();
    if (typeof value === "number" && Number.isFinite(value)) return String(value);
  }

  return null;
}

/* ------------------------------------------------------------------ */
/* School year helpers (Asia/Manila, June rollover)                    */
/* ------------------------------------------------------------------ */

function getManilaYearMonth(): { year: number; month: number } {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Manila",
      year: "numeric",
      month: "2-digit",
    }).formatToParts(new Date());

    const year = Number(parts.find((part) => part.type === "year")?.value ?? "");
    const month = Number(parts.find((part) => part.type === "month")?.value ?? "");

    if (Number.isFinite(year) && Number.isFinite(month) && year > 1900) {
      return { year, month };
    }
  } catch {
    // fall through to the local clock
  }

  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1 };
}

function currentSchoolYear(): string {
  const { year, month } = getManilaYearMonth();
  const start = month >= 6 ? year : year - 1;
  return `${start}-${start + 1}`;
}

function buildSchoolYearOptions(): string[] {
  const { year, month } = getManilaYearMonth();
  const start = month >= 6 ? year : year - 1;
  return [start - 1, start, start + 1, start + 2].map(
    (value) => `${value}-${value + 1}`
  );
}

/* ------------------------------------------------------------------ */
/* Normalization                                                       */
/* ------------------------------------------------------------------ */

function resolveActive(record: UnknownRecord): boolean {
  for (const key of ["is_active", "active", "is_enabled", "enabled"]) {
    const value = record[key];

    if (typeof value === "boolean") return value;
    if (typeof value === "number" && Number.isFinite(value)) return value !== 0;

    if (typeof value === "string") {
      const text = value.trim().toLowerCase();
      if (["true", "1", "yes", "active", "enabled"].includes(text)) return true;
      if (
        ["false", "0", "no", "inactive", "archived", "disabled", "deleted"].includes(
          text
        )
      ) {
        return false;
      }
    }
  }

  const status = getText(record, ["status", "state", "lifecycle_status"]);
  if (status) {
    const text = status.toLowerCase();
    // "inactive" contains "active" — check negatives first.
    if (
      text.includes("inactive") ||
      text.includes("archived") ||
      text.includes("disabled") ||
      text.includes("deleted")
    ) {
      return false;
    }
    if (text.includes("active") || text.includes("enabled")) return true;
  }

  return true;
}

function normalizeSection(raw: unknown, index: number): SectionRow | null {
  if (!isRecord(raw)) return null;

  const sectionId =
    toPositiveInt(raw.section_id ?? raw.id ?? raw.sectionId ?? raw.pk) ?? null;
  const name = getText(raw, [
    "section_name",
    "name",
    "label",
    "display_name",
    "title",
  ]);
  const gradeLevel = toPositiveInt(
    raw.grade_level ?? raw.grade ?? raw.level ?? raw.year_level
  );
  const schoolYear =
    getText(raw, [
      "school_year",
      "schoolYear",
      "sy",
      "academic_year",
      "year",
    ]) ?? "";

  if (!name && sectionId === null) return null;

  return {
    key:
      sectionId !== null
        ? `section-${sectionId}`
        : `section-${(name ?? "unknown").toLowerCase()}-${index}`,
    sectionId,
    name:
      name ??
      (sectionId !== null ? `Section #${sectionId}` : `Section ${index + 1}`),
    gradeLevel: gradeLevel ?? null,
    schoolYear: schoolYear || "—",
    isActive: resolveActive(raw),
  };
}

function extractRowArray(payload: unknown, depth = 0): unknown[] {
  if (depth > 3) return [];
  if (Array.isArray(payload)) return payload;
  if (!isRecord(payload)) return [];

  for (const key of ["items", "sections", "results", "data", "records"]) {
    const candidate = payload[key];
    if (Array.isArray(candidate)) return candidate;

    if (isRecord(candidate)) {
      const nested = extractRowArray(candidate, depth + 1);
      if (nested.length > 0) return nested;
    }
  }

  return [];
}

function normalizeSectionList(payload: unknown): SectionRow[] {
  const seen = new Set<string>();

  return extractRowArray(payload)
    .map(normalizeSection)
    .filter((row): row is SectionRow => row !== null)
    .filter((row) => {
      if (seen.has(row.key)) return false;
      seen.add(row.key);
      return true;
    });
}

/* ------------------------------------------------------------------ */
/* Error helpers                                                       */
/* ------------------------------------------------------------------ */

function getApiErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    const detail = error.detail;
    if (typeof detail === "string" && detail.trim()) return detail.trim();
    if (typeof error.message === "string" && error.message.trim()) {
      return error.message.trim();
    }
    return fallback;
  }

  if (error instanceof Error && error.message.trim()) return error.message.trim();

  return fallback;
}

function getErrorStatus(error: unknown): number | undefined {
  if (error instanceof ApiError) {
    const status = (error as unknown as { status?: unknown }).status;
    const parsed = toFiniteNumber(status);
    if (parsed !== undefined) return parsed;
  }

  if (isRecord(error)) {
    const parsed = toFiniteNumber(
      error.status ?? error.status_code ?? error.statusCode
    );
    if (parsed !== undefined) return parsed;
  }

  return undefined;
}

function extractFieldErrors(error: unknown): Record<string, string> {
  const result: Record<string, string> = {};
  if (!isRecord(error)) return result;

  const sources: unknown[] = [error.errors, error.field_errors, error.fieldErrors];

  if (isRecord(error.problem)) sources.push(error.problem.errors);
  if (isRecord(error.payload)) sources.push(error.payload.errors);
  if (isRecord(error.data)) sources.push(error.data.errors);

  const pushMessage = (rawKey: unknown, rawMessage: unknown) => {
    if (typeof rawKey !== "string") return;

    const target =
      FIELD_ALIASES[rawKey] ?? FIELD_ALIASES[rawKey.toLowerCase()];
    if (!target || result[target]) return;

    const message =
      typeof rawMessage === "string"
        ? rawMessage
        : Array.isArray(rawMessage)
          ? rawMessage.find((value) => typeof value === "string")
          : undefined;

    if (typeof message === "string" && message.trim()) {
      result[target] = message.trim();
    }
  };

  for (const source of sources) {
    if (Array.isArray(source)) {
      for (const entry of source) {
        if (!isRecord(entry)) continue;

        const loc = entry.loc ?? entry.location ?? entry.field ?? entry.property;
        const rawMessage = entry.msg ?? entry.message ?? entry.detail ?? entry.error;
        const fieldToken = Array.isArray(loc)
          ? [...loc].reverse().find((part) => typeof part === "string")
          : loc;

        pushMessage(fieldToken, rawMessage);
      }
      continue;
    }

    if (isRecord(source)) {
      for (const [rawKey, rawMessage] of Object.entries(source)) {
        pushMessage(rawKey, rawMessage);
      }
    }
  }

  return result;
}

/* ------------------------------------------------------------------ */
/* Validation                                                          */
/* ------------------------------------------------------------------ */

function validateForm(
  values: FormValues,
  existing: SectionRow[]
): { errors: Record<string, string>; clean: FormValues } {
  const errors: Record<string, string> = {};
  const cleanName = values.name.replace(/\s+/g, " ").trim();
  const cleanYear = values.schoolYear.trim();

  if (!cleanName) {
    errors.name = "Section name is required.";
  } else if (/\d/.test(cleanName)) {
    errors.name =
      "Remove numbers — enter the grade level in the Grade field instead.";
  } else if (!SECTION_NAME_PATTERN.test(cleanName)) {
    errors.name = "Use letters, spaces, hyphen, apostrophe, or period only.";
  } else if (!LETTER_PATTERN.test(cleanName)) {
    errors.name = "Include at least one letter.";
  } else if (cleanName.replace(/[^A-Za-zÑñÁÉÍÓÚÜáéíóúü]/g, "").length < 2) {
    errors.name = "Use at least 2 letters.";
  } else if (cleanName.length > 40) {
    errors.name = "Keep the section name under 40 characters.";
  }

  if (!GRADE_LEVELS.includes(values.grade)) {
    errors.grade = "Choose a grade level from 7 to 12.";
  }

  const yearMatch = SCHOOL_YEAR_PATTERN.exec(cleanYear);
  if (!yearMatch) {
    errors.schoolYear = "Use the format 2025-2026.";
  } else if (Number(yearMatch[2]) !== Number(yearMatch[1]) + 1) {
    errors.schoolYear = "The second year must follow the first.";
  }

  if (Object.keys(errors).length === 0) {
    const duplicate = existing.find(
      (section) =>
        section.name.toLowerCase() === cleanName.toLowerCase() &&
        section.schoolYear === cleanYear
    );

    if (duplicate) {
      errors.name = `"${cleanName}" already exists for ${cleanYear}.`;
    }
  }

  return {
    errors,
    clean: { name: cleanName, grade: values.grade, schoolYear: cleanYear },
  };
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export default function AdminSectionsPage() {
  const [sections, setSections] = useState<SectionRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [gradeFilter, setGradeFilter] = useState("ALL");
  const [yearFilter, setYearFilter] = useState("ALL");

  const [name, setName] = useState("");
  const [grade, setGrade] = useState<number>(7);
  const [schoolYear, setSchoolYear] = useState<string>(() => currentSchoolYear());
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [isCreating, setIsCreating] = useState(false);

  const [pendingKeys, setPendingKeys] = useState<Set<string>>(() => new Set());
  const [confirmKey, setConfirmKey] = useState<string | null>(null);

  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const schoolYearOptions = useMemo(() => buildSchoolYearOptions(), []);

  /* ----------------------------- data load ----------------------------- */

  const load = useCallback(async (mode: "initial" | "refresh") => {
    if (mode === "initial") {
      setIsLoading(true);
    } else {
      setIsRefreshing(true);
    }
    setLoadError(null);

    try {
      const payload = await apiFetch<unknown>("/admin/sections", {
        params: { include_inactive: true },
      });

      if (!mountedRef.current) return;
      setSections(normalizeSectionList(payload));
    } catch (error) {
      if (!mountedRef.current) return;
      setLoadError(
        getApiErrorMessage(error, "Sections could not be loaded right now.")
      );
    } finally {
      if (mountedRef.current) {
        setIsLoading(false);
        setIsRefreshing(false);
        setHasLoaded(true);
      }
    }
  }, []);

  useEffect(() => {
    void load("initial");
  }, [load]);

  /* ----------------------------- derived ----------------------------- */

  const grades = useMemo(
    () =>
      Array.from(
        new Set(
          sections
            .map((section) => section.gradeLevel)
            .filter((value): value is number => value !== null)
        )
      ).sort((a, b) => a - b),
    [sections]
  );

  const years = useMemo(
    () =>
      Array.from(
        new Set(
          sections
            .map((section) => section.schoolYear)
            .filter((value) => value && value !== "—")
        )
      ).sort((a, b) => b.localeCompare(a)),
    [sections]
  );

  const activeCount = useMemo(
    () => sections.filter((section) => section.isActive).length,
    [sections]
  );

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();

    return sections
      .filter((section) => {
        if (statusFilter === "ACTIVE" && !section.isActive) return false;
        if (statusFilter === "INACTIVE" && section.isActive) return false;

        if (
          gradeFilter !== "ALL" &&
          String(section.gradeLevel ?? "") !== gradeFilter
        ) {
          return false;
        }

        if (yearFilter !== "ALL" && section.schoolYear !== yearFilter) {
          return false;
        }

        if (!needle) return true;

        const haystack = [
          section.name,
          section.schoolYear,
          section.gradeLevel !== null ? String(section.gradeLevel) : "",
          section.gradeLevel !== null ? `grade ${section.gradeLevel}` : "",
        ]
          .join(" ")
          .toLowerCase();

        return haystack.includes(needle);
      })
      .sort((a, b) => {
        const gradeA = a.gradeLevel ?? 99;
        const gradeB = b.gradeLevel ?? 99;
        if (gradeA !== gradeB) return gradeA - gradeB;
        if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
        return a.name.localeCompare(b.name);
      });
  }, [sections, query, statusFilter, gradeFilter, yearFilter]);

  const hasActiveFilters =
    query.trim() !== "" ||
    statusFilter !== "ALL" ||
    gradeFilter !== "ALL" ||
    yearFilter !== "ALL";

  const clearFilters = () => {
    setQuery("");
    setStatusFilter("ALL");
    setGradeFilter("ALL");
    setYearFilter("ALL");
  };

  /* ----------------------------- actions ----------------------------- */

  const toggleActive = useCallback(
    async (section: SectionRow, nextActive: boolean) => {
      if (section.sectionId === null) {
        toast.error("This section has no id, so it can't be updated.");
        return;
      }

      setConfirmKey(null);
      setPendingKeys((previous) => new Set(previous).add(section.key));

      const path = `/admin/sections/${section.sectionId}`;

      try {
        try {
          await apiFetch(path, {
            method: "PATCH",
            body: { is_active: nextActive },
          });
        } catch (error) {
          // Some deployments only expose PUT for this resource.
          if (getErrorStatus(error) === 405) {
            await apiFetch(path, {
              method: "PUT",
              body: { is_active: nextActive },
            });
          } else {
            throw error;
          }
        }

        if (!mountedRef.current) return;

        setSections((previous) =>
          previous.map((item) =>
            item.key === section.key ? { ...item, isActive: nextActive } : item
          )
        );

        toast.success(
          nextActive
            ? `"${section.name}" is active again.`
            : `"${section.name}" deactivated.`
        );
      } catch (error) {
        if (!mountedRef.current) return;
        toast.error(getApiErrorMessage(error, "Could not update this section."));
      } finally {
        if (mountedRef.current) {
          setPendingKeys((previous) => {
            const next = new Set(previous);
            next.delete(section.key);
            return next;
          });
        }
      }
    },
    []
  );

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isCreating) return;

    const { errors, clean } = validateForm({ name, grade, schoolYear }, sections);
    setFieldErrors(errors);

    if (Object.keys(errors).length > 0) {
      toast.error("Please fix the highlighted fields.");
      return;
    }

    setIsCreating(true);

    try {
      await apiFetch("/admin/sections", {
        method: "POST",
        body: {
          section_name: clean.name,
          grade_level: clean.grade,
          school_year: clean.schoolYear,
        },
      });

      toast.success(`Section "${clean.name}" created.`);
      setName("");
      setFieldErrors({});
      await load("refresh");
    } catch (error) {
      const mapped = extractFieldErrors(error);
      if (Object.keys(mapped).length > 0) {
        setFieldErrors(mapped);
      } else if (getErrorStatus(error) === 409) {
        setFieldErrors({
          name: `"${clean.name}" already exists for ${clean.schoolYear}.`,
        });
      }

      toast.error(getApiErrorMessage(error, "Could not create this section."));
    } finally {
      if (mountedRef.current) setIsCreating(false);
    }
  };

  const clearFieldError = (field: string) => {
    setFieldErrors((previous) => {
      if (!previous[field]) return previous;
      const next = { ...previous };
      delete next[field];
      return next;
    });
  };

  /* ----------------------------- rendering ----------------------------- */

  const controlClass = (hasError: boolean) =>
    `mt-1.5 h-11 w-full rounded-xl border bg-white px-3 text-sm text-slate-900 outline-none transition focus:ring-2 ${
      hasError
        ? "border-rose-300 focus:border-rose-400 focus:ring-rose-100"
        : "border-slate-300 focus:border-[#000098] focus:ring-[#000098]/15"
    }`;

  const labelClass = "block text-xs font-semibold text-slate-700";

  return (
    <div className="w-full space-y-5 pb-8 sm:space-y-6">
      {/* ------------------------------ header ------------------------------ */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.16em] text-emerald-700">
            <Layers3 className="h-3.5 w-3.5" />
            Campus structure
          </p>
          <h1 className="mt-1 text-2xl font-bold text-[#000098]">
            School Sections
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Classes that compete in the Virtual Garden and the monthly Green
            Campus Award.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void load("refresh")}
          disabled={isRefreshing}
          className="inline-flex min-h-10 items-center justify-center gap-2 self-start rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-[#000098] shadow-sm transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isRefreshing ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <RefreshCw className="h-3.5 w-3.5" />
          )}
          {isRefreshing ? "Refreshing" : "Refresh"}
        </button>
      </header>

      {/* ------------------------------- create ------------------------------- */}
      <form
        onSubmit={handleSubmit}
        noValidate
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h2 className="text-base font-bold text-[#000098]">Add a section</h2>
          <p className="text-xs text-slate-500">
            Class name only — grade level is recorded separately.
          </p>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2">
            <label htmlFor="section-name" className={labelClass}>
              Section name
            </label>
            <input
              id="section-name"
              type="text"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                clearFieldError("name");
              }}
              placeholder="e.g. Narra"
              maxLength={40}
              autoComplete="off"
              spellCheck={false}
              aria-invalid={Boolean(fieldErrors.name)}
              aria-describedby={
                fieldErrors.name ? "section-name-error" : "section-name-hint"
              }
              className={controlClass(Boolean(fieldErrors.name))}
            />
            {fieldErrors.name ? (
              <p
                id="section-name-error"
                role="alert"
                className="mt-1.5 flex items-start gap-1 text-[11px] font-semibold text-rose-700"
              >
                <AlertCircle className="mt-px h-3 w-3 shrink-0" />
                {fieldErrors.name}
              </p>
            ) : (
              <p id="section-name-hint" className="mt-1.5 text-[11px] text-slate-500">
                Letters, spaces, hyphen, apostrophe, or period.
              </p>
            )}
          </div>

          <div>
            <label htmlFor="section-grade" className={labelClass}>
              Grade level
            </label>
            <select
              id="section-grade"
              value={grade}
              onChange={(event) => {
                setGrade(Number(event.target.value));
                clearFieldError("grade");
              }}
              aria-invalid={Boolean(fieldErrors.grade)}
              aria-describedby={fieldErrors.grade ? "section-grade-error" : undefined}
              className={controlClass(Boolean(fieldErrors.grade))}
            >
              {GRADE_LEVELS.map((level) => (
                <option key={level} value={level}>
                  Grade {level}
                </option>
              ))}
            </select>
            {fieldErrors.grade ? (
              <p
                id="section-grade-error"
                role="alert"
                className="mt-1.5 flex items-start gap-1 text-[11px] font-semibold text-rose-700"
              >
                <AlertCircle className="mt-px h-3 w-3 shrink-0" />
                {fieldErrors.grade}
              </p>
            ) : null}
          </div>

          <div>
            <label htmlFor="section-year" className={labelClass}>
              School year
            </label>
            <select
              id="section-year"
              value={schoolYear}
              onChange={(event) => {
                setSchoolYear(event.target.value);
                clearFieldError("schoolYear");
              }}
              aria-invalid={Boolean(fieldErrors.schoolYear)}
              aria-describedby={fieldErrors.schoolYear ? "section-year-error" : undefined}
              className={controlClass(Boolean(fieldErrors.schoolYear))}
            >
              {schoolYearOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
            {fieldErrors.schoolYear ? (
              <p
                id="section-year-error"
                role="alert"
                className="mt-1.5 flex items-start gap-1 text-[11px] font-semibold text-rose-700"
              >
                <AlertCircle className="mt-px h-3 w-3 shrink-0" />
                {fieldErrors.schoolYear}
              </p>
            ) : null}
          </div>
        </div>

        <div className="mt-5 flex flex-col-reverse gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[11px] text-slate-500">
            New sections start active and are immediately selectable for learner
            accounts.
          </p>
          <button
            type="submit"
            disabled={isCreating}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#000098] px-5 text-sm font-bold text-white shadow-sm transition hover:bg-blue-900 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isCreating ? (
              <Loader2 className="h-4 w-4 animate-spin text-[#FFD700]" />
            ) : (
              <Plus className="h-4 w-4 text-[#FFD700]" />
            )}
            {isCreating ? "Creating…" : "Add section"}
          </button>
        </div>
      </form>

      {/* ------------------------------ filters ------------------------------ */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search section or grade…"
            aria-label="Search sections"
            className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-9 text-sm text-slate-900 outline-none transition focus:border-[#000098] focus:ring-2 focus:ring-[#000098]/15"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>

        <div className="-mx-1 flex items-center gap-2 overflow-x-auto px-1 pb-0.5 sm:mx-0 sm:overflow-visible sm:px-0 sm:pb-0">
          <div
            role="group"
            aria-label="Filter by status"
            className="inline-flex shrink-0 rounded-xl bg-slate-100 p-1"
          >
            {(["ALL", "ACTIVE", "INACTIVE"] as const).map((option) => {
              const isActive = statusFilter === option;
              return (
                <button
                  key={option}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => setStatusFilter(option)}
                  className={`min-h-9 rounded-lg px-3 text-[11px] font-extrabold transition ${
                    isActive
                      ? "bg-white text-[#000098] shadow-sm"
                      : "text-slate-500 hover:text-slate-700"
                  }`}
                >
                  {option === "ALL" ? "All" : option === "ACTIVE" ? "Active" : "Inactive"}
                </button>
              );
            })}
          </div>

          <select
            value={gradeFilter}
            onChange={(event) => setGradeFilter(event.target.value)}
            aria-label="Filter by grade level"
            className="h-11 shrink-0 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-bold text-slate-700 outline-none transition focus:border-[#000098] focus:ring-2 focus:ring-[#000098]/15"
          >
            <option value="ALL">All grades</option>
            {grades.map((level) => (
              <option key={level} value={String(level)}>
                Grade {level}
              </option>
            ))}
          </select>

          <select
            value={yearFilter}
            onChange={(event) => setYearFilter(event.target.value)}
            aria-label="Filter by school year"
            className="h-11 shrink-0 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-bold text-slate-700 outline-none transition focus:border-[#000098] focus:ring-2 focus:ring-[#000098]/15"
          >
            <option value="ALL">All years</option>
            {years.map((year) => (
              <option key={year} value={year}>
                {year}
              </option>
            ))}
          </select>
        </div>
      </div>

      {hasLoaded ? (
        <p aria-live="polite" className="flex flex-wrap items-center gap-x-2 text-[11px] font-semibold text-slate-500">
          <span className="text-slate-700">
            {filtered.length.toLocaleString()} of {sections.length.toLocaleString()} sections
          </span>
          <span aria-hidden="true">·</span>
          <span>{activeCount.toLocaleString()} active</span>
          {hasActiveFilters ? (
            <button
              type="button"
              onClick={clearFilters}
              className="font-bold text-[#000098] underline decoration-dotted underline-offset-2 hover:text-blue-900"
            >
              Clear filters
            </button>
          ) : null}
        </p>
      ) : null}

      {/* ------------------------------- states ------------------------------- */}
      {loadError && sections.length > 0 ? (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-rose-900 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <p className="text-sm">{loadError}</p>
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

      {isLoading && !hasLoaded ? (
        <div className="space-y-2.5" aria-busy="true">
          {[0, 1, 2].map((key) => (
            <div key={key} className="h-[68px] animate-pulse rounded-2xl bg-slate-200/70" />
          ))}
        </div>
      ) : loadError && sections.length === 0 ? (
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 bg-white p-6 text-center shadow-sm"
        >
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
            <AlertCircle className="h-6 w-6" />
          </span>
          <h2 className="mt-3 text-base font-bold text-slate-900">
            Sections unavailable
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-600">{loadError}</p>
          <button
            type="button"
            onClick={() => void load("initial")}
            className="mt-4 inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-[#000098] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-blue-900"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Try again
          </button>
        </div>
      ) : sections.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-12 text-center">
          <Users className="mx-auto h-9 w-9 text-slate-300" />
          <h2 className="mt-2 text-sm font-bold text-slate-800">No sections yet</h2>
          <p className="mx-auto mt-1 max-w-sm text-xs text-slate-500">
            Add your first class section above so learners can be assigned to a
            Virtual Garden.
          </p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-12 text-center">
          <Search className="mx-auto h-9 w-9 text-slate-300" />
          <h2 className="mt-2 text-sm font-bold text-slate-800">
            No sections match your filters
          </h2>
          <p className="mx-auto mt-1 max-w-sm text-xs text-slate-500">
            Try a different search term or reset the filters.
          </p>
          <button
            type="button"
            onClick={clearFilters}
            className="mt-3 inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
          >
            <X className="h-3.5 w-3.5" />
            Clear filters
          </button>
        </div>
      ) : (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          {filtered.map((section) => {
            const isPending = pendingKeys.has(section.key);
            const isConfirming = confirmKey === section.key;

            return (
              <li
                key={section.key}
                className={`flex flex-col gap-3 px-4 py-3.5 transition-colors sm:flex-row sm:items-center sm:justify-between sm:gap-4 ${
                  section.isActive ? "" : "bg-slate-50/60"
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    aria-hidden="true"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#000098]/5 text-[11px] font-black text-[#000098]"
                  >
                    {section.gradeLevel !== null ? `G${section.gradeLevel}` : "—"}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-slate-900">
                      {section.name}
                    </p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11px] font-medium text-slate-500">
                      <span>
                        {section.gradeLevel !== null
                          ? `Grade ${section.gradeLevel}`
                          : "Grade —"}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{section.schoolYear}</span>
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center justify-between gap-2 sm:justify-end">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-bold ring-1 ring-inset ${
                      section.isActive
                        ? "bg-emerald-50 text-emerald-800 ring-emerald-200"
                        : "bg-slate-100 text-slate-600 ring-slate-200"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`h-1.5 w-1.5 rounded-full ${
                        section.isActive ? "bg-emerald-500" : "bg-slate-400"
                      }`}
                    />
                    {section.isActive ? "Active" : "Inactive"}
                  </span>

                  {section.sectionId === null ? (
                    <span className="text-[11px] font-semibold text-slate-400">No ID</span>
                  ) : isPending ? (
                    <span className="inline-flex items-center gap-1.5 px-1 text-[11px] font-bold text-slate-500">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Saving
                    </span>
                  ) : isConfirming ? (
                    <span className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void toggleActive(section, false)}
                        className="rounded-lg bg-rose-600 px-2.5 py-1.5 text-[11px] font-bold text-white transition hover:bg-rose-700"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmKey(null)}
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 transition hover:bg-slate-50"
                      >
                        Cancel
                      </button>
                    </span>
                  ) : section.isActive ? (
                    <button
                      type="button"
                      onClick={() => setConfirmKey(section.key)}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
                    >
                      Deactivate
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void toggleActive(section, true)}
                      className="rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-bold text-white transition hover:bg-emerald-700"
                    >
                      Activate
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}