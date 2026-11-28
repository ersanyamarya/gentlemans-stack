# Learnings

A running log of decisions, opinions, and things learned about this codebase that aren't obvious
from reading the code itself — the "why," not the "what." [opinions.md](opinions.md) is the
settled, load-bearing stack choices; this file is the lower-stakes, higher-frequency log of
everything else: a gotcha found while debugging, a convention chosen over an alternative, a
tool's behavior that surprised us.

Append an entry whenever a decision is made, an opinion is formed, or something non-obvious is
learned while working in this repo — a bug's root cause, a library quirk, why one approach was
picked over another, a false positive in a tool and why it's a false positive. Newest entries at
the top. Keep each entry short: what was learned/decided, and why it matters.

---

## 2026-11-28 — IAM security review: what Better Auth does not do for you

- Better Auth's rate limiter keys on the client IP it reads from `x-forwarded-for` by default. Any client can set that header, so a different value per request bypasses the limit, while requests with no or a multi-hop header share one `no-trusted-ip` bucket per path (five bad sign-ins from anyone lock everyone out). Name a header your proxy overwrites with `advanced.ipAddress.ipAddressHeaders` and list `trustedProxies`.
- An env-driven "first admin" hook is a hole while email is unverified: whoever signs up first with that address becomes admin. Seed the admin as an operator instead.
- A password-reset link carries its token in the path (`/api/auth/reset-password/<token>`), and evlog logs request paths: exclude that route from the request log (`logExclude`).
- A server-to-server `get-session` call without the client's IP puts every user in one rate-limit bucket; forward `x-forwarded-for` and give `/get-session` its own rule.
- URL parsers strip tab and newline, so `/\t/evil.example` passes a naive "starts with `/`, not `//`" redirect check and resolves to another origin. Reject control characters and backslashes, then confirm the parsed origin.
- Not fixed, logged: the shared Mongo user can read auth collections; `createDevAuthProvider` sits in IAM's empty oRPC router; cookie cache delays bans and revocations by up to 300 s on cookie requests.

## 2026-11-28 — Protecting TanStack Start routes with a server-function session check

- `createServerFn` from `@tanstack/react-start` plus `getRequestHeader("cookie")` from `@tanstack/react-start/server` (react-start 1.168) reads the browser's cookie on the server. The same function works from a route's `beforeLoad` on SSR and on client navigation (the client calls it over HTTP, and the browser sends its cookies to the app's own origin).
- A `throw redirect({ to: "/login", search })` in a layout's `beforeLoad` guards every sub-route, and the `createLocalizedRouter` rewrite localizes it: `/de/dashboard` redirects to `/de/login`. No `localizeHref` is needed.
- Cookies are scoped by host, not port, so the IAM cookie set on `localhost:3001` is also sent to `localhost:4200`. Outside localhost the two services need one registrable domain (or one proxy), the "same-site" requirement.
- `router.flatRoutes` is undefined at runtime; use `router.routesByPath`. jsdom has no `matchMedia`, so route specs stub it, and the design system's `@/` alias must be set in `vitest.config.mts` as well as `vite.config.mts`.

## 2026-11-28 — Adding the shadcn Sidebar to the design system

- `shadcn add sidebar -c ui-libs/design-system` writes `sidebar`, `tooltip`, `input`, `skeleton` and `hooks/use-mobile.ts`, and wants to overwrite `button`, `sheet` and `separator`; answer `n` to keep ours (`yes n | pnpm dlx shadcn@latest add ...`, since `-y` overwrites).
- The CLI imports `cn` from an npm package called `cn` and adds it as a dependency. Our helper is `src/lib/utils`: rewrite the imports and drop the dependency.
- It appends hard-coded `--sidebar-*` colours to `globals.css`. They are replaced with aliases of existing tokens, so no `tokens.json` change and `design-tokens:generate-check` stays green.
- The generated sidebar breaks a handful of Biome rules (namespace import, `document.cookie`, shadowing, exhaustive deps); a `biome.jsonc` override covers only `sidebar.tsx` and `use-mobile.ts`.

## 2026-11-28 — IAM Phase 1 spike: Better Auth on Mongo, mounted beside oRPC

Verified against better-auth 1.7.28, Mongoose 9.9.5, mongodb-memory-server and the local mongo:7.0.

- **Adapter gets `client` and `db`.** `mongodbAdapter(db, { client })` (`better-auth/adapters/mongodb`) runs Better
  Auth's multi-document writes in transactions. Passing only `db` failed at first: a standalone mongod (the original
  LOCAL_INFRA compose) rejects transactions with "Transaction numbers are only allowed on a replica set member or
  mongos". The fix was to run local Mongo as a single-node replica set (`rs0`, see `LOCAL_INFRA/README.md`) and pass
  `client`; production must be a replica set or Atlas. See `services/iam-service/src/lib/auth.ts`.
- **One mongodb version.** Mongoose 9.9.5 pins mongodb 7.5.0 exactly, so the workspace catalog pins `mongodb` to
  `7.5.0` too (`pnpm-workspace.yaml`); the `Db` types now match and `services/iam-service/src/main.ts` needs no cast.
  Bump Mongoose and the catalog `mongodb` together.
- **Collections:** `session`, `user`, `account`, `verification`; `rateLimit` appears only once the database rate
  limiter is enabled. `advanced.cookiePrefix` works (`gs.session_token`); the default prefix is `better-auth`.
- **Cookies:** `<prefix>.session_token` (Max-Age 604800, HttpOnly, SameSite=Lax, Path=/, no Domain, no Secure over
  http) and, with `session.cookieCache`, `<prefix>.session_data` (Max-Age = cache maxAge). The `bearer` plugin adds a
  `set-auth-token` header (also in access-control-expose-headers) holding the signed token; `GET /api/auth/get-session`
  and `auth.api.getSession({ headers })` accept the cookies or `Authorization: Bearer <that value>`. The admin plugin
  adds `role` (default `user`) and `banned`. Not tested: how several roles are stored (docs say comma-separated).
- **Revocation lags by cookieCache maxAge.** After `POST /api/auth/revoke-session` a bearer request fails at once, but
  a cookie request still carrying `session_data` returns the user until the cache expires. Keep maxAge short.
- **OpenAPI:** `auth.api.generateOpenAPISchema()` (with `openAPI({ disableDefaultReference: true })`) gives 45 paths
  relative to the auth base path (`/sign-in/email`), `servers: [{ url: "<baseURL>/api/auth" }]`, schemas User,
  Session, Account, Verification, plus its own `bearerAuth` scheme on every operation, which collides with the
  service's JWT `bearerAuth` (`libs/server-setup/src/lib/orpc-server.ts`).
- **Seam: `serviceServerApp({ mounts })`.** `libs/server-setup/src/lib/service-server.ts` registered `/api/*` then a
  404 catch-all, so nothing could be mounted from outside. A mount's handler now sits at `path` and `path/*` after
  evlog and compress, before `/api/*`. Its document is merged lazily (cached on success, retried on failure) after
  `createOpenApiNormalizer`, which would otherwise rewrite foreign schemas (adds `x-enum-varnames`).
  `libs/server-setup/src/lib/openapi-document-merge.ts` re-prefixes paths (mount path minus `/api`: `/auth/sign-in/email`),
  namespaces every component section (`User` to `AuthUser`, `bearerAuth` to `AuthBearerAuth`) with refs rewritten,
  moves top-level `security` onto the operations and throws on any path/component/operationId clash. Live:
  `/openapi.json` showed 45 auth paths under `servers [{ url: "/api" }]`; `/docs` returned 200.
