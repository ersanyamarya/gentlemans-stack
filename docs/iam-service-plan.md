# IAM service implementation plan

A new `services/iam-service` owns identity for the stack. Better Auth handles sign-up, sign-in, cookie-based database
sessions and the application-wide admin role. Its `bearer` plugin stays on for the mobile app later.

When every regular phase is done, `apps/todo-ui` has three public pages and one protected area:

- `/` (and `/de/`): a public landing page that links to sign-in, or to the dashboard when already signed in;
- `/login`: sign up and sign in;
- `/design`: the design tokens page, as today;
- `/dashboard`: protected, rendered inside the shadcn Sidebar, with the todo list at `/dashboard/todos`.

`/docs` on the IAM service shows Better Auth's endpoints next to the service's own. todo-ui talks only to IAM for auth.
todo-service keeps `createDevAuthProvider` and todo-ui keeps its dev bearer in `apps/todo-ui/src/lib/orpc.ts` for now.
Tenancy, real auth in todo-service and JWTs are written down under "When tenants arrive" and are not active phases.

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
  - Phase 7, security review: catching auth mistakes across the whole diff is costly to miss and hard to review.
- **The coordinator runs on Sonnet 5.5 and never switches model** (the prompt cache is per model). Sonnet 5.5 rows run inline.
- **Haiku 5.5 and Opus 5.5 rows run as subagents** with the Agent tool's `model` set. The brief must stand alone: task
  row, files, "Done when" check and, for Opus 5.5, its reason. The coordinator reviews the diff, runs
  `pnpm nx affected -t typecheck test` and `pnpm check`, then ticks the box.
- **Batch:** consecutive Haiku 5.5 rows on nearby files go to one subagent; a lone one-file Haiku 5.5 row runs inline.
  Subagents on the same files run one after another.
- A task runs in its own session (`start_session` with `model`, or `claude --model <id>`) only if the user wants to
  steer it.
- Phase 3 (design system) and Phases 1 and 2 (iam-service) share no files. They may run in either order, but run
  them one at a time on `main`.
- Ask before going beyond a phase's tasks. Log decisions and surprises in "Decisions log".

## Ground rules

- Runtime: Nx + pnpm monorepo, TypeScript services on Hono + oRPC (`libs/server-setup`), Mongoose 9 through
  `connectors/mongodb-connector` (`createMongoDBConnector` returns a Mongoose `Connection` via `getConnection()`).
  New external packages (`better-auth`, anything the shadcn CLI adds, and `mongodb` only if imported directly) go in
  the `pnpm-workspace.yaml` catalog and the root `package.json` `devDependencies` as `catalog:`. If `mongodb` is
  imported directly, pin it to the version Mongoose 9 already depends on.
- Auth model:
  - Better Auth's own database sessions, carried by the session cookie in browsers.
  - `bearer` plugin kept on so a non-browser client (mobile, later) can send the session token as
    `Authorization: Bearer`.
  - No JWT plugin.
  - `libs/auth` and todo-service are not changed in this plan.
- Same site: the IAM session cookie must reach the todo-ui server, so todo-ui and IAM share a site. On localhost,
  ports count as the same site (cookies ignore ports). In production that means subdomains of one registrable domain,
  or one reverse proxy. The future todo-service middleware has the same need.
- Conventions from CLAUDE.md:
  - factory functions, never classes;
  - object keys sorted alphabetically;
  - formatting only via `pnpm fix`;
  - logging only via `evlog` (request logger from context, `topLogger` at startup);
  - new services are generated, never hand-copied
    (`pnpm nx g @gentlemans-stack/nx-plugin:<generator> --help`, then `--dry-run`).
- Better Auth's own collections (user, session, account, verification, rateLimit) get no model and no Mongoose schema.
  Only `iam-service` writes them, in the shared `gentlemans-stack` database (one database for every service, changed
  2026-11-28), and Mongoose `autoIndex` only touches its own models' collections.
- Design system:
  - `ui-libs/design-system` is the only package with a `components.json`, so shadcn components are added with
    `-c ui-libs/design-system` (shadcn skill). It has no sidebar yet; today `src/components/ui` holds accordion, badge,
    button, card, separator, sheet and theme-toggle.
  - Public components are exported from `ui-libs/design-system/src/index.ts`.
  - `src/styles/tokens.css` is generated from `ui-libs/design-tokens/src/tokens.json` and is never hand-edited. It has
    no `--sidebar-*` variables today.
- todo-ui:
  - TanStack Start with Paraglide; locale URLs like `/de/` come from `createLocalizedRouter` in `apps/todo-ui/src/router.tsx`.
  - `localizeHref` and `deLocalizeHref` come from `apps/todo-ui/src/paraglide/runtime.js`.
  - Every new UI string goes in both `apps/todo-ui/messages/en.json` and `de.json` and is used via `m.<key>()` from
    `src/paraglide/messages.js`.
  - Route files live in `src/routes/`. `routeTree.gen.ts` is generated by the TanStack Router plugin on `dev` or
    `build`: regenerate it, never hand-edit it, and commit it with the route change.
