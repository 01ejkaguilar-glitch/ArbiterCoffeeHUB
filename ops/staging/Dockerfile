FROM node:24-bookworm-slim AS storefront
WORKDIR /src
COPY frontend/package*.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
ENV VITE_API_URL=/api/v1 VITE_REVERB_APP_KEY="" VITE_SENTRY_DSN=""
RUN npm run build && rm -f dist/sw.js dist/workbox-*.js dist/registerSW.js
FROM php:8.4-apache-bookworm
RUN apt-get update && apt-get install -y --no-install-recommends libonig-dev libsqlite3-dev libzip-dev unzip \
 && docker-php-ext-install -j2 mbstring pdo_sqlite zip \
 && a2enmod rewrite headers && rm -rf /var/lib/apt/lists/*
COPY --from=composer:2 /usr/bin/composer /usr/local/bin/composer
WORKDIR /srv/arbiter
COPY backend/ backend/
RUN cd backend && composer install --no-dev --no-interaction --prefer-dist --optimize-autoloader --no-scripts \
 && mkdir -p bootstrap/cache storage/logs storage/framework/cache/data storage/framework/sessions storage/framework/views storage/app/public \
 && cp -a public/storage/. storage/app/public/ && chown -R www-data:www-data storage bootstrap/cache
COPY --from=storefront /src/dist staging-assets/
COPY ops/staging/index.php staging-web/index.php
COPY ops/staging/site.conf /etc/apache2/sites-available/000-default.conf
COPY ops/staging/start.sh /usr/local/bin/start-staging
RUN chmod 755 /usr/local/bin/start-staging
ENV APP_ENV=staging APP_DEBUG=false DB_CONNECTION=sqlite DB_DATABASE=/tmp/arbiter-stage.sqlite CACHE_STORE=file SESSION_DRIVER=file QUEUE_CONNECTION=sync MAIL_MAILER=log BROADCAST_CONNECTION=log FILESYSTEM_DISK=local PRERENDER_ENABLE=false
CMD ["start-staging"]
