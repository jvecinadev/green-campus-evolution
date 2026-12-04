"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BookOpen,
  Camera,
  CheckCircle2,
  ChevronDown,
  FileCheck,
  FileSpreadsheet,
  Flower2,
  History,
  Image as ImageIcon,
  LayoutDashboard,
  Leaf,
  LifeBuoy,
  Lock,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";

import { normalizeRole, useAuth } from "@/context/auth-context";
import {
  ACTIVITY_LABELS,
  ACTIVITY_POINTS,
  ACTIVITY_TYPES,
  ALLOWED_IMAGE_MIME_TYPES,
  LEARNER_RANK_META,
  MAX_PHOTO_BYTES,
} from "@/lib/constants";
import type { LearnerRank } from "@/lib/constants";
import type { UserRole } from "@/types/api";

type CategoryId =
  | "basics"
  | "logging"
  | "photos"
  | "review"
  | "points"
  | "garden"
  | "certs"
  | "account";

type FilterId = CategoryId | "all";

interface HelpCategory {
  id: CategoryId;
  label: string;
  icon: LucideIcon;
}

interface FaqEntry {
  id: string;
  category: CategoryId;
  question: string;
  answer: string;
  bullets?: string[];
  closing?: string;
  link?: { href: string; label: string };
}

const CATEGORIES: HelpCategory[] = [
  { id: "basics", label: "Getting started", icon: BookOpen },
  { id: "logging", label: "Submitting logs", icon: Camera },
  { id: "photos", label: "Photo rules", icon: ImageIcon },
  { id: "review", label: "Verification", icon: ShieldCheck },
  { id: "points", label: "Points & ranks", icon: Award },
  { id: "garden", label: "Virtual garden", icon: Flower2 },
  { id: "certs", label: "Certificates", icon: FileCheck },
  { id: "account", label: "Account & access", icon: Lock },
];

const MIME_LABELS: Record<string, string> = {
  "image/jpeg": "JPEG",
  "image/png": "PNG",
  "image/webp": "WebP",
};

const ACCEPTED_FORMATS = (ALLOWED_IMAGE_MIME_TYPES as readonly string[])
  .map((mime) => MIME_LABELS[mime] ?? mime)
  .join(", ");

const MAX_PHOTO_LABEL =
  Number.isFinite(MAX_PHOTO_BYTES) && MAX_PHOTO_BYTES > 0
    ? `${Number((MAX_PHOTO_BYTES / (1024 * 1024)).toFixed(1))} MB`
    : "5 MB";

const RANK_ROWS: { key: LearnerRank; range: string }[] = [
  { key: "Eco_Seed", range: "0 – 99 eco-points" },
  { key: "Sprout", range: "100 – 149 eco-points" },
  { key: "Forest_Guardian", range: "150+ eco-points" },
];

function rankLabel(rank: LearnerRank) {
  const meta = LEARNER_RANK_META?.[rank] as { label?: string } | undefined;

  return meta?.label?.trim() || rank.replace(/_/g, " ");
}

