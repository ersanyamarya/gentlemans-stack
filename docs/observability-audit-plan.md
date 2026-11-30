# Observability and workspace audit plan

Adds OpenTelemetry traces, metrics and logs to every service and to `apps/todo-ui`. All three go over OTLP through an
OpenTelemetry Collector and come from a new `libs/observability` (`@gentlemans-stack/observability`, with `/web` for the
browser). Then it adds an append-only workspace and account audit log that stores the trace id of each event. When all
phases are done, a click in todo-ui shows up as one trace from the browser through iam-service or todo-service into
Mongo and Redis in local Grafana. Logs are correlated by trace id. Owners and admins can read a filterable Activity
section in workspace settings. New services and apps from the generators get observability unless `--observability=none` is
passed.

## How to use this plan

- One phase per coordinator session, in order. Tick a task's box (`[ ]` to `[x]`) in the commit that finishes it.
- Branching: commit each phase straight to `main` when its Done when checks pass (one or more commits, no branches). Never push unless asked.
- **Model column:** Haiku 5.5 mechanical, Sonnet 5.5 normal implementation, Opus 5.5 only for:
  - 1.1 bundling spike: every later service, Dockerfile and generator task copies the loading mechanism it settles; a wrong
    answer silently drops spans in production.
  - 3.2 browser propagation allowlist and privacy filters: a wrong allowlist leaks `traceparent` or URLs with tokens (invite
    links carry a token) to third parties, and review rarely catches it.
  - 5.1 evlog audit evaluation: phases 5 to 7 are built on its verdict, and the API has to be read from hashed chunks.
  - 6.3 transactional audit writes in `acceptInvitation`, role change and member removal: this is security-critical data
    written inside a Mongo transaction, and a mistake loses or forges audit rows.
- **The coordinator runs on Sonnet 5.5 and never switches model** (the prompt cache is per model). Sonnet 5.5 rows run inline.
- **Haiku 5.5 and Opus 5.5 rows run as subagents** with the Agent tool's `model` set. The brief must stand alone. Give the task row, the files,
  the "Done when" check and, for Opus 5.5, its reason. The coordinator reviews the diff, runs
  `pnpm nx run-many -t typecheck,test,build -p <touched projects>` and `pnpm check`, then ticks the box.
- **Batch:** consecutive Haiku 5.5 rows on nearby files go to one subagent; a lone one-file Haiku 5.5 row runs inline.
  Subagents on the same files run one after another.
- A task runs in its own session (`start_session` with `model`, or `claude --model <id>`) only if the user wants to
  steer it.
- Ask before going beyond a phase's tasks. Log decisions and surprises in "Decisions log".
- Estimates are for one focused session; the whole plan is about 30 hours.

## Ground rules

- Nx 23 plus pnpm monorepo, TypeScript, Vitest, Playwright (`apps/todo-ui` has an `e2e` target). oRPC 1.15, Hono, Mongoose,
  ioredis, Better Auth, and evlog 2.28.1 (ships `evlog/otlp`, `evlog/audit` and `evlog/better-auth`).
- Layout:
  - `libs/observability` is hand-structured like `libs/server-setup`, with subpath exports in `package.json`. There is no lib
    generator in `tools/nx-plugin/generators`, only connector, contract, domain, model and the deployable ones.
  - `models/audit-model` is made with the `model` generator and `domains/audit-domain` with the `domain` generator. Always use
    `--dry-run` first.
  - Link packages with the `link-workspace-packages` skill rules.
  - Add every external dependency to the pnpm catalog and to the root `package.json` `devDependencies`.
- Code style: factory functions, never classes. Object keys sorted. Tabs, 132 columns. evlog only, no `console.log`.
  - Service mains: `services/iam-service/src/main.ts` and `services/todo-service/src/main.ts` (`initLogger` is called
    there).
  - Build: `@nx/esbuild:esbuild`, `bundle: true`, CJS. Third-party packages stay external and are installed in the image
    with `pnpm install --prod`.
  - The Dockerfile runner stage copies only `main.js`, `package.json` and `node_modules`.
- Instrumentation scope: iam-service uses Mongo only (memory cache, Mongo rate limiter). todo-service uses Mongo and Redis
  (ioredis). Mongo access goes through mongoose, on top of the mongodb driver.
