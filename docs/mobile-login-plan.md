# Login in todo-mobile

This plan adds email and password login to the Flutter app `apps/todo-mobile`. It covers sign up, sign in and sign out,
and restoring the session when the app restarts. After sign-in the user picks a workspace and sees its todos, read-only,
from todo-service. The HTTP clients are Dart code generated from the IAM and todo-service OpenAPI specs. When every phase
is done, the backlog entry "Login in todo-mobile (planned)" is deleted and so is this file.

## How to use this plan

- One phase per coordinator session, in order. Tick a task's box (`[ ]` → `[x]`) in the commit that finishes it.
- Branching: work directly on `main`, with no feature branches. A phase ends with one commit on `main` once its Done when
  checks pass. Run `trail check` before each commit. Never push unless asked.
- **Model column:** Haiku 5.5 for mechanical work, Sonnet 5.5 for normal implementation, and Opus 5.5 only for these two:
  - Phase 0, native-client contract test: a spec every later phase builds on. If it is wrong, the whole app is built on
    a false assumption about Origin checks, the `set-auth-token` header and the two-factor response.
  - Phase 2, token store and auth interceptor: security-sensitive. It handles the session token, decides where it is kept
    and keeps it out of every log line.
- **The coordinator runs on Sonnet 5.5 and never switches model** (the prompt cache is per model). Sonnet 5.5 rows run
  inline.
- **Haiku 5.5 and Opus 5.5 rows run as subagents** with the Agent tool's `model` set. The brief must stand alone: the
  task row, its files, the phase's "Done when" check and, for Opus 5.5, its reason. The coordinator reviews the diff, then
  runs `pnpm nx run todo-mobile:format`, `pnpm nx run todo-mobile:analyze` and `pnpm nx run todo-mobile:test` (and
  `pnpm nx test iam-service` in Phase 0), then ticks the box.
- **Batch:** consecutive Haiku 5.5 rows on nearby files go to one subagent; a lone one-file Haiku 5.5 row runs inline.
  Subagents on the same files run one after another.
- A task runs in its own session (`start_session` with `model`, or `claude --model <id>`) only if the user wants to
  steer it.
- Ask before going beyond a phase's tasks. Log decisions and surprises in "Decisions log".

## Ground rules

- **Runtime:** Flutter app `apps/todo-mobile` (package `todo_mobile`, Dart SDK `^3.13.4`). Today it depends only on
  `go_router` and `logging`. Services are Node/TypeScript: IAM on port 33001 (Better Auth 1.7.28, mounted at `/api/auth`)
  and todo-service on port 33002. Each serves `GET /openapi.json`.
- **New Dart dependencies, nothing else:** `dio` and `flutter_secure_storage`, with `swagger_parser` as the only dev
  dependency (Phase 1 found that swagger_parser 2.x generates plain Dio clients with no build step). No
  state-management package, no Hive, no `flutter_dotenv`.
- **Layout:**
  - `lib/data/api/` holds the generated clients. Never hand-edit them; regenerate.
  - `schemes/` holds the fetched specs.
  - `lib/core/config/` holds base URLs, `lib/core/auth/` the token store, interceptor and `AuthController`.
  - `lib/features/auth/`, `lib/features/workspaces/` and `lib/features/todos/` hold the screens, added with the
    `add-flutter-page` skill.
- **Client generation:** use the `flutter-sync-engine` skill's "Generate or refresh a REST client only" row. Do not use
  its Hive or dotenv templates. `scripts/flutter/sync-api-schema.mjs` is the one regeneration script. Today it fetches a
  single spec (default `http://localhost:33002/openapi.json`) into `schemes/openapi.json`, drops operations tagged `Web`
  (`filter-app-spec.mjs`) and runs `swagger_parser`, `build_runner` and `dart format`. `scripts/flutter/lib/app.mjs`
  turns generation on when `pubspec.yaml` has a `swagger_parser:` entry.
- **Base URLs:** read with `String.fromEnvironment` (`IAM_BASE_URL`, `TODO_BASE_URL`). When a value is empty, fall back by
  platform: `http://10.0.2.2:<port>` on Android, `http://localhost:<port>` elsewhere. That way plain
  `pnpm nx run todo-mobile:run` works without flags.