- Testing: Vitest. Follow `service-handler-tests` for iam-service handlers and the Hono transport, and
  `library-adapter-tests` for `libs/server-setup`. todo-ui tests mock the auth client and the session server function.
  Use in-memory Mongo, no real data. There is no `lint` target; lint is `pnpm check`.
- Safety: never log a session token, cookie, reset or verification URL, password or `IAM_SERVICE_AUTH_SECRET`. The
  secret comes from env only. The dashboard guard is UX only, not security: real protection belongs to the APIs.
- Uncommitted work: `apps/todo-ui/messages/en.json`, `messages/de.json` and `src/routes/index.tsx` were modified on
  `main` when this plan was written. Ask the user to commit or stash them before Phase 4 touches those files.
- Docs ship in the same change (CLAUDE.md "Keeping the docs current" table). Run `node scripts/docs-lint.mjs` in every
  phase that edits docs.
- Verify before coding:
  - Better Auth through Context7 (`/better-auth/better-auth`): `mongodbAdapter`, the `admin`, `bearer` and `openAPI`
    plugins, `session.cookieCache`, `rateLimit`, `advanced.cookiePrefix`, `trustedOrigins`, `auth.api.getSession`,
    and `better-auth/react`.
  - TanStack Start and Router through Context7: `createServerFn`, request header access, `beforeLoad` with `redirect`,
    layout routes with `Outlet`, `staticData`, and `createMiddleware`.

  Phase 1 and the spike rows write results down; later phases read `docs/learnings.md` instead of re-guessing.

## Phase 1: IAM service skeleton and spike

**Value:** A running `iam-service` where a user can sign up and sign in with email and password and read the session
back. `/docs` shows Better Auth's endpoints next to the service's own. The open questions are answered in writing.
**Done when:**

- `pnpm nx run iam-service:typecheck`, `pnpm nx run iam-service:test`, `pnpm nx run server-setup:test` and `pnpm check`
  pass.
- With `pnpm infra:up` and `pnpm nx run iam-service:serve` running, a sign-in to `/api/auth/sign-in/email` returns a
  session cookie, and `GET /api/auth/get-session` with that cookie returns the user.
- `/openapi.json` contains both Better Auth's paths and the service's own.
- Every existing `/api/*` route of `todo-service` still answers (`pnpm nx run todo-service:test`).
- `docs/learnings.md` has one dated entry with every spike result, and `node scripts/docs-lint.mjs` passes.

| Done | Task | Model |
|---|---|---|
| [x] | Generate the service: `pnpm nx g @gentlemans-stack/nx-plugin:deployable-service --help`, then the same with `iam-service --database=mongodb --dry-run`, then for real. Set the default port to 3001 in `services/iam-service/src/lib/config` so it runs beside todo-service. | Haiku 5.5 |
| [x] | Add `better-auth` to the `pnpm-workspace.yaml` catalog, the root `package.json` `devDependencies` and `services/iam-service/package.json` as `catalog:`; run `pnpm install`. | Haiku 5.5 |
| [x] | Spike (1): from `mongodbConnector.getConnection()`, build `mongodbAdapter(db, { client })` with `connection.getClient()` and `getClient().db("iam-auth")`. Check types and a real sign-up against local Mongo. Fall back to a separate `MongoClient` on the same URI only if types or transactions fail. | Sonnet 5.5 |
| [x] | Spike (2): find the exact call that returns Better Auth's OpenAPI document (for example `auth.api.generateOpenAPISchema()`) with the `openAPI` plugin and `disableDefaultReference: true`. Record its path prefixes, `servers` entry and component names (`User`, `Session`). Then check that the oRPC spec's `servers: [{ url: "/api" }]` and `createOpenApiNormalizer` in `libs/server-setup/src/lib/openapi-schema-normalizer.ts` accept the merged result. | Sonnet 5.5 |
| [x] | Spike (3): enable the `bearer` and `admin` plugins. Confirm that sign-in returns `set-auth-token`, and that get-session and `auth.api.getSession({ headers })` accept both the cookie and `Authorization: Bearer`. Confirm the response carries `user.role`, and record whether several roles arrive comma-separated. Record whether the bearer token is the signed cookie value or the raw token. | Sonnet 5.5 |
| [x] | Spike (4): enable `session.cookieCache` (short `maxAge`). Confirm it skips the database read for cookie requests, and record whether bearer requests use it. Record how fast a revoked session (`/api/auth/revoke-session`) is rejected, and the cookie attributes in dev over http (`SameSite`, `Secure`, `Domain`). | Sonnet 5.5 |
| [x] | Spike (5): read the route order in `libs/server-setup/src/lib/service-server.ts`. `/api/*` goes to oRPC and a final `*` returns 404, so Better Auth cannot be added from outside. Decide between a mount before `/api/*` and a different `basePath`. Spike (6): check whether Better Auth `rateLimit.customStorage` (get/set) can wrap `libs/rate-limit`; the default stays `storage: "database"`. Also check whether the Mongo adapter needs indexes created by hand on `session`, `rateLimit` and `verification`. | Sonnet 5.5 |
| [x] | Add an extension seam to `serviceServerApp` in `libs/server-setup/src/lib/service-server.ts`, for example `mounts: [{ handler, path }]` registered before `/api/*` and added to `mainRoutes`, plus `extraOpenApiDocuments` merged into `openApiSpec` (paths re-prefixed against the `/api` server, components namespaced so they never collide). Cover it with transport tests: mount order, oRPC routes untouched, merged spec. Existing callers keep working with no change. | Opus 5.5 |
| [x] | Create `services/iam-service/src/lib/auth.ts` with `createIamAuth({ client, config, db, logger })` returning the Better Auth instance (emailAndPassword, `admin`, `bearer`, `openAPI` with `disableDefaultReference`). Mount `auth.handler` and its OpenAPI document in `create-app.ts` through the new seam, and wire it in `main.ts` from the connector. | Sonnet 5.5 |
| [x] | Write every spike result, the auth database choice and any version quirks as one dated entry at the top of `docs/learnings.md` (newest first). Facts only, each tied to the file or doc that proves it. | Opus 5.5 |
| [x] | Docs: `libs/server-setup/README.md` (new seam), a new `services/iam-service/README.md` section on the Better Auth mount, and README.md env vars (`IAM_SERVICE_*`). Run `node scripts/docs-lint.mjs`. | Haiku 5.5 |

