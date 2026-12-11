# API Reference

Base URL (local): `http://localhost:8000/api/v1`

All requests and responses use JSON except report downloads, which return a binary PDF/CSV file. The API is versioned; breaking changes require a new version prefix.

## Authentication

Authenticated endpoints require a Sanctum bearer token:

```http
Authorization: Bearer <token>
Accept: application/json
```

Tokens are returned by register, login, and the two-factor challenge. Store them securely and send them only over HTTPS in production.

## Response envelope

Success:

```json
{
  "success": true,
  "message": "Human-readable message.",
  "data": {}
}
```

Error:

```json
{
  "success": false,
  "message": "Human-readable message.",
  "error": {
    "code": "validation_failed",
    "details": {
      "email": ["The email field is required."]
    }
  }
}
```

`error.details` is omitted when not applicable.

## Pagination

List endpoints return:

```json
{
  "success": true,
  "message": "…",
  "data": {
    "items": [],
    "meta": {
      "current_page": 1,
      "last_page": 3,
      "per_page": 20,
      "total": 42,
      "from": 1,
      "to": 20
    }
  }
}
```

Query parameters: `page`, `per_page` (bounded by each endpoint).

## Error codes

| HTTP | Code | Meaning |
| --- | --- | --- |
| 401 | `unauthenticated` | Missing/invalid token |
| 403 | `forbidden` | Role/policy check failed |
| 404 | `not_found` | Resource does not exist or is not visible |
| 422 | `validation_failed` | Invalid payload; see `error.details` |
| 422 | `plan_limit_reached` | Subscription limit reached |
| 422 | `email_unverified` | Email verification required |
| 422 | `website_unverified` | Website ownership must be verified |
| 422 | `plan_feature_unavailable` | Feature not included in the plan |
| 429 | `too_many_requests` | Rate limit exceeded; respect `Retry-After` |
| 500 | `server_error` | Unexpected server error |

## Rate limits

| Limiter | Limit |
| --- | --- |
| `api` (all API routes) | 90 requests/minute per user/IP |
| `auth` | 6 requests/minute per IP |
| `scans` | 12 requests/minute per user |
| `ai` | 20 requests/minute per user |
| `verification` | 5 requests/minute per user/IP |

Responses include `X-RateLimit-*` headers; throttled responses include `Retry-After`.

## Public endpoints

| Method | Path | Description |
| --- | --- | --- |
| GET | `/health` | Database/scanner health and timestamp |
| GET | `/plans` | Public subscription plans |

## Internal scanner endpoints

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| POST | `/internal/scanner/callback` | `X-Scanner-Token` | Progress/result callback from the Python scanner |

The callback body:

```json
{
  "scan_id": 123,
  "status": "running",
  "progress": 40,
  "current_module": "headers",
  "message": "Scanning security headers",
  "result": null
}
```

Final callbacks use `status: "completed"` (or `"failed"`) and include the scanner result payload with scores, category scores, modules, findings, severity counts, and metadata.

## Authentication endpoints

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| POST | `/auth/register` | — | Create account (Free plan) |
| POST | `/auth/login` | — | Sign in; may return a 2FA challenge |
| POST | `/auth/two-factor/challenge` | — | Complete a 2FA login |
| POST | `/auth/forgot-password` | — | Send reset link |
| POST | `/auth/reset-password` | — | Reset password with token |
| GET | `/auth/email/verify/{id}/{hash}` | Signed URL | Verify email (browser link) |
| POST | `/auth/logout` | Bearer | Revoke current token |
| GET | `/auth/me` | Bearer | Current user/profile |
| POST | `/auth/email/verification-notification` | Bearer | Resend verification email |
| POST | `/auth/2fa/enable` | Bearer | Start TOTP setup |
| POST | `/auth/2fa/confirm` | Bearer | Confirm TOTP code |
| POST | `/auth/2fa/disable` | Bearer | Disable 2FA (password) |
| POST | `/auth/2fa/recovery-codes` | Bearer | Fetch recovery codes (password) |

### Register

```http
POST /auth/register
Content-Type: application/json

{
  "name": "Ada Lovelace",
  "email": "ada@example.com",
  "password": "Str0ng!Password",
  "password_confirmation": "Str0ng!Password",
  "job_title": "Security Engineer",
  "accept_terms": true,
  "device_name": "web"
}
```

Returns `{ "user": {...}, "token": "...", "token_type": "Bearer" }`. Passwords require at least 10 characters with mixed case, letters, numbers, and symbols.

### Login

```http
POST /auth/login
Content-Type: application/json

{ "email": "customer@sentinel.ai", "password": "Password123!", "device_name": "web" }
```

Normal response: `{ "user": {...}, "token": "...", "token_type": "Bearer" }`.

If 2FA is enabled:

