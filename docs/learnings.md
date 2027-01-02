---
title: Learnings
description: Tool quirks, false positives and root causes that a future developer would trip on again, newest first.
---

# Learnings

Tool quirks, false positives and root causes in this repo that a future developer would trip on again and that the code
does not show: the "why," not the "what." [stack.md](stack.md) holds the settled stack choices; decisions and why
one approach beat another go to trail (`trail note`, saved in `.trail/learnings/`).

New entries go at the top. Keep each one short: what was learned, and why it matters. Delete an entry once the code or
another doc states it or it stops being true.

## 2027-01-02 — lefthook skips a pre-push job on a tag push

A tag push changes no files, and lefthook 2.3.3 then skips a job with `no matching push files` while the push succeeds, so
`v2.0.1` went out with the release check skipped. Only a job that lists `files` and uses `{files}` in its `run` still runs, which
is why the `release tag` job in `lefthook.yml` has `{files}` in a shell comment. `files` alone, `files` at hook level and
`setup` do not stop the push. Test a hook change by pushing a tag to a throwaway bare repository.

## 2027-01-01 — `todo-mobile:sync-api` needs an `iam-service` running with Better Auth

The spec holds only the active sign-in method's routes. Against a service in Firebase mode, `sync-api` drops the email
sign-up and sign-in routes from `schemes/iam.json`, and the app's Better Auth client no longer compiles.

## 2026-12-30 — A generated service's `pnpm-workspace.yaml` is not the project root

Each generated service has one for its Docker image. A script that walks up to the first `pnpm-workspace.yaml` stops there when
Nx runs it in the service folder; `project_root` in `platforms/gcp/cloud-run/lib.sh` skips files that list `workspace_modules`.

## 2026-12-29 — `pnpm nx migrate <service>` is not the service's target

`migrate` is a command of Nx itself, so the short form starts an Nx package update. Write `pnpm nx run todo-service:migrate`.

## 2026-12-29 — `nx release publish --projects` needs independent projects