- **Testing:** `flutter test` with fakes, never a live server.
  - `AuthController` gets a token-store interface, because `flutter_secure_storage` has no plugin under `flutter test`.
  - HTTP tests use a fake Dio `HttpClientAdapter` written in the test, not a new mocking package.
  - IAM server tests are Vitest in `services/iam-service/__tests__/`.
- **Safety:**
  - The session token is stored only in `flutter_secure_storage`.
  - It never appears in a log line, an exception message, `toString()` or a test snapshot.
  - Logging goes through named loggers from `lib/core/logging/app_logger.dart` (`Logger('app.auth')`,
    `Logger('app.api')`).
  - Cleartext HTTP is allowed in debug builds only.
- **Facts verified while planning (Better Auth 1.7.28 in `node_modules`):**
  - `validateOrigin` returns early when the request carries no `Cookie` header.
  - `/sign-in/email` uses `formCsrfMiddleware`, which only validates when a cookie, `Sec-Fetch-*` headers, `Origin` or
    `Referer` is present.
  - So a Dio client with no cookie jar should pass without any `trustedOrigins` change. Phase 0 turns this into a test.
  - The two-factor plugin answers sign-in with `twoFactorRedirect: true` and no session.
  - `set-auth-token` is a response header that the OpenAPI spec does not describe, so generated Retrofit methods cannot
    return it.
- **Facts to verify before coding:**
  - How the installed `swagger_parser` version configures several schemas. Its `CONFIGURATION.md` describes an `inputs:`
    map in recent versions; older versions use a `schemes:` list. Check via Context7 against the resolved version.
  - The shape of Better Auth's sign-up, sign-in, sign-out and get-session responses in IAM's merged `/openapi.json`
    (namespace `Auth`, so components are named `Auth*`).
  - Whether `pnpm nx run todo-mobile:run` forwards extra args such as `--dart-define` to `flutter run`.
- `analysis_options.yaml` is shared across gentlemans-stack apps and already excludes `lib/**/*.g.dart`. Any further
  exclude for generated clients must also go into the `mobile-app` generator template in `tools/nx-plugin`, so the copies
  stay identical.

## Phase 0: Prove the server works for a native client

**Value:** A test proves that IAM and todo-service accept a client with no Origin and no cookies, using only a bearer
token. Every later phase builds on this instead of on an assumption.
**Done when:** `pnpm nx test iam-service` passes with the new native-client tests. The Decisions log records each server
change the tests showed was needed, or states "none needed".

| Done | Task | Model |
|---|---|---|
| [x] | In `services/iam-service/__tests__/` (next to `app.spec.ts`, same setup), add a native-client spec. Sign up with `POST /api/auth/sign-up/email` and sign in with `POST /api/auth/sign-in/email`, sending no `Origin`, `Referer`, `Cookie` or `Sec-Fetch-*` headers. Assert a `set-auth-token` header comes back. `GET /api/auth/get-session` and `GET /api/workspaces` with `Authorization: Bearer` succeed. `POST /api/auth/sign-out` with the bearer revokes it, so get-session then returns no session. An account with two-factor enabled gets `twoFactorRedirect: true` and no `set-auth-token`. If a case fails, make the smallest server fix and log it. | Opus 5.5 |
| [x] | Confirm that todo-service accepts a forwarded bearer token. Check `libs/auth/src/iam-session-auth-provider.spec.ts` covers `Authorization: Bearer` forwarding to get-session. Add the missing case there only if it is absent. | Sonnet 5.5 |
| [x] | With both services running locally, fetch `http://localhost:33001/openapi.json` and `http://localhost:33002/openapi.json`. Record in the Decisions log whether the `Auth*` operations the app needs (sign-up/email, sign-in/email, sign-out, get-session) have usable request and response schemas. Also record whether the list-workspaces and list-todos operations do. Do not change the server for spec quality in this phase. | Sonnet 5.5 |

## Phase 1: Generated Dart clients

**Value:** The app has typed IAM and todo-service clients, and one command regenerates them from the running services.
**Done when:** `pnpm nx run todo-mobile:sync-api` (with both services running) regenerates `lib/data/api/` and leaves
`git status` clean on a second run. `pnpm nx run todo-mobile:format`, `pnpm nx run todo-mobile:analyze` and
`pnpm nx run todo-mobile:test` pass.

