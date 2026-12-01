# Green Campus Evolution — Complete REST API Reference

> **Auto-generated directly from the live FastAPI application (`app/main.py`).**
> Every path, parameter, request body, and schema below reflects the exact implementation.

## Base URL & Authentication

- **Base URL:** `http://localhost:8000`
- **API Prefix:** `/api/v1`
- **Authentication Modes (Dual-Mode):**
  1. **HttpOnly Cookie Auth (Browser Default):** `POST /api/v1/auth/login` sets `gce_access_token` (15m) and `gce_refresh_token` (7d) cookies automatically.
  2. **Bearer Token Auth (Clients/Scripts):** Pass `Authorization: Bearer <access_token>` in request headers.
- **Error Response Contract:** All errors follow **RFC 7807** (`Content-Type: application/problem+json`).

---

## Endpoint Summary Table

| Module | Method | Path | Summary |
| :--- | :--- | :--- | :--- |
| **System Probes** | `GET` | `/api/v1/health` | Health Probe |
| **System Probes** | `GET` | `/api/v1/ready` | Readiness Probe |
| **Authentication** | `POST` | `/api/v1/auth/login` | Login |
| **Authentication** | `POST` | `/api/v1/auth/refresh` | Refresh Access Token |
| **Authentication** | `POST` | `/api/v1/auth/logout` | Logout |
| **Authentication** | `POST` | `/api/v1/auth/change-password` | Change Password |
| **Authentication** | `GET` | `/api/v1/me` | Get Me |
| **Learner Photo Logger** | `POST` | `/api/v1/logs` | Create Eco Log |
| **Learner Photo Logger** | `GET` | `/api/v1/logs/mine` | List My Logs |
| **Learner Photo Logger** | `GET` | `/api/v1/logs/{log_id}` | Get Log Detail |
| **Learner Photo Logger** | `GET` | `/api/v1/logs/{log_id}/photo` | Get Log Photo Signed Url |
| **Verification Queue** | `GET` | `/api/v1/verification/queue` | Get Verification Queue |
| **Verification Queue** | `POST` | `/api/v1/verification/logs/{log_id}/approve` | Approve Log |
| **Verification Queue** | `POST` | `/api/v1/verification/logs/{log_id}/reject` | Reject Log |
| **Verification Queue** | `POST` | `/api/v1/verification/bulk-approve` | Bulk Approve Logs |
| **Endorsements & Gamification** | `GET` | `/api/v1/sections/me/feed` | Get My Section Feed |
| **Endorsements & Gamification** | `GET` | `/api/v1/endorsements/allowance` | Get My Endorsement Allowance |
| **Endorsements & Gamification** | `POST` | `/api/v1/logs/{log_id}/endorsements` | Endorse Log |
| **Endorsements & Gamification** | `GET` | `/api/v1/profiles/me` | Get My Eco Profile |
| **Endorsements & Gamification** | `GET` | `/api/v1/sections/{section_id}/garden` | Get Section Garden |
| **Endorsements & Gamification** | `GET` | `/api/v1/sections/{section_id}/leaderboard` | Get Section Leaderboard |
| **Endorsements & Gamification** | `GET` | `/api/v1/sections/standings` | Get School Wide Section Standings |
| **Notifications** | `GET` | `/api/v1/notifications` | List Notifications |
| **Notifications** | `POST` | `/api/v1/notifications/{notification_id}/read` | Mark Notification Read |
| **Notifications** | `POST` | `/api/v1/notifications/read-all` | Mark All Notifications Read |
| **Administration & Certificates** | `GET` | `/api/v1/admin/dashboard` | Get Admin Dashboard |
| **Administration & Certificates** | `GET` | `/api/v1/admin/sections` | List Sections |
| **Administration & Certificates** | `POST` | `/api/v1/admin/sections` | Create Section |
| **Administration & Certificates** | `PATCH` | `/api/v1/admin/sections/{section_id}` | Update Section |
| **Administration & Certificates** | `GET` | `/api/v1/admin/users` | List Users |
| **Administration & Certificates** | `POST` | `/api/v1/admin/users` | Create User |
| **Administration & Certificates** | `PATCH` | `/api/v1/admin/users/{user_id}` | Update User |
| **Administration & Certificates** | `POST` | `/api/v1/admin/users/import` | Bulk Import Users Csv |
| **Administration & Certificates** | `GET` | `/api/v1/admin/settings` | Get System Settings |
| **Administration & Certificates** | `PATCH` | `/api/v1/admin/settings` | Update System Settings |
| **Administration & Certificates** | `GET` | `/api/v1/admin/reports/endorsement-patterns` | Get Endorsement Collusion Report |
| **Administration & Certificates** | `GET` | `/api/v1/admin/reports/export` | Export Csv Report |
| **Administration & Certificates** | `GET` | `/api/v1/admin/certificates/preview` | Preview Monthly Certificates |
| **Administration & Certificates** | `GET` | `/api/v1/admin/certificates/ranking` | Preview Monthly Certificates |
| **Administration & Certificates** | `POST` | `/api/v1/admin/certificates/generate` | Generate Monthly Certificates |
| **Administration & Certificates** | `GET` | `/api/v1/admin/certificates` | List Certificates |
| **Administration & Certificates** | `POST` | `/api/v1/admin/certificates` | Generate Monthly Certificates |
| **Administration & Certificates** | `GET` | `/api/v1/admin/certificates/download-zip` | Download Monthly Certificates Zip |
| **Administration & Certificates** | `GET` | `/api/v1/admin/certificates/download` | Download Monthly Certificates Zip |
| **Administration & Certificates** | `GET` | `/api/v1/admin/certificates/{certificate_id}/download` | Download Single Certificate Pdf |
| **Administration & Certificates** | `GET` | `/api/v1/admin/audit-logs` | List Audit Logs |
| **Administration & Certificates** | `GET` | `/api/v1/admin/audit` | List Audit Logs |

