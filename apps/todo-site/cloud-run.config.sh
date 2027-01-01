# Cloud Run settings for todo-site. Sourced by platforms/gcp/cloud-run/deploy-cloud-run.sh; see its README.
# It has no secrets. The settings (VITE_*) are built into the pages, so they are exported here for the build.
# Also add the site's address to IAM_SERVICE_TRUSTED_ORIGINS.

# A local .env holds http://localhost addresses, which would be built into the image, so only https is accepted.
export VITE_IAM_URL="${VITE_IAM_URL:?Set VITE_IAM_URL to the public URL of iam-service}"
[[ "$VITE_IAM_URL" == https://* ]] || { echo "[ERROR] VITE_IAM_URL must be an https URL" >&2; exit 1; }
# Always set, so a .env file cannot put the local Auth emulator into the build.
export VITE_FIREBASE_AUTH_EMULATOR_URL=""

SERVICE_PORT=8080
SERVICE_ALLOW_UNAUTHENTICATED=true
# nginx reads none; the deploy script passes --set-env-vars, which needs one.
SERVICE_ENV_VARS=("APP_RELEASE=${IMAGE_TAG:-latest}")
SERVICE_SECRET_REFS=()
SERVICE_ENV_SECRET_VALUES=()
