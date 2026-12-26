#!/usr/bin/env bash

# ------------------------------------------------------------------------------
# cleanup-gcp.sh
#
# Audit Google Cloud cleanup candidates and optionally apply the Artifact Registry
# policy. Destructive repository and secret-version cleanup requires explicit flags.
#
# Usage:
#   platforms/gcp/cloud-run/cleanup-gcp.sh [options]
#
# Options:
#   -h, --help                         Show this help message and exit
#   --dry-run                          Print the mutating gcloud commands instead of running them (read-only audit queries still run)
#   --apply                            Apply the Artifact Registry cleanup policy
#   --delete-untagged-images           Immediately delete eligible untagged image versions
#   --delete-empty-repositories        Delete empty gcf-artifacts repositories
#   --destroy-old-secret-versions      Destroy enabled versions except the newest
#   --project PROJECT_ID               Google Cloud project (or set PROJECT_ID; required)
#   --region REGION                    Artifact Registry region (or set REGION; required)
#   --repository REPOSITORY            Artifact Registry repository (or set REPOSITORY; required)
#   --secret SECRET_NAME               Secret to inspect; may be repeated (or set SECRET_NAMES, space-separated)
#
# Examples:
#   ./cleanup-gcp.sh --project my-project --region us-central1 --repository main-registry
#   ./cleanup-gcp.sh --apply
#   ./cleanup-gcp.sh --destroy-old-secret-versions --secret DATABASE_URI --apply
#   ./cleanup-gcp.sh --delete-empty-repositories --apply
#
# Notes:
#   - Without --apply, this script only reports what would be changed.
#   - Artifact Registry policy cleanup is asynchronous; use --delete-untagged-images
#     with --apply for immediate deletion of untagged images older than seven days.
#   - Firebase-managed Cloud Run services and active images are never deleted.
#   - The newest enabled version is preserved for every selected secret.
#   - Secret versions are only inspected when at least one secret is named.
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
CLEANUP_POLICY="$SCRIPT_DIR/artifact-registry-cleanup-policy.json"

if [[ ! -f "$LIB_SH" ]]; then
   echo "[ERROR] lib.sh not found in $SCRIPT_DIR. Exiting." >&2
   exit 1
fi
# shellcheck disable=SC1090,SC1091
source "$LIB_SH"

# =========================
# ARGUMENT PARSING
# =========================

APPLY="false"
DELETE_UNTAGGED_IMAGES="false"
DELETE_EMPTY_REPOSITORIES="false"
DESTROY_OLD_SECRET_VERSIONS="false"
PROJECT_ID="${PROJECT_ID:-}"
REGION="${REGION:-}"
REPOSITORY="${REPOSITORY:-}"
read -r -a SECRET_NAMES <<< "${SECRET_NAMES:-}"

# pnpm can forward the command separator as a literal argument to shell scripts.
if [[ "${1:-}" == "--" ]]; then
   shift