## Phase 2: Hardened Better Auth config

**Value:** IAM sessions are production-shaped:

- cookies carry the app prefix;
- a short cookie cache spares the database on browser requests;
- sign-in and password reset are rate limited;
- the admin plugin manages the application-wide role;
- bearer sessions work for a later mobile client;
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
| [x] | Extend the iam-service config schema with `IAM_SERVICE_AUTH_SECRET` (required, never logged), `IAM_SERVICE_AUTH_BASE_URL`, `IAM_SERVICE_APP_NAME`, `IAM_SERVICE_TRUSTED_ORIGINS` (comma-separated), `IAM_SERVICE_SESSION_COOKIE_CACHE_SECONDS` (default 300), `IAM_SERVICE_SESSION_EXPIRES_DAYS` and an optional `IAM_SERVICE_COOKIE_DOMAIN` for the shared production site. Add them to the service's `.env` example. | Haiku 5.5 |
| [x] | In `createIamAuth`, set `advanced.cookiePrefix` to the app name and `session.cookieCache` from config. Set `rateLimit: { enabled: true, storage: "database", customRules }` with tighter windows for `/sign-in/email`, `/forget-password` and `/reset-password`. Add `emailAndPassword.sendResetPassword` and `emailVerification.sendVerificationEmail` callbacks that log only the event and user id through evlog, never the token or URL. Set `trustedOrigins` from config; when `IAM_SERVICE_COOKIE_DOMAIN` is set, scope cookies to it as Phase 1 found (for example `advanced.crossSubDomainCookies`). | Opus 5.5 |
| [x] | Configure the `admin` plugin (default role `user`, admin role `admin`) and keep the `bearer` plugin on. Add a startup step that promotes a first admin from `IAM_SERVICE_BOOTSTRAP_ADMIN_EMAIL` when it is set, logging only the user id. | Sonnet 5.5 |
| [x] | Tests in `services/iam-service/__tests__/` (skill `service-handler-tests`, in-memory Mongo) covering sign-up, sign-in, cookie prefix, bearer get-session with role, admin role change, rate-limit 429, and a log-capture test proving the email callbacks never print the token or URL. | Sonnet 5.5 |
| [x] | Docs: `services/iam-service/README.md` (config, session model, cookie cache and revocation behaviour, the same-site requirement) and README.md env vars. Run `node scripts/docs-lint.mjs`. | Haiku 5.5 |

## Phase 3: Sidebar in the design system

**Value:** `@gentlemans-stack/design-system` exports the shadcn Sidebar (collapsible panel, menu, trigger, inset)
styled from the generated tokens in light and dark, and `/design` in todo-ui shows it.
**Done when:**

- `pnpm nx run design-system:typecheck`, `pnpm nx run todo-ui:typecheck`, `pnpm nx run todo-ui:build` and `pnpm check`
  pass.
- `pnpm nx run design-tokens:generate-check` passes: `tokens.css` was not hand-edited, or the generator was changed and
  rerun.
- Manual check on `pnpm nx run todo-ui:dev` at `/design`: the sidebar sample collapses and expands. Its background,
  border and active item follow the theme in light and dark, and below the mobile breakpoint it opens as a sheet.

