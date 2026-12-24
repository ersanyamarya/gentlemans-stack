# Frontend error reporting plan

Errors in a web app reach the team with enough detail to fix them, using OpenTelemetry only. The browser sends each error to
the OpenTelemetry Collector as a log record, and the Collector decides where it goes: Grafana today, something else later by
editing `LOCAL_INFRA/otel-collector/config.yaml`. When every phase is done, a crash shows the user a proper error screen,
appears on a Grafana dashboard with its release and stack, can fire an alert, and decodes to the original source line with one command.

## How to use this plan

- One phase per coordinator session, in order. Tick a task's box (`[ ]` → `[x]`) in the commit that finishes it.
- Branching: one branch for the whole plan, `feat/frontend-error-reporting`, created from an up-to-date `main`, and one pull
  request at the end (`main` is protected: pull request, required checks, rebase merge). Never commit, push or open the pull
  request without the user's explicit yes; each needs its own. Until the user says yes to a commit, tick the box in the working tree.
- **Docs conflicts:** `feat/queue-account-mails` (commit 16bbaf1, unpushed when this was written) also edits `docs/backlog.md`,
  `docs/identity.md`, `docs/overview.md` and the stack pages. Phase 5 holds almost all docs edits. Before it, check whether
  that branch has merged and, if so, ask the user before rebasing.
- **Model column:** `claude-agent/haiku` mechanical, `claude-agent/sonnet` normal implementation, `claude-agent/opus` only for:
  - 2.1, the browser redaction: security-sensitive. A missed case sends a reset token to a log store, and nothing fails when it does.
  - 2.2, the Collector redaction: security-sensitive, and it rewrites every service's logs too. `error_mode: ignore` hides mistakes.
- **Roster:** small = `claude-agent/haiku` (Haiku 5.5), mid = `claude-agent/sonnet` (Sonnet 5.6), large = `claude-agent/opus` (Opus 5.6).
- **The coordinator runs on `claude-agent/sonnet` and never switches model** (the prompt cache is per model). Sonnet rows run inline.
- **Haiku and opus rows run as subagents** through OpenCode's `subagent` tool, with the Model column's string in `model`. The brief must
  stand alone: task row, files, ground rules, "Done when" check and, for opus, its reason. The coordinator reviews the diff,
  runs `pnpm nx test <project>`, then ticks the box.
- **Batch:** consecutive haiku rows on nearby files go to one subagent; a lone one-file haiku row runs inline. Subagents on the
  same files run one after another.
- A task runs in its own session, started with that tier's model, only if the user wants to steer it.
- Ask before going beyond a phase's tasks. Log decisions and surprises in "Decisions log".

## Ground rules

**Layout and dependencies**

- Browser telemetry lives in `libs/observability` (`src/web.ts`, `src/lib/web-*.ts`). `apps/todo-ui` only wires it.
- `@opentelemetry/api` 1.10 already exports `logs` and `SeverityNumber`, so `@opentelemetry/api-logs` is not needed.
  `@opentelemetry/sdk-logs` 3.2.0 and `@opentelemetry/exporter-logs-otlp-http` 0.303.0 are installed only through
  `sdk-node`: add both to the catalog in `pnpm-workspace.yaml`, the root `package.json` and `libs/observability/package.json`.
- OpenTelemetry stays loaded on demand. Code that runs before it (the queue, the router hook) must not import it.
- Bundle room is small: all JavaScript was 418.0 KB of a 430 KB gzip budget on 2026-12-24. Run
  `node scripts/checks/check-bundle-size.mjs todo-ui` after a build. If it fails, stop and ask; do not raise the budget.
- Factory functions, sorted keys, no `console.log`, visible text through Paraglide messages in both `en.json` and `de.json`.

**Router facts, read in `@tanstack/react-router` 1.171.0**

- `defaultOnCatch` runs only on a route that has an error component (`errorComponent` or `defaultErrorComponent`). Set
  alone it does nothing: the global boundary catches the error and in production reports it to nobody.
- An error component on the root route replaces what `component` renders. `RootComponent` in `__root.tsx` renders `<html>`, so
  the document must move to `shellComponent`, which wraps the error component too.
- A route chunk that fails to load reloads the page once before the error reaches the boundary.

**Telemetry facts**

