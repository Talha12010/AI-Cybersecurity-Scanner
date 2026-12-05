# Security Model

Sentinel AI performs active security testing, so the platform is designed around explicit authorization, least privilege, and defense in depth. This document describes the controls implemented in the codebase and the operational requirements for running it safely.

## Threat model

Primary risks:

1. **Unauthorized scanning** — using the platform to probe third-party systems.
2. **SSRF** — tricking the scanner or backend into reaching internal networks or cloud metadata endpoints.
3. **Cross-tenant access** — reading or modifying another customer's websites, scans, findings, or reports.
4. **Privilege escalation** — obtaining super-admin capabilities or bypassing plan restrictions.
5. **Credential compromise** — stolen tokens, weak passwords, or exposed secrets.
6. **Injection and unsafe output** — SQL injection, XSS, unsafe AI-generated content, malicious report data.
7. **Resource abuse** — scanning aggressively, exhausting queues, or triggering provider costs.

## Authentication

- Passwords are hashed with Laravel's default bcrypt driver.
- Password policy: minimum 10 characters, mixed case, letters, numbers, and symbols (`Password::defaults`).
- Login is rate-limited to 6 attempts/minute per IP; auth endpoints share this limiter.
- Sanctum bearer tokens are stored hashed in `personal_access_tokens`. Tokens are revoked on logout, password change, account suspension, and account deletion.
- Email verification is required for website and scan operations. Verification links are signed and expire per Laravel defaults.
- Password reset tokens are single-use, hashed, and time-limited.
- Suspended accounts are blocked by the `account.active` middleware on every API request.

### Two-factor authentication

- TOTP (RFC 6238) with a 6-digit code and 30-second window.
- The secret and recovery codes are encrypted at rest via model casts.
- Enabling requires password confirmation and code verification before activation.
- Login with 2FA returns a short-lived challenge token (10 minutes, cached) instead of a Sanctum token.
- Recovery codes are single-use and can be regenerated after password confirmation.
- Disabling 2FA requires the current password.

### Session and token hygiene

- Tokens are sent only in the `Authorization` header, never in URLs.
- The SPA stores the token in local storage; this is acceptable for a bearer-token SPA but requires strict CSP and XSS prevention. For higher-assurance deployments, consider HttpOnly cookie sessions with CSRF protection.
- Use HTTPS everywhere; never expose the API over plain HTTP in production.

## Authorization

- Role-based access control: `super_admin`, `security_analyst`, `customer`.
- Policies enforce object-level access for websites, scans, vulnerabilities, reports, and scheduled scans.
- Website access is granted to the owner, active team members of the owner, explicitly assigned analysts (`website_user`), and super admins.
- Admin routes require the `role:super_admin` middleware in addition to authentication.
- Admin safeguards prevent self-suspension, self-demotion, and removal of the last super admin.
- Plan gating is enforced server-side for modules, scan quotas, PDF reports, AI features, team seats, and scheduled scans. UI gating is cosmetic only.

## Authorization to scan

- Creating a website requires `authorization_confirmed: true`; the timestamp is stored.
- A website must pass DNS, HTTP-file, or meta-tag ownership verification before any scan can be queued.
- Every scan stores the authorization timestamp captured at queue time.
- Scans are non-destructive: no exploitation, brute force, fuzzing at scale, or payloads that modify state.
- The UI and documentation instruct users to scan only systems they own or are permitted to test.

## SSRF and target validation

The scanner enforces multiple layers:

- Only `http` and `https` schemes and ports 80/443 are allowed.
- Hostnames are resolved and **all** resolved addresses are checked against private, loopback, link-local, multicast, reserved, and unspecified ranges (IPv4 and IPv6).
- Cloud metadata addresses (`169.254.169.254`, `fd00:ec2::254`) are blocked.
- DNS rebinding is mitigated by validating the resolved IP and pinning/connecting to the validated address where supported.
- Redirects are limited and revalidated at each hop.
- Request timeouts, response size limits, total duration, and concurrency caps prevent resource exhaustion.
- The backend's `SafeHttpFetcher` applies equivalent SSRF checks for server-side URL fetches.

Never disable these checks to "make a scan work"; fix the target or use an explicitly supported exception with a documented risk acceptance.

## Input validation and output encoding

- All write endpoints use Form Requests with typed, bounded validation.
- URLs are validated for scheme/host/port before storage.
- Database access uses Eloquent/query builder bindings; no raw interpolated SQL.
- React escapes rendered content by default; avoid `dangerouslySetInnerHTML`.
- Report templates escape scanner-provided values.
- CSV exports prefix cells starting with `=`, `+`, `-`, or `@` to mitigate spreadsheet formula injection where applicable.
- Uploaded files are not accepted by the API; avatars are URLs only.

