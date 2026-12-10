#!/bin/sh
# Prepara las carpetas locales (efímeras) y arranca Apache, o corre un comando CLI de Moodle.
set -e
mkdir -p /tmp/moodle-localcache /tmp/moodle-temp /tmp/moodle-cache /tmp/moodle-backup
chown -R www-data:www-data /tmp/moodle-* 2>/dev/null || true
exec "$@"