```json
{
  "success": true,
  "message": "Two-factor authentication required.",
  "data": {
    "two_factor_required": true,
    "challenge_token": "eyJ…"
  }
}
```

Complete it with:

```http
POST /auth/two-factor/challenge

{ "challenge_token": "eyJ…", "code": "123456" }
```

Challenge tokens expire after 10 minutes.

## Profile

| Method | Path | Description |
| --- | --- | --- |
| PUT | `/profile` | Update name, job title, phone, timezone, avatar URL, notification preferences |
| PUT | `/profile/password` | Change password; revokes other tokens |
| DELETE | `/profile` | Delete account (requires `password`) |

Notification preference keys: `email_notifications`, `scan_completed`, `critical_vulnerabilities`, `ssl_expiry`, `vulnerability_fixed`.

## Dashboard

| Method | Path | Description |
| --- | --- | --- |
| GET | `/dashboard` | Stats, severity counts, score trend, recent scans, top websites, plan usage |

## Subscription

| Method | Path | Description |
| --- | --- | --- |
| GET | `/subscription` | Current plan, subscription, usage, allowed modules, features |
| POST | `/subscription/change` | Change plan; body `{ "plan_slug": "professional" }` |
| POST | `/subscription/cancel` | Cancel active subscription |

## Websites

All website routes require a verified email. Access is limited to the owner, active team members, assigned analysts, or super admins.

| Method | Path | Description |
| --- | --- | --- |
| GET | `/websites` | List websites (`search`, `status`, `page`, `per_page`) |
| POST | `/websites` | Add website + generate verification instructions |
| GET | `/websites/{id}` | Website detail, verification instructions, recent scans |
| PATCH | `/websites/{id}` | Update name/description |
| DELETE | `/websites/{id}` | Soft-delete website |
| GET | `/websites/{id}/verification` | Verification instructions and attempt history |
| POST | `/websites/{id}/verify` | Verify ownership; body `{ "method": "dns" }` |
| GET | `/websites/{id}/analytics` | Score history, category counts, open vulnerabilities (Business plan and above) |

Create payload:

```json
{
  "name": "Acme Corp",
  "url": "https://acme.example.com",
  "description": "Primary marketing site",
  "authorization_confirmed": true
}
```

Verification methods: `dns`, `http_file`, `meta_tag`. The response contains the exact record/file/tag to add.

## Scans

| Method | Path | Description |
| --- | --- | --- |
| GET | `/scans` | List scans (`website_id`, `status`, `page`, `per_page`) |
| POST | `/scans` | Queue a scan; body `{ "website_id": 1, "modules": ["ssl","headers"] }` |
| GET | `/scans/{id}` | Full scan detail: modules, findings, reports, category scores |
| GET | `/scans/{id}/status` | Lightweight status/progress for polling |
| POST | `/scans/{id}/pause` | Pause a queued scan before it starts |
| POST | `/scans/{id}/resume` | Resume a paused scan and re-queue it |
| POST | `/scans/{id}/cancel` | Cancel a queued/running scan |
| POST | `/scans/{id}/retry` | Queue a new scan based on a previous one |
| GET | `/scans/{id}/findings` | Paginated findings (`severity`, `module`) |

Scans require a verified website, an authorized account, available plan quota, and a completed module selection. Only modules included in the plan are accepted.

## Vulnerabilities

| Method | Path | Description |
| --- | --- | --- |
| GET | `/vulnerabilities` | List (`severity`, `status`, `website_id`, `search`, pagination) |
| POST | `/websites/{id}/vulnerabilities` | Add a manual finding (super admin or assigned security analyst) |
| GET | `/vulnerabilities/{id}` | Detail |
| PATCH | `/vulnerabilities/{id}` | Update `status`, `notes`, `assigned_to` |

Status values: `open`, `under_review`, `in_progress`, `fixed`, `accepted_risk`, `false_positive`.

Manual findings accept `title`, `category` (`transport`, `headers`, `configuration`, `dependencies`, `web`, `dns`, `other`), `severity`, `description`, and optional `impact`, `affected_url`, `remediation`, `references[]`, `cve_id`, `cvss_score`, `assigned_to`, and `notes`.

## AI analysis

| Method | Path | Description |
| --- | --- | --- |
| POST | `/scans/{id}/ai-analysis` | Generate scan summary/remediation plan (`type` optional) |
| GET | `/scans/{id}/ai-analyses` | List previous analyses |
| POST | `/vulnerabilities/{id}/ai-analysis` | Explain a finding |
| GET | `/vulnerabilities/{id}/ai-analyses` | List previous explanations |

AI endpoints require the plan feature `ai_remediation` (super admins bypass). Providers: `none` (rule-based), `openai`, or an OpenAI-compatible endpoint. Unknown CVE IDs are sanitized before display.

## Reports

