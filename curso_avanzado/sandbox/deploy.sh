#!/usr/bin/env bash
# Despliegue del sandbox SIHCE en Google Cloud Run (build desde el código fuente con Cloud Build).
#
# Uso:
#   PROJECT_ID=mi-proyecto ./deploy.sh                 # almacenamiento en memoria
#   PROJECT_ID=mi-proyecto STORAGE=firestore ./deploy.sh   # base Firestore propia "sihce-sandbox"
#
# Variables opcionales: REGION (default southamerica-east1, São Paulo), SERVICE (default sihce-sandbox),
# ADMIN_TOKEN (habilita /admin/reset y /admin/seed; si no se define se genera uno), MIN_INSTANCES (default 1).
set -euo pipefail

: "${PROJECT_ID:?Definir PROJECT_ID}"
REGION="${REGION:-southamerica-east1}"
SERVICE="${SERVICE:-sihce-sandbox}"
STORAGE="${STORAGE:-memory}"
MIN_INSTANCES="${MIN_INSTANCES:-1}"
FIRESTORE_DATABASE="${FIRESTORE_DATABASE:-sihce-sandbox}"
SA_NAME="${SA_NAME:-sihce-sandbox}"
ADMIN_TOKEN="${ADMIN_TOKEN:-$(openssl rand -hex 16)}"

cd "$(dirname "$0")"

gcloud config set project "$PROJECT_ID" >/dev/null
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com

# Cuenta de servicio dedicada (sin permisos salvo los que se otorgan abajo).
SA_EMAIL="${SA_NAME}@${PROJECT_ID}.iam.gserviceaccount.com"
if ! gcloud iam service-accounts describe "$SA_EMAIL" >/dev/null 2>&1; then
  gcloud iam service-accounts create "$SA_NAME" --display-name "SIHCE sandbox (curso)"
fi

EXTRA_ENV=""
if [[ "$STORAGE" == "firestore" ]]; then
  gcloud services enable firestore.googleapis.com
  # Base con nombre propio: no ocupa la base "(default)" del proyecto.
  if ! gcloud firestore databases describe --database="$FIRESTORE_DATABASE" >/dev/null 2>&1; then
    gcloud firestore databases create --database="$FIRESTORE_DATABASE" --location="$REGION" --type=firestore-native
  fi
  # Acceso de la cuenta del servicio solo a esa base.
  gcloud projects add-iam-policy-binding "$PROJECT_ID" \
    --member="serviceAccount:${SA_EMAIL}" --role="roles/datastore.user" \
    --condition="expression=resource.name=='projects/${PROJECT_ID}/databases/${FIRESTORE_DATABASE}',title=sihce-sandbox-db" >/dev/null
  EXTRA_ENV=",FIRESTORE_DATABASE=${FIRESTORE_DATABASE}"
fi

# max-instances=1: el estado vive en memoria (con Firestore como respaldo). Una sola instancia
# garantiza que todos los alumnos vean el mismo índice.
gcloud run deploy "$SERVICE" \
  --source . \
  --region "$REGION" \
  --service-account "$SA_EMAIL" \
  --allow-unauthenticated \
  --min-instances "$MIN_INSTANCES" \
  --max-instances 1 \
  --concurrency 80 \
  --cpu 1 --memory 512Mi \
  --timeout 60 \
  --set-env-vars "STORAGE=${STORAGE},VALIDATION_MODE=strict,ADMIN_TOKEN=${ADMIN_TOKEN}${EXTRA_ENV}"

URL="$(gcloud run services describe "$SERVICE" --region "$REGION" --format='value(status.url)')"
# URL canónica: todas las Location (repositorio /dominio, Proxy) se emiten con este host.
# Si se usa un dominio propio o la otra URL de Cloud Run, agregarla en SANDBOX_HOSTS
# (separador ";" en gcloud: --update-env-vars "^;^SANDBOX_HOSTS=a.run.app,b.example.org").
gcloud run services update "$SERVICE" --region "$REGION" \
  --update-env-vars "PUBLIC_BASE_URL=${URL}" >/dev/null

echo
echo "Sandbox desplegado: ${URL}"
echo "  Base FHIR:        ${URL}/fhir"
echo "  Base estilo X-BA: ${URL}/r1/DEV/GOB/005/PROV-SIHCE-QA"
echo "  ADMIN_TOKEN:      ${ADMIN_TOKEN}   (guardarlo: reset con curl -X POST -H 'X-Admin-Token: ...' ${URL}/admin/reset)"
echo
echo "Datos demo para clase:  curl -X POST -H 'X-Admin-Token: ${ADMIN_TOKEN}' ${URL}/admin/seed"