- `transform/redact` covers traces only. Browser log records and service logs share the `logs` pipeline.
- CORS needs no change: `/v1/logs` uses the same origin and `content-type` header as traces.
- Loki turns dots in attribute names into underscores (`exception.type` becomes `exception_type`).
- `nx.json` names no environment variable as a build input, so a cached `todo-ui` build can carry an old `VITE_*` value.

**Safety**

- Until task 2.1 is done, no stack leaves the browser. Never send form values, request bodies, query strings, fragments or a user's email.
- The Collector is public and does not rate-limit. Keep the cap of 20 reports per page (`MAX_ERRORS_PER_PAGE`).
- "Every error" means every error the page can see and send. Ad blockers, a dead network, the cap and an opaque cross-origin
  `Script error.` still lose some. Say so in the docs.

**Testing**

- Unit: `pnpm nx test observability`, `pnpm nx test todo-ui`. Scripts: `pnpm test:scripts`. Coverage limits are never lowered.
- E2e specs answer `http://localhost:4318/v1/logs` with `page.route`, so they need no Collector. Only one worktree may run them at a time.
- Full gates before the pull request: `pnpm verify`, `pnpm check:mutations --base main`, `pnpm nx e2e todo-ui`,
  `node scripts/checks/docs-lint.mjs`.
- Look up current docs (Context7) before writing OpenTelemetry logs, TanStack Router, Vite, Loki or Grafana provisioning code.

## Phase 1: Catch everything

**Value:** Every browser error the page can see reaches the Collector, including render crashes and errors thrown before
OpenTelemetry has loaded, and the user sees a translated error screen instead of the router's default.
**Done when:** `pnpm nx test observability` and `pnpm nx test todo-ui` pass; the new e2e spec passes; the bundle size check
passes; and with `pnpm infra:up` running, an error thrown in the dev app shows in Grafana, Explore, Loki.

