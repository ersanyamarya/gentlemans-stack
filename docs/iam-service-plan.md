# IAM service implementation plan

A new `services/iam-service` owns identity and access for the stack. Better Auth handles sign-up, sign-in, cookie-based
database sessions (with the `bearer` plugin for non-browser callers) and the application-wide admin role. Our own
Mongoose packages handle tenants, memberships, invitations and per-tenant roles. When every regular phase is done:

- `todo-service` verifies callers by asking IAM for their session.
- `libs/auth` offers `requireTenantRole(...)`.
- `apps/todo-ui` has a working cookie-session login.
- `/docs` on the IAM service shows both the Better Auth endpoints and our own.

The optional last phases add login to `apps/todo-mobile`, an `--auth` flag on the `deployable-service` generator, and
JWTs for service-to-service calls as a future option.

## How to use this plan

- One phase per coordinator session, in order. Tick a task's box (`[ ]` → `[x]`) in the commit that finishes it.
- Branching: work directly on the current branch, `main`. Create no branches and no worktrees. Commit at the end of
  each phase once its Done when checks pass, and only after asking the user. Never push unless asked.
- **Model column:** Haiku 5.5 mechanical, Sonnet 5.5 normal implementation, Opus 5.5 only for:
  - Phase 1, server-setup auth mount and OpenAPI merge: every service is built on `serviceServerApp`, and a wrong
    route order or a broken spec merge fails silently for all of them.
  - Phase 1, spike findings in `docs/learnings.md`: every later phase builds on these verified facts, and a wrong one
    spreads into all of them.
  - Phase 2, Better Auth security config: secrets, cookies, session cache, rate limits on sign-in and reset, and email
    callbacks that must never log a token or URL.
  - Phase 3, session AuthProvider: it is the permission boundary todo-service trusts, and a caching or mapping bug lets
    a revoked or wrong session through.
  - Phase 4, `requireTenantRole`: a permission boundary in the shared auth lib; a bug grants tenant access silently.
  - Phase 5, invitation accept flow: it turns a secret token into a membership with a role.
  - Phase 6, browser token path: choosing how the browser's session reaches todo-service decides where a session token
    can leak (script-readable storage or not).
  - Phase 7, security review: catching auth mistakes across the whole diff is costly to miss and hard to review.
  - Phase 10, JWT claims and issuer config: once services verify locally, the `roles` claim and `iss`/`aud`/TTL are
    the whole permission boundary.
- **The coordinator runs on Sonnet 5.5 and never switches model** (the prompt cache is per model). Sonnet 5.5 rows run inline.
- **Haiku 5.5 and Opus 5.5 rows run as subagents** with the Agent tool's `model` set. The brief must stand alone: task
  row, files, "Done when" check and, for Opus 5.5, its reason. The coordinator reviews the diff, runs
  `pnpm nx affected -t typecheck test` and `pnpm check`, then ticks the box.
- **Batch:** consecutive Haiku 5.5 rows on nearby files go to one subagent; a lone one-file Haiku 5.5 row runs inline.
  Subagents on the same files run one after another.
- A task runs in its own session (`start_session` with `model`, or `claude --model <id>`) only if the user wants to
  steer it.
- Ask before going beyond a phase's tasks. Log decisions and surprises in "Decisions log".

## Ground rules

- Runtime: Nx + pnpm monorepo, TypeScript services on Hono + oRPC (`libs/server-setup`), Mongoose 9 through
  `connectors/mongodb-connector` (`createMongoDBConnector` returns a Mongoose `Connection` via `getConnection()`).
  New external packages (`better-auth`, and `mongodb` only if imported directly) go in the `pnpm-workspace.yaml`
  catalog and the root `package.json` `devDependencies` as `catalog:`. If `mongodb` is imported directly, pin it to the
  version Mongoose 9 already depends on.
- Auth model: the default is Better Auth's own database sessions. Browsers carry the session cookie. Non-browser callers
  and service calls send the session token as `Authorization: Bearer <token>` (the `bearer` plugin). Other services
  verify a caller by calling IAM's get-session endpoint through a session `AuthProvider` with a short cache.
  `libs/auth/src/authenticate.middleware.ts` stays bearer-only and unchanged, and `createJwtAuthProvider` is not used
  until the optional Phase 10.