const FAQS: FaqEntry[] = [
  {
    id: "what-is-this",
    category: "basics",
    question: "What is Green Campus Evolution?",
    answer:
      "It is the eco-action platform used for our YES-O and Gulayan sa Paaralan programs. Learners submit photo proof of real environmental actions, YES-O officers verify them, and verified actions earn eco-points that grow both a learner’s eco-rank and their section’s virtual garden.",
    link: { href: "/about", label: "Read the program overview" },
  },
  {
    id: "who-uses-it",
    category: "basics",
    question: "Who uses the platform?",
    answer: "There are three roles, each mapped to a school responsibility.",
    bullets: [
      "Learner — a JHS or SHS student who submits eco-action logs and endorses classmates.",
      "YES-O Officer / Adviser — a club officer or science teacher who verifies photo logs and awards bonus points for campus-wide drives.",
      "Admin — the YES-O Coordinator or Principal who manages sections, accounts, monthly rankings, and Green Campus Award certificates.",
    ],
  },
  {
    id: "what-is-section",
    category: "basics",
    question: "What counts as my section?",
    answer:
      "Your section is your class group, for example 7-Narra. Each section owns a shared virtual garden, a Top 10 leaderboard, and a monthly standing that feeds the Green Campus Award. Your section is fixed when your account is created — ask your admin if it is wrong.",
  },

  {
    id: "how-to-submit",
    category: "logging",
    question: "How do I submit an eco-action?",
    answer: "Open Submit Eco-Log and complete the four steps:",
    bullets: [
      "Choose the activity type — segregation, recycling, gardening, or clean-up.",
      "Attach one photo taken during or right after the action.",
      "Confirm the activity date (Philippine time).",
      "Submit. The log appears in My Quest Logs as Pending until an officer reviews it.",
    ],
    closing: "You can also start from a quest card on your dashboard.",
  },
  {
    id: "what-activities",
    category: "logging",
    question: "Which activities can I log, and what are they worth?",
    answer:
      "Only the four program activities are accepted. Each verified log awards the configured points:",
    bullets: (ACTIVITY_TYPES as readonly string[]).map(
      (key) =>
        `${ACTIVITY_LABELS[key as keyof typeof ACTIVITY_LABELS] ?? key} — ${ACTIVITY_POINTS[key as keyof typeof ACTIVITY_POINTS] ?? 0} eco-points`,
    ),
  },
  {
    id: "when-points",
    category: "logging",
    question: "When do I actually receive my points?",
    answer:
      "Only after a YES-O officer verifies the log. Pending logs do not add to your rank, your section garden, or the monthly standings. You can follow the status change in My Quest Logs.",
  },
  {
    id: "multiple-logs",
    category: "logging",
    question: "Can I submit more than one log?",
    answer:
      "Yes — as long as each submission describes a separate real action with its own photo. Reusing a previous photo is detected by the system and will not be verified.",
  },

  {
    id: "photo-formats",
    category: "photos",
    question: "What photo formats and sizes are accepted?",
    answer: "One image per log, within these limits:",
    bullets: [
      `Accepted formats: ${ACCEPTED_FORMATS}.`,
      `Maximum file size: ${MAX_PHOTO_LABEL}.`,
      "Other formats and larger files are rejected before upload completes.",
    ],
  },
  {
    id: "photo-quality",
    category: "photos",
    question: "What makes a photo acceptable?",
    answer: "Reviewers look for evidence, not production value.",
    bullets: [
      "It was taken at the activity — not a screenshot, downloaded image, or stock photo.",
      "It shows the action or its result: sorted waste, seedlings planted, a cleaned area.",
      "It has not been submitted before.",
      "Where possible, frame the action rather than classmates’ faces.",
    ],
  },
  {
    id: "photo-duplicate",
    category: "photos",
    question: "Why was my photo flagged as a duplicate?",
    answer:
      "Every upload is fingerprinted with SHA-256 and compared against photos already on record. A matching fingerprint is flagged for the reviewing officer as a possible duplicate. If you repeat an activity, take a new photo rather than reusing the old one.",
  },

  {
    id: "who-verifies",
    category: "review",
    question: "Who verifies my submissions?",
    answer:
      "YES-O officers and advisers from your school, working from the Verification Queue. Admins can see every submission, but their work is mainly sections, accounts, certificates, reports, and the audit trail.",
  },
  {
    id: "how-long",
    category: "review",
    question: "How long does verification take?",
    answer:
      "It depends on officer availability, typically within the same school week. There is nothing to resubmit — the status updates in My Quest Logs once a decision is recorded.",
  },
  {
    id: "ai-screening",
    category: "review",
    question: "What is the AI screening that runs on my photo?",
    answer:
      "Each upload is pre-screened by a vision model that estimates eco-relevance and spam signals, then returns a confidence score with a band and detected labels. Screening assists the officer; it does not award points. A person always makes the final decision and can override the screening result.",
  },
  {
    id: "rejected",
    category: "review",
    question: "What happens if my log is rejected?",
    answer:
      "The log shows Rejected together with the reason the officer selected. No points are awarded. You can submit a new log that addresses that reason — a fresh photo is required.",
  },
  {
    id: "statuses",
    category: "review",
    question: "What does each status mean?",
    answer: "There are three outcomes in My Quest Logs:",
    bullets: [
      "Pending — submitted and waiting for an officer.",
      "Verified — approved; points are now counted for you and your section.",
      "Rejected — not accepted; the reason is shown on the log.",
    ],
  },

  {
    id: "how-points",
    category: "points",
    question: "How are eco-points calculated?",
    answer:
      "Every verified log awards the points configured for its activity type. Officers may add bonus points during campus-wide drives such as clean-up events. Endorsements are tracked separately as section-level credit.",
  },
  {
    id: "ranks",
    category: "points",
    question: "What are the eco-ranks and thresholds?",
    answer: "Eco-rank is based on your total verified eco-points.",
    bullets: RANK_ROWS.map((row) => `${rankLabel(row.key)} — ${row.range}`),
    closing:
      "Your Profile page and dashboard both show how many points remain before the next rank.",
  },
  {
    id: "endorsements",
    category: "points",
    question: "What are endorsements, and how many do I get?",
    answer:
      "An endorsement is a peer boost for a classmate’s verified eco-action. Each learner can give up to 5 endorsements per day. Your remaining allowance is shown on the Profile page and the Section Feed.",
  },
  {
    id: "endorsement-points",
    category: "points",
    question: "Do endorsements give me eco-points?",
    answer:
      "Endorsements are counted separately from log points and feed the section ranking. That is why the monthly certificate reports log points and endorsement points as separate figures rather than one blended number.",
  },

  {
    id: "garden-grow",
    category: "garden",
    question: "How does my section’s virtual garden grow?",
    answer:
      "The garden stage is driven by the verified eco-points your section earns. The Virtual Garden page also shows your section’s Top 10 leaderboard and how the section compares in the school-wide standings.",
  },
  {
    id: "garden-not-moving",
    category: "garden",
    question: "Why hasn’t the garden changed yet?",
    answer:
      "Garden growth follows verification, not submission. If your section’s logs are still pending, the stage will not move. Rejected logs never contribute points.",
  },

  {
    id: "winners",
    category: "certs",
    question: "How are the monthly winners chosen?",
    answer:
      "The admin computes the ranking for the month using the selected ranking basis and Top N, then generates certificates from that archived snapshot. Because the snapshot is stored, a later correction cannot silently rewrite a past award.",
  },
  {
    id: "certificate-contents",
    category: "certs",
    question: "What appears on a certificate?",
    answer: "Each Green Campus Award certificate records:",
    bullets: [
      "A certificate number built from the month, section, placement, and revision.",
      "Section name, grade level, and school year.",
      "Period covered, placement, and total eco-points.",
      "The ranking basis used and the generation date.",
    ],
  },
  {
    id: "reissue",
    category: "certs",
    question: "Can a certificate be reissued?",
    answer:
      "Yes. A reissue creates a new revision instead of overwriting the old one, so the previous certificate number remains traceable in the list and in the audit trail.",
  },

  {
    id: "session",
    category: "account",
    question: "How long does my session last?",
    answer:
      "Access is valid for 15 minutes and refreshes automatically for up to 7 days. Session tokens are held in secure, HttpOnly cookies and are never written to the browser’s local storage.",
  },
  {
    id: "change-password",
    category: "account",
    question: "How do I change my password?",
    answer:
      "Open your Profile page and use Change Password. Enter your current password, then the new one twice — a minimum of 8 characters. Use the new password the next time you sign in.",
  },
  {
    id: "why-forbidden",
    category: "account",
    question: "Why am I getting an access error?",
    answer:
      "Pages are role-gated: learners cannot open officer or admin pages, and officers cannot open admin pages. If you believe your role is wrong, ask your YES-O coordinator to correct it.",
    link: { href: "/privacy", label: "Read the privacy consent" },
  },
];