---

## Module: Notifications

In-app notifications list, unread badge counts, and read-state updates (SRS Section 4.7).

### `GET /api/v1/notifications`
**List Notifications**

#### Parameters
- `unread_only` (*query*, `boolean`, optional)
- `limit` (*query*, `integer`, optional)
- `offset` (*query*, `integer`, optional)

#### Responses
- **HTTP `200`**: Successful Response
- **HTTP `422`**: Validation Error

---

### `POST /api/v1/notifications/{notification_id}/read`
**Mark Notification Read**

#### Parameters
- `notification_id` (*path*, `integer`, **required**)

#### Responses
- **HTTP `200`**: Successful Response
- **HTTP `422`**: Validation Error

---

### `POST /api/v1/notifications/read-all`
**Mark All Notifications Read**

#### Responses
- **HTTP `200`**: Successful Response

---

## Module: System Probes

### `GET /api/v1/health`
**Health Probe**

#### Responses
- **HTTP `200`**: Successful Response

---

### `GET /api/v1/ready`
**Readiness Probe**

#### Responses
- **HTTP `200`**: Successful Response

---

## Module: Authentication

### `POST /api/v1/auth/login`
**Login**

FR-AUTH-02, FR-AUTH-04, FR-AUTH-05:
Authenticate by username and password, enforce 5-attempt 15-min lockout,
issue 15-min JWT access token (in body + HttpOnly cookie) and 7-day rotating
HttpOnly refresh token cookie.

#### Responses
- **HTTP `200`**: Successful Response

---

### `POST /api/v1/auth/refresh`
**Refresh Access Token**

FR-AUTH-04: Rotate the refresh token and issue a new 15-minute access token.

#### Parameters
- `gce_refresh_token` (*cookie*, `string | null`, optional)

