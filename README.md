# Sentinel AI

Sentinel AI is a production-oriented, multi-tenant cybersecurity SaaS platform that continuously assesses the security posture of authorized websites. It combines a Laravel API, a React dashboard, and an isolated Python scanning engine with AI-assisted remediation guidance, scoring, reporting, subscriptions, notifications, and an admin console.

> Only scan systems you own or are explicitly authorized to test. Every website must be verified before scanning, and the platform enforces SSRF protections, rate limits, and non-destructive checks.

## Architecture

```
React SPA (Vite + TypeScript)
        │  HTTPS / Sanctum bearer tokens
        ▼
Laravel 13 API  ──────────────►  MySQL 8 (SQLite for local development)
        │                         Redis (queues/cache in production)
        │  signed internal callback
        ▼
Python FastAPI scanner  ──────►  Target website (TLS, headers, DNS, config,
                                  dependencies, non-destructive web checks)
```

- **Frontend** — React 19, TypeScript, Vite, Tailwind CSS, Radix UI, Recharts, Axios, React Router.
- **Backend** — Laravel 13, Sanctum, DomPDF, PHPUnit, role-based authorization, queue jobs, scheduler, notifications.
- **Scanner** — FastAPI, httpx, dnspython, cryptography, BeautifulSoup, OSV/EOL lookups, SSRF guard.
- **Data** — MySQL 8 in production (SQLite locally); Redis for queues/cache in production.

## Features

- Email/password authentication with email verification, optional TOTP two-factor authentication, recovery codes, and password reset.
- Public marketing landing page and live, plan-driven pricing page.
- Multi-tenant websites with DNS, HTTP file, and meta-tag ownership verification.
- Asynchronous scans with live progress polling, plus pause/resume for queued scans and cancel/retry controls.
- Six scanning modules: TLS/SSL, security headers, configuration, dependencies, web vulnerabilities, and DNS/email security.
- Transparent 0–100 scoring with A–F grades, category weights, and severity deductions.
- Deduplicated vulnerability lifecycle (open, under review, in progress, fixed, accepted risk, false positive), including manual findings added by assigned security analysts.
- AI security assistant and remediation plans using an OpenAI-compatible provider, with a deterministic rule-based fallback.
- PDF and CSV reports, downloadable through authenticated endpoints.
- Subscription plans, usage limits, module gating, team members, and scheduled scans.
- In-app/email notifications for scan completion, critical findings, SSL expiry, fixes, and team changes.
- Admin dashboard with user management, all-website and scanning-activity oversight, plan and quota editing, global module toggles, platform settings, and audit logs.

## Repository layout

```
backend/        Laravel API, tests, migrations, seeders
frontend/       React SPA, Vitest tests
scanner/        Python FastAPI scanning service and tests
documentation/  API, database, installation, security, deployment guides
deployment/     Nginx, Supervisor, and Docker configuration
```

## Quick start

```bash
# 1. Backend
cd backend
composer install
copy .env.example .env        # Windows (cp on Unix)
php artisan key:generate
php artisan migrate:fresh --seed
php artisan serve --port=8000

# 2. Scanner (new terminal)
cd scanner
python -m venv .venv
.venv\Scripts\activate         # source .venv/bin/activate on Unix
pip install -r requirements.txt
copy .env.example .env
uvicorn app.main:app --host 127.0.0.1 --port 8100 --reload

# 3. Queue worker (new terminal)
cd backend
php artisan queue:work

# 4. Frontend (new terminal)
cd frontend
npm install
copy .env.example .env
npm run dev
```

Open `http://localhost:5173`. Demo accounts (seeded, password `Password123!`):

| Account | Role | Plan |
| --- | --- | --- |
| `admin@sentinel.ai` | super_admin | Enterprise |
| `analyst@sentinel.ai` | security_analyst | Professional |
| `customer@sentinel.ai` | customer | Free |

See [documentation/INSTALLATION.md](documentation/INSTALLATION.md) for prerequisites, configuration, testing, and troubleshooting.

## Tests

```bash
# Laravel: 51 feature tests, 240 assertions
cd backend && php artisan test --compact

# Scanner: 47 tests
cd scanner && .venv\Scripts\python -m pytest -q

# Frontend: 19 tests
cd frontend && npm test
```

## Documentation

- [Installation guide](documentation/INSTALLATION.md)
- [API reference](documentation/API.md)
- [Database schema](documentation/DATABASE.md)
- [Security model](documentation/SECURITY.md)
- [Production deployment](documentation/DEPLOYMENT.md)

## License

Proprietary. All rights reserved unless a separate license is provided.