- **Mounts are outside oRPC's CORSPlugin:** a cross-origin UI needs `cors()` on the mount (Phase 3).
- **Rate limiting:** `rateLimit.customStorage` now needs an atomic `consume` (separate get/set are rejected), so
  reusing `libs/rate-limit` needs a `consume` adapter; the default stays `storage: "database"`. Better Auth's limiter
  covers `/api/auth/*` only; `libs/rate-limit` covers oRPC procedures.
- **Local infra (OrbStack):** `LOCAL_INFRA/mongo/init` runs only against an empty `./mongo-data`, so an existing volume
  needs the user created by hand (`LOCAL_INFRA/README.md`). `LOCAL_INFRA/mongo/init/10-gentlemans-stack.js` creates
  the one shared `gentlemans_stack` user with readWrite on the shared `gentlemans-stack` database (every service and
  Better Auth use it; each domain owns its own collections).
- **Env:** `IAM_SERVICE_AUTH_SECRET` (32+ chars, env only, never logged), `IAM_SERVICE_BASE_URL`,
  `IAM_SERVICE_TRUSTED_ORIGINS` (comma list, default
  `http://localhost:4200`); default port 3001.

---

## 2026-10-27 — device frames are PNG overlays, cut by `cut-devices.ts`

The iPhone, iPad and both iPhone Duo frames are photo-real PNGs in `tools/image-gen-tools/assets/` with the screen
cut out: the screenshot sits behind the overlay, masked by `<name>-screen.png` so it follows the rounded screen, and the
overlay casts a CSS `drop-shadow`. The Android phone and tablet (and the Mac window) are still drawn in CSS: a Pixel photo we tried looked flat and cartoonish next to the CSS frame, so it was dropped. The source photos live
in the stack's `assets/source/` only (projects exclude them in `stack-sync.json`); `pnpm nx run image-gen-tools:cut-devices [name...]` rebuilds the overlay, the mask and `devices.json`
(each overlay's size and screen box in its own pixels) from them. The cut is a flood fill of the screen from a seed
point, so a new photo needs its seed and screen colour in the `DEVICES` table. Every device keeps its camera: the
iPhone's square island (and its grey antialiased outline) is filled into the screen and redrawn as a pill, the closed
Duo's tiny lens gets a black disc under it (`camera`) with the lens protected from the fill (`keep`), and the iPad keeps
its own. The open Duo has none, like the real device. The screen mask is grown 2 px and feathered so
no halo of page background shows around the screen. The earlier 3D `rotateY` fold is gone, and with
it the scale-1 render workaround in `store.ts` (Chromium rasterised 3D layers at 1x). A Duo simulator has two displays,
so `capture duo` and `capture duo-closed` both run on it: unfold or fold it first. `scripts/sync-from-stack.mjs` copies
tracked files only: `git add -N` new assets in the stack before syncing.

---

## 2026-10-20 — image-gen-tools sizes frames around the capture, never crops it

Found on Mqtizer, fixed here in the same files. The Mac window (store cards and `website` shots) cut a 64 px "title
bar" off the top of every macOS capture, but the capture is the window's content only, so real UI was lost (logo, page
header). Phone and tablet frames had a fixed shape with `object-fit: cover`, trimming the sides of any capture with
another aspect, and the left/right variants pushed the phone 6% off the canvas. Now `deviceFrame` takes the capture's
aspect (`Screens.aspect`, `Banner.aspect`) and sizes the bezel around it, both Mac paths draw their bar above the whole
capture, and tilted variants keep a 5% margin. A site that hard-codes a shot's `height` must match the new size.

## 2026-10-19 — One doc shape, checked by `docs-lint` (plan 6.1 to 6.4)

- **Decided:** the shared doc shape lives in `docs/DOC_TEMPLATE.md`. `scripts/docs-lint.mjs` enforces its required headings and order, relative links, and `pnpm run` / `pnpm nx run` / `node` commands.
- **Why the lint skips `docs/learnings.md` commands:** a log entry records the repo on its date, so a command that has since gone is history, not stale guidance.
- **Why paths starting with `../` are skipped:** they resolve from a `cd` earlier in the same block, which a static check cannot follow.
- **Why the kit READMEs were fixed in the stack, not in each product:** `libs/*`, `connectors/*` and `tools/image-gen-tools` are kit paths. A hand edit in a product fails `sync-from-stack --check`, so they were synced instead.
- **Found while applying it:** mqtizer's `mqtizer-mcp` had no `publish-npm:release` target, and its `learnings.md` was out of order with undated or colon-dated headings. Both are fixed. The npm release step has no target yet and needs a decision.

## 2026-10-19 — The drift check is a root Nx project target (plan 5.5)

- **Each synced project's root `package.json` declares `nx: { name: "workspace", includedScripts: [], targets: { stack-sync-check } }`.**
  The root was not an Nx project, and the check is about the whole repo, not one package. `includedScripts: []` keeps root npm
  scripts out of Nx: `typecheck` is `nx run-many -t typecheck`, and as a root target it would run itself. No plugin infers
  `typecheck` or `test` for the root (checked with `nx show projects --with-target`). `cache: false`, because the result depends on
  the stack checkout outside the workspace.
- **Run it as `pnpm nx run workspace:stack-sync-check`.** It fails on a hand-edited kit file and passes after the revert (tested in
  all three). Without a stack checkout (CI) it checks only for hand edits against the lock.

## 2026-10-19 — DeskMate sync (plan 5.4): two features back into the stack, no driver in app-errors

- **DeskMate's fork of `server-setup` had two generic features the stack lacked:** `findFreePort` (`server-setup/free-port`) and
  `serviceServerApp`'s `healthRoute` option (for a service whose `/` belongs to a UI). Both are in the stack now. The stack's
  `server-setup` needs `auth`, `cache` and `rate-limit`, so DeskMate syncs those too; its daemon passes in-memory stores and
  `includeBearerAuth: false` (DeskMate's old default).
- **`app-errors` no longer imports `mongodb`.** It recognised `MongoServerError` with `instanceof`, so every service, Mongo or not,
  loaded the driver. It now matches `error.name.startsWith("Mongo")`: every driver error class defines that name getter, and it
  survives minification. `mongodb` stays a devDependency for the spec, which still throws a real `MongoServerError`.
- **The sync now warns when the formatter fails.** In DeskMate's first sync one rewritten file stayed unformatted and its hash went
  into the lock, so the next `pnpm fix` would have flagged it as hand-edited. A fresh sync was clean and the cause did not
  reproduce; the warning makes the next occurrence visible. Run `pnpm run check` after a sync.

## 2026-10-19 — mqtizer sync (plan 5.3): platform auth, the stack's error model, wider boundary rules

- **mqtizer's Firebase provider moved to the platform package unchanged.** `libs/auth/src/firebase-auth-provider.ts` was the
  same code as `platforms/gcp/auth-firebase`'s `createFirebaseAdminAuthProvider`, so mqtizer-api imports
  `@mqtizer/auth-firebase/admin` and the lib copy is deleted. Its `scripts/deploy-*.sh` went the same way, to
  `platforms/gcp/cloud-run`; those scripts have no defaults, so `pnpm deploy:gcp` / `cleanup:gcp` set `PROJECT_ID`, `REGION` and
  `REPOSITORY` inline.
- **`models/app-error-model` is product code, not a kit path,** because each product adds causes. mqtizer took the stack's file and
  kept one product cause (`insufficient_plan_tier`). Its RBAC guards now throw `INTERNAL_SERVICE_ERROR` with the old reason in
  the log context, as wemove does. The OpenAPI document loses `ConfigurationError*`, `MongoDbErrorMetadata`, the four
  `ORPCError_*` internal codes and `ValidationError` (now `ValidationIssue`), and gains `InternalServiceErrorMetadata`,
  `RateLimitExceededErrorMetadata` and `ResourceConflictErrorMetadata`. The committed `schemes/openapi.json` was also stale
  (no `AccountDeletion*` schemas), independent of the sync.
- **A product's normalizer settings must be passed, not assumed.** 3.3 moved mqtizer's hardcoded OpenAPI settings into
  `createOpenApiNormalizer` options, but mqtizer-api never passed them, so after the sync its integer enums and required
  defaulted enums silently disappeared. They are now `mqtizerOpenApiNormalizer`. Dump `/openapi.json` and diff it against the
  app's committed `schemes/openapi.json` after every product sync. The Dart client was regenerated and
  `InternalServiceApiError` replaces the four old 500 classes.
- **The stack's fallow boundaries were stricter than its own recipes.** Domain specs import `test-support` (the
  domain-repository-tests skill says to), and a service that sends mail imports `apps/email-templates`. Domains may now import
  `standalone-libs`, and `apps/email-templates/src` is its own zone that services may import.

