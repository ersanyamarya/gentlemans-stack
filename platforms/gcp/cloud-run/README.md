# platforms/gcp/cloud-run

Deploy a stack service to Google Cloud Run. Bash scripts around `gcloud`, published as `@gentlemans-stack/cloud-run`. Nothing in
the core imports them. The core stays cloud-free: images are built by the core `docker:build` Nx target
(`scripts/docker/build-docker-image.mjs`), and these scripts only log in to Artifact Registry, push, and deploy.

Cloud Run is a ready-made option, not a requirement. The services and the web app ship as Dockerfiles, built with
`pnpm nx docker:build <name>`, that run on any Docker host. Another host needs its own deploy settings, secrets and migration step.

## Install

```bash
pnpm add -D @gentlemans-stack/cloud-run
```

The stack packages are released together; upgrade them together.

Install `gcloud` and sign in to the project, and run Docker. The scripts also need `node`, `pnpm` and `python3`.

| File | Purpose |
| --- | --- |
| `deploy-cloud-run.sh` | Build, push and deploy one service; sync its secrets into Secret Manager |
| `deploy-gcp.sh` | One entry point over the deploy targets (today Cloud Run only) |
| `cleanup-gcp.sh` | Audit, and with explicit flags apply, Artifact Registry and Secret Manager cleanup |
| `artifact-registry-cleanup-policy.json` | Policy applied on each deploy: delete untagged images older than seven days |
| `lib.sh` | Logging, required-setting checks, the `--dry-run` wrappers (sourced by the three scripts) |

## API

Installed from npm, `@gentlemans-stack/cloud-run` adds three bins: `deploy-cloud-run`, `deploy-gcp` and `cleanup-gcp`. They take
the options of the scripts of the same name below, and work on the project they are run in: the nearest folder with
`pnpm-workspace.yaml`, or `REPO_ROOT`.

## Settings

Nothing is defaulted to a project, region or service. Set these in the environment (or a `.env`; see below) and run from
anywhere.

| Variable | Used by | Meaning |
| --- | --- | --- |
| `PROJECT_ID` | all | Google Cloud project (required) |
| `REGION` | all | Cloud Run and Artifact Registry region (required) |
| `REPOSITORY` | all | Artifact Registry Docker repository; images are `<REGION>-docker.pkg.dev/<PROJECT_ID>/<REPOSITORY>/<service>` (required) |
| `SERVICE` | deploy | Service name, or the positional argument / `--service` (required) |
| `RUNTIME_SERVICE_ACCOUNT` | deploy | Runtime identity (default `<service>-runtime@<PROJECT_ID>.iam.gserviceaccount.com`, created if missing) |
| `SERVICE_CONFIG` | deploy | Path to the service config (default `services/<service>/cloud-run.config.sh`, then `apps/<service>/...`) |
| `ENV_FILE` | deploy | Local file with secret sources (default `<repo>/.env`) |
| `REPO_ROOT` | deploy | Workspace root (default: the nearest folder at or above the current one with `pnpm-workspace.yaml`) |
| `IMAGE_TAG` | deploy | Tag to deploy (default `latest`); any other value, such as a commit SHA, is also put on the built image |
| `SECRET_NAMES` | cleanup | Space-separated secrets to inspect (or repeat `--secret`); none means secret versions are skipped |
| `DRY_RUN` | all | `true` is the same as `--dry-run` |

`cleanup-gcp.sh` also takes `--project`, `--region`, `--repository`.

## Usage

With the package installed, run the bins with `pnpm exec`:

```bash
export PROJECT_ID=my-project REGION=us-central1 REPOSITORY=main-registry
pnpm exec deploy-cloud-run --dry-run todo-service   # print the gcloud/docker/pnpm commands
pnpm exec deploy-cloud-run todo-service             # build, push, deploy
pnpm exec deploy-gcp --all --service todo-service
pnpm exec cleanup-gcp                               # report only
pnpm exec cleanup-gcp --apply --delete-untagged-images
```

