"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AlertTriangle,
  Award,
  Building2,
  Camera,
  CheckCircle2,
  Eye,
  EyeOff,
  Heart,
  KeyRound,
  Leaf,
  Lock,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Sprout,
  Trees,
  User,
} from "lucide-react";
import { toast } from "sonner";

import { useAuth } from "@/context/auth-context";
import { apiFetch, ApiError } from "@/lib/api";
import {
  ACTIVITY_LABELS,
  ACTIVITY_POINTS,
  ACTIVITY_TYPES,
  LEARNER_RANK_META,
} from "@/lib/constants";
import type { ActivityType, LearnerRank } from "@/lib/constants";

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

interface ProfileApiResponse {
  user_id?: string | number | null;
  full_name?: string | null;
  section_id?: number | null;
  section_name?: string | null;
  total_points?: number | string | null;
  points?: number | string | null;
  eco_points?: number | string | null;
  eco_rank?: string | null;
  current_rank?: string | null;
  rank?: string | null;
  learner_rank?: string | null;
  verified_log_count?: number | string | null;
  verified_logs_count?: number | string | null;
  approved_logs_count?: number | string | null;
  endorsements_received?: number | string | null;
  next_rank?: string | null;
  next_threshold?: number | string | null;
  points_to_next_rank?: number | string | null;
  progress_percent?: number | string | null;
  avatar_url?: string | null;
}

interface AllowanceApiResponse {
  remaining?: number | string | null;
  endorsements_remaining?: number | string | null;
  allowance?: number | string | null;
  daily_limit?: number | string | null;
  max_daily?: number | string | null;
}

interface Allowance {
  remaining: number;
  dailyLimit: number;
}

interface RankStage {
  minPoints: number;
  nextRank: LearnerRank | null;
  nextThreshold: number | null;
  description: string;
  badgeClass: string;
  imageSrc: string;
}

/* ------------------------------------------------------------------ */
/* Rank configuration — API values always win over these fallbacks.    */
/* ------------------------------------------------------------------ */

const RANK_STAGES: Record<LearnerRank, RankStage> = {
  Eco_Seed: {
    minPoints: 0,
    nextRank: "Sprout",
    nextThreshold: 100,
    description: "Your campus sustainability journey starts here.",
    badgeClass: "bg-amber-100 text-amber-900 border-amber-300",
    imageSrc: "/images/ranks/eco-seed.png",
  },
  Sprout: {
    minPoints: 100,
    nextRank: "Forest_Guardian",
    nextThreshold: 150,
    description: "You're building consistent everyday eco-habits.",
    badgeClass: "bg-lime-100 text-lime-900 border-lime-400",
    imageSrc: "/images/ranks/sprout.png",
  },
  Forest_Guardian: {
    minPoints: 150,
    nextRank: null,
    nextThreshold: null,
    description: "Champion of campus ecological stewardship.",
    badgeClass: "bg-emerald-100 text-emerald-950 border-emerald-500",
    imageSrc: "/images/ranks/forest-guardian.png",
  },
};

const RANK_FALLBACK_LABEL: Record<LearnerRank, string> = {
  Eco_Seed: "Eco Seed",
  Sprout: "Green Sprout",
  Forest_Guardian: "Forest Guardian",
};

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

function toFiniteNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);

    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }

  return undefined;
}

function parseLearnerRank(value: unknown): LearnerRank | null {
  if (typeof value !== "string") {
    return null;
  }

  const normalized = value.trim().replace(/[\s-]+/g, "_").toLowerCase();

  if (normalized === "eco_seed" || normalized === "e coseed") {
    return "Eco_Seed";
  }

  if (normalized === "sprout" || normalized === "green_sprout") {
    return "Sprout";
  }

  if (
    normalized === "forest_guardian" ||
    normalized === "forestguardian"
  ) {
    return "Forest_Guardian";
  }

  return null;
}

function resolveLearnerRank(...values: unknown[]): LearnerRank {
  for (const value of values) {
    const rank = parseLearnerRank(value);

    if (rank) {
      return rank;
    }
  }

  return "Eco_Seed";
}

function readString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function readErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    const detail = error.detail;

    if (typeof detail === "string" && detail.trim()) {
      return detail.trim();
    }

    if (Array.isArray(detail)) {
      for (const entry of detail) {
        if (typeof entry === "string" && entry.trim()) {
          return entry.trim();
        }

        if (typeof entry === "object" && entry !== null) {
          const message = readString(
            (entry as Record<string, unknown>).msg ??
              (entry as Record<string, unknown>).message,
          );

          if (message) {
            return message;
          }
        }
      }
    }

    const title = readString((error as unknown as Record<string, unknown>).title);

    if (title) {
      return title;
    }
  }

  if (error instanceof Error && error.message.trim()) {
    return error.message.trim();
  }

  return fallback;
}