| Method | Path | Description |
| --- | --- | --- |
| GET | `/reports` | List generated reports |
| POST | `/scans/{id}/reports` | Generate a report; body `{ "format": "pdf" }` or `"csv"` |
| GET | `/reports/{id}/download` | Download the file (binary; Bearer token required) |
| DELETE | `/reports/{id}` | Delete report and file |

PDF generation requires the `pdf_reports` feature. CSV is available on all plans. The download endpoint returns `Content-Disposition: attachment`.

## Scheduled scans

| Method | Path | Description |
| --- | --- | --- |
| GET | `/scheduled-scans` | List schedules |
| POST | `/scheduled-scans` | Create schedule |
| GET | `/scheduled-scans/{id}` | Detail |
| PATCH | `/scheduled-scans/{id}` | Update frequency, modules, timezone, active flag |
| DELETE | `/scheduled-scans/{id}` | Delete schedule |
| POST | `/scheduled-scans/{id}/run` | Run now and return the queued scan |

Create payload:

```json
{
  "website_id": 1,
  "frequency": "weekly",
  "modules": ["ssl", "headers", "dns"],
  "timezone": "Europe/London",
  "is_active": true
}
```

Frequencies: `daily`, `weekly`, `monthly`. The scheduler runs `scheduled-scans:run` every five minutes.

## Notifications

| Method | Path | Description |
| --- | --- | --- |
| GET | `/notifications` | Paginated notifications (`unread=true`) |
| GET | `/notifications/unread-count` | `{ "count": 3 }` |
| POST | `/notifications/{id}/read` | Mark one read |
| POST | `/notifications/read-all` | Mark all read |
| DELETE | `/notifications/{id}` | Delete one |
| DELETE | `/notifications/clear-read` | Delete all read notifications |

Notification objects include `type`, `title`, `message`, `severity`, `url`, `data`, `read`, and timestamps.

## Team

| Method | Path | Description |
| --- | --- | --- |
| GET | `/team` | Owned members, memberships, seat limit |
| POST | `/team` | Add an existing user by email + role |
| PATCH | `/team/{id}` | Change role |
| DELETE | `/team/{id}` | Remove member |

Roles: `admin`, `member`, `viewer`. Seat limits come from the owner's plan.

## Admin (super_admin only)

| Method | Path | Description |
| --- | --- | --- |
| GET | `/admin/stats` | Platform metrics, revenue, queue/scanner health |
| GET | `/admin/users` | List/search users (`search`, `role`, `status`) |
| GET | `/admin/users/{id}` | User detail |
| PATCH | `/admin/users/{id}` | Update name/email/status/role/password |
| DELETE | `/admin/users/{id}` | Delete user |
| GET | `/admin/websites` | All websites (`search`, `verification=verified\|pending`, `status`) |
| GET | `/admin/websites/{id}` | Website detail with owner and counts |
| GET | `/admin/scans` | Scanning activity (`status`, `website_id`, `user_id`, `triggered_by`, `search`) |
| GET | `/admin/scans/{id}` | Full scan detail and findings |
| GET | `/admin/plans` | Subscription plans with subscriber counts |
| PUT | `/admin/plans/{id}` | Update price, limits, modules, features and visibility |
| GET | `/admin/modules` | Scanning module registry and global enablement |
| PUT | `/admin/modules` | Toggle modules; body `{ "modules": { "dns": false } }` |
| GET | `/admin/settings` | All system settings |
| PUT | `/admin/settings` | Update settings; body `{ "settings": { "key": value } }` |
| GET | `/admin/audit-logs` | Audit log (`action`, `user_id`, `from`, `to`) |

Plan updates accept partial payloads. Limit values of `-1` mean unlimited. `limits.modules` must only contain known module keys; `features` only known feature keys. Unknown keys return `422 invalid_limits` / `invalid_features`. Disabling a module globally removes it from every plan at scan creation time.

Safety rules: administrators cannot suspend/demote/delete themselves in a way that removes the last super admin.

## CORS and content types

- `Content-Type: application/json` for all JSON requests.
- Report downloads require the Bearer token; browsers should fetch via `axios`/`fetch` and save the blob rather than using a plain link.
- CORS origins are controlled by `FRONTEND_URL` in the backend environment.

## Example: complete scan flow

```http
POST /websites
Authorization: Bearer <token>

{ "name": "Acme", "url": "https://acme.example.com", "authorization_confirmed": true }

POST /websites/1/verify
Authorization: Bearer <token>

{ "method": "dns" }

POST /scans
Authorization: Bearer <token>

{ "website_id": 1, "modules": ["ssl", "headers", "dns"] }

GET /scans/42/status
Authorization: Bearer <token>

GET /scans/42
Authorization: Bearer <token>

POST /scans/42/ai-analysis
Authorization: Bearer <token>

POST /scans/42/reports
Authorization: Bearer <token>

{ "format": "pdf" }

GET /reports/7/download
Authorization: Bearer <token>
```
