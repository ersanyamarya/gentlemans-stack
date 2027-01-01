#!/usr/bin/env bash

# ------------------------------------------------------------------------------
# deploy-cloud-run.sh
#
# Build, publish, and deploy a configured service to Google Cloud Run. Each
# service owns its non-secret environment variables and Secret Manager mapping.
#
# Usage:
#   platforms/gcp/cloud-run/deploy-cloud-run.sh [options] [service]
#
# Options:
#   -h, --help          Show this help message and exit
#   --dry-run           Print the gcloud/docker/pnpm commands instead of running them
#   --skip-secret-sync  Do not change Secret Manager (versions, labels, tags, IAM); require configured secrets to exist
#
# Required settings (environment variables; there are no defaults):
#   PROJECT_ID          Google Cloud project
#   REGION              Cloud Run and Artifact Registry region
#   REPOSITORY          Artifact Registry Docker repository
#   SERVICE             Service name (or pass it as the positional argument)
#
# Optional settings:
#   RUNTIME_SERVICE_ACCOUNT  Runtime identity (default: <service>-runtime@<project>.iam.gserviceaccount.com)
#   SERVICE_CONFIG           Path to the service config (default: services/<service>/cloud-run.config.sh, then apps/<service>/...)
#   ENV_FILE                 Local env file with secret sources (default: <repo>/.env)
#   REPO_ROOT                Project root (default: the nearest folder at or above this one with pnpm-workspace.yaml)
#   IMAGE_TAG                Tag to deploy (default: latest). Any other value is also put on the built image, so a commit SHA gives an immutable tag.
#
# Examples:
#   PROJECT_ID=my-project REGION=us-central1 REPOSITORY=main-registry ./deploy-cloud-run.sh todo-service
#   ./deploy-cloud-run.sh --dry-run todo-service
#
# Notes:
#   - Images come from the core `docker:build` Nx target (scripts/docker/build-docker-image.mjs); this script only pushes and deploys.
#   - Cloud Run publishes linux/amd64 only; multi-platform builds remain opt-in elsewhere.
#   - Service configuration is a bash file that sets SERVICE_PORT, SERVICE_ALLOW_UNAUTHENTICATED, SERVICE_ENV_VARS,
#     SERVICE_SECRET_REFS, SERVICE_FILE_SECRETS, SERVICE_ENV_SECRET_VALUES, SERVICE_SECRET_LABELS, SERVICE_SECRET_TAGS,
#     SERVICE_MIGRATE and SERVICE_DEPLOY_FLAGS (see README.md in this directory).
#   - With SERVICE_MIGRATE=true the new image's migrate.js runs as a Cloud Run job first; a failure stops the deploy.
#   - Secret labels are configured as SECRET_NAME|key=value,key=value entries.
#   - Secret tags are configured as SECRET_NAME|tagValues/123,tagValues/456 entries.
#   - Values are loaded automatically from the repository .env file when present.
#   - Secret values never belong in the service configuration file.
# ------------------------------------------------------------------------------

set -euo pipefail

# =========================
# SIGNAL HANDLING
# =========================

trap 'echo -e "\nAborted by user (Ctrl+C). Exiting."; exit 130' INT

# =========================
# SOURCE UTILITIES
# =========================