function rankLabel(rank: LearnerRank): string {
  const meta = LEARNER_RANK_META?.[rank] as { label?: string } | undefined;

  return meta?.label?.trim() || RANK_FALLBACK_LABEL[rank];
}

/* ------------------------------------------------------------------ */
/* Small presentational pieces                                         */
/* ------------------------------------------------------------------ */

function RankEmblem({
  imageSrc,
  label,
  rank,
  size = "md",
}: {
  imageSrc: string;
  label: string;
  rank: LearnerRank;
  size?: "md" | "lg";
}) {
  const [failed, setFailed] = useState(false);

  const box = size === "lg" ? "h-16 w-16" : "h-14 w-14";

  return (
    <span
      className={`flex ${box} shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-emerald-200 bg-emerald-50 shadow-xs`}
    >
      {!failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={imageSrc}
          alt={label}
          decoding="async"
          onError={() => setFailed(true)}
          className="h-full w-full object-contain p-1.5"
        />
      ) : rank === "Forest_Guardian" ? (
        <Trees className="h-8 w-8 text-emerald-700" aria-hidden="true" />
      ) : rank === "Sprout" ? (
        <Sprout className="h-8 w-8 text-lime-600" aria-hidden="true" />
      ) : (
        <Leaf className="h-8 w-8 text-amber-600" aria-hidden="true" />
      )}
    </span>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
  iconWrapClass,
  valueClass = "text-[#000098]",
  loading = false,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  iconWrapClass: string;
  valueClass?: string;
  loading?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-5">
      <div className="min-w-0">
        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 sm:text-xs">
          {label}
        </p>

        {loading ? (
          <span className="mt-2 block h-7 w-16 animate-pulse rounded bg-slate-200" />
        ) : (
          <p
            className={`mt-1 text-2xl font-black tabular-nums leading-none sm:text-3xl ${valueClass}`}
          >
            {value}
          </p>
        )}
      </div>

      <span
        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl sm:h-12 sm:w-12 ${iconWrapClass}`}
      >
        <Icon className="h-5 w-5" aria-hidden="true" />
      </span>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export default function ProfilePage() {
  const { user, refreshUser, logout } = useAuth();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewUrlRef = useRef<string | null>(null);

  const [profile, setProfile] = useState<ProfileApiResponse | null>(null);
  const [allowance, setAllowance] = useState<Allowance | null>(null);
  const [extrasState, setExtrasState] = useState<"loading" | "success" | "error">(
    "loading",
  );
  const [extrasError, setExtrasError] = useState("");
  const [reloadToken, setReloadToken] = useState(0);

  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState("");

  const isLearner = String(user?.role ?? "").toUpperCase().includes("LEARNER");

  const userExtras = user as
    | (typeof user & {
        section_name?: string | null;
        section_id?: number | null;
        avatar_url?: string | null;
      })
    | null;

  useEffect(() => {
    if (!isLearner) {
      setExtrasState("success");
      return;
    }

    let isActive = true;

    async function loadExtras() {
      setExtrasState("loading");
      setExtrasError("");

      const [profileResult, allowanceResult] = await Promise.allSettled([
        apiFetch<ProfileApiResponse>("/profiles/me"),
        apiFetch<AllowanceApiResponse>("/endorsements/allowance"),
      ]);

      if (!isActive) {
        return;
      }

      if (profileResult.status === "fulfilled" && profileResult.value) {
        setProfile(profileResult.value);
      }

      if (allowanceResult.status === "fulfilled" && allowanceResult.value) {
        const data = allowanceResult.value;

        setAllowance({
          remaining:
            toFiniteNumber(
              data.remaining ??
                data.endorsements_remaining ??
                data.allowance,
            ) ?? 0,
          dailyLimit:
            toFiniteNumber(data.daily_limit ?? data.max_daily) ?? 5,
        });
      }

      if (profileResult.status === "fulfilled") {
        setExtrasState("success");
      } else {
        setExtrasState("error");
        setExtrasError(
          readErrorMessage(
            profileResult.reason,
            "We couldn't load your eco-passport.",
          ),
        );
      }
    }

    void loadExtras();

    return () => {
      isActive = false;
    };
  }, [isLearner, reloadToken]);

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
      }
    };
  }, []);

  const retryExtras = useCallback(() => {
    setReloadToken((token) => token + 1);
  }, []);

  /* ------------------------- Rank derivation ------------------------- */

  const rank = useMemo(
    () =>
      resolveLearnerRank(
        profile?.eco_rank,
        profile?.current_rank,
        profile?.rank,
        profile?.learner_rank,
      ),
    [profile],
  );

  const rankStage = RANK_STAGES[rank];
  const currentRankLabel = rankLabel(rank);

  const totalPoints = useMemo(
    () =>
      toFiniteNumber(profile?.total_points) ??
      toFiniteNumber(profile?.points) ??
      toFiniteNumber(profile?.eco_points) ??
      0,
    [profile],
  );

  const verifiedLogsCount = useMemo(
    () =>
      toFiniteNumber(profile?.verified_log_count) ??
      toFiniteNumber(profile?.verified_logs_count) ??
      toFiniteNumber(profile?.approved_logs_count) ??
      0,
    [profile],
  );

  const rankProgress = useMemo(() => {
    const hasNextRankKey =
      profile !== null &&
      Object.prototype.hasOwnProperty.call(profile, "next_rank");

    const apiNextRank = parseLearnerRank(profile?.next_rank);
    const isMaxRank = hasNextRankKey
      ? profile?.next_rank === null
      : rankStage.nextRank === null;

    const nextRankKey = isMaxRank
      ? null
      : (apiNextRank ?? rankStage.nextRank);

    const nextRankLabel = nextRankKey
      ? rankLabel(nextRankKey)
      : "Max rank reached";

    const nextThreshold = isMaxRank
      ? null
      : (toFiniteNumber(profile?.next_threshold) ?? rankStage.nextThreshold);

    const pointsRemaining = isMaxRank
      ? 0
      : (toFiniteNumber(profile?.points_to_next_rank) ??
        (nextThreshold !== null
          ? Math.max(0, nextThreshold - totalPoints)
          : 0));

    let stagePercent = 0;

    if (isMaxRank) {
      stagePercent = 100;
    } else if (nextThreshold !== null) {
      const span = nextThreshold - rankStage.minPoints;

      if (span > 0) {
        const earned = Math.max(0, totalPoints - rankStage.minPoints);
        stagePercent = Math.round((earned / span) * 100);
      }
    }

    const apiPercent = toFiniteNumber(profile?.progress_percent);
    const progressPercent = isMaxRank
      ? 100
      : Math.min(100, Math.max(0, Math.round(apiPercent ?? stagePercent)));

    return {
      isMaxRank,
      nextRankLabel,
      nextThreshold,
      pointsRemaining,
      progressPercent,
    };
  }, [profile, rankStage, totalPoints]);

  /* ------------------------------ Avatar ----------------------------- */

  function handleAvatarChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];

    // Reset so re-selecting the same file still fires onChange.
    event.target.value = "";

    if (!file) {
      return;
    }

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      toast.error("Choose a JPG, PNG, or WebP image.");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      toast.error("Image must be under 5 MB.");
      return;
    }

    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
    }

    const objectUrl = URL.createObjectURL(file);

    previewUrlRef.current = objectUrl;
    setAvatarPreview(objectUrl);

    toast.info("Preview only — photo upload isn't enabled yet.");
  }

  /* ---------------------------- Password ----------------------------- */

  async function handlePasswordChange(event: React.FormEvent) {
    event.preventDefault();
    setPasswordError("");

    if (!currentPassword) {
      setPasswordError("Enter your current password.");
      return;
    }

    if (newPassword.length < 8) {
      setPasswordError("New password must be at least 8 characters.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordError("New password and confirmation do not match.");
      return;
    }

    if (newPassword === currentPassword) {
      setPasswordError("New password must be different from the current one.");
      return;
    }

    setIsUpdatingPassword(true);

    try {
      await apiFetch("/auth/change-password", {
        method: "POST",
        body: JSON.stringify({
          current_password: currentPassword,
          new_password: newPassword,
        }),
      });

      toast.success("Password updated. Use it the next time you sign in.");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      await refreshUser();
    } catch (error) {
      const message = readErrorMessage(error, "Could not update password.");

      setPasswordError(message);
      toast.error(message);
    } finally {
      setIsUpdatingPassword(false);
    }
  }

  if (!user) {
    return null;
  }

  const displayName = readString(user.full_name) || readString(user.username);
  const initials = (displayName || "U")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join("")
    .toUpperCase();

  const sectionName =
    readString(userExtras?.section_name) ||
    readString(profile?.section_name);

  const avatarSrc =
    avatarPreview || readString(profile?.avatar_url) || null;

  const mismatch = confirmPassword.length > 0 && newPassword !== confirmPassword;

  return (
    <div className="w-full space-y-5 pb-8 sm:space-y-6">
      {/* ============================ HERO ============================ */}
      <section className="relative overflow-hidden rounded-3xl bg-linear-to-br from-[#000098] via-brand-blue-hover to-blue-950 p-4 text-white shadow-lg sm:p-6">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-20 -top-20 h-52 w-52 rounded-full bg-[#FFD700]/10 blur-2xl"
        />

        <div className="relative z-10 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 items-start gap-3.5 sm:gap-4">
            <div className="relative shrink-0">
              <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl border-2 border-white/80 bg-[#FFD700] text-xl font-black text-slate-950 shadow-md sm:h-20 sm:w-20 sm:text-2xl">
                {avatarSrc ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={avatarSrc}
                    alt={displayName}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span aria-hidden="true">{initials}</span>
                )}
              </div>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                title="Preview a profile photo"
                aria-label="Preview a profile photo"
                className="absolute -bottom-1.5 -right-1.5 flex h-8 w-8 items-center justify-center rounded-xl border-2 border-[#000098] bg-[#FFD700] text-slate-950 shadow-md transition-transform hover:bg-amber-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#000098] active:scale-95"
              >
                <Camera className="h-4 w-4" aria-hidden="true" />
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleAvatarChange}
                className="sr-only"
              />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="min-w-0 truncate text-lg font-extrabold tracking-tight sm:text-2xl">
                  {displayName}
                </h1>

                <span className="rounded-full bg-[#FFD700] px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-slate-950 sm:text-xs">
                  {readString(user.role).replace(/_/g, " ") || "Member"}
                </span>
              </div>

              <p className="mt-0.5 truncate text-sm font-medium text-blue-200">
                @{readString(user.username) || "user"}
              </p>

              {sectionName ? (
                <p className="mt-2 inline-flex max-w-full items-center gap-1.5 rounded-lg bg-white/10 px-2.5 py-1 text-xs text-blue-100 ring-1 ring-white/10">
                  <Building2
                    className="h-3.5 w-3.5 shrink-0 text-[#FFD700]"
                    aria-hidden="true"
                  />
                  <span className="truncate">{sectionName}</span>
                </p>
              ) : null}
            </div>
          </div>

          <button
            type="button"
            onClick={() => void logout()}
            className="inline-flex shrink-0 items-center justify-center gap-2 self-start rounded-xl border border-white/15 bg-white/10 px-4 py-2 text-xs font-bold text-white transition-colors hover:border-red-500/40 hover:bg-red-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD700] focus-visible:ring-offset-2 focus-visible:ring-offset-[#000098]"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Sign out
          </button>
        </div>
      </section>

      {/* ===================== LEARNER ECO-PASSPORT ==================== */}
      {isLearner ? (
        <div className="space-y-4 sm:space-y-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <StatCard
              icon={Sparkles}
              label="Total Eco-Points"
              value={totalPoints.toLocaleString()}
              iconWrapClass="bg-[#FFD700] text-slate-950"
              loading={extrasState === "loading"}
            />

            <StatCard
              icon={CheckCircle2}
              label="Verified Logs"
              value={String(verifiedLogsCount)}
              iconWrapClass="bg-emerald-100 text-emerald-800"
              valueClass="text-emerald-700"
              loading={extrasState === "loading"}
            />

            <StatCard
              icon={Heart}
              label="Daily Endorsements"
              value={
                allowance
                  ? `${allowance.remaining}/${allowance.dailyLimit}`
                  : "—"
              }
              iconWrapClass="bg-amber-100 text-amber-800"
              valueClass="text-amber-600"
              loading={extrasState === "loading"}
            />
          </div>

          {extrasState === "error" ? (
            <div
              role="alert"
              className="flex flex-col items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle
                  className="mt-0.5 h-5 w-5 shrink-0 text-amber-700"
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <p className="text-sm font-extrabold text-amber-900">
                    Eco-passport unavailable
                  </p>
                  <p className="mt-0.5 text-xs leading-5 text-amber-800">
                    {extrasError}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={retryExtras}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-amber-300 bg-white px-3 py-1.5 text-xs font-bold text-amber-900 transition-colors hover:bg-amber-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#000098] focus-visible:ring-offset-2"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Retry
              </button>
            </div>
          ) : null}

          {/* ---------------------- Rank progression ---------------------- */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-center gap-3.5 sm:gap-4">
                <RankEmblem
                  key={rank}
                  imageSrc={rankStage.imageSrc}
                  label={currentRankLabel}
                  rank={rank}
                />

                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Award
                      className="h-4 w-4 shrink-0 text-[#000098]"
                      aria-hidden="true"
                    />
                    <h2 className="truncate text-base font-extrabold text-slate-900 sm:text-lg">
                      {currentRankLabel}
                    </h2>

                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${rankStage.badgeClass}`}
                    >
                      Current
                    </span>
                  </div>

                  <p className="mt-1 text-xs leading-5 text-slate-600 sm:text-sm">
                    {rankStage.description}
                  </p>
                </div>
              </div>

              <div className="Shrink-0 rounded-xl bg-slate-50 px-3 py-2 text-center ring-1 ring-slate-200 sm:min-w-28">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Eco-Points
                </p>
                <p className="mt-0.5 text-xl font-black tabular-nums text-[#000098]">
                  {extrasState === "loading"
                    ? "—"
                    : totalPoints.toLocaleString()}
                </p>
              </div>
            </div>

            <div className="mt-5">
              <div className="mb-1.5 flex items-end justify-between gap-2 text-[11px] font-bold sm:text-xs">
                <span className="text-slate-500">
                  {rankProgress.isMaxRank ? (
                    "Maximum rank unlocked"
                  ) : (
                    <>
                      {totalPoints.toLocaleString()}
                      <span className="text-slate-400">
                        {" / "}
                        {rankProgress.nextThreshold?.toLocaleString() ?? "—"}
                      </span>{" "}
                      pts
                    </>
                  )}
                </span>

                <span className="shrink-0 text-[#000098]">
                  {rankProgress.isMaxRank
                    ? "100%"
                    : `${rankProgress.progressPercent}%`}
                </span>
              </div>

              <div
                role="progressbar"
                aria-label={`Progress toward ${rankProgress.nextRankLabel}`}
                aria-valuenow={rankProgress.progressPercent}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuetext={`${rankProgress.progressPercent} percent`}
                className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100"
              >
                <div
                  className="h-full rounded-full bg-linear-to-r from-[#000098] to-emerald-500 transition-[width] duration-500 ease-out"
                  style={{ width: `${rankProgress.progressPercent}%` }}
                />
              </div>

              <p className="mt-2 flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 sm:text-xs">
                <ShieldCheck
                  className="h-3.5 w-3.5 shrink-0 text-emerald-600"
                  aria-hidden="true"
                />
                {rankProgress.isMaxRank ? (
                  <span>You&apos;ve reached the highest eco-rank.</span>
                ) : (
                  <span>
                    <strong className="font-black text-[#000098]">
                      {rankProgress.pointsRemaining.toLocaleString()} XP
                    </strong>{" "}
                    to {rankProgress.nextRankLabel}
                  </span>
                )}
              </p>
            </div>

            <div className="mt-5 border-t border-slate-100 pt-4">
              <p className="mb-2.5 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 sm:text-xs">
                <Leaf
                  className="h-3.5 w-3.5 text-emerald-600"
                  aria-hidden="true"
                />
                How to earn more eco-points
              </p>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-2.5">
                {ACTIVITY_TYPES.map((activityType: ActivityType) => (
                  <div
                    key={activityType}
                    className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50 p-2.5"
                  >
                    <span className="truncate text-xs font-bold text-slate-800">
                      {ACTIVITY_LABELS[activityType] ?? activityType}
                    </span>

                    <span className="mt-1.5 inline-block self-start rounded-md bg-[#FFD700] px-2 py-0.5 text-[11px] font-black text-slate-950">
                      +{ACTIVITY_POINTS[activityType] ?? 0} pts
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* ================= ACCOUNT + SECURITY ================= */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 sm:gap-5">
        {/* Account details */}
        <section className="self-start rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-6 lg:col-span-5">
          <div className="mb-4 flex items-center gap-2 border-b border-slate-100 pb-3">
            <User className="h-5 w-5 text-[#000098]" aria-hidden="true" />
            <h2 className="text-base font-extrabold text-slate-900">
              Account details
            </h2>
          </div>

          <dl className="space-y-2.5 text-sm">
            {[
              { label: "Full name", value: readString(user.full_name) || "—" },
              {
                label: "Username",
                value: `@${readString(user.username) || "—"}`,
              },
              {
                label: "System role",
                value:
                  readString(user.role).replace(/_/g, " ").toUpperCase() ||
                  "—",
              },
              ...(sectionName
                ? [{ label: "Section", value: sectionName }]
                : []),
            ].map((row) => (
              <div
                key={row.label}
                className="rounded-xl border border-slate-100 bg-slate-50 p-3"
              >
                <dt className="text-[11px] font-semibold text-slate-400">
                  {row.label}
                </dt>
                <dd className="mt-0.5 break-words font-bold text-slate-900">
                  {row.value}
                </dd>
              </div>
            ))}

            <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 p-3">
              <div>
                <dt className="text-[11px] font-semibold text-slate-400">
                  Security status
                </dt>
                <dd className="mt-0.5 font-bold text-emerald-700">
                  Active &amp; verified
                </dd>
              </div>

              <ShieldCheck
                className="h-5 w-5 shrink-0 text-emerald-600"
                aria-hidden="true"
              />
            </div>
          </dl>
        </section>

        {/* Change password */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-6 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <KeyRound
                className="h-5 w-5 text-[#000098]"
                aria-hidden="true"
              />
              <h2 className="text-base font-extrabold text-slate-900">
                Change password
              </h2>
            </div>

            <button
              type="button"
              onClick={() => setShowPasswords((previous) => !previous)}
              aria-pressed={showPasswords}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-slate-500 transition-colors hover:bg-slate-100 hover:text-[#000098] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#000098]"
            >
              {showPasswords ? (
                <>
                  <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                  Hide
                </>
              ) : (
                <>
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  Show
                </>
              )}
            </button>
          </div>

          <form onSubmit={handlePasswordChange} className="space-y-4" noValidate>
            <div>
              <label
                htmlFor="current-password"
                className="mb-1 block text-xs font-bold text-slate-700"
              >
                Current password
              </label>

              <div className="relative">
                <Lock
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />

                <input
                  id="current-password"
                  type={showPasswords ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={currentPassword}
                  onChange={(event) => setCurrentPassword(event.target.value)}
                  placeholder="Enter your current password"
                  className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#000098] focus:outline-none focus:ring-2 focus:ring-[#000098]/25"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="new-password"
                  className="mb-1 block text-xs font-bold text-slate-700"
                >
                  New password
                </label>

                <input
                  id="new-password"
                  type={showPasswords ? "text" : "password"}
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  placeholder="At least 8 characters"
                  aria-describedby="new-password-hint"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#000098] focus:outline-none focus:ring-2 focus:ring-[#000098]/25"
                />

                <p
                  id="new-password-hint"
                  className={`mt-1 text-[11px] ${
                    newPassword.length > 0 && newPassword.length < 8
                      ? "font-semibold text-red-600"
                      : "text-slate-500"
                  }`}
                >
                  Minimum 8 characters.
                </p>
              </div>

              <div>
                <label
                  htmlFor="confirm-password"
                  className="mb-1 block text-xs font-bold text-slate-700"
                >
                  Confirm new password
                </label>

                <input
                  id="confirm-password"
                  type={showPasswords ? "text" : "password"}
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  placeholder="Re-enter new password"
                  aria-invalid={mismatch}
                  aria-describedby={mismatch ? "confirm-password-error" : undefined}
                  className={`w-full rounded-xl border px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                    mismatch
                      ? "border-red-400 focus:border-red-500 focus:ring-red-500/25"
                      : "border-slate-300 focus:border-[#000098] focus:ring-[#000098]/25"
                  }`}
                />

                {mismatch ? (
                  <p
                    id="confirm-password-error"
                    className="mt-1 text-[11px] font-semibold text-red-600"
                  >
                    Passwords do not match.
                  </p>
                ) : null}
              </div>
            </div>

            {passwordError ? (
              <p
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700"
              >
                {passwordError}
              </p>
            ) : null}

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={isUpdatingPassword || mismatch}
                className="inline-flex w-full items-center justify-center rounded-xl bg-[#000098] px-5 py-2.5 text-xs font-extrabold text-white transition-colors hover:bg-brand-blue-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD700] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto sm:text-sm"
              >
                {isUpdatingPassword ? "Updating…" : "Update password"}
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}