# Moodle 4.5 LTS para Cloud Run: PHP 8.3 + Apache, Postgres (Cloud SQL por socket),
# moodledata en un bucket montado (Cloud Storage FUSE) y cachés locales en /tmp.
FROM php:8.3-apache-bookworm

RUN apt-get update && apt-get install -y --no-install-recommends \
      libpq-dev libicu-dev libzip-dev libpng-dev libjpeg62-turbo-dev libfreetype6-dev \
      libxml2-dev libsodium-dev ghostscript unzip curl ca-certificates \
  && docker-php-ext-configure gd --with-freetype --with-jpeg \
  && docker-php-ext-install -j"$(nproc)" pgsql intl zip gd soap opcache exif sodium \
  && rm -rf /var/lib/apt/lists/*

ARG MOODLE_URL=https://download.moodle.org/download.php/direct/stable405/moodle-latest-405.tgz
RUN curl -fsSL "$MOODLE_URL" -o /tmp/moodle.tgz \
  && rm -rf /var/www/html && tar -xzf /tmp/moodle.tgz -C /var/www && mv /var/www/moodle /var/www/html \
  && rm /tmp/moodle.tgz && chown -R root:www-data /var/www/html && chmod -R 755 /var/www/html

# Paquete de idioma español, fuera de moodledata (config.php: langotherroot).
RUN mkdir -p /var/www/langpacks \
  && curl -fsSL https://download.moodle.org/download.php/direct/langpack/4.5/es.zip -o /tmp/es.zip \
  && unzip -q /tmp/es.zip -d /var/www/langpacks && rm /tmp/es.zip

COPY php.ini /usr/local/etc/php/conf.d/moodle.ini
COPY config.php /var/www/html/config.php
COPY curso/ /opt/curso/
COPY entrypoint.sh /usr/local/bin/moodle-entrypoint
RUN chmod +x /usr/local/bin/moodle-entrypoint \
  && sed -ri 's/Listen 80/Listen ${PORT}/' /etc/apache2/ports.conf \
  && sed -ri 's/<VirtualHost \*:80>/<VirtualHost *:${PORT}>/' /etc/apache2/sites-available/000-default.conf \
  && a2enmod rewrite headers remoteip

ENV PORT=8080
ENTRYPOINT ["moodle-entrypoint"]
CMD ["apache2-foreground"]
