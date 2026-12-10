#!/usr/bin/env bash
# Moodle del curso en Cloud Run. Cada paso es idempotente; "todo" los corre en orden.
#
#   PROJECT_ID=fhir-in-the-clouds ./deploy.sh todo
#   ./deploy.sh infra | imagen | servicio | instalar | curso | backup | cron | apagar | encender
#
# Recursos: Cloud SQL sihce-moodle-db (Postgres 16, db-f1-micro), bucket privado sihce-moodle-data
# (moodledata, montado con Cloud Storage FUSE), servicio sihce-moodle (0–1 instancias), jobs
# sihce-moodle-instalar / sihce-moodle-curso, Cloud Scheduler sihce-moodle-cron y secretos en Secret Manager.
# Las contraseñas se generan acá y solo viven en Secret Manager; nunca se imprimen.
set -euo pipefail
cd "$(dirname "$0")"

PROJECT_ID="${PROJECT_ID:-fhir-in-the-clouds}"
REGION="${REGION:-southamerica-east1}"
SERVICE=sihce-moodle
SQL=sihce-moodle-db
BUCKET=sihce-moodle-data
MEDIA=sihce-curso-media
SA=sihce-moodle@${PROJECT_ID}.iam.gserviceaccount.com
IMAGE=${REGION}-docker.pkg.dev/${PROJECT_ID}/cloud-run-source-deploy/${SERVICE}
CONN=${PROJECT_ID}:${REGION}:${SQL}
PROJECT_NUMBER=$(gcloud projects describe "$PROJECT_ID" --format 'value(projectNumber)')
WWWROOT=https://${SERVICE}-${PROJECT_NUMBER}.${REGION}.run.app
G="--project $PROJECT_ID --quiet"

secret() {  # secret NOMBRE: lo crea con una contraseña aleatoria si no existe
  if ! gcloud secrets describe "$1" $G >/dev/null 2>&1; then
    openssl rand -base64 30 | tr -d '/+=\n' | head -c 32 | gcloud secrets create "$1" $G --data-file=- --replication-policy=automatic >/dev/null
    echo "  secreto $1 creado"
  fi
  gcloud secrets add-iam-policy-binding "$1" $G --member "serviceAccount:$SA" --role roles/secretmanager.secretAccessor >/dev/null
}

infra() {
  echo "== infraestructura"
  gcloud services enable cloudscheduler.googleapis.com sqladmin.googleapis.com secretmanager.googleapis.com $G
  gcloud iam service-accounts describe "$SA" $G >/dev/null 2>&1 || \
    gcloud iam service-accounts create sihce-moodle $G --display-name "Moodle del curso SIHCE"
  gcloud projects add-iam-policy-binding "$PROJECT_ID" --member "serviceAccount:$SA" --role roles/cloudsql.client --condition=None $G >/dev/null
  gcloud storage buckets describe "gs://$BUCKET" $G >/dev/null 2>&1 || \
    gcloud storage buckets create "gs://$BUCKET" $G --location "$REGION" --uniform-bucket-level-access --public-access-prevention
  gcloud storage buckets add-iam-policy-binding "gs://$BUCKET" $G --member "serviceAccount:$SA" --role roles/storage.objectAdmin >/dev/null
  secret sihce-moodle-db-pass
  secret sihce-moodle-admin-pass
  secret sihce-moodle-cron
  gcloud sql databases describe moodle --instance "$SQL" $G >/dev/null 2>&1 || \
    gcloud sql databases create moodle --instance "$SQL" $G
  if ! gcloud sql users list --instance "$SQL" $G --format 'value(name)' | grep -qx moodle; then
    gcloud sql users create moodle --instance "$SQL" $G --password "$(gcloud secrets versions access latest --secret sihce-moodle-db-pass $G)"
  fi
  # Videos: CORS para que el reproductor de Moodle cargue los subtítulos .vtt del bucket público.
  printf '[{"origin":["*"],"method":["GET","HEAD"],"responseHeader":["Content-Type","Range"],"maxAgeSeconds":3600}]' > /tmp/sihce-cors.json
  gcloud storage buckets update "gs://$MEDIA" $G --cors-file=/tmp/sihce-cors.json >/dev/null && rm /tmp/sihce-cors.json
  for f in ../presentaciones/video/SIHCE-Curso-Dia?-*.srt; do
    case "$f" in *-borrador*|*-d[0-9]*) continue;; esac
    vtt="/tmp/$(basename "${f%.srt}").vtt"
    { printf 'WEBVTT\n\n'; sed -E 's/([0-9]{2}:[0-9]{2}:[0-9]{2}),([0-9]{3})/\1.\2/g' "$f"; } > "$vtt"
    gcloud storage cp "$vtt" "gs://$MEDIA/" $G --content-type=text/vtt --cache-control="public, max-age=3600" >/dev/null && rm "$vtt"
  done
}