From a checkout, the same scripts are in `platforms/gcp/cloud-run/` (`deploy-cloud-run.sh`, `deploy-gcp.sh`, `cleanup-gcp.sh`).
Run any script with `--help` for its options.

`--dry-run` prints every mutating `gcloud` command and the `pnpm nx docker:build` call prefixed with `[dry-run]`, and skips
read-only queries (secret existence, tag bindings); it assumes configured secrets already exist. In `cleanup-gcp.sh` the
audit queries still run for real (the script is an audit) and only the mutating commands are printed.

Prerequisites: `gcloud` signed in to the project, Docker running, `node`, `pnpm`, and `python3` for the cleanup script.
After adding a runtime import to a service, run `pnpm sync:deploy-deps <service>` first: the bundle keeps npm packages
external, and a missing one crashes the container with `MODULE_NOT_FOUND`.

## What a deploy does

1. Enables the Run, Artifact Registry and Secret Manager APIs and ensures the runtime service account exists.
2. Applies the Artifact Registry cleanup policy to `REPOSITORY` (the repository must already exist).
3. Syncs secrets (skipped with `--skip-secret-sync`): adds a version from each local source, creates missing secrets, applies
   labels and tags, and grants the runtime account `roles/secretmanager.secretAccessor` on every referenced secret.
4. Logs Docker in to Artifact Registry and runs `pnpm nx docker:build <service>` with `DOCKER_IMAGE_NAME`, `DOCKER_PLATFORMS=linux/amd64`
   and `DOCKER_PUSH=true`; the image is tagged `latest` and the package version.
5. With `SERVICE_MIGRATE=true`, runs the new image's `migrate.js` as the Cloud Run job `<service>-migrate`, with the service's
   settings and secrets, and waits. A failed migration stops the deploy. The old revision serves while it runs, so a
   migration must keep working with the old code.
6. Runs `gcloud run deploy`. A revision that fails to start never gets traffic, so the old one keeps serving.

## Service config

Each service owns `cloud-run.config.sh`, a bash file sourced by the deploy script. It sets only non-secret values:

| Variable | Meaning |
| --- | --- |
| `SERVICE_PORT` | Container port (default `3000`) |
| `SERVICE_ALLOW_UNAUTHENTICATED` | `true` to pass `--allow-unauthenticated` (default `false`) |
| `SERVICE_ENV_VARS` | Array of `NAME=value` plain env vars |
| `SERVICE_SECRET_REFS` | Array of `TARGET=SECRET:VERSION` for `--update-secrets`; `TARGET` is an env var name, or a path (`/secrets/key.json=SECRET:latest`) to mount a file |
| `SERVICE_ENV_SECRET_VALUES` | Array of `ENV_NAME\|SECRET_NAME`: a new version of `SECRET_NAME` is added from `$ENV_NAME` in the environment or `.env` |
| `SERVICE_FILE_SECRETS` | Array of `SECRET_NAME\|relative/path`: a new version is added from that file in the repo (gitignored) |
| `SERVICE_SECRET_LABELS` | Array of `SECRET_NAME\|key=value,key=value` |
| `SERVICE_SECRET_TAGS` | Array of `SECRET_NAME\|tagValues/123,tagValues/456` |
| `SERVICE_MIGRATE` | `true` to run `migrate.js` from the image before the deploy (default `false`) |
| `SERVICE_DEPLOY_FLAGS` | Array of further flags for `gcloud run deploy`, such as `--min-instances=1` |

```bash
SERVICE_PORT=33003
SERVICE_ALLOW_UNAUTHENTICATED=true
SERVICE_ENV_VARS=("NODE_ENV=production" "LOG_LEVEL=info")
SERVICE_SECRET_REFS=("DATABASE_URI=DATABASE_URI:latest")
SERVICE_ENV_SECRET_VALUES=("DATABASE_URI|DATABASE_URI")
```

