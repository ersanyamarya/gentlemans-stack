# Cloud Run settings for the web build of todo-mobile. Sourced by platforms/gcp/cloud-run/deploy-cloud-run.sh; see its README.
# It has no secrets. The services' addresses are built into the image, so they are exported here for the build.
# Also add the app's address to IAM_SERVICE_TRUSTED_ORIGINS and TODO_SERVICE_TRUSTED_ORIGINS, and to Firebase's authorized
# domains.

export IAM_BASE_URL="${IAM_BASE_URL:?Set IAM_BASE_URL to the public URL of iam-service, ending in /api}"
[[ "$IAM_BASE_URL" == https://* ]] || { echo "[ERROR] IAM_BASE_URL must be an https URL" >&2; exit 1; }
export TODO_BASE_URL="${TODO_BASE_URL:?Set TODO_BASE_URL to the public URL of todo-service, ending in /api}"
[[ "$TODO_BASE_URL" == https://* ]] || { echo "[ERROR] TODO_BASE_URL must be an https URL" >&2; exit 1; }
export WEB_APP_URL="${WEB_APP_URL:-}"

SERVICE_PORT=8080
SERVICE_ALLOW_UNAUTHENTICATED=true
# nginx reads none; the deploy script passes --set-env-vars, which needs one.
SERVICE_ENV_VARS=("APP_RELEASE=${IMAGE_TAG:-latest}")
SERVICE_SECRET_REFS=()
SERVICE_ENV_SECRET_VALUES=()
