# Database Schema

Sentinel AI uses MySQL 8 in production and SQLite for local development and tests. All migrations are portable across both engines; JSON columns are stored as native JSON in MySQL and text in SQLite.

## Conventions

- Primary keys are unsigned `bigint` auto-increment unless noted.
- Foreign keys cascade on delete for tenant-owned data; optional references use `nullOnDelete`.
- Timestamps are stored in UTC.
- Money uses `decimal(10,2)`; scores use `decimal(5,2)`.
- Soft deletes are used for `users`, `websites`, and `vulnerabilities`.
- Secrets (2FA secrets, recovery codes) are stored encrypted by the `User` model casts.

## Entity relationships

```
roles ──< role_user >── users ──< subscriptions >── subscription_plans
                         │
                         ├──< websites ──< website_verifications
                         │        │
                         │        ├──< scans ──< scan_modules
                         │        │      │
                         │        │      ├──< scan_findings
                         │        │      ├──< security_scores
                         │        │      ├──< reports
                         │        │      └──< ai_analysis_records
                         │        │
                         │        ├──< vulnerabilities ──< vulnerability_references
                         │        │        └──< scan_findings
                         │        │
                         │        └──< website_user >── users
                         │
                         ├──< team_members (owner_id/user_id)
                         ├──< scheduled_scans ──> scans
                         ├──< usage_records
                         ├──< notifications (notifiable morph)
                         └──< audit_logs
```

## Identity and access

### `users`

Core account table.

| Column | Type | Notes |
| --- | --- | --- |
| `id` | bigint PK | |
| `name` | string | |
| `email` | string unique | Login identifier |
| `password` | string | Hashed |
| `status` | string(20) | `active`, `suspended` |
| `two_factor_secret` | text encrypted | TOTP secret |
| `two_factor_recovery_codes` | text encrypted | JSON array |
| `two_factor_confirmed_at` | timestamp | Null when not enabled |
| `email_verified_at` | timestamp | Standard Laravel field |
| `last_login_at` | timestamp | Updated on login |
| `timezone` | string(64) | Default `UTC` |
| `job_title`, `phone`, `avatar_url` | nullable | Profile |
| `notification_preferences` | json | Per-event booleans |
| `created_at`, `updated_at`, `deleted_at` | timestamps | Soft deletes |

### `roles`, `permissions`, `role_user`, `permission_role`

Role slugs: `super_admin`, `security_analyst`, `customer`. Pivot tables are unique per pair.

### `personal_access_tokens`

Sanctum tokens. Deleting a user or suspending an account revokes tokens.

## Subscriptions and usage

### `subscription_plans`

| Column | Notes |
| --- | --- |
| `name`, `slug` (unique), `description` | Display metadata |
| `price_monthly`, `price_yearly`, `currency` | Pricing |
| `limits` | JSON: `max_websites`, `max_scans_per_month`, `max_scheduled_scans`, `max_team_members`, `max_concurrent_scans`, `modules[]` |
| `features` | JSON booleans: `ai_remediation`, `pdf_reports`, `scheduled_scans`, `advanced_analytics`, `client_reports`, `priority_support`, `api_access`, `custom_integrations` |
| `is_active`, `is_public`, `sort_order` | Visibility/ordering |

`-1` limits mean unlimited. A missing active subscription falls back to the Free plan.

### `subscriptions`

`user_id`, `plan_id`, `status` (`active`, `trialing`, `canceled`, `expired`), `starts_at`, `ends_at`, `trial_ends_at`, `canceled_at`, `payment_provider`, `provider_subscription_id`, `meta`. Indexed by `(user_id, status)`.

Changing plans cancels the previous active subscription and creates a new one. Cancellation is immediate in this implementation.

### `usage_records`

`user_id`, `feature` (`scans`), `period` (`YYYY-MM`), `count`, `meta`. Unique on `(user_id, feature, period)`. Used to enforce monthly scan quotas.

## Websites and ownership

### `websites`

| Column | Notes |
| --- | --- |
| `user_id` | Owner (cascade delete) |
| `name`, `domain`, `url` | Domain indexed |
| `description` | Nullable |
| `verification_token` | Unique 64-char token |
| `verification_method` | `dns`, `http_file`, `meta_tag` |
| `verified_at` | Null until verified |
| `authorization_confirmed_at` | Explicit authorization timestamp |
| `authorized_by`, `authorized_at` | Authorization audit |
| `last_scan_at` | Updated after scans |
| `current_score`, `grade` | Latest posture |
| `status` | `pending_verification`, `active`, `paused`, `archived` |
| `meta` | JSON |
| `deleted_at` | Soft delete |

Indexes: `domain`, `(user_id, status)`.

### `website_verifications`

One row per verification attempt: `website_id`, `method`, `status`, `token`, `details` (JSON), `checked_at`.

### `website_user`

Explicit analyst assignments: unique `(website_id, user_id)` with `role` (`analyst` default).

### `team_members`

Workspace sharing: `owner_id`, `user_id`, `role` (`admin`, `member`, `viewer`), `status`, invitation metadata. Unique `(owner_id, user_id)`. Team members inherit access to the owner's websites.