| Done | Task | Model |
|---|---|---|
| [x] | Run `pnpm dlx shadcn@latest add --help`, then `pnpm dlx shadcn@latest add sidebar -c ui-libs/design-system --dry-run` (if the CLI has no dry run, run it on a clean tree and read `git status`). Then add it for real. List in the commit message everything the CLI added or changed: expected are `sidebar`, `tooltip`, `input`, `skeleton`, the `use-mobile` hook (at the `components.json` hooks alias) and any npm deps. Keep the existing `sheet`, `button` and `separator` unless the diff is a deliberate upgrade. | Sonnet 5.5 |
| [x] | Move any npm package the CLI added to `ui-libs/design-system/package.json` into the `pnpm-workspace.yaml` catalog as `catalog:` and into the root `package.json` `devDependencies`; run `pnpm install`. | Haiku 5.5 |
| [x] | Map the sidebar colours to the generated tokens. If the CLI wrote `--sidebar-*` variables into `src/styles/tokens.css`, revert that file. Define `--sidebar`, `--sidebar-foreground`, `--sidebar-primary`, `--sidebar-primary-foreground`, `--sidebar-accent`, `--sidebar-accent-foreground`, `--sidebar-border` and `--sidebar-ring` in `src/styles/globals.css` as aliases of existing token variables, light and dark, plus the matching `@theme inline` entries. Add sidebar roles to `tokens.json` and the generator only if no existing token fits; then run `pnpm nx run design-tokens:generate`. | Sonnet 5.5 |
| [x] | Export the Sidebar parts (`SidebarProvider`, `Sidebar`, `SidebarContent`, `SidebarGroup`, `SidebarHeader`, `SidebarFooter`, `SidebarMenu`, `SidebarMenuItem`, `SidebarMenuButton`, `SidebarTrigger`, `SidebarInset`, `useSidebar`) and the new `Tooltip`, `Input` and `Skeleton` from `ui-libs/design-system/src/index.ts`, keeping the file's sorted order. | Haiku 5.5 |
| [x] | Add a small Sidebar sample to the `/design` page (`apps/todo-ui/src/routes/design.tsx`, or `TokenShowcase` if that is where samples live), with any labels in both message files. | Sonnet 5.5 |
| [x] | Docs: `ui-libs/design-system/README.md` (components list, sidebar token mapping) and a learnings entry on what the shadcn CLI added and any token quirk. Run `node scripts/docs-lint.mjs`. | Haiku 5.5 |

## Phase 4: Landing page and dashboard shell in todo-ui

**Value:** `/` becomes a public landing page with a sign-in call to action. The todo list lives at `/dashboard/todos`
inside a dashboard layout with the Sidebar, header and theme toggle. A future dashboard page is a one-file change.
There is no login yet: the dashboard is open and the call to action always goes to `/login`, which comes in Phase 5.
**Done when:**

- `pnpm nx run todo-ui:test`, `pnpm nx run todo-ui:typecheck`, `pnpm nx run todo-ui:build` and `pnpm check` pass.
- Tests cover: the landing page renders in `en` and `de`; `/dashboard` lands on `/dashboard/todos`; the sidebar renders
  a nav link per `staticData.nav` route; the moved `TodoList` tests still pass.
- `routeTree.gen.ts` is regenerated and committed.
- Manual check: `/`, `/de/`, `/dashboard/todos` and `/de/dashboard/todos` work, and the sidebar collapses.

| Done | Task | Model |
|---|---|---|
| [x] | Confirm the earlier todo-ui changes are committed or stashed. Move `TodoList` and its helpers from `apps/todo-ui/src/routes/index.tsx` to `apps/todo-ui/src/features/todos/todo-list.tsx`, still exported as `TodoList`. Move `routes/index.spec.tsx` to `features/todos/todo-list.spec.tsx` with its import and the `vi.mock("../lib/orpc")` path updated. Tests must pass unchanged otherwise. | Haiku 5.5 |
| [x] | Add `apps/todo-ui/src/routes/dashboard.tsx`, a layout route. It renders `SidebarProvider`, `Sidebar` and `SidebarInset`, with a header holding `SidebarTrigger` and `ThemeToggle` (and a slot for the session state added in Phase 5) and `<Outlet />` for sub-routes. Add `routes/dashboard/index.tsx`, whose `beforeLoad` redirects to `/dashboard/todos`. | Sonnet 5.5 |
| [x] | One-file sub-routes: declare `staticData: { nav: { icon, label: () => m.<key>(), order } }` through TanStack Router's `StaticDataRouteOption` module augmentation. The sidebar builds its menu from the router's routes under `/dashboard` that carry `staticData.nav`, sorted by `order` and with the active link marked. Add `routes/dashboard/todos.tsx` rendering `TodoList` as the first such route. Document in a comment that a new page is one route file. | Sonnet 5.5 |
| [x] | Add the landing page `apps/todo-ui/src/routes/index.tsx`: a short hero (title, one line, design-system `Button`s) with a sign-in and a sign-up call to action linking to `/login` (sign-up mode via search param), locale-aware through the router. All strings go in both message files; run `pnpm nx run todo-ui:generate-i18n`. Regenerate `routeTree.gen.ts`. | Sonnet 5.5 |
| [x] | Tests: `routes/index.spec.tsx` (landing in `en` and `de`), `routes/dashboard.spec.tsx` (sidebar shows the Todos nav link and renders the outlet; `/dashboard` lands on `/dashboard/todos`). | Sonnet 5.5 |
| [x] | Docs: `apps/todo-ui/README.md` (route layout, how to add a dashboard page with `staticData.nav`) and CLAUDE.md's mention of `apps/todo-ui` if it names the todo list route. Run `node scripts/docs-lint.mjs`. | Haiku 5.5 |

