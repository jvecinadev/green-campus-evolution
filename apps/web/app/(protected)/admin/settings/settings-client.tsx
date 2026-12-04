"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AlertCircle,
  Braces,
  Check,
  Loader2,
  RefreshCw,
  RotateCcw,
  Save,
  Settings2,
  ShieldCheck,
} from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api";
import { toast } from "sonner";

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

type UnknownRecord = Record<string, unknown>;
type FieldKind = "number" | "boolean" | "string" | "text" | "json";

type FieldDescriptor = {
  key: string;
  label: string;
  kind: FieldKind;
  hint: string | null;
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

function getApiErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    if (typeof error.detail === "string" && error.detail.trim()) {
      return error.detail.trim();
    }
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

  const push = (rawKey: unknown, rawMessage: unknown) => {
    if (typeof rawKey !== "string" || result[rawKey]) return;

    const message =
      typeof rawMessage === "string"
        ? rawMessage
        : Array.isArray(rawMessage)
          ? rawMessage.find((value) => typeof value === "string")
          : undefined;

    if (typeof message === "string" && message.trim()) {
      result[rawKey] = message.trim();
    }
  };

  for (const source of sources) {
    if (Array.isArray(source)) {
      for (const entry of source) {
        if (!isRecord(entry)) continue;
        const loc = entry.loc ?? entry.location ?? entry.field;
        const rawMessage = entry.msg ?? entry.message ?? entry.detail;
        const token = Array.isArray(loc)
          ? [...loc].reverse().find((part) => typeof part === "string")
          : loc;
        push(token, rawMessage);
      }
      continue;
    }

    if (isRecord(source)) {
      for (const [rawKey, rawMessage] of Object.entries(source)) {
        push(rawKey, rawMessage);
      }
    }
  }

  return result;
}

/* ------------------------------------------------------------------ */
/* Settings shape helpers                                              */
/* ------------------------------------------------------------------ */

function extractSettings(payload: unknown): UnknownRecord {
  if (!isRecord(payload)) return {};
  if (isRecord(payload.settings)) return payload.settings;

  for (const key of ["config", "configuration", "values", "items", "data"]) {
    const candidate = payload[key];
    if (isRecord(candidate)) return candidate;
  }

  return payload;
}

function prettyJson(value: unknown): string {
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return "{}";
  }
}

function stableSerialize(value: unknown): string {
  const seen = new WeakSet<object>();

  const walk = (node: unknown): unknown => {
    if (node === null || typeof node !== "object") return node;
    if (seen.has(node)) return "[Circular]";
    seen.add(node);

    if (Array.isArray(node)) return node.map(walk);

    const out: UnknownRecord = {};
    for (const key of Object.keys(node as UnknownRecord).sort()) {
      out[key] = walk((node as UnknownRecord)[key]);
    }
    return out;
  };

  try {
    return JSON.stringify(walk(value));
  } catch {
    return "";
  }
}

function parseSettingsJson(raw: string): {
  value: UnknownRecord | null;
  error: string | null;
} {
  if (!raw.trim()) return { value: null, error: "The JSON payload is empty." };

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    return {
      value: null,
      error: error instanceof Error ? error.message : "Invalid JSON.",
    };
  }

  if (!isRecord(parsed)) {
    return {
      value: null,
      error: 'The top level must be a JSON object like { "key": value }.',
    };
  }

  return { value: parsed, error: null };
}

/* ------------------------------------------------------------------ */
/* Field inference                                                     */
/* ------------------------------------------------------------------ */

const ACRONYMS: Record<string, string> = {
  ai: "AI",
  id: "ID",
  url: "URL",
  api: "API",
  csv: "CSV",
  json: "JSON",
  ui: "UI",
  ux: "UX",
};

