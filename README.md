<div align="center">

<img src="apps/web/public/images/logo.png" alt="Green Campus Evolution logo" width="120" />

# Green Campus Evolution

**An open-source, gamified, photo-verified eco-tracking platform for schools.**

Learners log eco-activities with photos, officers verify them, sections grow a shared virtual garden, and administrators issue monthly certificates, all backed by a database that enforces the rules itself.

[![CI](https://github.com/jvecinadev/green-campus-evolution/actions/workflows/ci.yml/badge.svg)](https://github.com/jvecinadev/green-campus-evolution/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
![Status](https://img.shields.io/badge/status-open%20source%20edition-2ea44f)
![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.110-009688?logo=fastapi&logoColor=white)
![Python](https://img.shields.io/badge/Python-3.11-3776AB?logo=python&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)

[Overview](#overview) · [Features](#features) · [How It Works](#how-it-works) · [Architecture](#architecture) · [Quick Start](#quick-start) · [Configuration](#configuration) · [API](#api-reference) · [Testing](#testing) · [Security](#security) · [Contributing](#contributing)

</div>

---

## Table of Contents

- [Overview](#overview)
- [Open-Source Edition Notice](#open-source-edition-notice)
- [Features](#features)
- [How It Works](#how-it-works)
- [Gamification Rules](#gamification-rules)
- [Architecture](#architecture)
- [Database Design](#database-design)
- [Tech Stack](#tech-stack)
- [Repository Structure](#repository-structure)
- [Quick Start](#quick-start)
- [Configuration](#configuration)
- [Bulk User Import (CSV)](#bulk-user-import-csv)
- [AI Pre-Screening](#ai-pre-screening)
- [API Reference](#api-reference)
- [Testing](#testing)
- [Continuous Integration](#continuous-integration)
- [Security](#security)
- [Deployment Checklist](#deployment-checklist)
- [Troubleshooting](#troubleshooting)
- [Roadmap](#roadmap)
- [Contributing](#contributing)
- [License](#license)

## Overview

Environmental programs in schools depend on participation, but tracking *who* took part and *how much each class contributed* often lives on paper checklists that are easy to lose, hard to audit, and impossible to rank fairly at the end of the month.

**Green Campus Evolution** replaces those checklists with a transparent, auditable workflow:

1. A **learner** submits a photo of an eco-activity.
2. An optional **AI pre-screen** gives the reviewer an advisory confidence score.
3. A section **officer** approves or rejects the submission.
4. Verified logs award points, raise the learner's **rank**, and grow the section's **virtual garden**.
5. Classmates **endorse** good work, and **administrators** generate monthly **PDF certificates** for top performers.

Business rules (points, ranks, garden stages, endorsement limits, immutability) are enforced in PostgreSQL through **PL/pgSQL triggers**, so they hold no matter which client talks to the database.

## Open-Source Edition Notice

This repository is the **open-source edition** of the project. It is a general-purpose, school-agnostic codebase:

- It contains **no real student, staff, or organizational data**. All accounts, names, and activity records created by the demo seeder are fictional.
- School names, contact details, and policy text in the UI are **placeholders** that adopters are expected to replace with their own (see [Customizing for Your School](#customizing-for-your-school)).
- It is **not an official product** of, and is not endorsed by, any government agency or educational institution.

## Features

### Learners
- **Photo logger** for four activity types with automatic point values.
- **Personal dashboard** showing points, rank progress, and submission history.
- **Section feed and endorsements** to recognize classmates' verified work.
- **Virtual garden** that visually evolves as the whole section earns points.
- **In-app notifications** for approvals, rejections, rank-ups, and garden growth.

### Officers
- **Verification queue** scoped to the sections the officer is assigned to.
- **AI confidence badges** (High / Medium / Low / Unavailable) to help prioritize review.
- **Approve, reject (with a reason), or bulk-approve** submissions.

### Administrators
- **Dashboard** with school-wide metrics and section standings.
- **User and section management**, including **atomic bulk CSV import** of accounts.
- **Configurable system settings** (daily limits, backdating window, AI thresholds, certificate count) with no redeploy needed.
- **Endorsement-pattern report** to surface possible collusion between learners.
- **CSV report export** and an **immutable audit log**.
- **Monthly certificates**: preview rankings, generate PDFs, and download one file or a ZIP.

### Platform
- **Secure authentication** with Argon2id hashing, short-lived JWTs, rotating refresh tokens, HttpOnly cookies, and account lockout.
- **Forced password change** on first login for provisioned accounts.
- **Private photo storage** served only through short-lived signed URLs.
- **Photo hygiene:** EXIF stripping, downscaling, content-type validation by file signature, and duplicate-photo detection via SHA-256.
- **Standards-based errors** using RFC 7807 `application/problem+json`.
- **Health and readiness probes** for container orchestration.
- **Role-based access control** enforced in both the API and the UI.
- Built-in **Help**, **About**, and **Privacy Notice** pages.

## How It Works

```mermaid
sequenceDiagram
    autonumber
    actor L as Learner
    participant API as FastAPI
    participant AI as AI Pre-screen
    participant DB as PostgreSQL
    actor O as Officer

    L->>API: Submit photo + activity type
    API->>API: Validate, strip EXIF, downscale, hash (SHA-256)
    API->>DB: Insert log (trigger sets PENDING + points)
    API-->>AI: Evaluate photo (advisory)
    AI-->>API: Confidence + labels
    O->>API: Open verification queue
    O->>API: Approve or reject
    API->>DB: Update status
    DB->>DB: Trigger awards points, updates rank and garden stage
    DB-->>L: Notification (approved / rank-up / garden growth)
```

## Gamification Rules

| Activity | Points |
| :-- | :--: |
| Waste Segregation | 5 |
| Creative Recycling | 10 |
| Campus / Home Gardening | 15 |
| Community Clean-Up | 20 |

**Learner ranks** (based on verified points)

| Rank | Threshold |
| :-- | :--: |
| Eco Seed | 0+ |
| Green Sprout | 50+ |
| Forest Guardian | 150+ |

**Section garden stages** (based on total section points)

| Stage | Threshold |
| :-- | :--: |
| Barren Plot | 0+ |
| Seedling Bed | 500+ |
| Blooming Garden | 1,500+ |
| Eco Sanctuary | 3,000+ |

**Endorsements** are worth **+1 point** each and limited to **5 per learner per day**. Only **verified** logs from the endorser's **own section** can be endorsed, and never one's own.

**Other rules**
- Points are awarded **only after human verification**. Pending logs never count.
- Once a log is verified or rejected, it is **final** and cannot be modified or deleted.
- A learner cannot reuse the same photo on a non-rejected log (duplicate detection).
- Dates are evaluated in the **Asia/Manila** time zone. Daily limits, the backdating window, and AI bands are admin-configurable.

## Architecture

```mermaid
flowchart LR
    subgraph Client
        W["Next.js 16 Web App<br/>React 19 · Tailwind CSS 4"]
    end

    subgraph Server
        A["FastAPI Service<br/>SQLAlchemy 2 · Pydantic v2"]
        S[("Private photo and<br/>certificate storage")]
        AI["AI pre-screening<br/>stub / Gemini / Groq"]
    end

    subgraph Data
        P[("PostgreSQL 16<br/>schema + PL/pgSQL triggers")]
    end

    W -- "REST /api/v1<br/>HttpOnly cookies or Bearer" --> A
    A --> P
    A --> S
    A -. "advisory only" .-> AI
```

**Key design decisions**

- **Rules live in the database.** Triggers compute points, resolve ranks and garden stages, validate endorsements, and make verified logs, endorsements, and audit entries tamper-resistant.
- **AI is advisory only.** It never changes a log's status. A human officer always makes the final decision. With no provider configured, logs are simply marked *unavailable* and routed to human review.
- **Dual-mode authentication.** Browsers use HttpOnly cookies; scripts and tools may use `Authorization: Bearer`.
- **Idempotent seeding.** Infrastructure data (sections, settings) is separate from demo data (accounts, logs).

## Database Design

**Core tables:** `users`, `section_gardens`, `officer_sections`, `eco_profiles`, `eco_logs`, `endorsements`, `notifications`, `certificates`, `audit_logs`, `refresh_tokens`, `system_settings`.

**Enumerations:** `user_role` (LEARNER, OFFICER, ADMIN), `activity_type`, `log_status` (PENDING, VERIFIED, REJECTED), `eco_rank_t`, `garden_stage_t`.

**Trigger-enforced behavior** (defined in `database/schema.sql`; `database/triggers.sql` is a readable reference copy)

| Concern | Enforcement |
| :-- | :-- |
| Point value per activity | Set automatically on insert; cannot be supplied by the client |
| New log state | Always starts as `PENDING`, unreviewed |
| Verification | Awards points and updates learner rank and section garden |
| Finalized logs | Status can no longer change; core columns are immutable |
| Log deletion | Forbidden |
| Endorsements | Active learner, same section, verified log, not self, daily limit; immutable once created |
| Audit log | Append-only |
| Notifications | Created automatically on rank change and garden-stage change |

Custom SQLSTATE codes (`UE403`, `UE422`, `UE429`) are mapped to RFC 7807 responses by the API.

## Tech Stack

| Layer | Technologies |
| :-- | :-- |
| **Frontend** | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, React Hook Form, Zod, Recharts, Sonner, Lucide |
| **Backend** | FastAPI, Uvicorn, SQLAlchemy 2, Pydantic v2, Alembic, PyJWT, Passlib (Argon2id), Pillow, ReportLab |
| **Database** | PostgreSQL 16 with PL/pgSQL triggers and functions |
| **Infrastructure** | Docker, Docker Compose, GitHub Actions, Dependabot |
| **Testing** | Pytest, HTTPX, real-PostgreSQL integration tests |

## Repository Structure

```text
green-campus-evolution/
├── apps/
│   ├── api/                  # FastAPI backend
│   │   ├── app/
│   │   │   ├── api/v1/       # Routers: auth, logs, verify, gamification, notifications, admin
│   │   │   ├── core/         # Config, database, security, exception handlers
│   │   │   ├── models/       # SQLAlchemy models
│   │   │   ├── schemas/      # Pydantic schemas
│   │   │   └── services/     # AI, PDF, audit, and storage services
│   │   ├── tests/            # Pytest suite
│   │   ├── seed_demo.py      # Idempotent demo data seeder (fictional data)
│   │   └── generate_docs.py  # API reference generator
│   └── web/                  # Next.js frontend
│       ├── app/              # Routes: auth, learner, officer, admin, profile, help, about, privacy
│       ├── components/       # Layout, admin, and garden components
│       ├── context/          # Auth context
│       ├── lib/              # API client and shared constants
│       └── types/            # Shared TypeScript types
├── database/
│   ├── schema.sql            # Tables, enums, constraints, functions, and triggers (source of truth)
│   ├── triggers.sql          # Reference copy of the trigger logic (already part of schema.sql)
│   └── seed.sql              # Sections and default system settings
├── docs/
│   ├── API_REFERENCE.md      # Full REST reference
│   └── openapi.json          # OpenAPI specification
├── infrastructure/
│   ├── docker-compose.yml    # PostgreSQL + API stack
│   └── Dockerfile.api        # API container image
└── .github/                  # CI workflow and Dependabot configuration
```

## Quick Start

### Prerequisites

- [Docker](https://docs.docker.com/get-docker/) with Docker Compose
- [Node.js](https://nodejs.org/) 20.9 or newer, and npm
- *(Optional, to run the API without Docker)* Python 3.11+

### 1. Clone the repository

```bash
git clone https://github.com/jvecinadev/green-campus-evolution.git
cd green-campus-evolution
```

### 2. Configure the API environment

Docker Compose reads `apps/api/.env`, which is git-ignored. Create it:

```bash
cat > apps/api/.env <<'EOF'
JWT_SECRET_KEY=replace-with-a-long-random-string
AI_PROVIDER=stub
EOF
```

Generate a strong secret with `openssl rand -hex 32`. See [Configuration](#configuration) for all options.

### 3. Start the database and API

```bash
cd infrastructure
docker compose up -d --build
```

On first run, PostgreSQL automatically loads `schema.sql` (tables, functions, and triggers) and then `seed.sql` (sections and default settings).

| Service | URL |
| :-- | :-- |
| API | http://localhost:8000 |
| Interactive API docs (Swagger UI) | http://localhost:8000/docs |
| PostgreSQL (host port) | `localhost:5434` |

### 4. Load demo data (optional)

```bash
docker exec -it green_campus_api python seed_demo.py
```

This creates fictional sections, accounts, and about 50 sample eco-logs spread over the last four weeks in verified, pending, and rejected states. It is safe to re-run. The script prints the demo usernames and passwords when it finishes; they are defined in `apps/api/seed_demo.py` and are **for local development only**.

### 5. Start the web app

```bash
cd ../apps/web
npm install
npm run dev
```

Open **http://localhost:3000** and sign in with one of the demo accounts.

### Running the API without Docker

```bash
# Start only the database
cd infrastructure && docker compose up -d db && cd ..

# Run the API
cd apps/api
python -m venv venv
source venv/bin/activate          # Windows: venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

The default `DATABASE_URL` already points to `localhost:5434`, matching the Compose port mapping.

### Starting from a clean slate

```bash
cd infrastructure
docker compose down -v            # removes the database volume
docker compose up -d --build      # re-runs schema, triggers and seed
```

## Configuration

### API (`apps/api/.env`)

| Variable | Default | Description |
| :-- | :-- | :-- |
| `DATABASE_URL` | `postgresql://postgres:postgres@localhost:5434/green_campus` | PostgreSQL connection string. Overridden to `db:5432` inside Docker. |
| `JWT_SECRET_KEY` | development placeholder | **Must be changed in production.** |
| `JWT_ALGORITHM` | `HS256` | JWT signing algorithm. |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `15` | Access token lifetime. |
| `REFRESH_TOKEN_EXPIRE_DAYS` | `7` | Refresh token lifetime. |
| `COOKIE_SECURE` | `false` | Set to `true` when serving over HTTPS. |
| `MAX_FAILED_LOGIN_ATTEMPTS` | `5` | Failed attempts before lockout. |
| `LOCKOUT_DURATION_MINUTES` | `15` | Lockout duration. |
| `STORAGE_DIR` | `storage` | Private storage for photos and certificates. |
| `MAX_FILE_SIZE_BYTES` | `5242880` | Maximum photo upload size (5 MiB). |
| `SIGNED_URL_EXPIRE_SECONDS` | `900` | Lifetime of signed photo URLs. |
| `AI_PROVIDER` | `stub` | `stub`, `gemini`, `groq`, or `none`. |
| `AI_API_KEY` | none | Provider API key (Gemini or Groq). |
| `AI_MODEL_ID` | none | Required when the provider is `gemini` or `groq`. |
| `AI_BASE_URL` | none | Optional override for OpenAI-compatible endpoints. |
| `AI_TIMEOUT_SECONDS` | `30` | Per-request provider timeout. |
| `AI_MAX_IMAGE_BYTES` | `4194304` | Maximum image size sent to the AI provider. |

### Web (`apps/web/.env.local`)

| Variable | Default | Description |
| :-- | :-- | :-- |
| `NEXT_PUBLIC_API_URL` | `http://localhost:8000/api/v1` | Base URL of the API. |

### Runtime settings (Admin → Settings)

These can be changed without redeploying:

| Setting | Default | Meaning |
| :-- | :-- | :-- |
| `daily_submission_limit` | 10 | Max logs per learner per day |
| `daily_endorsement_limit` | 5 | Max endorsements per learner per day |
| `backdating_days` | 7 | How far back an activity date may be |
| `certificates_top_n` | 3 | Top performers receiving certificates |
| `ai_prescreening_enabled` | true | Toggle AI pre-screening |
| `ai_bands` | high ≥ 0.75, review ≥ 0.40 | Confidence band thresholds |

### Customizing for Your School

Before using this project in a real deployment, replace the placeholder content with your own:

| What | Where |
| :-- | :-- |
| School name, contact emails, policy text, effective date | `ORG` constant in `apps/web/app/(protected)/privacy/privacy-client.tsx` |
| Logos and background images | `apps/web/public/images/` |
| Branding text on login, navigation, About, and Help pages | `apps/web/app/` and `apps/web/components/layout/` |
| Certificate wording and signature lines | `apps/api/app/services/pdf_service.py` |
| Sections and school year | `database/seed.sql` and the Admin → Sections page |
| Rank thresholds and point values | `database/schema.sql` (and the `database/triggers.sql` reference copy) and `apps/web/lib/constants.ts`; keep them in sync |

Have your organization's legal or data-protection officer review the privacy notice before publishing it.

## Bulk User Import (CSV)

Administrators can create many accounts atomically (all rows succeed, or none are imported) from **Admin → Users → Import**.

Required header:

```csv
username,full_name,role,section_name,temporary_password
```

Notes
- `role` is one of `LEARNER`, `OFFICER`, or `ADMIN`.
- `section_name` must match an existing section.
- `temp_password` is accepted as an alias for `temporary_password`.
- Imported users must change their password on first login.
- Validation errors are reported per row, and no users are created if any row is invalid.

## AI Pre-Screening

The pre-screen evaluates each submitted photo and returns a structured result: whether it looks eco-related, whether it matches the declared activity, a confidence score from 0 to 1, descriptive labels, and any spam indicators.

| Provider | `AI_PROVIDER` | Notes |
| :-- | :-- | :-- |
| Stub | `stub` | Deterministic fake results for development and tests. Default. |
| Google Gemini | `gemini` | Requires `AI_API_KEY` and `AI_MODEL_ID`. |
| Groq (OpenAI-compatible) | `groq` | Requires `AI_API_KEY` and `AI_MODEL_ID`. |
| Disabled | `none` | Logs are marked *unavailable* and go straight to human review. |

Behavior
- Confidence maps to **High**, **Medium**, or **Low** bands using the configurable thresholds.
- Transient provider failures (timeouts, rate limits, 5xx) are retried with backoff; permanent failures mark the result *unavailable*.
- **The AI never approves or rejects a log.** It only informs the officer.
- Photos sent to an external provider leave your infrastructure. Review your provider's data terms and your local privacy requirements before enabling a hosted provider for real learner photos.

## API Reference

The REST API is versioned under `/api/v1`.

| Module | Highlights |
| :-- | :-- |
| **System Probes** | `GET /health`, `GET /ready` |
| **Authentication** | login, refresh, logout, change password, `GET /me` |
| **Learner Photo Logger** | create log, list my logs, log detail, signed photo URL |
| **Verification Queue** | queue, approve, reject, bulk approve |
| **Endorsements & Gamification** | section feed, endorsement allowance, endorse, eco profile, garden, leaderboard, standings |
| **Notifications** | list, mark read, mark all read |
| **Administration & Certificates** | dashboard, users, sections, CSV import, settings, reports, certificates, audit logs |

- Interactive docs: **http://localhost:8000/docs**
- OpenAPI spec: `/api/v1/openapi.json`, with a snapshot in [`docs/openapi.json`](docs/openapi.json)
- Full written reference: [`docs/API_REFERENCE.md`](docs/API_REFERENCE.md)

Authentication example (script or tool using a Bearer token):

```bash
# 1. Log in
curl -s -X POST http://localhost:8000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username": "<username>", "password": "<password>"}'

# 2. Call a protected endpoint with the returned access token
curl -s http://localhost:8000/api/v1/me \
  -H "Authorization: Bearer <access_token>"
```

Errors follow RFC 7807 (`application/problem+json`). To regenerate the written reference after changing endpoints:

```bash
cd apps/api
python generate_docs.py
```

## Testing

Backend tests run against a real PostgreSQL instance so the triggers are exercised end to end. Each test runs inside a rolled-back transaction.

```bash
# 1. Start a database with the schema loaded
cd infrastructure && docker compose up -d db && cd ..

# 2. Run the suite
cd apps/api
pip install -r requirements.txt
pytest
```

The suite covers health probes, trigger rules, login, refresh and logout, account lockout, forced password change, photo validation and duplicate detection, the verification, endorsement, gamification and notification flows, and admin CSV import, reports, and PDF certificates.

Frontend checks:

```bash
cd apps/web
npm run lint
npx tsc --noEmit
npm run build
```

## Continuous Integration

GitHub Actions ([`ci.yml`](.github/workflows/ci.yml)) runs on every push and pull request to `main` and `develop`:

| Job | What it checks |
| :-- | :-- |
| **Backend** | Provisions PostgreSQL 16, loads schema and seed data, lints, runs pytest with coverage |
| **Frontend** | `npm ci`, lint, type-check, production build |
| **Docker** | Builds the API image and smoke-tests the compose stack via `/api/v1/ready` |
| **Security** | Dependency review on pull requests, plus `pip-audit` and `npm audit` |
| **CI Success** | Single status check suitable for branch protection |

Dependabot opens weekly update pull requests for Python, npm, Docker, and GitHub Actions dependencies.

## Security

- Passwords hashed with **Argon2id**.
- **15-minute** access tokens and **7-day rotating** refresh tokens in **HttpOnly** cookies.
- **Account lockout** after 5 failed attempts for 15 minutes.
- Uploads restricted to **JPEG and PNG up to 5 MiB**, verified by file signature, stripped of EXIF metadata, stored privately, and exposed only through **short-lived signed URLs**.
- Strict **CORS** allow-list with credentials.
- **Immutable audit log** and append-only endorsements enforced at the database level.
- Role-based access control for learner, officer, and admin roles.

### Reporting a vulnerability

Please **do not open a public issue** for security problems. Use GitHub's private vulnerability reporting (**Security → Report a vulnerability**) on this repository, and include steps to reproduce. You will receive a response as soon as the maintainers are able.

### Handling real data

If you deploy this for real learners, you are responsible for complying with the privacy and child-protection laws that apply to you. In particular: obtain the required consents, limit access by role, define a retention policy, and secure backups. Never commit database dumps, uploaded photos, or `.env` files to version control.

## Deployment Checklist

Before going live:

- [ ] Set a strong, unique `JWT_SECRET_KEY`.
- [ ] Set `COOKIE_SECURE=true` and serve everything over HTTPS.
- [ ] Change the default PostgreSQL credentials and do not expose the database port publicly.
- [ ] Update the CORS origins in `apps/api/app/main.py` to your real domain.
- [ ] Set `NEXT_PUBLIC_API_URL` to your public API URL.
- [ ] Do **not** run `seed_demo.py`; create real accounts via the admin panel or CSV import.
- [ ] Replace all placeholder branding and policy text ([Customizing for Your School](#customizing-for-your-school)).
- [ ] Persist and back up the PostgreSQL volume and the `storage/` directory.
- [ ] Review AI provider data terms before enabling a hosted provider.
- [ ] Enable branch protection with the **CI Success** check.

## Troubleshooting

| Problem | Likely cause and fix |
| :-- | :-- |
| `docker compose up` fails with an `.env` error | Create `apps/api/.env` (see [Quick Start](#2-configure-the-api-environment)). |
| Port `5434` or `8000` already in use | Stop the conflicting service or change the port mapping in `docker-compose.yml`. |
| Schema changes are not applied | Init scripts only run on an empty volume. Run `docker compose down -v` and start again. Do not load `triggers.sql` on top of `schema.sql`; it is a reference copy and will fail with "already exists". |
| Browser login fails with a CORS or cookie error | Make sure the web app runs on `localhost:3000` (an allowed origin) and `NEXT_PUBLIC_API_URL` points to the API. |
| Photos return 403 or expired links | Signed URLs expire after 15 minutes; reload the page to get a fresh link. |
| Logs show *AI unavailable* | `AI_PROVIDER` is `none` or the provider is not configured correctly. This is expected and safe; officers review manually. |
| Account locked | Wait 15 minutes, or have an admin review the account. |
| `npm run build` fails on Node errors | Use Node.js 20.9 or newer. |

## Roadmap

- [ ] Production deployment guide (reverse proxy, HTTPS, managed PostgreSQL)
- [ ] Frontend automated test suite
- [ ] Alembic migration history for schema changes
- [ ] Multi-school-year rollover tooling
- [ ] Configurable branding without code changes
- [ ] Internationalization (i18n)
- [ ] Additional AI provider adapters

Have an idea? Open a feature request in the issue tracker.

## Contributing

Contributions are welcome and appreciated.

1. Fork the repository and create a branch: `git checkout -b feat/your-feature`
2. Make your changes and add or update tests
3. Make sure `pytest`, `npm run lint`, `npx tsc --noEmit`, and `npm run build` pass
4. Commit using [Conventional Commits](https://www.conventionalcommits.org/), for example `feat: add certificate ZIP download`
5. Open a pull request against `main` and describe what changed and why

Guidelines
- Keep business rules in the database triggers (`database/schema.sql`) and mirror constants in `apps/web/lib/constants.ts` when they change.
- Never include real personal data, credentials, or private photos in issues, pull requests, or test fixtures.
- Be respectful and constructive in all discussions.

## License

This project is released under the [MIT License](LICENSE). You are free to use, copy, modify, and distribute the code, provided the copyright and license notice are kept.

The license covers the **source code only**. Any logos, school names, photographs, or other branding assets that an adopter adds to their own deployment remain the property of their respective owners and are not licensed for reuse.

The software is provided "as is", without warranty of any kind. Anyone deploying it with real learner data is responsible for meeting the privacy and data-protection requirements that apply to them.

## Acknowledgments

Built with [Next.js](https://nextjs.org/), [FastAPI](https://fastapi.tiangolo.com/), [PostgreSQL](https://www.postgresql.org/), [Tailwind CSS](https://tailwindcss.com/), and [ReportLab](https://www.reportlab.com/).

<div align="center">

**Grow your campus, one eco-action at a time. 🌱**

</div>