- Conventions from CLAUDE.md:
  - factory functions, never classes;
  - object keys sorted alphabetically;
  - formatting only via `pnpm fix`;
  - logging only via `evlog` (request logger from context, `topLogger` at startup);
  - new models/contracts/domains/services are generated, never hand-copied
    (`pnpm nx g @gentlemans-stack/nx-plugin:<generator> --help`, then `--dry-run`).

  Follow the Todo chain (`models/todo-model` → `contracts/todo-contracts` → `domains/todo-domain` →
  `services/todo-service` → `apps/todo-ui`).
- Layering: `libs/` sits below `contracts/`, so `libs/auth` holds only `requireTenantRole` and the `ResolveMembership`
  type. IAM client helpers (the session AuthProvider and the cached membership resolver) end up as subpath exports of
  `contracts/iam-contracts`. Check with `fallow architecture --boundaries`.
- Better Auth's own collections (user, session, account, verification, rateLimit) get no model and no Mongoose schema.
  Only `iam-service` writes them, in their own database (default `iam-auth`, settled in Phase 1), so no service's
  Mongoose `autoIndex` ever touches them. `models/iam-model` gets only `UserProfile` (id, name, email, image).
- Testing: Vitest. Follow the repo skills:
  - `library-adapter-tests` for `libs/auth` and the session AuthProvider;
  - `domain-repository-tests` for `domains/iam-domain` (mongodb-memory-server, no real data);
  - `service-handler-tests` for handlers and the Hono transport;
  - `flutter-quality-gate` for the mobile app.

  No test outside `iam-service` needs a running IAM: they inject a fake get-session fetch or a dev provider. There is no
  `lint` target; lint is `pnpm check`.
- Safety: never log a session token, cookie, reset or verification URL, password or `IAM_SERVICE_AUTH_SECRET`. The
  secret comes from env only. Users are referenced elsewhere by the session's user id as a plain string.
- Uncommitted work: `apps/todo-ui/messages/en.json`, `messages/de.json` and `src/routes/index.tsx` were modified on
  `main` when this plan was written. Ask the user to commit or stash them before Phase 6 touches those files.
- Docs ship in the same change (CLAUDE.md "Keeping the docs current" table). Run `node scripts/docs-lint.mjs` in every
  phase that edits docs.
- Verify before coding: check Better Auth APIs through Context7 (`/better-auth/better-auth`):
  - `mongodbAdapter`;
  - the `admin`, `bearer` and `openAPI` plugins (`jwt` only in Phase 10);
  - `session.cookieCache`, `rateLimit`, `advanced.cookiePrefix` and `trustedOrigins`;
  - `auth.api.getSession`.

  Phase 1 writes the results down; later phases read `docs/learnings.md` instead of re-guessing.

## Phase 1: IAM service skeleton and spike

**Value:** A running `iam-service` where a user can sign up and sign in with email and password, get a session, and
read it back through get-session with either the cookie or `Authorization: Bearer`. `/docs` shows Better Auth's
endpoints next to the service's own. The open questions are answered in writing.
**Done when:**

- `pnpm nx run iam-service:typecheck`, `pnpm nx run iam-service:test`, `pnpm nx run server-setup:test` and `pnpm check`
  pass.
- With `pnpm infra:up` and `pnpm nx run iam-service:serve` running, a sign-in to `/api/auth/sign-in/email` returns a
  session cookie and a `set-auth-token` header.
- `curl -s -H "Authorization: Bearer <token>" localhost:3001/api/auth/get-session` returns the user and session.
- `/openapi.json` contains both Better Auth's paths and the service's own.
- Every existing `/api/*` route of `todo-service` still answers (`pnpm nx run todo-service:test`).
- `docs/learnings.md` has one dated entry with every spike result, and `node scripts/docs-lint.mjs` passes.