| Done | Task | Model |
|---|---|---|
| [x] | Add the Ground rules dependencies to `apps/todo-mobile/pubspec.yaml` (sorted, as `sort_pub_dependencies` requires) and run `pnpm nx run todo-mobile:pub-get`. | Haiku 5.5 |
| [x] | Extend `scripts/flutter/sync-api-schema.mjs` to fetch several named specs. Default for todo-mobile: `iam` from `http://localhost:33001/openapi.json` and `todo` from `http://localhost:33002/openapi.json`, with a `--url <name>=<url>` override. Write each to `schemes/<name>.json` through `filterAppSpec`. Keep single-URL use working, and update its `HELP` and the tests next to `filter-app-spec.test.mjs` where behaviour changes. Follow the `script-writer` skill. | Sonnet 5.5 |
| [x] | Optionally trim the IAM spec to the operations the app calls (the `Auth*` four, plus the workspace routes), to keep admin, passkey and two-factor routes out of the generated code. Do this only if Phase 0 found that they break or bloat generation. Do it as an option on `filterAppSpec` with a test. | Sonnet 5.5 |
| [x] | Write `apps/todo-mobile/swagger_parser.yaml`, starting from the skill's `swagger_parser.yaml.template`. Use the multi-schema form verified for the installed version: one input per spec, output `lib/data/api/iam` and `lib/data/api/todo`, Retrofit and json_serializable. Make the script's cleanup clear exactly those generated folders. Add an Nx target `sync-api` to `apps/todo-mobile/project.json` that runs the script for `todo-mobile`. Add `{projectRoot}/schemes/**/*` to the `flutter` named input. | Sonnet 5.5 |
| [x] | Run `pnpm nx run todo-mobile:sync-api` and commit `schemes/` and `lib/data/api/`. Fix analyzer findings in generated code only through config (see the Ground rules note on `analysis_options.yaml`). Apply the skill's `gotchas.md` to numbered class names before treating them as generator bugs. | Sonnet 5.5 |
| [x] | `lib/core/config/api_config.dart`: base URLs from `String.fromEnvironment` with the platform fallback, as described in Ground rules. Make the platform check injectable, and add a unit test for the Android, iOS and override cases. | Sonnet 5.5 |

## Phase 2: Auth core without UI

**Value:** An `AuthController` signs up, signs in, signs out and restores a session against IAM. Unit tests prove the
token is stored securely, sent to both services and never logged.
**Done when:** `pnpm nx run todo-mobile:test` passes the new auth tests, including a test that runs every auth path and
asserts no `LogRecord` contains the token. `pnpm nx run todo-mobile:analyze` is clean.