- Testing:
  - Set `OTEL_SDK_DISABLED=true` in every Vitest setup and in CI.
  - Assert spans with `InMemorySpanExporter` from `@opentelemetry/sdk-trace-base`, never with a running Collector.
  - Repository tests use mongodb-memory-server (`domain-repository-tests` skill). Handler tests use injected doubles
    (`service-handler-tests` skill).
- Safety:
  - Never record passwords, tokens, invite hashes, raw bodies, form values or query strings.
  - Bind published Docker ports to `127.0.0.1`.
  - The browser holds no exporter secret.
  - Never commit local test credentials.
  - The audit repository is append-only.
- Verify before coding (Context7 or `node_modules`, not memory):
  - The `@nx/esbuild` option for a second entry, and how `@nx/js:node` takes Node flags.
  - Whether `@orpc/otel` exists for oRPC 1.15.
  - `@opentelemetry/instrumentation-mongoose` versus `instrumentation-mongodb`.
  - The `evlog/otlp` `createOTLPDrain` config (`traceId` and `spanId` exist on `OTLPLogRecord`).
  - Collector CORS and rate-limit options in the `otel/opentelemetry-collector-contrib` docs.

## Phase 1: Observability core and service spans (about 5 h)

**Value:** iam-service and todo-service emit server, Mongo and Redis spans, and code anywhere can call `withSpan` or
`getTraceContext`. Nothing runs and nothing breaks when `OTEL_SDK_DISABLED=true`.
**Done when:**
- `pnpm nx run-many -t typecheck,test,build -p observability iam-service todo-service` passes.
- The `instrument` spec, using `InMemorySpanExporter`, shows an HTTP server span with a child mongoose span (iam-service)
  and an ioredis span (todo-service).
- `services/*/dist` contains `instrument.js`.

| Done | Task | Model |
|---|---|---|
| [x] | 1.1 Spike on iam-service, then todo-service for Redis. Find the `@nx/esbuild` option for a second entry `src/instrument.ts` producing `dist/instrument.js` (`additionalEntryPoints`?). Find whether `@nx/js:node` takes `runtimeArgs`, `args` or `NODE_OPTIONS` for `--require ./instrument.js`. Confirm that `@opentelemetry/*` stays external under `bundle: true`. Prove that HTTP, mongoose and ioredis spans appear. Record the working option, or the fallback (instrument import first in `main.ts`), in the Decisions log. | Opus 5.5 |
| [x] | 1.2 Create `libs/observability` like `libs/server-setup`: `package.json` exports `.`, `./instrument`, `./log-drain`, `./orpc-middleware`, `./web` (last three as stubs), plus `project.json`, tsconfigs, `vitest.config.mts` and a setup file that sets `OTEL_SDK_DISABLED=true`. Add catalog and root `devDependencies` entries for `@opentelemetry/api`. | Haiku 5.5 |
| [x] | 1.3 `.` entry: `withSpan(name, attributes, fn)` records the exception, sets error status and always ends the span. `getTraceContext()` returns `{spanId, traceId}` or `undefined`. `createMetrics()` provides typed instruments: `auth.failures` counter, `http.server.duration` histogram, `workspace.invites.accepted` counter. Depends only on `@opentelemetry/api`. Specs cover no-op behaviour and the error path. | Sonnet 5.5 |
| [x] | 1.4 `./instrument` entry: `loadObservabilityConfig(env)` reads `OTEL_SDK_DISABLED`, `OTEL_EXPORTER_OTLP_ENDPOINT` (default `http://localhost:4318`), `OTEL_SERVICE_NAME`, `SERVICE_VERSION` and `DEPLOY_ENV`. Start the Node SDK with OTLP/HTTP trace and metric exporters, set the resource attributes, and register SIGTERM shutdown. Register explicit instrumentations: http, undici, mongoose or mongodb (per 1.1), and ioredis. Do not use `auto-instrumentations-node`. Add catalog entries. | Sonnet 5.5 |
| [x] | 1.5 Wire both services. Add `src/instrument.ts` re-exporting `@gentlemans-stack/observability/instrument`. Update `project.json` `build` and `serve` per 1.1. In both Dockerfiles, add `COPY --from=dependencies /app/instrument.js ./instrument.js` and use `CMD ["node","--require","./instrument.js","main.js"]`. Add the `OTEL_*` vars to each service's env example. | Sonnet 5.5 |
| [x] | 1.6 Change `scripts/sync-bundle-dependencies.mjs` to scan every top-level `.js` entry in `dist` (not just `main.js`) for `require("x")`. Run `node scripts/sync-bundle-dependencies.mjs iam-service --check` and the same for todo-service. Add any packages the bundle keeps to `.fallowrc.json` `ignoreDependencies`. | Sonnet 5.5 |

