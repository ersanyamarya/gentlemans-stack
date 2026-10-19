#!/usr/bin/env bash

# ------------------------------------------------------------------------------
# deploy-gcp.sh
#
# Single entry point for deploying to Google Cloud. Today that is the Cloud Run
# service; other targets (for example Firebase Hosting) can be added here.
#
# Usage:
#   platforms/gcp/cloud-run/deploy-gcp.sh [target] [options]
#
# Targets:
#   --cloud-run           Deploy Cloud Run (default)
#   --all                 Deploy every target (currently Cloud Run only)
#
# Options:
#   -h, --help            Show this help message and exit
#   --dry-run             Print the gcloud/docker/pnpm commands instead of running them
#   --skip-secret-sync    Do not read or update Secret Manager versions
#   --service SERVICE     Cloud Run service (or set SERVICE; there is no default)
#
# Settings: PROJECT_ID, REGION and REPOSITORY are required environment variables;
# see deploy-cloud-run.sh --help for all of them.
#
# Examples:
#   ./deploy-gcp.sh --service todo-service
#   ./deploy-gcp.sh --all --service todo-service --dry-run
#
# Notes:
#   - Deployment scripts load the repository .env file automatically.
#   - Existing Secret Manager values receive new versions from configured local sources.
# ------------------------------------------------------------------------------

set -euo pipefail

trap 'echo -e "\nAborted by user (Ctrl+C). Exiting."; exit 130' INT

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LIB_SH="$SCRIPT_DIR/lib.sh"

if [[ ! -f "$LIB_SH" ]]; then
   echo "[ERROR] lib.sh not found in $SCRIPT_DIR. Exiting." >&2
   exit 1
fi
# shellcheck disable=SC1090,SC1091
source "$LIB_SH"

TARGET="cloud-run"
SERVICE="${SERVICE:-}"
SKIP_SECRET_SYNC="false"

while [[ $# -gt 0 ]]; do
   case "$1" in
      -h|--help)
         print_help
         exit 0
         ;;
      --cloud-run)
         TARGET="cloud-run"
         shift
         ;;
      --all)
         TARGET="all"
         shift
         ;;
      --dry-run)
         DRY_RUN="true"
         shift
         ;;
      --skip-secret-sync)
         SKIP_SECRET_SYNC="true"
         shift
         ;;
      --service)
         [[ $# -ge 2 ]] || { log_error "Missing value for --service"; exit 1; }
         SERVICE="$2"
         shift 2
         ;;
      --)
         shift
         ;;
      -*|*)
         log_error "Unknown option: $1"
         print_help
         exit 1
         ;;
   esac
done

require_vars SERVICE

CLOUD_RUN_ARGS=()
if [[ "$DRY_RUN" == "true" ]]; then
   CLOUD_RUN_ARGS+=(--dry-run)
fi
if [[ "$SKIP_SECRET_SYNC" == "true" ]]; then
   CLOUD_RUN_ARGS+=(--skip-secret-sync)
fi
CLOUD_RUN_ARGS+=("$SERVICE")

case "$TARGET" in
   cloud-run)
      exec "$SCRIPT_DIR/deploy-cloud-run.sh" "${CLOUD_RUN_ARGS[@]}"
      ;;
   all)
      "$SCRIPT_DIR/deploy-cloud-run.sh" "${CLOUD_RUN_ARGS[@]}"
      ;;
esac