#### Responses
- **HTTP `200`**: Successful Response
- **HTTP `422`**: Validation Error

---

### `POST /api/v1/auth/logout`
**Logout**

FR-AUTH-04: Revoke refresh token on sign-out and clear cookies.

#### Parameters
- `gce_refresh_token` (*cookie*, `string | null`, optional)

#### Responses
- **HTTP `204`**: Successful Response
- **HTTP `422`**: Validation Error

---

### `POST /api/v1/auth/change-password`
**Change Password**

FR-AUTH-03 & FR-AUTH-04:
Validate current password, enforce Argon2id & password policy, clear
`must_change_password`, and revoke all active refresh tokens for this user.

#### Request Body (`application/json`)
  - `current_password` (`string`, **required**)
  - `new_password` (`string`, **required**)

#### Responses
- **HTTP `200`**: Successful Response
- **HTTP `422`**: Validation Error

---

### `GET /api/v1/me`
**Get Me**

Appendix A: GET /api/v1/me - Current user, role, and section scope.

#### Responses
- **HTTP `200`**: Successful Response

---

## Module: Learner Photo Logger

### `POST /api/v1/logs`
**Create Eco Log**

FR-LOG-01 to FR-LOG-11:
Submit an eco-log with a photograph (multipart/form-data).

#### Request Body (`multipart/form-data`)
  - `activity_type` (`ActivityType`, **required**)
  - `activity_date` (`string | null`, optional)
  - `description` (`string | null`, optional)
  - `photo` (`string`, **required**)

#### Responses
- **HTTP `201`**: Successful Response
- **HTTP `422`**: Validation Error

---

### `GET /api/v1/logs/mine`
**List My Logs**

FR-LOG-12 & Appendix A: GET /api/v1/logs/mine with filters and pagination.

#### Parameters
- `status` (*query*, `any | null`, optional)
- `activity_type` (*query*, `any | null`, optional)
- `date_from` (*query*, `string | null`, optional)
- `date_to` (*query*, `string | null`, optional)
- `limit` (*query*, `integer`, optional)
- `offset` (*query*, `integer`, optional)

#### Responses
- **HTTP `200`**: Successful Response
- **HTTP `422`**: Validation Error

---

### `GET /api/v1/logs/{log_id}`
**Get Log Detail**

Appendix A: GET /api/v1/logs/{id} - Log detail within caller's scope.

#### Parameters
- `log_id` (*path*, `integer`, **required**)

#### Responses
- **HTTP `200`**: Successful Response
- **HTTP `422`**: Validation Error

---

### `GET /api/v1/logs/{log_id}/photo`
**Get Log Photo Signed Url**

Appendix A & FR-VER-03: GET /api/v1/logs/{id}/photo
Returns a short-lived, HMAC-signed URL for the photograph within caller's scope.

#### Parameters
- `log_id` (*path*, `integer`, **required**)

#### Responses
- **HTTP `200`**: Successful Response
- **HTTP `422`**: Validation Error

---

## Module: Verification Queue

### `GET /api/v1/verification/queue`
**Get Verification Queue**

#### Parameters
- `section_id` (*query*, `integer | null`, optional)
- `activity_type` (*query*, `any | null`, optional)
- `ai_band` (*query*, `string | null`, optional)
- `date_from` (*query*, `string | null`, optional)
- `date_to` (*query*, `string | null`, optional)
- `status` (*query*, `string`, optional)
- `sort_by` (*query*, `string`, optional)
- `sort_order` (*query*, `string`, optional)
- `limit` (*query*, `integer`, optional)
- `offset` (*query*, `integer`, optional)

#### Responses
- **HTTP `200`**: Successful Response
- **HTTP `422`**: Validation Error

---

### `POST /api/v1/verification/logs/{log_id}/approve`
**Approve Log**

#### Parameters
- `log_id` (*path*, `integer`, **required**)

#### Responses
- **HTTP `200`**: Successful Response
- **HTTP `422`**: Validation Error

