# Opinions

`gentlemans-stack` is an opinionated boilerplate, not a menu. These are the choices baked in and
the reasoning behind each — read this before arguing for a different library in a specific
project; if you disagree with one of these, that's a conversation to have here, not a
per-project override.

## Monorepo: Nx + pnpm workspaces

- Nx (`23.2.0`) owns the task graph, caching, and code generation. Every task — build, test,
  lint, typecheck, serve — runs through `nx`/`nx run-many`/`nx affected`, never the underlying
  tool directly. This is what makes `nx affected` meaningful in CI and keeps caching correct.
- pnpm is the only package manager. No npm, no yarn — a single lockfile format, no ambiguity
  about which one is authoritative.
- **Every dependency version is pinned exactly once**, in `pnpm-workspace.yaml`'s `catalog:`
  block. Every `package.json` in the workspace (including the root) references it as
  `"catalog:"`, never a raw version string. Bumping a version is a one-line change in one file;
  it never requires hunting across packages. The root `package.json` also mirrors every catalog
  entry actually in use, so the whole dependency surface is visible from a single file without
  grepping the workspace.
- Flat, layer-based top-level layout — `models/` (portable schemas), `contracts/` (public APIs),
  `libs/` (foundation), `connectors/` (infrastructure adapters), `domains/` (reusable data access),
  `platforms/<cloud>/` (cloud-specific add-ons), `services/` (composition roots), `apps/` (frontends), `ui-libs/`,
  `tools/`, `scripts/` — not a bounded-context folder per feature. Contract↔service is 1:1; domain↔service
  is many-to-many. Nesting a domain inside one feature's folder bakes in a false 1:1 assumption
  the moment a second service needs that domain.

## Backend: Hono + oRPC, contract-first

- **Hono** is the HTTP server. Small, fast, standard `Request`/`Response`-based — no framework
  lock-in to a specific Node runtime.
- **oRPC** (`@orpc/contract` + `@orpc/server` + `@orpc/openapi` + `@orpc/zod`) is the RPC layer.
  Contracts are written once, in a dedicated `contracts/<name>-contracts` package, and both the server
  handler and the client (via `@orpc/tanstack-query`) are generated from the same contract. This
  is deliberately contract-first: the contract is the source of truth, not a side effect of
  writing route handlers.
- OpenAPI docs are a byproduct of the contract, not hand-maintained.
- `models/*` owns browser-safe Zod schemas and inferred types. `libs/contract-kit` owns reusable
  contract conventions; concrete contracts compose both without importing backend runtimes.
- **No classes.** Persistence and domain logic use factory functions
  (`getXModel`, `createXDomainRepository`), not classes with constructors and `this`. Consistency
  over ceremony.

## Validation & config: Zod is the single source of truth

- **Zod** (v4) defines request/response shapes, contract schemas, and environment configuration.
  One schema library, used everywhere validation happens — not Zod for API input and something
  else for config.
- `loadConfigFromEnv(schema)` reads environment variables through a Zod schema, using
  `.describe()` as the env-key convention. Config is never read from `process.env` ad hoc inside
  business logic.
- `.meta({ id })` on schemas is how OpenAPI component names are derived — schema authors don't
  hand-write OpenAPI definitions.

## Persistence: MongoDB via Mongoose

- MongoDB is the default datastore, accessed through Mongoose. A `domains/*` package is a
  Mongoose schema plus a repository factory function — nothing else. Domains don't know about
  HTTP, contracts, or services; they're reusable by any service that needs that entity.
- Integration tests against domains use `mongodb-memory-server` — a real MongoDB engine in tests,
  not a mocked driver.

## Caching: one store contract, swappable providers

- `libs/cache` separates cache behavior from storage mechanics. `CacheStore` owns JSON
  serialization, cache-aside loading, key validation, invalidation tags, and hit/miss stats;
  `CacheProvider` implementations only store strings and apply TTL/key operations.
- In-memory caching is process-local and intended for tests, development, or intentionally local
  caches. Redis is the shared-cache adapter and receives an already-connected ioredis client from
  `connectors/redis-connector`; providers never own connector lifecycle.