`pnpm nx g @gentlemans-stack/nx-plugin:deployable-service <name> --platform=gcp --deploy=cloud-run` writes this file for the
service (port 33003, not public, `NODE_ENV`/`LOG_LEVEL`, and the Mongo URI as a secret when the service has a database) and adds a
`deploy` target, so `PROJECT_ID=... REGION=... REPOSITORY=... pnpm nx deploy <name> [--dry-run]` runs `deploy-cloud-run.sh`. Without
`--deploy=cloud-run` the generator writes nothing (the core assumes no cloud host); copy the shape above into the service. Secret values never go in the config; a secret you do not want a deploy to rotate (an encryption key, say) stays out
of `SERVICE_ENV_SECRET_VALUES` and is pinned by version in `SERVICE_SECRET_REFS` (`KEY=KEY:1`), created once by hand:

```bash
openssl rand -base64 32 | gcloud secrets create BROKER_SECRET_KEY --project="$PROJECT_ID" --replication-policy=automatic --data-file=-
```

Keep an offline copy of such a key, never destroy a Secret Manager version that data was encrypted with, and give only project
owners `secretmanager.versions.destroy`; the runtime account gets `secretAccessor` only, which the deploy script grants.

To check production secrets match your local files without printing values, compare hashes:

```bash
bash -c 'set -a; source .env; set +a; for s in DATABASE_URI; do [ "$(gcloud secrets versions access latest --secret=$s | shasum -a 256)" = "$(printf "%s" "${!s}" | shasum -a 256)" ] && echo "$s match" || echo "$s DIFFERENT"; done'
```

## The three services of the stack

`services/iam-service`, `services/todo-service` and `apps/todo-ui` each have a `cloud-run.config.sh`. Deploy them in that
order: the others call iam-service. See what a deploy would do with `--dry-run --skip-secret-sync`. The second flag matters on a
developer machine: without it the script loads `.env`, whose local addresses replace the ones you exported.

### Addresses

The browser sends the sign-in cookie only to hosts under one parent domain, so give each a custom domain, for example
`app.example.com` (web), `auth.example.com` (iam-service) and `api.example.com` (todo-service). `*.run.app` addresses cannot
share a cookie. Use a Cloud Run domain mapping or a load balancer, not Firebase Hosting rewrites, which drop the cookie.