---

### `POST /api/v1/verification/logs/{log_id}/reject`
**Reject Log**

#### Parameters
- `log_id` (*path*, `integer`, **required**)

#### Request Body (`application/json`)
  - `reason` (`string`, **required**) — One of the preset rejection reasons (FR-VER-06)
  - `note` (`string | null`, optional)

#### Responses
- **HTTP `200`**: Successful Response
- **HTTP `422`**: Validation Error

---

### `POST /api/v1/verification/bulk-approve`
**Bulk Approve Logs**

#### Request Body (`application/json`)
  - `log_ids` (`array<integer>`, **required**)

#### Responses
- **HTTP `200`**: Successful Response
- **HTTP `422`**: Validation Error

---

## Module: Endorsements & Gamification

### `GET /api/v1/sections/me/feed`
**Get My Section Feed**

#### Parameters
- `limit` (*query*, `integer`, optional)
- `offset` (*query*, `integer`, optional)

#### Responses
- **HTTP `200`**: Successful Response
- **HTTP `422`**: Validation Error

---

### `GET /api/v1/endorsements/allowance`
**Get My Endorsement Allowance**

#### Responses
- **HTTP `200`**: Successful Response

---

### `POST /api/v1/logs/{log_id}/endorsements`
**Endorse Log**

#### Parameters
- `log_id` (*path*, `integer`, **required**)

#### Responses
- **HTTP `201`**: Successful Response
- **HTTP `422`**: Validation Error

---

### `GET /api/v1/profiles/me`
**Get My Eco Profile**

#### Responses
- **HTTP `200`**: Successful Response

---

### `GET /api/v1/sections/{section_id}/garden`
**Get Section Garden**

#### Parameters
- `section_id` (*path*, `integer`, **required**)

#### Responses
- **HTTP `200`**: Successful Response
- **HTTP `422`**: Validation Error

---

### `GET /api/v1/sections/{section_id}/leaderboard`
**Get Section Leaderboard**

#### Parameters
- `section_id` (*path*, `integer`, **required**)

#### Responses
- **HTTP `200`**: Successful Response
- **HTTP `422`**: Validation Error

---

### `GET /api/v1/sections/standings`
**Get School Wide Section Standings**

#### Responses
- **HTTP `200`**: Successful Response

---

## Module: Administration & Certificates

### `GET /api/v1/admin/dashboard`
**Get Admin Dashboard**

Returns school-wide totals/KPIs, AI accuracy/override rates, and activity breakdown.

#### Responses
- **HTTP `200`**: Successful Response

---

### `GET /api/v1/admin/sections`
**List Sections**

#### Parameters
- `include_inactive` (*query*, `boolean`, optional)

#### Responses
- **HTTP `200`**: Successful Response
- **HTTP `422`**: Validation Error

---

### `POST /api/v1/admin/sections`
**Create Section**

#### Request Body (`application/json`)
  - `section_name` (`string`, **required**)
  - `grade_level` (`integer`, **required**)
  - `school_year` (`string`, **required**)

#### Responses
- **HTTP `201`**: Successful Response
- **HTTP `422`**: Validation Error

---

### `PATCH /api/v1/admin/sections/{section_id}`
**Update Section**

#### Parameters
- `section_id` (*path*, `integer`, **required**)

#### Request Body (`application/json`)
  - `section_name` (`string | null`, optional)
  - `grade_level` (`integer | null`, optional)
  - `school_year` (`string | null`, optional)
  - `is_active` (`boolean | null`, optional)

#### Responses
- **HTTP `200`**: Successful Response
- **HTTP `422`**: Validation Error

---

### `GET /api/v1/admin/users`
**List Users**

#### Parameters
- `role` (*query*, `string | null`, optional)
- `section_id` (*query*, `integer | null`, optional)
- `q` (*query*, `string | null`, optional)
- `search` (*query*, `string | null`, optional)