| Done | Task | Model |
|---|---|---|
| [ ] | Generate the service: `pnpm nx g @gentlemans-stack/nx-plugin:deployable-service --help`, then the same with `iam-service --database=mongodb --dry-run`, then for real. Set the default port to 3001 in `services/iam-service/src/lib/config` so it runs beside todo-service. | Haiku 5.5 |
| [ ] | Add `better-auth` to the `pnpm-workspace.yaml` catalog, the root `package.json` `devDependencies` and `services/iam-service/package.json` as `catalog:`; run `pnpm install`. | Haiku 5.5 |
| [ ] | Spike (1): from `mongodbConnector.getConnection()`, build `mongodbAdapter(db, { client })` with `connection.getClient()` and `getClient().db("iam-auth")`. Check types and a real sign-up against local Mongo. Fall back to a separate `MongoClient` on the same URI only if types or transactions fail. | Sonnet 5.5 |
| [ ] | Spike (2): find the exact call that returns Better Auth's OpenAPI document (for example `auth.api.generateOpenAPISchema()`) with the `openAPI` plugin and `disableDefaultReference: true`. Record its path prefixes, `servers` entry and component names (`User`, `Session`). Then check that the oRPC spec's `servers: [{ url: "/api" }]` and `createOpenApiNormalizer` in `libs/server-setup/src/lib/openapi-schema-normalizer.ts` accept the merged result. | Sonnet 5.5 |
| [ ] | Spike (3): enable the `bearer` and `admin` plugins and confirm four things. Sign-in returns the session token in `set-auth-token`. `GET /api/auth/get-session` and `auth.api.getSession({ headers })` both accept `Authorization: Bearer <token>`. The response carries `user.role`; record whether several roles arrive comma-separated. Record whether a bearer token is the signed cookie value or the raw token, since Phase 6 depends on it. | Sonnet 5.5 |
| [ ] | Spike (4): enable `session.cookieCache` (short `maxAge`). Confirm it skips the database read for cookie requests, and record whether bearer requests use it or always hit the database. Also record how fast a revoked session (`/api/auth/revoke-session`) is rejected in each case. | Sonnet 5.5 |
| [ ] | Spike (5): read the route order in `libs/server-setup/src/lib/service-server.ts`. `/api/*` goes to oRPC and a final `*` returns 404, so Better Auth cannot be added from outside. Decide between a mount before `/api/*` and a different `basePath`. Spike (6): check whether Better Auth `rateLimit.customStorage` (get/set) can wrap `libs/rate-limit`; the default stays `storage: "database"`. Also check whether the Mongo adapter needs indexes created by hand on `session`, `rateLimit` and `verification`. | Sonnet 5.5 |
| [ ] | Add an extension seam to `serviceServerApp` in `libs/server-setup/src/lib/service-server.ts`, for example `mounts: [{ handler, path }]` registered before `/api/*` and added to `mainRoutes`, plus `extraOpenApiDocuments` merged into `openApiSpec` (paths re-prefixed against the `/api` server, components namespaced so they never collide). Cover it with transport tests: mount order, oRPC routes untouched, merged spec. Existing callers keep working with no change. | Opus 5.5 |
| [ ] | Create `services/iam-service/src/lib/auth.ts` with `createIamAuth({ client, config, db, logger })` returning the Better Auth instance (emailAndPassword, `admin`, `bearer`, `openAPI` with `disableDefaultReference`). Mount `auth.handler` and its OpenAPI document in `create-app.ts` through the new seam, and wire it in `main.ts` from the connector. | Sonnet 5.5 |
| [ ] | Write every spike result, the auth database choice and any version quirks as one dated entry at the top of `docs/learnings.md` (newest first). Facts only, each tied to the file or doc that proves it. | Opus 5.5 |
| [ ] | Docs: `libs/server-setup/README.md` (new seam), a new `services/iam-service/README.md` section on the Better Auth mount, and README.md env vars (`IAM_SERVICE_*`). Run `node scripts/docs-lint.mjs`. | Haiku 5.5 |

## Phase 2: Hardened Better Auth config

**Value:** IAM sessions are production-shaped:

- cookies carry the app prefix;
- a short cookie cache spares the database on browser requests;
- sign-in and password reset are rate limited;
- the admin plugin manages the application-wide role;
- bearer sessions work for non-browser callers;
- reset and verification mails are logged without secrets.

**Done when:** `pnpm nx run iam-service:test` covers these cases:

- the cookie name carries the prefix;
- a bearer get-session returns the user with its role;
- an admin can set another user's role;
- the sixth sign-in in the window gets 429;
- the email callbacks log neither token nor URL.

`pnpm nx run iam-service:typecheck`, `pnpm check` and
`node scripts/sync-bundle-dependencies.mjs iam-service --check` pass.