function humanizeKey(key: string): string {
  const spaced = key
    .replace(/[_-]+/g, " ")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/\s+/g, " ")
    .trim();

  if (!spaced) return key;

  return spaced
    .split(" ")
    .map((word) => {
      const lower = word.toLowerCase();
      if (ACRONYMS[lower]) return ACRONYMS[lower];
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(" ");
}

function inferFieldKind(value: unknown): FieldKind {
  if (typeof value === "boolean") return "boolean";
  if (typeof value === "number") return "number";

  if (typeof value === "string") {
    return value.length > 60 || value.includes("\n") ? "text" : "string";
  }

  if (value === null) return "string";
  return "json";
}

function describeKind(kind: FieldKind): string | null {
  return kind === "json"
    ? "Structured value. Switch to JSON mode to edit."
    : null;
}

function validateDraft(draft: UnknownRecord): Record<string, string> {
  const errors: Record<string, string> = {};

  for (const [key, value] of Object.entries(draft)) {
    if (typeof value === "number" && !Number.isFinite(value)) {
      errors[key] = "Enter a finite number.";
    } else if (typeof value === "string" && value.length > 5000) {
      errors[key] = "Keep the value under 5,000 characters.";
    }
  }

  return errors;
}

/* ------------------------------------------------------------------ */
/* Field row                                                           */
/* ------------------------------------------------------------------ */

function SettingsRow({
  descriptor,
  value,
  error,
  modified,
  onChange,
}: {
  descriptor: FieldDescriptor;
  value: unknown;
  error?: string;
  modified: boolean;
  onChange: (next: unknown) => void;
}) {
  const safeKey = descriptor.key.replace(/[^a-zA-Z0-9_-]/g, "-");
  const inputId = `setting-${safeKey}`;
  const labelId = `${inputId}-label`;
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;
  const describedBy = error ? `${hintId} ${errorId}` : hintId;

  const isInline = descriptor.kind === "number" || descriptor.kind === "boolean";

  const fieldClass = `w-full rounded-xl border bg-white text-sm text-slate-900 outline-none transition focus:ring-2 ${
    error
      ? "border-rose-300 focus:border-rose-400 focus:ring-rose-100"
      : "border-slate-300 focus:border-[#000098] focus:ring-[#000098]/15"
  }`;

  return (
    <div className="py-4 first:pt-0 last:pb-0">
      <div
        className={`flex flex-col gap-2 ${
          isInline ? "sm:flex-row sm:items-center sm:justify-between sm:gap-6" : ""
        }`}
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {descriptor.kind === "boolean" ? (
              <span
                id={labelId}
                className="text-xs font-semibold text-slate-800"
              >
                {descriptor.label}
              </span>
            ) : (
              <label
                htmlFor={inputId}
                className="text-xs font-semibold text-slate-800"
              >
                {descriptor.label}
              </label>
            )}

            <code className="rounded bg-slate-100 px-1 py-px font-mono text-[10px] text-slate-600">
              {descriptor.key}
            </code>

            {modified ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-amber-800 ring-1 ring-inset ring-amber-200">
                Changed
              </span>
            ) : null}
          </div>

          {descriptor.hint ? (
            <p id={hintId} className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
              {descriptor.hint}
            </p>
          ) : (
            <span id={hintId} className="sr-only">
              {descriptor.label}
            </span>
          )}
        </div>

        <div className={isInline ? "w-full sm:w-56 sm:shrink-0" : "w-full"}>
          {descriptor.kind === "boolean" ? (
            <button
              type="button"
              role="switch"
              id={inputId}
              aria-checked={Boolean(value)}
              aria-labelledby={labelId}
              aria-describedby={describedBy}
              onClick={() => onChange(!Boolean(value))}
              className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#000098] focus-visible:ring-offset-2 ${
                Boolean(value) ? "bg-emerald-500" : "bg-slate-300"
              }`}
            >
              <span
                aria-hidden="true"
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                  Boolean(value) ? "translate-x-6" : "translate-x-1"
                }`}
              />
            </button>
          ) : descriptor.kind === "number" ? (
            <input
              id={inputId}
              type="number"
              step="any"
              inputMode="decimal"
              value={
                typeof value === "number" && Number.isFinite(value) ? value : ""
              }
              onChange={(event) => {
                const raw = event.target.value;
                if (raw.trim() === "") {
                  onChange(null);
                  return;
                }
                const parsed = Number(raw);
                onChange(Number.isFinite(parsed) ? parsed : null);
              }}
              aria-describedby={describedBy}
              aria-invalid={Boolean(error)}
              className={`h-11 ${fieldClass} px-3`}
            />
          ) : descriptor.kind === "string" ? (
            <input
              id={inputId}
              type="text"
              value={typeof value === "string" ? value : ""}
              onChange={(event) => onChange(event.target.value)}
              aria-describedby={describedBy}
              aria-invalid={Boolean(error)}
              className={`h-11 ${fieldClass} px-3`}
            />
          ) : descriptor.kind === "text" ? (
            <textarea
              id={inputId}
              rows={3}
              value={typeof value === "string" ? value : ""}
              onChange={(event) => onChange(event.target.value)}
              aria-describedby={describedBy}
              aria-invalid={Boolean(error)}
              className={`min-h-[88px] resize-y ${fieldClass} px-3 py-2.5`}
            />
          ) : (
            <div>
              <pre className="max-h-44 overflow-auto rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-[11px] leading-relaxed text-slate-700">
                {prettyJson(value)}
              </pre>
              <p className="mt-1.5 flex items-center gap-1 text-[11px] font-semibold text-slate-500">
                <Braces className="h-3 w-3" />
                Read-only in form mode
              </p>
            </div>
          )}
        </div>
      </div>

      {error ? (
        <p
          id={errorId}
          role="alert"
          className="mt-1.5 flex items-start gap-1 text-[11px] font-semibold text-rose-700"
        >
          <AlertCircle className="mt-px h-3 w-3 shrink-0" />
          {error}
        </p>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export default function AdminSettingsPage() {
  const [original, setOriginal] = useState<UnknownRecord | null>(null);
  const [draft, setDraft] = useState<UnknownRecord>({});
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const [mode, setMode] = useState<"form" | "json">("form");
  const [jsonBuffer, setJsonBuffer] = useState("{}");
  const [jsonError, setJsonError] = useState<string | null>(null);

  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  /* ----------------------------- data load ----------------------------- */

  const load = useCallback(async (mode: "initial" | "refresh") => {
    if (mode === "initial") {
      setIsLoading(true);
    } else {
      setIsRefreshing(true);
    }
    setLoadError(null);

    try {
      const payload = await apiFetch<unknown>("/admin/settings");

      if (!mountedRef.current) return;

      const settings = extractSettings(payload);

      setOriginal(settings);
      setDraft(settings);
      setJsonBuffer(prettyJson(settings));
      setJsonError(null);
      setFieldErrors({});
      setSaveError(null);
    } catch (error) {
      if (!mountedRef.current) return;
      setLoadError(
        getApiErrorMessage(error, "System settings could not be loaded.")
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

  const descriptors = useMemo<FieldDescriptor[]>(() => {
    return Object.entries(draft).map(([key, value]) => {
      const kind = inferFieldKind(value);
      return {
        key,
        label: humanizeKey(key),
        kind,
        hint: describeKind(kind),
      };
    });
  }, [draft]);

  const isDirty = useMemo(() => {
    if (!original) return false;
    return stableSerialize(original) !== stableSerialize(draft);
  }, [original, draft]);

  const changeCount = useMemo(() => {
    if (!original) return 0;

    const keys = new Set([...Object.keys(original), ...Object.keys(draft)]);
    let count = 0;

    for (const key of keys) {
      if (stableSerialize(original[key]) !== stableSerialize(draft[key])) {
        count += 1;
      }
    }

    return count;
  }, [original, draft]);

  const modifiedKeys = useMemo(() => {
    const set = new Set<string>();
    if (!original) return set;

    const keys = new Set([...Object.keys(original), ...Object.keys(draft)]);
    for (const key of keys) {
      if (stableSerialize(original[key]) !== stableSerialize(draft[key])) {
        set.add(key);
      }
    }

    return set;
  }, [original, draft]);

  /* ----------------------------- actions ----------------------------- */

  const updateField = (key: string, next: unknown) => {
    setDraft((previous) => ({ ...previous, [key]: next }));
    setFieldErrors((previous) => {
      if (!previous[key]) return previous;
      const copy = { ...previous };
      delete copy[key];
      return copy;
    });
    setSaveError(null);
  };

  const switchMode = (next: "form" | "json") => {
    if (next === mode) return;

    if (next === "json") {
      setJsonBuffer(prettyJson(draft));
      setJsonError(null);
      setMode("json");
      return;
    }

    if (jsonError) {
      toast.error("Fix the JSON before returning to form mode.");
      return;
    }

    setMode("form");
  };

  const handleJsonChange = (raw: string) => {
    setJsonBuffer(raw);

    const { value, error } = parseSettingsJson(raw);

    if (error || !value) {
      setJsonError(error ?? "Invalid JSON.");
      return;
    }

    setJsonError(null);
    setDraft(value);
    setFieldErrors({});
    setSaveError(null);
  };

  const discard = () => {
    if (!original) return;

    setDraft(original);
    setJsonBuffer(prettyJson(original));
    setJsonError(null);
    setFieldErrors({});
    setSaveError(null);
    toast.info("Reverted to the last saved settings.");
  };

  const handleSave = async () => {
    if (isSaving) return;

    if (mode === "json" && jsonError) {
      toast.error("Fix the JSON errors before saving.");
      return;
    }

    if (!isDirty) {
      toast.info("There are no changes to save.");
      return;
    }

    const errors = validateDraft(draft);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setMode("form");
      toast.error("Please fix the highlighted fields.");
      return;
    }

    setIsSaving(true);
    setSaveError(null);

    try {
      try {
        await apiFetch("/admin/settings", {
          method: "PATCH",
          body: { settings: draft },
        });
      } catch (error) {
        // Some deployments only expose PUT for this resource.
        if (getErrorStatus(error) === 405) {
          await apiFetch("/admin/settings", {
            method: "PUT",
            body: { settings: draft },
          });
        } else {
          throw error;
        }
      }

      if (!mountedRef.current) return;

      setOriginal(draft);
      setFieldErrors({});
      toast.success("System settings saved.");
    } catch (error) {
      if (!mountedRef.current) return;

      const message = getApiErrorMessage(
        error,
        "System settings could not be saved."
      );

      setSaveError(message);

      const mapped = extractFieldErrors(error);
      if (Object.keys(mapped).length > 0) setFieldErrors(mapped);

      toast.error(message);
    } finally {
      if (mountedRef.current) setIsSaving(false);
    }
  };

  /* --------------------------- unsaved guard --------------------------- */

  useEffect(() => {
    if (!isDirty) return;

    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };

    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [isDirty]);

  /* ----------------------------- rendering ----------------------------- */

  const hasFields = descriptors.length > 0;

  return (
    <div className="w-full space-y-4 pb-8 sm:space-y-6">
      {/* ------------------------------ header ------------------------------ */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.16em] text-emerald-700">
            <ShieldCheck className="h-3.5 w-3.5" />
            Admin controls
          </p>
          <h1 className="mt-1 text-2xl font-bold text-[#000098]">
            System Settings
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Gamification thresholds, AI screening bands, and reward limits used
            across every section.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start">
          <div
            role="group"
            aria-label="Editor mode"
            className="inline-flex rounded-xl bg-slate-100 p-1"
          >
            <button
              type="button"
              aria-pressed={mode === "form"}
              onClick={() => switchMode("form")}
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-[11px] font-extrabold transition ${
                mode === "form"
                  ? "bg-white text-[#000098] shadow-sm"
                  : "text-slate-500 hover:text-slate-700"
              }`}
            >
              <Settings2 className="h-3.5 w-3.5" />
              Form
            </button>
            <button
              type="button"
              aria-pressed={mode === "json"}
              onClick={() => switchMode("json")}
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-[11px] font-extrabold transition ${
                mode === "json"
                  ? "bg-white text-[#000098] shadow-sm"
                  : "text-slate-500 hover:text-slate-700"
              }`}
            >
              <Braces className="h-3.5 w-3.5" />
              JSON
            </button>
          </div>

          <button
            type="button"
            onClick={() => void load("refresh")}
            disabled={isRefreshing || isSaving}
            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-[#000098] shadow-sm transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isRefreshing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            {isRefreshing ? "Refreshing" : "Reload"}
          </button>
        </div>
      </header>

      {/* ----------------------------- states ----------------------------- */}
      {isLoading && !hasLoaded ? (
        <div className="space-y-3" aria-busy="true">
          <div className="h-64 animate-pulse rounded-2xl bg-slate-200/70" />
          <div className="h-20 animate-pulse rounded-2xl bg-slate-200/70" />
        </div>
      ) : !original && loadError ? (
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 bg-white p-6 text-center shadow-sm"
        >
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
            <AlertCircle className="h-6 w-6" />
          </span>
          <h2 className="mt-3 text-base font-bold text-slate-900">
            Settings unavailable
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-600">
            {loadError}
          </p>
          <button
            type="button"
            onClick={() => void load("initial")}
            className="mt-4 inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-[#000098] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-blue-900"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Try again
          </button>
        </div>
      ) : (
        <>
          {loadError ? (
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

          {saveError ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-rose-900"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <p className="text-sm">{saveError}</p>
            </div>
          ) : null}

          <form
            onSubmit={(event: React.FormEvent<HTMLFormElement>) => {
              event.preventDefault();
              void handleSave();
            }}
            noValidate
            className="rounded-2xl border border-slate-200 bg-white shadow-sm"
          >
            {mode === "json" ? (
              <div className="p-5 sm:p-6">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <h2 className="text-base font-bold text-[#000098]">
                    JSON payload
                  </h2>
                  <p className="text-xs text-slate-500">
                    Advanced — changes apply when the JSON is valid.
                  </p>
                </div>

                <textarea
                  value={jsonBuffer}
                  onChange={(event) => handleJsonChange(event.target.value)}
                  rows={20}
                  spellCheck={false}
                  autoComplete="off"
                  aria-label="Settings JSON payload"
                  aria-invalid={Boolean(jsonError)}
                  aria-describedby="settings-json-status"
                  className={`mt-4 min-h-[320px] w-full resize-y rounded-xl border bg-slate-50 p-4 font-mono text-[12px] leading-6 text-slate-800 outline-none transition focus:bg-white focus:ring-2 ${
                    jsonError
                      ? "border-rose-300 focus:border-rose-400 focus:ring-rose-100"
                      : "border-slate-300 focus:border-[#000098] focus:ring-[#000098]/15"
                  }`}
                />

                <p
                  id="settings-json-status"
                  role={jsonError ? "alert" : undefined}
                  aria-live="polite"
                  className={`mt-2 flex items-start gap-1.5 text-[11px] font-semibold ${
                    jsonError ? "text-rose-700" : "text-emerald-700"
                  }`}
                >
                  {jsonError ? (
                    <>
                      <AlertCircle className="mt-px h-3.5 w-3.5 shrink-0" />
                      {jsonError}
                    </>
                  ) : (
                    <>
                      <Check className="mt-px h-3.5 w-3.5 shrink-0" />
                      Valid JSON — ready to save.
                    </>
                  )}
                </p>
              </div>
            ) : !hasFields ? (
              <div className="px-5 py-12 text-center sm:px-6">
                <Settings2 className="mx-auto h-9 w-9 text-slate-300" />
                <h2 className="mt-2 text-sm font-bold text-slate-800">
                  No settings configured
                </h2>
                <p className="mx-auto mt-1 max-w-sm text-xs text-slate-500">
                  This deployment has no saved settings yet. Use JSON mode to
                  add the first configuration keys.
                </p>
                <button
                  type="button"
                  onClick={() => switchMode("json")}
                  className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-xl bg-[#000098] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-blue-900"
                >
                  <Braces className="h-3.5 w-3.5 text-[#FFD700]" />
                  Open JSON editor
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 px-5 py-1 sm:px-6">
                {descriptors.map((descriptor) => (
                  <SettingsRow
                    key={descriptor.key}
                    descriptor={descriptor}
                    value={draft[descriptor.key]}
                    error={fieldErrors[descriptor.key]}
                    modified={modifiedKeys.has(descriptor.key)}
                    onChange={(next) => updateField(descriptor.key, next)}
                  />
                ))}
              </div>
            )}

            {/* ------------------------- action footer ------------------------- */}
            <div className="flex flex-col gap-3 border-t border-slate-200 bg-slate-50/70 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <p
                aria-live="polite"
                className={`flex items-center gap-1.5 text-[11px] font-semibold ${
                  isDirty ? "text-amber-800" : "text-emerald-700"
                }`}
              >
                {isDirty ? (
                  <>
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 rounded-full bg-amber-500"
                    />
                    {changeCount} unsaved change
                    {changeCount === 1 ? "" : "s"}
                  </>
                ) : (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    All changes saved
                  </>
                )}
              </p>

              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
                <button
                  type="button"
                  onClick={discard}
                  disabled={!isDirty || isSaving}
                  className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Discard
                </button>

                <button
                  type="submit"
                  disabled={!isDirty || isSaving || Boolean(jsonError && mode === "json")}
                  className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-[#000098] px-5 text-xs font-bold text-white shadow-sm transition hover:bg-blue-900 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isSaving ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#FFD700]" />
                  ) : (
                    <Save className="h-3.5 w-3.5 text-[#FFD700]" />
                  )}
                  {isSaving ? "Saving…" : "Save changes"}
                </button>
              </div>
            </div>
          </form>

          <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-slate-500">
            <ShieldCheck className="mt-px h-3.5 w-3.5 shrink-0 text-emerald-600" />
            Changes apply to new verifications and rank calculations. Existing
            awarded points are not recalculated retroactively.
          </p>
        </>
      )}
    </div>
  );
}