## Phase 2: Collector, local Grafana, logs, oRPC spans, metrics, CORS (about 5 h)

**Value:** `pnpm infra:up` starts a Collector and Grafana LGTM. Service traces, metrics and evlog logs show up in Grafana
correlated by trace id. Spans are named after oRPC procedures. Browsers may send `traceparent`.
**Done when:**
- `pnpm infra:up` is healthy.
- A `workspaces.create` call shows a span named `workspaces.create` with `workspace.id` and `user.id` in Grafana Tempo,
  and its log line in Loki carries the same trace id.
- The CORS specs for both servers pass.
- `pnpm nx run-many -t typecheck,test,build -p observability server-setup iam-service todo-service` passes.

| Done | Task | Model |
|---|---|---|
| [x] | 2.1 Add `otel-collector` (`otel/opentelemetry-collector-contrib`) and `grafana/otel-lgtm` to `LOCAL_INFRA/docker-compose.yml`, with ports bound to `127.0.0.1`. Add `LOCAL_INFRA/otel-collector/config.yaml`: OTLP gRPC 4317 and HTTP 4318 receivers, with HTTP CORS limited to the todo-ui origin; processors `memory_limiter`, `batch`, and `attributes`/`redaction` dropping `http.request.header.authorization`, cookies and `url.query`; an `otlphttp` exporter to LGTM. Add commented exporter blocks for GCP (`googlecloud`, `googlemanagedprometheus`) and one SaaS (Grafana Cloud OTLP). | Sonnet 5.5 |
| [x] | 2.2 `./log-drain` entry: wrap `createOTLPDrain` from `evlog/otlp` so each wide event gets `traceId` and `spanId` from `getTraceContext()` and the service resource attributes. Disable it when `OTEL_SDK_DISABLED=true`. Wire it into `initLogger` in both service mains. Spec: an event inside `withSpan` carries that span's ids. | Sonnet 5.5 |
| [x] | 2.3 `./orpc-middleware` entry. Check whether `@orpc/otel` exists for 1.15 and use it if it does. Otherwise write a middleware that renames the active span to the procedure path (`workspaces.create`) and sets `workspace.id` and `user.id` from context. Wire it into the router builders in `services/*/src/lib/handlers/implementers.ts` and the todo-service equivalent. Add a spec with `InMemorySpanExporter`. | Sonnet 5.5 |
| [x] | 2.4 Record the metrics: `http.server.duration` in the Hono server (`libs/server-setup/src/lib/service-server.ts`), `auth.failures` where `libs/auth` rejects a principal, and `workspace.invites.accepted` in the iam-service invitation handler. Add specs with a test meter reader. | Sonnet 5.5 |
| [x] | 2.5 CORS. Add `traceparent` and `tracestate` to `allowHeaders` in `service-server.ts:112` (the Hono `cors` that covers Better Auth at `/api/auth`). Check the `CORSPlugin` default `allowHeaders` in `orpc-server.ts:106` and set it explicitly to `content-type`, `authorization`, `traceparent` and `tracestate`. Add preflight specs for both in `service-server.spec.ts`. | Sonnet 5.5 |
| [x] | 2.6 Optional: `LOCAL_INFRA/grafana/dashboards/services.json` (request rate, p95 `http.server.duration`, `auth.failures`), provisioned into LGTM. | Sonnet 5.5 |

## Phase 3: Browser tracing in todo-ui (about 4 h)

**Value:** A click in todo-ui starts a trace that continues into the API call and the database. Web vitals and browser errors
reach the Collector, with no secrets, form values or query strings.
**Done when:**
- A Playwright spec in `apps/todo-ui/e2e` shows that API requests carry `traceparent` and that third-party requests do not.
- Grafana shows one trace from document load or a click through iam-service into Mongo.
- `pnpm nx run-many -t typecheck,test,build,e2e -p observability todo-ui` passes.