| Done | Task | Model |
|---|---|---|
| [ ] | Extend the iam-service config schema with `IAM_SERVICE_AUTH_SECRET` (required, never logged), `IAM_SERVICE_AUTH_BASE_URL`, `IAM_SERVICE_APP_NAME`, `IAM_SERVICE_TRUSTED_ORIGINS` (comma-separated), `IAM_SERVICE_SESSION_COOKIE_CACHE_SECONDS` (default 300) and `IAM_SERVICE_SESSION_EXPIRES_DAYS`. Add them to the service's `.env` example. | Haiku 5.5 |
| [ ] | In `createIamAuth`, set `advanced.cookiePrefix` to the app name and `session.cookieCache` from config. Set `rateLimit: { enabled: true, storage: "database", customRules }` with tighter windows for `/sign-in/email`, `/forget-password` and `/reset-password`. Add `emailAndPassword.sendResetPassword` and `emailVerification.sendVerificationEmail` callbacks that log only the event and user id through evlog, never the token or URL. Set `trustedOrigins` from config. | Opus 5.5 |
| [ ] | Configure the `admin` plugin (default role `user`, admin role `admin`) and keep the `bearer` plugin on. Add a startup step or script that promotes a first admin from `IAM_SERVICE_BOOTSTRAP_ADMIN_EMAIL` when it is set, logging only the user id. | Sonnet 5.5 |
| [ ] | Tests in `services/iam-service/__tests__/` (skill `service-handler-tests`, in-memory Mongo) covering sign-up, sign-in, cookie prefix, bearer get-session with role, admin role change, rate-limit 429, and a log-capture test proving the email callbacks never print the token or URL. | Sonnet 5.5 |
| [ ] | Docs: `services/iam-service/README.md` (config, session model, cookie cache and revocation behaviour from Phase 1) and README.md env vars. Run `node scripts/docs-lint.mjs`. | Haiku 5.5 |

## Phase 3: todo-service trusts IAM sessions

**Value:** `todo-service` create, complete and delete accept only a valid IAM session token sent as a bearer; a dev
token no longer works outside tests.
**Done when:**

- `pnpm nx run todo-service:test` passes with the provider injected.
- The session provider's own tests pass: valid session, unknown token, IAM down, cache hit, cache expiry, role mapping.
- `pnpm nx run todo-service:typecheck` and `pnpm check` pass.
- `libs/auth/src/authenticate.middleware.ts` is unchanged (`git diff --stat` shows no change).
- Manual check, with both services running: a token from IAM sign-in (`set-auth-token`) creates a todo, and
  `Bearer anything` gets 401.

| Done | Task | Model |
|---|---|---|
| [ ] | Add `services/todo-service/src/lib/iam-session-auth-provider.ts` with `createIamSessionAuthProvider({ cacheTtlMs, fetch, getSessionUrl })`. Its `verifyToken(token)` calls IAM's get-session with `Authorization: Bearer <token>` and returns `Principal` with `id` from the user id, `roles` from the admin-plugin role split into a `string[]`, and `claims` (email, name, image). It throws on no session, caches by a hash of the token for a short TTL (default 30 s, never longer than the IAM cookie cache) and never logs the token. | Opus 5.5 |
| [ ] | Make `createTodoServiceApp` in `services/todo-service/src/lib/create-app.ts` take an `authProvider` parameter instead of calling `createDevAuthProvider()` at line 34. `main.ts` builds `createIamSessionAuthProvider`. | Sonnet 5.5 |
| [ ] | Add `TODO_SERVICE_IAM_URL` and `TODO_SERVICE_IAM_SESSION_CACHE_MS` to `services/todo-service/src/lib/config/index.ts` and the env example. | Haiku 5.5 |
| [ ] | Tests: `iam-session-auth-provider.spec.ts` (skill `library-adapter-tests`, fake `fetch`) for the cases in Done when, and `services/todo-service/__tests__/app.spec.ts` injecting a fake provider (valid, missing and rejected token). | Sonnet 5.5 |
| [ ] | Docs: `services/todo-service/README.md` (auth now comes from IAM sessions, cache and revocation lag) and README.md env vars. Run `node scripts/docs-lint.mjs`. | Haiku 5.5 |

## Phase 4: Tenant-role middleware in libs/auth

**Value:** Any service can guard a procedure with `requireTenantRole("owner", "admin")` against an injected membership
resolver. It works and is tested before any tenant data exists.
**Done when:** `pnpm nx run auth:test` covers allowed role, wrong role, no membership, missing tenant id, resolver
error, and no principal; `pnpm nx run auth:typecheck` and `pnpm check` pass; `fallow architecture --boundaries` shows no
new violation.

