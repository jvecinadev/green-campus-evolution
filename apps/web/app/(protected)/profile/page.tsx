"use client";

import React, { useEffect, useRef, useState } from "react";
import { useAuth } from "@/context/auth-context";
import { apiFetch, ApiError } from "@/lib/api";
import {
  ACTIVITY_POINTS,
  ACTIVITY_LABELS,
  LearnerRank,
  ActivityType,
} from "@/lib/constants";
import {
  User,
  ShieldCheck,
  Award,
  Sparkles,
  KeyRound,
  CheckCircle2,
  Heart,
  Leaf,
  Lock,
  Eye,
  EyeOff,
  LogOut,
  Building2,
  Camera,
  Sprout,
  Trees,
} from "lucide-react";
import { toast } from "sonner";

// You can drop your own rank images into public/images/ranks/
const RANK_DISPLAY: Record<
  LearnerRank,
  {
    label: string;
    description: string;
    badgeClass: string;
    imageSrc: string;
  }
> = {
  Eco_Seed: {
    label: "Eco Seed",
    description: "Starting your campus sustainability journey!",
    badgeClass: "bg-amber-100 text-amber-900 border-amber-300",
    imageSrc: "/images/ranks/eco-seed.png",
  },
  Sprout: {
    label: "Green Sprout",
    description: "Growing consistent everyday eco-habits!",
    badgeClass: "bg-lime-100 text-lime-900 border-lime-400",
    imageSrc: "/images/ranks/sprout.png",
  },
  Forest_Guardian: {
    label: "Forest Guardian",
    description: "Champion of campus ecological stewardship!",
    badgeClass: "bg-emerald-100 text-emerald-950 border-emerald-500",
    imageSrc: "/images/ranks/forest-guardian.png",
  },
};

