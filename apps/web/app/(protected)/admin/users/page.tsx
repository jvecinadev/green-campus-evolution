"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import Link from "next/link";
import {
  AlertCircle,
  Eye,
  EyeOff,
  FileSpreadsheet,
  GraduationCap,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  UserCheck,
  UserX,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { apiFetch, ApiError } from "@/lib/api";
import { CsvImportDialog } from "@/components/admin/csv-import-dialog";

type DataRecord = Record<string, unknown>;

type AdminUser = {
  key: string;
  id: string | null;
  username: string;
  fullName: string;
  role: string;
  sectionId: number | null;
  sectionName: string | null;
  isActive: boolean;
};

type SectionOption = {
  id: number;
  name: string;
  gradeLevel: number | null;
};

const ROLE_OPTIONS = [
  { value: "LEARNER", label: "Learner" },
  { value: "OFFICER", label: "Officer" },
  { value: "ADMIN", label: "Admin" },
] as const;

const FIELD_ALIASES: Record<string, string> = {
  username: "username",
  full_name: "full_name",
  name: "full_name",
  role: "role",
  section_id: "section_id",
  section: "section_id",
  temporary_password: "temporary_password",
  temp_password: "temporary_password",
  password: "temporary_password",
};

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

function resolveActiveFlag(value: unknown): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value === 1;
  const text = getText(value)?.toLowerCase();
  if (text === "false" || text === "inactive" || text === "0") return false;
  if (text === "true" || text === "active" || text === "1") return true;
  return true;
}

function normalizeUser(value: unknown, index: number): AdminUser | null {
  if (!isRecord(value)) return null;

  const id = getText(value.user_id) ?? getText(value.id);
  const username = getText(value.username) ?? getText(value.user_name);
  if (!id && !username) return null;

  return {
    key: id ?? `${username ?? "user"}-${index}`,
    id,
    username: username ?? "Unnamed account",
    fullName:
      getText(value.full_name) ?? getText(value.fullName) ?? getText(value.name) ?? "—",
    role: (getText(value.role) ?? getText(value.role_name) ?? "LEARNER").toUpperCase(),
    sectionId: toFiniteNumber(value.section_id) ?? null,
    sectionName: getText(value.section_name) ?? null,
    isActive: resolveActiveFlag(value.is_active ?? value.active ?? value.isActive),
  };
}

function normalizeUsersResponse(value: unknown): {
  users: AdminUser[];
  total: number;
} {
  const rawItems = Array.isArray(value)
    ? value
    : isRecord(value)
      ? (Array.isArray(value.items)
          ? value.items
          : Array.isArray(value.users)
            ? value.users
            : Array.isArray(value.data)
              ? value.data
              : Array.isArray(value.results)
                ? value.results
                : [])
      : [];

  const users = rawItems
    .map((item, index) => normalizeUser(item, index))
    .filter((item): item is AdminUser => item !== null);

  const total = isRecord(value)
    ? toFiniteNumber(value.total) ?? toFiniteNumber(value.count) ?? users.length
    : users.length;

  return { users, total: Math.max(0, Math.trunc(total)) };
}

function normalizeSectionsResponse(value: unknown): SectionOption[] {
  const rawItems = Array.isArray(value)
    ? value
    : isRecord(value)
      ? (Array.isArray(value.items)
          ? value.items
          : Array.isArray(value.sections)
            ? value.sections
            : Array.isArray(value.data)
              ? value.data
              : [])
      : [];

  const sections: SectionOption[] = [];

  for (const item of rawItems) {
    if (!isRecord(item)) continue;

    const id =
      toFiniteNumber(item.id) ??
      toFiniteNumber(item.section_id) ??
      toFiniteNumber(item.sectionId);

    if (id === undefined) continue;

    const name =
      getText(item.section_name) ??
      getText(item.name) ??
      getText(item.label) ??
      `Section ${id}`;

    sections.push({
      id,
      name,
      gradeLevel: toFiniteNumber(item.grade_level) ?? null,
    });
  }

  return sections.sort((a, b) => {
    const gradeDiff = (a.gradeLevel ?? 0) - (b.gradeLevel ?? 0);
    if (gradeDiff !== 0) return gradeDiff;
    return a.name.localeCompare(b.name);
  });
}

function sectionLabel(section: SectionOption): string {
  return section.gradeLevel !== null
    ? `Grade ${section.gradeLevel} · ${section.name}`
    : section.name;
}