## Rate limiting and abuse prevention

| Scope | Limit |
| --- | --- |
| API | 90/min per user/IP |
| Auth | 6/min per IP |
| Scans | 12/min per user |
| AI | 20/min per user |
| Verification | 5/min per user/IP |

Additional controls:

- Monthly scan quotas and concurrent scan limits per plan.
- Queue-based execution prevents request workers from performing scans.
- Scanner request budgets and timeouts bound each job.
- Admin settings expose global scan limits and timeouts.
- Monitor `failed_jobs`, 429 rates, and scanner error rates for abuse.

## Data isolation

- Every tenant-owned query is scoped by `user_id` or an authorized relationship.
- Policies return 404/403 rather than leaking existence.
- Report files are stored under per-user directories and downloaded only through an authorized controller; never expose `storage/app` publicly.
- AI analysis records and notifications are scoped to the requesting user.
- Database backups must be encrypted and access-controlled.

## Secrets management

- Never commit `.env` files, API keys, callback tokens, or TLS private keys.
- Production secrets belong in a secret manager or restricted environment files (mode `600`, owned by the deploy user).
- Rotate `APP_KEY` only with a plan to re-encrypt affected data; rotating it invalidates encrypted 2FA secrets and sessions.
- Rotate scanner and callback tokens together in the backend and scanner.
- Use separate credentials per environment; never reuse production keys locally.
- `APP_DEBUG=false` in production to avoid stack trace leakage.

## AI safety

- AI providers receive only the minimum scan context required.
- The rule-based provider is the default and requires no external service.
- AI output is treated as untrusted: rendered as text, never executed.
- CVE identifiers not present in the scan data are replaced with `CVE (unverified)`.
- Prompts instruct the model not to invent findings, CVEs, or exploit steps.
- AI features are plan-gated and rate-limited; provider errors fall back gracefully.

## Audit logging

- Security-relevant actions (logins, admin changes, scans, verification, subscription changes) are written to `audit_logs` with actor, IP, user agent, entity, and metadata.
- Audit logs are append-only from the application's perspective and visible to super admins.
- Retain logs per compliance policy and ship them to a central SIEM in production.

## Transport and browser security

At the edge (see `deployment/nginx`):

- TLS 1.2/1.3 only, strong ciphers, HSTS with a long max-age.
- Redirect all HTTP to HTTPS.
- Security headers: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, and a restrictive Content-Security-Policy.
- The SPA should be served with a CSP that allows only its own assets and the API origin; avoid `unsafe-inline` where possible (Vite production builds generally permit this).
- Disable directory listing and hide server version tokens.

## Dependency and platform security

- Keep PHP, Node, Python, Laravel, and npm/pip dependencies patched; run `composer audit`, `npm audit`, and `pip-audit` regularly.
- Pin major versions in production and review lockfile changes.
- Run the scanner as an unprivileged user with no access to the backend database or secrets beyond its API/callback tokens.
- Isolate the scanner network if possible; it needs outbound internet access but no inbound access except from the backend.
- Use a Web Application Firewall or reverse-proxy rate limiting as an additional layer.

## Operational checklist

- [ ] `APP_ENV=production`, `APP_DEBUG=false`, unique `APP_KEY`.
- [ ] HTTPS enforced; HSTS enabled after verifying certificate renewal.
- [ ] Strong, unique database and Redis passwords; services bound to private interfaces.
- [ ] Scanner and callback tokens are long, random, and rotated periodically.
- [ ] Backups encrypted, tested, and stored off-host.
- [ ] Logs shipped and monitored; alerts for 5xx spikes, failed jobs, auth failures, and scanner timeouts.
- [ ] Admin accounts use 2FA; limit super-admin membership.
- [ ] Dependency audits scheduled.
- [ ] Incident response contacts and rollback procedure documented.

## Reporting a vulnerability

Do not open a public issue for security problems. Contact the maintainers privately with reproduction steps, affected versions, and impact. Allow reasonable time for remediation before disclosure.

## Known limitations

- Cancellation is immediate; there is no proration or payment-provider integration.
- Notification email delivery is synchronous and depends on the configured mail transport.
- The scanner performs external, unauthenticated checks only; authenticated application testing is out of scope.
- Local-storage report files require shared storage or object storage when scaling horizontally.
- The SPA stores bearer tokens in local storage; see the session hygiene note above.