Nx treats a release group as fixed by default and rejects a partial `--projects` list ("Cannot filter to a subset of projects
within fixed release group"). `release.yml` skips the packages already on npm, so re-running a half-failed release passes a
partial list, and `nx.json` sets `release.projectsRelationship` to `independent`. It stays hidden while the list holds every
package.

- A compiled package whose sources import `./x.ts` needs a `tsconfig.lib.json` with `noEmit: false` and
  `rewriteRelativeImportExtensions: true`. Without it `typecheck` passes and only `build` fails (TS5097), because
  `scripts/release/build-package.mjs` emits from its own temporary config. See `tools/capture/tsconfig.lib.json`.

## 2026-12-26 — A target with only `options.command` can succeed without running

With no `executor`, Nx needs a plugin such as `@nx/vite` to supply one. Without it `nx build` reports success in a few
milliseconds and writes nothing, so check for the output file.

## 2026-12-26 — Do not run `build` and `typecheck` of a service in one `run-many`

esbuild empties `dist`, where `tsc --build` writes declarations, and typecheck then fails with TS6305.

## 2026-12-25 — The mutation check can ignore specs that build their subject in `beforeAll`

`pnpm check:mutations` reported breaks in `createIamAuth` options as unnoticed although specs that build the instance in
`beforeAll` assert on them. A test that builds the instance in its own body caught them.

## 2026-12-24 — mongo-express restarted for ever

The `mongo-express:1.0` image sets `ME_CONFIG_MONGODB_URL` to a host called `mongo`, so the older `ME_CONFIG_MONGODB_SERVER`
settings did nothing. MongoDB here is a replica set that announces itself as `localhost`, so another container also needs
`directConnection=true`. `docker compose ps` still shows "running" between restarts; look at the restart count.

## 2026-12-24 — INP and CLS arrive after `pagehide`

Leaving a page fires `pagehide` first and `visibilitychange` second, and `web-vitals` records INP and CLS on the second. A metrics
flush on `pagehide` sent the batch without them, and the browser gave no time for another, so both read "no data" for every
visitor. `libs/observability` flushes metrics on `visibilitychange` only. Test it by navigating away; hiding a tab always worked.

CLS also needs its own histogram buckets: the default ones start at 0 to 5, so every score read as about 3.4.

Tempo also drops the leading zeros of a trace id and Loki keeps them, so the dashboards search logs with `trace_id=~"0*<id>"`.

## 2026-12-24 — ioredis hides an outage for 10 seconds per command

By default it holds commands back while Redis is away and retries each 20 times, so a request with several Redis calls hung for
over 40 seconds. `redis-connector` turns that off. Test an outage twice: a stopped Redis refuses connections, a paused one
(`docker pause`) accepts them and never answers, which only `commandTimeout` catches. Test starting without it too: a BullMQ
worker created while Redis is away rejects its first connection and never runs a job, so `queue-connector` creates it once Redis
is ready.

## 2026-12-24 — Trace and log correlation traps

- evlog runs `enrich` for request events only. A plain `log.info()` gets its trace id in the drain, which runs before the
  logging call returns. An event handler outside the span (a queue's `failed` event) has to restore the trace first.
- Mounting a provisioning file under a new name adds to the `grafana/otel-lgtm` defaults. To remove them, mount over the
  image's own `grafana-dashboards.yaml` and `grafana-datasources.yaml`.
- `increase()` reads 0 for a series whose first sample is already 1. A service adds 0 to its counters at startup, and the
  local Prometheus records a zero when a counter starts (`created-timestamp-zero-ingestion`).
- Cumulative metrics from a browser never add up: every page load reports 1 for the same series. Export deltas and let the
  Collector's `delta_to_cumulative` processor keep the total.

## 2026-12-24 — Browser error reporting traps

- The router's `defaultOnCatch` runs only where there is an error component. Set alone, a render crash is reported nowhere.
- Under Vitest the OTLP exporters resolve to their Node builds, so a stubbed `fetch` never sees an export. Replace the
  exporter in the test.
- Loki keeps one copy of identical lines with the same timestamp, so a loop throwing the same error looks smaller than it is.
- Services log an expected 401 at error level, so an alert on every error log fires on signed-out visitors.

## 2026-12-24 — A vendor chunk group can break the production page while every check passes

Grouping all of `node_modules` into one chunk group (`codeSplitting.groups` in Rolldown) split TanStack Router across chunks
that import each other, and the built `todo-ui` threw `x is not a constructor` before it hydrated. The build succeeded,
unit tests and e2e passed (they use the dev server), and the page still looked right because the server rendered it. Group
only what is safe (React), and `check-bundle-size.mjs` now fails on chunks that import each other. Open the production build
in a browser after changing chunking.

## 2026-12-23 — Account mails: what the sign-in library does by default

- `GET /verify-email` verifies the address as soon as it is opened, so a mail scanner would do it. Mails link to a web page
  with a button instead.
- `advanced.backgroundTasks.handler` does not cover `/send-verification-email`, which awaits the callback itself. The
  callbacks return at once and the mailer tracks the send.
- SMTP errors quote the recipient in their message. Log the error code and SMTP response code only.
- Stryker does not attribute a mutant to a test when the code under test is built in `beforeAll`. Assert options in a test
  that builds its own instance.

## 2026-12-23 — Hooks and Dependabot skipped files without saying so

- Lefthook's default glob matcher needs a folder before `**/*`, so files in the repository root matched nothing: a commit of
  only `AGENTS.md` ran no check. `glob_matcher: doublestar` fixes it. The list of skipped jobs is the only sign.
- Dependabot's `github-actions` entry for `/` does not read `.github/actions/*`; composite actions need their own entry.
- `gcloud run deploy --set-env-vars` splits on commas. A value holding one needs another delimiter (`^##^`).

## 2026-12-22 — `brand-assets` with bun and Node: copies and import rules

- `bun install` copies a `file:` folder into `node_modules` instead of linking it: the result is a real directory, not a
  symlink. After a rebuild of the package, the consumer still runs the old code until you run
  `rm -rf node_modules/@gentlemans-stack/brand-assets && bun install`.
- Node, unlike bun, runs a project's layout module as written (checked on Node 26). A relative import needs its extension
  (`./helper.ts`), and a JSON import needs `with { type: "json" }`. The CLI adds a hint for a missing extension
  (`ERR_MODULE_NOT_FOUND`), but not for the JSON attribute, which fails with `ERR_IMPORT_ATTRIBUTE_MISSING`.

## 2026-12-18 — Publishing `brand-assets`: test the tarball in an empty folder

- The tool only worked in this repo's layout. It read `ui-libs/design-tokens/src/tokens.json` and `.../fonts` from five hardcoded
  places, so an installed copy failed with a bare `ENOENT` in any other project. Only `npm pack` and `npm i` in an empty folder
  showed it; the repo's own `pnpm brand --check` cannot. The paths are now `tokens.file` and `tokens.fonts` in
  `docs/brand/brand.identity.json` (defaults: the stack's layout), resolved in one place, `tokenPaths()`.
- The published manifest takes its `dependencies` from `tools/brand-assets/package.json` `dependencies`, with the installed
  versions pinned, because `brand --check` compares generated SVG text byte for byte and a glyph-path change in `opentype.js`
  would break it. A runtime package left in `devDependencies` is silently missing from the install.
- Every generated text file gets its "Generated by" comment from `stampGenerated()` in `brand.ts`, not from each generator. A new
  target gets it for free; the Flutter YAML is the one exception, because `flutter-icons-render.ts` writes it itself.

## 2026-12-15 — Dependabot alerts on dev-only transitive packages: `overrides`

- The alerts on `glob`, `minimatch` and `qs` came from packages that pin an old version (`@nx/devkit` pins `minimatch` exactly,
  `express@5.3.0` pins `qs`, `jest-config` and `mocha` use older `glob`). A normal update cannot move them. `overrides` in
  `pnpm-workspace.yaml` (npm: `overrides` in `package.json`) set a patched version for the whole tree; `pnpm audit` and
  `npm audit` then report nothing. Run the full tests after: a major-version override (`glob` 13 to 15, `minimatch` 10 to 11,
  `@azure/msal-node` 6 to 7) is a bet that the parent only uses the stable API. Remove an override once its parents ship the fix.
- In a bun project, `overrides` keys can carry a version selector (`"minimatch@^9.0.0": "11.0.13"`); bun compares it with the range
  each parent declares. A bare name (`"glob": "..."`) or `name@<fixed` also hits parents that need an older, unaffected major
  (`minimatch@<11` broke `glob` 7, which needs `minimatch` 3), so scope each rule to the vulnerable major. Parcel packages must
  move together: overriding only `@parcel/reporter-dev-server` makes Gatsby refuse to start.
- Gatsby 5 needs `glob` 7 (`glob.sync` in its own code) and no 7.x release is patched, so that one advisory stays in arya-folio and
  nisha-portfolio until Gatsby moves on. Overriding it to 14 fails the build with `Cannot read properties of undefined (reading 'sync')`.
- Dependabot alerts are enabled only on the stack and commit-gpt. The other repos show "Dependabot alerts are disabled".

---

## 2026-12-15 — Updating Gradle and Compose in the Android projects

- Java in the Gradle wrapper could not open the download for a new Gradle version here, though `curl` could. Download the zip with
  `curl -L`, compare it with `<url>.sha256`, put the new checksum in `distributionSha256Sum`, then unpack it into
  `~/.gradle/wrapper/dists/gradle-<version>-bin/<hash>/` with a `.ok` marker file. Dependencies then resolved normally.
- A new library release raises the `compileSdk` it needs. Gradle's message names the minimum; install the platform with
  `sdkmanager "platforms;android-NN.M"`. Raise `compileSdk` only; `targetSdk` opts into runtime behaviour.
- Newer Compose lint makes `LocalContext.current.getString` (use `LocalResources.current`) and `Locale.getDefault()` in a composable
  (use `LocalLocale.current.platformLocale`) errors. A `sed` on a `key = ...` line also matches the same name in `[libraries]`: edit
  the version table by line number.
- `ComponentActivity.dispatchKeyEvent` is reported as `RestrictedApi`. It is the public `Activity` method; suppress it on the function.

---

## 2026-12-15 — Ultracite 8 and TypeScript 7 in the non-Nx projects

- Biome's safe autofix for `noGlobalDirnameFilename` rewrites `__dirname` to `import.meta.dirname`. It breaks Gatsby config files and
  code that tsc compiles to CommonJS (the value is undefined). Keep `__dirname` with a one-line `biome-ignore` and the reason.
- `bun update` can bump a transitive package past what a tool accepts: `@lezer/lr` 1.4.14 broke Gatsby's config build in two repos
  (`Undefined dialect json`). Hold it with an override and update the rest.
- TypeScript 7 ships only the native compiler: `ts-loader` and anything else that needs the compiler API fails (commit-gpt's
  webpack build). `tsc` itself, bundlers with their own transpiler and Gatsby 5 work. It removed `moduleResolution: node` and
  `baseUrl`. commit-gpt now uses `esbuild-loader` (types checked by `tsc` in `compile-tests`) and runs TypeScript 7.0.2.
- Turning ESLint or Prettier into Biome is mostly mechanical, but the lint fixes change behaviour in small ways (zoom triggers
  became buttons, an iframe gained `sandbox`, share-button props moved): drive the built site once before merging.

---

## 2026-12-15 — One package manager per project, declared in `package.json`

- Every project declares its manager in `packageManager` (`pnpm@12.29.0`, `bun@1.4.5`, `npm@11.19.0`) and keeps one lockfile.
  Stray `pnpm install` runs had left an untracked `pnpm-lock.yaml` in arya-folio, a tracked one beside `bun.lock` in netwrite, and a
  `node_modules/.pnpm` folder in the bun and npm projects. Delete the `node_modules`, then `pnpm|bun install --frozen-lockfile` or
  `npm ci`: it fails when the lockfile and `package.json` disagree.
- The pnpm version in `package.json`, the `setup` action, the three `_*.yml` workflow defaults, the service Dockerfiles
  (`PNPM_VERSION`) and the `deployable-service` generator must all be the same; change them together.
- `fallow dead-code` lists scripts run by command, synced kit files, build inputs (netwrite's CSS partials), framework route files
  and Docker init scripts as unused. Trace a file with a grep for its import before deleting it. A parked file with a comment
  that says how to bring it back (mqtizer5's `language-switcher.tsx`) is not dead.

---

## 2026-12-14 — Held-back packages after the follow-ups update

- `opentype.js` stays at exactly `2.0.1`. `2.0.2` outlines the brand name with different path data, so `pnpm brand --check` fails on
  `lockup.svg`, `wordmark.svg` and the React logo, and every adopted project would regenerate its lockups. Bump it only together
  with a `pnpm brand` run in the stack and a re-sync of the 13 projects.
- TypeScript stays at `~6.0.3` in Nx projects: Nx 24.1.1 declares `typescript` `^5.8 || ^6.0`, so 7.x is unsupported there. Projects
  without Nx may use 7.
- `mongodb` stays with mongoose (see `.github/dependabot.yml`).

---

## 2026-12-14 — Adopting the brand tool in thirteen projects

- A formatter run is not a no-op in another repo: `ultracite fix` on netwrite rewrote 39 workflows, docs and html files. When a
  project adopts the tool, run Biome only on files you meant to change, or revert the rest, and keep the synced files and the
  generated SVGs out of its formatter.
- `wordmark.svg` painted a one-word name entirely in the accent role and clipped the descender of a q or g; both fixed in
  `lib/brand/lockup.ts`. A one-word name is now plain ink in the wordmark.
- A stroked logo cannot be recoloured by the tool (it swaps `fill` only). Convert it first: offset a path numerically, or
  trace a high-resolution raster with `imagetracerjs` into one compound path with `fill-rule="evenodd"`, and compare it side by
  side with the original. A variable font outlines at a chosen weight with opentype.js (`font.variation.set({ wght: 800 })`).
- `bun`, `npm` and `pnpm` all accept the tool with plain pinned dependencies. `bun add` can re-hoist unrelated packages in the
  lockfile (`ajv-keywords` in nisha-portfolio), which is harmless if the build passes.
- A brand whose name is not coloured (nearpane's white `nearpane`) sets `"accentName": false`; and a mark with an outline in a
  colour that vanishes on the dark ground (ink on ink) gives the outline its own role with `#00FF00` and a token, rather than
  a stroke.
- `pnpm brand --check` on a project whose `brand` script chains an export passes `--check` only to the last command. Give such a
  project a `brand:check` script that runs the tool alone.
- The Flutter splash tool leaves whitespace-only churn in `web/index.html` (squadcred, mqtizer5); revert it after a run.
- Multi-repo scripts in zsh: a loop over an unquoted `$repos` string does not word-split (use an array), and
  `source file | tail` runs in a subshell, so variables the file sets are lost (murmur built unsigned that way).
- macOS icon checks: `iconutil -c iconset` and `qlmanage -t` can hang on a built app. Read the asset catalog with
  `xcrun assetutil --info Assets.car` and render the icon with `NSWorkspace.shared.icon(forFile:)` instead.
- An app installed from a `.pkg` (murmur) is root-owned in `/Applications`; replacing it needs the user's `sudo`. Stage the
  signed build in a git-ignored folder and hand over the command.
- Plans that finish are deleted, with their links, once their lessons are in this file or in `trail`; a plan left behind goes
  stale and gets cited as current.

---

## 2026-12-14 — Standard rules, with one retuned: object shapes are `type`s

`biome.shared.jsonc` keeps one rule retune, `useConsistentTypeDefinitions: type` (Ultracite's own default is `interface`). It briefly
went to the default and came back, because the user wants types. Everything else it used to retune is gone, and the code was fixed.

- **`useConsistentTypeDefinitions` autofix and declaration merging.** `biome lint --only=style/useConsistentTypeDefinitions --write
  --unsafe` converts interfaces to types, and plain `ultracite fix` does not apply it. It would also rewrite the
  `interface Register` inside `declare module "@tanstack/react-router"`, which only works as an interface (declaration merging).
  Those keep a `biome-ignore ... declaration merging requires an interface` (in the apps, and in the generators' templates and
  their twins, which Biome does not lint). Run the fix on named files, or check `git diff` for `declare module` blocks.
- **`noBarrelFile` was already `off` in Ultracite's preset**, so the old override did nothing.
- **`useBaseline` has no allow-list.** A property goes inside `@supports (scrollbar-width: thin) { ... }`, which Biome reads;
  `::selection` and `::view-transition` are pseudo-elements it does not read inside `@supports`, so those carry a one-line
  `biome-ignore`. `ui-sans-serif` left the font stacks (the diagrams, the tokens, the image tool); `system-ui` follows it anyway.
- **The shadcn override shrank to nothing.** `noLeakedRender` (a ternary), `noShadow` (a rename), `noJsxPropsBind` (`useCallback`),
  `useExhaustiveDependencies` (drop a stable setter from the list) were fixed in the files, and the three `Label`s that are not form
  labels, the `document.cookie` write and the `useSemanticElements` case carry a `biome-ignore`. Regenerating a shadcn component
  brings those findings back; fix them again or restore the ignore.
- **Components defined inside a `describe` (`noComponentHookFactories`) move to module level.**
- **A handler in a JSX prop is a `useCallback`** (or a small per-item component for a loop), never an inline arrow:
  `noJsxPropsBind` is on for all app code.
- **Playwright's `useConsistentTestIt` override stays**, scoped to `apps/todo-ui/e2e`: Ultracite's own playwright preset leaves the
  rule out because Playwright has no `it()`, and a global `off` would also switch it off for the Vitest tests.

## 2026-12-14 — React Email 6 deprecated `@react-email/components`: import from `react-email`

npm marks `@react-email/components` deprecated ("Package no longer supported"). Since React Email 6 every component, and `render`,
is exported from the one `react-email` package; the preview server moved to `@react-email/ui`. The templates here already import
from `react-email`, so the old package was only an unused line in the root `package.json`, the pnpm catalog and the fallow ignore
list, and it kept showing up in `pnpm outdated`. It is removed. `@react-email/render` is not deprecated and stays: `libs/email`
is a small kit library, and importing `render` from `react-email` would make it depend on the whole component package. A new
template imports its primitives from `react-email`, never from `@react-email/components`.

## 2026-12-14 — A kit file that `pnpm brand` regenerates must be excluded from the sync

`libs/server-setup/src/lib/brand-favicon.g.ts` is a kit file and also the backend favicon `pnpm brand` draws from each project's own
mark. After a project ran `pnpm brand`, the sync saw it as hand-edited, and a forced sync would have put the stack's favicon back.
List it under `exclude` in the project's `stack-sync.json`. A file excluded after an earlier sync still has a lock entry; the sync
used to plan its deletion, and no longer does (`scripts/project/sync-from-stack.mjs` skips excluded paths). In a project synced before that
fix, delete the file's entry from `stack-sync.lock.json` once.

## 2026-12-14 — Web, Windows and macOS icons need `desktopTile`

`flutter_launcher_icons` draws the icon for web, Windows and macOS as given, with no background or mask, so the transparent
`light.png` shows as a bare mark. Set `"desktopTile": true` in `brand-icons.config.json` and the generator also writes
`desktop.png`, a rounded tile in `background.light` with the mark at about two thirds of the tile, and points those three
platforms at it. The proportions match the tile squadcred drew by hand (824px tile on a 1024px canvas, radius 22.4%).

## 2026-12-14 — Run `pnpm install` before the first sync, not after

The first sync of a project on an older Ultracite runs its formatter against the new shared Biome config and fails, so the lock
records unformatted text and `--check` later flags files as hand-edited. Update the catalog and install first (Ultracite 8
and Biome 2.6 from this repo's `pnpm-workspace.yaml`), then sync. If it already happened, `--force` over exactly the files
`--check` names re-records the lock; their content does not change.

## 2026-12-14 — The Flutter icon generator was an untracked symlink, so nothing could sync it

- `pnpm brand` ran `.claude/skills/flutter-brand-icons/assets/tool/generate-brand-icons.mjs`, and in this repo that folder is a
  symlink into a personal skill shelf. Git does not track what is behind a symlink, so `sync-from-stack` never delivered it:
  `pnpm brand` worked on one machine only, and a project that synced `tools/brand-assets` had no Flutter step.
- The script now lives in `tools/brand-assets/flutter/`, a copy of the agentry-labs skill's script with an origin comment. The
  skill stays self-contained (other people use it outside this stack), so it is the source: fix the script there, then copy it
  here. Biome ignores the copy: `ultracite fix` reformatted it (quotes, import order), so it stopped matching its source.
  A project that syncs the tool needs the same `!tools/brand-assets/flutter` ignore in its `biome.jsonc`.

## 2026-12-14 — A new stack file is invisible to `sync-from-stack` until git knows it

`sync-from-stack` lists files with `git ls-files`, then reads them from disk. An edited tracked file syncs with its uncommitted
content, but a new untracked file does not appear until `git add -N` (it records the file, stages nothing). The lock file records
the stack's HEAD SHA, so it can look older than the synced content while the stack is uncommitted.

## 2026-12-13 — The e2e deletes the accounts it creates

- **Every run used to leave its users, workspaces and todos in MongoDB** (a local database held 160 throwaway accounts and 300
  workspaces). `signUp` now keeps one session file per account, and `global-teardown.ts` deletes each account as itself: todos,
  then the workspaces it owns, then the account (a fresh session needs no password). Deleting an account alone leaves its
  workspaces and todos behind, because nothing in the app cascades a deletion across IAM and todo-service.
- **Changing a password ends the session that sign-up created**, so the password spec deletes its own user while it is signed
  in with the new password, and the teardown treats a dead session as already gone.
- **`/delete-user` is limited to 3 a minute per IP, which one run uses up.** `IAM_SERVICE_DELETE_USER_RATE_LIMIT` raises it for
  the server Playwright starts. A server you started by hand, or one an earlier run left running, keeps the default and
  answers 429; stop it (`nx run iam-service:serve` does not match `pkill -f 'nx serve'`) before trusting a result.

## 2026-12-13 — Ultracite 8 and Biome 2.6: take the rules, fix the code

- **The stack keeps Ultracite's rules.** The first pass switched six of them off (class sorting, Unicode regexes, named capture
  groups, `useExpect`, `useBaseline`, `noUnnecessaryConditions`) to get a clean run; that was wrong, and the code was fixed
  instead. Class sorting is a safe fix there (`pnpm fix` applies it), `useImportType` wants separate `import type` lines, and
  `useUnicodeRegex` is an unsafe fix that `pnpm fix` leaves alone: `biome lint --only=style/useUnicodeRegex --write --unsafe`
  adds the `u` flag where it compiles, and `new RegExp(...)` calls need `"u"` by hand.
- **Exceptions were narrow and named in the config** (the `useBaseline` allow-list, six rules off for the shadcn files,
  `noComponentHookFactories` for `form.spec.tsx`); the 2026-12-14 entry above removed all of them except Playwright's
  `useConsistentTestIt`.
- **Biome's type inference is weaker than `tsc`'s for some libraries.** `noUnnecessaryConditions` called TanStack Query's
  `isLoading` always falsy and `data?.` unnecessary, where `tsc` types them `boolean` and `... | undefined`. Following it would
  have crashed `activity-tab.tsx` before its first load, so those two lines carry a `biome-ignore` with the reason.
  `JSON.stringify` is typed `string` but returns `undefined` for a function or symbol, so `cache-store.ts` annotates it.
- **Biome 2.6 formats Markdown, YAML and SVG; the stack formats code only** (`formatter.includes` in `tools/biome-config/biome.shared.jsonc`). Left
  on, it rewrote about 270 files, including the `AGENTS.md` tables (it escaped `<package>` as `&lt;package&gt;`) and `pubspec.yaml`.
  SVG attributes are still sorted by an assist, so the generated SVGs stay in `files.includes`.
- **`pnpm dlx ultracite fix` in the pre-commit hook ignored the pinned version** and fetched the latest, so the hook and
  `pnpm fix` could disagree. The hook is now `pnpm exec ultracite fix`.
- **`noUndeclaredDependencies` found real gaps:** `vitest`, `vite` and `mongodb-memory-server` were used by packages that did
  not list them. They are now devDependencies (`catalog:`) of those packages.
- **Four `biome-ignore assist/source/useSortedKeys` comments on `schema.index(...)` were dead** under 2.6 and are gone, as are
  the ignores for `apps/docs/.source`, `.claude/helpers` and `apps/*/android`.

## 2026-12-13 — The e2e now runs todo-service and Redis

- **The suite did not start `todo-service` or Redis, so a rate-limiter key outside the Redis ACL went unnoticed.** The limiter
  used `todo-service-rate-limit:`, the ACL allows `todo-service:*`, and creating a todo returned 500 (`NOPERM`) against the local
  Redis. The namespaces are now `todo-service:cache` and `todo-service:rate-limit`, and `e2e/todos.spec.ts` covers the list.
- **A workspace and a todo are each limited to 30 creations per minute per IP, and the windows survive restarts.** The first
  version of `todos.spec.ts` made a workspace per test and failed 8 to 12 of 24 runs under `--repeat-each`, always in
  `createWorkspace` (the dialog stayed open). One flow per workspace, in `test.step`s, fixed it.

## 2026-12-13 — Updating every dependency: what was held back

`pnpm update -r --latest`, then `pnpm verify` and the tests, found these. `.github/dependabot.yml` ignores the held versions,
so remove its entry when a hold is lifted. The `ultracite` 8 and Biome 2.6 hold is lifted; see the entry above.

- **`typescript` stays at `~6.0.3`.** 7.x is the native port and has no `readConfigFile`, so Nx's project graph fails.
- **`mongodb` is pinned to the version `mongoose` depends on (7.9.1).** A newer catalog copy gives two `MongoClient` types.
  `bson` stays on 7 with it: `mongodb` 7 depends on `bson` 7.
- **`@tanstack/react-table` is on 9.x.** `DataTable` declares its feature set once (`features`) and exports a `ColumnDef<T>`
  that fills it in, so the apps still write `ColumnDef<Row>`. Row types must be objects or arrays (`RowData`).
- **`@tanstack/start-static-server-functions` is on 1.167.45 with a new patch** (it still ignores the Vite base). Re-check on
  each upgrade.
- **oRPC 1.17 wraps a malformed-JSON `SyntaxError` in a `BAD_REQUEST` `ORPCError`.** `libs/server-setup` matches both forms,
  or the public error code silently changes from `SYNTAX_ERROR`.
- **A Playwright upgrade needs `pnpm nx run brand-assets:install-browser`**, or `pnpm brand` fails drawing the share card.

## 2026-12-13 — opentype.js `getPath` fails on Inter

- **`font.getPath(text)` throws "substitutionType : 62 lookupType: 6 ... is not yet supported"** for Inter's contextual
  substitutions. `tools/brand-assets/lib/brand/lockup.ts` lays the name out glyph by glyph with `charToGlyph` and
  `getKerningValue` instead, which skips those lookups and is fine for a short wordmark.
- **`mark.svg` must be a square.** The generator stops when its `viewBox` is not, because every consumer adds its own
  margin and a padded mark would be padded twice.

## 2026-12-11 — Flutter analysis: exclude only swagger_parser's output

- **`lib/data/api/**` hid hand-written code in synced projects.** DeskMate keeps its WebSocket client
  (`lib/data/api/phone_client.dart`) in that folder, and the shared `analysis_options.yaml` stopped analysing it. The
  exclude is now `lib/data/api/*/**` and `lib/data/api/export.dart`: swagger_parser writes a folder per spec (or
  `clients/` and `models/` for one spec) plus `export.dart`, so files directly in `lib/data/api` stay analysed. Removing
  the exclude shows 247 issues in todo-mobile's generated clients, so the narrow globs still cover all of them.

## 2026-12-08 — mcp-server: an MCP server generated from a contract

- **`mcp-server` writes a stdio MCP server under `tools/<name>`.** It has one tool per contract procedure that has a
  `meta.intent`, and each tool calls the service's `/rpc` endpoint with a personal access token.
- **The tool list is filtered by `<PREFIX>_TOKEN_SCOPE`, but the filter only shapes the list.** It defaults to `read`, and a
  procedure is listed when the project's `isIntentAllowedForAccessToken` allows its intent for that scope. The API checks
  the token's real scope on every call, so that check is the guard, not the list.
- **Tool arguments are unwrapped from `detailed` input.** A `{ body }` or `{ query }` input becomes the object itself. Other
  keys (`params`, `headers`, or both `body` and `query`) get no tool and a warning on stderr.
- **A project edits three lists the generator leaves empty.** `EXCLUDED_TOOLS` and `HAND_WRITTEN_TOOLS` in
  `src/tools/index.ts` (with `createHandWrittenTools`), and `SECRET_FIELD_PATHS` in `src/redact.ts`, whose values are
  replaced by `[redacted]` in every result.
- **The stack has no access-token policy module.** The project supplies `accessPolicyImport` (exports
  `isIntentAllowedForAccessToken`) and `tokenPrefixImport` (exports `ACCESS_TOKEN_PREFIX`); the generator imports them and
  does not write them.
- **Follow-up: the `specs.ts` helper is copied into every contracts package.** SquadCred's packages each have a small
  `specs.ts` that composes `withBearerAuthSpec`, `withMutationResultSpec` and `withResponseSchemaSpec`. It belongs in
  `libs/contract-kit`.
- **Follow-up: the `api-endpoints` skill describes the old route style.** It still shows explicit `.route({ path })`
  contracts. SquadCred moved to path-less RPC-style routes: `inputStructure: "detailed"`, `{ body }` or `{ query }` input,
  GET only for read-only intents, and one `mainServiceContract` aggregate. Update the skill and the `contract` generator to
  match.

## 2026-12-05 — CI: what bit us while building it

- **A reusable workflow must sit at the top of `.github/workflows/`.** GitHub loads no subfolders, so a reusable workflow
  is named `_*.yml` and common steps go in a composite action under `.github/actions/`.
- **The e2e dev server needs generated messages.** `apps/todo-ui/src/paraglide` is not in git. `nx dev` does not create it,
  so a fresh checkout fails with "Failed to load url ./paraglide/server.js" until `nx run todo-ui:generate-i18n` has run.
- **`pnpm/setup` saves the store from every job that uses it.** The key ends in the run and job number, so five jobs wrote
  five copies of a 410 MB store. Only one job per workflow passes `save-store`. Likewise the Nx cache key carries the job
  name, or the first job to save would win and the others' results would be lost.
- **`test-ci` needs Nx Cloud.** The `@nx/vitest` plugin's `test-ci` target is atomized (one task per spec file) and Nx
  refuses to run it without Nx Cloud, so CI runs the plain `test` target (`vitest run`).
- **`nx affected -t test` also picks the Flutter app.** `todo-mobile` has a `test` target that needs the Flutter SDK, so
  the test job excludes `tag:platform:flutter` and the path-filtered Flutter job runs it.
- **Quotes inside `${VAR:?message}` break a bash array.** An apostrophe in the message inside `cloud-run.config.sh` paired
  with the next entry's quote and silently dropped an environment variable. Keep those messages free of quotes.
- **A CSP violation is reported even when the code catches the error.** Zod probes `Function("")` and compiles with
  `new Function`; both show up as `script-src blocked eval`. Zod reads `globalThis.__zod_globalConfig` when it creates a
  schema, which happens while the bundle's shared chunks load, before any app module runs. Only an inline script before the
  modules can set `jitless` in time.
- **An `aria-label` that does not contain the visible text fails axe.** `label-content-name-mismatch` flagged the sidebar's
  workspace and profile buttons. The fix was to drop the label; Playwright's `getByRole` name match is a substring, so a
  workspace named "E2E activity" then also matched `{ name: "Activity" }` until the spec asked for `exact: true`.
- **The dev server cannot test a CSP.** Vite's error page injects unnonced styles and uses `eval`, so the dev server sends no
  policy and the CSP spec runs against the production build (see `apps/todo-ui/README.md`).
- **`pnpm audit` is red on a fresh checkout.** Transitive advisories exist today (for example `next` through `evlog`), so the
  security workflow reports them as a warning until they are fixed.

## 2026-12-02 — Flutter login in todo-mobile: secure storage, Dio in widget tests, local HTTP

- **A gitignored file listed as a Flutter asset breaks every clone without it.** With `- .env` under `assets:`, a
  missing file fails `flutter test` and every build with "No file or variants found for asset: .env". Listing the folder
  (`- env/`) tolerates a missing file and still bundles dotfiles in it, so todo-mobile keeps `env/.env` there and loads it
  with `dotenv.load(isOptional: true)`. mqtizer lists `.env` itself, so its clones must create it before anything runs.

- **An iOS simulator build made with `--no-codesign` cannot use the Keychain.** `flutter_secure_storage` throws
  `PlatformException(-34018, A required entitlement is not present)`, and the app sat on its splash screen until
  `AuthController.restore()` learned to catch storage errors. Build the simulator app without `--no-codesign` (or use
  `pnpm nx run todo-mobile:run`), which signs it for the simulator.
- **Dio calls hang inside `testWidgets`.** Dio awaits real timers and streams, which the widget tester's fake clock never
  runs, so `await auth.restore()` or `pumpAndSettle()` after a tap waits forever. Wrap the call in `tester.runAsync`, as
  `settle()` in `apps/todo-mobile/test/support/test_app.dart` does.
- **Local HTTP needed no iOS change, and a debug-only change on Android.** The iOS simulator reached
  `http://localhost:33001` with the default App Transport Security settings. Android blocks cleartext by default, so
  `android/app/src/debug/AndroidManifest.xml` sets `usesCleartextTraffic` for debug builds only, and the main manifest
  now asks for `INTERNET`, which release builds need to call the services at all.
- **A long manual session can lose its services when the Nx daemon restarts.** During this work iam-service's
  `pnpm nx run iam-service:serve` logged "Failed to reconnect to daemon after multiple attempts" and exited; around the
  same time todo-service's serve stopped answering at about 100% CPU (the same cause is likely, not proven). Restarting
  them with `NX_DAEMON=false pnpm nx run <service>:serve` kept them up. A stale run also blocks a new one with "Waiting
  for <service>:serve in another nx process"; kill it first.
- **A new account has no workspace.** Sign-up creates none and the mobile app is read-only, so to see todos on the phone
  create a workspace and todos first, in todo-ui or with the APIs.

## 2026-12-01 — Quote a docs frontmatter value that contains a colon

- **`title: Stack: tooling` breaks the docs site, and `docs-lint` still passes.** Fumadocs parses frontmatter as YAML, and
  an unquoted `: ` inside a value is a nested mapping, so every page of the dev server answers 500 with a
  `YAMLParseError`. `scripts/checks/docs-lint.mjs` reads frontmatter with a line regex, not a YAML parser, so it does not catch
  it. Write `title: "Stack: tooling"`.

## 2026-12-01 — Renaming the project: rewrite `pnpm-lock.yaml` too

- **A renamed scope with the old lockfile makes pnpm re-resolve, and it picks older versions.** The install after
  `scripts/project/init-project.mjs` renamed the scope took zod 4.5.4 instead of the locked 4.6.7, and `tsc` on the web app ran
  out of memory (4 GB heap). With the lockfile rewritten the versions match and the typecheck passes. The script now rewrites the lockfile with the same rules and installs with
  `--frozen-lockfile`, so the versions stay exactly as locked.
- **Removing the docs site makes pnpm re-resolve, and a hand-pruned lockfile does not fix it.** With the docs site's
  dependencies gone the lockfile is out of sync, and pnpm re-resolves (zod moved from 4.6.7 to 4.5.4). Cutting the docs
  importer out of `pnpm-lock.yaml` fails `ERR_PNPM_INCONSISTENT_PATCH_HASH`, because other entries record the patched
  `@tanstack/start-static-server-functions` hash. The script deletes that patch file and its `patchedDependencies`
  line (an unused patch is also an install error) and accepts the re-resolve, with a warning in its report.
- **A fresh `tiged` download has no `.git`.** The script lists files with `git ls-files` when a repo exists and walks the
  folder otherwise, and runs `git init` before the first install so the lefthook hook installs.

## 2026-11-30 — Static docs site on TanStack Start and GitHub Pages

- **The site is served at the root of its own domain.** `vite.config.mts` has `base: "/"`, the custom domain is set in the repository's Pages settings, and DNS is one `CNAME gentlemans-stack` record to `ersanyamarya.github.io`. Keep that record "DNS only" (not proxied) in Cloudflare until GitHub issues the certificate, then set SSL to Full (strict) if you proxy it. The helper scripts (`serve-static.mjs`, `check-built-links.mjs`) take `/` as the base.
- **Nitro's static preset breaks the Start build** (the SSR input is an html file), so `apps/docs` has no nitro. It uses Start's own prerender with `crawlLinks`, and the output is `apps/docs/dist/client`.
- **`"type": "module"` is required in `apps/docs/package.json`.** Without it the SSR bundle is `server.mjs` while the prerender's preview server imports `server.js`, and every prerendered page fails with an unexplained 500. The real error shows only under `vite preview`.
- **`@tanstack/start-static-server-functions` ignores the Vite base** when it fetches its cache files (checked up to 1.167.44), so client navigation breaks under any non-root base (the patch is harmless at `/`). `patches/@tanstack__start-static-server-functions@1.167.33.patch` prefixes `import.meta.env.BASE_URL`. The package is pinned to 1.167.33, the last release whose peer accepts react-start ^1.168. Re-check the patch on every upgrade.
- **Pages needs a 404 the SPA shell can serve.** A prerendered page that returns 404 fails the build, so `404.html` is the prerendered SPA shell and the root `notFoundComponent` shows the message. React logs hydration error #418 once on that page, which still renders. Turning on `spa` also makes the dev server render pages in the browser.
- **Prerender dedupes by path string.** The SPA shell takes `/`, so the real home page is requested as `/?home` (listed in `pages` in `vite.config.mts`); without it a site served at the domain root has no `index.html`.
- **Fumadocs collections.** `files` replaces the default glob and `dir` may point outside the app. The record form of `loader({ source: { a, b } })` does not set `page.data.type`, so the two collections are told apart by virtual path. `defineDocs` needs an explicit `DocsCollection<...>` type to avoid TS2883 under composite. In a route, `loader` must come before `head`, or `loaderData` types as `never`.
- **Nx already infers a `serve-static` target,** so the custom one is `serve-pages`. A `package.json` target with only `options.command` becomes `nx:noop`, and a second `nx dev docs` only waits for the first.
- **pnpm adds `minimumReleaseAgeExclude` entries** for packages newer than the release-age policy, here `fumadocs-core` and `fumadocs-ui`. Review them before committing.

## 2026-11-30 — OpenTelemetry and audit: where spans, logs and rows silently go missing or double up

**Node side**
- **`@orpc/otel` records nothing unless re-enabled after the SDK starts.** It loads as ESM with its own copy of
  `@opentelemetry/api`, so the tracer it takes in its constructor stays a no-op. `startObservability` calls `orpc.enable()`
  again after `startNodeSdk`. Its version must equal `@orpc/server` exactly (`pnpm-workspace.yaml` pins it): a caret range gave
  two `@orpc/shared` copies and the config never arrived.
- **A second esbuild entry loads the SDK first.** `additionalEntryPoints` writes `dist/instrument.js` beside `main.js`; `serve`
  passes `runtimeArgs: ["--require", "./{projectRoot}/dist/instrument.js"]` and the Dockerfile runs `node --require ./instrument.js
  main.js`. Importing it first in `main.ts` also works but depends on import order surviving edits.
- **No mongoose instrumentation:** Better Auth uses the raw driver, and mongoose spans only duplicate the driver spans as siblings.
  `instrumentation-http` already records `http.server.request.duration`, so only `auth.failures` and `workspace.invites.accepted` are ours.
- **`open.router(...)` re-applies the `open` chain** to guarded procedures, which ran authenticate, audit and the span twice
  (two audit rows, two spans). iam-service uses `implementers.router`, which applies no middleware; the audit middleware is idempotent as a guard.
- **Logs and traces only join in Grafana when `service.name` matches.** evlog names a log after the package;
  `runInstrumentation` sets `OTEL_SERVICE_NAME` and the log plugin passes it on.
- **Grafana LGTM's data must be a named volume on macOS.** With a bind mount Loki answered every OTLP log write with 503 while
  traces and metrics worked. Grafana is on 9300 (3xxx is the services, 4300 another project).
- **Contrib 0.166 has no rate limiter** (only `memory_limiter`), so a per-IP limit on the public OTLP/HTTP port belongs on a
  reverse proxy (`LOCAL_INFRA/README.md`). The Collector's `transform/redact` strips query strings again.

**Browser side**
- **No `sdk-trace-web` 3.x** (latest 2.12 peers `api <1.10`): use `TracerProvider` and `StackContextManager` from
  `@opentelemetry/sdk-trace` 3.1 (`libs/observability/src/web.ts`). The classic fetch and document-load instrumentations are
  deprecated; use `@opentelemetry/browser-instrumentation/experimental/*` (0.x, expect breaking changes).
- **Query strings and tokens end up in `url.full`** of every fetch, document-load and resource span. Rewrite them once in a span
  processor's `onEnding` (the only hook with a writable span); attributes cannot be deleted, only overwritten.
- **An unanchored `propagateTraceHeaderCorsUrls` pattern matches `https://api.example.com.evil.test`:** use anchored regexes.
  Playwright's `request.postDataBuffer()` shows what the browser really exported to the Collector.
- **Spans of the last ~2 s of a run are orphans** (the page closes or the server is killed before the parent span ends); everything else is complete in Tempo.

**Audit**
- **oRPC's `.meta()` merge drops method bivariance,** so the `audit` extractors are typed `any` (`AuditProcedureMeta`).
- **The audit middleware must run before the intent guard:** a refusal throws before any later middleware runs, so only an earlier one records a denied attempt.
- **`evlog/audit` is not a subpath** (it is in the root `evlog` export), and `evlog/better-auth` has no lifecycle hooks, so account events use Better Auth's `hooks.after` (`account-audit.ts`).

---

## 2026-11-29 — Zod 4 `.meta()` in the form builder

Pinned by `ui-libs/design-system/src/form/zod-meta-facts.spec.ts` (Zod 4.5.4):

- `.meta(x)` returns a new schema; the original keeps its meta. It copies Zod's `description` to the clone but not `id`,
  and spreading a meta that holds an `id` back into `.meta()` does not throw.
- `.meta(x).optional()`, `.default()` and `.nullable()` leave the outer schema without meta (it stays on the inner one);
  `.meta(x).min(n)` keeps it. So `ui.*` goes outermost and the walker (`describe-schema.ts`) merges meta from every layer.
- Our meta key for help text is `hint`, not `description`: Zod types `description` as a string, so a locale function there
  does not compile (and would break `z.toJSONSchema`).
- Specs are excluded from `tsc` (`tsconfig.lib.json`), so a `// @ts-expect-error` in a spec is only proven by a manual
  `tsc` over `src/form/**` with a temporary tsconfig that drops the exclude.
- A `SelectField` with 7 options is a searchable combobox, and while its popover is open Radix hides the other
  comboboxes: a spec cannot open a second popover after picking in the first without it being closed again.

## 2026-11-29 — Form system: decisions the code does not show

The forms plans were deleted once finished (git history has them); what is not obvious from the code:

- `showErrors` modes also show an error after a submit attempt: TanStack sets `isTouched` on submit but never `isBlurred`,
  so a strict blur rule would hide every error on an untouched form.
- `ArrayField` drag uses native HTML5 drag and drop on a grip button (no library); it has no touch drag, so the arrow
  buttons stay the touch and keyboard path.
- `form.Form` and the login form post (`method="post"`): a submit before hydration must never put a password in the URL.
- A `withFieldGroup` component (`NewPasswordFields`) needs `Bound` exported from `design-system/form`, or tsc reports
  TS2883 (a type that "cannot be named").
- todo-ui must mount `<Toaster />` in `__root.tsx`; without it every `toast.*` call is silent.

## 2026-11-29 — fallow false positives are fixed in `.fallowrc.json`, not by deleting

`fallow dead-code` lists scripts run by `node`, hooks or Nx targets as unused files, and the root `package.json`
dependency mirrors that CLAUDE.md requires as unused dev dependencies. They are covered by `entry`,
`ignoreDependencies` and, for generated shadcn files (`ignoreExports`, one file at a time), not by removing anything. A
mirror is removable only when no workspace `package.json`, import or generator under `tools/nx-plugin` uses it.

## 2026-11-29 — Playwright e2e quirks

- IAM's sign-up and sign-in limits are stored in Mongo, so a restart does not reset them. A todo-ui e2e run uses 2 of
  each and `retries` stays at 0; back-to-back runs within a minute get HTTP 429.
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

## 2026-11-29 — `shadcn add` output needs fixing up

- The registry's `field`, `textarea` and `sidebar` items import `cn` from the npm package `cn`, which is unrelated to
  shadcn's helper, and the CLI adds `"cn"` to `ui-libs/design-system/package.json`. Point those imports at
  `../../lib/utils`, delete the dependency and run `pnpm install`.
- Generated files often fail our Biome rules (`useSemanticElements`, `noDoubleEquals`, `noLeakedRender`,
  `noArrayIndexKey`), so run `pnpm exec biome check` on them.
- To decline the overwrite prompts (`sidebar` wants `button`, `sheet` and `separator`), pipe `yes n |` into
  `pnpm dlx shadcn@latest add ...`; `-y` overwrites.
- `sonner.tsx` imports `useTheme` from `next-themes`, and `sidebar` appends hard-coded `--sidebar-*` colours to
  `globals.css`: point the first at the design system's own `useTheme` and alias the second to existing tokens, or
  `design-tokens:generate-check` fails.

## 2026-11-28 — Todos moved into workspaces

- Todos created before workspaces no longer parse and there is no migration: delete them by hand
  (`db.todos.deleteMany({ workspaceId: { $exists: false } })`).
- The todo cache tag stays `todo`: a contract's `meta` is static, so it cannot carry a workspace id. A write therefore
  over-invalidates other workspaces' lists.

## 2026-11-28 — Workspace guard typing and in-process sign-up cookies

- `auth.api.signUpEmail({ returnHeaders: true })` sends each of `session_token` and `session_data` twice, and only the last
  token is a real session row. Joining every `Set-Cookie` into one `cookie` header works while the cookie cache is on and
  fails once `disableCookieCache` is set.
- `createRequireIntent` returns `{ ...context, membership }`. A service whose `RequestContext` has `principal?` optional must
  instantiate it with `RequestContext & { principal: Principal<...> }`, or oRPC rejects `.use()` after the session
  middleware.

## 2026-11-28 — IAM and Better Auth gotchas

Checked against better-auth 1.7.28.

- **The rate limiter keys on a spoofable header.** By default it uses the first `x-forwarded-for` entry, which any client
  can set. Requests with no or a multi-hop header all share one `no-trusted-ip` bucket per path, so five bad sign-ins from
  anyone lock everyone out. A server-to-server `get-session` call puts every user in one bucket, so iam-service limits it per
  session (`session-check-limit.ts`), and `IAM_SERVICE_TRUSTED_PROXIES` makes a multi-hop header readable.
  Behind your own hosting, count hops from the right and check the real hop count before treating per-IP limits as hard.
- **`get-session` answers from the signed cookie for `IAM_SERVICE_SESSION_COOKIE_CACHE_SECONDS`** (300), so a ban or revoke
  reached services late. `createIamSessionAuthProvider` sends `disableCookieCache=true`; browsers' own calls still use the cache.
- **`rateLimit.customStorage` needs an atomic `consume`**; separate get/set are rejected, so `libs/rate-limit` cannot be
  plugged in as is. Better Auth's limiter covers `/api/auth/*` only.

## 2026-11-28 — TanStack Start and Radix testing gotchas

- **Testing routes:** `router.flatRoutes` is undefined at runtime, use `router.routesByPath`. The design system's `@/` alias
  must be set in `vitest.config.mts` as well as `vite.config.mts`.
- **Radix in jsdom:** a `DropdownMenu` opens with `fireEvent.keyDown(trigger, { key: "Enter" })`; jsdom has no
  `PointerEvent`, so a pointer click does not.
- A query keyed on its arguments (the admin users table) needs `placeholderData: keepPreviousData`, or the table unmounts
  on every sort and page change.

## 2026-10-27 — Device frames: Duo captures and syncing new assets

A Duo simulator has two displays, so `capture duo` and `capture duo-closed` both run on it: unfold or fold it first.
`scripts/project/sync-from-stack.mjs` copies git-tracked files only: `git add -N` new assets before syncing.

## 2026-10-19 — Tilted store cards are not byte-stable

Store cards with a tilted device (`variant` `left` or `right`) differ between runs by at most 16 per channel on the device edge: Chromium rasterizes the rotated, layer-promoted device and its blurred shadow differently on some launches. Compare them with a small pixel tolerance, not `cmp`; centre cards are byte-identical. Awaiting `img.decode()` and `--disable-gpu --force-color-profile=srgb` were tried and reverted (the flags changed every card).

## 2026-10-19 — Shared Biome config pitfalls

- A `biome.shared.jsonc` that itself extended the ultracite presets silently dropped them (217 instead of 347 rules);
  `biome rage --linter` is the quick check.
- Biome 2.5 ignores `.editorconfig` by default, so it only guides editors.
- Format generated config with the repo's own formatter (`pnpm exec biome format --write <file>`); a generated `.mcp.json` with tabs failed `pnpm run check` in repos that format JSON with spaces.

## 2026-10-19 — Docs lint skips `node ../` commands

`scripts/checks/docs-lint.mjs` skips `node` paths starting with `../` because they resolve from a `cd` earlier in the same
block, which a static check cannot follow.

## 2026-10-19 — Error handling decisions

- **Every internal failure is `INTERNAL_SERVICE_ERROR` with `data: {}`**: public codes that echoed driver messages leaked
  index names and duplicated values. There is no `CONFIGURATION_ERROR`: `libs/configuration` fails at startup with a plain
  `Error`, and a request-time misconfiguration (a procedure with no RBAC intent) is
  `new AppError("INTERNAL_SERVICE_ERROR", {}, { cause: "missing_rbac_intent" })`.
- A malformed JSON body never reached `handleError` because oRPC decodes the body before `clientInterceptors` run, hence
  the request-level interceptor in `libs/server-setup`. A non-JSON multipart body still gets oRPC's `BAD_REQUEST`; the
  stack is JSON-only.

## 2026-10-19 — Platforms layer and Firebase auth

- **fallow ignores unzoned files.** A `platforms` zone alone would not stop `libs/cache`, `libs/rate-limit` or `libs/test-support` importing a platform unnoticed, so they sit in a `standalone-libs` zone (`.fallowrc.json`). The gate is `fallow architecture --boundaries`; plain `fallow check` exits 1 on unrelated findings, so it can't serve as one.
- **`platforms/*/*` matches `platforms/gcp/cloud-run`**, which holds only shell scripts. It has a `package.json` so they publish as bins;
  a script-only folder with none needs a `!` pattern in `pnpm-workspace.yaml` and an entry in `ignorePatterns` in `.fallowrc.json`.
- **A new workspace package needs a root `tsconfig.json` reference**, or every `pnpm nx` run refuses with "workspace is out of sync". Run `pnpm nx sync`; `pnpm nx sync:check` is the read-only diagnosis.
- **The nested skill `platforms/gcp/.claude/skills/firebase-auth-tests`** loads once Claude works on files under that directory, so products without GCP never see it.

## 2026-10-19 — Cloud Run scripts

- `--dry-run` prints mutating `gcloud` calls and the docker build to stderr, because several calls end in `>/dev/null`;
  stdin values are never printed.
- macOS bash 3.2 errors on an empty array expanded under `set -u`, hence `${SECRET_NAMES[@]+"${SECRET_NAMES[@]}"}`.

## 2026-10-18 — Agent tooling env and context cost

- Secrets that MCP config expands (`${CONTEXT7_API_KEY}`) must be exported from `~/.zshenv`, not `~/.zshrc`: the desktop app and its tool shells start non-interactive zsh, which skips `~/.zshrc`, and context7 then connected keylessly with only `claude mcp list` warning. `zsh -c` vs `zsh -ic` shows the difference.
- Every user-scoped MCP server costs context in every repo (its instructions block and tool-name list arrive at session start); only project scope avoids that. Skills cost a listing line each against a budget (1% of the context window), past which the least-used skills lose their descriptions.

## 2026-10-13 — Mobile skeleton and email tokens

- **Generated Dart is not formatted by the generator** (`formatFiles` handles ts/json/md only), so `mobile-app` templates with no placeholders are copies of the formatted files in `apps/todo-mobile`; diff a rendered app against it to catch drift.
- **Keep app names out of `Logger('...')` strings:** `mobile-app-rename` rewrites imports, package names and titles, not logger names.
- **Email tokens keep the alpha hex** of the dark `border`/`input` tokens (`#RRGGBBAA`); older Outlook may not render it.

## 2026-10-13 — Patterns carried back from the first product built on this stack

- **Rate-limit rules:** procedure meta is a list of rules because one limit per dimension is the only way to say "10 per
  IP and 3 per email". Abuse-sensitive public endpoints such as "email me a link" fail closed.
- **Client IP:** a header set by your own frontend is only trustworthy with a shared secret compared with
  `timingSafeEqual` over SHA-256 digests.
- **Emailed token links:** store only the SHA-256 of the token. Mail scanners prefetch links, so the GET that opens a link must never be the destructive step: show a preview, and only a button that POSTs acts. Put the token in the request body, not the URL, to keep it out of access logs. Endpoints that take an email answer the same way and with the same timing whether or not the account exists, and send the email after responding.
- **`tsconfig` `lib` replaces, it doesn't extend:** `lib: ["dom"]` drops the base `es2022` and hides `Array.prototype.at`, which Biome's `useAtIndex` then asks for. Use `["dom", "es2022"]`.
- **Run `pnpm fix` and `nx sync` on a clean or backed-up tree:** in a product repo, running them coincided with every unstaged edit to tracked files vanishing (cause not found); it was recovered from a dangling stash commit (`git fsck --no-reflog --lost-found`). Take `git diff HEAD > file` first when the tree is dirty.
- **Release builds bake in Flutter's `.env`:** an app that lists `.env` as an asset ships whatever `API_BASE_URL` it holds, so a LAN address yields a build that succeeds and is useless.

## 2026-10-02 — Mobile app generator

- `flutter create .` into a directory that already has `pubspec.yaml` and `lib/main.dart` keeps them and only adds the platform folders, so the `mobile-app` generator writes its files first and runs `flutter create` in the post-generation callback (which also deletes the stray `<name>.iml`).
- `design-tokens:generate` discovers Flutter apps by `apps/*/pubspec.yaml`, so a new app needs no registration.
- `mobile-app-rename` rewrites only known contexts (`package:x/`, `apps/x`, `nx run x:`, bundle id strings), never a bare name, because short names like `app` also appear inside file names.
- A `Card` inside `Padding` as a `Scaffold` body stretches to full screen height (tight constraints); widget tests missed it and the simulator showed it. Use a `ListView` body.

## 2026-09-25 — Profile Biome rules before blaming monorepo file discovery

`biome lint --profile-rules` showed `suspicious/noUnnecessaryConditions` consuming 27 s of CPU in a few configuration
files (pathological type inference) while every other rule stayed under 41 ms. A narrow override in `biome.jsonc`
disables it only there.

## 2026-09-15 — Mongo authentication and operation databases must stay aligned

Mongoose's `dbName` option overrides the URI path for database operations, but credentials still authenticate against
the URI's authentication database, so a user can connect and then fail every query. Grant the user on the exact database
the service operates on.

## 2026-09-15 — Vitest project discovery must target first-party configs

A recursive `**/vitest.config.*` project glob reaches declaration files under `node_modules`, and including both `vite.config.*` and `vitest.config.*` registers a package twice. Scope the root project glob to package directories and dedicated Vitest configs.

## 2026-09-14 — Connector and Redis quirks

Under NodeNext, relative test imports need `.js`, and ioredis v6 exposes its constructable client as the named `Redis`
export.

## 2026-09-09 — A missing generator spec hides coverage and confuses fallow

A generator is reachable only through `generators.json`'s dynamic lookup, so fallow flags one with no spec as dead code;
a spec that imports it makes it traceable and covers its output. Writing the `domain` generator's spec also exposed a
template that made new domains depend on packages the generated code never imports.

## 2026-09-09 — Deploy dependencies and pnpm linking

- A `deployable-service` esbuild bundle inlines every workspace lib it composes, but the Docker prune step reads only the service's own `package.json`. A package used only by a composed lib (`jose` via `libs/auth`) can be missing from the service's `dependencies`, and the gap surfaces only when the pruned image runs (`MODULE_NOT_FOUND`). `scripts/docker/sync-bundle-dependencies.mjs --check` scans the compiled bundle for retained `require()` calls; the generated `sync-deploy-deps` target runs it (`pnpm nx run <service>:sync-deploy-deps`).
- pnpm's strict linking already fails `typecheck`/build for a lib that imports an undeclared package, so no extra tooling is needed for that case.