| Done | Task | Model |
|---|---|---|
| [x] | 3.1 `./web` entry: `initWebObservability({apiOrigins, collectorUrl, sampleRatio, serviceName})` sets up a `WebTracerProvider` with an OTLP/HTTP exporter, document-load, web-vitals as OTel histograms, and `window.onerror` and `unhandledrejection` as span events. It does nothing during SSR. Add catalog entries for the `@opentelemetry/sdk-trace-web` packages. | Sonnet 5.5 |
| [x] | 3.2 Privacy and propagation. Fetch instrumentation sends `traceparent` only when the URL origin is in `apiOrigins` (`propagateTraceHeaderCorsUrls`; no regexes that match subdomains by accident). Strip query and fragment from every URL attribute, so invite tokens never leave the page. Never read input values. Sample at about 10%, or 100% when `import.meta.env.DEV`. Unit specs cover each rule. | Opus 5.5 |
| [x] | 3.3 In `apps/todo-ui/src/routes/__root.tsx`, call `initWebObservability` client-side only, with `VITE_IAM_SERVICE_URL` and `VITE_TODO_SERVICE_URL` as `apiOrigins` and a new `VITE_OTEL_COLLECTOR_URL`. Add both env vars to the todo-ui env example. | Sonnet 5.5 |
| [x] | 3.4 Collector browser ingest. Limit the HTTP receiver CORS `allowed_origins` to the UI origin. Check the docs for a contrib rate-limit option. If there is none, document a reverse-proxy rate limit in `LOCAL_INFRA/README.md` and log that in the Decisions log. | Sonnet 5.5 |
| [x] | 3.5 Add a Playwright spec `apps/todo-ui/e2e/tracing.spec.ts`: log in, create a todo, assert that `traceparent` is on the API request and absent on any other origin. | Sonnet 5.5 |

## Phase 4: Generators, deploy dependencies and observability docs (about 4 h)

**Value:** `deployable-service` and `deployable-web-app` produce observable projects by default, and
`--observability=none` opts out. The docs describe the setup.
**Done when:**
- `pnpm nx test nx-plugin` passes, with specs covering both `otel` and `none`.
- A dry-run `pnpm nx g @gentlemans-stack/nx-plugin:deployable-service demo --dry-run` lists `src/instrument.ts`.
- `node scripts/docs-lint.mjs` passes.

| Done | Task | Model |
|---|---|---|
| [x] | 4.1 `tools/nx-plugin/generators/deployable-service`. Add `observability` to `schema.json` (enum `otel` and `none`, default `otel`). When it is `otel`, `generator.js` adds the dependency, `src/instrument.ts`, the build entry and `serve` flag from 1.1, the Dockerfile `COPY instrument.js` and `--require` CMD (around lines 568 to 594), the log drain in the `createMain` template (around line 297), and the `OTEL_*` env entries. | Sonnet 5.5 |
| [x] | 4.2 `tools/nx-plugin/generators/deployable-web-app`. Add the same `observability` option. When it is `otel`, add the `/web` init in the root route, `VITE_OTEL_COLLECTOR_URL`, and the API origin config. | Sonnet 5.5 |
| [x] | 4.3 Extend both `generator.spec.js` files with `otel` and `none` cases. Update the existing default-output expectations on purpose, not by accepting snapshots blindly. | Haiku 5.5 |
| [x] | 4.4 Docs. Write `libs/observability/README.md` (subpaths, env vars, no-op rule). Add the infra, ports and env vars to `README.md` and `LOCAL_INFRA/README.md`. In `CLAUDE.md`, add the observability lib to Architecture and the `--observability` flag next to `--platform`. Add OTel plus Collector plus LGTM, and why, to `docs/opinions.md`. Add any bundling quirk to `docs/learnings.md`. Run `node scripts/docs-lint.mjs`. | Haiku 5.5 |

## Phase 5: Audit model and repository (about 4 h)

**Value:** There is a tested, append-only `audit_events` store with a portable schema that other packages can record to.
**Done when:**
- `pnpm nx run-many -t typecheck,test,build -p audit-model audit-domain` passes.
- The repository specs show `record` and `list` working with filters and cursor paging, the three indexes existing, and
  that no update or delete method exists.