# npm links a bin as a symlink, so follow links to the folder that really holds the script.
SCRIPT_PATH="${BASH_SOURCE[0]}"
while [[ -L "$SCRIPT_PATH" ]]; do
   link_dir="$(cd -P "$(dirname "$SCRIPT_PATH")" && pwd)"
   SCRIPT_PATH="$(readlink "$SCRIPT_PATH")"
   [[ "$SCRIPT_PATH" == /* ]] || SCRIPT_PATH="$link_dir/$SCRIPT_PATH"
done
SCRIPT_DIR="$(cd -P "$(dirname "$SCRIPT_PATH")" && pwd)"
LIB_SH="$SCRIPT_DIR/lib.sh"

if [[ ! -f "$LIB_SH" ]]; then
   echo "[ERROR] lib.sh not found in $SCRIPT_DIR. Exiting." >&2
   exit 1
fi
# shellcheck disable=SC1090,SC1091
source "$LIB_SH"
REPO_ROOT="${REPO_ROOT:-$(project_root)}"

# =========================
# ARGUMENT PARSING
# =========================

SERVICE="${SERVICE:-}"
SKIP_SECRET_SYNC="false"
HAS_POSITIONAL_ARG="false"

while [[ $# -gt 0 ]]; do
   case "$1" in
      -h|--help)
         print_help
         exit 0
         ;;
      --dry-run)
         DRY_RUN="true"
         shift
         ;;
      --skip-secret-sync)
         SKIP_SECRET_SYNC="true"
         shift
         ;;
      -*)
         log_error "Unknown option: $1"
         print_help
         exit 1
         ;;
      *)
         if [[ "$HAS_POSITIONAL_ARG" == "true" ]]; then
            log_error "Only one service positional argument is supported."
            print_help
            exit 1
         fi
         SERVICE="$1"
         HAS_POSITIONAL_ARG="true"
         shift
         ;;
   esac
done

# =========================
# MAIN LOGIC
# =========================

PROJECT_ID="${PROJECT_ID:-}"
REGION="${REGION:-}"
REPOSITORY="${REPOSITORY:-}"
require_vars PROJECT_ID REGION REPOSITORY SERVICE
SERVICE_ROOT="services/$SERVICE"
[[ -d "$REPO_ROOT/$SERVICE_ROOT" ]] || SERVICE_ROOT="apps/$SERVICE"
SERVICE_CONFIG="${SERVICE_CONFIG:-$REPO_ROOT/$SERVICE_ROOT/cloud-run.config.sh}"
ARTIFACT_REGISTRY_CLEANUP_POLICY="$SCRIPT_DIR/artifact-registry-cleanup-policy.json"
IMAGE="${REGION}-docker.pkg.dev/${PROJECT_ID}/${REPOSITORY}/${SERVICE}"
RUNTIME_SERVICE_ACCOUNT="${RUNTIME_SERVICE_ACCOUNT:-${SERVICE}-runtime@${PROJECT_ID}.iam.gserviceaccount.com}"
IMAGE_TAG="${IMAGE_TAG:-latest}"

require_commands docker gcloud node pnpm
cd "$REPO_ROOT"

if [[ ! -f "$ARTIFACT_REGISTRY_CLEANUP_POLICY" ]]; then
   log_error "Artifact Registry cleanup policy not found: $ARTIFACT_REGISTRY_CLEANUP_POLICY"
   exit 1
fi

if [[ ! -f "$SERVICE_CONFIG" ]]; then
   log_error "Service configuration not found: $SERVICE_CONFIG"
   log_error "Create it as described in platforms/gcp/cloud-run/README.md (or set SERVICE_CONFIG)."
   exit 1
fi

ENV_FILE="${ENV_FILE:-$REPO_ROOT/.env}"
if [[ "$SKIP_SECRET_SYNC" == "false" && -f "$ENV_FILE" ]]; then
   set -a
   # shellcheck disable=SC1090
   source "$ENV_FILE"
   set +a
   log_info "Loaded deployment values from $ENV_FILE"
else
   if [[ "$SKIP_SECRET_SYNC" == "true" ]]; then
      log_info "Secret sync disabled; local secret sources were not loaded"
   else
      log_warn "No env file found at $ENV_FILE; existing Secret Manager values can still be used"
   fi
fi

# shellcheck source=/dev/null
source "$SERVICE_CONFIG"

SERVICE_PORT="${SERVICE_PORT:-3000}"
SERVICE_ALLOW_UNAUTHENTICATED="${SERVICE_ALLOW_UNAUTHENTICATED:-false}"
SERVICE_ENV_VARS=("${SERVICE_ENV_VARS[@]:-}")
SERVICE_SECRET_REFS=("${SERVICE_SECRET_REFS[@]:-}")
SERVICE_FILE_SECRETS=("${SERVICE_FILE_SECRETS[@]:-}")
SERVICE_ENV_SECRET_VALUES=("${SERVICE_ENV_SECRET_VALUES[@]:-}")
SERVICE_SECRET_LABELS=("${SERVICE_SECRET_LABELS[@]:-}")
SERVICE_SECRET_TAGS=("${SERVICE_SECRET_TAGS[@]:-}")
SERVICE_DEPLOY_FLAGS=("${SERVICE_DEPLOY_FLAGS[@]:-}")
SERVICE_MIGRATE="${SERVICE_MIGRATE:-false}"

secret_exists() {
   query gcloud secrets describe "$1" --project="$PROJECT_ID" >/dev/null 2>&1
}

secret_name_from_ref() {
   local reference="${1#*=}"
   printf '%s\n' "${reference%%:*}"
}

ensure_secret_exists() {
   if ! secret_exists "$1"; then
      log_error "Secret Manager secret was not found after setup: $1"
      exit 1
   fi
}

secret_labels_for() {
   local entry secret_name requested_name
   requested_name="$1"
   for entry in "${SERVICE_SECRET_LABELS[@]}"; do
      [[ -z "$entry" ]] && continue
      secret_name="${entry%%|*}"
      if [[ "$secret_name" == "$requested_name" ]]; then
         printf '%s\n' "${entry#*|}"
         return
      fi
   done
}

apply_secret_labels() {
   local entry secret_name labels
   if [[ "$SKIP_SECRET_SYNC" == "true" ]]; then
      log_info "Skipped secret labels"
      return
   fi
   for entry in "${SERVICE_SECRET_LABELS[@]}"; do
      [[ -z "$entry" ]] && continue
      secret_name="${entry%%|*}"
      labels="${entry#*|}"
      if [[ -z "$labels" ]]; then
         log_error "Labels are missing for configured secret: $secret_name"
         exit 1
      fi
      if secret_exists "$secret_name"; then
         run gcloud secrets update "$secret_name" \
            --project="$PROJECT_ID" \
            --update-labels="$labels" \
            --format=none
      fi
   done
}

apply_secret_tags() {
   local entry secret_name tag_values parent tag_value existing_tags
   if [[ "$SKIP_SECRET_SYNC" == "true" ]]; then
      log_info "Skipped secret tags"
      return
   fi
   for entry in "${SERVICE_SECRET_TAGS[@]}"; do
      [[ -z "$entry" ]] && continue
      secret_name="${entry%%|*}"
      tag_values="${entry#*|}"
      if [[ -z "$tag_values" ]]; then
         log_error "Tag values are missing for configured secret: $secret_name"
         exit 1
      fi
      parent="//secretmanager.googleapis.com/projects/${PROJECT_ID}/secrets/${secret_name}"
      existing_tags="$(query gcloud resource-manager tags bindings list --parent="$parent" --format='value(tagValue)')"
      IFS=',' read -r -a configured_tags <<< "$tag_values"
      for tag_value in "${configured_tags[@]}"; do
         [[ -z "$tag_value" ]] && continue
         if grep -Fqx -- "$tag_value" <<< "$existing_tags"; then
            log_info "Using existing tag binding: $secret_name -> $tag_value"
         else
            run gcloud resource-manager tags bindings create \
               --parent="$parent" \
               --tag-value="$tag_value" >/dev/null
         fi
      done
   done
}

ensure_file_secrets() {
   local entry secret_name file_path
   for entry in "${SERVICE_FILE_SECRETS[@]}"; do
      [[ -z "$entry" ]] && continue
      secret_name="${entry%%|*}"
      file_path="${entry#*|}"
      if [[ "$SKIP_SECRET_SYNC" == "true" ]]; then
         if ! secret_exists "$secret_name"; then
            log_error "Secret does not exist and secret sync is disabled: $secret_name"
            exit 1
         fi
         log_info "Skipped secret sync: $secret_name"
         continue
      fi
      if [[ ! -f "$REPO_ROOT/$file_path" ]]; then
         log_error "Secret seed file not found for $secret_name: $REPO_ROOT/$file_path"
         exit 1
      fi
      if secret_exists "$secret_name"; then
         run gcloud secrets versions add "$secret_name" \
            --project="$PROJECT_ID" \
            --data-file="$REPO_ROOT/$file_path" >/dev/null
         log_info "Updated GCP secret from local file: $secret_name"
      else
         if [[ "$SKIP_SECRET_SYNC" == "true" ]]; then
            log_error "Secret does not exist and secret sync is disabled: $secret_name"
            exit 1
         fi
         create_args=(secrets create "$secret_name" --project="$PROJECT_ID" --data-file="$REPO_ROOT/$file_path")
         labels="$(secret_labels_for "$secret_name")"
         [[ -n "$labels" ]] && create_args+=(--labels="$labels")
         run gcloud "${create_args[@]}"
      fi
   done
}

ensure_env_secrets() {
   local entry env_name secret_name
   for entry in "${SERVICE_ENV_SECRET_VALUES[@]}"; do
      [[ -z "$entry" ]] && continue
      env_name="${entry%%|*}"
      secret_name="${entry#*|}"
      if [[ "$SKIP_SECRET_SYNC" == "true" ]]; then
         if ! secret_exists "$secret_name"; then
            log_error "Secret does not exist and secret sync is disabled: $secret_name"
            exit 1
         fi
         log_info "Skipped secret sync: $secret_name"
         continue
      fi
      if [[ -z "${!env_name:-}" ]]; then
         log_error "Export $env_name before deploying this service."
         exit 1
      fi
      if secret_exists "$secret_name"; then
         run_with_stdin "${!env_name}" gcloud secrets versions add "$secret_name" \
            --project="$PROJECT_ID" \
            --data-file=- >/dev/null
         log_info "Updated GCP secret from .env: $secret_name"
      else
         if [[ "$SKIP_SECRET_SYNC" == "true" ]]; then
            log_error "Secret does not exist and secret sync is disabled: $secret_name"
            exit 1
         fi
         create_args=(secrets create "$secret_name" --project="$PROJECT_ID" --data-file=-)
         labels="$(secret_labels_for "$secret_name")"
         [[ -n "$labels" ]] && create_args+=(--labels="$labels")
         run_with_stdin "${!env_name}" gcloud "${create_args[@]}"
      fi
   done
}

join_by() {
   local delimiter="" separator="$1" value
   shift
   for value in "$@"; do
      [[ -z "$value" ]] && continue
      printf '%s%s' "$delimiter" "$value"
      delimiter="$separator"
   done
}

log_info "Configuring Google Cloud project: $PROJECT_ID"
run gcloud config set project "$PROJECT_ID" >/dev/null
run gcloud services enable run.googleapis.com artifactregistry.googleapis.com secretmanager.googleapis.com

log_info "Ensuring Cloud Run runtime service account exists"
if [[ "$DRY_RUN" == "true" ]] || ! gcloud iam service-accounts describe "$RUNTIME_SERVICE_ACCOUNT" --project="$PROJECT_ID" >/dev/null 2>&1; then
   run gcloud iam service-accounts create "${SERVICE}-runtime" \
      --project="$PROJECT_ID" \
      --display-name="${SERVICE} Cloud Run runtime"
fi

log_info "Applying Artifact Registry cleanup policy"
run gcloud artifacts repositories set-cleanup-policies "$REPOSITORY" \
   --project="$PROJECT_ID" \
   --location="$REGION" \
   --policy="$ARTIFACT_REGISTRY_CLEANUP_POLICY" >/dev/null

ensure_file_secrets
ensure_env_secrets
apply_secret_labels
apply_secret_tags

for secret_ref in "${SERVICE_SECRET_REFS[@]}"; do
   [[ -z "$secret_ref" ]] && continue
   secret_name="$(secret_name_from_ref "$secret_ref")"
   ensure_secret_exists "$secret_name"
   if [[ "$SKIP_SECRET_SYNC" == "true" ]]; then
      log_info "Skipped IAM binding: $secret_name"
      continue
   fi
   run gcloud secrets add-iam-policy-binding "$secret_name" \
      --project="$PROJECT_ID" \
      --member="serviceAccount:$RUNTIME_SERVICE_ACCOUNT" \
      --role="roles/secretmanager.secretAccessor" \
      --format=none
done

log_info "Building and publishing linux/amd64 image for Cloud Run"
run gcloud auth configure-docker "${REGION}-docker.pkg.dev" --quiet
if [[ -f "$REPO_ROOT/$SERVICE_ROOT/package.json" ]]; then
   VERSION="$(node -p "require('${REPO_ROOT}/${SERVICE_ROOT}/package.json').version")"
else
   # A Flutter app: its version is in pubspec.yaml, without the build number after the plus.
   VERSION="$(sed -n 's/^version:[[:space:]]*\([^+[:space:]]*\).*/\1/p' "$REPO_ROOT/$SERVICE_ROOT/pubspec.yaml")"
fi
EXTRA_TAG=""
[[ "$IMAGE_TAG" != "latest" ]] && EXTRA_TAG="$IMAGE_TAG"
run env DOCKER_IMAGE_NAME="$IMAGE" DOCKER_EXTRA_TAG="$EXTRA_TAG" DOCKER_PLATFORMS=linux/amd64 DOCKER_PUSH=true pnpm nx docker:build "$SERVICE" --tui=false

DEPLOY_ARGS=(
   run deploy "$SERVICE"
   --project="$PROJECT_ID"
   --region="$REGION"
   --image="${IMAGE}:${IMAGE_TAG}"
   --service-account="$RUNTIME_SERVICE_ACCOUNT"
   --port="$SERVICE_PORT"
   # A value may hold commas (a list of origins), so gcloud is told to split on another delimiter.
   --set-env-vars="^##^$(join_by "##" "${SERVICE_ENV_VARS[@]}")"
)

if [[ "$SERVICE_ALLOW_UNAUTHENTICATED" == "true" ]]; then
   DEPLOY_ARGS+=(--allow-unauthenticated)
fi

SECRET_REFS_ARG="$(join_by , "${SERVICE_SECRET_REFS[@]}")"
if [[ -n "$SECRET_REFS_ARG" ]]; then
   DEPLOY_ARGS+=(--update-secrets="$SECRET_REFS_ARG")
fi

for flag in "${SERVICE_DEPLOY_FLAGS[@]}"; do
   [[ -n "$flag" ]] && DEPLOY_ARGS+=("$flag")
done

# The same image, settings and secrets as the service. --wait fails when the migration fails, and `set -e` stops here,
# so the old revision keeps serving.
if [[ "$SERVICE_MIGRATE" == "true" ]]; then
   log_info "Running database migrations before the new revision takes traffic"
   MIGRATE_ARGS=(
      run jobs deploy "${SERVICE}-migrate"
      --project="$PROJECT_ID"
      --region="$REGION"
      --image="${IMAGE}:${IMAGE_TAG}"
      --service-account="$RUNTIME_SERVICE_ACCOUNT"
      --command=node
      --args=migrate.js
      --set-env-vars="^##^$(join_by "##" "${SERVICE_ENV_VARS[@]}")"
      --max-retries=0
      --wait
   )
   [[ -n "$SECRET_REFS_ARG" ]] && MIGRATE_ARGS+=(--set-secrets="$SECRET_REFS_ARG")
   run gcloud "${MIGRATE_ARGS[@]}"
fi

log_info "Deploying Cloud Run service"
run gcloud "${DEPLOY_ARGS[@]}"
log_info "Deployment complete: $IMAGE:$IMAGE_TAG (also tagged latest and $VERSION)"