const TROUBLESHOOTING = [
  {
    error: "Role “LEARNER” requires a valid section_id",
    cause: "A learner account was saved without a section.",
    fix: "Select a section before saving. Learner accounts always require one.",
  },
  {
    error: "A log you opened was already reviewed",
    cause: "Another officer approved or rejected it first.",
    fix: "Close the log and refresh the queue — the list reloads with the current status.",
  },
  {
    error: "Photo link expired",
    cause: "Photo evidence is served through signed, time-limited URLs.",
    fix: "Reopen the log to request a fresh link.",
  },
  {
    error: "401 or 403 response",
    cause: "The session expired, or your role does not cover that page.",
    fix: "Sign in again. If it persists, ask your coordinator to check your role.",
  },
];

function getQuickLinks(role: UserRole | null) {
  if (role === "ADMIN") {
    return [
      { href: "/admin/certificates", label: "Certificates", description: "Monthly ranking and awards", icon: Award },
      { href: "/admin/users", label: "Users & CSV import", description: "Accounts and sections", icon: Users },
      { href: "/admin/reports", label: "Reports", description: "Standings and collusion checks", icon: FileSpreadsheet },
      { href: "/admin/audit", label: "Audit trail", description: "Who changed what", icon: ShieldCheck },
    ];
  }

  if (role === "OFFICER") {
    return [
      { href: "/officer/queue", label: "Verification queue", description: "Review pending logs", icon: ShieldCheck },
      { href: "/officer/dashboard", label: "Officer overview", description: "Your section at a glance", icon: LayoutDashboard },
    ];
  }

  return [
    { href: "/learner/submit", label: "Submit eco-log", description: "Photo proof in four steps", icon: Camera },
    { href: "/learner/logs", label: "My quest logs", description: "Status of every submission", icon: History },
    { href: "/learner/garden", label: "Virtual garden", description: "Section stage and Top 10", icon: Flower2 },
    { href: "/learner/feed", label: "Section feed", description: "Endorse verified actions", icon: Sparkles },
  ];
}