## Phase 5: Login and sign-up in todo-ui

**Value:** A person signs up, signs in and signs out, in English or German, with an IAM cookie session. The dashboard
header shows who is signed in. The landing call to action goes to `/dashboard` when already signed in. Todo calls
still use the dev bearer.
**Done when:**

- `pnpm nx run todo-ui:test`, `pnpm nx run todo-ui:typecheck`, `pnpm nx run todo-ui:build`, `pnpm nx run iam-service:test`
  and `pnpm check` pass.
- Tests cover login success, bad password and sign-up; the header signed in and signed out; the landing call to action
  signed in (to `/dashboard`) and signed out (to `/login`); and `toSafeRedirect`.
- Manual check with `pnpm nx run todo-ui:dev` and IAM running: `/login` and `/de/login` sign up and sign in, the header
  shows the user, and sign-out clears it.
- The session cookie is httpOnly (not visible in `document.cookie`).

| Done | Task | Model |
|---|---|---|
| [x] | Add `better-auth` to `apps/todo-ui/package.json` as `catalog:`. Create `apps/todo-ui/src/lib/auth-client.ts` with `createAuthClient` from `better-auth/react`, base URL from `VITE_IAM_SERVICE_URL` (default `http://localhost:3001`), credentials included. | Haiku 5.5 |
| [x] | Allow the todo-ui origin (`http://localhost:4200`) in `IAM_SERVICE_TRUSTED_ORIGINS`, and add CORS with `credentials: true` and an exact origin list on the Better Auth mount in `services/iam-service/src/lib/create-app.ts`. Add a transport test for the preflight. | Sonnet 5.5 |
| [x] | Add `apps/todo-ui/src/lib/safe-redirect.ts` with `toSafeRedirect(value)`. It accepts only a same-origin relative path: it must start with `/`, must not start with `//` or `/\`, and must have no scheme. Anything else becomes `/dashboard`. It is stored de-localized (`deLocalizeHref`). Unit-test it with `https://evil.example`, `//evil.example` and `/\evil`. | Sonnet 5.5 |
| [x] | Add `apps/todo-ui/src/routes/login.tsx`: sign-in and sign-up modes with design-system components, plus error and pending states. On success it navigates to `toSafeRedirect(search.redirect)`. Every new string goes in both message files. | Sonnet 5.5 |
| [x] | Put the session state (`useSession`: user name and a sign-out button) in the dashboard header slot. Make the landing call to action point to `/dashboard` when signed in. Sign-out returns to `/`. Strings go in both message files. | Sonnet 5.5 |
| [x] | Tests: `routes/login.spec.tsx` with a mocked auth client, plus header and landing call-to-action tests signed in and signed out, each in `en` and `de`. | Sonnet 5.5 |
| [x] | Docs: `apps/todo-ui/README.md` (login, `VITE_IAM_SERVICE_URL`, the same-site requirement) and README.md. Run `node scripts/docs-lint.mjs`. | Haiku 5.5 |

## Phase 6: Protected dashboard

**Value:** `/dashboard` and everything under it are shown only to a signed-in user. Visiting it signed out redirects
to the login page in the same locale, and signing in comes back to the page asked for. `/`, `/login` and `/design`
stay public. The guard is UX only; it protects nothing on the server.
**Done when:**

- `pnpm nx run todo-ui:test` covers:
  - signed out on `/dashboard/todos` redirects to `/login?redirect=%2Fdashboard%2Ftodos`;
  - signed out on `/de/dashboard` redirects to `/de/login`;
  - signed in renders the todo list under the sidebar;
  - the landing page and `/design` render signed out and signed in.
- `pnpm nx run todo-ui:typecheck`, `pnpm nx run todo-ui:build` and `pnpm check` pass.
- Manual check: a hard reload (SSR) and a client-side link to `/dashboard` both redirect when signed out.