| Done | Task | Model |
|---|---|---|
| [x] | 5.1 Evaluate `evlog/audit` and `evlog/better-auth`: `withAudit`, `defineAuditAction`, `auditDiff`, `auditRedactPreset`, `auditEnricher`, `auditOnly` and `signed`. Read the hashed chunks in `node_modules/evlog/dist`. Decide whether it covers actor, action, target, outcome, diff and redaction, and whether a custom drain can persist to Mongo inside a passed session. Record the verdict (build on it, or our own model and why) in the Decisions log. | Opus 5.5 |
| [x] | 5.2 Generate `models/audit-model` with the `model` generator. The Zod schema has: `id`, `at` (ISO), optional `workspaceId`, `actor` snapshot (`type` user or system, optional `id`, `name`, `email`), `action` as a typed union (member.invited, member.role_changed, member.removed, invite.revoked, invite.accepted, workspace.renamed, todo.deleted, signed_in, password_changed, two_factor_enabled, passkey_added, session_revoked, account_deleted), optional `target` (`type`, `id`, `label`), `outcome` (success, denied or failed), optional `changes` (`before`, `after`) and `context` (`requestId`, `service`, optional `traceId`, `spanId`, `ip`, `userAgent`). Add a per-action allow-list of change fields. Write specs. | Sonnet 5.5 |
| [x] | 5.3 Generate `domains/audit-domain` with the `domain` generator: `audit-event.schema.ts` (collection `audit_events`, indexes `{workspaceId, at:-1}`, `{workspaceId, action, at:-1}` and `{"actor.id", at:-1}`, optional TTL from config) and `audit.repository.ts` with only `record(event, {session?})`, which applies the allow-list, and `list({workspaceId, action?, actorId?, cursor?, limit})`. Serialize ObjectId and Date at the boundary. Write mongodb-memory-server specs. | Sonnet 5.5 |
| [x] | 5.4 Write `domains/audit-domain/README.md` and `models/audit-model/README.md` from the shipped API. | Haiku 5.5 |

## Phase 6: Recording audit events (about 5 h)

**Value:** Workspace mutations, Better Auth account events and denied attempts are recorded with actor, outcome, changes
and trace id. Security-critical changes cannot commit without their audit row.
**Done when:**
- Handler specs show success, denied (403) and failed rows, plus the explicit-record skip.
- The workspace-domain specs show that `acceptInvitation`, role change and removal roll back the audit row together with
  the change, and the change together with the audit row.
- `pnpm nx run-many -t typecheck,test,build -p audit-domain auth workspace-contracts workspace-domain iam-service todo-service`
  passes.

| Done | Task | Model |
|---|---|---|
| [x] | 6.1 Contract meta. Add `audit: {action, target}` to `WorkspaceContractMeta` in `contracts/workspace-contracts/src/workspace.contract.ts`, where `target` is an extractor `(input, output) => ({id, type})`. Annotate the mutating procedures (invite, revoke, setRole, remove, update, and the todo delete in `contracts/todo-contracts`). | Sonnet 5.5 |
| [x] | 6.2 Audit middleware (in `domains/audit-domain/src/audit.middleware.ts` or `libs/audit`; log the choice). It runs after `createRequireIntent` (`libs/auth/src/require-intent.middleware.ts`), runs the handler, and then records success. On an `AppError` it records denied (403) or failed. It takes the actor snapshot from context and `context.traceId` and `spanId` from `getTraceContext()`. It skips its write when the handler already called `audit.record`. A write failure is logged with evlog and the request continues. Wire it in both services' `implementers.ts` and add specs. | Sonnet 5.5 |
| [x] | 6.3 Transactional writes. Thread a `session` through `acceptInvitation` (`domains/workspace-domain/src/invitation.repository.ts`, inside `runInTransaction`), member role change and member removal (`workspace.repository.ts`), so the audit row with before and after `role` commits or aborts with the change. The handler then records explicitly and the middleware skips. Add specs for commit and rollback. | Opus 5.5 |
| [x] | 6.4 Better Auth account events in `services/iam-service/src/lib/auth.ts` (`hooks`, `databaseHooks`): `signed_in`, `password_changed`, `two_factor_enabled`, `passkey_added`, `session_revoked` and `account_deleted`, with no `workspaceId` and best-effort writes. Use the `evlog/better-auth` bridge if 5.1 chose evlog. Add specs. | Sonnet 5.5 |