## 2026-10-19 — Kit sync into projects: a lock file, not a stack checkout, detects hand edits

- **`scripts/sync-from-stack.mjs` runs inside a project, not in the stack.** It reads the project's `stack-sync.json` (`paths`, string or `{ from, to }`; `exclude` globs; `replace`, a literal text map such as `"@gentlemans-stack/": "@wemove/"`; `stack`, the checkout path) and copies only files the stack tracks in git, so `node_modules` and build output never travel.
- **`stack-sync.lock.json` records the sha256 of every file the last sync wrote.** A kit file whose hash no longer matches was hand-edited: the sync refuses to overwrite it without `--force`, and `--check` fails on it even when the stack checkout is missing (the CI case). With the stack present, `--check` also fails when the project is behind it.
- **Removals follow the stack.** A file in the lock that the stack no longer produces is deleted; a project file that was never synced (wemove's `libs/scoring`) is never touched, so whole folders like `libs` can be listed safely.
- **Stack-tied skills are the ones not in an agentry-labs bundle** (`bundles.tsv`): add-flutter-page, api-endpoints, app-errors, domain-repository-tests, email-templates, flutter-sync-engine, library-adapter-tests, script-writer, service-handler-tests.
- **CI was removed from every repo before Phase 5** (rebuilt in 7.4), so the drift check is an Nx target until then.
- **The lock holds two hashes per file (`source` and `written`).** The scope rewrite changes line lengths and import sort order
  (`@wemove/` sorts differently from `@gentlemans-stack/`), so the project's own formatter (`format` in `stack-sync.json`, here
  `pnpm exec ultracite fix`) runs on every synced file. `source` is the rewritten stack content and says whether the stack moved;
  `written` is the formatted file on disk and says whether someone edited it. One hash could not tell those apart.
- **5.2 (wemove) needed two service changes, no kit changes beyond one backport.** Profile fields moved from `principal.name` to
  `principal.claims.name` (the 3.1 `Principal<TClaims>`), the access-token `resolveOwnerProfile` is now `resolveOwner`, and
  wemove-service passes `openApiNormalizer: { scalarObjectIdProperties: ["_id"] }` because its `userId` is a Firebase UID. Its
  OpenAPI output equals the committed `schemes/openapi.json`. wemove's `mongodb-connector/transaction` (`createRunInTransaction`)
  and its connector spec were generic, so they moved into the stack instead of being lost.


## 2026-10-19 — Tilted store cards are not byte-stable (image-gen-tools)

- **Decided (2026-10-19):** store cards with a tilted device (`variant` `left` or `right`, `rotate(±3deg)`) are not byte-stable between runs. Chromium rasterizes the rotated, layer-promoted device with its large blurred shadow differently on some launches, by at most 16 per channel on the device edge. Centre cards (no rotation) are byte-identical across runs.
- **Why it's acceptable:** the difference is raster noise, not content. Drift checks compare these cards with a small pixel tolerance, not `cmp`. Other cards stay byte-exact.
- **Tried and reverted:** awaiting `img.decode()` before the screenshot, and `--disable-gpu --force-color-profile=srgb` (the flags changed every card's output, so they were reverted).

## 2026-10-19 — Flutter targets: one preset, opt-ins by flag, scripts for logic

- **The target superset and opt-ins are in [flutter-targets.md](flutter-targets.md).** The generator writes the common targets from its template and adds the per-platform builds (from `--platforms`, default `ios,android`) and the opt-ins (`--syncApi`, `--codegen`) in code, so a platform the app lacks gets no build target. Nx takes the camelCase flag names (`--syncApi`).
- **`build-check` and `codegen` are scripts.** `build-check` builds whichever platforms `resolveApp` finds, so it needs no per-app list. Every script in `scripts/flutter/` honours `--dry-run`, so it can be checked without a device or a build.
- **`sync-api` is opt-in now, so todo-mobile dropped it.** It only fits apps that use `swagger_parser`.
- **Every app runs the stack's `.mjs` scripts.** The `.sh` copies in mqtizer and DeskMate were replaced; the only ones ported first were `audit-comments` (now `.mjs`) and wemove's `sync-api` clear-before-regenerate step, which the stack lacked. `build-bundles` accepts `--dry-run`, and its artifact copy is skipped under it. `rename-app` is a target everywhere, backed by the rename package (`setAppName`). `generate-assets`, `capture` and `store-assets` are scripts and targets in every generated app (the `--generateAssets` flag is gone); DeskMate has `generate-assets` now.
- **`desk_mate` is now bundle-capable but not store-ready.** Its Android release build still signs with the debug key (no `key.properties`), so `bundle` warns and Play would reject the upload.

## 2026-10-19 — Biome's type-aware rules cost ~10s, so the edit hook skips them

- **`ultracite check` took ~10s in every repo; format and all other rules take 0.3–0.5s.** The time is the `types` lint
  domain (`noFloatingPromises`, `noMisusedPromises`, from the ultracite preset). Biome resolves types across the workspace for
  them; a single file is fast, a folder pays the full cost. `--skip=types` removes it.
- **Only the after-edit agent hook skips them** (`pnpm run fix ... --skip=types`; ultracite passes flags through to
  Biome), in all five repos. `pnpm run check` and the pre-commit hook still run every rule, so a missed `await` is still
  caught before a commit. `biome.shared.jsonc` is unchanged.

## 2026-10-19 — Phase 3 verification and the `cloud-run` workspace glob (plan 3.7)

- **`platforms/*/*` matched the plain script folder `platforms/gcp/cloud-run`**, so fallow warned about a missing `package.json`.
  `pnpm-workspace.yaml` now excludes it (`!platforms/gcp/cloud-run`) and `.fallowrc.json` lists it in `ignorePatterns`;
  fallow's own `workspaces.patterns` has no negation, and a dummy `package.json` would have made a bash folder look like a package.
  Add the same pair for any future script-only folder under `platforms/`.
- **Fallow after Phase 3: 49 findings against 53 at `0e3288d`, none new except two:** `firebase-admin` as an unused root devDependency
  (the "every external dependency is also in the root `package.json`" rule produces the same finding for 22 other root devDependencies) and a
  `private-type-leaks` warning for `JsonObject` (exported from the normalizer module, which the package entry doesn't re-export;
  re-exporting the module did not clear it). Everything else (unused Flutter scripts, `todo-ui` exports, health findings, 4 clone
  groups) was already there. `fallow architecture --boundaries` is clean, `boundary-violation` count 0.

---

## 2026-10-19 — Small backports from the products (plan 3.5)

- **`RESOURCE_CONFLICT` (409) and `resourceConflictContractError` come from wemove**, with the metadata `{ cause, resource }` and the
  description made generic. No stack procedure declares it (YAGNI), but the code is registered, so the todo-service OpenAPI
  document gains a `ResourceConflictErrorMetadata` component (`appErrorOpenApiCommonSchemas` registers every public code).
- **The MongoDB connector logged the full connection URI on disconnect.** A URI usually embeds credentials; mqtizer's fix (log
  `Disconnected from MongoDB`, the connector `name` is already in the record) is now in the stack. The connect path never logged it.
