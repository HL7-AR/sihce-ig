#!/usr/bin/env bash
# Prueba local, de punta a punta y sin dejar nada corriendo: levanta un Postgres temporal, instala Moodle,
# arma el curso, exporta el respaldo .mbz y borra todo al terminar.
#   docker build --platform linux/amd64 -t sihce-moodle:local . && ./probar-local.sh
set -euo pipefail
NET=sihce-moodle-test
PASS=$(openssl rand -hex 16)
cleanup() { docker rm -f sihce-pg-test >/dev/null 2>&1 || true; docker network rm "$NET" >/dev/null 2>&1 || true; }
trap cleanup EXIT
cleanup
docker network create "$NET" >/dev/null
docker run -d --name sihce-pg-test --network "$NET" -e POSTGRES_USER=moodle -e POSTGRES_PASSWORD="$PASS" -e POSTGRES_DB=moodle postgres:16-alpine >/dev/null
for i in $(seq 1 30); do docker exec sihce-pg-test pg_isready -U moodle >/dev/null 2>&1 && break; sleep 1; done

docker run --rm --platform linux/amd64 --network "$NET" \
  -e DB_NAME=moodle -e DB_USER=moodle -e DB_PASS="$PASS" -e WWWROOT=http://localhost:8080 -e MOODLEDATA=/tmp/moodledata \
  -v "$PWD/.prueba:/salida" \
  --entrypoint sh sihce-moodle:local -c '
    set -e
    sed -i "s/\$CFG->dbhost    = .localhost.;/\$CFG->dbhost = \"sihce-pg-test\";/" /var/www/html/config.php
    moodle-entrypoint true && mkdir -p /tmp/moodledata && cd /var/www/html
    php admin/cli/install_database.php --agree-license --lang=es --adminuser=admin --adminpass="Prueba-$(date +%s)!" \
      --adminemail=admin@example.com --fullname="Curso avanzado FHIR SIHCE" --shortname="SIHCE FHIR" | tail -3
    php /opt/curso/crear_curso.php --backup
    cp /tmp/moodledata/exportar/*.mbz /salida/
  '
echo "Respaldo de prueba en $PWD/.prueba/"