## Phase 7: Activity read side (about 4 h)

**Value:** Workspace owners and admins can browse and filter their workspace's audit trail in Settings. Operators keep the
trace id for debugging.
**Done when:**
- `pnpm nx run-many -t typecheck,test,build,e2e -p workspace-model workspace-contracts iam-service todo-ui` passes.
- A member sees no Activity section and gets 403 from `audit.list`.
- `node scripts/docs-lint.mjs` and `trail check` pass.

| Done | Task | Model |
|---|---|---|
| [x] | 7.1 Add the intent `audit:read` to `models/workspace-model/src/workspace-model.ts` and to `ROLE_INTENTS` for owner and admin only. Update the model spec. | Haiku 5.5 |
| [x] | 7.2 Add the `audit.list` procedure to `contracts/workspace-contracts` (meta `intent: "audit:read"`; input is workspaceId, optional action, optional actorId, cursor and limit; the output leaves out `context.traceId`, `spanId` and `ip`). Add an iam-service handler in `services/iam-service/src/lib/handlers/` that calls `audit.repository.list`. Reads are not audited. Write handler specs. Check `/docs`. | Sonnet 5.5 |
| [x] | 7.3 Add an `activity` SectionNav section to `apps/todo-ui/src/routes/dashboard/settings.workspace.tsx`, shown to owner and admin only. Use `DataTable` with action and actor filters, relative time, and a readable action label. Add en and de messages in `apps/todo-ui/messages/*.json` with keys sorted. Write a component spec. | Sonnet 5.5 |
| [x] | 7.4 Add a Playwright spec: the owner renames the workspace and sees `workspace.renamed` under Activity; a member sees no Activity section. | Sonnet 5.5 |
| [x] | 7.5 Docs. Update the iam-service and todo-service READMEs with the audit events and `audit.list`, the `CLAUDE.md` endpoint recipe (the `audit` meta beside `intent`), and the `contracts/workspace-contracts` README. In `docs/backlog.md`, delete the done entries and the stale "Not planned" lines about social login, passkeys, two-factor and deleting your own account. Run `node scripts/docs-lint.mjs`, then `trail check` before the final commit. | Haiku 5.5 |

## Out of scope

- An OTel SDK in `apps/todo-mobile`. Sending `traceparent` from its HTTP client is a possible later task.
- Exporting audit events to a SIEM, tamper-evident hash chains (evlog `signed`) and an audit UI for account-level events.
- Production Collector deployment (Cloud Run sidecar or a managed agent). This plan only adds documented exporter blocks.
- Alerting rules, SLOs and more than one starter dashboard.
- Auditing reads, and a generator for `platforms/<cloud>/<pkg>`.

## Decisions log