- TTLs are milliseconds across the public contract. Redis translates them to `SET ... PX`, and
  namespace cleanup uses incremental `SCAN` plus batched `UNLINK`, never blocking `KEYS`.

## Auth: a pluggable contract, not a vendor

- `libs/auth` defines a small `AuthProvider` contract (`verifyToken(token, { context, procedure }) →
  Principal | undefined`) and a `requireRole(...roles)` oRPC middleware that depends only on that contract.
  `Principal<TClaims>` is `{ claims, id, roles }`: the service types `claims`, so the lib never knows a product's user shape.
- Providers compose with `createAuthProviderChain`: returning `undefined` passes a token on, throwing rejects it. The generic
  `createAccessTokenAuthProvider` (opaque, hashed personal access tokens with per-token rate limits and intent scopes) sits in
  front of the identity provider. RBAC policy (which roles grant which intents) stays in each product.
- `JwtAuthProvider` (via **jose**) is the one real, working adapter — it verifies a standard
  signed JWT (HS256/RS256, configurable issuer/audience/secret-or-JWKS-url), which means any
  token issuer that speaks JWT (self-rolled, Auth0, Clerk, Cognito, Firebase) works against it.
  `libs/auth` itself ships no vendor adapter; vendor providers live in `platforms/` (Firebase: `platforms/gcp/auth-firebase`).
- `DevAuthProvider` is the generated default for new services — permissive, local/test-friendly.
  Swapping to `JwtAuthProvider` is a one-line change once a project is ready for real auth; the
  generator never forces that decision up front.
  The IAM cookie sessions in the next section are not an `AuthProvider` yet; services still verify tokens through this contract.

## Identity: one IAM service on Better Auth sessions

- Identity and access live in one place, `services/iam-service`: Better Auth with database-backed cookie sessions (httpOnly, prefixed),
  the `admin` plugin for the application-wide role, and the `bearer` plugin for non-browser clients. Opaque sessions revoke at once;
  JWT and a JWKS-verifying todo-service are a later, optional step, not the default.
- Better Auth's collections (`user`, `session`, `account`, `verification`) get no model or Mongoose schema; only IAM writes them.
  Workspaces, members and per-workspace roles are this app's own data (`workspace-domain`), not Better Auth's organization plugin.
- Authorization inside a workspace is intent-based: a procedure declares `intent` in its contract meta, one `ROLE_INTENTS` table in `models/workspace-model` maps roles (owner, admin, member, viewer) to intents, and `createRequireIntent` in `libs/auth` checks the caller's role in the request's `workspaceId`. Members are embedded in the workspace document. Platform roles (Better Auth admin/user) stay separate.
- Services share one MongoDB database (`gentlemans-stack`, one `MONGO_URI`); each domain owns its own collections.
- Services learn the caller through `createIamSessionAuthProvider` (IAM get-session, cached briefly); todo-service no longer uses the dev bearer. The todo-ui `/dashboard` guard is UX only.

## No cloud provider in the core