#### Responses
- **HTTP `200`**: Successful Response
- **HTTP `422`**: Validation Error

---

### `POST /api/v1/admin/users`
**Create User**

#### Request Body (`application/json`)
  - `username` (`string`, **required**)
  - `full_name` (`string`, **required**)
  - `role` (`string`, **required**)
  - `temp_password` (`string | null`, optional)
  - `temporary_password` (`string | null`, optional)
  - `section_id` (`integer | null`, optional)
  - `assigned_section_ids` (`array | null`, optional)

#### Responses
- **HTTP `201`**: Successful Response
- **HTTP `422`**: Validation Error

---

### `PATCH /api/v1/admin/users/{user_id}`
**Update User**

#### Parameters
- `user_id` (*path*, `integer`, **required**)

#### Request Body (`application/json`)
  - `full_name` (`string | null`, optional)
  - `role` (`string | null`, optional)
  - `section_id` (`integer | null`, optional)
  - `assigned_section_ids` (`array | null`, optional)
  - `is_active` (`boolean | null`, optional)
  - `reset_password` (`string | null`, optional)

#### Responses
- **HTTP `200`**: Successful Response
- **HTTP `422`**: Validation Error

---

### `POST /api/v1/admin/users/import`
**Bulk Import Users Csv**

SRS FR-ADM-04 Atomic CSV User Import:
  - Expected columns: username, full_name, role, section_name, temporary_password (or temp_password)
    (optional column: officer_sections - semicolon-separated section names)
  - Validates ALL rows first; if ANY row fails validation, rolls back the entire
    batch and returns HTTP 422 with a row-level error list (zero partial imports).

#### Request Body (`multipart/form-data`)
  - `file` (`string`, **required**)

#### Responses
- **HTTP `201`**: Successful Response
- **HTTP `422`**: Validation Error

---

### `GET /api/v1/admin/settings`
**Get System Settings**

#### Responses
- **HTTP `200`**: Successful Response

---

### `PATCH /api/v1/admin/settings`
**Update System Settings**

#### Request Body (`application/json`)
  - `settings` (`object`, **required**)

#### Responses
- **HTTP `200`**: Successful Response
- **HTTP `422`**: Validation Error

---

### `GET /api/v1/admin/reports/endorsement-patterns`
**Get Endorsement Collusion Report**

SRS FR-END-08: Flags endorser->recipient pairs where the percentage of an
endorser's endorsements going to a single recipient meets or exceeds threshold_pct.

#### Parameters
- `month` (*query*, `string | null`, optional)
- `threshold_pct` (*query*, `number`, optional)
- `min_count` (*query*, `integer`, optional)

#### Responses
- **HTTP `200`**: Successful Response
- **HTTP `422`**: Validation Error

---

### `GET /api/v1/admin/reports/export`
**Export Csv Report**

SRS FR-ADM-06: Exports school eco-logs or section/learner leaderboards as a CSV file.

#### Parameters
- `report_type` (*query*, `string`, optional)

#### Responses
- **HTTP `200`**: Successful Response
- **HTTP `422`**: Validation Error

---

### `GET /api/v1/admin/certificates/preview`
**Preview Monthly Certificates**

#### Parameters
- `month` (*query*, `string`, **required**)
- `ranking_basis` (*query*, `string`, optional)
- `top_n` (*query*, `integer | null`, optional)

#### Responses
- **HTTP `200`**: Successful Response
- **HTTP `422`**: Validation Error

---

### `GET /api/v1/admin/certificates/ranking`
**Preview Monthly Certificates**

#### Parameters
- `month` (*query*, `string`, **required**)
- `ranking_basis` (*query*, `string`, optional)
- `top_n` (*query*, `integer | null`, optional)

#### Responses
- **HTTP `200`**: Successful Response
- **HTTP `422`**: Validation Error

---