| Date | Decision |
|---|---|
| 2026-11-30 | One plan for OTel and audit, OTel first. Audit context gets `traceId` from `getTraceContext()`, shown to operators only, never relied on (sampled, expiring). |
| 2026-11-30 | `libs/observability` with subpaths `.`, `./instrument`, `./log-drain`, `./orpc-middleware` and `./web`. The root entry depends only on `@opentelemetry/api`, so it is a no-op without an SDK. Only `apps/todo-ui` imports `./web`. |
| 2026-11-30 | Explicit instrumentations instead of `auto-instrumentations-node`, because `sync-bundle-dependencies.mjs` only sees real `require()` calls. Redis is proven on todo-service, because iam-service has no Redis. |
| 2026-11-30 | Generators get `--observability`, `otel` (default) or `none`. Default output changes, and the specs are updated on purpose. |
| 2026-11-30 | Local backend is `grafana/otel-lgtm` behind `otel/opentelemetry-collector-contrib`, with GCP and Grafana Cloud exporter blocks documented. A rate limit for browser ingest is not assumed to exist (checked in 3.4). |
| 2026-11-30 | The audit phase was split into model and store (5), recording (6) and read side (7) to keep each one session long. Commits go straight to `main`. |
| 2026-11-30 | Open until 5.1: evlog audit, or our own model. |
| 2026-11-30 | 1.1 settled: build adds `"additionalEntryPoints": ["services/<x>/src/instrument.ts"]` (CJS, writes `dist/instrument.js` beside an unchanged `dist/main.js`); `serve` adds `"runtimeArgs": ["--require", "./{projectRoot}/dist/instrument.js"]` (Nx interpolates `{projectRoot}`; the fork's cwd is the workspace root); Dockerfile copies `instrument.js` and runs `node --require ./instrument.js main.js`. OTel stays external (`require("@opentelemetry/...")`), also through bundled workspace libs. Instrumentations: http, undici, mongodb, ioredis; not mongoose (Better Auth uses the raw driver, and mongoose spans only duplicate the driver spans as siblings). Importing `./instrument` first in `main.ts` also works (Biome keeps it first) but is the fallback: it depends on import order surviving edits. |
| 2026-11-30 | 1.4/1.5 as built: `libs/observability/instrument` exports `runInstrumentation({ serviceName })` instead of being a bare side-effect import, so each service names itself with no import-order hazard (`OTEL_SERVICE_NAME` still wins). The SDK starts through `startNodeSdk` in env mode, so exporters, sampler and propagators follow the standard `OTEL_*` variables; the exporter, resources, sdk-metrics and semantic-conventions packages stay out of our catalog because sdk-node bundles its own. `@opentelemetry/sdk-trace` is a dev dependency for specs only. |
| 2026-11-30 | Phase 2 as built: (1) `@orpc/otel` exists and is used for oRPC's native spans; it is pinned to `1.15.0` to match `@orpc/server` (a different `@orpc/shared` never sees its config) and re-enabled after the SDK starts, because it loads as ESM with its own `@opentelemetry/api` copy and would otherwise hold a no-op tracer. Our own `createSpanMiddleware` still names the procedure span `workspaces.create` and tags `user.id` and `workspace.id`. (2) The custom `http.server.duration` metric was dropped: `instrumentation-http` already records `http.server.request.duration`, so only `auth.failures` and `workspace.invites.accepted` are ours. (3) CORS: only the Hono `cors` on mounts (Better Auth) needed `traceparent` and `tracestate`; oRPC's `CORSPlugin` echoes the requested headers by design, so it stays as is, with specs for both. (4) Logs go through an evlog plugin (`initLogger({ plugins })`, which evlog merges into the request logger), not a separate drain wiring in `service-server.ts`. (5) Grafana's data is a named volume: Loki returned 503 on every OTLP log write with a macOS bind mount. |
| 2026-11-30 | Phase 3 as built: (1) `@opentelemetry/sdk-trace-web` has no 3.x line (latest 2.12 peers `api <1.10`), so the browser uses `TracerProvider` + `StackContextManager` from `sdk-trace` 3.1 instead of `WebTracerProvider`. (2) Fetch and document load use `@opentelemetry/browser-instrumentation/experimental/*` (the classic `instrumentation-fetch` and `-document-load` are deprecated); it is a 0.x experimental package, so expect breaking changes on upgrade. It also has navigation, resource timing, errors and web-vitals instrumentations that emit log events; we keep our own vitals histograms and error spans. (3) URL privacy lives in one span processor `onEnding` (writable span), not in per-instrumentation hooks, so fetch, document load and resource spans are all covered; `url.query` and `url.fragment` are blanked because attributes cannot be deleted. (4) `traceparent` allowlist is one anchored regex per origin (`^origin(?:[/?#]|$)`), an invalid origin is dropped, and the exporter's own requests are ignored by the same matcher. (5) Dev defaults `VITE_OTEL_COLLECTOR_URL` to the local Collector and samples 100%; a production build sends nothing until it is set; unit tests (`MODE=test`) never start the SDK. (6) Contrib 0.166 has no rate limiter (only `memory_limiter`), so a per-IP limit on the public OTLP/HTTP port is documented for a reverse proxy in `LOCAL_INFRA/README.md`; the Collector's `transform/redact` strips query strings again server-side. (7) The Playwright spec uses `workspaces.create` on iam-service, not a todo, because todo-service cannot bind port 3000 here (another project holds it), and it also reads what the browser sent to the Collector and asserts no query-string token is in it. (8) 3.2 was written inline on Sonnet 5.5 with a review by the advisor, not by the Opus subagent the plan names; ask for an Opus pass over `libs/observability/src/lib/web-privacy.ts` if you want one. (9) Grafana moved from 3003 to 9300: 3xxx is the services' range, and 4300 is taken by another project. |
| 2026-11-30 | Phase 4 as built: (1) `--observability=otel\|none` (default `otel`) on both generators. The service gets all six OTel packages because `libs/observability` imports every instrumentation (http, undici, mongodb, ioredis, sdk-node, `@orpc/otel`), not only the ones the service uses; the router gets `createSpanMiddleware()`. (2) Cloud Run config only carries a comment about `OTEL_EXPORTER_OTLP_ENDPOINT`, since a placeholder URL would send spans nowhere. (3) The web app reads `VITE_API_ORIGINS` (comma separated, empty by default) so only your API origins get `traceparent`. (4) Verified by really generating a service and an app, then typecheck and build, and running the service with `--require ./instrument.js`; this caught an implicit `any` on `VITE_API_ORIGINS`. Two older generator gaps fixed in the same phase: the web app `test` target is `vitest run --passWithNoTests` (it failed with "No test files found"), and generated service READMEs now have the `## API` section `docs-lint` requires. |
| 2026-11-30 | 5.1 verdict (Opus subagent, evlog 2.28.1): own Mongo model, with evlog reused only for types and `auditDiff`. `evlog/audit` is not a subpath (the API is in the root `evlog` export). Drains are fire-and-forget and cannot take a Mongo session, so a row could neither join a transaction nor be guaranteed; the model lacks `workspaceId`, `service`, `spanId` and a per-action field allow-list; global email masking would corrupt the actor snapshot; `evlog/better-auth` has no lifecycle hooks, so 6.4 adds Better Auth `hooks.after`/`databaseHooks` itself. Phase 5 as built: `audit-model` has the 13 actions, `AUDIT_CHANGE_FIELDS` and `pickAllowedChanges`; `audit-domain` has `record` and `list` only, cursor = last row's time and id, TTL index only when `retentionDays` is set, tests on an in-memory replica set so session commit and abort are real. |
| 2026-11-30 | Phase 6 as built: (1) The audit middleware is in `domains/audit-domain` (it needs the repository and nothing else, and both services already depend on the domain), and runs BEFORE `createRequireIntent`, not after: an intent refusal throws before a later middleware runs, so only an earlier one can record a denied attempt. It reads `workspaceId` from the input. (2) Contract meta is `audit: { action, target?, changes? }` with extractors typed `any` (`AuditProcedureMeta`): oRPC's `.meta()` merge drops method bivariance. Action names stay separate from intents (a permission to attempt vs a record of what happened; `member:invite` covers invite and revoke) but share resource prefixes; the single source per procedure is its `.meta({ intent, audit })`. (3) Transactional rows: `setMemberRole`, `removeMember` and `acceptInvitation` take an optional `audit` hook that runs inside the change's transaction (Opus review), and the handler passes `context.audit.record({ session })`. Without the hook nothing changes and no replica set is needed. (4) `open.router(...)` re-applies the `open` chain to guarded procedures, which ran the audit middleware twice and wrote two rows; the middleware is now idempotent (the outer run owns the recorder). (5) Account events are a Better Auth `hooks.after` (`account-audit.ts`) keyed by request path: `evlog/better-auth` has no lifecycle hooks. Two-factor counts as enabled when a signed-in user without it verifies a TOTP code (that completes setup); password reset is not recorded because it has no signed-in actor. (6) Not audited: `transferOwner` and workspace delete (not in the action list). Account rows have no `workspaceId`, so Phase 7's workspace feed does not show them. |
| 2026-11-30 | Trace clean-up after Phase 6: (1) iam-service's router is now `implementers.router` (a bare `implement(...)`), not `open.router(...)`, so authenticate, audit and the span run once per call (a regression test counts `getSession`); the idempotent audit middleware stays as a guard. (2) todo-service got the per-procedure span middleware it lacked. (3) Server spans are named `METHOD /route` with ids masked, preflights and `GET /` are not traced, and calls to the Collector are ignored. (4) Browser spans flush every second and on `pagehide`, and fetch spans are named by route. Checked in Tempo after the e2e: every trace is complete except the requests of the last ~2 s of a run, whose parent span dies with the closed page or the killed server. |
