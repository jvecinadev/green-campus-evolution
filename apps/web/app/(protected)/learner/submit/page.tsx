"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { format, subDays } from "date-fns";
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  ImagePlus,
  Loader2,
  Sparkles,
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

function getManilaDateString(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

const submitLogSchema = z.object({
  activity_type: z.enum(ACTIVITY_TYPES, {
    error: "Please select an eco-activity type.",
  }),
  activity_date: z.string().min(1, "Activity date is required."),
  description: z
    .string()
    .max(280, "Description cannot exceed 280 characters.")
    .optional(),
});
type SubmitLogFormValues = z.infer<typeof submitLogSchema>;

export default function LearnerSubmitLogPage() {
  const router = useRouter();

  const todayStr = useMemo(() => getManilaDateString(new Date()), []);
  const minDateStr = useMemo(
    () => getManilaDateString(subDays(new Date(), 7)),
    []
  );

  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number>(0);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting, isValid },
  } = useForm<SubmitLogFormValues>({
    resolver: zodResolver(submitLogSchema),
    mode: "onChange",
    defaultValues: {
      activity_type: "Segregation",
      activity_date: todayStr,
      description: "",
    },
  });

  const selectedActivity = watch("activity_type") as ActivityType;
  const descriptionValue = watch("description") || "";
  const selectedPoints = ACTIVITY_POINTS[selectedActivity] ?? 5;

  useEffect(() => {
    return () => {
      if (photoPreviewUrl) {
        URL.revokeObjectURL(photoPreviewUrl);
      }
    };
  }, [photoPreviewUrl]);

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setPhotoError(null);
    const file = e.target.files?.[0];

    if (photoPreviewUrl) {
      URL.revokeObjectURL(photoPreviewUrl);
      setPhotoPreviewUrl(null);
    }

    if (!file) {
      setPhotoFile(null);
      return;
    }

    if (
      !ALLOWED_IMAGE_MIME_TYPES.includes(
        file.type as (typeof ALLOWED_IMAGE_MIME_TYPES)[number]
      )
    ) {
      setPhotoFile(null);
      setPhotoError(
        "Unsupported file format. Please choose a JPEG (.jpg) or PNG (.png) photo."
      );
      e.target.value = "";
      return;
    }

    if (file.size > MAX_PHOTO_BYTES) {
      const sizeMb = (file.size / (1024 * 1024)).toFixed(2);
      setPhotoFile(null);
      setPhotoError(
        `This photo is too large (${sizeMb} MiB). Please select an image that is 5 MiB or smaller.`
      );
      e.target.value = "";
      return;
    }

    setPhotoFile(file);
    setPhotoPreviewUrl(URL.createObjectURL(file));
  };

  const clearPhoto = () => {
    if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
    setPhotoFile(null);
    setPhotoPreviewUrl(null);
    setPhotoError(null);
  };

  const onSubmit = async (values: SubmitLogFormValues) => {
    if (!photoFile) {
      setPhotoError("Please attach a photo of your eco-activity.");
      return;
    }

    if (photoFile.size > MAX_PHOTO_BYTES) {
      setPhotoError("Photo exceeds the 5 MiB limit. Upload blocked.");
      return;
    }

    const formData = new FormData();
    formData.append("activity_type", values.activity_type);
    formData.append("activity_date", values.activity_date);
    if (values.description?.trim()) {
      formData.append("description", values.description.trim());
    }
    formData.append("photo", photoFile);

    setUploadProgress(25);
    const progressTimer = setInterval(() => {
      setUploadProgress((prev) => (prev < 85 ? prev + 15 : prev));
    }, 250);

    try {
      await apiFetch("/logs", {
        method: "POST",
        body: formData,
      });

      clearInterval(progressTimer);
      setUploadProgress(100);
      toast.success(
        `Eco-log submitted! You'll earn +${selectedPoints} Eco-Points once verified.`
      );
      router.push("/learner/logs");
    } catch (err) {
      clearInterval(progressTimer);
      setUploadProgress(0);
      if (err instanceof ApiError) {
        toast.error(err.detail || err.title);
      } else {
        toast.error("Failed to upload eco-log. Please check your connection.");
      }
    }
  };

  const canSubmit = isValid && !!photoFile && !photoError && !isSubmitting;

  return (
    <div className="mx-auto max-w-xl">
      <div className="mb-6">
        <h1 className="text-2xl font-extrabold text-brand-blue">
          Log an Eco-Action
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Upload a clear photo of your sustainability activity to earn points for
          your section&apos;s Virtual Garden.
        </p>
      </div>

      <form
        onSubmit={handleSubmit(onSubmit)}
        className="space-y-6 rounded-2xl border border-slate-200 bg-white p-5 sm:p-7 shadow-sm"
        noValidate
      >
        <div>
          <div className="flex items-center justify-between">
            <label
              htmlFor="activity_type"
              className="block text-sm font-bold text-slate-800"
            >
              Activity Type
            </label>
            <span
              aria-live="polite"
              className="inline-flex items-center gap-1.5 rounded-full bg-brand-gold px-3 py-1 text-xs font-extrabold text-brand-gold-foreground shadow-xs"
            >
              <Sparkles className="h-3.5 w-3.5 text-brand-blue" />+
              {selectedPoints} Eco-Points
            </span>
          </div>

          <select
            id="activity_type"
            {...register("activity_type")}
            className="mt-2 block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:border-brand-blue focus:outline-none focus:ring-2 focus:ring-brand-blue"
          >
            {ACTIVITY_TYPES.map((type) => (
              <option key={type} value={type}>
                {ACTIVITY_LABELS[type]} (+{ACTIVITY_POINTS[type]} pts)
              </option>
            ))}
          </select>
          {errors.activity_type && (
            <p className="mt-1 text-xs font-medium text-red-600">
              {errors.activity_type.message}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="activity_date"
            className="block text-sm font-bold text-slate-800"
          >
            Activity Date
          </label>
          <p className="text-xs text-slate-500">
            Must be between {format(new Date(minDateStr), "MMM d, yyyy")} and
            today ({format(new Date(todayStr), "MMM d, yyyy")}).
          </p>
          <input
            id="activity_date"
            type="date"
            min={minDateStr}
            max={todayStr}
            {...register("activity_date")}
            className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-brand-blue focus:outline-none focus:ring-2 focus:ring-brand-blue"
          />
          {errors.activity_date && (
            <p className="mt-1 text-xs font-medium text-red-600">
              {errors.activity_date.message}
            </p>
          )}
        </div>

        <div>
          <div className="flex items-center justify-between">
            <label
              htmlFor="description"
              className="block text-sm font-bold text-slate-800"
            >
              Short Description{" "}
              <span className="font-normal text-slate-400">(Optional)</span>
            </label>
            <span
              className={`text-xs font-medium ${
                descriptionValue.length > 280 ? "text-red-600" : "text-slate-500"
              }`}
            >
              {descriptionValue.length}/280
            </span>
          </div>
          <textarea
            id="description"
            rows={3}
            maxLength={280}
            placeholder="Describe what you segregated, recycled, planted, or cleaned up..."
            {...register("description")}
            className="mt-1.5 block w-full rounded-xl border border-slate-300 p-3 text-sm text-slate-900 focus:border-brand-blue focus:outline-none focus:ring-2 focus:ring-brand-blue"
          />
          {errors.description && (
            <p className="mt-1 text-xs font-medium text-red-600">
              {errors.description.message}
            </p>
          )}
        </div>

        <div>
          <span className="block text-sm font-bold text-slate-800">
            Activity Photograph <span className="text-red-600">*</span>
          </span>
          <span className="text-xs text-slate-500">
            Accepted formats: JPEG or PNG • Maximum size: 5 MiB
          </span>

          {!photoPreviewUrl ? (
            <label
              htmlFor="photo-upload"
              className="mt-2 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-brand-blue/30 bg-brand-blue-light/20 px-4 py-8 text-center transition hover:border-brand-blue hover:bg-brand-blue-light/40"
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-blue text-white shadow">
                <ImagePlus className="h-6 w-6" />
              </div>
              <span className="mt-3 text-sm font-bold text-brand-blue">
                Tap to capture or select a photo
              </span>
              <span className="mt-1 text-xs text-slate-500">
                Clear, well-lit photos pass AI &amp; Officer verification faster
              </span>
              <input
                id="photo-upload"
                type="file"
                accept="image/jpeg,image/png"
                onChange={handlePhotoChange}
                className="sr-only"
              />
            </label>
          ) : (
            <div className="mt-2 overflow-hidden rounded-2xl border border-slate-200 bg-slate-950 relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={photoPreviewUrl}
                alt="Selected eco-activity preview"
                className="max-h-72 w-full object-contain"
              />
              <div className="flex items-center justify-between bg-slate-900/90 px-4 py-2.5 text-xs text-white">
                <div className="flex items-center gap-2 truncate">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                  <span className="truncate">{photoFile?.name}</span>
                  <span className="text-slate-400">
                    ({((photoFile?.size || 0) / (1024 * 1024)).toFixed(2)} MiB)
                  </span>
                </div>
                <button
                  type="button"
                  onClick={clearPhoto}
                  className="inline-flex items-center gap-1 rounded-lg bg-red-600/90 px-2.5 py-1 font-semibold text-white hover:bg-red-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove
                </button>
              </div>
            </div>
          )}

          {photoError && (
            <div
              role="alert"
              className="mt-2.5 flex items-start gap-2 rounded-xl border border-red-300 bg-red-50 p-3 text-xs font-semibold text-red-800"
            >
              <AlertCircle className="h-4 w-4 shrink-0 text-red-600 mt-0.5" />
              <span>{photoError}</span>
            </div>
          )}
        </div>

        {isSubmitting && (
          <div className="space-y-1.5" aria-live="polite">
            <div className="flex justify-between text-xs font-semibold text-brand-blue">
              <span>Uploading photo &amp; running AI screening...</span>
              <span>{uploadProgress}%</span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full bg-brand-blue transition-all duration-200"
                style={{ width: `${uploadProgress}%` }}
              />
            </div>
          </div>
        )}

        <button
          type="submit"
          disabled={!canSubmit}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-blue px-5 py-3.5 text-sm font-bold text-white shadow-md transition hover:bg-brand-blue-hover focus:outline-none focus:ring-2 focus:ring-brand-gold focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Submitting Eco-Log...
            </>
          ) : (
            <>
              <Camera className="h-4 w-4 text-brand-gold" />
              Submit for Verification (+{selectedPoints} pts)
            </>
          )}
        </button>
      </form>
    </div>
  );
}