- **The contract-kit specs had nothing else to port.** Besides each product's own scope and error codes, mqtizer's and wemove's
  specs match the stack's; the only extra cases were wemove's conflict ones.

---

## 2026-10-19 — One error handler: the stack's `buildInternalErrorResult`, no public `CONFIGURATION_ERROR` (plan 3.4)

- **The two designs differ only in what reaches the client.** wemove and DeskMate run the stack's handler unchanged (DeskMate
  without the Mongo branch). mqtizer's `buildCodeResult` makes every internal failure a public code with its own payload:
  `MONGO_DB_ERROR` sends `{ code, errmsg }` and the driver message (a duplicate-key `errmsg` contains the index and the
  duplicated value), `UNKNOWN_ERROR` sends any exception's message as `cause`, `OUTPUT_VALIDATION_ERROR` sends the response
  schema issues, and `CONFIGURATION_ERROR` sends RBAC-internal reasons. The stack's `buildInternalErrorResult` sends
  `INTERNAL_SERVICE_ERROR` with `data: {}` and the fixed description, and logs the same detail as `internalErrorCode` +
  `diagnosticContext`. The stack's design wins: nothing internal leaks, the public code set is small and stable, and the
  detail is still in the evlog record. mqtizer only kept its codes because its Flutter client parses them (its learnings,
  2026-10-06); the client already maps an unknown code to `UnknownApiError(message)`, so released apps degrade to a generic
  error, not a crash.
- **`CONFIGURATION_ERROR` is not a code, public or internal.** The stack's `libs/configuration` fails at startup with a plain
  `Error` (no request in flight), DeskMate never raises it, and the only request-time raisers are mqtizer's RBAC guards (a
  procedure with no intent or plan-limit meta: a server bug the caller cannot fix). wemove already throws exactly that case as
  `new AppError("INTERNAL_SERVICE_ERROR", {}, { cause: "missing_rbac_intent" })`, which needs no new API and keeps the reason
  in the log. An internal-only code would have needed a second way to construct `AppError` for one product's three call sites.
- **The `SyntaxError` branch of `handleError` never saw a malformed body.** oRPC decodes the body before the procedure client
  runs, so a bad JSON body skipped `clientInterceptors` and came back as oRPC's own undeclared `BAD_REQUEST` (`defined: false`).
  The branch only caught `SyntaxError`s thrown inside a procedure (a `JSON.parse` of stored data) and answered them as a 400
  with the internal message as `cause`. In all four repos. Now `handleError` treats them as `UNKNOWN_ERROR`, and
  `libs/server-setup` adds a request-level `onError` interceptor that turns a decode `SyntaxError` into
  `AppError("SYNTAX_ERROR", { cause })` and sends it through the same `toPublicError` helper as procedure errors
  (`defined: true`, since every contract declares `transportContractErrors`). A non-JSON multipart body fails with a
  `TypeError` and still gets oRPC's `BAD_REQUEST`; the stack is JSON-only.
- **The todo-service OpenAPI document is byte-identical** before and after (dumped through `app.fetch("/openapi.json")`).
  mqtizer's will change in 5.3: its four internal codes and their metadata components go, `INTERNAL_SERVICE_ERROR` arrives.

---

## 2026-10-19 — `tools/nx-plugin` gets `--platform` and `--deploy` (plan 3.6)

- **The products had nothing to merge.** With each product's scope normalized, mqtizer's and wemove's `tools/nx-plugin` differ
  from the stack only by being behind: no cache/rate-limit wiring in `deployable-service` (mqtizer, wemove), no
  router/logging in the `mobile-app` templates (both), product `DEFAULT_ORG_ID`s and package names, and wemove's unsorted
  dependency keys. `generators.json` and every schema except `mobile-app`'s org default are byte-identical, so Phase 5 only
  has to take the stack's directory whole and keep each product's `DEFAULT_ORG_ID`/`orgId` default.
- **`--deploy=cloud-run` requires `--platform=gcp`; it does not imply it.** An error beats a quietly added dependency, and it
  matches `--domains` requiring `--database=mongodb`. The check lives in `shared/generator-utils.js` (`resolvePlatformOptions`)
  so a later web-app flag reuses it. `--platform=gcp` alone adds the `auth-firebase` dependency and tsconfig reference; it
  does not change the auth provider (the README of the service says which two to swap in), since `admin` vs `jwks` is a
  product choice.
- **The `deploy` target is `bash ../../platforms/gcp/cloud-run/deploy-cloud-run.sh <name>`**, not an Nx executor chain: the
  script already runs `nx docker:build`, so a `dependsOn` would build twice. Nx forwards `--dry-run` to it. The script needs
  the secret source (`MONGO_URI`, shared by every service) exported even in `--dry-run`.
- **Only `deployable-service` got the flags.** Core packages (connector, contract, model, domain) must never see a platform;
  the web app has no deploy consumer yet (YAGNI).
- **No `platform` generator.** It would need `generator-utils`' tsconfig helpers parametrized on depth (they hardcode
  `../../tsconfig.base.json`) for a package shape that differs per platform (subpath exports, vendor SDKs); two hand-written
  packages are not enough to know the template. Revisit with a third.
- **Plan test:** generated `demo-api --platform=gcp --deploy=cloud-run` in a copy of the stack; `typecheck` and `test` pass,
  `deploy-gcp.sh --all --service demo-api --dry-run` and `nx deploy demo-api --dry-run` print the expected commands. The
  `cloud-run.config.sh` leaves `<PREFIX>_API_ADDRESS` as a placeholder because the config schema requires it and the URL is
  unknown before the first deploy.

---

## 2026-10-19 — The OpenAPI normalizer takes a config instead of product names (plan 3.3)

- **`createOpenApiNormalizer(options)` replaces the `normalizeOpenApiSchemas` export.** The three copies differed only in
  data: ObjectId property names (mqtizer adds `authorId`, `licenseId`, `workspaceId`, `brokers`, `recentBrokers`; wemove drops
  `userId` because it is a Firebase UID), integer-enum overrides (`Qos`, `AccessTokenExpiryDays`), the defaulted-enum list and
  two path-specific response rewrites (`/template/list`, `/user/me`). All of it is now `OpenApiNormalizerOptions`, passed as
  `openApiNormalizer` to `serviceServerApp`; an empty config is the old stack behaviour, so todo-service and the
  `deployable-service` template needed no change.
- **Generic fixes taken from mqtizer:** `operationAt` (now a helper for the configured response rewrites) and a named
  response that is an array keeps its array and names only `items`.
- **Path rewrites became data, not code.** `operationResponseSchemas` is `Object.assign` onto the existing response schema, so
  key order (and with it `JSON.stringify` output) matches the old hand-written mutations; `undefined` removes a key.
- **Byte-identical check:** in detached worktrees of mqtizer and wemove (with `pnpm install --offline`; run vitest from the
  service directory, not through `pnpm exec`, because `services/*/pnpm-workspace.yaml` breaks catalog resolution) the existing
  OpenAPI spec test was made to write `/openapi.json`, then the stack normalizer plus the product's config was swapped in:
  `mq` 76679 bytes and `we` 70966 bytes, `cmp` clean both times.