| Done | Task | Model |
|---|---|---|
| [x] | 1.1 Prove the gap first. In a new `apps/todo-ui/src/router.spec.tsx`, render a route that throws, using the real `getRouter` options. Assert that a window `error` listener hears nothing and that the router's boundary catches the error. If the listener does hear it, stop and log it: task 1.5 changes. | claude-agent/sonnet |
| [x] | 1.2 Add the two logs packages to the catalog, the root `package.json` and `libs/observability/package.json`, run `pnpm install`, and accept `logs` as a signal in `collectorSignalUrl` (`web-config.ts`), with a test. | claude-agent/haiku |
| [x] | 1.3 Add an OpenTelemetry-free error queue in `libs/observability/src/lib/web-error-queue.ts`, exported as the subpath `./web-errors`. It holds `ERROR_QUEUE_SCRIPT`, a constant inline script that listens for `error` and `unhandledrejection` from the first moment and queues at most 20, and `reportBrowserError(error, { kind })`, which adds to the same queue. Test the script by running it in jsdom. | claude-agent/sonnet |
| [x] | 1.4 Send errors as log records. In `web.ts` create a `LoggerProvider` with `BatchLogRecordProcessor` and `OTLPLogExporter`, and flush and shut it down with the other providers. Rewrite `web-errors.ts` to drain the queue, then report live: event name `exception`, severity ERROR, a readable body, `exception.type`, `exception.message`, `error.kind`. Keep the cap, report the same error object once, listen directly if the script is absent, and remove the `browser.error` span. Test that a sample ratio of 0 still exports the error. | claude-agent/sonnet |
| [x] | 1.5 Add the error screen in `apps/todo-ui/src/features/errors/error-screen.tsx` from existing design-system parts: a title, a short text, "Try again" (the router's `reset` plus `router.invalidate()`) and a link home, in English and German. Never show the raw message in production. Set it as `defaultErrorComponent` in `router.tsx`, together with a `defaultOnCatch` that calls `reportBrowserError` with kind `render`. Extend the 1.1 spec to expect the screen and one report. | claude-agent/sonnet |
| [x] | 1.6 In `__root.tsx`, move the document to `shellComponent` so a crash in the root route still renders inside `<html>` with styles, and put `ERROR_QUEUE_SCRIPT` first in `<head>` with the nonce. Check the theme, the toaster and hydration still work, and that `apps/todo-ui/e2e/csp.spec.ts` passes against the production build. | claude-agent/sonnet |
| [x] | 1.7 Add `apps/todo-ui/e2e/error-reporting.spec.ts`: an uncaught error, a rejected promise and a route chunk that fails to load each produce one record sent to `/v1/logs`, and the chunk failure shows the error screen (after the router's single reload). | claude-agent/sonnet |

## Phase 2: Make it useful

**Value:** Each error says where it broke, in which release, on which page and near which backend request, with secrets
removed in the browser and again in the Collector.
**Done when:** the redaction tests pass; the Collector config validates; a test record sent to the local Collector with a
token in its URL, message and stack shows none of them in Loki; and a real error in Loki carries a stack, a release and a page.

| Done | Task | Model |
|---|---|---|
| [x] | 2.1 Add `sanitizeStack` to `web-privacy.ts` and extend `sanitizeMessage`. Every URL loses its credentials, query and fragment, but a stack frame keeps its `:line:column`: `stripUrl` on `https://a.test/x.js?v=1:10:5` drops it today, which would break Phase 4. Also mask bearer tokens, JWTs and `token=`, `password=`, `secret=` and `code=` style pairs outside URLs. Cap the stack at 8 KB on a whole line. Test Chrome, Firefox and Safari stacks, and a reset link's `#token=`. | claude-agent/opus |
| [x] | 2.2 Add `log_statements` to `transform/redact` and add the processor to the `logs` pipeline before `batch`. Apply the trace rules plus URL query and fragment removal in the body, the message and the stack, keeping `:line:column`. The Collector's regex engine has no lookahead, and `$` in a replacement is written `$$`. Handle bodies that are not strings. Send sample records from the browser and from a service and record before and after in the Decisions log: normal service logs must be unchanged. | claude-agent/opus |
| [x] | 2.3 Send `exception.stacktrace` through `sanitizeStack`, including the `cause` chain up to three levels. A thrown value that is not an `Error` still gets a type. Extend `web-errors.spec.ts`. | claude-agent/sonnet |
| [x] | 2.4 Add the page as `url.path`, passed through `normalizeRoute` so ids and tokens in a path become `:id`. | claude-agent/haiku |
| [x] | 2.5 Add the release. `apps/todo-ui/vite.config.mts` sets `VITE_RELEASE` from the environment (a commit SHA in CI) or falls back to the `package.json` version, and `lib/observability.ts` passes it as `serviceVersion`. List `VITE_RELEASE` and the other `VITE_*` variables the app reads as Nx inputs of the `build` target. Prove that changing the value rebuilds. | claude-agent/sonnet |
| [x] | 2.6 Add the trace id. A record made inside an active span gets its trace id from the SDK. Most errors happen outside one, so remember the trace id of the latest API request (the `requestHook` of `FetchInstrumentation`; confirm it runs for unsampled spans) and send it as `browser.last_trace_id`. The name must say it is the latest request, not the cause. It still finds the service's log line when the trace was not sampled. | claude-agent/sonnet |
| [x] | 2.7 Extend the e2e spec: an error whose message and page URL hold a secret sends a record with a stack, a release and no secret. | claude-agent/haiku |

## Phase 3: See it

**Value:** The team opens one dashboard to see which errors happen, where and since which release, and an alert fires on a spike.
**Done when:** after `pnpm infra:up`, the Frontend errors dashboard loads with data from a test error, and throwing more
errors than the threshold turns the alert to Firing in Grafana.

| Done | Task | Model |
|---|---|---|
| [x] | 3.1 Send one real error to local Grafana and write down in the Decisions log the exact Loki names of every field (`service_name`, `exception_type`, `error_kind`, the release, the event name) and of the trace id on service logs. Tasks 3.2 and 3.3 use only these. | claude-agent/sonnet |
| [x] | 3.2 Add `LOCAL_INFRA/grafana/dashboards/errors.json` (uid `gs-errors`, data source uid `loki`) for web app and service errors: over time, top errors, by release and page, stacks, and a link from `browser.last_trace_id` to the service logs. | claude-agent/sonnet |
| [x] | 3.3 Add `LOCAL_INFRA/grafana/alerting/errors.yaml` with two rules, more than 10 errors in 5 minutes for one app (browser) or one service (5xx or no status). Mount it in `LOCAL_INFRA/docker-compose.yml`. Add no contact point. | claude-agent/sonnet |
| [x] | 3.4 Describe the dashboard, the alert and how to add a contact point in `LOCAL_INFRA/README.md`. | claude-agent/haiku |

## Phase 4: Source maps

**Value:** One command turns a minified production stack into original files and lines, and the maps are never public.
**Done when:** after `pnpm nx build todo-ui`, no `.map` file exists under `apps/todo-ui/.output`; an error thrown in that
build, copied from Loki into the script, prints the right source file and line; and `pnpm test:scripts` passes.

| Done | Task | Model |
|---|---|---|
| [x] | 4.1 Build hidden source maps for the client (`environments.client.build.sourcemap: "hidden"`) and move them after the build with a new `scripts/observability/keep-source-maps.mjs`, from `.output/public` to `apps/todo-ui/.source-maps/<release>/`. It exits non-zero if a map is left under `.output`. Run it in the `build` target, add the folder to the target's `outputs` and to `.gitignore`, and check that a cached build restores it. `apps/todo-ui/Dockerfile` copies `.output` only, so the image gets no maps. | claude-agent/sonnet |
| [x] | 4.2 Write `scripts/observability/decode-stack.mjs`, loading the `script-writer` skill first. It reads a stack from standard input or a file, takes `--maps <dir>`, and decodes each frame with Node's own `SourceMap` from `node:module` (`findOrigin` counts from 1), so no dependency is added. Support Chrome, Firefox and Safari frames. Use only the base name of a URL to find a map, never its path, fetch nothing, and leave an unknown frame unchanged. | claude-agent/sonnet |
| [x] | 4.3 Test both scripts with `node:test` and a small fixture map: a decoded frame, a missing map, a path that tries to leave the folder, a map left behind. | claude-agent/haiku |
| [x] | 4.4 Keep the maps of a CI build. No workflow deploys `todo-ui` today, so upload `.source-maps` as an artifact from the app build in `.github/workflows/_budgets.yml`, with `VITE_RELEASE` set to the commit SHA. Set a retention period, note that artifacts of a public repository can be downloaded by others, and run `actionlint`. | claude-agent/sonnet |
| [x] | 4.5 Try it end to end: serve the production build with the Collector URL set, throw an error, copy the stack from Grafana, decode it, and record the result in the Decisions log. | claude-agent/sonnet |

## Phase 5: Docs and generator

**Value:** A newly generated web app reports errors from its first run, and the docs explain how to use and redirect it.
**Done when:** the generator tests pass; an app generated into a scratch copy builds, shows the error screen and sends an
error record; a person new to Gentleman's Stack can understand, from the docs alone, how errors travel in the web app and
in the services, how to see one and how to change the backend; and every full gate in "Testing" passes.

| Done | Task | Model |
|---|---|---|
| [ ] | 5.1 Update `tools/nx-plugin/generators/deployable-web-app/generator.js`: always generate a translated error screen and a `shellComponent` root. With `--observability=otel`, also add the queue script, `defaultOnCatch`, the release, hidden maps and the build inputs. Cover both router templates (with and without `createLocalizedRouter`) and an app without a design system. | claude-agent/sonnet |
| [ ] | 5.2 Extend `generator.spec.js`: the pieces above exist with `otel`, and `none` has the error screen but no import from the observability package. | claude-agent/haiku |
| [ ] | 5.3 Generate an app in a scratch copy of the repo, build it, throw an error, then delete the copy. | claude-agent/sonnet |
| [ ] | 5.4 Update `docs/observability.md`: how an error travels in the web app and in the services, how to see one, what is removed, what can still be lost, how to decode a stack, and how to send errors to another backend by editing only the Collector. Correct the line saying the Collector strips traces only. Update `docs/stack-operations.md` with why there is no Sentry SDK. | claude-agent/sonnet |
| [ ] | 5.5 Update the reference docs: `libs/observability/README.md` (the new subpath), `README.md` (`VITE_RELEASE`), `docs/generators.md`, `docs/ci-cd.md`, the "Error reporting" entry in `docs/backlog.md` (delete it), and `docs/scripts.md` through `pnpm docs:scripts`. | claude-agent/haiku |
| [ ] | 5.6 Add short entries to `docs/learnings.md` for the traps hit on the way, such as `defaultOnCatch` needing an error component. | claude-agent/haiku |
| [ ] | 5.7 Run every full gate, fill the pull request template with the output of `pnpm review:focus`, and ask the user before each commit, the push and the pull request. Ask whether to delete this plan file in the last commit, as earlier plans were. | claude-agent/sonnet |

## Out of scope

- Errors during the server render and the Flutter app.
- Session replay, and grouping, assigning or resolving issues.
- Sentry or any other vendor SDK, a third-party symbolicator processor, or a custom Collector build.
- Automatic decoding of stacks inside Grafana. Decoding is on demand.
- Reporting failed API calls the app already handles; the service logs them.
- Rate limiting at the Collector. `docs/observability.md` already asks for a proxy in production.
- Alert delivery (email, Slack), and a deploy workflow for `todo-ui`.
- The docs site (`apps/docs`), which sends no telemetry.

## Decisions log

| Date | Decision |
|---|---|
| 2026-12-24 | User: OpenTelemetry only. The browser sends errors only to the Collector, which decides where they go (Grafana LGTM now). |
| 2026-12-24 | User: five phases as above, one branch and one pull request, roster haiku, sonnet and opus. |
| 2026-12-24 | Errors are log records, not spans, because the 10% trace sampling drops about 90% of error spans. The old span is removed so nothing is counted twice. |
| 2026-12-24 | Keep our own listener instead of the `ErrorsInstrumentation` that ships in the installed `@opentelemetry/browser-instrumentation` 0.15. That one is experimental, has no cap per page, sends the raw message and stack, and cannot see errors from before it loads. We use the same event name and attribute names, so switching later is easy. |
| 2026-12-24 | An inline queue script was added to Phase 1. OpenTelemetry loads after hydration, so earlier errors would be lost, which "every error" rules out. |
| 2026-12-24 | The stack ships in Phase 2, not Phase 1, so no stack leaves the browser before its redaction exists. |
| 2026-12-24 | The decoder uses Node's built-in `SourceMap`, so no source map package is added. |
| 2026-12-24 | Gap, to confirm with the user in Phase 3: the alert threshold (10 errors in 5 minutes) is a starting guess, not measured. |
| 2026-12-24 | Gap, to confirm with the user in Phase 4: where production maps are kept. The plan uses a CI artifact because nothing deploys `todo-ui` yet. |
| 2026-12-24 | This page is not in `apps/docs/site-pages.json`, so the docs site does not publish it and `docs-lint` does not check its content. |
| 2026-12-24 | Phase 1 done. Task 1.1 confirmed the gap: a render error never reaches a `window` listener. Under Vitest the OTLP exporter resolves to its Node build, so `web.spec.ts` replaces it to see what is sent. |
| 2026-12-24 | 2.2: log redaction uses `error_mode: propagate`, so a request that fails to be redacted is rejected, not stored. Checked against local Loki: a token in a URL in the body, message or stack is removed (`https://a.test/a.js?v=T:10:25` becomes `https://a.test/a.js:10:25`), and ordinary records are unchanged. Not covered by the Collector: secrets outside a URL, tokens in a path segment, resource attributes. Traces keep their old rules. |
| 2026-12-24 | 2.1: redaction is by pattern. Still not masked: a secret in a URL path, invalid URLs with `/`, `#` or `?` in the password, unlisted query keys on a relative address without `/`, and secrets written as prose. `stripUrl` also changed for spans: it now strips queries with newlines and credentials with a raw `@`. |
| 2026-12-24 | 2.6: the trace id is of the latest `fetch`, taken in the instrumentation's `requestHook`, which runs for unsampled requests too. |
| 2026-12-24 | User: commit each phase once its checks pass (no push or pull request without asking), alert at 10 errors in 5 minutes, add backend service errors with their own alert to Phase 3, keep production source maps as a CI artifact. |
| 2026-12-24 | 3.1: Loki fields are `service_name`, `service_version`, `exception_type`, `exception_message`, `exception_stacktrace`, `error_kind` (only browser errors have it), `url_path`, `browser_last_trace_id`; service logs have `trace_id`, `httpStatus`, `appErrorCode`, `path`, `error_stack`. The event name is not stored. |
| 2026-12-24 | 3.3: services log an expected 401 as an error, so the service alert counts only 5xx and errors without a status. Both alerts were seen Firing. Loki keeps one copy of identical lines from the same millisecond, so a tight loop is undercounted; the browser sends them all. |
| 2026-12-24 | Phase 4.5 found the production build of `todo-ui` broken on `main`: chunk import cycles from the vendor group, so it never hydrated. Fixed in its own commit (React only gets a chunk) with a cycle check in `check-bundle-size.mjs`. Every earlier browser check had run on the dev server; the CSP spec ran on the build but checks the policy only. |
| 2026-12-24 | 4.5: on the production build, a `history.pushState` failure reached Loki and decoded to `@tanstack/history/dist/esm/index.js:329:33`; `browser.last_trace_id` found the `get-session` line of iam-service with 10% sampling. |