export default function HelpPage() {
  const { user } = useAuth();

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<FilterId>("all");
  const [openIds, setOpenIds] = useState<string[]>([]);

  const role: UserRole | null = user?.role ? normalizeRole(user.role) : null;
  const quickLinks = getQuickLinks(role);

  const normalizedQuery = query.trim().toLowerCase();

  const visibleFaqs = useMemo(() => {
    return FAQS.filter((entry) => {
      const matchesCategory = filter === "all" || entry.category === filter;

      if (!matchesCategory) {
        return false;
      }

      if (!normalizedQuery) {
        return true;
      }

      const haystack = [
        entry.question,
        entry.answer,
        entry.closing ?? "",
        ...(entry.bullets ?? []),
      ]
        .join(" ")
        .toLowerCase();

      return haystack.includes(normalizedQuery);
    });
  }, [filter, normalizedQuery]);

  const isFiltering = normalizedQuery.length > 0 || filter !== "all";

  function toggleEntry(id: string) {
    setOpenIds((current) =>
      current.includes(id)
        ? current.filter((entry) => entry !== id)
        : [...current, id],
    );
  }

  return (
    <div className="w-full space-y-5 pb-8 sm:space-y-6">
      {/* Header */}
      <section className="relative overflow-hidden rounded-3xl bg-linear-to-br from-[#000098] via-brand-blue-hover to-blue-950 p-5 text-white shadow-lg sm:p-7">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-[#FFD700]/10 blur-2xl"
        />

        <div className="relative z-10">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-[#FFD700] ring-1 ring-[#FFD700]/30">
            <LifeBuoy className="h-3 w-3" aria-hidden="true" />
            Help center
          </span>

          <h1 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">
            How can we help?
          </h1>

          <p className="mt-1 max-w-2xl text-sm leading-6 text-blue-100">
            Answers for learners, YES-O officers, and coordinators — covering
            submissions, photo rules, verification, ranks, and monthly awards.
          </p>

          <div className="mt-4">
            <label htmlFor="help-search" className="sr-only">
              Search help topics
            </label>

            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />

              <input
                id="help-search"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search: duplicate photo, ranks, certificates…"
                className="w-full rounded-xl border border-white/20 bg-white py-3 pl-10 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#FFD700] focus:outline-none focus:ring-2 focus:ring-[#FFD700]/40"
              />

              {query ? (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#000098]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              ) : null}
            </div>
          </div>
        </div>
      </section>

      {/* Quick links */}
      <section aria-label="Quick links">
        <h2 className="mb-2.5 px-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
          Jump back in
        </h2>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {quickLinks.map((link) => {
            const Icon = link.icon;

            return (
              <Link
                key={link.href}
                href={link.href}
                className="group flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs transition-all hover:border-[#000098]/40 hover:shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-[#000098] focus-visible:ring-offset-2 active:scale-[0.99]"
              >
                <span className="flex min-w-0 items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-blue-light text-[#000098]">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>

                  <span className="min-w-0">
                    <span className="block truncate text-sm font-bold text-slate-900">
                      {link.label}
                    </span>
                    <span className="block truncate text-xs text-slate-500">
                      {link.description}
                    </span>
                  </span>
                </span>

                <ArrowRight
                  className="h-4 w-4 shrink-0 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-[#000098]"
                  aria-hidden="true"
                />
              </Link>
            );
          })}
        </div>
      </section>

      {/* Filters */}
      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
        <button
          type="button"
          onClick={() => setFilter("all")}
          aria-pressed={filter === "all"}
          className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-bold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#000098] focus-visible:ring-offset-2 ${
            filter === "all"
              ? "border-[#000098] bg-[#000098] text-white"
              : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-[#000098]"
          }`}
        >
          All topics
        </button>

        {CATEGORIES.map((category) => {
          const Icon = category.icon;
          const isActive = filter === category.id;

          return (
            <button
              key={category.id}
              type="button"
              onClick={() => setFilter(category.id)}
              aria-pressed={isActive}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#000098] focus-visible:ring-offset-2 ${
                isActive
                  ? "border-[#000098] bg-[#000098] text-white"
                  : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-[#000098]"
              }`}
            >
              <Icon
                className={`h-3.5 w-3.5 ${isActive ? "text-[#FFD700]" : "text-slate-400"}`}
                aria-hidden="true"
              />
              {category.label}
            </button>
          );
        })}
      </div>

      {/* FAQ list */}
      <section aria-label="Frequently asked questions">
        <div className="mb-2.5 flex items-center justify-between gap-3 px-1">
          <p className="text-xs font-semibold text-slate-500" role="status" aria-live="polite">
            {visibleFaqs.length}{" "}
            {visibleFaqs.length === 1 ? "topic" : "topics"}
            {isFiltering ? " match your filter" : ""}
          </p>

          {visibleFaqs.length > 0 ? (
            <button
              type="button"
              onClick={() =>
                setOpenIds(
                  openIds.length === visibleFaqs.length
                    ? []
                    : visibleFaqs.map((entry) => entry.id),
                )
              }
              className="shrink-0 rounded-lg px-2 py-1 text-xs font-bold text-[#000098] transition-colors hover:bg-brand-blue-light focus:outline-none focus-visible:ring-2 focus-visible:ring-[#000098] focus-visible:ring-offset-2"
            >
              {openIds.length === visibleFaqs.length
                ? "Collapse all"
                : "Expand all"}
            </button>
          ) : null}
        </div>

        {visibleFaqs.length === 0 ? (
          <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white px-4 py-12 text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
              <Search className="h-6 w-6" aria-hidden="true" />
            </div>

            <p className="text-sm font-extrabold text-slate-800">
              No topics match “{query.trim()}”
            </p>

            <p className="mx-auto mt-1 max-w-sm text-xs leading-5 text-slate-500">
              Try a shorter phrase, or clear the filters to see every topic.
            </p>

            <button
              type="button"
              onClick={() => {
                setQuery("");
                setFilter("all");
              }}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#000098] px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-blue-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD700] focus-visible:ring-offset-2"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              Clear search and filters
            </button>
          </div>
        ) : (
          <ul className="space-y-2">
            {visibleFaqs.map((entry) => {
              const isOpen = openIds.includes(entry.id);
              const category = CATEGORIES.find(
                (item) => item.id === entry.category,
              );
              const CategoryIcon = category?.icon ?? InfoFallback;
              const triggerId = `faq-${entry.id}-trigger`;
              const panelId = `faq-${entry.id}-panel`;

              return (
                <li
                  key={entry.id}
                  className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs"
                >
                  <h3>
                    <button
                      id={triggerId}
                      type="button"
                      onClick={() => toggleEntry(entry.id)}
                      aria-expanded={isOpen}
                      aria-controls={panelId}
                      className="flex w-full items-start gap-3 p-4 text-left transition-colors hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#000098]"
                    >
                      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand-blue-light text-[#000098]">
                        <CategoryIcon className="h-4 w-4" aria-hidden="true" />
                      </span>

                      <span className="min-w-0 flex-1 text-sm font-bold leading-6 text-slate-900">
                        {entry.question}
                      </span>

                      <ChevronDown
                        className={`mt-0.5 h-5 w-5 shrink-0 text-slate-400 transition-transform duration-200 ${
                          isOpen ? "rotate-180" : ""
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                  </h3>

                  <div
                    id={panelId}
                    role="region"
                    aria-labelledby={triggerId}
                    hidden={!isOpen}
                    className="border-t border-slate-100 px-4 py-3.5"
                  >
                    <p className="text-sm leading-6 text-slate-600">
                      {entry.answer}
                    </p>

                    {entry.bullets?.length ? (
                      <ul className="mt-2 space-y-1.5">
                        {entry.bullets.map((bullet) => (
                          <li
                            key={bullet}
                            className="flex items-start gap-2 text-sm leading-6 text-slate-600"
                          >
                            <CheckCircle2
                              className="mt-1 h-3.5 w-3.5 shrink-0 text-emerald-600"
                              aria-hidden="true"
                            />
                            <span>{bullet}</span>
                          </li>
                        ))}
                      </ul>
                    ) : null}

                    {entry.closing ? (
                      <p className="mt-2 text-sm leading-6 text-slate-600">
                        {entry.closing}
                      </p>
                    ) : null}

                    {entry.link ? (
                      <Link
                        href={entry.link.href}
                        className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-[#000098] underline-offset-2 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[#000098] focus-visible:ring-offset-2"
                      >
                        {entry.link.label}
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Troubleshooting */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-6">
        <div className="mb-3 flex items-center gap-2">
          <AlertTriangle
            className="h-5 w-5 text-amber-600"
            aria-hidden="true"
          />
          <h2 className="text-base font-extrabold text-slate-900">
            Common errors and fixes
          </h2>
        </div>

        <ul className="space-y-2.5">
          {TROUBLESHOOTING.map((item) => (
            <li
              key={item.error}
              className="rounded-xl border border-slate-100 bg-slate-50 p-3"
            >
              <p className="break-words font-mono text-[11px] font-bold text-slate-800 sm:text-xs">
                {item.error}
              </p>

              <dl className="mt-2 space-y-1 text-xs leading-5">
                <div className="flex gap-1.5">
                  <dt className="shrink-0 font-bold text-slate-500">
                    Cause:
                  </dt>
                  <dd className="min-w-0 text-slate-600">{item.cause}</dd>
                </div>

                <div className="flex gap-1.5">
                  <dt className="shrink-0 font-bold text-[#000098]">Fix:</dt>
                  <dd className="min-w-0 text-slate-700">{item.fix}</dd>
                </div>
              </dl>
            </li>
          ))}
        </ul>
      </section>

      {/* Contact */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-6">
        <h2 className="text-base font-extrabold text-slate-900">
          Still need help?
        </h2>

        <p className="mt-1 text-sm leading-6 text-slate-600">
          Escalate to the right person instead of waiting on a pending log.
        </p>

        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {[
            {
              title: "Learners",
              body: "Ask your YES-O officer or class adviser about a rejected log or missing points.",
              icon: Leaf,
            },
            {
              title: "Officers",
              body: "Ask the YES-O coordinator about scope, bonus points, or a log you cannot see.",
              icon: ShieldCheck,
            },
            {
              title: "Coordinators",
              body: "System issues, accounts, and certificate generation are handled by your administrator.",
              icon: Users,
            },
          ].map((card) => {
            const Icon = card.icon;

            return (
              <div
                key={card.title}
                className="rounded-xl border border-slate-100 bg-slate-50 p-3"
              >
                <div className="flex items-center gap-2">
                  <Icon
                    className="h-4 w-4 text-[#000098]"
                    aria-hidden="true"
                  />
                  <p className="text-sm font-bold text-slate-900">
                    {card.title}
                  </p>
                </div>

                <p className="mt-1 text-xs leading-5 text-slate-600">
                  {card.body}
                </p>
              </div>
            );
          })}
        </div>

        <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
          <Link
            href="/privacy"
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-2 text-xs font-bold text-[#000098] transition-colors hover:bg-brand-blue-light focus:outline-none focus-visible:ring-2 focus-visible:ring-[#000098] focus-visible:ring-offset-2"
          >
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            Privacy consent
          </Link>

          <Link
            href="/about"
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-2 text-xs font-bold text-[#000098] transition-colors hover:bg-brand-blue-light focus:outline-none focus-visible:ring-2 focus-visible:ring-[#000098] focus-visible:ring-offset-2"
          >
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            About the program
          </Link>
        </div>
      </section>
    </div>
  );
}

function InfoFallback({ className }: { className?: string }) {
  return <BookOpen className={className} aria-hidden="true" />;
}