---

## 2026-10-19 — Cloud Run scripts move to `platforms/gcp/cloud-run` (plan 3.2b)

- **Not an Nx project, not a pnpm package.** Nothing calls a `deploy` target (services deploy by hand, and the core has no
  deploy opinion), and the workspace glob `platforms/*/*` only picks up directories with a `package.json`, so the directory
  is scripts, a policy JSON and a README. fallow, `nx sync` and the tsconfig references needed no change.
- **Image building stays in core.** mqtizer's deploy already built through `pnpm nx docker:build <service>` with
  `DOCKER_IMAGE_NAME`/`DOCKER_PLATFORMS`/`DOCKER_PUSH`, which the stack's `scripts/build-docker-image.mjs` honours
  (it differs from mqtizer's copy only in the buildx builder name); the script just pushes and deploys.
- **No defaults for project, region, repository or service.** mqtizer's `theexuberantindian`/`europe-west3`/`main-registry`/
  `mqtizer-api` and cleanup's `MQTIZER5_MONGO_URI` are gone: `PROJECT_ID`, `REGION`, `REPOSITORY`, `SERVICE` are required, and
  cleanup inspects secret versions only for names given (`--secret` or `SECRET_NAMES`).
- **`--dry-run` is a `run` wrapper in `lib.sh` (renamed from `utils.sh`).** Mutating `gcloud` calls and the docker build are
  printed to stderr, read-only queries are skipped and secrets assumed to exist; stdin values are never printed. Prints go to
  stderr because several calls end in `>/dev/null`. In `cleanup-gcp.sh` queries still run (it is an audit); only mutations print.
- **macOS bash 3.2**: an empty array expanded under `set -u` errors, hence `${SECRET_NAMES[@]+"${SECRET_NAMES[@]}"}`.
- **Left for later:** the scripts are still bash (a port is sketched in the README); the product-specific parts of mqtizer's
  `docs/deployment.md` (URLs, secret table, broker key rotation, open items) and the Flutter/iOS/Android parts of
  `PLATFORM_SETUP.md` stay in mqtizer; only the generic Cloud Run, Secret Manager, Hosting-hop and Firebase-credential notes
  came over. mqtizer's `deploy-cloud-run.sh` call sites and its `cleanup:gcp` package script change in 5.3.

## 2026-10-19 — The `platforms/` layer and Firebase auth (plan 3.2)

- **Both Firebase providers ship, one per subpath, no root export.** `auth-firebase/admin` is mqtizer's (`firebase-admin`,
  `verifyIdToken(token, true)`, injected `resolveOwner`); `auth-firebase/jwks` is wemove's (`createJwtAuthProvider` on
  Google's securetoken JWKS, `jose` only). Each product needs its own: mqtizer already initializes `firebase-admin` for user
  management, reads `DecodedIdToken` (`iat`, `email`) in its owner upsert, and wants disabled accounts cut off at once;
  wemove needs neither and shouldn't pay `firebase-admin`'s import on a Cloud Run cold start. The revocation check costs a
  Firebase Auth API call per request, so it is the reason to pick `admin`, not a default. Renamed to
  `createFirebaseAdminAuthProvider` / `createFirebaseJwksAuthProvider` so the choice is visible at the call site.
- **`firebase-admin` is a plain `dependency`, not an optional peer.** A service's deploy bundle keeps only what it imports
  (`sync-bundle-dependencies.mjs`), so a `jwks` user ships no `firebase-admin`; the install-time weight is dev-only.
  fallow reports the root `devDependencies` mirror as unused, like every other mirrored entry.
- **Layout `platforms/<cloud>/<pkg>`** (workspace glob `platforms/*/*`, also in fallow `workspaces`, root
  `vitest.config.ts`, the `clean` script and `tsconfig.json` references). No generator fits (the `connector` one hardcodes
  `connectors/` and two-level paths), so the package mirrors `libs/auth` by hand; a platform generator is 3.6's.
- **No `platforms/gcp/cloud-run` yet.** 3.2 has nothing for it; the scripts arrive in 3.2b, which creates it.
- **Boundaries: a `platforms` zone, `boundary-violation` raised to `error`.** Platforms may import `foundation` and
  `models`; only `services` and `applications` may import `platforms`. Unzoned files are unrestricted in fallow, so
  `libs/cache`, `libs/rate-limit` and `libs/test-support` got a `standalone-libs` zone (allowed from foundation, transport
  and services, matching their existing importers); otherwise they could import a platform unnoticed. The gate is
  `fallow architecture --boundaries` (exit 1 on a violation; with `warn` the same import exits 0). Plain `fallow check`
  already exits 1 on unrelated findings, so it can't serve as the gate. No existing violations surfaced.
- **The Firebase testing skill is nested: `platforms/gcp/.claude/skills/firebase-auth-tests`.** Claude Code loads a nested
  `.claude/skills` once it works on files under that directory (verified: it appeared as soon as a file there was written),
  and the skill travels with `platforms/gcp` when 5.1 syncs it, so products without GCP never see it.
- **mqtizer builds on it unchanged otherwise.** In a throwaway worktree, swapping in the stack's `libs/auth`, the platform
  package (scope rewritten) and one import change (`createFirebaseAdminAuthProvider` from `@mqtizer/auth-firebase/admin`)
  typechecked, built and passed `mqtizer-api`'s 144 tests; the 3.1 caller changes listed below weren't needed for mqtizer.
  `nx sync` must run after adding the package (tsconfig references).

## 2026-10-19 — `libs/auth` reconciled from mqtizer and wemove (plan 3.1)

- **Base is mqtizer's `Principal<TClaims>` (`{ claims, id, roles }`) and `authenticateRequest`.** wemove instead widened
  `Principal` with optional `email`/`name`/`picture`/`accessTokenId`/`accessTokenScope`, which grows the core type with every
  product field. Typed `claims` keep the core small; wemove's OIDC profile became `JwtProfileClaims` on the JWT provider.
- **`createAuthenticateMiddleware` still calls `logger.setUser(principal.id)`** (stack and wemove did; mqtizer moved it to the
  service). Products that need a different log identity call `authenticateRequest` from their own middleware, as mqtizer does.
- **Access tokens: mqtizer's generics, wemove's order.** `TId`/`TOwnerId` stay generic (mqtizer passes ObjectIds, stringified
  on output). The scope check now runs before the owner lookup (wemove), and `touchLastUsed` after it (mqtizer), so a refused
  or orphaned token costs no owner read or write. `resolveOwner` returning `null` rejects (mqtizer); wemove's "owner without a
  profile is fine" is `resolveOwner` returning `{}`.
- **The rate limiter is a structural type (wemove), not an import of `libs/rate-limit` (mqtizer).** `libs/auth` is in the
  fallow `foundation` zone and `libs/rate-limit` is not, and the provider needs only `check`. The stack's `RateLimiter` fits.
