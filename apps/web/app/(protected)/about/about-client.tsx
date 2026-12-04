import Link from "next/link";
import {
  ArrowRight,
  Award,
  BookOpen,
  Camera,
  CheckCircle2,
  Clock,
  FileCheck,
  Fingerprint,
  Flower2,
  GraduationCap,
  Layers3,
  Leaf,
  ScanEye,
  ShieldCheck,
  Sparkles,
  Sprout,
  Trees,
  Users,
} from "lucide-react";

import {
  ACTIVITY_LABELS,
  ACTIVITY_POINTS,
  ACTIVITY_TYPES,
  LEARNER_RANK_META,
} from "@/lib/constants";
import type { LearnerRank } from "@/lib/constants";

const RANKS: { key: LearnerRank; threshold: string; accent: string }[] = [
  {
    key: "Eco_Seed",
    threshold: "0 – 99 eco-points",
    accent: "border-amber-200 bg-amber-50",
  },
  {
    key: "Sprout",
    threshold: "100 – 149 eco-points",
    accent: "border-lime-200 bg-lime-50",
  },
  {
    key: "Forest_Guardian",
    threshold: "150+ eco-points",
    accent: "border-emerald-200 bg-emerald-50",
  },
];

const ROLES = [
  {
    role: "Learner",
    equivalent: "JHS / SHS student",
    icon: GraduationCap,
    points: [
      "Submits eco-action logs with photo proof",
      "Endorses classmates’ verified actions, up to 5 per day",
      "Evolves from Eco Seed to Sprout to Forest Guardian",
    ],
  },
  {
    role: "YES-O Officer",
    equivalent: "Club officer or science teacher",
    icon: ShieldCheck,
    points: [
      "Verifies submitted photo logs to prevent spam",
      "Confirms or overrides automated screening results",
      "Awards bonus eco-points for campus clean-up drives",
    ],
  },
  {
    role: "Admin",
    equivalent: "YES-O Coordinator or Principal",
    icon: Layers3,
    points: [
      "Tracks section-by-section sustainability rankings",
      "Manages accounts, sections, and CSV imports",
      "Generates monthly Green Campus Award certificates",
    ],
  },
];

const SAFEGUARDS = [
  {
    icon: Camera,
    title: "Photo proof required",
    body: "No log is verified without an image of the action, recorded against the submitting learner.",
  },
  {
    icon: Fingerprint,
    title: "Duplicate detection",
    body: "Every image is fingerprinted with SHA-256, so a reused photo is flagged even if it is renamed or cropped.",
  },
  {
    icon: ScanEye,
    title: "Automated pre-screening",
    body: "A vision model scores eco-relevance and spam signals, surfacing a confidence band and labels for reviewers.",
  },
  {
    icon: Users,
    title: "Human verification",
    body: "Points are awarded only after a YES-O officer approves the log. Screening never awards points on its own.",
  },
  {
    icon: FileCheck,
    title: "Audit trail",
    body: "Administrative actions, reviews, and certificate revisions are recorded so standings can be defended.",
  },
  {
    icon: Clock,
    title: "Expiring photo links",
    body: "Evidence is served through signed URLs that expire, instead of permanent public file paths.",
  },
];

function rankName(rank: LearnerRank) {
  const meta = LEARNER_RANK_META?.[rank] as { label?: string } | undefined;

  return meta?.label?.trim() || rank.replace(/_/g, " ");
}

