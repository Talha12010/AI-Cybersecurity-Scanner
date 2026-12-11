# Production Deployment

This guide deploys Sentinel AI to a single Ubuntu 24.04 LTS server (VPS or cloud instance) with Nginx, PHP-FPM, MySQL, Redis, Supervisor, and the Python scanner. The same layout works on AWS Lightsail, DigitalOcean Droplets, Hetzner, Linode, and similar providers.

Replace `sentinel.example.com` with your domain and adjust versions/paths as needed.

## 1. Architecture

```
Internet
   │  443
   ▼
Nginx
 ├── app.sentinel.example.com  → /var/www/sentinel/frontend/dist (SPA)
 └── api.sentinel.example.com  → PHP-FPM (Laravel)
                                  │
                                  ├── MySQL 8 (127.0.0.1:3306)
                                  ├── Redis (127.0.0.1:6379)
                                  ├── queue worker (Supervisor)
                                  ├── scheduler (cron, every minute)
                                  └── scanner (Supervisor, 127.0.0.1:8100)
```

Assumptions:

- Deploy user: `sentinel`; application root: `/var/www/sentinel`.
- Backend: `/var/www/sentinel/backend`.
- Frontend build: `/var/www/sentinel/frontend/dist`.
- Scanner: `/var/www/sentinel/scanner`.
- PHP 8.4-FPM socket: `/run/php/php8.4-fpm.sock`.
- Domains: `app.sentinel.example.com` (SPA) and `api.sentinel.example.com` (API).

## 2. Server preparation

```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y software-properties-common curl git unzip zip nginx mysql-server redis-server supervisor \
  python3 python3-venv python3-pip certbot python3-certbot-nginx ufw fail2ban
```

Install PHP 8.4 from the Ondřej Surý PPA:

```bash
sudo add-apt-repository ppa:ondrej/php -y
sudo apt update
sudo apt install -y php8.4-fpm php8.4-cli php8.4-mysql php8.4-mbstring php8.4-xml php8.4-gd \
  php8.4-curl php8.4-zip php8.4-intl php8.4-bcmath php8.4-opcache
```

Install Composer:

```bash
curl -sS https://getcomposer.org/installer -o /tmp/composer-setup.php
sudo php /tmp/composer-setup.php --install-dir=/usr/local/bin --filename=composer
composer --version
```

Install Node.js 22:

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
node -v && npm -v
```

Create the deploy user and directories:

```bash
sudo adduser --disabled-password --gecos "" sentinel
sudo usermod -aG www-data sentinel
sudo mkdir -p /var/www/sentinel
sudo chown -R sentinel:www-data /var/www/sentinel
```

## 3. Database and Redis

### MySQL

```bash
sudo mysql_secure_installation
sudo mysql
```

```sql
CREATE DATABASE sentinel_ai CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'sentinel'@'localhost' IDENTIFIED BY 'REPLACE_WITH_STRONG_PASSWORD';
GRANT ALL PRIVILEGES ON sentinel_ai.* TO 'sentinel'@'localhost';
FLUSH PRIVILEGES;
EXIT;
```

Bind MySQL to localhost only (`/etc/mysql/mysql.conf.d/mysqld.cnf`: `bind-address = 127.0.0.1`) and restart MySQL.

### Redis

Edit `/etc/redis/redis.conf`:

```conf
bind 127.0.0.1 ::1
requirepass REPLACE_WITH_STRONG_PASSWORD
appendonly yes
```

```bash
sudo systemctl restart redis-server
redis-cli -a 'REPLACE_WITH_STRONG_PASSWORD' ping   # PONG
```

### Firewall

```bash
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'
sudo ufw enable
sudo ufw status
```

Do not expose MySQL, Redis, PHP-FPM, or the scanner port to the internet.

## 4. Backend deployment

```bash
sudo -u sentinel -H bash
cd /var/www/sentinel
git clone <your-repository-url> .
cd backend
composer install --no-dev --optimize-autoloader
cp .env.example .env
php artisan key:generate
```

Edit `backend/.env`:

```dotenv
APP_NAME="Sentinel AI"
APP_ENV=production
APP_DEBUG=false
APP_URL=https://api.sentinel.example.com
FRONTEND_URL=https://app.sentinel.example.com

DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=sentinel_ai
DB_USERNAME=sentinel
DB_PASSWORD=REPLACE_WITH_STRONG_PASSWORD

CACHE_STORE=redis
QUEUE_CONNECTION=redis
SESSION_DRIVER=redis
REDIS_HOST=127.0.0.1
REDIS_PASSWORD=REPLACE_WITH_STRONG_PASSWORD
REDIS_PORT=6379

