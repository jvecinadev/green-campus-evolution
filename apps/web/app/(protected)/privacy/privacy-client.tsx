"use client";

import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Camera,
  CheckCircle2,
  Clock,
  Database,
  Eye,
  FileCheck,
  Fingerprint,
  Mail,
  Printer,
  ScanEye,
  ShieldCheck,
  Users,
  UserX,
} from "lucide-react";

/**
 * Replace every value below with the official school details before publishing.
 */
const ORG = {
  school: "Your School Name",
  program: "YES-O and Gulayan sa Paaralan",
  dpoName: "School Data Protection Officer",
  dpoEmail: "dpo@your-school.edu.ph",
  coordinatorEmail: "yeso-coordinator@your-school.edu.ph",
  effectiveDate: "1 June 2026",
};

const SECTIONS = [
  { id: "scope", title: "Scope of this notice" },
  { id: "collect", title: "What we collect" },
  { id: "why", title: "Why we process it" },
  { id: "basis", title: "Legal basis" },
  { id: "who", title: "Who can see your data" },
  { id: "photos", title: "Photos, minors, and safeguards" },
  { id: "ai", title: "Automated screening" },
  { id: "retention", title: "How long we keep data" },
  { id: "security", title: "How we protect it" },
  { id: "rights", title: "Your rights" },
  { id: "contact", title: "Contact and changes" },
];

const COLLECTED = [
  {
    title: "Account identity",
    detail:
      "Full name, username, role, section, and account status. Learner accounts always include a section.",
  },
  {
    title: "Eco-action records",
    detail:
      "Activity type, activity date, points, status, the reviewing officer, review timestamp, and any rejection reason.",
  },
  {
    title: "Photo evidence",
    detail:
      "The uploaded image, a SHA-256 fingerprint of that image used for duplicate detection, and the results of automated screening.",
  },
  {
    title: "Peer endorsements",
    detail:
      "Which learner endorsed which verified log, and when. Daily allowance usage is recorded to enforce the limit.",
  },
  {
    title: "Section and award data",
    detail:
      "Section totals, monthly standings, and every generated certificate with its revision history.",
  },
  {
    title: "Technical records",
    detail:
      "Session cookies, request timestamps, and security or audit events created when actions are performed.",
  },
];

const PURPOSES = [
  "Verify submitted eco-actions and award points only to confirmed activity.",
  "Compute learner ranks, section gardens, and monthly section standings.",
  "Detect reused photos, spam submissions, and coordinated point manipulation.",
  "Produce Green Campus Award certificates for winning sections.",
  "Support the school in resolving disputes and meeting its audit obligations.",
];

const VISIBILITY: {
  data: string;
  learner: string;
  officer: string;
  admin: string;
}[] = [
  {
    data: "Your own logs, points, and rank",
    learner: "Yes",
    officer: "Yes, for their scope",
    admin: "Yes, school-wide",
  },
  {
    data: "Section leaderboard names and points",
    learner: "Section only",
    officer: "Section only",
    admin: "School-wide",
  },
  {
    data: "Photo evidence",
    learner: "Own uploads",
    officer: "Logs they review",
    admin: "On request",
  },
  {
    data: "Verification queue",
    learner: "No",
    officer: "Yes",
    admin: "Yes",
  },
  {
    data: "Audit trail",
    learner: "No",
    officer: "No",
    admin: "Yes",
  },
];

const RETENTION = [
  {
    data: "Account record",
    period: "While enrolled or employed, plus one school year",
  },
  {
    data: "Eco-action records and photos",
    period: "Current school year, plus one year for awards and audit",
  },
  {
    data: "Certificates",
    period: "Three school years in the award archive",
  },
  {
    data: "Audit entries",
    period: "Three school years",
  },
  {
    data: "Session cookies",
    period: "15 minutes (access) and 7 days (refresh)",
  },
];

