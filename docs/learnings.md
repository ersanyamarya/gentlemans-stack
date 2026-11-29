# Learnings

A running log of decisions, opinions, and things learned about this codebase that aren't obvious
from reading the code itself — the "why," not the "what." [opinions.md](opinions.md) is the
settled, load-bearing stack choices; this file is the lower-stakes, higher-frequency log of
everything else: a gotcha found while debugging, a convention chosen over an alternative, a
tool's behavior that surprised us.

Append an entry whenever a decision is made, an opinion is formed, or something non-obvious is
learned while working in this repo — a bug's root cause, a library quirk, why one approach was
picked over another, a false positive in a tool and why it's a false positive. Newest entries at
the top. Keep each entry short: what was learned/decided, and why it matters. Delete an entry
once the code or another doc states it or it stops being true.

---

## 2026-11-29 — Playwright e2e: IAM rate limits, the Origin header and recorded passwords

- IAM allows 5 sign-ups and 5 sign-ins per minute per IP, stored in Mongo, so a restart does not reset it. A todo-ui e2e
  run uses 2 of each, and `retries` stays at 0. Back-to-back runs within a minute get HTTP 429. Global-setup says so.
- Better Auth checks the Origin of any request that carries a cookie. Node-side Playwright requests send no
  `Sec-Fetch-*` headers, so `e2e/env.ts` sends `origin: http://localhost:4200`, a trusted origin, on sign-up.
- Sign-up already signs the user in and sets the session cookie, so global-setup saves `storageState` with no separate
  sign-in.
- Playwright traces and the HTML report record the values passed to `fill`, including passwords. The config keeps trace,
  video and the HTML report off, and `apps/todo-ui/test-results/` and `playwright-report/` are gitignored in case
  someone turns them on.
- `playwright test --list` does not run global-setup, so listing works without `E2E_PASSWORD`.
- A `package.json` `nx.targets` entry with only `options.command` and nothing that infers it is dropped from the project
  graph without a warning. Give it `"executor": "nx:run-commands"`, or a top-level `command`.

## 2026-11-29 — A closed Radix `Select` can hang a long jsdom test sequence