| Done | Task | Model |
|---|---|---|
| [x] | Spike through Context7 (TanStack Start and Router) plus a throwaway route, and record the results in `docs/learnings.md`. Answer: what is the current `createServerFn` API, and how does a server function read the incoming request's `Cookie` header (for example `getRequestHeader` from `@tanstack/react-start/server`)? Can a layout route's `beforeLoad` await it and `throw redirect(...)` on both SSR and client navigation? Does the `createLocalizedRouter` rewrite already localize a redirect to `/login`, or is `localizeHref` needed? | Sonnet 5.5 |
| [x] | Add `apps/todo-ui/src/lib/session.ts` with a `getSession` server function (`createServerFn`). It forwards only the request's `Cookie` header to IAM `GET /api/auth/get-session` (server-side URL from `IAM_SERVICE_URL`) and returns `{ user }` or `null`. Treat IAM errors and timeouts as `null`, and never log the cookie. Wrap the check in `createMiddleware` only if a second server function needs it. | Sonnet 5.5 |
| [x] | Add `beforeLoad` to `apps/todo-ui/src/routes/dashboard.tsx`. It calls `getSession` and puts the user in route context, so the header can read it there. When there is no user, it throws `redirect` to the locale-aware `/login` (via the router rewrite or `localizeHref`, per the spike) with `redirect` set to the de-localized current path. Every sub-route inherits the guard, so new dashboard pages stay one file. | Sonnet 5.5 |
| [x] | Tests in `apps/todo-ui/src/routes/dashboard.spec.tsx` with `getSession` mocked, covering the Done when cases in `en` and `de`. | Sonnet 5.5 |
| [x] | Docs: `apps/todo-ui/README.md` (`/dashboard` is protected, the guard is UX only) and a learnings entry for any TanStack quirk. Run `node scripts/docs-lint.mjs`. | Haiku 5.5 |

## Phase 7: Review and docs

**Value:** The IAM scope ships as one consistent, reviewed state. Stopping here leaves nothing undocumented.
**Done when:**

- `pnpm verify` passes (typecheck, `pnpm check`, build of all projects, `sync-deploy-deps`).
- `pnpm nx run-many -t test --all` and `pnpm nx run design-tokens:generate-check` pass.
- `node scripts/docs-lint.mjs` passes.
- Every finding from the security review is fixed or logged.

| Done | Task | Model |
|---|---|---|
| [x] | Security review of the whole diff, then fix what you find or log it. Check: secrets, cookies and tokens are never logged; cookie flags, prefix, domain and the cookie cache are right; the rate-limit rules hold; trusted origins and CORS are exact; the session server function forwards only the cookie and fails closed to `null`; `toSafeRedirect` has no open redirect. | Opus 5.5 |
| [x] | Docs consistency: the `docs/opinions.md` auth section (IAM with Better Auth sessions owns identity; todo-service still uses the dev provider until tenants arrive). CLAUDE.md: the architecture paragraph names iam-service and the server-setup mount seam. README.md: layout, env vars, how to run IAM with todo-ui. Remove stale lines rather than leaving them. | Sonnet 5.5 |
| [x] | Run `pnpm verify`, `pnpm nx run-many -t test --all`, `pnpm nx run design-tokens:generate-check` and `node scripts/docs-lint.mjs`; fix trivial failures and report the rest. | Haiku 5.5 |

## Phase 8 (optional): Login in todo-mobile

**Value:** The Flutter app signs in and out against IAM with Better Auth's REST API, keeps the session token, and
shows the signed-in user. It talks only to IAM, like todo-ui.
**Done when:**

- `pnpm nx run todo-mobile:format`, `pnpm nx run todo-mobile:analyze` and `pnpm nx run todo-mobile:test` pass (skill
  `flutter-quality-gate`).
- Manual check on `pnpm nx run todo-mobile:run`: sign in, see the signed-in state, sign out.

| Done | Task | Model |
|---|---|---|
| [ ] | Add `http` and `flutter_secure_storage` to `apps/todo-mobile/pubspec.yaml`. Add `lib/core/auth/` with an auth client that signs in and up through REST, reads `set-auth-token`, keeps the token in secure storage, and calls get-session with `Authorization: Bearer` (bearer plugin). It logs through `package:logging`, never the token. | Sonnet 5.5 |
| [ ] | Add a login page and a redirect guard via the `add-flutter-page` skill (`go_router` in `lib/core/router`), with widget tests using a fake auth client. | Sonnet 5.5 |
| [ ] | Docs: `apps/todo-mobile/README.md` (IAM URL, how to run against local IAM) and a learnings entry for any quirk. Run `node scripts/docs-lint.mjs`. | Haiku 5.5 |

## When tenants arrive

Deferred work, kept here so the design is not lost. None of it is an active phase. Turn it into phases with the
phased-plan skill when the user asks. New tenant and settings pages slot into the dashboard as one route file each
under `apps/todo-ui/src/routes/dashboard/`.

### Real auth in todo-service

- The user will write their own cookie-forwarding auth middleware for todo-service. This plan does not design it.
- Precondition: todo-ui, IAM and todo-service share a site (subdomains of one registrable domain, or one reverse
  proxy; localhost ports count as the same site), so the browser's IAM session cookie reaches todo-service.