| Done | Task | Model |
|---|---|---|
| [ ] | Add `libs/auth/src/require-tenant-role.middleware.ts`: `createRequireTenantRole({ getTenantId, resolveMembership })` returning `(...roles) => middleware`. `ResolveMembership` is `({ context, tenantId, userId }) => Promise<{ roles: string[] } or undefined>`. `getTenantId` defaults to `input.tenantId`. Throw `USER_UNAUTHENTICATED` / `USER_UNAUTHORIZED` like `require-role.middleware.ts`, and attach the membership to the context. `Principal` stays unchanged. Export from `libs/auth/src/index.ts`. | Opus 5.5 |
| [ ] | Tests in `libs/auth/src/require-tenant-role.middleware.spec.ts` (skill `library-adapter-tests`) with a fake resolver, covering the cases in Done when. | Sonnet 5.5 |
| [ ] | Add a public error code `TENANT_ID_MISSING` to `models/app-error-model` only if this phase needs a distinct code. Update `app-error-model.spec.ts`. | Haiku 5.5 |
| [ ] | Docs: `libs/auth/README.md` (requireTenantRole, resolver seam, why tenant roles are checked per request) and the auth section of `docs/opinions.md`. Run `node scripts/docs-lint.mjs`. | Haiku 5.5 |

## Phase 5: Tenants, memberships and invitations

**Value:** Through the IAM API, a signed-in user can:

- create a tenant and become its owner;
- invite someone by email with a role, and accept an invitation;
- list their memberships, and ask for their own membership in a tenant.

Other services get a ready-made cached resolver.

**Done when:**

- `pnpm nx run iam-model:test`, `pnpm nx run iam-domain:test`, `pnpm nx run iam-contracts:test` (when the generator adds
  that target), `pnpm nx run iam-service:test`, `pnpm nx run todo-service:test` and `pnpm nx affected -t typecheck` pass.
- `pnpm check` passes.
- `/docs` on IAM lists the tenant procedures.
- `fallow architecture --boundaries` is clean.