export default function ProfilePage() {
  const { user, refreshUser, logout } = useAuth();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [learnerProfile, setLearnerProfile] = useState<any | null>(null);
  const [allowance, setAllowance] = useState<{
    remaining: number;
    daily_limit: number;
  } | null>(null);
  const [isLoadingProfile, setIsLoadingProfile] = useState(false);

  // Profile Picture & Rank Picture state
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [rankImgError, setRankImgError] = useState(false);

  // Password Change State
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);

  const isLearner = String(user?.role || "").toUpperCase().includes("LEARNER");

  useEffect(() => {
    if (!isLearner) return;

    const loadLearnerExtras = async () => {
      setIsLoadingProfile(true);
      try {
        const [profRes, allowRes] = await Promise.allSettled([
          apiFetch<any>("/profiles/me"),
          apiFetch<any>("/endorsements/allowance"),
        ]);

        if (profRes.status === "fulfilled" && profRes.value) {
          setLearnerProfile(profRes.value);
        }
        if (allowRes.status === "fulfilled" && allowRes.value) {
          const d = allowRes.value;
          setAllowance({
            remaining:
              d.remaining ?? d.endorsements_remaining ?? d.allowance ?? 5,
            daily_limit: d.daily_limit ?? d.max_daily ?? 5,
          });
        }
      } finally {
        setIsLoadingProfile(false);
      }
    };

    loadLearnerExtras();
  }, [isLearner]);

  const handleAvatarFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      toast.error("Please select a JPG, PNG, or WebP image.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Profile photo must be under 5 MB.");
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    setAvatarPreview(objectUrl);
    toast.success("Profile picture updated!");
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      toast.error("New password must be at least 8 characters long.");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("New password and confirmation do not match.");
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
      toast.success("Password updated successfully!");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      await refreshUser();
    } catch (err) {
      const apiErr = err as ApiError;
      toast.error(
        apiErr.detail || apiErr.title || "Could not update password."
      );
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  if (!user) return null;

  const rank: LearnerRank =
    (learnerProfile?.rank as LearnerRank) ||
    (learnerProfile?.learner_rank as LearnerRank) ||
    "Eco_Seed";
  const rankInfo = RANK_DISPLAY[rank] || RANK_DISPLAY.Eco_Seed;

  const totalPoints =
    learnerProfile?.total_points ??
    learnerProfile?.points ??
    learnerProfile?.eco_points ??
    0;
  const verifiedLogsCount =
    learnerProfile?.verified_logs_count ??
    learnerProfile?.approved_logs_count ??
    learnerProfile?.total_verified_logs ??
    0;

  const profilePhotoSrc =
    avatarPreview ||
    (user as any)?.avatar_url ||
    (user as any)?.profile_picture_url ||
    learnerProfile?.avatar_url ||
    null;

  const nextRankTarget =
    rank === "Eco_Seed" ? 100 : rank === "Sprout" ? 300 : null;
  const nextRankName =
    rank === "Eco_Seed"
      ? "Green Sprout"
      : rank === "Sprout"
      ? "Forest Guardian"
      : "Max Rank Achieved!";
  const progressPct = nextRankTarget
    ? Math.min(100, Math.round((totalPoints / nextRankTarget) * 100))
    : 100;

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-8">
      {/* Top Identity Banner with Profile Picture */}
      <div className="bg-linear-to-r from-[#000098] via-brand-blue-hover to-blue-950 rounded-2xl p-6 text-white shadow-lg relative overflow-hidden">
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            {/* Profile Picture Avatar + Upload Button */}
            <div className="relative group shrink-0">
              <div className="w-20 h-20 rounded-2xl bg-[#FFD700] text-slate-950 flex items-center justify-center font-black text-2xl shadow-md overflow-hidden border-2 border-white/80">
                {profilePhotoSrc ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={profilePhotoSrc}
                    alt={user.full_name || user.username}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span>
                    {(user.full_name || user.username || "U")
                      .slice(0, 2)
                      .toUpperCase()}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                title="Change profile picture"
                className="absolute -bottom-1.5 -right-1.5 w-8 h-8 rounded-xl bg-[#FFD700] hover:bg-amber-400 text-slate-950 flex items-center justify-center shadow-md border-2 border-[#000098] transition-transform active:scale-95"
              >
                <Camera className="w-4 h-4" />
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleAvatarFileChange}
                className="hidden"
              />
            </div>

            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-extrabold">
                  {user.full_name}
                </h1>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-[#FFD700] text-slate-950 uppercase tracking-wider">
                  {user.role}
                </span>
              </div>
              <p className="text-sm text-blue-200 font-medium mt-0.5">
                @{user.username}
              </p>
              {(user.section_name || learnerProfile?.section_name) && (
                <p className="inline-flex items-center gap-1.5 text-xs text-blue-100 mt-1.5 bg-white/10 px-2.5 py-1 rounded-lg">
                  <Building2 className="w-3.5 h-3.5 text-[#FFD700]" />
                  Section: {user.section_name || learnerProfile?.section_name}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => logout()}
            className="sm:self-start inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-white/10 hover:bg-red-600 text-white text-xs font-bold transition-colors border border-white/15"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </div>

      {/* LEARNER ONLY: Eco-Passport & Rank Progression with Rank Picture */}
      {isLearner && (
        <div className="space-y-5">
          {/* Stats Trio */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex items-center justify-between">
              <div>
                <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                  Total Eco-Points
                </p>
                <p className="text-3xl font-black text-[#000098] mt-1">
                  {isLoadingProfile ? "..." : totalPoints.toLocaleString()}
                </p>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-[#FFD700] text-slate-950 flex items-center justify-center shadow-sm">
                <Sparkles className="w-6 h-6" />
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex items-center justify-between">
              <div>
                <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                  Verified Logs
                </p>
                <p className="text-3xl font-black text-emerald-700 mt-1">
                  {isLoadingProfile ? "..." : verifiedLogsCount}
                </p>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center">
                <CheckCircle2 className="w-6 h-6" />
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex items-center justify-between">
              <div>
                <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                  Daily Endorsements
                </p>
                <p className="text-3xl font-black text-amber-600 mt-1">
                  {allowance
                    ? `${allowance.remaining}/${allowance.daily_limit}`
                    : "—/5"}
                </p>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center">
                <Heart className="w-6 h-6 fill-amber-500 text-amber-500" />
              </div>
            </div>
          </div>

          {/* Rank Progression Card with Picture Slot */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                {/* Rank Badge Picture (loads /images/ranks/*.png or falls back to icon) */}
                <div className="w-16 h-16 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center overflow-hidden shrink-0 shadow-xs">
                  {!rankImgError ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={rankInfo.imageSrc}
                      alt={rankInfo.label}
                      onError={() => setRankImgError(true)}
                      className="w-full h-full object-contain p-1.5"
                    />
                  ) : rank === "Forest_Guardian" ? (
                    <Trees className="w-8 h-8 text-emerald-700" />
                  ) : rank === "Sprout" ? (
                    <Sprout className="w-8 h-8 text-lime-600" />
                  ) : (
                    <Leaf className="w-8 h-8 text-amber-600" />
                  )}
                </div>

                <div>
                  <div className="flex items-center gap-2">
                    <Award className="w-4 h-4 text-[#000098]" />
                    <h2 className="text-base font-extrabold text-slate-900">
                      {rankInfo.label}
                    </h2>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-extrabold border ${rankInfo.badgeClass}`}
                    >
                      Current Rank
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-600 mt-1">
                    {rankInfo.description}
                  </p>
                </div>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs font-bold mb-1.5">
                <span className="text-[#000098]">
                  Current: {totalPoints} pts
                </span>
                <span className="text-slate-500">
                  {nextRankTarget
                    ? `Next: ${nextRankName} (${nextRankTarget} pts)`
                    : "Maximum Rank Unlocked! 🌟"}
                </span>
              </div>
              <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-linear-to-r from-[#000098] to-emerald-500 transition-all duration-500"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            {/* Eco-Points Reference Guide */}
            <div className="pt-3 border-t border-slate-100">
              <p className="text-xs font-extrabold text-slate-500 uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
                <Leaf className="w-3.5 h-3.5 text-emerald-600" />
                How to Earn More Eco-Points
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {(Object.keys(ACTIVITY_POINTS) as ActivityType[]).map(
                  (actType) => (
                    <div
                      key={actType}
                      className="bg-slate-50 rounded-xl p-2.5 border border-slate-200/80 flex flex-col justify-between"
                    >
                      <span className="text-xs font-bold text-slate-800">
                        {ACTIVITY_LABELS[actType]}
                      </span>
                      <span className="mt-1.5 inline-block self-start px-2 py-0.5 rounded-md bg-[#FFD700] text-slate-950 font-black text-xs">
                        +{ACTIVITY_POINTS[actType]} pts
                      </span>
                    </div>
                  )
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Account Information & Password Change Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Account Details */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-sm space-y-4 self-start">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <User className="w-5 h-5 text-[#000098]" />
            <h2 className="text-base font-extrabold text-slate-900">
              Account Details
            </h2>
          </div>

          <dl className="space-y-3 text-sm">
            <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
              <dt className="text-xs font-semibold text-slate-400">
                Full Name
              </dt>
              <dd className="font-bold text-slate-900 mt-0.5">
                {user.full_name}
              </dd>
            </div>

            <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
              <dt className="text-xs font-semibold text-slate-400">Username</dt>
              <dd className="font-bold text-slate-900 mt-0.5">
                @{user.username}
              </dd>
            </div>

            <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
              <dt className="text-xs font-semibold text-slate-400">
                System Role
              </dt>
              <dd className="font-extrabold text-[#000098] mt-0.5">
                {user.role}
              </dd>
            </div>

            <div className="bg-slate-50 p-3 rounded-xl border border-slate-100 flex items-center justify-between">
              <div>
                <dt className="text-xs font-semibold text-slate-400">
                  Security Status
                </dt>
                <dd className="font-bold text-emerald-700 mt-0.5">
                  Active & Verified
                </dd>
              </div>
              <ShieldCheck className="w-5 h-5 text-emerald-600" />
            </div>
          </dl>
        </div>

        {/* Change Password Form */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
            <div className="flex items-center gap-2">
              <KeyRound className="w-5 h-5 text-[#000098]" />
              <h2 className="text-base font-extrabold text-slate-900">
                Change Password
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setShowPasswords((prev) => !prev)}
              className="inline-flex items-center gap-1 text-xs font-bold text-slate-500 hover:text-slate-800"
            >
              {showPasswords ? (
                <>
                  <EyeOff className="w-3.5 h-3.5" /> Hide
                </>
              ) : (
                <>
                  <Eye className="w-3.5 h-3.5" /> Show
                </>
              )}
            </button>
          </div>

          <form onSubmit={handlePasswordChange} className="space-y-4">
            <div>
              <label
                htmlFor="current-password"
                className="block text-xs font-bold text-slate-700 mb-1"
              >
                Current Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="current-password"
                  type={showPasswords ? "text" : "password"}
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Enter your current password"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#000098]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="new-password"
                  className="block text-xs font-bold text-slate-700 mb-1"
                >
                  New Password (min. 8 chars)
                </label>
                <input
                  id="new-password"
                  type={showPasswords ? "text" : "password"}
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#000098]"
                />
              </div>

              <div>
                <label
                  htmlFor="confirm-password"
                  className="block text-xs font-bold text-slate-700 mb-1"
                >
                  Confirm New Password
                </label>
                <input
                  id="confirm-password"
                  type={showPasswords ? "text" : "password"}
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#000098]"
                />
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={isUpdatingPassword}
                className="px-5 py-2.5 rounded-xl bg-[#000098] hover:bg-brand-blue-hover text-white text-xs sm:text-sm font-extrabold shadow-sm transition-colors disabled:opacity-50"
              >
                {isUpdatingPassword ? "Updating..." : "Update Password"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}