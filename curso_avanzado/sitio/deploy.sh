#!/usr/bin/env bash
# Genera y publica el sitio del curso en Cloud Run (servicio sihce-curso).
#   PROJECT_ID=fhir-in-the-clouds ./deploy.sh
# Opcionales: REGION (southamerica-east1), SERVICE (sihce-curso), VIDEO_BASE, MOODLE_URL.
set -euo pipefail
cd "$(dirname "$0")"
PROJECT_ID="${PROJECT_ID:?definí PROJECT_ID}"
REGION="${REGION:-southamerica-east1}"
SERVICE="${SERVICE:-sihce-curso}"

node ../quiz/build.js
node build.js
gcloud run deploy "$SERVICE" --project "$PROJECT_ID" --region "$REGION" --source . \
  --allow-unauthenticated --port 8080 --cpu 1 --memory 256Mi \
  --min-instances 0 --max-instances 3 --concurrency 200 --quiet
gcloud run services describe "$SERVICE" --project "$PROJECT_ID" --region "$REGION" --format 'value(status.url)'
