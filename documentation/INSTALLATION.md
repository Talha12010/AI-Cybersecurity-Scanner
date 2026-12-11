# Installation Guide

This guide sets up Sentinel AI for local development. For production, see [DEPLOYMENT.md](DEPLOYMENT.md).

## 1. Prerequisites

| Tool | Version |
| --- | --- |
| PHP | 8.3+ (developed on 8.4) with `pdo`, `mbstring`, `dom`, `gd`, `zip`, `intl` extensions |
| Composer | 2.x |
| Node.js / npm | Node 20+ / npm 10+ (developed on Node 22) |
| Python | 3.11+ (developed on 3.13) |
| Database | SQLite (default) or MySQL 8 |
| Redis | Optional locally, required for the production queue/cache |

Verify:

```bash
php -v
composer --version
node -v && npm -v
python --version
```

## 2. Backend (Laravel)

```bash
cd backend
composer install
```

Create the environment file and application key:

```bash
# Windows
copy .env.example .env

# Linux/macOS
cp .env.example .env

php artisan key:generate
```

Keep `APP_NAME` quoted (`APP_NAME="Sentinel AI"`); an unquoted value containing a space breaks Dotenv parsing.

### Database

SQLite is the default and requires no server:

```bash
php artisan migrate:fresh --seed
```

This creates `backend/database/database.sqlite` if needed (configured in `config/database.php`).

To use MySQL instead, edit `.env`:

```dotenv
DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=sentinel_ai
DB_USERNAME=sentinel
DB_PASSWORD=your-password
```

Create the database, then run `php artisan migrate:fresh --seed`.

### Service configuration

The seeded defaults match the local scanner. Adjust as needed:

```dotenv
FRONTEND_URL=http://localhost:5173

SCANNER_URL=http://127.0.0.1:8100
SCANNER_API_KEY=dev-scanner-key-change-me
SCANNER_CALLBACK_URL=http://127.0.0.1:8000/api/v1/internal/scanner/callback
SCANNER_CALLBACK_TOKEN=dev-callback-token-change-me
SCANNER_TIMEOUT=30

AI_PROVIDER=none
AI_API_KEY=
AI_BASE_URL=https://api.openai.com/v1
AI_MODEL=gpt-4o-mini
```

`SCANNER_API_KEY` must equal `SENTINEL_SCANNER_API_KEY` in `scanner/.env`. `SCANNER_CALLBACK_TOKEN` is the shared secret used by the scanner when posting results back.

### Run the API and queue worker

```bash
php artisan serve --port=8000
```

In a second terminal, process scan jobs:

```bash
php artisan queue:work
```

For scheduled scans and SSL checks locally:

```bash
php artisan schedule:work
```

### Seed data

`php artisan migrate:fresh --seed` seeds roles, plans, system settings, and demo users:

| Email | Role | Plan |
| --- | --- | --- |
| `admin@sentinel.ai` | super_admin | Enterprise |
| `analyst@sentinel.ai` | security_analyst | Professional |
| `customer@sentinel.ai` | customer | Free |

Password for all demo accounts: `Password123!`.

## 3. Scanner (Python FastAPI)

```bash
cd scanner

python -m venv .venv

# Windows
.venv\Scripts\activate
# Linux/macOS
source .venv/bin/activate

pip install -r requirements.txt
copy .env.example .env    # cp on Unix
```

Edit `scanner/.env` and set a shared secret matching the backend:

```dotenv
SENTINEL_SCANNER_API_KEY=dev-scanner-key-change-me
SENTINEL_HOST=127.0.0.1
SENTINEL_PORT=8100
```

Start the service:

```bash
uvicorn app.main:app --host 127.0.0.1 --port 8100 --reload
```

Health check: `http://127.0.0.1:8100/health`.

The scanner only accepts targets on ports 80/443, follows a limited number of redirects, blocks private/reserved IP ranges (including DNS rebinding checks), and enforces request, bandwidth, concurrency, and duration limits.

## 4. Frontend (React)

```bash
cd frontend
npm install
copy .env.example .env    # cp on Unix
```

`frontend/.env`:

```dotenv
VITE_API_URL=http://localhost:8000/api/v1
```

Start the dev server:

```bash
npm run dev
```

Open `http://localhost:5173`.

Production build:

```bash
npm run build
```

The build output is written to `frontend/dist`.

## 5. Email verification

With `MAIL_MAILER=log`, verification and password-reset emails are written to `backend/storage/logs/laravel.log`. Open the logged URL to verify an account.

To send real email, configure SMTP in `backend/.env`:

```dotenv
MAIL_MAILER=smtp
MAIL_HOST=smtp.example.com
MAIL_PORT=587
MAIL_USERNAME=
MAIL_PASSWORD=
MAIL_ENCRYPTION=tls
MAIL_FROM_ADDRESS="security@example.com"
MAIL_FROM_NAME="${APP_NAME}"
```

For quick local testing, the demo accounts are already verified.

## 6. AI provider

`AI_PROVIDER=none` uses the deterministic rule-based provider. It produces useful summaries without external calls.

To use an OpenAI-compatible API:

```dotenv
AI_PROVIDER=openai
AI_API_KEY=sk-...
AI_BASE_URL=https://api.openai.com/v1
AI_MODEL=gpt-4o-mini
```

Restart the queue worker after changing environment values. AI output is sanitized so unknown CVE identifiers are never presented as verified.

## 7. Running tests

```bash
# Laravel
cd backend
php artisan test --compact

# Scanner
cd scanner
.venv\Scripts\python -m pytest -q      # Windows
.venv/bin/python -m pytest -q          # Unix

# Frontend
cd frontend
npm test
npm run lint
```

## 8. Troubleshooting

| Symptom | Fix |
| --- | --- |
| `Dotenv` whitespace/parse error | Quote values with spaces, e.g. `APP_NAME="Sentinel AI"`. |
| `could not find driver` | Enable `pdo_sqlite` or `pdo_mysql` in `php.ini`. |
| CORS errors in the browser | Set `FRONTEND_URL` to the exact frontend origin and clear config cache: `php artisan config:clear`. |
| Scans stay queued | Start `php artisan queue:work`; check `backend/storage/logs/laravel.log`. |
| Scanner returns 401 | `SCANNER_API_KEY` and `SENTINEL_SCANNER_API_KEY` must match. |
| Callback rejected | `SCANNER_CALLBACK_TOKEN` must match the scanner's callback token. |
| PDF generation fails | Ensure `gd`, `dom`, and `mbstring` PHP extensions are installed. |
| Frontend API calls hit the wrong host | Update `VITE_API_URL` and restart `npm run dev`. |
| Vite manifest error in Laravel | Run `npm run build` in `frontend` if Laravel is serving compiled assets. |

## 9. Useful Artisan commands

```bash
php artisan route:list --except-vendor
php artisan schedule:list
php artisan migrate:status
php artisan queue:failed
php artisan queue:retry all
php artisan config:clear
```

## 10. Next steps

1. Sign in as the admin account and review platform settings.
2. Add a website, complete ownership verification, and run a scan.
3. Confirm the scanner callback populates findings and the dashboard.
4. Configure an AI provider and generate a remediation plan.
5. Review [SECURITY.md](SECURITY.md) before exposing the platform to the internet.