function extractApiProblem(error: unknown): {
  message: string;
  fieldErrors: Record<string, string>;
} {
  const fieldErrors: Record<string, string> = {};
  let message = "";

  if (error instanceof ApiError && error.detail) {
    message = error.detail;
  }

  const candidates: unknown[] = [error];

  if (isRecord(error)) {
    candidates.push(error.body, error.data, error.payload, error.problem);
  }

  for (const candidate of candidates) {
    if (!isRecord(candidate)) continue;

    const detail = candidate.detail ?? candidate.title ?? candidate.message;

    if (!message) {
      const text = getText(detail);
      if (text) message = text;
    }

    const errors = candidate.errors;

    if (Array.isArray(errors)) {
      for (const entry of errors) {
        const entryRecord = isRecord(entry) ? entry : null;
        if (!entryRecord) continue;

        const loc = Array.isArray(entryRecord.loc) ? entryRecord.loc : [];
        const lastSegment = loc.length ? String(loc[loc.length - 1]) : "";
        const field = FIELD_ALIASES[lastSegment] ?? lastSegment;
        const msg =
          getText(entryRecord.msg) ??
          getText(entryRecord.message) ??
          getText(entryRecord.detail);

        if (field && msg) fieldErrors[field] = msg;
      }
    } else if (isRecord(errors)) {
      for (const [rawKey, rawValue] of Object.entries(errors)) {
        const field = FIELD_ALIASES[rawKey] ?? rawKey;
        const msg = Array.isArray(rawValue)
          ? rawValue.map((entry) => getText(entry) ?? "").join(" ").trim()
          : getText(rawValue) ?? "";

        if (field && msg) fieldErrors[field] = msg;
      }
    }
  }

  if (!message) {
    if (Object.keys(fieldErrors).length > 0) {
      message = "Please correct the highlighted fields.";
    } else if (error instanceof Error && error.message) {
      message = error.message;
    } else {
      message = "Something went wrong. Please try again.";
    }
  }

  return { message, fieldErrors };
}

function useDialogA11y(isOpen: boolean, onClose: () => void) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const initialFocusRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    const previousOverflow = document.body.style.overflow;
    const previousFocus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    document.body.style.overflow = "hidden";

    const frame = window.requestAnimationFrame(() => {
      const target =
        initialFocusRef.current ??
        containerRef.current?.querySelector<HTMLElement>(
          'input:not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled])',
        );

      target?.focus();
    });

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }

      if (event.key !== "Tab") return;

      const focusables = containerRef.current?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      );

      if (!focusables?.length) return;

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;
      const outside = !containerRef.current?.contains(active);

      if (event.shiftKey && (active === first || outside)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || outside)) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, [isOpen, onClose]);

  return { containerRef, initialFocusRef };
}