const RIGHTS = [
  "Be informed about how your data is processed.",
  "Object to processing based on legitimate interests.",
  "Access the personal data we hold about you.",
  "Correct inaccurate or outdated information.",
  "Request erasure or blocking of data no longer needed for the program.",
  "Be indemnified for damages sustained from unauthorized processing.",
  "Obtain a copy of your data in a structured, commonly used format.",
  "File a complaint with the National Privacy Commission.",
];

function Section({
  id,
  index,
  title,
  children,
}: {
  id: string;
  index: number;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-6"
    >
      <h2 className="flex items-start gap-2.5 text-base font-extrabold text-[#000098] sm:text-lg">
        <span
          aria-hidden="true"
          className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-brand-blue-light text-[11px] font-black text-[#000098]"
        >
          {index}
        </span>
        <span className="min-w-0">{title}</span>
      </h2>

      <div className="mt-3 space-y-3 text-sm leading-6 text-slate-600">
        {children}
      </div>
    </section>
  );
}

export default function PrivacyPage() {
  return (
    <div className="w-full space-y-5 pb-8 sm:space-y-6">
      {/* Header */}
      <section className="relative overflow-hidden rounded-3xl bg-linear-to-br from-[#000098] via-brand-blue-hover to-blue-950 p-5 text-white shadow-lg sm:p-7">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-[#FFD700]/10 blur-2xl"
        />

        <div className="relative z-10">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-[#FFD700] ring-1 ring-[#FFD700]/30">
              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
              Privacy consent
            </span>

            <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-blue-100">
              RA 10173
            </span>

            <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-blue-100">
              Effective {ORG.effectiveDate}
            </span>
          </div>

          <h1 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">
            How we handle your data
          </h1>

          <p className="mt-1 max-w-2xl text-sm leading-6 text-blue-100">
            This notice explains what {ORG.program} records through Green Campus
            Evolution, why it is needed, who can see it, and the choices you
            have as a learner, officer, or coordinator at {ORG.school}.
          </p>

          <button
            type="button"
            onClick={() => window.print()}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-white/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD700] focus-visible:ring-offset-2 focus-visible:ring-offset-[#000098]"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            Print this notice
          </button>
        </div>
      </section>

      {/* At a glance */}
      <section aria-label="At a glance">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: Database,
              title: "What",
              body: "Account details, eco-action logs, photo evidence, endorsements, and awards.",
            },
            {
              icon: Eye,
              title: "Who",
              body: "You, your reviewing officers, section peers for standings, and school admins.",
            },
            {
              icon: ScanEye,
              title: "Automated",
              body: "Photos are pre-screened for relevance and duplicates. People still decide.",
            },
            {
              icon: Clock,
              title: "How long",
              body: "Through the current school year plus one year, certificates for three.",
            },
          ].map((item) => {
            const Icon = item.icon;

            return (
              <div
                key={item.title}
                className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-blue-light text-[#000098]">
                  <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                </span>

                <p className="mt-2 text-[10px] font-black uppercase tracking-wider text-slate-500">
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

      {/* Contents */}
      <nav
        aria-label="Notice contents"
        className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
      >
        <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
          Contents
        </p>

        <ol className="grid grid-cols-1 gap-x-4 gap-y-1 text-xs sm:grid-cols-2 lg:grid-cols-3">
          {SECTIONS.map((section, index) => (
            <li key={section.id}>
              <a
                href={`#${section.id}`}
                className="flex items-start gap-1.5 rounded-lg px-1 py-1 font-semibold text-slate-600 transition-colors hover:bg-slate-50 hover:text-[#000098] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#000098]"
              >
                <span className="shrink-0 tabular-nums text-slate-400">
                  {index + 1}.
                </span>
                <span className="min-w-0">{section.title}</span>
              </a>
            </li>
          ))}
        </ol>
      </nav>

      <Section id="scope" index={1} title="Scope of this notice">
        <p>
          This notice covers the Green Campus Evolution platform operated for{" "}
          {ORG.school} in support of {ORG.program}. It does not replace DepEd’s
          own privacy notices, nor any consent form your school issues for
          off-campus or media-related activities.
        </p>

        <p>
          Accounts are created by the school, not self-registered. That means
          most of the information described here is generated by your
          participation in a school program rather than collected from the open
          internet.
        </p>
      </Section>

      <Section id="collect" index={2} title="What we collect">
        <dl className="space-y-2">
          {COLLECTED.map((entry) => (
            <div
              key={entry.title}
              className="rounded-xl border border-slate-100 bg-slate-50 p-3"
            >
              <dt className="text-sm font-bold text-slate-900">
                {entry.title}
              </dt>
              <dd className="mt-0.5 text-xs leading-5 text-slate-600">
                {entry.detail}
              </dd>
            </div>
          ))}
        </dl>

        <p className="flex items-start gap-2 rounded-xl border border-brand-blue-light bg-brand-blue-light/40 p-3 text-xs leading-5 text-[#000098]">
          <Camera className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            We do not collect your address, birthdate, grades, or government
            identifiers through this platform. Photos are used solely as
            evidence for the eco-action you are logging.
          </span>
        </p>
      </Section>

      <Section id="why" index={3} title="Why we process it">
        <ul className="space-y-1.5">
          {PURPOSES.map((purpose) => (
            <li key={purpose} className="flex items-start gap-2">
              <CheckCircle2
                className="mt-1 h-3.5 w-3.5 shrink-0 text-emerald-600"
                aria-hidden="true"
              />
              <span>{purpose}</span>
            </li>
          ))}
        </ul>

        <p>
          Points, ranks, and section standings are program records. They are
          not academic grades and are never merged into your report card.
        </p>
      </Section>

      <Section id="basis" index={4} title="Legal basis">
        <p>
          We process personal data with your consent, given when you use your
          school-issued account, and — where the Data Privacy Act of 2012 (RA
          10173) and its IRR permit — to pursue the school’s legitimate
          interests in administering a co-curricular environmental program and
          maintaining credible award records.
        </p>

        <p>
          Consent can be withdrawn by writing to the contacts in section 11.
          Withdrawing consent may mean you can no longer submit eco-action logs,
          because verification requires photo evidence.
        </p>
      </Section>

      <Section id="who" index={5} title="Who can see your data">
        <p>
          Access follows the school’s role structure. The table below shows what
          each role can reach in the platform.
        </p>

        <div className="-mx-4 overflow-x-auto sm:mx-0">
          <table className="w-full min-w-[560px] border-collapse text-left text-xs">
            <caption className="sr-only">
              Data visibility by role
            </caption>
            <thead>
              <tr className="border-b border-slate-200 text-[10px] uppercase tracking-wider text-slate-500">
                <th scope="col" className="px-3 py-2 font-bold">
                  Data
                </th>
                <th scope="col" className="px-3 py-2 font-bold">
                  Learner
                </th>
                <th scope="col" className="px-3 py-2 font-bold">
                  Officer
                </th>
                <th scope="col" className="px-3 py-2 font-bold">
                  Admin
                </th>
              </tr>
            </thead>
            <tbody>
              {VISIBILITY.map((row) => (
                <tr
                  key={row.data}
                  className="border-b border-slate-100 last:border-b-0"
                >
                  <th
                    scope="row"
                    className="px-3 py-2.5 text-left font-semibold text-slate-800"
                  >
                    {row.data}
                  </th>
                  <td className="px-3 py-2.5 text-slate-600">{row.learner}</td>
                  <td className="px-3 py-2.5 text-slate-600">{row.officer}</td>
                  <td className="px-3 py-2.5 text-slate-600">{row.admin}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <p className="flex items-start gap-2 text-xs leading-5 text-slate-600">
          <Users className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
          <span>
            Section leaderboards show classmates your display name and point
            total. That visibility is limited to your own section; school-wide
            standings show section-level results.
          </span>
        </p>
      </Section>

      <Section id="photos" index={6} title="Photos, minors, and safeguards">
        <p>
          Most participants are minors, so photo handling is deliberately
          narrow.
        </p>

        <ul className="space-y-1.5">
          {[
            "Photos should evidence the eco-action, not classmates — frame the sorted waste, the seedling, or the cleared area where possible.",
            "Photo evidence is reachable only by the officers reviewing that log and by administrators handling disputes.",
            "Images are served through signed links that expire; reopening a log issues a fresh link.",
            "Each image is fingerprinted with SHA-256 so a reused photo can be detected without comparing pictures by hand.",
            "Where the school requires parental notice or consent for a program, the adviser obtains it before the first submission.",
          ].map((item) => (
            <li key={item} className="flex items-start gap-2">
              <CheckCircle2
                className="mt-1 h-3.5 w-3.5 shrink-0 text-emerald-600"
                aria-hidden="true"
              />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </Section>

      <Section id="ai" index={7} title="Automated screening">
        <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900">
          <Fingerprint className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            Automated screening is an assistant for reviewers, not a decision
            maker. It never awards eco-points on its own.
          </span>
        </p>

        <p>When you submit a log, two automated checks run:</p>

        <ul className="space-y-1.5">
          <li className="flex items-start gap-2">
            <ScanEye
              className="mt-1 h-3.5 w-3.5 shrink-0 text-[#000098]"
              aria-hidden="true"
            />
            <span>
              <strong className="font-bold text-slate-800">
                Vision screening.
              </strong>{" "}
              A model estimates whether the photo relates to an eco-action and
              whether it shows spam signals, returning a confidence score with a
              band and detected labels.
            </span>
          </li>

          <li className="flex items-start gap-2">
            <Fingerprint
              className="mt-1 h-3.5 w-3.5 shrink-0 text-[#000098]"
              aria-hidden="true"
            />
            <span>
              <strong className="font-bold text-slate-800">
                Duplicate detection.
              </strong>{" "}
              A cryptographic fingerprint is compared against images already on
              record. A match is flagged for the officer.
            </span>
          </li>
        </ul>

        <p>
          The officer sees the score and flags alongside your log and can
          approve, reject, or override them. You see only the outcome — pending,
          verified, or rejected with a reason — in My Quest Logs.
        </p>
      </Section>

      <Section id="retention" index={8} title="How long we keep data">
        <p>
          Records are kept only as long as they are needed for the program,
          awards, and audit. The current schedule is:
        </p>

        <div className="-mx-4 overflow-x-auto sm:mx-0">
          <table className="w-full min-w-[480px] border-collapse text-left text-xs">
            <caption className="sr-only">Retention schedule</caption>
            <thead>
              <tr className="border-b border-slate-200 text-[10px] uppercase tracking-wider text-slate-500">
                <th scope="col" className="px-3 py-2 font-bold">
                  Record
                </th>
                <th scope="col" className="px-3 py-2 font-bold">
                  Kept for
                </th>
              </tr>
            </thead>
            <tbody>
              {RETENTION.map((row) => (
                <tr
                  key={row.data}
                  className="border-b border-slate-100 last:border-b-0"
                >
                  <th
                    scope="row"
                    className="px-3 py-2.5 text-left font-semibold text-slate-800"
                  >
                    {row.data}
                  </th>
                  <td className="px-3 py-2.5 text-slate-600">{row.period}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <p>
          After the retention period, records are disposed of securely in line
          with the school’s records disposal procedure. Certificates are retained
          longer because past awards must remain verifiable.
        </p>
      </Section>

      <Section id="security" index={9} title="How we protect it">
        <ul className="space-y-1.5">
          {[
            "Sessions use HttpOnly cookies — a 15-minute access token and a 7-day refresh token — and tokens are never written to browser local storage.",
            "Photo evidence is delivered through signed, expiring URLs rather than permanent public paths.",
            "Every page and endpoint is role-gated, so a learner account cannot reach officer or admin functions.",
            "Administrative actions such as account changes and certificate generation are written to an audit trail.",
            "Traffic between your browser and the platform is encrypted in production.",
          ].map((item) => (
            <li key={item} className="flex items-start gap-2">
              <ShieldCheck
                className="mt-1 h-3.5 w-3.5 shrink-0 text-emerald-600"
                aria-hidden="true"
              />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </Section>

      <Section id="rights" index={10} title="Your rights">
        <p>
          Under the Data Privacy Act of 2012 you have the right to:
        </p>

        <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          {RIGHTS.map((right) => (
            <li key={right} className="flex items-start gap-2">
              <CheckCircle2
                className="mt-1 h-3.5 w-3.5 shrink-0 text-[#000098]"
                aria-hidden="true"
              />
              <span>{right}</span>
            </li>
          ))}
        </ul>

        <p className="flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs leading-5 text-slate-600">
          <UserX className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
          <span>
            Requests that remove a verified log will also remove the points it
            contributed to your rank and section. The school will tell you the
            effect before acting when that is the case.
          </span>
        </p>
      </Section>

      <Section id="contact" index={11} title="Contact and changes">
        <p>
          Write to the school’s Data Protection Officer for access, correction,
          erasure, or any privacy concern. Requests are acknowledged and acted on
          within the period required under RA 10173 and its IRR.
        </p>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <a
            href={`mailto:${ORG.dpoEmail}`}
            className="group flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-3 transition-colors hover:border-[#000098]/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#000098] focus-visible:ring-offset-2"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-blue-light text-[#000098]">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            </span>

            <span className="min-w-0">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Data Protection Officer
              </span>
              <span className="mt-0.5 block break-words text-sm font-bold text-slate-900">
                {ORG.dpoName}
              </span>
              <span className="mt-0.5 block break-all text-xs text-[#000098] group-hover:underline">
                {ORG.dpoEmail}
              </span>
            </span>
          </a>

          <a
            href={`mailto:${ORG.coordinatorEmail}`}
            className="group flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-3 transition-colors hover:border-[#000098]/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#000098] focus-visible:ring-offset-2"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-blue-light text-[#000098]">
              <Mail className="h-4 w-4" aria-hidden="true" />
            </span>

            <span className="min-w-0">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                YES-O Coordinator
              </span>
              <span className="mt-0.5 block text-sm font-bold text-slate-900">
                {ORG.school}
              </span>
              <span className="mt-0.5 block break-all text-xs text-[#000098] group-hover:underline">
                {ORG.coordinatorEmail}
              </span>
            </span>
          </a>
        </div>

        <p>
          We update this notice when the platform’s data handling changes. The
          effective date above always reflects the current version, and material
          changes are announced inside the app.
        </p>

        <p className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs leading-5 text-slate-600">
          This notice covers Green Campus Evolution only. It does not replace
          DepEd’s privacy notices or your school’s own data protection policies.
        </p>

        <div className="flex flex-wrap gap-2 pt-1">
          <Link
            href="/help"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#000098] px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-blue-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD700] focus-visible:ring-offset-2"
          >
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            Help center
          </Link>

          <Link
            href="/about"
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-3.5 py-2 text-xs font-bold text-[#000098] transition-colors hover:bg-brand-blue-light focus:outline-none focus-visible:ring-2 focus-visible:ring-[#000098] focus-visible:ring-offset-2"
          >
            About the program
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </Section>

      <p className="px-1 text-center text-[11px] text-slate-500">
        <FileCheck className="mr-1 inline h-3 w-3 align-[-1px]" aria-hidden="true" />
        Last reviewed {ORG.effectiveDate} · {ORG.school}
      </p>
    </div>
  );
}