- For bearer callers (mobile), a session `AuthProvider` fits `libs/auth` unchanged:
  `createIamSessionAuthProvider({ cacheTtlMs, fetch, getSessionUrl })`. Its `verifyToken(token)` calls IAM get-session
  with `Authorization: Bearer <token>` and returns a `Principal`: `id` from the user id, `roles` from the admin role
  split into a `string[]`, and `claims` (email, name, image). It caches by a hash of the token, for no longer than the
  IAM cookie cache.
- `createTodoServiceApp` (`services/todo-service/src/lib/create-app.ts:34`) should take its auth provider injected
  instead of calling `createDevAuthProvider()`, so tests never need a running IAM. Then drop the dev bearer from
  `apps/todo-ui/src/lib/orpc.ts`.

### Tenant roles in libs/auth

- `libs/auth/src/require-tenant-role.middleware.ts`: `createRequireTenantRole({ getTenantId, resolveMembership })`
  returning `(...roles) => middleware`.
- `ResolveMembership` is `({ context, tenantId, userId }) => Promise<{ roles: string[] } or undefined>`, and
  `getTenantId` defaults to `input.tenantId`.
- It throws `USER_UNAUTHENTICATED` / `USER_UNAUTHORIZED` like `require-role.middleware.ts`. `Principal` is unchanged.
- Tenant roles are checked per request, never put in a token.

### Tenancy packages and handlers

- Generate `models/iam-model`: `UserProfile` (id, name, email, image), `Tenant`, `Membership` (userId as a plain
  string), `Invitation` (no token in the public shape) and `TenantRole`.
- Generate `contracts/iam-contracts` with `tenants.create`, `tenants.listMine`, `memberships.me`, `memberships.list`,
  `invitations.create`, `invitations.accept` and `invitations.revoke`, with `rateLimit` meta on the invitation calls.
- Generate `domains/iam-domain`, in the shared `gentlemans-stack` database, collections separate from Better Auth's:
  - a unique `tenantId`+`userId` index on memberships;
  - invitations store only a token hash, `expiresAt` and a status.
- Write the handlers in `services/iam-service/src/lib/handlers/`, authenticated in process through
  `auth.api.getSession`, and guarded by `requireTenantRole` with a repository-backed resolver.
- Invitation accept is the security-sensitive part. It must:
  - accept only a signed-in user whose email matches, before `expiresAt`;
  - be single use;
  - create the membership and mark the invitation in one transaction
    (`connectors/mongodb-connector/src/transaction.ts`).

### Membership resolver for other services

- A `membership-resolver` subpath of `contracts/iam-contracts`: `createIamMembershipResolver({ cacheTtlMs, iamUrl })`.
- It calls `memberships.me` with the caller's credentials forwarded, so there is no service secret, and caches per user
  and tenant for a short TTL.
- It lives in `contracts/` because `libs/` cannot import a contract. The session `AuthProvider` can move next to it.

### deployable-service --auth flag

- Add `auth` (`dev` or `iam`, default `dev`) to `tools/nx-plugin/generators/deployable-service/schema.json`.
- Branch `generator.js` (around lines 232, 351, 465 and 485) so `iam` injects the IAM auth provider the way
  todo-service will.
- Keep the default output unchanged, and test both cases in `generator.spec.js`.

### JWT for service-to-service (future)

- Add Better Auth's `jwt` plugin, with `/api/auth/jwks` and `definePayload` emitting `sub`, `email`, `name`, `picture`
  and `roles: string[]` split from the admin role, plus `issuer`, `audience` and a short `expirationTime`.
- Services switch to `createJwtAuthProvider({ audience, issuer, jwksUrl })` from `libs/auth/src/jwt-auth-provider.ts`.
- Trade-off: local verification with no IAM call per request, but a revoked session or changed role stays valid until
  `exp`. Keep the TTL short (around 15 minutes) and check the session for sensitive actions.

## Out of scope

- Everything under "When tenants arrive": todo-service real auth, `requireTenantRole`, the membership resolver, the
  tenancy packages and handlers, the generator `--auth` flag, and JWTs.
- Any change to `libs/auth`, todo-service, or the dev bearer in `apps/todo-ui/src/lib/orpc.ts`.
- A same-site proxy or an in-memory bearer in todo-ui for todo-service calls (removed; the user will write their own
  middleware).
- Dashboard pages beyond Todos (tenants, settings, profile); the layout only makes them one-file additions.
- Restyling the landing page beyond a short hero, and shadcn components other than the Sidebar and what it pulls in.
- Better Auth's organization plugin (ruled out), and models or Mongoose schemas for Better Auth's collections.
- Real email delivery through `libs/email` and `apps/email-templates`; callbacks only log for now.
- Social login, passkeys, two-factor, magic links and SSO providers.
- An admin UI, and a Cloud Run deploy config for iam-service.
- Swapping Better Auth's limiter to `libs/rate-limit` storage, unless Phase 1 shows it is trivial and the user asks.

## Decisions log

