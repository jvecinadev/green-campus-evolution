"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { format, subDays } from "date-fns";
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  Camera,
  CheckCircle2,
  FileText,
  ImagePlus,
  Loader2,
  Recycle,
  ShieldCheck,
  Sparkles,
  Sprout,
  Trash2,
} from "lucide-react";
import {
  ACTIVITY_LABELS,
  ACTIVITY_POINTS,
  ACTIVITY_TYPES,
  ActivityType,
  ALLOWED_IMAGE_MIME_TYPES,
  MAX_PHOTO_BYTES,
} from "@/lib/constants";
import { apiFetch, ApiError } from "@/lib/api";
import { toast } from "sonner";

function formatManilaDateISO(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

const questSubmissionSchema = z.object({
  activity_type: z.enum(ACTIVITY_TYPES, {
    error: "Please select an eco-activity quest.",
  }),
  activity_date: z.string().min(1, "Activity date is required."),
  description: z
    .string()
    .max(280, "Description cannot exceed 280 characters.")
    .optional(),
});

type QuestSubmissionFormValues = z.infer<typeof questSubmissionSchema>;

const QUEST_CARD_DETAILS: Record<
  ActivityType,
  {
    icon: React.ComponentType<{ className?: string }>;
    tagline: string;
    exampleHint: string;
    iconContainerClass: string;
  }
> = {
  Segregation: {
    icon: Trash2,
    tagline: "Sort biodegradable, recyclable & residual waste",
    exampleHint: "Show sorted bins or segregated waste bags clearly.",
    iconContainerClass: "bg-sky-100 text-sky-700",
  },
  Recycling: {
    icon: Recycle,
    tagline: "Upcycle bottles, paper, or plastics into useful items",
    exampleHint: "Show the recyclable materials or finished upcycled craft.",
    iconContainerClass: "bg-teal-100 text-teal-700",
  },
  Gardening: {
    icon: Sprout,
    tagline: "Plant, water, compost, or care for greenery",
    exampleHint: "Show yourself watering, planting, or tending school plants.",
    iconContainerClass: "bg-lime-100 text-garden-foliage",
  },
  Clean_Up: {
    icon: Sparkles,
    tagline: "Sweep, pick up litter, and restore campus areas",
    exampleHint: "Show the area being cleaned and collected litter bags.",
    iconContainerClass: "bg-amber-100 text-amber-700",
  },
};

export default function LearnerSubmitLogPage() {
  const router = useRouter();

  const manilaTodayDate = useMemo(() => formatManilaDateISO(new Date()), []);
  const manilaYesterdayDate = useMemo(
    () => formatManilaDateISO(subDays(new Date(), 1)),
    []
  );
  const manilaMinAllowedDate = useMemo(
    () => formatManilaDateISO(subDays(new Date(), 7)),
    []
  );

  const [selectedPhotoFile, setSelectedPhotoFile] = useState<File | null>(null);
  const [photoObjectPreviewUrl, setPhotoObjectPreviewUrl] = useState<
    string | null
  >(null);
  const [photoValidationError, setPhotoValidationError] = useState<
    string | null
  >(null);
  const [uploadProgressPercentage, setUploadProgressPercentage] =
    useState<number>(0);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting, isValid },
  } = useForm<QuestSubmissionFormValues>({
    resolver: zodResolver(questSubmissionSchema),
    mode: "onChange",
    defaultValues: {
      activity_type: "Segregation",
      activity_date: manilaTodayDate,
      description: "",
    },
  });

  // Pre-select quest type if navigated from Dashboard (?type=Gardening)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const queryParams = new URLSearchParams(window.location.search);
    const requestedType = queryParams.get("type") as ActivityType | null;
    if (requestedType && ACTIVITY_TYPES.includes(requestedType)) {
      setValue("activity_type", requestedType, { shouldValidate: true });
    }
  }, [setValue]);

  const selectedActivityType = watch("activity_type") as ActivityType;
  const selectedActivityDate = watch("activity_date");
  const activityDescriptionText = watch("description") || "";
  const selectedActivityPoints = ACTIVITY_POINTS[selectedActivityType] ?? 5;
  const activeQuestMeta =
    QUEST_CARD_DETAILS[selectedActivityType] ?? QUEST_CARD_DETAILS.Segregation;

  useEffect(() => {
    return () => {
      if (photoObjectPreviewUrl) {
        URL.revokeObjectURL(photoObjectPreviewUrl);
      }
    };
  }, [photoObjectPreviewUrl]);

  const handlePhotoFileSelection = (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    setPhotoValidationError(null);
    const chosenFile = event.target.files?.[0];

    if (photoObjectPreviewUrl) {
      URL.revokeObjectURL(photoObjectPreviewUrl);
      setPhotoObjectPreviewUrl(null);
    }

    if (!chosenFile) {
      setSelectedPhotoFile(null);
      return;
    }

    if (
      !ALLOWED_IMAGE_MIME_TYPES.includes(
        chosenFile.type as (typeof ALLOWED_IMAGE_MIME_TYPES)[number]
      )
    ) {
      setSelectedPhotoFile(null);
      setPhotoValidationError(
        "Unsupported file format. Please choose a JPEG (.jpg) or PNG (.png) photo."
      );
      event.target.value = "";
      return;
    }

    if (chosenFile.size > MAX_PHOTO_BYTES) {
      const fileSizeInMiB = (chosenFile.size / (1024 * 1024)).toFixed(2);
      setSelectedPhotoFile(null);
      setPhotoValidationError(
        `This photo is too large (${fileSizeInMiB} MiB). Please select an image that is 5 MiB or smaller.`
      );
      event.target.value = "";
      return;
    }

    setSelectedPhotoFile(chosenFile);
    setPhotoObjectPreviewUrl(URL.createObjectURL(chosenFile));
  };

  const handleRemoveSelectedPhoto = () => {
    if (photoObjectPreviewUrl) {
      URL.revokeObjectURL(photoObjectPreviewUrl);
    }
    setSelectedPhotoFile(null);
    setPhotoObjectPreviewUrl(null);
    setPhotoValidationError(null);
  };

  const handleQuestSubmission = async (
    formValues: QuestSubmissionFormValues
  ) => {
    if (!selectedPhotoFile) {
      setPhotoValidationError("Please attach a photo of your eco-activity.");
      return;
    }

    if (selectedPhotoFile.size > MAX_PHOTO_BYTES) {
      setPhotoValidationError(
        "Photo exceeds the 5 MiB limit. Upload blocked."
      );
      return;
    }

    const multipartPayload = new FormData();
    multipartPayload.append("activity_type", formValues.activity_type);
    multipartPayload.append("activity_date", formValues.activity_date);
    if (formValues.description?.trim()) {
      multipartPayload.append("description", formValues.description.trim());
    }
    multipartPayload.append("photo", selectedPhotoFile);

    setUploadProgressPercentage(25);
    const progressIntervalId = setInterval(() => {
      setUploadProgressPercentage((previousProgress) =>
        previousProgress < 85 ? previousProgress + 15 : previousProgress
      );
    }, 250);

    try {
      await apiFetch("/logs", {
        method: "POST",
        body: multipartPayload,
      });

      clearInterval(progressIntervalId);
      setUploadProgressPercentage(100);
      toast.success(
        `Eco-log submitted! You'll earn +${selectedActivityPoints} Eco-Points once verified.`
      );
      router.push("/learner/logs");
    } catch (error) {
      clearInterval(progressIntervalId);
      setUploadProgressPercentage(0);
      if (error instanceof ApiError) {
        toast.error(error.detail || error.title);
      } else {
        toast.error("Failed to upload eco-log. Please check your connection.");
      }
    }
  };

  const isFormReadyToSubmit =
    isValid && !!selectedPhotoFile && !photoValidationError && !isSubmitting;

  return (
    <div className="w-full space-y-6 pb-8">
      {/* =====================================================================
          30% BRAND BLUE + 10% GOLD: FULL-WIDTH GAMIFIED QUEST HEADER BANNER
      ===================================================================== */}
      <header className="relative overflow-hidden rounded-3xl bg-linear-to-r from-brand-blue via-brand-blue to-brand-blue-muted p-5 sm:p-6 text-white shadow-lg">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 -bottom-12 h-44 w-44 rounded-full bg-brand-gold/10 blur-2xl"
        />

        <div className="relative z-10 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Link
                href="/learner/dashboard"
                className="inline-flex items-center gap-1 rounded-xl bg-white/10 px-2.5 py-1 text-xs font-bold text-brand-blue-light hover:bg-white/20 transition-colors"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Dashboard</span>
              </Link>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-brand-gold">
                <Sparkles className="h-3 w-3" />
                Eco-Quest Logger
              </span>
            </div>

            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-white pt-1">
              Submit Eco-Action Evidence
            </h1>
            <p className="text-xs sm:text-sm text-brand-blue-light/90 max-w-2xl">
              Select your sustainability quest, snap a clear photo, and earn
              Eco-XP for your personal rank and section Virtual Garden.
            </p>
          </div>

          {/* 10% Gold Dynamic Reward Badge */}
          <div
            aria-live="polite"
            className="flex items-center justify-between sm:flex-col sm:items-end rounded-2xl bg-brand-gold px-4 py-3 text-brand-gold-foreground shadow-md ring-2 ring-white/20 shrink-0"
          >
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-800">
              Quest Reward
            </span>
            <span className="text-xl sm:text-2xl font-black tracking-tight text-slate-950">
              +{selectedActivityPoints} Eco-XP
            </span>
          </div>
        </div>
      </header>

      {/* =====================================================================
          60% NEUTRAL WORKSPACE: FULL-WIDTH 12-COLUMN SPLIT GRID
      ===================================================================== */}
      <form
        onSubmit={handleSubmit(handleQuestSubmission)}
        noValidate
        className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
      >
        {/* Hidden input keeps react-hook-form registered */}
        <input type="hidden" {...register("activity_type")} />

        {/* LEFT COLUMN (7/12): STEP 1 (QUEST SELECTOR) + STEP 2 (DATE & NOTES) */}
        <div className="lg:col-span-7 space-y-6">
          {/* STEP 1: Interactive 2x2 Quest Type Selector */}
          <section className="rounded-3xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-2xs">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-brand-blue text-xs font-black text-white">
                  1
                </span>
                <div>
                  <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
                    Choose Your Eco-Quest
                  </h2>
                  <p className="text-xs text-slate-500">
                    Tap the activity that matches your photo evidence
                  </p>
                </div>
              </div>
            </div>

            <div
              role="radiogroup"
              aria-label="Activity Type"
              className="grid grid-cols-1 sm:grid-cols-2 gap-3"
            >
              {ACTIVITY_TYPES.map((activityKey) => {
                const isSelected = selectedActivityType === activityKey;
                const cardMeta = QUEST_CARD_DETAILS[activityKey];
                const CardIcon = cardMeta.icon;
                const pointValue = ACTIVITY_POINTS[activityKey];

                return (
                  <button
                    key={activityKey}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() =>
                      setValue("activity_type", activityKey, {
                        shouldValidate: true,
                      })
                    }
                    className={`group relative flex flex-col justify-between rounded-2xl border p-4 text-left transition-all active:scale-[0.99] ${
                      isSelected
                        ? "border-brand-blue bg-brand-blue-light/35 ring-2 ring-brand-blue shadow-xs"
                        : "border-slate-200 bg-slate-50/50 hover:border-slate-300 hover:bg-white"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2 w-full">
                      <div
                        className={`flex h-11 w-11 items-center justify-center rounded-xl transition-transform group-hover:scale-105 ${
                          isSelected
                            ? "bg-brand-blue text-brand-gold shadow-xs"
                            : cardMeta.iconContainerClass
                        }`}
                      >
                        <CardIcon className="h-5 w-5" />
                      </div>

                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-black shadow-2xs ${
                          isSelected
                            ? "bg-brand-gold text-brand-gold-foreground ring-2 ring-brand-blue/15"
                            : "bg-slate-200/80 text-slate-700"
                        }`}
                      >
                        +{pointValue} XP
                      </span>
                    </div>

                    <div className="mt-3.5">
                      <p
                        className={`text-sm font-extrabold ${
                          isSelected ? "text-brand-blue" : "text-slate-900"
                        }`}
                      >
                        {ACTIVITY_LABELS[activityKey]}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500 line-clamp-2">
                        {cardMeta.tagline}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            {errors.activity_type && (
              <p className="mt-2 text-xs font-semibold text-ai-low">
                {errors.activity_type.message}
              </p>
            )}
          </section>

          {/* STEP 2: Date & Optional Field Notes */}
          <section className="rounded-3xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-2xs space-y-5">
            <div className="flex items-center gap-2.5">
              <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-brand-blue text-xs font-black text-white">
                2
              </span>
              <div>
                <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
                  When &amp; What Did You Do?
                </h2>
                <p className="text-xs text-slate-500">
                  Logs can be submitted up to 7 days after the activity
                </p>
              </div>
            </div>

            {/* Activity Date with Quick Mobile Shortcuts */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <label
                  htmlFor="activity_date"
                  className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-700"
                >
                  <Calendar className="h-3.5 w-3.5 text-brand-blue" />
                  <span>Activity Date</span>
                </label>

                {/* Quick One-Tap Date Pills for Mobile */}
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setValue("activity_date", manilaTodayDate, {
                        shouldValidate: true,
                      })
                    }
                    className={`rounded-lg px-2.5 py-1 text-xs font-extrabold transition-colors ${
                      selectedActivityDate === manilaTodayDate
                        ? "bg-brand-blue text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setValue("activity_date", manilaYesterdayDate, {
                        shouldValidate: true,
                      })
                    }
                    className={`rounded-lg px-2.5 py-1 text-xs font-extrabold transition-colors ${
                      selectedActivityDate === manilaYesterdayDate
                        ? "bg-brand-blue text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    Yesterday
                  </button>
                </div>
              </div>

              <input
                id="activity_date"
                type="date"
                min={manilaMinAllowedDate}
                max={manilaTodayDate}
                {...register("activity_date")}
                className="block w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-3 text-base sm:text-sm font-semibold text-slate-900 transition-colors focus:border-brand-blue focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-blue/20"
              />
              <p className="mt-1 text-[11px] font-medium text-slate-500">
                Allowed window:{" "}
                {format(new Date(manilaMinAllowedDate), "MMM d, yyyy")} –{" "}
                {format(new Date(manilaTodayDate), "MMM d, yyyy")} (Manila Time)
              </p>
              {errors.activity_date && (
                <p className="mt-1 text-xs font-semibold text-ai-low">
                  {errors.activity_date.message}
                </p>
              )}
            </div>

            {/* Optional Description */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="description"
                  className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-700"
                >
                  <FileText className="h-3.5 w-3.5 text-brand-blue" />
                  <span>
                    Field Notes{" "}
                    <span className="font-medium normal-case text-slate-400">
                      (Optional)
                    </span>
                  </span>
                </label>
                <span
                  className={`text-xs font-bold ${
                    activityDescriptionText.length > 260
                      ? "text-ai-medium"
                      : "text-slate-400"
                  }`}
                >
                  {activityDescriptionText.length}/280
                </span>
              </div>

              <textarea
                id="description"
                rows={3}
                maxLength={280}
                placeholder="Briefly describe what you segregated, recycled, planted, or cleaned up..."
                {...register("description")}
                className="block w-full rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-brand-blue focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-blue/20"
              />
              {errors.description && (
                <p className="mt-1 text-xs font-semibold text-ai-low">
                  {errors.description.message}
                </p>
              )}
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN (5/12): STEP 3 (CAMERA VIEWFINDER + AI CHECKLIST + SUBMIT) */}
        <div className="lg:col-span-5 space-y-6 lg:sticky lg:top-22">
          <section className="rounded-3xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-2xs space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-brand-blue text-xs font-black text-white">
                  3
                </span>
                <div>
                  <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
                    Attach Photo Evidence <span className="text-ai-low">*</span>
                  </h2>
                  <p className="text-xs text-slate-500">
                    JPEG or PNG • Max 5.00 MiB
                  </p>
                </div>
              </div>
            </div>

            {/* Camera Viewfinder / Preview Box */}
            {!photoObjectPreviewUrl ? (
              <label
                htmlFor="photo-upload"
                className="group flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-brand-blue/30 bg-brand-blue-light/20 px-5 py-10 text-center transition-all hover:border-brand-blue hover:bg-brand-blue-light/40 active:scale-[0.99]"
              >
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-blue text-brand-gold shadow-md transition-transform group-hover:scale-105">
                  <ImagePlus className="h-8 w-8" />
                </div>
                <span className="mt-4 text-sm font-extrabold text-brand-blue">
                  Tap to Capture or Choose Photo
                </span>
                <span className="mt-1 text-xs text-slate-500 max-w-xs">
                  {activeQuestMeta.exampleHint}
                </span>
                <span className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-extrabold text-brand-blue shadow-2xs ring-1 ring-slate-200">
                  <Camera className="h-4 w-4 text-brand-gold" />
                  Select JPEG / PNG
                </span>
                <input
                  id="photo-upload"
                  type="file"
                  accept="image/jpeg,image/png"
                  onChange={handlePhotoFileSelection}
                  className="sr-only"
                />
              </label>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-950 shadow-md">
                <div className="relative flex items-center justify-center bg-slate-950 p-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={photoObjectPreviewUrl}
                    alt="Selected eco-activity preview"
                    className="max-h-72 w-full rounded-xl object-contain"
                  />
                </div>

                <div className="flex items-center justify-between gap-2 bg-slate-900 px-4 py-3 text-xs text-white">
                  <div className="flex items-center gap-2 min-w-0">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-garden-sprout" />
                    <span className="truncate font-semibold">
                      {selectedPhotoFile?.name}
                    </span>
                    <span className="shrink-0 text-slate-400">
                      (
                      {(
                        (selectedPhotoFile?.size || 0) /
                        (1024 * 1024)
                      ).toFixed(2)}{" "}
                      MiB)
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={handleRemoveSelectedPhoto}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-ai-low px-2.5 py-1.5 text-xs font-extrabold text-white transition hover:bg-red-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Replace</span>
                  </button>
                </div>
              </div>
            )}

            {/* Client-Side Validation Error Banner */}
            {photoValidationError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-2xl border border-red-300 bg-red-50 p-3.5 text-xs font-semibold text-red-900"
              >
                <AlertCircle className="h-4 w-4 shrink-0 text-ai-low mt-0.5" />
                <span>{photoValidationError}</span>
              </div>
            )}

            {/* AI & Officer Verification Pre-Flight Tips */}
            <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/60 p-4">
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-garden-canopy">
                <ShieldCheck className="h-4 w-4 text-garden-foliage" />
                <span>Fast-Track Verification Tips</span>
              </div>
              <ul className="mt-2 space-y-1.5 text-xs text-slate-600 font-medium">
                <li className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-garden-foliage shrink-0" />
                  <span>{activeQuestMeta.exampleHint}</span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-garden-foliage shrink-0" />
                  <span>
                    Avoid reused or duplicate photos (checked automatically).
                  </span>
                </li>
              </ul>
            </div>

            {/* Live Upload Progress Bar */}
            {isSubmitting && (
              <div
                className="space-y-1.5 rounded-2xl bg-brand-blue-light/40 p-3.5"
                aria-live="polite"
              >
                <div className="flex justify-between text-xs font-extrabold text-brand-blue">
                  <span>Uploading photo &amp; running AI screening...</span>
                  <span>{uploadProgressPercentage}%</span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-white">
                  <div
                    className="h-full rounded-full bg-brand-blue transition-all duration-200"
                    style={{ width: `${uploadProgressPercentage}%` }}
                  />
                </div>
              </div>
            )}

            {/* Primary Submit Action Button */}
            <button
              type="submit"
              disabled={!isFormReadyToSubmit}
              className="flex w-full items-center justify-center gap-2.5 rounded-2xl bg-brand-blue px-5 py-4 text-sm font-extrabold text-white shadow-lg shadow-brand-blue/20 transition-all hover:bg-brand-blue-hover active:scale-[0.99] focus:outline-none focus:ring-2 focus:ring-brand-gold focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin text-brand-gold" />
                  <span>Submitting Quest Evidence...</span>
                </>
              ) : (
                <>
                  <Camera className="h-5 w-5 text-brand-gold" />
                  <span>Submit Quest</span>
                  <span className="rounded-lg bg-brand-gold px-2 py-0.5 text-xs font-black text-brand-gold-foreground">
                    +{selectedActivityPoints} XP
                  </span>
                </>
              )}
            </button>
          </section>
        </div>
      </form>
    </div>
  );
}