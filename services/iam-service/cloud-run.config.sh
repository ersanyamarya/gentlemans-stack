# Cloud Run settings for iam-service. Sourced by platforms/gcp/cloud-run/deploy-cloud-run.sh; see its README.
# The deployment-specific values come from the environment, so a deploy fails early when one is missing.
# Secrets are created once by hand in Secret Manager and pinned here by name; their values never go in this file.

SERVICE_PORT=33001
SERVICE_ALLOW_UNAUTHENTICATED=true
# Runs migrate.js from the new image before the new revision takes traffic.
SERVICE_MIGRATE=true
SERVICE_ENV_VARS=(
	"IAM_SERVICE_API_ADDRESS=${IAM_SERVICE_BASE_URL:?Set IAM_SERVICE_BASE_URL to the public URL of this service}"
	"IAM_SERVICE_AUTH_DATABASE_NAME=${IAM_SERVICE_AUTH_DATABASE_NAME:?Set IAM_SERVICE_AUTH_DATABASE_NAME to the sign-in database}"
	"IAM_SERVICE_BASE_URL=${IAM_SERVICE_BASE_URL}"
	"IAM_SERVICE_TRUSTED_ORIGINS=${IAM_SERVICE_TRUSTED_ORIGINS:?Set IAM_SERVICE_TRUSTED_ORIGINS to the web app origin(s), comma-separated}"
	# Cloud Run appends the client's address to X-Forwarded-For. Naming any proxy makes the service read that last entry, so a
	# made-up header cannot put everyone in one rate limit. Behind a load balancer, set its address instead.
	"IAM_SERVICE_TRUSTED_PROXIES=${IAM_SERVICE_TRUSTED_PROXIES:-127.0.0.1}"
	"LOG_LEVEL=info"
	"NODE_ENV=production"
)
SERVICE_SECRET_REFS=(
	# Pinned: rotating it signs everyone out and can break data it encrypted.
	"IAM_SERVICE_AUTH_SECRET=IAM_SERVICE_AUTH_SECRET:1"
	# iam-service's own database user: the only one that can read the sign-in database.
	"MONGO_URI=IAM_SERVICE_MONGO_URI:latest"
)
SERVICE_ENV_SECRET_VALUES=()

# Better Auth's own sign-in: a shared cookie, passkeys and account mails.
SERVICE_ENV_VARS+=(
	"IAM_SERVICE_COOKIE_DOMAIN=${IAM_SERVICE_COOKIE_DOMAIN:?Set IAM_SERVICE_COOKIE_DOMAIN to the parent domain of the three addresses}"
	"IAM_SERVICE_EMAIL_FROM=${IAM_SERVICE_EMAIL_FROM:?Set IAM_SERVICE_EMAIL_FROM to the sender of account mails}"
	# The web app's passkeys must use a domain it is on, and it cannot change once people have them.
	"IAM_SERVICE_PASSKEY_RP_ID=${IAM_SERVICE_PASSKEY_RP_ID:-$IAM_SERVICE_COOKIE_DOMAIN}"
	"IAM_SERVICE_SMTP_HOST=${IAM_SERVICE_SMTP_HOST:?Set IAM_SERVICE_SMTP_HOST to your mail server}"
	"IAM_SERVICE_SMTP_PORT=${IAM_SERVICE_SMTP_PORT:-587}"
	"IAM_SERVICE_WEB_APP_URL=${IAM_SERVICE_WEB_APP_URL:?Set IAM_SERVICE_WEB_APP_URL to the public URL of the web app}"
)
SERVICE_SECRET_REFS+=(
	"IAM_SERVICE_REDIS_URI=IAM_SERVICE_REDIS_URI:latest"
	"IAM_SERVICE_SMTP_PASSWORD=IAM_SERVICE_SMTP_PASSWORD:latest"
	"IAM_SERVICE_SMTP_USER=IAM_SERVICE_SMTP_USER:latest"
)
# Sign-in with a provider, and browser sign-in for an app: each is on when its variables are set where the deploy runs.
for name in IAM_SERVICE_APP_RETURN_ADDRESSES IAM_SERVICE_APPLE_CLIENT_IDS IAM_SERVICE_APPLE_KEY_ID IAM_SERVICE_APPLE_TEAM_ID \
	IAM_SERVICE_DISCORD_CLIENT_ID IAM_SERVICE_GITHUB_CLIENT_ID IAM_SERVICE_GOOGLE_CLIENT_IDS; do
	if [[ -n "${!name:-}" ]]; then SERVICE_ENV_VARS+=("${name}=${!name}"); fi
done
if [[ -n "${IAM_SERVICE_APPLE_CLIENT_IDS:-}" ]]; then
	SERVICE_SECRET_REFS+=("IAM_SERVICE_APPLE_PRIVATE_KEY=IAM_SERVICE_APPLE_PRIVATE_KEY:latest")
fi
if [[ -n "${IAM_SERVICE_DISCORD_CLIENT_ID:-}" ]]; then
	SERVICE_SECRET_REFS+=("IAM_SERVICE_DISCORD_CLIENT_SECRET=IAM_SERVICE_DISCORD_CLIENT_SECRET:latest")
fi
if [[ -n "${IAM_SERVICE_GITHUB_CLIENT_ID:-}" ]]; then
	SERVICE_SECRET_REFS+=("IAM_SERVICE_GITHUB_CLIENT_SECRET=IAM_SERVICE_GITHUB_CLIENT_SECRET:latest")
fi
if [[ -n "${IAM_SERVICE_GOOGLE_CLIENT_IDS:-}" ]]; then
	SERVICE_SECRET_REFS+=("IAM_SERVICE_GOOGLE_CLIENT_SECRET=IAM_SERVICE_GOOGLE_CLIENT_SECRET:latest")
fi
# Mail is queued and sent by a worker in this process, after the response: it needs CPU between requests and one instance.
SERVICE_DEPLOY_FLAGS=("--no-cpu-throttling" "--min-instances=1")
