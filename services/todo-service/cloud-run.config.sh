# Cloud Run settings for todo-service. Sourced by platforms/gcp/cloud-run/deploy-cloud-run.sh; see its README.
# The three deployment-specific values come from the environment, so a deploy fails early when one is missing.
# Secrets are created once by hand in Secret Manager and pinned here by name; their values never go in this file.

SERVICE_PORT=33002
SERVICE_ALLOW_UNAUTHENTICATED=true
SERVICE_ENV_VARS=(
	"LOG_LEVEL=info"
	"NODE_ENV=production"
	"TODO_SERVICE_API_ADDRESS=${TODO_SERVICE_API_ADDRESS:?Set TODO_SERVICE_API_ADDRESS to the public URL of this service}"
	"TODO_SERVICE_IAM_URL=${TODO_SERVICE_IAM_URL:?Set TODO_SERVICE_IAM_URL to the URL of the IAM service}"
	"TODO_SERVICE_TRUSTED_ORIGINS=${TODO_SERVICE_TRUSTED_ORIGINS:?Set TODO_SERVICE_TRUSTED_ORIGINS to the todo-ui origin(s), comma-separated}"
)
SERVICE_SECRET_REFS=(
	"MONGO_URI=MONGO_URI:latest"
	"TODO_SERVICE_REDIS_URI=TODO_SERVICE_REDIS_URI:latest"
)
SERVICE_ENV_SECRET_VALUES=()