| Variable | Value in the example |
| --- | --- |
| `IAM_SERVICE_BASE_URL`, `VITE_IAM_SERVICE_URL`, `TODO_SERVICE_IAM_URL` | `https://auth.example.com` |
| `TODO_SERVICE_API_ADDRESS`, `VITE_TODO_SERVICE_URL` | `https://api.example.com` |
| `IAM_SERVICE_TRUSTED_ORIGINS`, `TODO_SERVICE_TRUSTED_ORIGINS`, `IAM_SERVICE_WEB_APP_URL` | `https://app.example.com` |
| `IAM_SERVICE_COOKIE_DOMAIN` | `example.com` |
| `IAM_SERVICE_AUTH_DATABASE_NAME` | `gentlemans-stack-auth` (see [database users](https://github.com/ersanyamarya/gentlemans-stack/blob/main/docs/database-users.md)) |
| `IAM_SERVICE_EMAIL_FROM`, `IAM_SERVICE_SMTP_HOST` | your sender and mail server |

Optional: `IAM_SERVICE_SMTP_PORT` (587), `IAM_SERVICE_PASSKEY_RP_ID` (the cookie domain; it cannot change once people have
passkeys), `IAM_SERVICE_TRUSTED_PROXIES` (change it behind a load balancer, to its address) and `WEB_APP_OTEL_COLLECTOR_URL`.

Secrets, created once by hand: `IAM_SERVICE_AUTH_SECRET` (version 1 is pinned), `IAM_SERVICE_MONGO_URI`,
`IAM_SERVICE_REDIS_URI`, `IAM_SERVICE_SMTP_USER`, `IAM_SERVICE_SMTP_PASSWORD`, `MONGO_URI` and `TODO_SERVICE_REDIS_URI`.
MongoDB must be a replica set or Atlas, and Redis must be reachable from Cloud Run. iam-service sends mail from a worker in its
own process, so it keeps one instance running with CPU always allocated, which is billed while idle.

A project with Firebase sign-in needs no mail, cookie or web settings, and no `IAM_SERVICE_REDIS_URI` or SMTP secrets. It needs
`IAM_SERVICE_FIREBASE_PROJECT_ID`.

No part of this has run against a real Google Cloud project. It is checked by dry run only.

## Deploying from GitHub Actions

`.github/workflows/deploy-cloud-run.yml` deploys one service or the web app from the Actions tab. It signs in with Workload Identity
Federation, so no key file exists, builds the image tagged with the commit SHA, and runs this script with
`--skip-secret-sync`. Secrets must already exist in Secret Manager: CI never reads a local `.env`. The job runs in the
GitHub environment `production`, which needs a reviewer's approval. Run it with `dry_run` on first (the default) and read
the printed commands.

Set up Google Cloud once. Replace the values, and use your own repository as `GITHUB_REPO`.

```bash
export PROJECT_ID=my-project GITHUB_REPO=my-owner/my-repo SERVICE=todo-service REGION=us-central1 REPOSITORY=main-registry
export PROJECT_NUMBER="$(gcloud projects describe "$PROJECT_ID" --format='value(projectNumber)')"
export DEPLOYER="github-deployer@${PROJECT_ID}.iam.gserviceaccount.com"

# 1. A pool and a provider that trust only this repository's production environment.
gcloud iam workload-identity-pools create github --project="$PROJECT_ID" --location=global --display-name="GitHub Actions"
gcloud iam workload-identity-pools providers create-oidc github-repo --project="$PROJECT_ID" --location=global \
  --workload-identity-pool=github --display-name="GitHub repository" \
  --issuer-uri="https://token.actions.githubusercontent.com" \
  --attribute-mapping="google.subject=assertion.sub,attribute.repository=assertion.repository" \
  --attribute-condition="assertion.sub == 'repo:${GITHUB_REPO}:environment:production'"

# 2. The service account the workflow acts as, and permission for the pool to use it.
gcloud iam service-accounts create github-deployer --project="$PROJECT_ID" --display-name="GitHub Actions deployer"
gcloud iam service-accounts add-iam-policy-binding "$DEPLOYER" --project="$PROJECT_ID" --role=roles/iam.workloadIdentityUser \
  --member="principalSet://iam.googleapis.com/projects/${PROJECT_NUMBER}/locations/global/workloadIdentityPools/github/attribute.repository/${GITHUB_REPO}"

# 3. What the deploy script does, and no more: deploy Cloud Run, push images and set the cleanup policy, enable the
#    APIs, look up (not create) the runtime service account, and check that the secrets exist (not read their values).
for role in roles/run.admin roles/serviceusage.serviceUsageAdmin roles/iam.serviceAccountViewer roles/secretmanager.viewer; do
  gcloud projects add-iam-policy-binding "$PROJECT_ID" --member="serviceAccount:${DEPLOYER}" --role="$role" --condition=None
done
gcloud artifacts repositories add-iam-policy-binding "$REPOSITORY" --project="$PROJECT_ID" --location="$REGION" \
  --member="serviceAccount:${DEPLOYER}" --role=roles/artifactregistry.repoAdmin

# 4. The runtime service account, once by hand, and permission for the deployer to deploy as it.
gcloud iam service-accounts create "${SERVICE}-runtime" --project="$PROJECT_ID" --display-name="${SERVICE} Cloud Run runtime"
gcloud iam service-accounts add-iam-policy-binding "${SERVICE}-runtime@${PROJECT_ID}.iam.gserviceaccount.com" \
  --project="$PROJECT_ID" --member="serviceAccount:${DEPLOYER}" --role=roles/iam.serviceAccountUser

# 5. The secrets the service config names (todo-service: MONGO_URI and TODO_SERVICE_REDIS_URI), created once, and access for
#    the runtime account. Set each variable to the production value first.
for secret in MONGO_URI TODO_SERVICE_REDIS_URI; do
  printf '%s' "${!secret}" | gcloud secrets create "$secret" --project="$PROJECT_ID" --replication-policy=automatic --data-file=-
  gcloud secrets add-iam-policy-binding "$secret" --project="$PROJECT_ID" \
    --member="serviceAccount:${SERVICE}-runtime@${PROJECT_ID}.iam.gserviceaccount.com" --role=roles/secretmanager.secretAccessor
done
```

Repeat steps 4 and 5 for `iam-service` and `todo-ui` (which has no secrets), with the secrets [above](#addresses).

Then set the repository variable `CLOUD_RUN_DEPLOY_ENABLED` to `true` (the workflow skips its job otherwise), and in GitHub, under Settings, Environments, create `production` with yourself as a required reviewer and deployment
branch `main`. Add these environment variables (none is a credential):

| Variable | Value |
| --- | --- |
| `GCP_WORKLOAD_IDENTITY_PROVIDER` | `projects/<PROJECT_NUMBER>/locations/global/workloadIdentityPools/github/providers/github-repo` |
| `GCP_DEPLOY_SERVICE_ACCOUNT` | the `DEPLOYER` address above |
| `PROJECT_ID`, `REGION`, `REPOSITORY` | the same values as the settings table |
| The settings under [Addresses](#addresses) | the values each `cloud-run.config.sh` reads |

Roll back by sending traffic to an earlier revision:

```bash
gcloud run revisions list --service=todo-service --region="$REGION"
gcloud run services update-traffic todo-service --region="$REGION" --to-revisions=<previous-revision>=100
```

## Cleanup

`cleanup-gcp.sh` without flags only reports: untagged images older than seven days, empty `gcf-artifacts` repositories, and old
enabled versions of the named secrets. Destructive actions need `--apply` plus the specific flag (`--delete-untagged-images`,
`--delete-empty-repositories`, `--destroy-old-secret-versions`). The newest enabled secret version and tagged images are never
touched. The registry policy itself is asynchronous; `--delete-untagged-images --apply` deletes eligible images immediately.

## Firebase Hosting in front (optional)

Cloud Run domain mappings are unavailable in some regions (they did not work in `europe-west3`). The workaround is Firebase
Hosting sites that rewrite every request to the Cloud Run service, with the custom domain on the Hosting site. The Hosting config
names only the service, so a Cloud Run redeploy needs no Hosting deploy; run `firebase deploy --only hosting` only when the
`hosting` block of `firebase.json` changes. Keep the Hosting `public` directory empty so no static file shadows a route. Limits
of the hop: requests time out after 60 seconds (Hosting's limit, not Cloud Run's); headers such as `Authorization` pass through
but cookies other than `__session` are stripped; the CDN caches only responses with a public `Cache-Control`. A server calling
another service server to server can use the `run.app` URL and skip the hop. Hosting is not scripted here.

## Firebase credentials for the backend

For `platforms/gcp/auth-firebase/admin`, the service account key for the Firebase project lives gitignored at the repository
root (path overridable in the service's own config) and is mounted from Secret Manager as a file via `SERVICE_FILE_SECRETS` and
a path-style entry in `SERVICE_SECRET_REFS`. Never commit it. The `/jwks` provider needs no key.

## Porting to `.mjs` later

The repo prefers plain-Node scripts (see the `script-writer` skill). A port would: replace `lib.sh`'s `run`/`query` with one
`runCommand(argv)` over `execFileSync`; replace the `cloud-run.config.sh` bash arrays with an exported object in a
`cloud-run.config.mjs` (the one real change for services); replace the `python3` JSON filtering in `cleanup-gcp.sh` with
`JSON.parse`; and use `scripts/lib/help.mjs` for `--help`. The `gcloud` argument lists carry over unchanged.