### `POST /api/v1/admin/certificates/generate`
**Generate Monthly Certificates**

SRS FR-CERT-04..10 & Section 5.7:
  - Computes top N sections for the given Manila month (excluding 0-point sections).
  - Idempotent when reissue=False: returns existing latest certificate for (section_id, period_month)
    without duplicating rows.
  - When reissue=True: increments revision (R1 -> R2, etc.) and generates a new PDF.

#### Request Body (`application/json`)
  - `month` (`string`, **required**) — YYYY-MM in Asia/Manila
  - `ranking_basis` (`string`, optional (default: `TOTAL_POINTS`)) — TOTAL_POINTS or PER_LEARNER
  - `top_n` (`integer | null`, optional)
  - `reissue` (`boolean`, optional (default: `False`)) — When True, increments revision and regenerates PDF

#### Responses
- **HTTP `201`**: Successful Response
- **HTTP `422`**: Validation Error

---

### `GET /api/v1/admin/certificates`
**List Certificates**

#### Parameters
- `month` (*query*, `string | null`, optional)

#### Responses
- **HTTP `200`**: Successful Response
- **HTTP `422`**: Validation Error

---

### `POST /api/v1/admin/certificates`
**Generate Monthly Certificates**

SRS FR-CERT-04..10 & Section 5.7:
  - Computes top N sections for the given Manila month (excluding 0-point sections).
  - Idempotent when reissue=False: returns existing latest certificate for (section_id, period_month)
    without duplicating rows.
  - When reissue=True: increments revision (R1 -> R2, etc.) and generates a new PDF.

#### Request Body (`application/json`)
  - `month` (`string`, **required**) — YYYY-MM in Asia/Manila
  - `ranking_basis` (`string`, optional (default: `TOTAL_POINTS`)) — TOTAL_POINTS or PER_LEARNER
  - `top_n` (`integer | null`, optional)
  - `reissue` (`boolean`, optional (default: `False`)) — When True, increments revision and regenerates PDF

#### Responses
- **HTTP `201`**: Successful Response
- **HTTP `422`**: Validation Error

---

### `GET /api/v1/admin/certificates/download-zip`
**Download Monthly Certificates Zip**

SRS FR-CERT-08 / FR-CERT-09: Downloads a ZIP archive containing the latest revision PDF
certificate for each top-ranked section in the specified month.

#### Parameters
- `month` (*query*, `string`, **required**)

#### Responses
- **HTTP `200`**: Successful Response
- **HTTP `422`**: Validation Error

---

### `GET /api/v1/admin/certificates/download`
**Download Monthly Certificates Zip**

SRS FR-CERT-08 / FR-CERT-09: Downloads a ZIP archive containing the latest revision PDF
certificate for each top-ranked section in the specified month.

#### Parameters
- `month` (*query*, `string`, **required**)

#### Responses
- **HTTP `200`**: Successful Response
- **HTTP `422`**: Validation Error

---

### `GET /api/v1/admin/certificates/{certificate_id}/download`
**Download Single Certificate Pdf**

#### Parameters
- `certificate_id` (*path*, `integer`, **required**)

#### Responses
- **HTTP `200`**: Successful Response
- **HTTP `422`**: Validation Error

---

### `GET /api/v1/admin/audit-logs`
**List Audit Logs**

#### Parameters
- `action` (*query*, `string | null`, optional)
- `actor_id` (*query*, `integer | null`, optional)
- `limit` (*query*, `integer`, optional)

#### Responses
- **HTTP `200`**: Successful Response
- **HTTP `422`**: Validation Error

---

### `GET /api/v1/admin/audit`
**List Audit Logs**

#### Parameters
- `action` (*query*, `string | null`, optional)
- `actor_id` (*query*, `integer | null`, optional)
- `limit` (*query*, `integer`, optional)

#### Responses
- **HTTP `200`**: Successful Response
- **HTTP `422`**: Validation Error

---