function RoleBadge({ role }: { role: string }) {
  const normalized = role.toUpperCase();

  const className =
    normalized === "ADMIN"
      ? "border-amber-300 bg-brand-gold-light text-slate-900"
      : normalized === "OFFICER"
        ? "border-emerald-200 bg-emerald-50 text-emerald-800"
        : "border-brand-blue/15 bg-brand-blue-light text-brand-blue";

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold tracking-wide ${className}`}
    >
      {humanize(normalized)}
    </span>
  );
}

function StatusBadge({ isActive }: { isActive: boolean }) {
  return isActive ? (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
      <UserCheck className="h-3 w-3" aria-hidden="true" />
      Active
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-800">
      <UserX className="h-3 w-3" aria-hidden="true" />
      Inactive
    </span>
  );
}

function FieldError({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p id={id} className="mt-1 flex items-start gap-1.5 text-xs font-medium text-rose-700">
      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}

export default function AdminUsersPage() {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshToken, setRefreshToken] = useState(0);

  const [sections, setSections] = useState<SectionOption[]>([]);
  const [sectionsError, setSectionsError] = useState<string | null>(null);
  const [sectionsToken, setSectionsToken] = useState(0);

  const [roleFilter, setRoleFilter] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");

  const [csvModalOpen, setCsvModalOpen] = useState(false);

  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [username, setUsername] = useState("");
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState("LEARNER");
  const [tempPassword, setTempPassword] = useState("");
  const [sectionId, setSectionId] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const [pendingToggle, setPendingToggle] = useState<AdminUser | null>(null);
  const [isToggling, setIsToggling] = useState(false);

  const closeCreateModal = useCallback(() => {
    setCreateModalOpen(false);
    setFieldErrors({});
  }, []);

  const closeConfirmDialog = useCallback(() => {
    if (isToggling) return;
    setPendingToggle(null);
  }, [isToggling]);

  const createDialog = useDialogA11y(createModalOpen, closeCreateModal);
  const confirmDialog = useDialogA11y(Boolean(pendingToggle), closeConfirmDialog);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setSearchQuery(searchInput.trim());
    }, 350);

    return () => window.clearTimeout(timeout);
  }, [searchInput]);

  const loadUsers = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);

    try {
      const params: Record<string, string> = {};
      if (roleFilter) params.role = roleFilter;
      if (searchQuery) params.q = searchQuery;

      const response = await apiFetch<unknown>("/admin/users", { params });
      const page = normalizeUsersResponse(response);

      setUsers(page.users);
      setTotal(page.total);
    } catch (error: unknown) {
      const { message } = extractApiProblem(error);
      setUsers([]);
      setTotal(0);
      setLoadError(message);
      toast.error(message);
    } finally {
      setIsLoading(false);
    }
  }, [roleFilter, searchQuery, refreshToken]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  useEffect(() => {
    let isActive = true;

    async function loadSections() {
      setSectionsError(null);

      try {
        const response = await apiFetch<unknown>("/admin/sections");
        if (!isActive) return;
        setSections(normalizeSectionsResponse(response));
      } catch (error: unknown) {
        if (!isActive) return;
        setSections([]);
        setSectionsError(
          extractApiProblem(error).message,
        );
      }
    }

    void loadSections();

    return () => {
      isActive = false;
    };
  }, [sectionsToken]);

  const sortedSections = useMemo(
    () =>
      [...sections].sort((a, b) => {
        const gradeDiff = (a.gradeLevel ?? 0) - (b.gradeLevel ?? 0);
        if (gradeDiff !== 0) return gradeDiff;
        return a.name.localeCompare(b.name);
      }),
    [sections],
  );

  const sectionById = useMemo(() => {
    const map = new Map<number, SectionOption>();
    for (const section of sections) map.set(section.id, section);
    return map;
  }, [sections]);

  const hasActiveFilters = Boolean(roleFilter) || Boolean(searchQuery);

  function openCreateModal() {
    setUsername("");
    setFullName("");
    setRole("LEARNER");
    setTempPassword("");
    setSectionId("");
    setShowPassword(false);
    setFieldErrors({});
    setCreateModalOpen(true);
  }

  function resetFilters() {
    setSearchInput("");
    setSearchQuery("");
    setRoleFilter("");
  }

  function validateCreate(): Record<string, string> {
    const errors: Record<string, string> = {};
    const trimmedUsername = username.trim();
    const trimmedName = fullName.trim();

    if (!trimmedUsername) {
      errors.username = "Username is required.";
    } else if (!/^[A-Za-z0-9._-]{3,50}$/.test(trimmedUsername)) {
      errors.username =
        "Use 3–50 characters: letters, numbers, dot, underscore, or hyphen.";
    }

    if (!trimmedName) {
      errors.full_name = "Full name is required.";
    } else if (trimmedName.length > 120) {
      errors.full_name = "Full name must be 120 characters or fewer.";
    }

    if (!ROLE_OPTIONS.some((option) => option.value === role)) {
      errors.role = "Select a valid role.";
    }

    if (!tempPassword) {
      errors.temporary_password = "A temporary password is required.";
    } else if (tempPassword.length < 8) {
      errors.temporary_password = "Use at least 8 characters.";
    }

    if (role === "LEARNER" && !sectionId) {
      errors.section_id =
        "Learners must be assigned to a section before the account can be created.";
    }

    return errors;
  }

  async function handleCreateUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;

    const errors = validateCreate();
    setFieldErrors(errors);

    if (Object.keys(errors).length > 0) {
      toast.error(
        errors.section_id ??
          errors.username ??
          errors.full_name ??
          errors.temporary_password ??
          errors.role ??
          "Please correct the highlighted fields.",
      );
      return;
    }

    setIsSubmitting(true);

    const payload: Record<string, unknown> = {
      username: username.trim(),
      full_name: fullName.trim(),
      role,
      temporary_password: tempPassword,
      temp_password: tempPassword,
    };

    if (sectionId) {
      payload.section_id = Number(sectionId);
    }

    try {
      await apiFetch("/admin/users", {
        method: "POST",
        body: payload,
      });

      toast.success(`Account "${username.trim()}" was created.`);
      setCreateModalOpen(false);
      setUsername("");
      setFullName("");
      setRole("LEARNER");
      setTempPassword("");
      setSectionId("");
      setFieldErrors({});
      setRefreshToken((current) => current + 1);
    } catch (error: unknown) {
      const problem = extractApiProblem(error);
      setFieldErrors(problem.fieldErrors);

      if (error instanceof ApiError && error.status === 409) {
        setFieldErrors((current) => ({
          ...current,
          username:
            current.username ?? "This username is already taken. Choose another.",
        }));
      }

      toast.error(problem.message);
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleToggleActive() {
    const target = pendingToggle;
    if (!target || isToggling) return;

    if (!target.id) {
      toast.error("This account does not expose an update identifier.");
      return;
    }

    setIsToggling(true);

    try {
      await apiFetch(`/admin/users/${encodeURIComponent(target.id)}`, {
        method: "PATCH",
        body: { is_active: !target.isActive },
      });

      toast.success(
        `${target.username} was ${target.isActive ? "deactivated" : "activated"}.`,
      );
      setPendingToggle(null);
      setRefreshToken((current) => current + 1);
    } catch (error: unknown) {
      toast.error(extractApiProblem(error).message);
    } finally {
      setIsToggling(false);
    }
  }

  const isLearnerRole = role === "LEARNER";

  return (
    <main className="w-full space-y-5 pb-8">
      <header className="flex w-full flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-500">
            Administration · Accounts
          </p>
          <h1 className="mt-1 text-2xl font-bold text-[#000098]">
            Users &amp; CSV Import
          </h1>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600">
            Provision learner, officer, and admin accounts, then keep section
            assignments in order.
          </p>
        </div>

        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
          <button
            type="button"
            onClick={() => setCsvModalOpen(true)}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-brand-gold bg-brand-gold px-3 text-sm font-bold text-slate-950 shadow-sm transition-colors hover:bg-brand-gold-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue focus-visible:ring-offset-2 sm:px-4"
          >
            <FileSpreadsheet className="h-4 w-4 shrink-0" aria-hidden="true" />
            Import CSV
          </button>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-brand-blue px-3 text-sm font-bold text-white shadow-sm transition-colors hover:bg-brand-blue-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold focus-visible:ring-offset-2 sm:px-4"
          >
            <Plus className="h-4 w-4 shrink-0 text-brand-gold" aria-hidden="true" />
            Create user
          </button>
        </div>
      </header>

      <section
        aria-label="Filter accounts"
        className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <label htmlFor="user-search" className="sr-only">
              Search accounts
            </label>
            <input
              id="user-search"
              type="search"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Search by username or full name"
              className="min-h-11 w-full rounded-xl border border-slate-300 bg-white pl-10 pr-10 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/20"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput("")}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="role-filter" className="sr-only">
              Filter by role
            </label>
            <select
              id="role-filter"
              value={roleFilter}
              onChange={(event) => setRoleFilter(event.target.value)}
              className="min-h-11 flex-1 rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-800 outline-none transition focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/20 sm:flex-none"
            >
              <option value="">All roles</option>
              {ROLE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setRefreshToken((current) => current + 1)}
              disabled={isLoading}
              aria-label="Refresh account list"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-60"
            >
              {isLoading ? (
                <Loader2 className="h-4 w-4 animate-spin text-brand-blue" aria-hidden="true" />
              ) : (
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
          <p className="text-xs font-semibold text-slate-600" aria-live="polite">
            {isLoading
              ? "Loading accounts…"
              : `${total.toLocaleString()} ${total === 1 ? "account" : "accounts"}${
                  hasActiveFilters ? " matching your filters" : ""
                }`}
          </p>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="text-xs font-bold text-brand-blue underline underline-offset-2 transition-colors hover:text-brand-blue-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue focus-visible:ring-offset-2"
            >
              Reset filters
            </button>
          )}
        </div>
      </section>

      {loadError ? (
        <section
          role="alert"
          className="flex flex-col gap-4 rounded-2xl border border-rose-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-700" aria-hidden="true" />
            <div>
              <h2 className="font-bold text-slate-900">Accounts could not be loaded.</h2>
              <p className="mt-1 text-sm text-slate-600">{loadError}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setRefreshToken((current) => current + 1)}
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-brand-blue px-4 text-sm font-bold text-white transition-colors hover:bg-brand-blue-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold focus-visible:ring-offset-2"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Try again
          </button>
        </section>
      ) : isLoading ? (
        <section
          aria-busy="true"
          aria-live="polite"
          className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
        >
          <span className="sr-only">Loading accounts…</span>
          <div className="divide-y divide-slate-100">
            {Array.from({ length: 6 }, (_, index) => (
              <div key={index} className="flex items-center gap-4 p-4">
                <div className="h-10 w-10 shrink-0 animate-pulse rounded-xl bg-slate-200" />
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 w-40 animate-pulse rounded bg-slate-200" />
                  <div className="h-3 w-24 animate-pulse rounded bg-slate-100" />
                </div>
                <div className="hidden h-6 w-20 animate-pulse rounded-full bg-slate-100 sm:block" />
                <div className="h-9 w-24 animate-pulse rounded-lg bg-slate-100" />
              </div>
            ))}
          </div>
        </section>
      ) : users.length === 0 ? (
        <section className="rounded-2xl border border-slate-200 bg-white px-5 py-12 text-center shadow-sm">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-blue-light">
            <GraduationCap className="h-6 w-6 text-brand-blue" aria-hidden="true" />
          </div>
          <h2 className="mt-4 text-lg font-bold text-slate-900">
            {hasActiveFilters ? "No accounts match these filters" : "No accounts yet"}
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-600">
            {hasActiveFilters
              ? "Try a different role or search term, or reset the filters to see every account."
              : "Create the first account or import a CSV roster to get the school started."}
          </p>

          <div className="mt-5 flex flex-col justify-center gap-2 sm:flex-row">
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue focus-visible:ring-offset-2"
              >
                Reset filters
              </button>
            ) : (
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-brand-blue px-4 text-sm font-bold text-white transition-colors hover:bg-brand-blue-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold focus-visible:ring-offset-2"
              >
                <Plus className="h-4 w-4 text-brand-gold" aria-hidden="true" />
                Create user
              </button>
            )}
          </div>
        </section>
      ) : (
        <>
          {/* Desktop table */}
          <section className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm md:block">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <caption className="sr-only">
                  Accounts with role, section, status, and management actions
                </caption>
                <thead className="bg-brand-blue text-[11px] font-bold uppercase tracking-wide text-white">
                  <tr>
                    <th scope="col" className="px-4 py-3.5">Account</th>
                    <th scope="col" className="px-4 py-3.5">Role</th>
                    <th scope="col" className="px-4 py-3.5">Section</th>
                    <th scope="col" className="px-4 py-3.5">Status</th>
                    <th scope="col" className="px-4 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map((user) => {
                    const resolvedSection =
                      user.sectionName ??
                      (user.sectionId !== null
                        ? sectionById.get(user.sectionId)?.name ??
                          `Section ${user.sectionId}`
                        : null);

                    return (
                      <tr key={user.key} className="transition-colors hover:bg-slate-50">
                        <td className="px-4 py-3">
                          <p className="font-mono text-sm font-bold text-brand-blue">
                            {user.username}
                          </p>
                          <p className="mt-0.5 text-xs font-semibold text-slate-600">
                            {user.fullName}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <RoleBadge role={user.role} />
                        </td>
                        <td className="px-4 py-3 text-xs font-medium text-slate-700">
                          {resolvedSection ?? (
                            <span className="italic text-slate-400">Not assigned</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge isActive={user.isActive} />
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => setPendingToggle(user)}
                            className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue focus-visible:ring-offset-2 ${
                              user.isActive
                                ? "border-rose-300 bg-white text-rose-700 hover:bg-rose-50"
                                : "border-emerald-300 bg-white text-emerald-700 hover:bg-emerald-50"
                            }`}
                          >
                            {user.isActive ? (
                              <UserX className="h-3.5 w-3.5" aria-hidden="true" />
                            ) : (
                              <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            {user.isActive ? "Deactivate" : "Activate"}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Mobile cards */}
          <section
            aria-label="Accounts"
            className="grid grid-cols-1 gap-3 md:hidden"
          >
            {users.map((user) => {
              const resolvedSection =
                user.sectionName ??
                (user.sectionId !== null
                  ? sectionById.get(user.sectionId)?.name ??
                    `Section ${user.sectionId}`
                  : null);

              return (
                <article
                  key={user.key}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="break-all font-mono text-sm font-bold text-brand-blue">
                        {user.username}
                      </p>
                      <p className="mt-0.5 break-words text-sm font-semibold text-slate-800">
                        {user.fullName}
                      </p>
                    </div>
                    <StatusBadge isActive={user.isActive} />
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <RoleBadge role={user.role} />
                    <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                      {resolvedSection ?? "No section"}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setPendingToggle(user)}
                    className={`mt-3 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl border px-3 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue focus-visible:ring-offset-2 ${
                      user.isActive
                        ? "border-rose-300 bg-white text-rose-700 hover:bg-rose-50"
                        : "border-emerald-300 bg-white text-emerald-700 hover:bg-emerald-50"
                    }`}
                  >
                    {user.isActive ? (
                      <UserX className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <UserCheck className="h-4 w-4" aria-hidden="true" />
                    )}
                    {user.isActive ? "Deactivate account" : "Activate account"}
                  </button>
                </article>
              );
            })}
          </section>
        </>
      )}

      <CsvImportDialog
        isOpen={csvModalOpen}
        onClose={() => setCsvModalOpen(false)}
        onSuccess={() => setRefreshToken((current) => current + 1)}
      />

      {createModalOpen && (
        <div
          className="fixed inset-0 z-[100] flex items-end justify-center overflow-y-auto bg-slate-950/70 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={(event) => {
            if (event.target === event.currentTarget && !isSubmitting) {
              closeCreateModal();
            }
          }}
        >
          <div
            ref={createDialog.containerRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-user-title"
            className="w-full max-w-lg rounded-t-2xl border border-slate-200 bg-white shadow-2xl sm:rounded-2xl"
          >
            <header className="flex items-start justify-between gap-3 border-b border-slate-100 p-4 sm:p-5">
              <div className="min-w-0">
                <h2
                  id="create-user-title"
                  className="text-base font-bold text-brand-blue"
                >
                  Create account
                </h2>
                <p className="mt-0.5 text-xs leading-5 text-slate-600">
                  Learners require a section. Officers and admins do not.
                </p>
              </div>

              <button
                type="button"
                onClick={closeCreateModal}
                disabled={isSubmitting}
                aria-label="Close create account dialog"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue disabled:opacity-50"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </header>

            <form onSubmit={handleCreateUser} noValidate>
              <div className="max-h-[65vh] space-y-4 overflow-y-auto p-4 sm:max-h-none sm:p-5">
                <div>
                  <label
                    htmlFor="create-username"
                    className="block text-xs font-bold uppercase tracking-wide text-slate-700"
                  >
                    Username <span className="text-rose-600">*</span>
                  </label>
                  <input
                    ref={createDialog.initialFocusRef}
                    id="create-username"
                    type="text"
                    required
                    autoComplete="off"
                    value={username}
                    disabled={isSubmitting}
                    aria-invalid={Boolean(fieldErrors.username)}
                    aria-describedby={
                      fieldErrors.username ? "create-username-error" : undefined
                    }
                    onChange={(event) => {
                      setUsername(event.target.value);
                      if (fieldErrors.username) {
                        setFieldErrors(({ username: _removed, ...rest }) => rest);
                      }
                    }}
                    className={`mt-1.5 min-h-11 w-full rounded-xl border bg-white px-3 text-sm text-slate-900 outline-none transition disabled:bg-slate-50 ${
                      fieldErrors.username
                        ? "border-rose-400 focus:border-rose-500 focus:ring-2 focus:ring-rose-200"
                        : "border-slate-300 focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/20"
                    }`}
                  />
                  {fieldErrors.username && (
                    <FieldError id="create-username-error">
                      {fieldErrors.username}
                    </FieldError>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="create-full-name"
                    className="block text-xs font-bold uppercase tracking-wide text-slate-700"
                  >
                    Full name <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="create-full-name"
                    type="text"
                    required
                    autoComplete="off"
                    value={fullName}
                    disabled={isSubmitting}
                    aria-invalid={Boolean(fieldErrors.full_name)}
                    aria-describedby={
                      fieldErrors.full_name ? "create-full-name-error" : undefined
                    }
                    onChange={(event) => {
                      setFullName(event.target.value);
                      if (fieldErrors.full_name) {
                        setFieldErrors(({ full_name: _removed, ...rest }) => rest);
                      }
                    }}
                    className={`mt-1.5 min-h-11 w-full rounded-xl border bg-white px-3 text-sm text-slate-900 outline-none transition disabled:bg-slate-50 ${
                      fieldErrors.full_name
                        ? "border-rose-400 focus:border-rose-500 focus:ring-2 focus:ring-rose-200"
                        : "border-slate-300 focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/20"
                    }`}
                  />
                  {fieldErrors.full_name && (
                    <FieldError id="create-full-name-error">
                      {fieldErrors.full_name}
                    </FieldError>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="create-role"
                      className="block text-xs font-bold uppercase tracking-wide text-slate-700"
                    >
                      Role <span className="text-rose-600">*</span>
                    </label>
                    <select
                      id="create-role"
                      value={role}
                      disabled={isSubmitting}
                      onChange={(event) => {
                        const nextRole = event.target.value;
                        setRole(nextRole);
                        if (nextRole !== "LEARNER") {
                          setSectionId("");
                          setFieldErrors(({ section_id: _removed, ...rest }) => rest);
                        }
                      }}
                      className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none transition focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/20 disabled:bg-slate-50"
                    >
                      {ROLE_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="create-section"
                      className="block text-xs font-bold uppercase tracking-wide text-slate-700"
                    >
                      Section{" "}
                      {isLearnerRole ? (
                        <span className="text-rose-600">*</span>
                      ) : (
                        <span className="font-medium normal-case text-slate-500">
                          (optional)
                        </span>
                      )}
                    </label>
                    <select
                      id="create-section"
                      value={sectionId}
                      disabled={isSubmitting || sections.length === 0}
                      required={isLearnerRole}
                      aria-invalid={Boolean(fieldErrors.section_id)}
                      aria-describedby={
                        fieldErrors.section_id ? "create-section-error" : undefined
                      }
                      onChange={(event) => {
                        setSectionId(event.target.value);
                        if (fieldErrors.section_id) {
                          setFieldErrors(({ section_id: _removed, ...rest }) => rest);
                        }
                      }}
                      className={`mt-1.5 min-h-11 w-full rounded-xl border bg-white px-3 text-sm text-slate-900 outline-none transition disabled:bg-slate-50 disabled:text-slate-500 ${
                        fieldErrors.section_id
                          ? "border-rose-400 focus:border-rose-500 focus:ring-2 focus:ring-rose-200"
                          : "border-slate-300 focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/20"
                      }`}
                    >
                      <option value="">
                        {sections.length === 0 ? "No sections available" : "Select a section"}
                      </option>
                      {sortedSections.map((section) => (
                        <option key={section.id} value={section.id}>
                          {sectionLabel(section)}
                        </option>
                      ))}
                    </select>

                    {fieldErrors.section_id ? (
                      <FieldError id="create-section-error">
                        {fieldErrors.section_id}
                      </FieldError>
                    ) : (
                      <p className="mt-1 text-[11px] text-slate-500">
                        {isLearnerRole
                          ? "Required for learner accounts."
                          : "Optional for this role."}
                      </p>
                    )}
                  </div>
                </div>

                {sectionsError && (
                  <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="font-bold">Sections could not be loaded.</p>
                      <p className="mt-0.5 leading-5">
                        Learners cannot be created until sections load.{" "}
                        <button
                          type="button"
                          onClick={() => setSectionsToken((current) => current + 1)}
                          className="font-bold underline underline-offset-2 hover:no-underline"
                        >
                          Retry
                        </button>{" "}
                        or{" "}
                        <Link
                          href="/admin/sections"
                          className="font-bold underline underline-offset-2 hover:no-underline"
                        >
                          create a section first
                        </Link>
                        .
                      </p>
                    </div>
                  </div>
                )}

                {sections.length === 0 && !sectionsError && (
                  <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <p className="leading-5">
                      No sections exist yet.{" "}
                      <Link
                        href="/admin/sections"
                        className="font-bold underline underline-offset-2 hover:no-underline"
                      >
                        Create a section
                      </Link>{" "}
                      before adding learners.
                    </p>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="create-password"
                    className="block text-xs font-bold uppercase tracking-wide text-slate-700"
                  >
                    Temporary password <span className="text-rose-600">*</span>
                  </label>
                  <div className="relative mt-1.5">
                    <input
                      id="create-password"
                      type={showPassword ? "text" : "password"}
                      required
                      autoComplete="new-password"
                      value={tempPassword}
                      disabled={isSubmitting}
                      aria-invalid={Boolean(fieldErrors.temporary_password)}
                      aria-describedby={
                        fieldErrors.temporary_password
                          ? "create-password-error"
                          : "create-password-hint"
                      }
                      onChange={(event) => {
                        setTempPassword(event.target.value);
                        if (fieldErrors.temporary_password) {
                          setFieldErrors(
                            ({ temporary_password: _removed, ...rest }) => rest,
                          );
                        }
                      }}
                      className={`min-h-11 w-full rounded-xl border bg-white pl-3 pr-12 text-sm text-slate-900 outline-none transition disabled:bg-slate-50 ${
                        fieldErrors.temporary_password
                          ? "border-rose-400 focus:border-rose-500 focus:ring-2 focus:ring-rose-200"
                          : "border-slate-300 focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/20"
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((current) => !current)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="absolute right-2 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>

                  {fieldErrors.temporary_password ? (
                    <FieldError id="create-password-error">
                      {fieldErrors.temporary_password}
                    </FieldError>
                  ) : (
                    <p id="create-password-hint" className="mt-1 text-[11px] text-slate-500">
                      At least 8 characters. The learner rotates it at first sign-in.
                    </p>
                  )}
                </div>
              </div>

              <footer className="flex flex-col-reverse gap-2 border-t border-slate-100 p-4 sm:flex-row sm:justify-end sm:p-5">
                <button
                  type="button"
                  onClick={closeCreateModal}
                  disabled={isSubmitting}
                  className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue focus-visible:ring-offset-2 disabled:opacity-60"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-brand-blue px-5 text-sm font-bold text-white transition-colors hover:bg-brand-blue-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isSubmitting ? (
                    <Loader2 className="h-4 w-4 animate-spin text-brand-gold" aria-hidden="true" />
                  ) : (
                    <Plus className="h-4 w-4 text-brand-gold" aria-hidden="true" />
                  )}
                  {isSubmitting ? "Creating…" : "Create account"}
                </button>
              </footer>
            </form>
          </div>
        </div>
      )}

      {pendingToggle && (
        <div
          className="fixed inset-0 z-[100] flex items-end justify-center overflow-y-auto bg-slate-950/70 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={(event) => {
            if (event.target === event.currentTarget) closeConfirmDialog();
          }}
        >
          <div
            ref={confirmDialog.containerRef}
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="toggle-user-title"
            aria-describedby="toggle-user-description"
            className="w-full max-w-md rounded-t-2xl border border-slate-200 bg-white shadow-2xl sm:rounded-2xl"
          >
            <div className="p-4 sm:p-5">
              <div className="flex items-start gap-3">
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                    pendingToggle.isActive ? "bg-rose-50" : "bg-emerald-50"
                  }`}
                >
                  {pendingToggle.isActive ? (
                    <UserX className="h-5 w-5 text-rose-700" aria-hidden="true" />
                  ) : (
                    <UserCheck className="h-5 w-5 text-emerald-700" aria-hidden="true" />
                  )}
                </div>

                <div className="min-w-0">
                  <h2 id="toggle-user-title" className="text-base font-bold text-brand-blue">
                    {pendingToggle.isActive ? "Deactivate" : "Activate"} this account?
                  </h2>
                  <p
                    id="toggle-user-description"
                    className="mt-1 text-sm leading-6 text-slate-600"
                  >
                    {pendingToggle.isActive
                      ? `${pendingToggle.username} will not be able to sign in until the account is reactivated. Existing logs are kept.`
                      : `${pendingToggle.username} will regain access with their current credentials.`}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex flex-col-reverse gap-2 border-t border-slate-100 p-4 sm:flex-row sm:justify-end sm:p-5">
              <button
                type="button"
                onClick={closeConfirmDialog}
                disabled={isToggling}
                className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue focus-visible:ring-offset-2 disabled:opacity-60"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={() => void handleToggleActive()}
                disabled={isToggling}
                className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-5 text-sm font-bold text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 ${
                  pendingToggle.isActive
                    ? "bg-rose-600 hover:bg-rose-700 focus-visible:ring-rose-600"
                    : "bg-emerald-700 hover:bg-emerald-800 focus-visible:ring-emerald-700"
                }`}
              >
                {isToggling && (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                )}
                {isToggling
                  ? "Updating…"
                  : pendingToggle.isActive
                    ? "Deactivate"
                    : "Activate"}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}