This is the least negotiable opinion in the stack: **the core assumes no cloud host.** `models/`, `libs/`,
`connectors/`, `contracts/` and `domains/` never name GCP, Firebase, AWS or a deploy target. Docker is the
packaging format (it's portable), and the generators wire `docker:build` + `docker:run` only.

Code that only makes sense on one cloud lives in `platforms/<cloud>/<package>` (today `platforms/gcp/auth-firebase` and the
Cloud Run deploy scripts in `platforms/gcp/cloud-run`, which push and deploy the image `docker:build` produced).
A platform package builds on the core's seams (an `AuthProvider`, say) and is opted into by a service or app; nothing in
the core imports it. The `platforms` zone in `.fallowrc.json` enforces that, and `boundary-violation` is an `error`, so
`fallow architecture --boundaries` fails on a core → platform import. Products that never pick that cloud never load its
SDKs: a platform package keeps each vendor SDK behind its own subpath export, and a service's deploy bundle only
retains what it imports.

## Frontend: TanStack, end to end

- **TanStack Start** (SSR) + **TanStack Router** + **TanStack Query** is the only frontend stack.
  No Next.js, no Remix, no React Router standalone.
- API calls from the frontend go through `@orpc/tanstack-query`, which derives typed
  query/mutation hooks directly from the same oRPC contract the backend implements — the
  frontend never hand-writes a fetch wrapper or duplicates the API shape.
- **Tailwind CSS v4** (CSS-first config, no `tailwind.config.js`) is the only styling approach.
- **shadcn/ui** + **radix-ui** + **class-variance-authority** is the only component
  primitive/variant system. Components are generated via the shadcn CLI/skill into
  `ui-libs/design-system`, not hand-copied from elsewhere.
- **TanStack Form** + **Zod 4** (through Standard Schema, no resolver) + the shadcn `Field` components is the only form stack. `ui-libs/design-system/form` binds the design-system fields to `createFormHook`, so a form is a schema plus `<form.AppField>` blocks; one schema library for the contracts and the forms, typed field names and values, and inline errors without per-form state.
- **`@inlang/paraglide-js`** is the only i18n/locale-routing mechanism.

## Mobile: Flutter, themed from the same tokens as the web

- **Flutter** is the only mobile stack, one app per `apps/<name>` generated by
  `nx-plugin:mobile-app`. It is an Nx project through `project.json` (targets wrap the Flutter CLI),
  not a pnpm package, so every task still runs through `nx`.
- **`ui-libs/design-tokens/src/tokens.json` is the only place colors, radii, fonts and motion are
  defined.** `generate.mjs` writes the web `tokens.css` and each Flutter app's `app_tokens.g.dart`
  (plus bundled fonts); `generate-check` fails on drift. Web and phone cannot disagree because
  neither hand-writes a value.
- Every app gets the same Nx target set. The superset, opt-ins and per-platform builds are in
  [flutter-targets.md](flutter-targets.md).
- The tokens are shown, not just defined: `/design` in `apps/todo-ui`, the Design tokens screen in
  each mobile app, and the generated `docs/design-tokens.md`.

## Store and website images: one stack tool, configured per app, run by skills

- **`tools/image-gen-tools` is the only implementation** of screen capture, store cards (App Store iPhone, iPad, Mac;
  Play phone, tablet), the Play feature graphic, the store listing icons and the website images (shots, favicons, share
  card). It reaches products through `sync-from-stack` like any kit path, so the tool folder holds no app data.
- **Everything app-specific is in `apps/<app>/image-gen.config.json`** (schema below): screens, copy, card order, store
  targets, capture defines, website output. Colours and the font are design-token *names* read from
  `ui-libs/design-tokens/src/tokens.json` or the product's brand file named by `brand.tokens`; the font loads from the
  token's bundled files, not Google Fonts. No app name,
  colour, route or copy lives in tool code.
- **Colours and font come from the product's own `ui-libs/design-tokens/src/tokens.json`.** The stack keeps only its
  default palette there; a product's brand values live in that product's repo, never in the stack. `brand.tokens` can
  name another file in the product, and defaults to `tokens.json`. No tool file holds a palette.
- **Capture is a Flutter integration test run by `flutter drive`.** `nx-plugin:mobile-app` writes the harness
  (`integration_test/capture_test.dart` and the driver); the tool passes the screen list as
  `--dart-define=CAPTURE_PLAN=<json>`, and the harness opens each route and screenshots it in light, then dark. An app
  writes Dart only for a screen a route cannot reach (open a sheet, focus a field), as a named action in
  `integration_test/capture_actions.dart`. One path covers iPhone, iPad and Mac (the tool grabs the Mac window on the
  test's `CAPTURE_SHOT` marker), shoots Flutter's own surface (no status bar), and can set state and demo data.
- **Demo data is app code** behind the `capture.dartDefines` flag (`DEMO=true` in the example config), never in the tool.
- **Layouts are a fixed set** in `lib/store-design.ts`: `variant` `left`/`center`/`right`, plus `cover` (brand lockup,
  two devices), `pair` (both themes) and `callout` (a crop of the capture in front of a phone), with phone, tablet and
  Mac window frames. A new layout is a tool change for every app, never a per-app template.
- **iPad, Mac and Play tablet are optional `store.targets`** in the same schema. Play phone cards show the iPhone
  captures, Play tablet the iPad ones. Android video (`record-android.ts`: adb, scrcpy, a local broker, one product's
  foreground-service flow) is out of scope for the tool.
- **Store output keeps subfolders**: `dist/<app>/store/store-assets/<target>/`, `feature-graphic/` and `store-icons/`.
- **Naming, the same in every project.** Captures: `dist/<app>/captures/<device>/[dark/]<screen>.png`, with devices
  `iphone`, `ipad` and `macos`. Store output: `dist/<app>/store/store-assets/<target>/`, `dist/<app>/store/feature-graphic/`
  and `dist/<app>/store/store-icons/`. Targets are `ios`, `android`, `ipad`, `android-tablet` and `macos`. Everything under
  `dist/` is gitignored. Website images are the exception: they are written to `website.publicDir` and committed, because
  the site deploys from them.
- **Capture gets its output folder in the `CAPTURE_DIR` environment variable**, and `CAPTURE_DESKTOP=true` for Mac. The tool
  picks the app with `--app=<name>`, or the only `apps/*/image-gen.config.json`.
- **`mobile-app` always generates the three targets** (`generate-assets`, `capture`, `store-assets`).
- **The harness switches theme with `platformBrightnessTestValue`**, because generated apps use `ThemeMode.system`.

Rejected: **`simctl` deep links** as default or opt-in (iOS only, a URL scheme per app just for screenshots, todo-mobile
registers none, cannot set state; two capture paths drift). **A tool copy per app or per skill** (colours copied by hand).
**Brand icons and splash in the tool** (`flutter-brand-icons` owns them with their YAML). **Per-app HTML templates** (the
tool becomes app-specific again).

| Concern | Stack | Skill (agentry-labs) | App |
| --- | --- | --- | --- |
| Capture runner, devices, theme pass, Mac grab | tool `capture` | `flutter-store-assets` runs it | n/a |
| Capture harness (test, driver) | `mobile-app` generator template | n/a | `capture_actions.dart` |
| Demo data | n/a | `flutter-store-assets` guides it | Dart behind a define |
| Screens, copy, card order, targets | schema and validation | drafts the config with the user | `image-gen.config.json` |
| Colours, font | read by token name | n/a | `tokens.json` |
| Cards, feature graphic, listing icons, website | tool `store`, `website` | runs them | n/a |
| Launcher icons, splash, `assets/icon/*.png` | read only | `flutter-brand-icons` (stops writing listing icons) | logo SVG |
| Tool install | `sync-from-stack` kit path | checks it is synced, never copies | n/a |

Config, `apps/<app>/image-gen.config.json`. Paths are app-relative; colour values are token names (defaults shown
except `accent`, which is required); `font` is a key under `font` in `tokens.json`. Devices are `iphone`, `ipad`, `macos`;
targets are `ios`, `android` (iPhone captures), `ipad`, `android-tablet` (iPad captures), `macos`, and each needs its
device in `capture.devices`. Cards render in array order and alternate grounds by position. Captures go to
`dist/<app>/captures/<device>/[dark/]<screen>.png`, store output to `dist/<app>/store/` (see the naming bullet above).

```json
{
  "app": { "brandName": "Todo", "icon": { "dark": "assets/icon/dark.png", "light": "assets/icon/light.png", "logo": "assets/icon/source/logo.svg" } },
  "brand": {
    "colors": { "accent": "info", "background": "background", "body": "textSecondary", "surface": "surface", "text": "text" },
    "font": "sans"
  },
  "capture": {
    "dartDefines": { "DEMO": "true" },
    "devices": ["iphone", "ipad", "macos"],
    "screens": [{ "name": "home", "route": "/" }, { "action": "openTask", "name": "task", "route": "/", "waitMs": 2000 }]
  },
  "featureGraphic": { "captures": ["home", "task"], "title": "Plan the day\n*one list at a time.*" },
  "store": {
    "cards": [
      { "body": "Add tasks and check them off.", "capture": "home", "cover": true, "name": "cover", "title": "Plan the day\n*one list at a time.*", "variant": "center" },
      { "body": "Tap a task to finish it.", "bodyDesktop": "Click a task to finish it.", "callout": { "left": 0.2, "rect": [0.04, 0.36, 0.92, 0.12], "top": 0.6, "width": 0.76 }, "capture": "task", "name": "tasks", "skip": ["android"], "title": "Add a task,\n*check it off.*", "variant": "left" },
      { "body": "The same screens in both themes.", "capture": "home", "name": "themes", "pair": true, "title": "Light and dark,\n*on every screen.*", "variant": "center" }
    ],
    "targets": ["ios", "android", "ipad", "macos"]
  },
  "website": {
    "publicDir": "../todo-ui/public",
    "shareCard": { "title": "Plan the day, one list at a time." },
    "shots": [{ "capture": "home", "device": "iphone", "width": 640 }, { "capture": "home", "device": "macos", "width": 1800 }]
  }
}
```

Card keys: `name`, `title` (`\n` breaks, `*word*` is accent), `body`, optional `bodyTablet` / `bodyDesktop`, `capture`
(a screen name), `variant`, optional `cover`, `pair`, `callout` (`rect` is `[x, y, w, h]` of the capture, `left`/`top`/
`width` of the canvas, all fractions) and `skip` (targets). A screen's `action` names an entry in `capture_actions.dart`.

## Email: a first-class capability, not an afterthought

- `libs/email`'s `sendEmail(sender, { to, subject, template, props })` renders a **React Email**
  component and delegates delivery to an injected, structurally typed sender. It does not depend
  on a connector or prescribe delivery metadata.
- `connectors/smtp-email-connector` is the default delivery adapter. Its client satisfies the
  `EmailSender` shape without either package importing the other, and plain SMTP keeps mail-host
  choice open (Postfix, Mailgun/SES/Postmark SMTP endpoints, or a local dev mailbox).
- `apps/email-templates` is the design-time authoring/preview workspace (react-email's own dev
  server) where templates actually live. `libs/email` takes a rendered component as input; it
  never hardcodes a template list.

## Logging: evlog, request-scoped, structured

- **evlog** is the only logging library. Logging is request-scoped and structured — no
  `console.log`, no ad hoc string logs.

## Errors: portable semantics, backend diagnostics

- `models/app-error-model` defines stable public codes, metadata schemas, descriptions, names, and
  numeric statuses. `libs/contract-kit/errors` derives oRPC/OpenAPI declarations from it.
- `libs/app-errors` is backend-only: it constructs exceptions, classifies runtime failures, and
  retains private diagnostics. Infrastructure details map to a generic public service error.
- A public code exists only for a failure the client can act on. Database, misconfiguration, output-validation and
  unknown failures are all `INTERNAL_SERVICE_ERROR` (500, empty `data`); what went wrong is in the log, not the response.

## Tooling: Biome + ultracite, lefthook, Vitest only

- **Biome** (with the **ultracite** preset) is the only linter/formatter. No ESLint, no Prettier.
- **lefthook** runs git hooks (currently pre-commit); hooks are fast and run through installed
  tooling, not hand-rolled shell.
- **Vitest** is the only test runner — no Jest, anywhere, for any package type.
- Scripts are Node (`.mjs`) or root `package.json` one-liners backed by an installed dependency
  (e.g. `rimraf` for cleanup). No bash scripts in this repository — if a script needs shell
  logic, that's a signal to reach for an installed dependency or stdlib instead (see
  [CLAUDE.md](../CLAUDE.md)'s implementation principles).
- **Fallow** checks dependency layering and architecture boundaries (`.fallowrc.json`) matching the
  `libs/` → `domains/` → `services/`/`apps/` layering, with `platforms/` reachable only from `services/` and `apps/`.
  Boundary violations are errors (`fallow architecture --boundaries` exits non-zero); the other findings stay advisory.

## Generators are the primary interface for new code

`tools/nx-plugin` ships `model`, `contract`, `domain`, `deployable-service`, and `deployable-web-app`
generators. New models, contracts, domains, and services are meant to be generated, not hand-copy-pasted
from an existing one — the generators are what keep every package's shape consistent as the
workspace grows. The Todo example (`models/todo-model`, `contracts/todo-contracts`, `domains/todo-domain`,
`services/todo-service`, `apps/todo-ui`) exists specifically as the thing to point a generator at
and diff against, not as product code.