`SelectField`'s 4-to-5-option control first used the Radix `Select`. In `apps/todo-ui/src/routes/app.spec.tsx` (20 tests) the
admin route rendered one, and the later `fireEvent.click` of the invite test then spun at 100% CPU inside React's event
dispatch (no failure, no timeout, because the loop is synchronous). Each test passed alone and in short sequences; raw
`RadioGroup`, `Combobox` and `Field` did not trigger it. The control is now shadcn's `native-select`, which also suits phones.
Debugging that worked: start vitest with `--inspect=127.0.0.1:9239 --no-file-parallelism`, connect with a small WebSocket
client and send `Debugger.pause` (a worker's stdout is blocked while it spins, so the reporter shows the wrong test).

## 2026-11-29 — `shadcn add` writes `import { cn } from "cn"` for some items

The registry's `field` and `textarea` items list `cn` as a dependency and import it from the npm package `cn`, which is
unrelated to shadcn's helper. The CLI also adds `"cn"` to `ui-libs/design-system/package.json`. Point those imports at
`../../lib/utils`, delete the dependency and run `pnpm install`. The generated files also fail our Biome rules
(`useSemanticElements`, `noDoubleEquals`, `noLeakedRender`, `noArrayIndexKey`), so run `pnpm exec biome check` on them.

## 2026-11-28 — Todos moved into workspaces

- Todos created before workspaces have no `workspaceId` (or `ownerId`). Every query now filters by `workspaceId`, so they are no longer listed, and `toTodo` would fail to parse them. Delete or migrate them by hand (`db.todos.deleteMany({ workspaceId: { $exists: false } })`); there is no migration.
- The todo cache tag stays `todo` (a contract's `meta` is static, so it cannot carry a workspace id). The key already includes the input and so the workspace; a write only over-invalidates other workspaces' lists.
- The cache middleware must come after authenticate and the intent guard, otherwise a cached list is returned before any check.

## 2026-11-28 — Workspace guard typing and in-process sign-up cookies

- `auth.api.signUpEmail({ returnHeaders: true })` sends each of `session_token` and `session_data` twice, and only the last
  token is a real session row. A test that joins every `Set-Cookie` into one `cookie` header works while the cookie cache is
  on and fails once `disableCookieCache` is set. Keep the last value per cookie name, as a browser does.
- `createRequireIntent` returns `{ ...context, membership }`. A service whose `RequestContext` has `principal?` optional must
  instantiate it with `RequestContext & { principal: Principal<...> }`, or oRPC rejects `.use()` after the session
  middleware (the merged context requires a defined `principal`). See `services/iam-service/src/lib/handlers/implementers.ts`.

## 2026-11-28 — IAM and Better Auth gotchas

Checked against better-auth 1.7.28, Mongoose 9.9.5 and a local single-node Mongo replica set.

- **Mongo adapter needs a replica set.** `mongodbAdapter(db, { client })` (`better-auth/adapters/mongodb`) runs multi-document writes in transactions, and a standalone mongod rejects them ("Transaction numbers are only allowed on a replica set member or mongos"). Local Mongo runs as `rs0` (`LOCAL_INFRA/docker-compose.yml`); production must be a replica set or Atlas. See `services/iam-service/src/lib/auth.ts`.
- **One `mongodb` version.** Mongoose 9.9.5 pins `mongodb` 7.5.0 exactly, so the pnpm catalog pins `mongodb` to `7.5.0` (`pnpm-workspace.yaml`) and the `Db` types match without a cast. Bump Mongoose and the catalog `mongodb` together.
- **The rate limiter keys on a spoofable header.** By default it uses the first `x-forwarded-for` entry, which any client can set, so a new value per request bypasses the limit; requests with no or a multi-hop header all share one `no-trusted-ip` bucket per path, so five bad sign-ins from anyone lock everyone out. Name a header your proxy overwrites with `advanced.ipAddress.ipAddressHeaders` and list `trustedProxies`. A server-to-server `get-session` call without the client's IP puts every user in one bucket: forward the IP and give `/get-session` its own rule.
- **An env-driven "first admin" hook is a hole** while email is unverified: whoever signs up first with that address becomes admin. Seed the admin as an operator.
- **The reset token is in the URL path** (`/api/auth/reset-password/<token>`) and evlog logs request paths, so that route is in `logExclude` (`services/iam-service/src/lib/create-app.ts`).
- **Redirect checks:** URL parsers strip tab and newline, so `/\t/evil.example` passes a naive "starts with `/`, not `//`" test and resolves to another origin. Reject control characters and backslashes, then confirm the parsed origin.
- **Revocation lags by `session.cookieCache` maxAge** (300 s here): after `revoke-session` a bearer request fails at once, but a cookie request still carrying `session_data` returns the user. Bans lag the same way.
- **Mounting beside oRPC.** `serviceServerApp({ mounts })` (`libs/server-setup/src/lib/service-server.ts`) puts a mount before the `/api/*` handler and the 404 catch-all, outside oRPC's `CORSPlugin`, so a cross-origin UI needs `cors()` on the mount. The mount's OpenAPI document is merged after `createOpenApiNormalizer`, which would otherwise rewrite foreign schemas; `openapi-document-merge.ts` namespaces components (Better Auth's own `bearerAuth` collides with the service's JWT `bearerAuth`) and throws on any clash.
- **`rateLimit.customStorage` needs an atomic `consume`**; separate get/set are rejected, so `libs/rate-limit` cannot be plugged in as is. Better Auth's limiter covers `/api/auth/*` only; `libs/rate-limit` covers oRPC procedures.
- **Local infra:** `LOCAL_INFRA/mongo/init` runs only against an empty `./mongo-data`; an existing volume needs the user created by hand (`LOCAL_INFRA/README.md`).

## 2026-11-28 — TanStack Start and shadcn gotchas

- **Session guard:** a `createServerFn` (`@tanstack/react-start`) that reads `getRequestHeader("cookie")` (`@tanstack/react-start/server`) works from a route's `beforeLoad` on SSR and on client navigation. A `throw redirect({ to: "/login" })` in a layout's `beforeLoad` guards every sub-route, and `createLocalizedRouter` localizes it (`/de/dashboard` goes to `/de/login`) with no `localizeHref`.
- **Cookies are scoped by host, not port**, so the IAM cookie set on `localhost:3001` is also sent to `localhost:4200`. Outside localhost the UI and IAM need one registrable domain or one proxy.
- **Testing routes:** `router.flatRoutes` is undefined at runtime, use `router.routesByPath`. jsdom has no `matchMedia`, so route specs stub it, and the design system's `@/` alias must be set in `vitest.config.mts` as well as `vite.config.mts`.
- **`shadcn add table dialog alert-dialog tabs switch label dropdown-menu sonner avatar`** hits the same `cn` and overwrite quirks, and `sonner.tsx` imports `useTheme` from `next-themes`: point it at the design system's own `useTheme` (`resolvedTheme`) and drop that dependency. `dialog.tsx` also trips `noLeakedRender`, so it joins the Biome override.
- **Testing Radix in jsdom:** `Switch` and `DropdownMenu` need a `ResizeObserver` stub. A dropdown opens with `fireEvent.keyDown(trigger, { key: "Enter" })` (jsdom has no `PointerEvent`, so a pointer click does not). The Radix `Select` is awkward to drive for the same reason, so the admin pages use a native `<select>`.
- **Better Auth `admin.listUsers` takes one filter per query** (`filterField`/`filterValue`), not a list, so role and banned cannot be combined. A query keyed on its arguments needs `placeholderData: keepPreviousData`, or the table unmounts on every sort and page change.
- **`shadcn add sidebar -c ui-libs/design-system`** wants to overwrite `button`, `sheet` and `separator`; answer `n` (`yes n | pnpm dlx shadcn@latest add ...`, since `-y` overwrites). The CLI imports `cn` from an npm package called `cn` and adds it as a dependency: rewrite the imports to `src/lib/utils` and drop the dependency. It appends hard-coded `--sidebar-*` colours to `globals.css`; replace them with aliases of existing tokens so `design-tokens:generate-check` stays green. Generated `sidebar.tsx` and `use-mobile.ts` break several Biome rules, so `biome.jsonc` has an override for those two files only.

---

## 2026-10-27 — Device frames are PNG overlays, cut by `cut-devices.ts`

The iPhone, iPad and both iPhone Duo frames are PNGs in `tools/image-gen-tools/assets/` with the screen cut out; the Android frames and the Mac window are CSS. `pnpm nx run image-gen-tools:cut-devices [name...]` rebuilds the overlay, its mask and `devices.json` from the photos in `assets/source/`. The cut is a flood fill of the screen from a seed point, so a new photo needs its seed and screen colour in the `DEVICES` table in `cut-devices.ts`. A Duo simulator has two displays, so `capture duo` and `capture duo-closed` both run on it: unfold or fold it first. `scripts/sync-from-stack.mjs` copies git-tracked files only: `git add -N` new assets before syncing.

## 2026-10-19 — Tilted store cards are not byte-stable

Store cards with a tilted device (`variant` `left` or `right`) differ between runs by at most 16 per channel on the device edge: Chromium rasterizes the rotated, layer-promoted device and its blurred shadow differently on some launches. Compare them with a small pixel tolerance, not `cmp`; centre cards are byte-identical. Awaiting `img.decode()` and `--disable-gpu --force-color-profile=srgb` were tried and reverted (the flags changed every card).

## 2026-10-19 — Biome's type-aware rules cost about 10 s

`ultracite check` takes about 10 s while format and every other rule take under 0.5 s. The time is the `types` lint domain (`noFloatingPromises`, `noMisusedPromises`): Biome resolves types across the workspace, and a single file is fast while a folder pays the full cost. The after-edit hook passes `--skip=types`; `pnpm run check` and the pre-commit hook still run every rule.

## 2026-10-19 — Shared Biome config pitfalls

- Biome doesn't follow an `extends` inside an extended file. A `biome.shared.jsonc` that itself extended the ultracite presets silently dropped them (217 instead of 347 rules). Each `biome.jsonc` lists the presets, then `./biome.shared.jsonc`; `biome rage --linter` is the quick check.
- Biome 2.5 ignores `.editorconfig` by default, so it only guides editors.
- Format generated config with the repo's own formatter (`pnpm exec biome format --write <file>`); a generated `.mcp.json` with tabs failed `pnpm run check` in repos that format JSON with spaces.

## 2026-10-19 — Docs lint and the dated log

`scripts/docs-lint.mjs` enforces the shape in [DOC_TEMPLATE.md](DOC_TEMPLATE.md), relative links, and `pnpm run` / `pnpm nx run` / `node` commands. It skips the commands in `docs/learnings.md` because an entry records the repo on its date, and skips paths starting with `../` because they resolve from a `cd` earlier in the same block, which a static check cannot follow.

## 2026-10-19 — Error handling decisions

- **Every internal failure is `INTERNAL_SERVICE_ERROR` with `data: {}`**; `buildInternalErrorResult` logs the detail as `internalErrorCode` + `diagnosticContext`. Public codes that echoed driver messages leaked index names and duplicated values, so nothing internal reaches the client. There is no `CONFIGURATION_ERROR`: `libs/configuration` fails at startup with a plain `Error`, and a request-time misconfiguration (a procedure with no RBAC intent) is `new AppError("INTERNAL_SERVICE_ERROR", {}, { cause: "missing_rbac_intent" })`.
- **A malformed JSON body never reached `handleError`.** oRPC decodes the body before the procedure client runs, so it skipped `clientInterceptors` and came back as oRPC's own undeclared `BAD_REQUEST` (`defined: false`). `libs/server-setup/src/lib/orpc-server.ts` adds a request-level `onError` interceptor that turns the decode `SyntaxError` into `AppError("SYNTAX_ERROR", { cause })`. A non-JSON multipart body fails with a `TypeError` and still gets `BAD_REQUEST`; the stack is JSON-only.
- **`libs/app-errors` recognises Mongo driver errors by `error.name.startsWith("Mongo")`**, not `instanceof MongoServerError`, so a service without Mongo never loads the driver. The name getter survives minification.

## 2026-10-19 — Platforms layer and Firebase auth

- **Both Firebase providers ship, one per subpath, no root export.** `auth-firebase/admin` uses `firebase-admin` and `verifyIdToken(token, true)` (revocation check, one Firebase Auth API call per request, so it is the reason to pick `admin`, not a default); `auth-firebase/jwks` uses `jose` against Google's securetoken JWKS and avoids `firebase-admin`'s import cost on a Cloud Run cold start.
- **fallow ignores unzoned files.** A `platforms` zone alone would not stop `libs/cache`, `libs/rate-limit` or `libs/test-support` importing a platform unnoticed, so they sit in a `standalone-libs` zone (`.fallowrc.json`). The gate is `fallow architecture --boundaries`; plain `fallow check` exits 1 on unrelated findings, so it can't serve as one.
- **`platforms/*/*` matched the script-only folder `platforms/gcp/cloud-run`**, so fallow warned about a missing `package.json`. `pnpm-workspace.yaml` excludes it (`!platforms/gcp/cloud-run`) and `.fallowrc.json` lists it in `ignorePatterns`; fallow's `workspaces.patterns` has no negation. Add the same pair for any script-only folder under `platforms/`.
- **A new workspace package needs a root `tsconfig.json` reference**, or every `pnpm nx` run refuses with "workspace is out of sync". Run `pnpm nx sync`; `pnpm nx sync:check` is the read-only diagnosis.
- **The nested skill `platforms/gcp/.claude/skills/firebase-auth-tests`** loads once Claude works on files under that directory, so products without GCP never see it.

## 2026-10-19 — Cloud Run scripts

- `platforms/gcp/cloud-run` is bash, not an Nx project. Image building stays in core: `deploy-cloud-run.sh` pushes and deploys the image `pnpm nx docker:build` produced, honouring `DOCKER_IMAGE_NAME`/`DOCKER_PLATFORMS`/`DOCKER_PUSH`.
- No defaults for project, region, repository or service: `PROJECT_ID`, `REGION`, `REPOSITORY`, `SERVICE` are required.
- `--dry-run` is a `run` wrapper in `lib.sh`: mutating `gcloud` calls and the docker build print to stderr (several calls end in `>/dev/null`), stdin values are never printed. `cleanup-gcp.sh` still runs its queries because it is an audit.
- macOS bash 3.2 errors on an empty array expanded under `set -u`, hence `${SECRET_NAMES[@]+"${SECRET_NAMES[@]}"}`.

## 2026-10-18 — Agent tooling env and context cost

- Secrets that MCP config expands (`${CONTEXT7_API_KEY}`) must be exported from `~/.zshenv`, not `~/.zshrc`: the desktop app and its tool shells start non-interactive zsh, which skips `~/.zshrc`, and context7 then connected keylessly with only `claude mcp list` warning. `zsh -c` vs `zsh -ic` shows the difference.
- Every user-scoped MCP server costs context in every repo (its instructions block and tool-name list arrive at session start); only project scope avoids that. Skills cost a listing line each against a budget (1% of the context window), past which the least-used skills lose their descriptions.

## 2026-10-13 — Rate limits, tokens and the mobile skeleton

- **Rate-limit windows live in their own Redis namespace** (`todo-service-rate-limit`, `services/todo-service/src/main.ts`), never under the cache prefix: cache invalidation SCANs and UNLINKs its own prefix and would clear live windows. The Mongo provider's TTL index is built lazily by `autoIndex`, so a service using it calls `ensureRateLimitIndexes` at startup (`services/iam-service/src/main.ts`; the `deployable-service` generator does too).
- **`wawoff2.compress` shares one WASM heap:** parallel calls return different bytes, so the design-token generator compresses fonts one at a time, which also makes `generate-check`'s byte comparison safe.
- **Generated Dart is not formatted by the generator** (`formatFiles` handles ts/json/md only), so `mobile-app` templates with no placeholders are copies of the formatted files in `apps/todo-mobile`; diff a rendered app against it to catch drift.
- **Keep app names out of `Logger('...')` strings:** `mobile-app-rename` rewrites imports, package names and titles, not logger names.
- **Generated services pass a memory `CacheStore`:** `serviceServerApp` requires `cache`; swap in `createRedisCacheProvider` when instances must share it.
- **Email tokens keep the alpha hex** of the dark `border`/`input` tokens (`#RRGGBBAA`); older Outlook may not render it.

## 2026-10-13 — Patterns carried back from the first product built on this stack

- **Rate-limit keys:** a limiter needs one atomic "add one and return the count"; `CacheProvider` (get, then set) lets two simultaneous requests read the same count, so the limiter has its own provider interface. Procedure meta is a list of rules because one limit per dimension is the only way to say "10 per IP and 3 per email". Hash personal data (sha256 of the trimmed, lowercased email) before it becomes a key.
- **Client IP:** the first `x-forwarded-for` entry is written by the caller and can be forged. Count hops from the right and check the real hop count behind your hosting before treating per-IP limits as hard. A header set by your own frontend is only trustworthy with a shared secret compared with `timingSafeEqual` over SHA-256 digests.
- **Store failure:** decide per rule whether a broken limiter store lets calls through (`open`, log an error) or refuses them (`closed`). Abuse-sensitive public endpoints such as "email me a link" fail closed.
- **Emailed token links:** store only the SHA-256 of the token. Mail scanners prefetch links, so the GET that opens a link must never be the destructive step: show a preview, and only a button that POSTs acts. Put the token in the request body, not the URL, to keep it out of access logs. Endpoints that take an email answer the same way and with the same timing whether or not the account exists, and send the email after responding.
- **`pnpm install --frozen-lockfile --prod` in Docker:** the Nx-pruned lockfile still lists devDependencies, so stripping them from `package.json` first makes the frozen install fail. Keep them and let `--prod` skip installing them.
- **`tsconfig` `lib` replaces, it doesn't extend:** `lib: ["dom"]` drops the base `es2022` and hides `Array.prototype.at`, which Biome's `useAtIndex` then asks for. Use `["dom", "es2022"]`.
- **Run `pnpm fix` and `nx sync` on a clean or backed-up tree:** in a product repo, running them coincided with every unstaged edit to tracked files vanishing (cause not found); it was recovered from a dangling stash commit (`git fsck --no-reflog --lost-found`). Take `git diff HEAD > file` first when the tree is dirty.
- **Release builds bake in Flutter's `.env`:** an app that lists `.env` as an asset ships whatever `API_BASE_URL` it holds, so a LAN address yields a build that succeeds and is useless.

## 2026-10-02 — Mobile app generator

- `flutter create .` into a directory that already has `pubspec.yaml` and `lib/main.dart` keeps them and only adds the platform folders, so the `mobile-app` generator writes its files first and runs `flutter create` in the post-generation callback (which also deletes the stray `<name>.iml`). `--skipFlutter` writes files only, for CI and specs.
- Flutter apps have no `package.json`: the Nx project is `project.json` only. `design-tokens:generate` discovers apps by `apps/*/pubspec.yaml`, so a new app needs no registration.
- `mobile-app-rename` works on the Nx tree (so `--dry-run` works) and rewrites only known contexts (`package:x/`, `apps/x`, `nx run x:`, bundle id strings), never a bare name, because short names like `app` also appear inside file names.
- A `Card` inside `Padding` as a `Scaffold` body stretches to full screen height (tight constraints); widget tests missed it and the simulator showed it. Use a `ListView` body.

## 2026-09-25 — Profile Biome rules before blaming monorepo file discovery

Biome checked this workspace in about 10 seconds even though formatting took under 100 ms. `biome lint --profile-rules` showed `suspicious/noUnnecessaryConditions` consuming 27 s of CPU while every other rule stayed under 41 ms (its type inference is pathological in a few configuration files). A narrow override in `biome.jsonc` disables it only there.

## 2026-09-15 — Mongo authentication and operation databases must stay aligned

Mongoose's `dbName` option overrides the URI path for database operations, but credentials still authenticate against the URI's authentication database, so a user can connect and then fail every query. Every service now uses the one shared `gentlemans-stack` database and one `MONGO_URI` (`LOCAL_INFRA/mongo/init/10-gentlemans-stack.js` grants `readWrite` on it). If you ever split databases, grant the user on the exact database the service operates on.

## 2026-09-15 — Persistence types derive from portable models

When a domain has a portable model, that model owns the entity's field names and TypeScript types. The Mongoose layer derives its raw persistence type from it and replaces only serialized boundary values (IDs, dates) with native representations, and repositories parse mapped output through the portable Zod schema so representation drift fails at the boundary.

## 2026-09-15 — Vitest project discovery must target first-party configs

A recursive `**/vitest.config.*` project glob reaches declaration files under `node_modules`, and including both `vite.config.*` and `vitest.config.*` registers a package twice. Scope the root project glob to package directories and dedicated Vitest configs.

## 2026-09-14 — Connector and Redis quirks

Each adapter lives in its own `connectors/*-connector` package, so a MongoDB-only service never installs Nodemailer or ioredis. Under NodeNext, relative test imports need `.js`, and ioredis v6 exposes its constructable client as the named `Redis` export. The Redis connector forces `lazyConnect` so event handlers are registered before the explicit connect, and it owns `quit()`/`disconnect()`; cache providers only receive the connected client.

## 2026-09-09 — A missing generator spec hides coverage and confuses fallow

`tools/nx-plugin/generators/domain/generator.js` had no spec, unlike the other generators. That meant no coverage of the generator's output, and fallow flagged the file as dead code (it is reachable only through `generators.json`'s dynamic lookup; a spec importing it directly makes it traceable). Writing the spec fixed both, and exposed a template that defaulted new domains to depending on packages the generated code never imports.

## 2026-09-09 — Deploy dependencies, fallow and pnpm linking

- A `deployable-service` esbuild bundle inlines every workspace lib it composes, but the Docker prune step reads only the service's own `package.json`. A package used only by a composed lib (`jose` via `libs/auth`) can be missing from the service's `dependencies`, and the gap surfaces only when the pruned image runs (`MODULE_NOT_FOUND`). `scripts/sync-bundle-dependencies.mjs --check` scans the compiled bundle for retained `require()` calls; the generated `sync-deploy-deps` target runs it (`pnpm nx run <service>:sync-deploy-deps`).
- fallow flags a dependency as unused when the declaring package's own source never imports it, so those deploy-only declarations (`jose`, `@orpc/contract`, `bson`, `mongodb`) are in `.fallowrc.json`'s `ignoreDependencies`. Check `sync-bundle-dependencies.mjs --check` before removing one.
- pnpm's strict linking already fails `typecheck`/build for a lib that imports an undeclared package, so no extra tooling is needed for that case.
