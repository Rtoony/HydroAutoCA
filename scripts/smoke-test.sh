#!/usr/bin/env bash

set -euo pipefail

FRONTEND_URL="${FRONTEND_URL:-http://127.0.0.1:8080}"
BACKEND_URL="${BACKEND_URL:-http://127.0.0.1:3001}"
PROJECT_NAME="Smoke Test $(date +%Y%m%d%H%M%S)"
JOB_NUMBER="SMOKE-$(date +%H%M%S)"

require_bin() {
  if ! command -v "$1" >/dev/null 2>&1; then
    echo "Missing required command: $1" >&2
    exit 1
  fi
}

require_bin curl
require_bin jq

retry_curl() {
  local attempts=15
  local delay=2
  local try

  for try in $(seq 1 "${attempts}"); do
    if curl -fsS "$@" >/dev/null 2>&1; then
      return 0
    fi
    sleep "${delay}"
  done

  echo "Request failed after ${attempts} attempts: curl $*" >&2
  return 1
}

echo "Checking frontend root: ${FRONTEND_URL}/"
retry_curl "${FRONTEND_URL}/"

echo "Checking backend liveness: ${BACKEND_URL}/api/health/live"
retry_curl "${BACKEND_URL}/api/health/live"
curl -fsS "${BACKEND_URL}/api/health/live" | jq -e '.status == "ok"' >/dev/null

echo "Checking backend readiness: ${BACKEND_URL}/api/health/ready"
retry_curl "${BACKEND_URL}/api/health/ready"
curl -fsS "${BACKEND_URL}/api/health/ready" | jq -e '.status == "ok"' >/dev/null

echo "Checking proxied readiness: ${FRONTEND_URL}/api/health/ready"
retry_curl "${FRONTEND_URL}/api/health/ready"
curl -fsS "${FRONTEND_URL}/api/health/ready" | jq -e '.status == "ok"' >/dev/null

echo "Creating project via backend"
created_project="$(curl -fsS -X POST "${BACKEND_URL}/api/projects" \
  -H 'Content-Type: application/json' \
  -d "{\"projectName\":\"${PROJECT_NAME}\",\"jobNumber\":\"${JOB_NUMBER}\",\"projectAddress\":\"123 Smoke Test Ave\"}")"
project_id="$(printf '%s' "${created_project}" | jq -r '.id')"

if [[ -z "${project_id}" || "${project_id}" == "null" ]]; then
  echo "Failed to create project" >&2
  exit 1
fi

echo "Listing projects via frontend proxy"
curl -fsS "${FRONTEND_URL}/api/projects" | jq -e --arg project_id "${project_id}" 'map(select(.id == $project_id)) | length == 1' >/dev/null

echo "Fetching project via backend"
curl -fsS "${BACKEND_URL}/api/projects/${project_id}" | jq -e --arg project_id "${project_id}" '.id == $project_id' >/dev/null

echo "Updating project via frontend proxy"
curl -fsS -X PATCH "${FRONTEND_URL}/api/projects/${project_id}" \
  -H 'Content-Type: application/json' \
  -d "{\"projectName\":\"${PROJECT_NAME} Updated\",\"jobNumber\":\"${JOB_NUMBER}-2\",\"sheet1Title\":\"SMOKE TEST MAP\"}" \
  | jq -e '.info.projectName | endswith("Updated")' >/dev/null

echo "Creating well via frontend proxy"
curl -fsS -X POST "${FRONTEND_URL}/api/projects/${project_id}/wells" \
  -H 'Content-Type: application/json' \
  -d '{"name":"MW-1","lat":33.1234,"lon":-117.1234,"toc":100.5,"dtw":12.25,"lastSampleDate":"2026-03-08","nitrate":4.2}' \
  | jq -e '(.name == "MW-1") and ((.historical | length) == 1)' >/dev/null

echo "Smoke test passed"