- **JWT and dev providers return a one-argument, never-undefined `verifyToken` (wemove)**, so a vendor provider can wrap
  them (wemove's Firebase provider wraps the JWT one); they still fit any `AuthProvider` slot.
- **`isAppError` instead of `instanceof AppError`** for the pass-through check (same thing today, one place to change).
- **Left out:** mqtizer's `createFirebaseAuthProvider` and its spec (`firebase-admin`; moves to `platforms/gcp` in 3.2).
  Squad, workspace and plan RBAC never lived in the lib, so nothing was dropped for that.
- **For 3.2:** wemove has a second Firebase provider (`services/wemove-service/src/lib/auth.ts`) with no `firebase-admin`: it
  wraps `createJwtAuthProvider` with Google's securetoken JWKS. 3.2 picks one of the two or offers both.
- **Caller changes when syncing (5.2/5.3):** wemove: `principal.name` and the other profile fields become `principal.claims.*`,
  `resolveOwnerProfile` becomes `resolveOwner` returning `{}`, the access-token type args change, `AccessTokenLogger` needs
  `set`. mqtizer: its `RateLimiter` import becomes the structural type; dev and JWT providers return narrowed types.

## 2026-10-19 — Skill cleanup before Phase 3

- **A repo copy of a globally installed skill is dead weight.** `run-fallow` sat in four repos' `.claude/skills` and in
  `~/.claude/skills` (agentry-labs `global` bundle); only one loads per name, and the repo copies were older. They are
  deleted; the one stack-only fact (check `sync-bundle-dependencies.mjs` before dropping an `ignoreDependencies` entry)
  moved to CLAUDE.md "Skill hand-offs".
- **Skills seen in a session can come from other folders.** `flutter-quality-gate` and `shadcn` only appeared here
  because sibling repos were added to the session; a stack-only session lacked them though CLAUDE.md hands off to them.
  They are now installed from agentry-labs into `.claude/skills`.

## 2026-10-19 — One lint and format config across the projects (plan 3.8, 4.6)

- **Biome doesn't follow an `extends` inside an extended file.** A `biome.shared.jsonc` that itself extended the ultracite
  presets silently dropped them (217 instead of 347 rules) and narrowed `files.includes` to one file. So each
  `biome.jsonc` lists the presets, then `./biome.shared.jsonc`; `biome rage --linter` is the quick check.
- **Biome 2.5 ignores `.editorconfig` by default**, so the editorconfig only guides editors and can't fight Biome.
- **`dart fix` turns constructors into broken primary-constructor syntax** (`class const DeskMateApp({...})`) under
  `use_primary_constructors`. Those two rules are off until the apps adopt primary constructors together; they only
  fired on apps with a recent SDK constraint anyway.
- **`lint/strict`'s strict inference finds real bugs:** `?? const []` in desk_mate's `_syncSensors` was `List<dynamic>`.

## 2026-10-19 — Phase 7.1 re-run against the baseline

- **`scripts/docs-lint.mjs` failed `pnpm run check` the first time** (10 Biome errors: `useTopLevelRegex` on inline regex
  literals, `useDestructuring` on `split(...)[0]`). Fixed by hoisting the regexes to module constants and using
  `const [path] = target.split(/[#?]/)`. Biome checks every script in the repo, not only the app code, so new `scripts/*.mjs`
  files need the same treatment before the phase closes.
- Nx `typecheck` and `test` pass in stack, DeskMate, mqtizer and wemove. Project counts grew since the baseline (26/34/29/38
  against 25/31/28/38), so the check is pass/fail, not a count match. `pnpm run check` passes in all four.
- agentry-labs skill validator: 20 pass, 0 fail, as at baseline. Warnings rose from 38 to 42.

## 2026-10-19 — Convergence baseline (plan step 0.3)

Taken on `chore/stack-convergence` before Phase 3, so kit code is still as on `main`; step 7.1 compares against it.

| Repo | Commit | `pnpm nx run-many -t lint,typecheck,test` | `pnpm run check` (ultracite) |
| --- | --- | --- | --- |
| gentlemans-stack | `3c77322` | pass: typecheck + test, 25 projects | pass, 284 files |
| DeskMate | `a332b26` | pass: typecheck + test, 31 projects | pass after `6b16ede`, 465 files |
| mqtizer (mqtizermqtt_client) | `8f432c9` | pass: typecheck + test, 28 projects | pass after `67ab43f`, 451 files |
| wemoveapp | `573aaac` | pass: typecheck + test, 38 projects | pass, 403 files |
| agentry-labs | `cd9ceb0` | `validate.mjs skills/*/`: 20 pass, 0 fail, 38 warnings (mostly missing `evals/`); `bash -n` on the scripts passes | — |

- **No project has an Nx `lint` target**, so `-t lint` runs nothing; lint lives in the root `pnpm run check` (ultracite/Biome).
  Run both when comparing.
- **The only check failures were self-inflicted:** the generated `.mcp.json` used tabs, but DeskMate and mqtizer format
  JSON with spaces. Format generated config with the repo's own formatter (`pnpm exec biome format --write <file>`).

## 2026-10-18 — Agent tooling env and context cost

- **Secrets that MCP config expands (`${CONTEXT7_API_KEY}`) must be exported from `~/.zshenv`, not `~/.zshrc`.** The desktop
  app and its tool shells start non-interactive zsh, which skips `~/.zshrc`; context7 then connected keylessly and only
  `claude mcp list` warned about the missing variable. `zsh -c` vs `zsh -ic` shows the difference.
- **Every user-scoped MCP server costs context in every repo.** Tool schemas load on demand, but each connected server's
  instructions block and tool-name list arrive at session start whether used or not; only project scope avoids that.
- **Skills cost a listing line each, and the listing has a budget (1% of the context window).** Past it Claude Code drops
  descriptions of the least-used skills, which then rarely trigger. Rarely used groups (video, audit, flutter-assets) are
  shelved in `~/.claude/skill-shelf` and symlinked in with agentry-labs `scripts/shelf.mjs`; symlinked skill folders load,
  and skill folders are watched live. Attached `--add-dir` repos add their skills too, so attach only what a task needs.
- **The Nx Claude plugin was enabled but never installed**, so `/reload-plugins` reported a load error and CLAUDE.md
  promised an Nx MCP server that didn't exist. It's removed rather than installed (its MCP adds tools to every session; the
  `nx-workspace` skill and CLI cover it). The CLAUDE.md Nx block lost its `nx configuration` markers so
  `nx configure-ai-agents` can't silently restore it. Same change made in wemoveapp.

## 2026-10-13 — Porting rate limits, token outputs and the mobile skeleton back

- **Rate-limit windows live in their own Redis namespace** (`todo-service-rate-limit`), never under the cache prefix: cache
  invalidation SCANs and UNLINKs its own prefix and would clear live windows. The Mongo provider's TTL index is built lazily by
  `autoIndex`, so services call `ensureRateLimitIndexes` at startup (the `deployable-service` generator does).
- **A new workspace lib needs a root `tsconfig.json` reference**, or every `pnpm nx` run refuses with "workspace is out of sync".
  `pnpm nx sync:check` is the read-only diagnosis.
- **`wawoff2.compress` shares one WASM heap:** parallel calls return different bytes, so the generator compresses fonts one at a
  time. That is also what makes `generate-check`'s byte comparison of the WOFF2 files safe.
- **Email tokens keep the alpha hex** of the dark `border`/`input` tokens (`#RRGGBBAA`); older Outlook may not render it. Switch
  to solid hex in `email-tokens.g.ts` if that audience matters.
- **Generated Dart is not formatted by the generator** (`formatFiles` handles ts/json/md only), so mobile-app templates with no
  placeholders are copies of the formatted files in `apps/todo-mobile`; diff a rendered app against it to catch drift.
- **Keep app names out of `Logger('...')` strings:** `mobile-app-rename` rewrites imports, package names and titles, not logger
  names. A top-level `GoRouter` is shared across `testWidgets` in one file, so its location leaks between tests.
- **Biome here enforces `useTopLevelRegex`, `noNamespaceImport` and `noAwaitInLoops`:** `tools/image-gen-tools` hoists regexes,
  uses default imports and marks the deliberately sequential awaits (one browser page, one simulator) with `biome-ignore`.
- **Generated services pass a memory `CacheStore`:** `serviceServerApp` requires `cache`, but the `deployable-service` template
  never passed one, so every generated service failed typecheck. Swap in `createRedisCacheProvider` when instances must share it.

## 2026-10-13 — Patterns carried back from the first product built on this stack

Learned in a product repo generated from this boilerplate, recorded here because they apply to any app built on it.

- **Rate-limit keys:** a limiter needs one atomic "add one and return the count". `CacheProvider` (get, then set) lets two
  simultaneous requests read the same count, so the limiter has its own provider interface. One limit per dimension is the
  only way to say "10 per IP and 3 per email", so procedure meta is a list of rules. Hash personal data (`sha256` of the
  trimmed, lowercased email) before it becomes a key, so the store never holds the address.
- **Client IP:** the first `x-forwarded-for` entry is written by the caller and can be forged. Only entries a trusted proxy
  appended can be believed, so count hops from the right, and check the real hop count behind your hosting before treating
  per-IP limits as hard. A header such as `x-client-ip` set by your own frontend is only trustworthy with a shared secret,
  compared with `timingSafeEqual` over SHA-256 digests.
- **Store failure:** decide per rule whether a broken limiter store lets calls through (`open`, log an error) or refuses them
  (`closed`). Abuse-sensitive public endpoints such as "email me a link" should fail closed.
- **Emailed token links:** store only the SHA-256 of the token, never the raw value; the raw token exists only in the email.
  Mail scanners prefetch links, so the GET that opens the link must never be the destructive step: it shows a preview, and
  only a button that POSTs acts. Put the token in the request body, not the URL, to keep it out of access logs. Endpoints that
  take an email ("send me a link") answer the same way and with the same timing whether or not the account exists, and send
  the email after responding.
- **Deploy bundles keep npm packages external:** a runtime import missing from a deployable service's `package.json` only
  fails on the server, with `MODULE_NOT_FOUND`. Run `pnpm nx run <service>:sync-deploy-deps` after adding a runtime import.
- **`pnpm install --frozen-lockfile --prod` in Docker:** the Nx-pruned lockfile still lists devDependencies, so stripping
  them from `package.json` first makes the frozen install fail on a mismatch. Keep them and let `--prod` skip installing them.
- **macOS ships bash 3.2:** `"${arr[@]}"` on an empty array under `set -u` is an "unbound variable" error. Another reason the
  repo's scripts are Node (`scripts/*.mjs`), not bash.
- **`tsconfig` `lib` replaces, it doesn't extend:** a package setting `lib: ["dom"]` drops the base `es2022` and hides
  `Array.prototype.at`, which Biome's `useAtIndex` then asks for. Fix it with `["dom", "es2022"]`, not by changing the call.
- **Run `pnpm fix` and `nx sync` on a clean or backed-up tree:** in the product repo, running them coincided with every unstaged
  edit to tracked files vanishing (the cause was not found). It was recovered from a dangling `WIP on <branch>` stash commit
  (`git fsck --no-reflog --lost-found`). Take `git diff HEAD > file` first when the tree is dirty.
- **Release builds bake in Flutter's `.env`:** an app that lists `.env` as an asset ships whatever `API_BASE_URL` it holds, so a
  LAN address produces a build that succeeds and is useless. The release script refuses non-public, non-`https` URLs.

## 2026-10-02 — Mobile app and shared design tokens, ported from DeskMate

- Status colors are sets of four tokens (`danger`, `onDanger`, `dangerContainer`, `onDangerContainer`; same for `info`, `success`, `warning`);
  the generator treats any color with a `<name>Container` sibling as a status. Web: danger keeps shadcn's `--destructive*` names, the
  others become `--success*`/`--warning*`/`--info*` plus `-container` variants, with a generated `@theme inline` block in `tokens.css`
  (so `bg-success text-success-foreground`, `bg-warning-container` work, and new design systems get them free). Flutter: danger fills
  Material's `error`/`errorContainer` slots; Material has no success/warning/info slots, so the generated `AppStatusColors`
  `ThemeExtension` carries them (`context.status.successContainer`). Every pair is held to 4.5:1 by the generated app's `theme_test.dart`.

- Simulator run (iPhone 16, iOS 18.1) found a layout bug the widget tests missed: a `Card` inside `Padding` as a `Scaffold` body
  stretches to full screen height (tight constraints). The home screen uses a `ListView` body instead. Light and dark follow the system
  setting (`xcrun simctl ui booted appearance dark|light`).
- `flutter create .` into a directory that already has `pubspec.yaml` and `lib/main.dart` keeps
  them (verified in a scratch dir) and only adds the platform folders, so the `mobile-app` generator
  writes its files first and runs `flutter create` in the post-generation callback. It also drops a
  `<name>.iml` file, which the callback deletes. `--skipFlutter` writes files only, for CI and
  specs.
- Flutter apps have no `package.json`: the Nx project is `project.json` only, found by Nx and
  invisible to pnpm. `design-tokens:generate` discovers apps by `apps/*/pubspec.yaml`, so a new app needs no
  registration. `analyze`, `test` and `run` depend on `design-tokens:generate`, so a fresh clone builds.
- Tokens use `#RRGGBB` or `#RRGGBBAA`; the generator turns the 8-digit form into Dart's `0xAARRGGBB`
  (dark borders are white at 10% alpha, as the old shadcn theme had them).
- The first token palette reproduces the previous shadcn neutrals so the web UI looks the same;
  the one visible change is the font (Inter, bundled, instead of the system stack). Dark `onDanger` is
  near-black, because light-on-`#FF6467` fails contrast (the generated app's `theme_test.dart` enforces 4.5:1).
- `generate.mjs` writes `tokens.css` into every `ui-libs/*` package whose `src/styles/globals.css` contains
  `@import "./tokens.css"`, so a design system made by `deployable-web-app --createDesignSystem` uses the tokens too (its
  post-generation callback runs the generator). `mobile-app` reads the pubspec SDK bound from `dart --version`.
- `mobile-app-rename` works on the Nx tree (so `--dry-run` works) instead of the `rename` pub package: the app layout is known,
  and the tree gives specs and no network. It rewrites only known contexts (`package:x/`, `apps/x`, `nx run x:`, bundle id
  strings), never a bare name, because short names like `app` also appear inside file names. Moving the app deletes its
  gitignored build output; `flutter pub get` in the callback restores what is needed.
- Biome skips `apps/*/ios`, `apps/*/android` (Xcode/Gradle JSON) and the generated `tokens.css`.

## 2026-09-25 — Profile Biome rules before blaming monorepo file discovery

Biome 2.5.12 checked this workspace's 228 files in about 10 seconds even though formatting alone
took under 100 ms. `biome lint --profile-rules` showed that
`suspicious/noUnnecessaryConditions` consumed 27 seconds of parallel CPU time while every other
rule stayed below 41 ms. Its type inference became pathological in three configuration/repository
files, so a narrow override disables that rule only there; keeping it enabled elsewhere preserves
useful diagnostics while reducing an Ultracite check from roughly 14 seconds to under one second.

## 2026-09-15 — Mongo authentication and operation databases must stay aligned

Mongoose's `dbName` option overrides the URI path for database operations, but credentials still
authenticate against the URI's authentication database. A local user granted `readWrite` on
`todo_service` could therefore connect successfully and then fail every query against the service's
configured `todo-service` database. Local provisioning and URI examples must use the generated
service database name exactly.

## 2026-09-15 — Persistence types derive from portable models

When a domain has a portable model, that model owns the entity's shared field names and TypeScript
types. The Mongoose layer derives its raw persistence type from the portable type and replaces only
serialized boundary values such as IDs and dates with native database representations. Mongoose
still owns storage rules, defaults, indexes, and references, while repositories parse mapped output
through the portable Zod schema so representation drift fails at the boundary.

## 2026-09-15 — Share workspace lookup mechanics without erasing resource metadata

The deployable-service generator resolves domains and contracts through the same normalized path,
existence check, and package-manifest lookup. That mechanism belongs in one private local helper,
while thin resource-specific adapters should still produce domain repository names and contract
symbol names. Keeping the helper local avoids turning a two-caller detail into premature shared
generator API.

## 2026-09-15 — Package entry-point barrels are an intentional convention

Workspace packages consistently expose a curated public surface through `src/index.ts`. Keeping
Biome's `noBarrelFile` rule enabled required repetitive file-level suppressions without changing
that design, so the rule is disabled globally and generators emit clean entry points. Subpath
exports remain useful when they communicate separate concerns, not as a blanket replacement for
package barrels.

## 2026-09-15 — Vitest project discovery must target first-party test configs

A recursive `**/vitest.config.*` project glob can reach declaration files under `node_modules`,
while including both `vite.config.*` and `vitest.config.*` registers the same package twice. Scope
the root project glob to package directories and dedicated Vitest configs so editor discovery and
CLI startup see each first-party test project exactly once.

## 2026-09-15 — Portable models, concrete contracts, contract machinery, and backend errors need separate owners

Public schemas must remain safe in browser dependency closures, while persistence and runtime
error classification need backend-native values and diagnostics. Keeping portable Zod models in
`models/`, concrete service APIs in `contracts/`, reusable authoring conventions in
`libs/contract-kit`, and exception/classification behavior in `libs/app-errors` makes those
directions visible in package paths and enforceable by Fallow. A universal shared-types package
obscures ownership and eventually leaks MongoDB or server dependencies into clients.

## 2026-09-14 — Structural injection can remove an unnecessary contract package

`libs/email` needs only a sender with one `send` function; it does not need SMTP's configuration,
lifecycle, or delivery-result type. Making `sendEmail` generic over a structurally typed sender
keeps rendering independent from every delivery adapter without introducing an `email-contracts`
package or making the SMTP connector depend on React rendering code.

## 2026-09-14 — Share generator mechanics, not product templates

The local Nx generators repeat a small set of stable workspace mechanics: root TypeScript
references, source-project configs, Node library configs, Vitest spec configs, and formatted JSON
writes. These belong in `tools/nx-plugin/generators/shared`. Dependency lists, generated source,
Vitest behavior, and runtime targets still belong to each generator; combining those into a
universal configurable generator would hide meaningful differences and create parameter-heavy
abstractions.

## 2026-09-14 — Disable Nx's TUI for integrated terminal automation

Nx 23 enables its alternate-screen terminal UI by default outside CI. VS Code agent terminal
runners can mistake that screen takeover for an interactive process, lose command-completion
tracking, and later report cleanup as exit 130 even though every Nx task passed. Keep
`tui.enabled` false in `nx.json`; static output completes normally and remains observable.

## 2026-09-14 — Connector packages isolate optional infrastructure dependencies

Each external resource adapter lives in its own `connectors/*-connector` package and depends on
the small `connector-factory` contract. A MongoDB-only service therefore does not install
Nodemailer or ioredis through a combined connector package. The local `connector` Nx generator
keeps new adapters consistent. Under NodeNext, relative test imports require `.js`, and ioredis
v6 exposes its constructable client as the named `Redis` export.

## 2026-09-14 — Cache behavior belongs above storage providers

`CacheProvider` implementations stay limited to string storage, TTLs, key enumeration, and
deletion. `CacheStore` owns JSON serialization, cache-aside loading, invalidation-tag indexes,
and hit/miss stats, so memory and Redis behave identically. Redis uses millisecond `PX` expiry and
incremental `SCAN` plus batched `UNLINK`; it receives a connected client and never owns lifecycle.

## 2026-09-14 — Workspace dependencies are mirrored in the root manifest

Every external dependency used by a workspace package is also declared in the root
`devDependencies`, with both declarations referencing the shared pnpm catalog. This keeps root
tooling and dependency installation aware of the complete workspace dependency set.

## 2026-09-14 — Redis connection lifecycle belongs to the connector, not cache providers

The Redis connector forces ioredis into `lazyConnect` mode so event handlers are registered before
an explicit startup connection. It owns graceful `quit()` and forced `disconnect()` cleanup; cache
providers receive the connected client and only translate cache operations. This keeps resource
ownership unambiguous when multiple provider implementations share the same connector layer.

## 2026-09-09 — A missing generator spec both hides test coverage and confuses fallow

`tools/nx-plugin/generators/domain/generator.js` had no `generator.spec.js`, unlike the other
three generators, which meant two separate problems from one root cause: no automated coverage
of what the generator actually produces, and `fallow` flagging the file as dead code (it's only
reachable via `generators.json`'s dynamic factory lookup — a spec importing the file directly is
what makes it traceable for the other three). Writing the spec fixed both at once; no
`ignorePatterns` entry was needed once it existed. While writing the spec, found the generator's
own template baked in the exact "declared dependency the package doesn't import" bug from the
entry below (it defaulted new domains to depending on `@gentlemans-stack/global-types` and
`request-logger`, neither of which the generated schema/repository actually import — only
`evlog` and `mongoose` are) — fixed the template so every future generated domain starts correct
instead of needing the same manual fix `todo-domain` needed.

## 2026-09-09 — Deployable-service `package.json` deps can't be inferred from that service's own source

A `deployable-service`'s esbuild bundle (`bundle: true`) inlines every workspace lib it composes
directly into one output file. The Docker-prune step (`prune-lockfile` + `copy-workspace-modules`)
only reads the *service's own* `package.json` to decide what to install in the pruned image — it
never walks the source of the libs that got inlined. So a package used only by a composed lib
(e.g. `jose`, pulled in via `libs/auth`'s `JwtAuthProvider`) can silently be missing from the
service's own `dependencies`, and the gap only surfaces once the pruned image tries to run.
`scripts/sync-bundle-dependencies.mjs --check` catches this by scanning the actual compiled bundle
for retained `require()` calls — the `sync-deploy-deps` Nx target now runs this automatically for
every generated service (wired via `tools/nx-plugin/generators/deployable-service/generator.js`).

## 2026-09-09 — Fallow's dead-code check and the bundle-dependency check disagree on purpose

`fallow`'s static import-graph analysis flags a dependency as "unused" if the declaring package's
*own source* never imports it directly — it has no notion of "this package bundles a sibling lib
that needs it." That's exactly the shape of the deploy-dependency gap above: a deployable
service's `package.json` legitimately lists packages (`jose`, `@orpc/contract`, `bson`, `mongodb`,
etc.) that only its composed libs import directly. These are real, correct declarations, not dead
code — they're in `.fallowrc.json`'s `ignoreDependencies` for exactly this reason. Don't remove
one from that list without checking `sync-bundle-dependencies.mjs --check` first.

## 2026-09-09 — pnpm's strict linking already prevents undeclared imports in libraries

A `libs/*`/`domains/*` package can only resolve a package it declares itself — pnpm's workspace
linking doesn't hoist across packages by default, so an undeclared import fails `typecheck`/build
immediately. No extra tooling is needed to catch "a lib imports something it doesn't declare" —
that class of bug is structurally impossible to miss. The `sync-deploy-deps` check above exists
specifically for the one case pnpm's linking *doesn't* catch: a bundled service's own manifest
needing to list what its composed libs need, since the prune step only looks at that one manifest.