## Scans and findings

### `scans`

| Column | Notes |
| --- | --- |
| `user_id`, `website_id` | Tenant scope |
| `status` | `queued`, `running`, `completed`, `failed`, `cancelled` |
| `progress` | 0–100 |
| `current_module` | Active module key |
| `modules` | JSON array of requested modules |
| `started_at`, `finished_at`, `duration_ms` | Timing |
| `overall_score`, `previous_score`, `grade` | Posture |
| `category_scores` | JSON map |
| `severity_counts` | JSON map |
| `requests_made` | Scanner HTTP request count |
| `error` | Failure reason |
| `triggered_by` | `manual` or `scheduled` |
| `authorized_at` | Authorization captured at scan time |
| `meta` | JSON scanner metadata |

Indexes: `(website_id, status)`, `(user_id, created_at)`.

### `scan_modules`

One row per module per scan: `module`, `name`, `category`, `status`, `score`, `summary`, `error`, timing. Unique `(scan_id, module)`.

### `scan_findings`

Immutable finding snapshot for a scan: `scan_id`, optional `scan_module_id` and `vulnerability_id`, `fingerprint`, title/category/module/severity, confidence, description, impact, evidence JSON, affected URL, remediation, references JSON, CVE/CVSS/package/version fields. Indexed by `(scan_id, severity)` and `vulnerability_id`.

### `vulnerabilities`

Deduplicated lifecycle record per website. Unique `(website_id, fingerprint)`.

| Column | Notes |
| --- | --- |
| `fingerprint` | Stable hash of the finding identity |
| `source` | `scan` or manual |
| `severity` | `critical`, `high`, `medium`, `low`, `info` |
| `status` | `open`, `under_review`, `in_progress`, `fixed`, `accepted_risk`, `false_positive` |
| `first_detected_at`, `last_detected_at`, `resolved_at` | Lifecycle |
| `assigned_to`, `created_by` | Optional users |
| `notes` | Analyst notes |
| `deleted_at` | Soft delete |

Indexes: `(website_id, severity, status)`, `cve_id`.

### `vulnerability_references`

Optional labeled links per vulnerability.

## Scoring and reports

### `security_scores`

Time-series snapshot per website: `website_id`, optional `scan_id`, `overall_score`, `grade`, `category_scores`, `severity_counts`, `created_at`. Indexed by `(website_id, created_at)`.

### `reports`

`user_id`, `website_id`, `scan_id`, `type` (`pdf`, `csv`), `status` (`pending`, `processing`, `completed`, `failed`), `file_path`, `file_size`, `generated_at`, `error`, `meta`. Files live on the `local` disk at `reports/{userId}/{scanId}/{uuid}.{ext}`.

## Automation and platform

### `scheduled_scans`

`user_id`, `website_id`, `frequency` (`daily`, `weekly`, `monthly`), `next_run_at` (indexed), `last_run_at`, `is_active`, `modules` JSON, `timezone`, `last_scan_id`. Indexed `(is_active, next_run_at)`. The scheduler command `scheduled-scans:run` queues due scans every five minutes.

### `notifications`

Laravel database notifications: UUID PK, `type`, morph `notifiable`, `data` text/JSON, `read_at`, timestamps. Synchronous delivery; mail respects user preferences.

### `audit_logs`

`user_id` nullable, `action`, `entity_type`, `entity_id`, `description`, `ip_address`, `user_agent`, `metadata` JSON, `created_at`. Indexed by `(user_id, created_at)` and `(action, created_at)`.

### `system_settings`

Key/value settings with `type` (`string`, `integer`, `boolean`, `json`), `group`, `description`, `is_public`. Cached forever and invalidated on update. Seeded keys include platform name, support email, registration/maintenance flags, scanner modules, scan limits/timeouts, and AI provider/model.

### `ai_analysis_records`

`user_id`, `website_id`, `scan_id`, `vulnerability_id`, `type` (`scan_summary`, `remediation_plan`, `vulnerability_explanation`), `provider`, `model`, `input` JSON, `output` JSON, `status`, `error`. Indexed `(scan_id, type)`.

## Jobs, cache, and sessions

- `jobs`, `job_batches`, `failed_jobs` — queue infrastructure.
- `cache`, `cache_locks` — database cache driver (local).
- `sessions` — database sessions (local).
- `password_reset_tokens` — password reset flow.

## Retention and maintenance

- Deleting a website cascades scans, findings, reports, schedules, and vulnerabilities.
- Deleting a user cascades owned websites/subscriptions; team memberships cascade.
- Audit logs are retained for compliance and should be archived per policy.
- Reports can be deleted individually; remove orphaned files if rows are pruned directly.
- Back up the database and `backend/storage/app` together to preserve generated reports.

## Indexing notes

Indexes target the main access paths: tenant website lists, scan status polling, severity dashboards, vulnerability lifecycle filters, scheduled scan due lookups, and audit log search. Avoid adding redundant indexes when extending the schema; verify with `EXPLAIN` on production-sized data.