imagen() {
  echo "== imagen"
  node ../quiz/build.js >/dev/null
  node preparar-contenido.js
  gcloud builds submit . $G --region "$REGION" --tag "$IMAGE"
}

common_flags() {  # common_flags [secretos extra]
  echo --region "$REGION" --image "$IMAGE" --service-account "$SA" \
    --set-cloudsql-instances "$CONN" \
    --add-volume "name=moodledata,type=cloud-storage,bucket=$BUCKET,mount-options=uid=33;gid=33;file-mode=770;dir-mode=770;implicit-dirs" \
    --add-volume-mount "volume=moodledata,mount-path=/moodledata" \
    --set-env-vars "DB_SOCKET=/cloudsql/$CONN,DB_NAME=moodle,DB_USER=moodle,WWWROOT=$WWWROOT,MOODLEDATA=/moodledata" \
    --set-secrets "DB_PASS=sihce-moodle-db-pass:latest,CRON_PASSWORD=sihce-moodle-cron:latest${1:+,$1}" \
    --memory 1Gi --cpu 1
}

servicio() {
  echo "== servicio"
  # shellcheck disable=SC2046
  gcloud run deploy "$SERVICE" $G $(common_flags) --execution-environment gen2 \
    --allow-unauthenticated --port 8080 --min-instances 0 --max-instances 1 --concurrency 40 --timeout 300
}

job() {  # job NOMBRE SECRETOS_EXTRA COMANDO
  local name=$1 extra=$2; shift 2
  # shellcheck disable=SC2046
  if gcloud run jobs describe "$name" $G --region "$REGION" >/dev/null 2>&1; then
    gcloud run jobs update "$name" $G $(common_flags "$extra") --command sh --args="^~^-c~$*" --task-timeout 3600 --max-retries 0
  else
    gcloud run jobs create "$name" $G $(common_flags "$extra") --command sh --args="^~^-c~$*" --task-timeout 3600 --max-retries 0
  fi
  gcloud run jobs execute "$name" $G --region "$REGION" --wait
}

instalar() {
  echo "== instalación (o actualización) de la base de Moodle"
  job sihce-moodle-instalar ADMIN_PASS=sihce-moodle-admin-pass:latest 'moodle-entrypoint true && cd /var/www/html && (php admin/cli/upgrade.php --non-interactive || php admin/cli/install_database.php --agree-license --lang=es --adminuser=admin --adminpass="$ADMIN_PASS" --adminemail=admin@example.com --fullname="Curso avanzado FHIR SIHCE" --shortname="SIHCE FHIR" --summary="Curso avanzado de implementación de la Guía FHIR SIHCE")'
}

curso() {
  echo "== curso"
  job sihce-moodle-curso "" "moodle-entrypoint true && php /opt/curso/crear_curso.php --reemplazar ${BACKUP:+--backup}"
}

backup() {
  BACKUP=1 curso
  gcloud storage cp "gs://$BUCKET/exportar/SIHCE-FHIR-AV.mbz" ./SIHCE-FHIR-AV.mbz $G
  echo "Respaldo descargado: moodle/SIHCE-FHIR-AV.mbz"
}

cron() {
  echo "== cron (cada 15 minutos)"
  local url="$WWWROOT/admin/cron.php?password=$(gcloud secrets versions access latest --secret sihce-moodle-cron $G)"
  if gcloud scheduler jobs describe sihce-moodle-cron $G --location "$REGION" >/dev/null 2>&1; then
    gcloud scheduler jobs update http sihce-moodle-cron $G --location "$REGION" --schedule '*/15 * * * *' --uri "$url" --http-method GET >/dev/null
  else
    gcloud scheduler jobs create http sihce-moodle-cron $G --location "$REGION" --schedule '*/15 * * * *' --uri "$url" --http-method GET --attempt-deadline 300s >/dev/null
  fi
}

apagar() {  # entre cohortes: sin costo de cómputo; queda el almacenamiento (~USD 2/mes)
  gcloud scheduler jobs pause sihce-moodle-cron $G --location "$REGION"
  gcloud sql instances patch "$SQL" $G --activation-policy NEVER
}

encender() {
  gcloud sql instances patch "$SQL" $G --activation-policy ALWAYS
  gcloud scheduler jobs resume sihce-moodle-cron $G --location "$REGION"
}

case "${1:-}" in
  infra|imagen|servicio|instalar|curso|backup|cron|apagar|encender) "$1" ;;
  todo) infra; imagen; instalar; servicio; curso; cron; echo "Moodle: $WWWROOT  (usuario admin; contraseña: gcloud secrets versions access latest --secret sihce-moodle-admin-pass --project $PROJECT_ID)" ;;
  *) sed -n 2,11p "$0"; exit 1 ;;
esac
