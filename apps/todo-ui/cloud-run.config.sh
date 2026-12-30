# Cloud Run settings for todo-ui. Sourced by platforms/gcp/cloud-run/deploy-cloud-run.sh; see its README.
# It has no secrets. The browser's settings (VITE_*) are built into the image, so they are exported here for the build.
#
# The sign-in cookie reaches every address only when they are https and share a parent domain (*.run.app cannot). With:
#   web app        https://app.example.com
#   iam-service    https://auth.example.com
#   todo-service   https://api.example.com
# set:
#   IAM_SERVICE_COOKIE_DOMAIN=example.com
#   IAM_SERVICE_TRUSTED_ORIGINS=https://app.example.com
#   IAM_SERVICE_WEB_APP_URL=https://app.example.com
#   TODO_SERVICE_TRUSTED_ORIGINS=https://app.example.com

# A local .env holds http://localhost addresses, which would be built into the image, so only https is accepted.
export VITE_IAM_SERVICE_URL="${VITE_IAM_SERVICE_URL:?Set VITE_IAM_SERVICE_URL to the public URL of iam-service}"
[[ "$VITE_IAM_SERVICE_URL" == https://* ]] || { echo "[ERROR] VITE_IAM_SERVICE_URL must be an https URL" >&2; exit 1; }
export VITE_TODO_SERVICE_URL="${VITE_TODO_SERVICE_URL:?Set VITE_TODO_SERVICE_URL to the public URL of todo-service}"
[[ "$VITE_TODO_SERVICE_URL" == https://* ]] || { echo "[ERROR] VITE_TODO_SERVICE_URL must be an https URL" >&2; exit 1; }
# Empty turns browser telemetry off. Always set, so a .env file cannot put a local Collector into the build.
export VITE_OTEL_COLLECTOR_URL="${WEB_APP_OTEL_COLLECTOR_URL:-}"
[[ "${IMAGE_TAG:-latest}" == "latest" ]] || export VITE_RELEASE="$IMAGE_TAG"

SERVICE_PORT=3000
SERVICE_ALLOW_UNAUTHENTICATED=true
SERVICE_ENV_VARS=(
	"IAM_SERVICE_URL=${VITE_IAM_SERVICE_URL}" # The server render asks it who is signed in.
	"NODE_ENV=production"
)
SERVICE_SECRET_REFS=()
SERVICE_ENV_SECRET_VALUES=()