| Done | Task | Model |
|---|---|---|
| [ ] | Generate `models/iam-model` (`pnpm nx g @gentlemans-stack/nx-plugin:model --help`, then `--dry-run`). Add Zod schemas with `.meta({ id })`: `UserProfile` (id, name, email, image), `Tenant`, `Membership` (userId as a plain string, tenantId, roles), `Invitation` (no token field in the public shape) and `TenantRole`. IDs and dates serialized. | Sonnet 5.5 |
| [ ] | Generate `contracts/iam-contracts`. Add procedures `tenants.create`, `tenants.listMine`, `memberships.me` (the caller's membership in a tenant), `memberships.list`, `invitations.create`, `invitations.accept`, `invitations.revoke`, composed with `libs/contract-kit`. Add `rateLimit` meta on `invitations.create` and `invitations.accept`. | Sonnet 5.5 |
| [ ] | Generate `domains/iam-domain` with repositories for tenants, memberships (unique `tenantId`+`userId` index) and invitations (stores a hash of the token, `expiresAt`, status). Database `iam-service`, separate from `iam-auth`. Tests per the `domain-repository-tests` skill. | Sonnet 5.5 |
| [ ] | Implement the IAM handlers in `services/iam-service/src/lib/handlers/` through `implement(iamContract).$context<RequestContext>()`, authenticated with an in-process provider that calls `auth.api.getSession` on the request headers (cookie or bearer). `invitations.*` and `memberships.list` are guarded by `requireTenantRole` with a repository-backed resolver. Wire the domain into `create-app.ts` and `main.ts` by hand, following todo-service. | Sonnet 5.5 |
| [ ] | Invitation accept flow: create a random token, store only its hash, log through evlog without token or URL, and accept only for a signed-in user whose email matches and before `expiresAt`. Make it single use, and create the membership and mark the invitation in one transaction (`connectors/mongodb-connector/src/transaction.ts`). | Opus 5.5 |
| [ ] | Add the `membership-resolver` subpath to `contracts/iam-contracts`: `createIamMembershipResolver({ cacheTtlMs, iamUrl })`. It calls `memberships.me` with the caller's own bearer token forwarded from `context.headers.authorization`, so no service secret is needed, and caches results per user and tenant for a short TTL. Unit-test the cache and the forwarding. | Sonnet 5.5 |
| [ ] | Move `createIamSessionAuthProvider` from `services/todo-service/src/lib/` to a `session-auth-provider` subpath of `contracts/iam-contracts`, next to the resolver. Keep its tests, and update todo-service's import and `package.json`. | Haiku 5.5 |
| [ ] | Handler tests per the `service-handler-tests` skill: owner on create, invite needs tenant admin, accept with wrong email, expired or reused token, duplicate membership. | Sonnet 5.5 |
| [ ] | Docs: READMEs of `models/iam-model`, `contracts/iam-contracts`, `domains/iam-domain` and `services/iam-service`, plus a CLAUDE.md note that IAM is the worked example for auth. Run `node scripts/docs-lint.mjs`. | Haiku 5.5 |

## Phase 6: Login in todo-ui

**Value:** A person opens todo-ui and signs up or signs in, in English or German, with a cookie session. They then
create todos that todo-service accepts.
**Done when:**

- `pnpm nx run todo-ui:test`, `pnpm nx run todo-ui:typecheck`, `pnpm nx run todo-ui:build` and `pnpm check` pass.
- Manual check with `pnpm nx run todo-ui:dev`, IAM and todo-service running:
  - `/login` and `/de/login` sign in;
  - a todo can be created;
  - sign-out drops back to read-only.
- No session token is readable from `localStorage` or `document.cookie`.

| Done | Task | Model |
|---|---|---|
| [ ] | Confirm the earlier todo-ui changes are committed or stashed. Add `better-auth` to `apps/todo-ui/package.json` as `catalog:`. Create `apps/todo-ui/src/lib/auth-client.ts` with `createAuthClient` from `better-auth/react`, base URL from `VITE_IAM_SERVICE_URL`, `credentials: "include"`. | Haiku 5.5 |
| [ ] | Add `apps/todo-ui/src/routes/login.tsx` (sign-in and sign-up form from `ui-libs/design-system`, error states), and show the session state from `useSession` and a sign-out in the header. Every new string goes in both `apps/todo-ui/messages/en.json` and `de.json` and is used via `m.<key>()`; run `pnpm nx run todo-ui:generate-i18n`. | Sonnet 5.5 |
| [ ] | Decide and implement how the browser's session reaches todo-service, replacing the hardcoded `Bearer todo-ui-dev-user` in `apps/todo-ui/src/lib/orpc.ts`. The default is a same-site proxy: a TanStack Start server route forwards `/rpc/*` to todo-service and turns the httpOnly session cookie into `Authorization: Bearer`, using the Phase 1 finding on the token format. The alternative keeps the `set-auth-token` value in memory only and sends it as a bearer. Log the choice. | Opus 5.5 |
| [ ] | Allow the todo-ui origin (port 4200) in `IAM_SERVICE_TRUSTED_ORIGINS`, and add CORS with `credentials: true` and an exact origin list on the Better Auth mount. Check that the todo-service CORS plugin accepts the `authorization` header for direct calls. | Sonnet 5.5 |
| [ ] | Tests: extend `apps/todo-ui/src/routes/index.spec.tsx` and add `login.spec.tsx` with a mocked auth client (signed in and signed out), plus a test of the proxy route's header translation if that path was chosen. | Sonnet 5.5 |
| [ ] | Docs: `apps/todo-ui/README.md` (login, `VITE_IAM_SERVICE_URL`, how the session reaches todo-service) and README.md. Run `node scripts/docs-lint.mjs`. | Haiku 5.5 |

## Phase 7: Review and docs

**Value:** The regular scope ships as one consistent, reviewed state. Stopping here leaves nothing undocumented.
**Done when:**

- `pnpm verify` passes (typecheck, `pnpm check`, build of all projects, `sync-deploy-deps`).
- `pnpm nx run-many -t test --all` passes.
- `fallow architecture --boundaries` is clean.
- `node scripts/docs-lint.mjs` passes.
- Every finding from the security review is fixed or logged.

| Done | Task | Model |
|---|---|---|
| [ ] | Security review of the whole diff, then fix what you find or log it. Check: secrets and tokens are never logged; cookie flags and the cookie cache are right; the rate-limit rules hold; session-provider caching and revocation lag are acceptable; `requireTenantRole` failure paths; invitation hashing and single use; the browser token path; trusted origins and CORS. | Opus 5.5 |
| [ ] | Docs consistency: the `docs/opinions.md` auth section (IAM sessions via Better Auth are the default; the dev provider is only for generated services and tests; JWT is future work). CLAUDE.md: the architecture paragraph, and endpoint recipe step 4 mentions `requireTenantRole`. README.md: layout, env vars, how to run IAM. Remove stale lines rather than leaving them. | Sonnet 5.5 |
| [ ] | Run `pnpm verify`, `pnpm nx run-many -t test --all` and `node scripts/docs-lint.mjs`; fix trivial failures and report the rest. | Haiku 5.5 |

## Phase 8 (optional): Login in todo-mobile

**Value:** The Flutter app signs in against IAM with Better Auth's REST API and sends its session token as a bearer on
later API calls.
**Done when:**

- `pnpm nx run todo-mobile:format`, `pnpm nx run todo-mobile:analyze` and `pnpm nx run todo-mobile:test` pass (skill
  `flutter-quality-gate`).
- Manual check on `pnpm nx run todo-mobile:run`: sign in, see the signed-in state, sign out.

| Done | Task | Model |
|---|---|---|
| [ ] | Add `http` and `flutter_secure_storage` to `apps/todo-mobile/pubspec.yaml`. Add `lib/core/auth/` with an auth client that signs in and up through REST, reads `set-auth-token`, keeps the token in secure storage, and sends it as `Authorization: Bearer` (bearer plugin). It logs through `package:logging`, never the token. | Sonnet 5.5 |
| [ ] | Add a login page and a redirect guard via the `add-flutter-page` skill (`go_router` in `lib/core/router`), with widget tests using a fake auth client. | Sonnet 5.5 |
| [ ] | Docs: `apps/todo-mobile/README.md` (IAM URL, how to run against local IAM) and a learnings entry for any quirk. Run `node scripts/docs-lint.mjs`. | Haiku 5.5 |

## Phase 9 (optional): deployable-service --auth flag

**Value:** `pnpm nx g @gentlemans-stack/nx-plugin:deployable-service <name> --auth=iam` generates a service that
already verifies IAM sessions. `--auth=dev`, the default, keeps today's output byte for byte.
**Done when:** `pnpm nx run nx-plugin:test` passes, with the generator spec covering both values. A `--dry-run` with
`--auth=iam` shows `createIamSessionAuthProvider` injected and the IAM env vars. `node scripts/docs-lint.mjs` passes.

| Done | Task | Model |
|---|---|---|
| [ ] | Add `auth` (enum `dev`, `iam`; default `dev`) to `tools/nx-plugin/generators/deployable-service/schema.json`. | Haiku 5.5 |
| [ ] | Branch `tools/nx-plugin/generators/deployable-service/generator.js` at the create-app template (around line 232), the env comment (around line 351) and the README text (around lines 465 and 485). With `iam`: inject the auth provider the way Phase 3 did, depend on `@gentlemans-stack/iam-contracts`, add `<PREFIX>_IAM_URL` to the config, and build `createIamSessionAuthProvider` in `main.ts`. Put any shared helper in `tools/nx-plugin/generators/shared`. | Sonnet 5.5 |
| [ ] | Extend `tools/nx-plugin/generators/deployable-service/generator.spec.js` with an `--auth=iam` case and a check that the default output is unchanged. | Haiku 5.5 |
| [ ] | Docs: the generator section of CLAUDE.md and README.md (new flag). Run `node scripts/docs-lint.mjs`. | Haiku 5.5 |

## Phase 10 (optional): JWT for service-to-service (future)

**Value:** Services can verify callers locally against IAM's JWKS, with no IAM call per request.

- Gain: no network hop or IAM dependency on the hot path.
- Cost: a revoked session or changed role stays valid until the JWT's `exp`, so the TTL must stay short (default 15
  minutes) and sensitive actions should still check the session.