SCANNER_URL=http://127.0.0.1:8100
SCANNER_API_KEY=REPLACE_WITH_LONG_RANDOM_VALUE
SCANNER_CALLBACK_URL=https://api.sentinel.example.com/api/v1/internal/scanner/callback
SCANNER_CALLBACK_TOKEN=REPLACE_WITH_LONG_RANDOM_VALUE
SCANNER_TIMEOUT=30

AI_PROVIDER=none
AI_API_KEY=
AI_BASE_URL=https://api.openai.com/v1
AI_MODEL=gpt-4o-mini

MAIL_MAILER=smtp
MAIL_HOST=smtp.example.com
MAIL_PORT=587
MAIL_USERNAME=
MAIL_PASSWORD=
MAIL_ENCRYPTION=tls
MAIL_FROM_ADDRESS="security@sentinel.example.com"
MAIL_FROM_NAME="${APP_NAME}"

LOG_CHANNEL=daily
LOG_LEVEL=warning
```

Generate secrets:

```bash
openssl rand -hex 32   # scanner API key
openssl rand -hex 32   # callback token
```

Run migrations and seeders (the seeders create the initial plans, roles, settings, and demo users):

```bash
php artisan migrate --force
php artisan db:seed --force
```

Immediately change or delete the seeded demo accounts in production.

Prepare permissions and caches:

```bash
php artisan storage:link
php artisan config:cache
php artisan route:cache
php artisan view:cache
php artisan event:cache

sudo chown -R sentinel:www-data storage bootstrap/cache
sudo chmod -R ug+rwX storage bootstrap/cache
```

Laravel writes logs to `storage/logs`; ensure log rotation (logrotate) and disk monitoring.

## 5. Scanner deployment

```bash
sudo -u sentinel -H bash
cd /var/www/sentinel/scanner
python3 -m venv .venv
.venv/bin/pip install --upgrade pip
.venv/bin/pip install -r requirements.txt
cp .env.example .env
```

Edit `scanner/.env`:

```dotenv
SENTINEL_SCANNER_API_KEY=REPLACE_WITH_LONG_RANDOM_VALUE   # must match SCANNER_API_KEY
SENTINEL_HOST=127.0.0.1
SENTINEL_PORT=8100
SENTINEL_LOG_LEVEL=INFO
```

Test manually:

```bash
.venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8100
curl http://127.0.0.1:8100/health
```

Then install the Supervisor program from `deployment/supervisor/sentinel-scanner.conf`.

## 6. Queue worker and scheduler

Install the Supervisor configuration:

```bash
sudo cp deployment/supervisor/sentinel-worker.conf /etc/supervisor/conf.d/
sudo supervisorctl reread
sudo supervisorctl update
sudo supervisorctl status
```

Programs:

- `sentinel-worker` — `php artisan queue:work --sleep=3 --tries=3 --max-time=3600`.
- `sentinel-scheduler` — `php artisan schedule:work` (alternative: cron).
- `sentinel-scanner` — Uvicorn.

For cron-based scheduling instead of `schedule:work`:

```cron
* * * * * cd /var/www/sentinel/backend && php artisan schedule:run >> /dev/null 2>&1
```

The scheduler runs `scheduled-scans:run` every five minutes plus SSL-expiry and queue maintenance tasks.

After code deploys, restart workers:

```bash
php artisan queue:restart
sudo supervisorctl restart sentinel-worker sentinel-scanner
```

## 7. Frontend build

```bash
cd /var/www/sentinel/frontend
npm ci
printf 'VITE_API_URL=https://api.sentinel.example.com/api/v1\n' > .env.production
npm run build
```

The static site is written to `frontend/dist`. Nginx serves it directly; no Node process is needed at runtime.

## 8. Nginx and TLS

```bash
sudo cp /var/www/sentinel/deployment/nginx/sentinel-api.conf /etc/nginx/sites-available/
sudo cp /var/www/sentinel/deployment/nginx/sentinel-app.conf /etc/nginx/sites-available/
sudo ln -s /etc/nginx/sites-available/sentinel-api.conf /etc/nginx/sites-enabled/
sudo ln -s /etc/nginx/sites-available/sentinel-app.conf /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t
sudo systemctl reload nginx
```

The provided configs reference `/var/www/sentinel` and `php8.4-fpm.sock`; adjust if your paths differ.

Issue certificates:

```bash
sudo certbot --nginx -d api.sentinel.example.com -d app.sentinel.example.com
sudo systemctl status certbot.timer
```

Certbot edits the server blocks to add TLS and HTTP→HTTPS redirects. Verify renewal with `sudo certbot renew --dry-run`.

### DNS

Create A/AAAA records:

- `app` → server IP
- `api` → server IP

## 9. Backups

Back up MySQL, `.env` files, and generated reports (`backend/storage/app/reports`).

`/usr/local/bin/sentinel-backup.sh`:

```bash
#!/usr/bin/env bash
set -euo pipefail
STAMP=$(date -u +%Y%m%dT%H%M%SZ)
DEST=/var/backups/sentinel
mkdir -p "$DEST"

