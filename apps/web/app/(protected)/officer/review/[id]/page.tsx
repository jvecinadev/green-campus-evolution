export const MANILA_TZ = "Asia/Manila";
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024; // 5 MiB (5,242,880 bytes)
export const ALLOWED_IMAGE_MIME_TYPES = ["image/jpeg", "image/png"] as const;

export const ACTIVITY_TYPES = [
  "Segregation",
  "Recycling",
  "Gardening",
  "Clean_Up",
] as const;

export type ActivityType = (typeof ACTIVITY_TYPES)[number];

export const ACTIVITY_POINTS: Record<ActivityType, number> = {
  Segregation: 5,
  Recycling: 10,
  Gardening: 15,
  Clean_Up: 20,
};

export const ACTIVITY_LABELS: Record<ActivityType, string> = {
  Segregation: "Waste Segregation",
  Recycling: "Creative Recycling",
  Gardening: "Campus / Home Gardening",
  Clean_Up: "Community Clean-Up",
};

export type LearnerRank = "Eco_Seed" | "Sprout" | "Forest_Guardian";

export const LEARNER_RANK_META: Record<
  LearnerRank,
  { label: string; badgeClass: string; description: string }
> = {
  Eco_Seed: {
    label: "Eco Seed",
    badgeClass: "bg-amber-100 text-amber-900 border-amber-300",
    description: "Starting your sustainability journey",
  },
  Sprout: {
    label: "Green Sprout",
    badgeClass: "bg-lime-100 text-lime-900 border-lime-400",
    description: "Growing consistent eco-habits",
  },
  Forest_Guardian: {
    label: "Forest Guardian",
    badgeClass: "bg-emerald-100 text-emerald-950 border-emerald-500",
    description: "Champion of campus ecological stewardship",
  },
};

export const LEARNER_RANK_LABELS: Record<LearnerRank, string> = {
  Eco_Seed: "Eco Seed 🌱",
  Sprout: "Green Sprout 🌿",
  Forest_Guardian: "Forest Guardian 🌳",
};

export type GardenStage =
  | "Barren_Plot"
  | "Seedling_Bed"
  | "Blooming_Garden"
  | "Eco_Sanctuary";

export const GARDEN_STAGE_LABELS: Record<
  GardenStage,
  { title: string; subtitle: string; nextThreshold: number | null }
> = {
  Barren_Plot: {
    title: "Barren Plot",
    subtitle: "The soil is ready! Submit eco-actions to plant the first seeds.",
    nextThreshold: 250,
  },
  Seedling_Bed: {
    title: "Seedling Bed",
    subtitle: "Tender green shoots are sprouting across your section plot!",
    nextThreshold: 750,
  },
  Blooming_Garden: {
    title: "Blooming Garden",
    subtitle: "Vibrant flowers and pollinators are thriving in your garden!",
    nextThreshold: 1500,
  },
  Eco_Sanctuary: {
    title: "Eco Sanctuary",
    subtitle: "Maximum stage unlocked! A lush, self-sustaining campus forest.",
    nextThreshold: null,
  },
};

export const REJECTION_REASONS = [
  "Photo unclear",
  "Not an eco-activity",
  "Does not match the activity type",
  "Duplicate or reused photo",
  "Inappropriate content",
  "Other",
] as const;

export type RejectionReason = (typeof REJECTION_REASONS)[number];

export type AIBand = "HIGH" | "MEDIUM" | "LOW";

export function getAIConfidenceBand(score: number | null | undefined): {
  band: AIBand | "UNAVAILABLE";
  percentage: string;
  badgeClass: string;
  label: string;
} {
  if (score === null || score === undefined || Number.isNaN(score)) {
    return {
      band: "UNAVAILABLE",
      percentage: "N/A",
      badgeClass: "bg-slate-100 text-slate-700 border-slate-300",
      label: "AI screening unavailable",
    };
  }

  const pct = `${(score * 100).toFixed(1)}%`;

  if (score >= 0.75) {
    return {
      band: "HIGH",
      percentage: pct,
      badgeClass: "bg-emerald-100 text-emerald-900 border-emerald-400",
      label: `HIGH (${pct})`,
    };
  }

  if (score >= 0.4) {
    return {
      band: "MEDIUM",
      percentage: pct,
      badgeClass: "bg-[#FFD700]/30 text-amber-950 border-amber-500",
      label: `MEDIUM (${pct})`,
    };
  }

  return {
    band: "LOW",
    percentage: pct,
    badgeClass: "bg-red-100 text-red-900 border-red-400 font-bold",
    label: `LOW (${pct})`,
  };
}

export function getAIBand(
  score: number | null | undefined
): AIBand | "UNAVAILABLE" {
  return getAIConfidenceBand(score).band;
}

export const getAiBand = getAIBand;