The session provider stays available, and todo-service switches with one line.
**Done when:**

- `pnpm nx run iam-service:test` covers:
  - `/api/auth/jwks` returns a key set;
  - the token claims `iss`, `aud`, `exp` and `roles` match config;
  - a token verifies through `createJwtAuthProvider({ audience, issuer, jwksUrl })`.
- `pnpm nx run todo-service:test` passes with an HS256 `createJwtAuthProvider` injected.
- `pnpm check` and `node scripts/docs-lint.mjs` pass.

| Done | Task | Model |
|---|---|---|
| [ ] | Spike: confirm through Context7 and a throwaway run what the `jwt` plugin's `definePayload` receives (user with the admin `role`, session), the token endpoint (`/api/auth/token`, `set-auth-jwt` header), and that the JWKS algorithm verifies with `createJwtAuthProvider({ jwksUrl })`. Add the result to `docs/learnings.md`. | Sonnet 5.5 |
| [ ] | Add the `jwt` plugin to `createIamAuth` with `issuer`, `audience` and `expirationTime` from new config (`IAM_SERVICE_JWT_ISSUER`, `IAM_SERVICE_JWT_AUDIENCE`, `IAM_SERVICE_JWT_TTL`, default `15m`). Make `definePayload` emit `sub`, `email`, `name`, `picture` and `roles: string[]` split from the admin role. Note the revocation lag in code and docs. | Opus 5.5 |
| [ ] | Switch todo-service to `createJwtAuthProvider({ audience, issuer, jwksUrl })` behind a config choice (`TODO_SERVICE_AUTH_MODE` set to `session` or `jwt`, default `session`). Tests sign HS256 tokens with `jose` for valid, wrong issuer, wrong audience, expired and missing. | Sonnet 5.5 |
| [ ] | Docs: the JWT trade-off in `docs/opinions.md`, `services/iam-service/README.md` and `services/todo-service/README.md`, and README.md env vars. Run `node scripts/docs-lint.mjs`. | Haiku 5.5 |