export default function AboutPage() {
  return (
    <div className="w-full space-y-5 pb-8 sm:space-y-6">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-3xl bg-linear-to-br from-[#000098] via-brand-blue-hover to-blue-950 p-5 text-white shadow-lg sm:p-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-20 -top-20 h-56 w-56 rounded-full bg-[#FFD700]/10 blur-2xl"
        />

        <div className="relative z-10">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-[#FFD700] ring-1 ring-[#FFD700]/30">
              <Leaf className="h-3 w-3" aria-hidden="true" />
              DTech
            </span>

            <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-blue-100">
              YES-O
            </span>

            <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-blue-100">
              Gulayan sa Paaralan
            </span>
          </div>

          <h1 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-4xl">
            Green Campus Evolution
          </h1>

          <p className="mt-2 max-w-2xl text-sm leading-6 text-blue-100 sm:text-base">
            An eco-action tracker that turns campus sustainability work into
            verified, section-level progress — replacing paper checklists with
            photo-evidenced logs, live standings, and monthly Green Campus Award
            certificates.
          </p>

          <div className="mt-5 flex flex-wrap gap-2">
            <Link
              href="/learner/dashboard"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#FFD700] px-3.5 py-2 text-xs font-black text-slate-950 transition-colors hover:bg-[#e6c200] focus:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#000098]"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Open my dashboard
            </Link>

            <Link
              href="/help"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-white/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD700] focus-visible:ring-offset-2 focus-visible:ring-offset-[#000098]"
            >
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              Help center
            </Link>
          </div>
        </div>
      </section>

      {/* Problem / objective */}
      <section className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-6">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-red-50 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-red-700 ring-1 ring-red-200">
            The problem
          </span>

          <h2 className="mt-2 text-base font-extrabold text-slate-900 sm:text-lg">
            Participation lives on paper
          </h2>

          <p className="mt-1.5 text-sm leading-6 text-slate-600">
            DepEd’s Youth for Environment in Schools Organization and Gulayan sa
            Paaralan programs run campus-wide sustainability drives. Tracking who
            actually participated — and how much each section contributed —
            relies on manual checklists that are easy to lose, hard to audit, and
            impossible to rank fairly at month’s end.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-6">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-emerald-800 ring-1 ring-emerald-200">
            The objective
          </span>

          <h2 className="mt-2 text-base font-extrabold text-slate-900 sm:text-lg">
            Verified action, visible growth
          </h2>

          <p className="mt-1.5 text-sm leading-6 text-slate-600">
            Give learners a way to log verified environmental activities — waste
            segregation, tree planting, classroom cleanliness, recycling — with
            photo proof, so every confirmed action evolves both a personal
            eco-rank and the section’s virtual garden. What was a paper checklist
            becomes a defensible record.
          </p>
        </div>
      </section>

      {/* How it works */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-6">
        <h2 className="text-base font-extrabold text-slate-900 sm:text-lg">
          How it works
        </h2>

        <p className="mt-1 text-sm leading-6 text-slate-600">
          Three steps from action to award.
        </p>

        <ol className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {[
            {
              step: "Log",
              icon: Camera,
              body: "A learner submits the activity, date, and one photo. The photo is fingerprinted and pre-screened.",
            },
            {
              step: "Verify",
              icon: ShieldCheck,
              body: "A YES-O officer reviews the evidence alongside the screening result, then approves or rejects with a reason.",
            },
            {
              step: "Grow",
              icon: Sprout,
              body: "Points move the learner’s rank and the section garden. Standings settle the monthly Green Campus Award.",
            },
          ].map((item, index) => {
            const Icon = item.icon;

            return (
              <li
                key={item.step}
                className="relative rounded-xl border border-slate-200 bg-slate-50 p-3.5"
              >
                <span
                  aria-hidden="true"
                  className="absolute right-3 top-3 text-2xl font-black leading-none text-slate-200"
                >
                  {index + 1}
                </span>

                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#000098] text-[#FFD700]">
                  <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                </span>

                <p className="mt-2 text-sm font-extrabold text-slate-900">
                  {item.step}
                </p>

                <p className="mt-0.5 text-xs leading-5 text-slate-600">
                  {item.body}
                </p>
              </li>
            );
          })}
        </ol>
      </section>

      {/* Roles */}
      <section>
        <h2 className="mb-2.5 px-1 text-base font-extrabold text-slate-900 sm:text-lg">
          Roles and responsibilities
        </h2>

        <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
          {ROLES.map((role) => {
            const Icon = role.icon;

            return (
              <article
                key={role.role}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
              >
                <div className="flex items-center gap-2.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-blue-light text-[#000098]">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>

                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-extrabold text-slate-900">
                      {role.role}
                    </h3>
                    <p className="truncate text-[11px] font-semibold text-slate-500">
                      {role.equivalent}
                    </p>
                  </div>
                </div>

                <ul className="mt-3 space-y-1.5">
                  {role.points.map((point) => (
                    <li
                      key={point}
                      className="flex items-start gap-2 text-xs leading-5 text-slate-600"
                    >
                      <CheckCircle2
                        className="mt-1 h-3.5 w-3.5 shrink-0 text-emerald-600"
                        aria-hidden="true"
                      />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </article>
            );
          })}
        </div>
      </section>

      {/* Ranks */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-6">
        <div className="flex items-center gap-2">
          <Award className="h-5 w-5 text-[#000098]" aria-hidden="true" />
          <h2 className="text-base font-extrabold text-slate-900 sm:text-lg">
            The eco-rank ladder
          </h2>
        </div>

        <p className="mt-1 text-sm leading-6 text-slate-600">
          Rank is based on total verified eco-points. Rejected or pending logs
          never count.
        </p>

        <ol className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {RANKS.map((rank, index) => (
            <li
              key={rank.key}
              className={`rounded-xl border p-3.5 ${rank.accent}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/70 text-slate-900 ring-1 ring-black/5">
                  {rank.key === "Forest_Guardian" ? (
                    <Trees className="h-4.5 w-4.5" aria-hidden="true" />
                  ) : rank.key === "Sprout" ? (
                    <Sprout className="h-4.5 w-4.5" aria-hidden="true" />
                  ) : (
                    <Leaf className="h-4.5 w-4.5" aria-hidden="true" />
                  )}
                </span>

                <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                  Tier {index + 1}
                </span>
              </div>

              <p className="mt-2 text-sm font-extrabold text-slate-900">
                {rankName(rank.key)}
              </p>

              <p className="mt-0.5 text-xs font-semibold text-slate-600">
                {rank.threshold}
              </p>
            </li>
          ))}
        </ol>
      </section>

      {/* Activities */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-6">
        <div className="flex items-center gap-2">
          <Flower2 className="h-5 w-5 text-emerald-700" aria-hidden="true" />
          <h2 className="text-base font-extrabold text-slate-900 sm:text-lg">
            Recognized eco-actions
          </h2>
        </div>

        <p className="mt-1 text-sm leading-6 text-slate-600">
          Each verified log awards the points configured for its activity type.
          Officers may add bonus points during campus-wide drives.
        </p>

        <ul className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {(ACTIVITY_TYPES as readonly string[]).map((activityKey) => (
            <li
              key={activityKey}
              className="rounded-xl border border-slate-200 bg-slate-50 p-3"
            >
              <p className="text-xs font-extrabold text-slate-900">
                {ACTIVITY_LABELS[activityKey as keyof typeof ACTIVITY_LABELS] ??
                  activityKey}
              </p>

              <span className="mt-1.5 inline-block rounded-md bg-[#FFD700] px-2 py-0.5 text-[11px] font-black text-slate-950">
                +{ACTIVITY_POINTS[activityKey as keyof typeof ACTIVITY_POINTS] ?? 0} pts
              </span>
            </li>
          ))}
        </ul>
      </section>

      {/* Integrity */}
      <section>
        <h2 className="mb-2.5 px-1 text-base font-extrabold text-slate-900 sm:text-lg">
          Why the numbers can be trusted
        </h2>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {SAFEGUARDS.map((item) => {
            const Icon = item.icon;

            return (
              <div
                key={item.title}
                className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-blue-light text-[#000098]">
                  <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                </span>

                <p className="mt-2 text-sm font-bold text-slate-900">
                  {item.title}
                </p>

                <p className="mt-0.5 text-xs leading-5 text-slate-600">
                  {item.body}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Award */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-6">
        <div className="flex items-center gap-2">
          <Award className="h-5 w-5 text-[#FFD700]" aria-hidden="true" />
          <h2 className="text-base font-extrabold text-slate-900 sm:text-lg">
            The monthly Green Campus Award
          </h2>
        </div>

        <p className="mt-1.5 text-sm leading-6 text-slate-600">
          At the end of each month the admin computes the section ranking using
          the selected ranking basis and Top N. That snapshot is archived, so a
          later correction cannot silently rewrite a past award.
        </p>

        <ul className="mt-3 space-y-1.5">
          {[
            "Each certificate carries a number built from the month, section, placement, and revision.",
            "Winners are downloadable as individual PDFs, or as a single ZIP for the whole month.",
            "A reissue creates a new revision and keeps the previous certificate traceable.",
          ].map((item) => (
            <li
              key={item}
              className="flex items-start gap-2 text-sm leading-6 text-slate-600"
            >
              <FileCheck
                className="mt-1 h-3.5 w-3.5 shrink-0 text-emerald-600"
                aria-hidden="true"
              />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* Spec strip */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
        <dl className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
          {[
            { label: "Timezone", value: "Asia/Manila (UTC+8)" },
            { label: "Photo formats", value: "JPEG, PNG, WebP" },
            { label: "Endorsements", value: "5 per learner per day" },
            { label: "Release", value: "Green Campus Evolution v1.0" },
          ].map((item) => (
            <div key={item.label}>
              <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                {item.label}
              </dt>
              <dd className="mt-0.5 font-bold text-slate-900">{item.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* Footer CTA */}
      <div className="flex flex-wrap gap-2">
        <Link
          href="/help"
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#000098] px-3.5 py-2.5 text-xs font-bold text-white transition-colors hover:bg-blue-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD700] focus-visible:ring-offset-2"
        >
          <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
          Help center
        </Link>

        <Link
          href="/privacy"
          className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-3.5 py-2.5 text-xs font-bold text-[#000098] transition-colors hover:bg-brand-blue-light focus:outline-none focus-visible:ring-2 focus-visible:ring-[#000098] focus-visible:ring-offset-2"
        >
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          Privacy consent
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}