| Date | Decision |
|---|---|
| 2026-11-27 | Settled before this plan (`.trail/learnings/2026-11-27-identity-and-tenancy-live-in-one-sanyam.md`): one IAM service with Better Auth (admin and openAPI plugins, own database rate limiter, cookie prefix = app name, log-only email callbacks); our own tenancy later; no organization plugin. |
| 2026-11-27 | Default auth is Better Auth's cookie-based database sessions, not JWT. `cookieCache` on; the `bearer` plugin stays for the mobile client. JWT is future work. |
| 2026-11-28 | Scope narrowed to IAM only: iam-service, the OpenAPI merge on `/docs`, todo-ui login and sign-up, a protected dashboard talking only to IAM, and review and docs. todo-service keeps `createDevAuthProvider`, and todo-ui keeps the dev bearer for todo calls. |
| 2026-11-28 | Tenancy, todo-service real auth, the membership resolver, the generator `--auth` flag and JWT moved to "When tenants arrive". The same-site proxy and in-memory bearer options are removed: the user will write their own todo-service middleware. todo-ui, IAM and todo-service must share a site. |
| 2026-11-28 | Route layout: `/` is a public landing page, and `/login` and `/design` are public. `/dashboard` is a protected layout route with the shadcn Sidebar and `<Outlet />`; its index redirects to `/dashboard/todos`, where the todo list moves. This replaces the pathless `_authed` layout. |
| 2026-11-28 | Dashboard nav comes from each sub-route's `staticData.nav` (icon, message-function label, order), so a new dashboard page is one route file. The guard sits on the `dashboard` layout's `beforeLoad`, so sub-routes inherit it. |
| 2026-11-28 | `TodoList` moves to `apps/todo-ui/src/features/todos/todo-list.tsx` with its spec beside it, so route files export only `Route`. |
| 2026-11-28 | The Sidebar is added through the shadcn CLI into `ui-libs/design-system` as its own phase (3). Sidebar colours alias existing tokens in `globals.css`, because `tokens.css` is generated. New token roles are added only if none fits. |
| 2026-11-28 | Phase order: the design-system sidebar (3) and the dashboard shell (4) come before login (5) and the guard (6), so each phase is testable alone. The guard is UX only, and `toSafeRedirect` falls back to `/dashboard`. |
| 2026-11-28 | Work on `main`, no branches or worktrees. Phases 1 to 7 are regular; todo-mobile login is optional Phase 8 and talks only to IAM. |
| 2026-11-28 | `serviceServerApp` registers `/api/*`, `/rpc/*` and a final `*` 404 inside itself, so Better Auth needs a new mount seam in `libs/server-setup` registered before `/api/*`. Phase 1 may pick a different `basePath` instead if the spike shows it is simpler. |
| 2026-11-28 | One shared `gentlemans-stack` database for every service; Better Auth and each domain own separate collections in it. |
| 2026-11-28 | Phase 2: the first admin comes from a `databaseHooks.user.create.before` hook on `IAM_SERVICE_BOOTSTRAP_ADMIN_EMAIL` (sign-ups only), not a startup promotion. Better Auth's limiter buckets requests with no client IP into one shared bucket, so tests send `x-forwarded-for`. Without `rateLimit.enabled` it is off outside production. |
| 2026-11-28 | Phase 4: `useDashboardNav` reads `router.routesByPath` (`flatRoutes` is undefined at runtime). jsdom has no `matchMedia`, so route specs stub it. The design-system's `@/` alias must also be set in `vitest.config.mts`, not only `vite.config.mts`. |
| 2026-11-28 | Phase 5: CORS is a `corsOrigins` option on `ServiceMount` (hono/cors, credentials, exact origins), fed from `IAM_SERVICE_TRUSTED_ORIGINS`. The route specs live in `apps/todo-ui/src/routes/app.spec.tsx` with the auth client mocked. Manual sign-up, dashboard, sign-out and landing links verified in the browser. |
| 2026-11-28 | Phase 6: the guard is `beforeLoad` on the dashboard layout calling a `getSession` server function (`getRequestHeader("cookie")` to IAM `get-session`); no proxy. Verified with curl against the dev server: signed out `/dashboard/todos` is 307 to `/login?redirect=%2Fdashboard%2Ftodos`, `/de/dashboard` to `/de/login`, and a signed-in cookie gets 200. |
| 2026-11-28 | Phase 7 security review fixes: removed the bootstrap-admin hook (unverified sign-up could claim it); rate limits can name a trusted client-IP header and proxies, `/get-session` has its own rule and todo-ui forwards `x-forwarded-for`; `/api/auth/reset-password/**` is excluded from the request log; production startup rejects a non-https base URL and the example secret; trusted origins reject wildcards; `toSafeRedirect` rejects control characters. Logged, not fixed: shared Mongo user can read auth collections, `dev auth provider` in the empty IAM router, 300 s revocation lag from the cookie cache, local infra ports bound to all interfaces. |