## Out of scope

- Better Auth's organization plugin (ruled out), and putting tenant roles in a token.
- Models or Mongoose schemas for Better Auth's collections, or any other service reading them.
- Changing `libs/auth/src/authenticate.middleware.ts` to read cookies; it stays bearer-only.
- Real email delivery through `libs/email` and `apps/email-templates`; callbacks only log for now.
- Tenant-scoping todos (a `tenantId` on Todo); todo-service only switches to IAM sessions.
- Social login, passkeys, two-factor, magic links and SSO providers.
- An admin UI for users or tenants, and a Cloud Run deploy config for iam-service.
- Swapping Better Auth's limiter to `libs/rate-limit` storage, unless Phase 1 shows it is trivial and the user asks.
- A generator for `platforms/<cloud>` packages.

## Decisions log

| Date | Decision |
|---|---|
| 2026-11-27 | Settled before this plan (`.trail/learnings/2026-11-27-identity-and-tenancy-live-in-one-sanyam.md`): one IAM service with Better Auth (admin and openAPI plugins, own database rate limiter, cookie prefix = app name, log-only email callbacks); our own tenants, memberships, invitations and per-tenant roles; no organization plugin. |
| 2026-11-27 | User revision: the default auth is Better Auth's cookie-based database sessions, not JWT. Bearer plugin for non-browser callers, `cookieCache` on. Other services verify through a session AuthProvider that calls IAM get-session with the bearer token. `createJwtAuthProvider` and the `jwt` plugin move to optional Phase 10. |
| 2026-11-27 | Work on `main`, no branches or worktrees, as the user asked. Backend and web are regular phases (1 to 7). Todo-mobile, the generator `--auth` flag and JWT are optional Phases 8 to 10, after the review phase, each with its own docs row. |
| 2026-11-27 | Phase 1 is a spike plus a skeleton: it answers the open checks (Mongo client, OpenAPI merge, bearer and get-session, cookieCache, route order, limiter storage) in `docs/learnings.md` before later phases build on them. |
| 2026-11-27 | `serviceServerApp` registers `/api/*`, `/rpc/*` and a final `*` 404 inside itself, so Better Auth needs a new mount seam in `libs/server-setup` registered before `/api/*`. Phase 1 may pick a different `basePath` instead if the spike shows it is simpler. |
| 2026-11-27 | The session AuthProvider starts in `services/todo-service` (Phase 3, before `iam-contracts` exists) and moves to an `iam-contracts` subpath in Phase 5. Its cache TTL stays at or below the IAM cookie cache, so revocation lag is bounded by both. |
| 2026-11-27 | `requireTenantRole` and the `ResolveMembership` type live in `libs/auth`. The IAM-client resolver with cache lives in `contracts/iam-contracts` (`libs/` cannot import a contract). The resolver forwards the caller's bearer token to `memberships.me`, so there is no service-to-service secret. |
| 2026-11-27 | `requireTenantRole` reads the tenant id from `input.tenantId` by default through an injectable `getTenantId`; a header is possible but not the default. |
| 2026-11-27 | Better Auth collections go in their own database (`iam-auth`, to confirm in Phase 1); our IAM collections go in `iam-service`. |
| 2026-11-27 | `createTodoServiceApp` gets its auth provider injected, so tests never need a running IAM; the generator `--auth=iam` and Phase 10 reuse that shape. |
| 2026-11-27 | todo-ui defaults to a same-site proxy that turns the httpOnly session cookie into a bearer for todo-service, so no script can read the session token. The in-memory bearer is the fallback, decided in Phase 6. |