| Done | Task | Model |
|---|---|---|
| [x] | Under `lib/core/auth/`, write three pieces. (1) A `TokenStore` interface with a `flutter_secure_storage` implementation. (2) A Dio interceptor that adds `Authorization: Bearer` from the store to IAM and todo-service requests. (3) The same interceptor captures `set-auth-token` from auth responses, because the generated client cannot return it. Build the two Dio instances and generated root clients in one place, such as `lib/core/auth/api_clients.dart`. The token never reaches a log line, an exception message or `toString()`. Unit tests use a fake store and a fake `HttpClientAdapter`. | Opus 5.5 |
| [x] | `lib/core/auth/auth_controller.dart`: a `ChangeNotifier` with the status `unknown`, `signedOut` or `signedIn` (with the user's email and name), plus a last-error message. It provides `restore()` (get-session with the stored token), `signIn`, `signUp` and `signOut`. Sign-out clears the token even when the server call fails. A two-factor account is detected from the raw response (`twoFactorRedirect` or no token, not the generated DTO) and gets "Two-factor sign-in is not supported on mobile yet". A 401 from either service clears the token and moves to `signedOut`. Log through `Logger('app.auth')` per the level budget in `app_logger.dart`. | Sonnet 5.5 |
| [x] | Unit tests for `AuthController`: restore with a valid, an expired and a missing token; sign in and sign up success; wrong password; two-factor; sign-out offline; and a log-capture test asserting the token never appears. | Sonnet 5.5 |

## Phase 3: Sign-in screens and the redirect guard

**Value:** On a phone or emulator, a user can sign up, sign in, sign out, and reopen the app still signed in.
**Done when:** Format, analyze and test pass, including widget tests for the login and sign-up pages and the guard.
Manual check: start local infra and both services as in the root README, then run `pnpm nx run todo-mobile:run`. Sign
up, sign out, sign in, kill and restart the app, and it opens signed in. Sign in as a 2FA account and see the "not
supported" message. Do this on the Android emulator and on the iOS simulator.

| Done | Task | Model |
|---|---|---|
| [x] | Turn the top-level `appRouter` in `lib/core/router/app_router.dart` into `createAppRouter(AuthController auth)` with `refreshListenable: auth` and a `redirect`. While `unknown`, show a splash route. When signed out, go to `/login` and `/sign-up` only. When signed in, a visit to login goes home. Add the paths to `app_routes.dart`. `TodoMobileApp` takes the controller. `main.dart` builds the clients and controller, calls `restore()` and runs the app. | Sonnet 5.5 |
| [x] | Login and sign-up pages under `lib/features/auth/`, added with the `add-flutter-page` skill. They have email and password fields (plus name on sign-up) with basic validation, a busy state, the controller's error message, and links between the two pages. Theme values come from `lib/core/theme/` only. Put a sign-out action and the signed-in email on `HomeScreen`. | Sonnet 5.5 |
| [x] | Widget tests with a fake `AuthController`: a signed-out launch shows login; a successful sign-in lands on home; sign-out returns to login; the 2FA message shows. Update `test/widget_test.dart` to launch signed in. Update `integration_test/capture_test.dart` and `capture_actions.dart` (the `capture` store-screenshot target) to run signed in with a fake controller. | Sonnet 5.5 |
| [x] | Allow cleartext HTTP for local development, in debug builds only. Add `android:usesCleartextTraffic="true"` to `android/app/src/debug/AndroidManifest.xml` (the `main` manifest stays as it is). For iOS, add `NSAppTransportSecurity` with `NSAllowsLocalNetworking` to `ios/Runner/Info.plist` if `http://localhost` is blocked on the simulator. Record what was needed in `docs/learnings.md`. | Sonnet 5.5 |
| [x] | Docs for what this phase shipped. In `docs/identity.md`, describe the mobile app as a bearer client of sign-in (header `set-auth-token`, no cookies, no Origin). In `docs/stack-frontend.md`, add entries for `dio`, `retrofit`, `swagger_parser` and `flutter_secure_storage`, with a row in `docs/stack.md`'s index table if that is the pattern. Run `node scripts/docs-lint.mjs`. | Haiku 5.5 |

## Phase 4: Workspace picker and read-only todos

**Value:** A signed-in user picks one of their workspaces and reads its todos on the phone.
**Done when:** Format, analyze and test pass, including widget tests for loading, empty, error and loaded states on
both screens. Manual check: create a workspace and two todos in todo-ui first (`pnpm nx dev todo-ui`). In the app,
sign in, pick the workspace, and see both todos. A new account with no workspace sees the empty state.

| Done | Task | Model |
|---|---|---|
| [x] | Workspace picker under `lib/features/workspaces/` (`add-flutter-page` skill), shown as home after sign-in. It lists the caller's workspaces from IAM's generated client. The loading state shows a spinner. The empty state says to create a workspace on the web. The error state has a retry button. Tapping a workspace opens its todos. | Sonnet 5.5 |
| [x] | Todo list under `lib/features/todos/` (`add-flutter-page` skill), with the workspace id as a route parameter. It lists todos from todo-service's generated client and shows title and completed state, read-only. It has loading, empty and error-with-retry states. A 401 hands control to `AuthController`, which signs out. | Sonnet 5.5 |
| [x] | Widget tests for both screens with fake clients: loading, empty, error then retry, and loaded. Also test that a 401 on the todo list ends on the login page. | Sonnet 5.5 |

## Phase 5: Docs and close-out

**Value:** The next developer can run, regenerate and extend the mobile login from the docs alone. The backlog and this
plan no longer describe finished work as planned.
**Done when:** `node scripts/docs-lint.mjs` passes. The backlog entry and this plan file are gone. `trail check` is clean.

| Done | Task | Model |
|---|---|---|
| [ ] | `apps/todo-mobile/README.md`: the service URLs and the `--dart-define` overrides (only in the form verified in Ground rules), running against local services, regenerating clients with `pnpm nx run todo-mobile:sync-api`, and the new `lib/core/auth`, `lib/core/config` and `lib/data/api` folders. Mirror the layout lines in `apps/todo-mobile/CLAUDE.md`. | Haiku 5.5 |
| [ ] | Root `README.md` project layout: change the `apps/todo-mobile` line from "shell + Design tokens screen" to describe login and read-only todos. In `docs/overview.md`, note what the mobile app now ships. Update the `flutter-sync-engine` skill's `SKILL.md` only where the script's flags changed. | Haiku 5.5 |
| [ ] | Add a dated `docs/learnings.md` entry for quirks hit during the work (generator output, cleartext, header capture). Save design decisions with `trail note`. Delete the "Login in todo-mobile (planned)" entry from `docs/backlog.md`. Delete this file, as commit `0b97bb8` did with the observability plan. Run `node scripts/docs-lint.mjs`. | Haiku 5.5 |

## Out of scope

- Two-factor sign-in on mobile, passkeys, password reset and email verification flows.
- GitHub and Discord sign-in (they need a browser round trip and a deep link).
- Creating, completing or deleting todos, and creating or joining workspaces.
- Offline caching, Hive, a repository layer and `flutter_dotenv` from the `flutter-sync-engine` skill.
- A state-management package (Riverpod, Provider, bloc, get_it).
- Remembering the last-picked workspace across restarts.
- Changing the `mobile-app` generator so new apps get login (only the shared `analysis_options.yaml` may change).
- Production base URLs, flavors and release signing.

## Decisions log

| Date | Decision |
|---|---|
| 2026-12-02 | Scope as agreed in the backlog entry: email and password only (sign up, sign in, sign out, restore on restart). A 2FA account gets a clear "not supported on mobile yet" message. Social sign-in and writing todos are out. |
| 2026-12-02 | HTTP clients are generated from the services' OpenAPI specs with `swagger_parser`, chosen over hand-written `package:http`. Regeneration goes through `scripts/flutter/sync-api-schema.mjs` and an Nx target. |
| 2026-12-02 | The token comes from the `set-auth-token` header, is kept in `flutter_secure_storage` and is sent as `Authorization: Bearer` to IAM and todo-service. todo-service already forwards the bearer to IAM's get-session. |
| 2026-12-02 | A Dio interceptor captures the token, because the header is not in the spec and generated methods return only the body. 2FA is detected from the raw response for the same reason. |
| 2026-12-02 | No server change is expected. Better Auth 1.7.28 skips the Origin and CSRF checks for requests without cookies, `Origin`, `Referer` or `Sec-Fetch-*` headers. Phase 0 makes this a test rather than an assumption. |
| 2026-12-02 | State lives in an `AuthController` (`ChangeNotifier`) driving the go_router `refreshListenable` guard. No state-management package. |
| 2026-12-02 | Base URLs come from `--dart-define`, with a platform fallback (Android `10.0.2.2`, otherwise `localhost`) so a plain run works. Not `.env`: `docs/learnings.md` records `.env` being baked into release builds. |
| 2026-12-02 | Nothing creates a workspace on sign-up and the app is read-only, so the manual check needs a workspace and todos made in todo-ui first. The picker's empty state covers a new account. |
| 2026-12-02 | Work goes straight onto `main`, one commit per phase after its checks pass and `trail check`. Models: Haiku 5.5, Sonnet 5.5, Opus 5.5. |
| 2026-12-02 | This plan stays off the docs site. `docs-lint.mjs` lints only fixed files, package READMEs and pages listed in `apps/docs/site-pages.json`, and `apps/docs/source.config.ts` publishes only that list. So the plan is left out of `site-pages.json` and `docs/meta.json`, with no frontmatter. |
| 2026-12-02 | Phase 0: no server change needed. The "native clients" block in `services/iam-service/__tests__/app.spec.ts` signs up and in with no Origin, Referer, Cookie or Sec-Fetch-* header, gets `set-auth-token`, calls get-session and `GET /api/workspaces` with the bearer alone, and sign-out revokes it. |
| 2026-12-02 | Surprise: a 2FA account's sign-in still returns a `set-auth-token`, for the session the 2FA hook has just deleted (it opens nothing). The app must check `twoFactorRedirect` in the body before keeping any token. |
| 2026-12-02 | todo-service bearer forwarding is already covered by `libs/auth/src/iam-session-auth-provider.spec.ts` (the `Authorization: Bearer` cases); nothing added. |
| 2026-12-02 | Specs (OpenAPI 3.1.1, `servers: [{url: "/api"}]` on both, so base URLs are `<host>/api`). IAM has 71 paths: Better Auth ops tagged `Default`, `Admin`, `Passkey`, `Two-factor`, and the workspace routes untagged. The four auth ops have usable request schemas; get-session's 200 is `type: ["object","null"]` with `$ref` `AuthSession`/`AuthUser`; sign-in's 200 schema describes the idToken variant and omits `twoFactorRedirect`. `workspaces.listMine` returns an inline array schema (no named component), so generated names may be numbered. todo-service: `GET /?workspaceId=` (`list`) returns `Todo[]` by `$ref`. Trimming IAM to the needed ops (Phase 1 option) looks worth it: it drops the `Admin`, `Passkey` and `Two-factor` operations. |
| 2026-12-02 | Phase 1: swagger_parser resolved to 2.4.0, whose config differs from the `flutter-sync-engine` skill's template: several specs go under `inputs:`, and `generation.http_client: dio` with `serializer: plain` generates concrete Dio methods and plain codecs with no build_runner step. So `retrofit`, `json_annotation`, `build_runner`, `retrofit_generator` and `json_serializable` were not added; the sync script runs build_runner only when the pubspec has it. |
| 2026-12-02 | Trimming the IAM client uses swagger_parser's own `operation_filters.include_paths` plus `prune_unused_models: true` in `swagger_parser.yaml`, not a `filterAppSpec` option: 25 IAM files and 9 todo files instead of 110 and 47. `schemes/iam.json` stays the full spec. |
| 2026-12-02 | Server fix: IAM's spec referenced `#/components/schemas/MongoObjectId` (from `userId` properties) without defining it, and swagger_parser refused the dangling `$ref`. `libs/server-setup`'s OpenAPI normalizer now adds the component when the spec refers to it and lacks it (todo-service already had it). |
| 2026-12-02 | Both specs declare `servers: [{url: "/api"}]` and the generated paths are relative to it, so `ApiConfig` base URLs include `/api` (`http://10.0.2.2:33001/api` on the Android emulator). `analysis_options.yaml` now excludes `lib/data/api/**`, in the app and in the `mobile-app` generator template. |
| 2026-12-02 | Phase 2: the bearer is the signed `set-auth-token` header value (`<token>.<signature>`), not the unsigned `token` in the JSON body; the interceptor keeps the header. Sign-in and sign-up clear any stored token first, so a stale one never rides along. A 401 on a request that carried the token calls `AuthController.expire()`. |
| 2026-12-02 | Restore against an unreachable IAM shows the offline message and keeps the token for the next try, rather than forcing a new sign-in. Decode failures (generated codecs throw `FormatException` or `TypeError`) are caught as `Object` and logged by type only, because the error text can quote the body. |
| 2026-12-02 | Phase 3 manual check ran on the iOS simulator (iPhone 18 Pro, iOS 27) against local IAM: sign-up, sign-in, restart restoring the session through get-session, and sign-out all work. No Android emulator is installed on this machine, so Android was checked only by `flutter build apk --debug`; the debug-only cleartext setting is untested on a device. The two-factor message is covered by the widget test and Phase 0's server test, not by hand. The app has no `macos/` or `web/` folders. |
| 2026-12-02 | The capture integration test now runs signed in against `test/support/test_app.dart`'s in-memory fake server, so store screenshots need no services and show no real account. It was not run on a device in this phase. |
| 2026-12-02 | Found by hand and fixed: an error followed the person from sign-up to sign-in (`clearError()` on the page link), and "Try again" showed after any offline error rather than only after a restore that kept the token (`canRetryRestore`). Release builds lacked `INTERNET` in the main Android manifest; added. |
| 2026-12-02 | Phase 4: the workspace picker replaced `HomeScreen` at `/` (the design tokens screen moved to an app-bar action), and both lists share `lib/widgets/async_list_view.dart` (loading, empty, error with "Try again", pull to refresh). The todo list route is `/workspaces/:id/todos?name=`. A 401 from todo-service reaches `AuthController.expire()` through the interceptor and the guard shows the login page; a widget test drives that whole path. |
| 2026-12-02 | Manual check on the iOS simulator against local IAM and todo-service: signed in, the seeded workspace showed with the role "owner", and its two todos listed. The data was seeded through the APIs with curl rather than todo-ui. The empty-workspace state is covered by a widget test only. |
| 2026-12-02 | Watch out when checking by hand: when the Nx daemon restarts, a running `pnpm nx run <service>:serve` either exits or spins at 100% CPU without answering. Start the services with `NX_DAEMON=false` for a long manual session. |