fi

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
      --apply)
         APPLY="true"
         shift
         ;;
      --delete-untagged-images)
         DELETE_UNTAGGED_IMAGES="true"
         shift
         ;;
      --delete-empty-repositories)
         DELETE_EMPTY_REPOSITORIES="true"
         shift
         ;;
      --destroy-old-secret-versions)
         DESTROY_OLD_SECRET_VERSIONS="true"
         shift
         ;;
      --project)
         [[ $# -ge 2 ]] || { log_error "Missing value for --project"; exit 1; }
         PROJECT_ID="$2"
         shift 2
         ;;
      --region)
         [[ $# -ge 2 ]] || { log_error "Missing value for --region"; exit 1; }
         REGION="$2"
         shift 2
         ;;
      --repository)
         [[ $# -ge 2 ]] || { log_error "Missing value for --repository"; exit 1; }
         REPOSITORY="$2"
         shift 2
         ;;
      --secret)
         [[ $# -ge 2 ]] || { log_error "Missing value for --secret"; exit 1; }
         SECRET_NAMES+=("$2")
         shift 2
         ;;
      -*)
         log_error "Unknown option: $1"
         print_help
         exit 1
         ;;
      *)
         log_error "Unexpected positional argument: $1"
         print_help
         exit 1
         ;;
   esac
done

# =========================
# MAIN LOGIC
# =========================

require_commands gcloud python3 sort

if [[ ! -f "$CLEANUP_POLICY" ]]; then
   log_error "Artifact Registry cleanup policy not found: $CLEANUP_POLICY"
   exit 1
fi

if [[ "$DELETE_UNTAGGED_IMAGES" == "true" && "$APPLY" != "true" ]]; then
   log_error "--delete-untagged-images requires --apply"
   exit 1
fi

require_vars PROJECT_ID REGION REPOSITORY

log_info "Auditing Google Cloud project: $PROJECT_ID"
run gcloud config set project "$PROJECT_ID" >/dev/null

log_info "Artifact Registry cleanup policy: $CLEANUP_POLICY"
if [[ "$APPLY" == "true" ]]; then
   run gcloud artifacts repositories set-cleanup-policies "$REPOSITORY" \
      --project="$PROJECT_ID" \
      --location="$REGION" \
      --policy="$CLEANUP_POLICY" >/dev/null
   log_info "Artifact Registry cleanup policy applied"
else
   log_info "DRY RUN: use --apply to apply the Artifact Registry cleanup policy"
fi

log_info "Checking untagged Docker image versions older than seven days"
image_references="$(gcloud artifacts docker images list \
   "${REGION}-docker.pkg.dev/${PROJECT_ID}/${REPOSITORY}" \
   --include-tags \
   --format=json | python3 -c '
import datetime
import json
import sys

cutoff = datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(days=7)
for image in json.load(sys.stdin):
    if image.get("tags"):
        continue
    updated_at = datetime.datetime.fromisoformat(image["updateTime"].replace("Z", "+00:00"))
    if updated_at < cutoff:
      print(image["package"] + "@" + image["version"])
')"

if [[ -z "$image_references" ]]; then
   log_info "No untagged image versions older than seven days found"
else
   while IFS= read -r image_reference; do
      [[ -z "$image_reference" ]] && continue
      if [[ "$DELETE_UNTAGGED_IMAGES" == "true" ]]; then
         run gcloud artifacts docker images delete \
            "$image_reference" \
            --quiet
         log_info "Deleted untagged image version: $image_reference"
      else
         log_info "DRY RUN: untagged image version eligible for deletion: $image_reference"
      fi
   done <<< "$image_references"
fi

log_info "Checking empty gcf-artifacts repositories"
while IFS= read -r full_name; do
   [[ -z "$full_name" ]] && continue
   location="${full_name#*/locations/}"
   location="${location%%/repositories/*}"
   repository="${full_name##*/repositories/}"
   [[ "$repository" == "gcf-artifacts" ]] || continue
   packages="$(gcloud artifacts packages list \
      --project="$PROJECT_ID" \
      --location="$location" \
      --repository="$repository" \
      --format='value(name)')"
   if [[ -n "$packages" ]]; then
      log_info "Keeping non-empty repository: $location/$repository"
   elif [[ "$DELETE_EMPTY_REPOSITORIES" == "true" && "$APPLY" == "true" ]]; then
      run gcloud artifacts repositories delete "$repository" \
         --project="$PROJECT_ID" \
         --location="$location" \
         --quiet
      log_info "Deleted empty repository: $location/$repository"
   else
      log_info "DRY RUN: empty repository could be deleted: $location/$repository"
   fi
done < <(
   gcloud artifacts repositories list --project="$PROJECT_ID" --format=json |
      python3 -c 'import json, sys; print("\n".join(item["name"] for item in json.load(sys.stdin)))'
)

log_info "Checking selected Secret Manager versions"
for secret_name in ${SECRET_NAMES[@]+"${SECRET_NAMES[@]}"}; do
   if ! gcloud secrets describe "$secret_name" --project="$PROJECT_ID" >/dev/null 2>&1; then
      log_warn "Secret not found: $secret_name"
      continue
   fi

   enabled_versions="$(gcloud secrets versions list "$secret_name" \
      --project="$PROJECT_ID" \
      --filter='state=ENABLED' \
      --format='value(name)' | sort -n)"
   newest_version="$(printf '%s\n' "$enabled_versions" | tail -n 1)"
   if [[ -z "$newest_version" ]]; then
      log_info "No enabled versions found: $secret_name"
      continue
   fi

   while IFS= read -r version; do
      [[ -z "$version" || "$version" == "$newest_version" ]] && continue
      if [[ "$DESTROY_OLD_SECRET_VERSIONS" == "true" && "$APPLY" == "true" ]]; then
         run gcloud secrets versions destroy "$version" \
            --secret="$secret_name" \
            --project="$PROJECT_ID" \
            --quiet
         log_info "Destroyed $secret_name version $version"
      else
         log_info "DRY RUN: would destroy $secret_name version $version (keeping $newest_version)"
      fi
   done <<< "$enabled_versions"

   log_info "Keeping $secret_name version $newest_version"
done

log_info "Cleanup audit complete"
