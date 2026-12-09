#!/bin/sh
set -eu
: "${STAGING_ACCESS_HASH:?Configure staging access before starting}"
: "${STAGING_DEMO_PASSWORD:?Configure a demo password before starting}"
export APP_KEY="base64:$(php -r 'echo base64_encode(random_bytes(32));')"
export APP_URL="${APP_URL:-${RENDER_EXTERNAL_URL:-http://localhost:10000}}"
export FRONTEND_URL="$APP_URL" CORS_ALLOWED_ORIGINS="$APP_URL"
cd /srv/arbiter/backend
touch "$DB_DATABASE"
chown www-data:www-data "$DB_DATABASE"
# The free service's SQLite database is disposable. Never use a production URL.
if ! su -s /bin/sh www-data -c 'php artisan migrate:status --no-interaction' >/dev/null 2>&1; then
  su -s /bin/sh www-data -c 'php artisan migrate --seed --force --no-interaction' >/tmp/staging-seed.log 2>&1 || {
    tail -20 /tmp/staging-seed.log >&2; exit 1;
  }
fi
su -s /bin/sh www-data -c 'php -r '\''require "vendor/autoload.php"; $db=new PDO("sqlite:".getenv("DB_DATABASE")); $seeded=$db->query("SELECT id,email FROM users")->fetchAll(); $update=$db->prepare("UPDATE users SET password=? WHERE id=?"); foreach($seeded as $user){ if(!str_ends_with($user["email"],"@arbiter.com")) continue; $pass=$user["email"]==="customer@arbiter.com"?getenv("STAGING_DEMO_PASSWORD"):bin2hex(random_bytes(28)); $update->execute([password_hash($pass,PASSWORD_BCRYPT),$user["id"]]); }'\'''
port="${PORT:-10000}"
case "$port" in *[!0-9]*|'') exit 1;; esac
printf 'Listen %s\n' "$port" > /etc/apache2/ports.conf
sed -i "s/\*:10000/*:$port/" /etc/apache2/sites-available/000-default.conf
exec apache2-foreground
