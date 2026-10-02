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