mysqldump --single-transaction --routines --triggers sentinel_ai \
  | gzip > "$DEST/db-$STAMP.sql.gz"

tar -czf "$DEST/storage-$STAMP.tar.gz" -C /var/www/sentinel/backend/storage/app reports
tar -czf "$DEST/env-$STAMP.tar.gz" \
  /var/www/sentinel/backend/.env /var/www/sentinel/scanner/.env

find "$DEST" -type f -mtime +14 -delete
```

```bash
sudo chmod 700 /usr/local/bin/sentinel-backup.sh
sudo crontab -e
# 30 2 * * * /usr/local/bin/sentinel-backup.sh
```

Copy backups off-host (object storage or another server), encrypt them, and test restores quarterly. A database backup without `storage/app/reports` leaves report rows pointing to missing files.

## 10. Monitoring and logging

- **Health**: `GET https://api.sentinel.example.com/api/v1/health` (checks database and scanner).
- **Laravel logs**: `/var/www/sentinel/backend/storage/logs/laravel-*.log`.
- **Nginx**: `/var/log/nginx/access.log`, `/var/log/nginx/error.log`.
- **Supervisor**: `/var/log/sentinel-worker.log`, `/var/log/sentinel-scanner.log`.
- **MySQL slow log** and **Redis latency** where available.
- **Uptime checks** on both domains and the health endpoint.
- **Alerting**: 5xx rate, queue backlog (`php artisan queue:monitor redis:default --max=100`), failed jobs, scanner health, disk usage, certificate expiry.
- **Security**: fail2ban for SSH/Nginx, centralized log shipping, and periodic audit-log review.

## 11. Updates and rollback

```bash
sudo -u sentinel -H bash
cd /var/www/sentinel
git fetch --all
git checkout <release-tag>

cd backend
composer install --no-dev --optimize-autoloader
php artisan migrate --force
php artisan config:cache && php artisan route:cache && php artisan view:cache
php artisan queue:restart

cd ../frontend
npm ci
npm run build

cd ../scanner
.venv/bin/pip install -r requirements.txt
sudo supervisorctl restart sentinel-worker sentinel-scanner
```

Rollback:

1. Check out the previous release tag.
2. Restore the database only if the release included an irreversible migration (take a backup before migrating).
3. Rebuild caches and the frontend, restart workers, and verify the health endpoint.

Keep at least the previous release available for fast rollback.

## 12. Docker alternative

`deployment/docker/` contains a Compose stack with MySQL, Redis, the backend (PHP-FPM), Nginx, the frontend, the scanner, a queue worker, and a scheduler.

```bash
cd deployment/docker
cp .env.example .env
# Set APP_KEY (php artisan key:generate --show), passwords, tokens, VITE_API_URL
docker compose up -d --build
docker compose exec backend php artisan migrate --force
docker compose exec backend php artisan db:seed --force
docker compose exec backend php artisan config:cache
```

Access the API at `http://localhost:8000/api/v1` and the SPA at `http://localhost:8080` by default. The Compose stack is suitable for staging and single-host production; terminate TLS at a host reverse proxy or add certbot. For multi-host deployments, move reports to S3-compatible object storage and use managed MySQL/Redis.

## 13. Scaling notes

- Run multiple queue workers (`--num-processes` or additional Supervisor programs) and multiple scanner instances behind an internal load balancer.
- Move report storage to S3-compatible storage before scaling horizontally; local disk is per-container.
- Use a managed MySQL with read replicas and automated backups for larger tenants.
- Add Redis persistence/monitoring; use a separate Redis database for queues vs cache if needed.
- Put a CDN in front of the SPA and cache immutable hashed assets.
- Enforce scanner egress controls and monitor request budgets.

## 14. Deployment checklist

- [ ] DNS records point to the server; TLS certificates issued and auto-renewing.
- [ ] `APP_ENV=production`, `APP_DEBUG=false`, unique `APP_KEY`.
- [ ] Strong MySQL/Redis passwords; services bound to localhost.
- [ ] Scanner and callback tokens match on both sides and are stored securely.
- [ ] Migrations and seeders applied; demo accounts removed or rotated.
- [ ] Queue worker, scheduler, and scanner running under Supervisor.
- [ ] Frontend built with the production API URL.
- [ ] Nginx configs enabled; `nginx -t` passes; security headers present.
- [ ] Backups configured and restore tested.
- [ ] Health endpoint monitored; alerts for queue failures and disk usage.
- [ ] Log rotation configured; `APP_DEBUG` off; errors do not leak secrets.
- [ ] Admin accounts use 2FA; super-admin membership minimized.
- [ ] Firewall enabled; only 22/80/443 exposed.
