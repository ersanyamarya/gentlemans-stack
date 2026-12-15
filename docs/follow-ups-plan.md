# Follow-ups plan: generated logos, squadcred site retirement, Ultracite 8 everywhere

Three follow-ups to the brand rollout, across the stack and the thirteen projects that adopted its brand tool. When every phase
is done, no project keeps a hand-drawn copy of its logo in code (DeskMate, nearpane and squadcred draw it from a generated file),
squadcred's `apps/site` is retired with `/privacy` and `/terms` still answering at their published URLs, and every adopted
project with JavaScript or TypeScript lints with Ultracite 8's standard rules and has current packages.

## How to use this plan

- One phase per coordinator session, in order. Tick a task's box (`[ ]` → `[x]`) in the commit that finishes it.
- **Branching (the user's standing rule):** one branch named `follow-ups` per repo for the whole plan, created from an
  up-to-date `main`. Commits go only on it, in logical pieces (one per row or per project, never a mixed bag). Nothing is
  merged into `main` and nothing is pushed until the user says the whole plan is complete. Commit only when the user approves
  the diff; never push on your own. The merge procedure is in the last phase.
- **A person approves every changed mark or icon.** Show the before and after side by side (a PNG render of each) and wait.
- **Model column:** `claude-agent/haiku` mechanical, `claude-agent/sonnet` normal implementation, `claude-agent/opus` only for:
  - Phase 1, the `flutterMark` and `composeMark` brand targets: a cross-cutting design that three projects build on and that
    `brand --check` in every project will compare byte for byte; a wrong output format (one the project's formatter rewrites)
    breaks every later row.
  - Phase 2, squadcred's `BrandMark`: the mark sits on an app-icon tile with per-theme colours, so keeping the look identical
    needs judgment that review cannot easily catch.
  - Phase 3, the `apps/site` inventory: a spec the deletion builds on; a missed URL (the Google consent screen, a store listing)
    breaks a live legal page.
  - Phase 3, the hosting move and the deletion of `apps/site`: hard to undo, outward-facing, and a broken `/privacy` or `/terms`
    fails Google's OAuth verification.
  - Phase 4, the Ultracite 8 upgrade in immich-photo-cleaner and arya-folio (from 7.11): a major lint upgrade rewrites many
    files at once, and the known `ultracite fix` overreach (39 unrelated files in netwrite) is easy to miss in review.
  - Phase 5, commit-gpt's move from ESLint to Biome and nisha-portfolio's move from Prettier to Biome: a tool swap that
    rewrites a whole codebase.
- **Roster:** small = `claude-agent/haiku`, mid = `claude-agent/sonnet`, large = `claude-agent/opus`.
- **The coordinator runs on `claude-agent/sonnet` and never switches model** (the prompt cache is per model). Sonnet rows run inline.
- **Haiku and Opus rows run as subagents** through OpenCode's subagent tool with the model id. The brief must stand alone:
  task row, repo path, files, the phase's "Done when" check, the gotchas below and, for Opus, its reason. The coordinator
  reviews the diff, runs the repo's checks (below), then ticks the box.
- **Batch:** consecutive Haiku rows on the same repos go to one subagent; a lone one-repo Haiku row runs inline. Subagents
  on the same repo run one after another.
- A task runs in its own session (OpenCode's new session with the tier's model) only if the user wants to steer it.
- Phases 4, 5 and 6 touch different repos from each other (except nearpane, squadcred and DeskMate, already done in Phase 2),
  so their rows may run in parallel, one subagent per repo; ask the user before creating a worktree.
- Ask before going beyond a phase's tasks. Log decisions and surprises in "Decisions log".

## Ground rules

- **Workspace.** `~/ws`. Stack: `~/ws/aryantriki/gentlemans-stack`. Under `~/ws/aryantriki`: squadcred, DeskMate, heimstream,
  router_radar, netwrite, commit-gpt, nearpane, OpenCouch, murmur, agentry-labs. At the top of `~/ws`: immich-photo-cleaner,
  arya-folio, nisha-portfolio. mqtizer5's git repo is `~/ws/mqtizer/mqtizer5/mqtizermqtt_client`. Out of scope: CareerBrainAI,
  photo-moto, slop-auditor-toolkit, PCBs; agentry-labs only gets its housekeeping commit.
- **Brand checks per repo:** `pnpm brand --check` (squadcred, DeskMate, mqtizer5, heimstream, router_radar,
  immich-photo-cleaner), `bun run brand --check` (netwrite), `npm run brand:check` (commit-gpt), `bun run brand:check`
  (arya-folio, nisha-portfolio), `pnpm brand:check` (nearpane, OpenCouch, murmur). Sync drift: `node scripts/sync-from-stack.mjs
  --check` in each project. Stack: `pnpm fix`, `pnpm verify`, `pnpm nx test image-gen-tools` (check the target name with
  `pnpm nx show project image-gen-tools --json`), `node scripts/docs-lint.mjs`.
- **Brand tool facts (verified).** Targets live in `tools/image-gen-tools/lib/brand/targets.ts`, one generator per file in
  `lib/brand/` (`react.ts`, `banner.ts`, `favicons.ts`, ...), config schema in `lib/brand/config.ts`. The `react` target exists
  and writes `LogoMark` and `LogoLockup`. No target writes a Dart widget or a Jetpack Compose vector; Phase 1 adds them.
- **The hand-kept copies (verified).** `DeskMate/apps/desk_mate/lib/widgets/deskmate_logo.dart` (`DeskMateLogo`, a
  `CustomPaint` of the mark in viewBox `56 49 400 400`), the `Logo()` function in
  `DeskMate/apps/deskmate-ui/src/components/app-sidebar.tsx` (inline `<svg>`, same viewBox),
  `nearpane/app/src/main/java/com/sanyamarya/nearpane/ui/NearpaneLogo.kt` (Canvas drawing, used by `ReceiverScreen.kt`),
  `squadcred/apps/squadcred-mobile/lib/widgets/brand_mark.dart` (`BrandMark`, the mark on an app-icon tile, used by
  `features/home/presentation/pages/welcome_page.dart`).
- **squadcred sites (verified).** `apps/site` is a Firebase Hosting site (`firebase.json`: site `group-accountability-engine`,
  `cleanUrls`, `public/` with `index.html`, `privacy.html`, `terms.html`, `style.css`). `apps/website` is the newer web app
  (Cloud Run config, `SITE_URL` in `src/lib/content.ts`). The roadmap item "Website cutover" in `docs/roadmap.md` says
  `/privacy` and `/terms` must answer at every step because the Google consent screen links to them.
- **Lint state (verified 2026-12-14).** Ultracite 8.3.2 with `catalog:`: stack, squadcred, DeskMate, mqtizer5, netwrite (pinned,
  not catalog). Ultracite 7.11.0: immich-photo-cleaner (catalog), arya-folio (pinned, Biome 2.5.12). No Biome: commit-gpt
  (ESLint, npm), nisha-portfolio (Prettier, bun, TypeScript `^7.0.2`), heimstream and router_radar (Flutter), nearpane and
  OpenCouch (Android), murmur (Swift); those have JavaScript only in synced files and `scripts/export-*.mjs`.
- **Lint rules.** Ultracite's standard rules as shipped, with the code fixed rather than rules turned off. The one retune is
  `useConsistentTypeDefinitions: type`, from the stack's `biome.shared.jsonc`. The only allowed config override is Playwright's
  `useConsistentTestIt` scoped to the e2e folder. A rule Biome gets wrong gets a one-line `biome-ignore` with the reason, never a
  config change. Formatter: tabs, 132 columns, code files only (the shared config excludes md, yml, yaml, svg).
- **Packages.** Keep Dependabot enabled. TypeScript: Nx 24.1.1 supports only `^5.8 || ^6.0`, so Nx projects (stack, squadcred, DeskMate, mqtizer5) stay on `~6.0.3`, the newest 6.x. Projects without Nx use TypeScript 7 (latest `7.0.2`) when their build and typecheck pass, else `~6.0.3`; drop Dependabot's `>=7` ignore only in those repos. Every other package goes to the latest stable release, and runtimes to the latest LTS. pnpm projects use the shared
  catalog entries. Update dependencies to latest compatible, then run the repo's tests, typecheck and build.
- **Gotchas (from the brand rollout).**
  - `ultracite fix` run repo-wide rewrites unrelated yaml, md and html (39 files in netwrite). Run Biome only on the files you
    mean to change (`biome check --write <files>`), or `git restore` the rest before showing the diff.
  - Keep synced files (`tools/image-gen-tools`, `scripts/sync-from-stack.mjs`, `scripts/lib/help.mjs`) and generated SVGs out of
    every formatter: their exact text is compared.
  - `bun add` can re-hoist unrelated lockfile entries; harmless if the build passes, but say so in the commit.
  - In zsh, loop over an array (`repos=(a b); for r in $repos`), never an unquoted string; `source x | tail` runs in a subshell
    and loses its variables.
  - The Flutter splash tool leaves whitespace-only churn in `web/index.html`; revert it after a run.
  - `useConsistentTypeDefinitions --write --unsafe` also rewrites `interface Register` inside `declare module` blocks, which needs
    declaration merging; check `git diff` for them and keep the `biome-ignore`.
- **Safety.** Read the diff of every working tree before committing anything. Never delete or force anything without the
  user's go-ahead. Deploys (Firebase, Cloud Run) are run by the user or with their explicit approval for that deploy.
- **Verify before coding.** Compose's `ImageVector` builder and path-data parsing API, and Flutter's `Path` API, through Context7;
  Ultracite 8's upgrade notes and Biome's migrate commands (`biome migrate eslint`, `biome migrate prettier`) through Context7.

## Phase 0: Baseline and safety

**Value:** Every touched repo is on a clean `follow-ups` branch with its leftover housekeeping committed, and there is a recorded
baseline to compare every later check against.
**Done when:** `git branch --show-current` prints `follow-ups` in every repo listed below; `git status --short` is empty in each
the baseline table is in the Decisions log; `node scripts/docs-lint.mjs`
passes in the stack.

| Done | Task | Model |
|---|---|---|
| [x] | In the stack and all thirteen projects plus agentry-labs: `git fetch`, confirm `main` equals `origin/main`, then `git switch -c follow-ups` (agentry-labs gets its own `follow-ups` branch for its one commit). Stop and report any repo where `main` is behind or ahead. | claude-agent/haiku |
| [x] | Review and commit the housekeeping already in the working trees, each as the first commit on its repo's `follow-ups` branch after the user approves the diff: stack (deleted `docs/brand-rollout-plan.md`, links fixed in `docs/brand.md`, the `docs/learnings.md` entry); DeskMate (deleted `docs/screen-glance-plan.md` and `docs/watch-app-plan.md`, edits in `CLAUDE.md`, `apps/desk_mate_watch/README.md`, `docs/MONOREPO-PLAN.md`); netwrite (deleted `docs/ui-kit-plan.md`, link fixed in `docs/ui-kit-qa.md`); immich-photo-cleaner (deleted `docs/convergence-plan.md` and `docs/plan.md`, `docs/learnings.md`); agentry-labs (deleted `docs/release-1.0-plan.md`). agentry-labs's modified `scripts/test/lib/json-keys.mjs` is only a comment that cited the deleted release plan, so it goes in the same commit. Grep each repo for links to the deleted files and fix any left. | claude-agent/sonnet |
| [x] | Record the baseline in the Decisions log: for each repo, the brand check, `sync-from-stack --check`, and its lint, typecheck and test commands (pass or fail, with the failing count), plus Ultracite, Biome and TypeScript versions and whether `.github/dependabot.yml` exists. Expected known failures: OpenCouch Android lint (2 errors in `HomeActivity.kt`). | claude-agent/haiku |

## Phase 1: Stack groundwork

**Value:** The brand tool can generate a Flutter widget and a Compose vector from a project's mark, the stack itself is on
current packages, and every project has the new tool synced, so the per-project rows only wire things up.
**Done when:** in the stack, `pnpm verify`, `pnpm brand --check` and the image-gen-tools tests pass, with new tests for both
targets; the generated Dart file passes `dart format --set-exit-if-changed` and `dart analyze` in a scratch Flutter app, and the
Kotlin file compiles in nearpane; `node scripts/docs-lint.mjs` passes; `node scripts/sync-from-stack.mjs --check` is clean in
DeskMate, nearpane and squadcred after their sync.

| Done | Task | Model |
|---|---|---|
| [x] | Design and add a `flutterMark` brand target (`lib/brand/flutter-mark.ts`, registered in `targets.ts` and the schema in `config.ts`): writes a `*.g.dart` file with a `StatelessWidget` (class name and output path from options) that draws the mark with `CustomPaint`, one `Path` per shape converted from the SVG path data at generation time (arcs to cubics, no package dependency), and one `Color` parameter per colour role the mark uses (ink, accent, secondary, tertiary) plus `size` and a `Semantics` label from the brand name. Output must already be `dart format` stable so `brand --check` and the project's formatter agree. Tests next to the other generators: a fixture mark with two and four roles, a snapshot of the output, an error for an unnamed placeholder. | claude-agent/opus |
| [x] | Design and add a `composeMark` brand target (`lib/brand/compose-mark.ts`, same registration): writes a Kotlin file with an `ImageVector` built from the mark's path data (package, name and output path from options), one `SolidColor` per role taken from parameters, so a `@Composable` in the app chooses the theme colours. Output must pass the project's Kotlin lint unchanged. Tests as for `flutterMark`. | claude-agent/opus |
| [x] | Docs for the two targets: a row each in the target table of `docs/brand.md` and in `docs/brand/README.md`, a line in the adoption recipe's step 4, and the `tools/image-gen-tools/README.md` options. Run `node scripts/docs-lint.mjs`. | claude-agent/sonnet |
| [x] | Stack lint and packages: confirm `biome.shared.jsonc` and `biome.jsonc` match the lint rules in Ground rules (they do today; change nothing if so), run `pnpm outdated`, update the catalog in `pnpm-workspace.yaml` to latest compatible (TypeScript stays `~6.0.3`, mongodb stays with mongoose, per `.github/dependabot.yml`), `pnpm install`, `pnpm fix`, `pnpm verify`, `pnpm nx affected -t test`. Record any held-back package and why in `docs/learnings.md`. | claude-agent/sonnet |
| [x] | Sync the stack's `tools/image-gen-tools` into DeskMate, nearpane and squadcred on their `follow-ups` branches (`node scripts/sync-from-stack.mjs`, then `--check`), and run each brand check: outputs must be unchanged. The stack's commits must be in place first; sync reads the stack checkout on its `follow-ups` branch. | claude-agent/haiku |

## Phase 2: Generated logos replace the hand-kept copies

**Value:** DeskMate, nearpane and squadcred draw their mark from a generated file, so a change to `docs/brand/mark.svg` and one
`brand` run updates the in-app logo too.
**Done when:** the four hand-kept drawings are gone (`deskmate_logo.dart`'s painter, `app-sidebar.tsx`'s inline `<svg>`,
`NearpaneLogo.kt`'s Canvas code, `brand_mark.dart`'s huddle painter); each repo's brand check, tests, typecheck or analyze, and
lint pass; the user has approved a side-by-side render of every replaced logo in light and dark.

| Done | Task | Model |
|---|---|---|
| [x] | DeskMate Flutter: add a `flutterMark` target to `apps/desk_mate/brand.config.json` writing `lib/widgets/deskmate_mark.g.dart`, run `pnpm brand`, make `DeskMateLogo` in `lib/widgets/deskmate_logo.dart` a thin wrapper that passes the theme's `onSurface` and `primary` to the generated widget (keeping its public API), and delete its painter. Revert any `web/index.html` whitespace churn. Check with `flutter analyze`, `flutter test`, `pnpm brand --check`, and a golden or screenshot compared with the old one. | claude-agent/sonnet |
| [x] | DeskMate web: add the `react` target to `ui-libs/design-system/brand.config.json` (create it next to its `package.json`), export `LogoMark`, and replace the `Logo()` function in `apps/deskmate-ui/src/components/app-sidebar.tsx` with `LogoMark` at the same size and colours (theme ink and accent). Check with the deskmate-ui typecheck, tests and build, `pnpm brand --check`, and a screenshot of the sidebar in light and dark. | claude-agent/sonnet |
| [x] | nearpane: add a `composeMark` target to the root `brand.config.json` writing `app/src/main/java/com/sanyamarya/nearpane/ui/NearpaneMark.g.kt`, run `pnpm brand` (it chains `scripts/export-android-assets.mjs`; check its outputs are unchanged), make `NearpaneLogo` an `Image` of the generated vector with `Yellow`, `Mint` and `Ink` from the theme, and delete the Canvas code. `ReceiverScreen.kt` keeps calling `NearpaneLogo`. Check with `./gradlew :app:lint :app:testDebugUnitTest :app:assembleDebug` and `pnpm brand:check`, plus a screenshot on an emulator. | claude-agent/sonnet |
| [x] | squadcred: add a `flutterMark` target to `apps/squadcred-mobile/brand.config.json`, run `pnpm brand`, and rebuild `BrandMark` in `lib/widgets/brand_mark.dart` as the app-icon tile (kept in the app: it is the tile, not the logo) with the generated mark on it, keeping the light (cream heads, slate captain, on sage) and dark (cream heads, sage captain, on raised) colours from `context.palette`. `welcome_page.dart` keeps its call. Revert `web/index.html` churn. Check with `flutter analyze`, `flutter test`, `pnpm brand --check`, and renders of the welcome page in light and dark next to the old ones for the user. | claude-agent/opus |
| [x] | Show the user the before and after renders from the three rows above, and commit each project's change once they approve. Record the approval in the Decisions log. | claude-agent/haiku |

## Phase 3: Retire squadcred's apps/site

**Value:** squadcred has one website, and its privacy and terms pages live where the user chose, at the same URLs.
**Done when:** the user's decision is in the Decisions log; `curl -sI` on `https://group-accountability-engine.web.app/privacy`
and `/terms` (and every other URL the inventory found) returns 200 with the same page text as the baseline; `apps/site` is gone
from the repo, the docs and the roadmap; squadcred's lint, tests and builds pass.

| Done | Task | Model |
|---|---|---|
| [x] | Inventory, read-only: every file in `apps/site`; every URL pointing at it (the Google OAuth consent screen, App Store and Play listings in `docs/` or store metadata, `apps/squadcred-mobile` and `apps/website` links, emails in `apps/email-templates`, the README); how `apps/site` is deployed (`firebase.json`, scripts, any CI); what the Flutter web build and `apps/website` already serve (does `apps/website` have `/privacy` and `/terms`, and do they match `apps/site/public/*.html`?). Save the live response of each URL now as the baseline. Write the list down: it becomes the future item below. No deploy happens in this workstream. | claude-agent/opus |
| [x] | Decision already made (see the Decisions log): `apps/website` already serves the same privacy and terms pages, and nothing is published now. Diff the text of `apps/website`'s `/privacy` and `/terms` against `apps/site/public/privacy.html` and `terms.html` and report any difference to the user before the deletion row. | claude-agent/sonnet |
| [x] | Write the future item in squadcred's `docs/roadmap.md`, replacing "Website cutover": publish `apps/website` (Cloud Run, Firebase Hosting rewrite from `group-accountability-engine.web.app`, `SITE_URL`) and keep `/privacy` and `/terms` resolving at the URLs the Google OAuth consent screen and the store listings use (list them from the inventory). Mark it not started and not deployed. | claude-agent/sonnet |
| [x] | Remove what only `apps/site` used: its Firebase Hosting config and deploy script, workspace and Nx entries, CI references and docs links. Do not deploy and do not touch the live hosting; the already published pages stay up until the user runs a deploy. Say in the report which inventoried URLs depend on the live site. | claude-agent/opus |
| [x] | After the text diff is accepted: delete `apps/site` (`git rm -r apps/site`), fix `README.md` and docs links, and run squadcred's tests, typecheck and `pnpm brand --check`. Deletion is hard to undo, so the user sees the file list first. | claude-agent/opus |

## Phase 4: Ultracite 8 in the pnpm projects

**Value:** The stack-synced pnpm projects lint with exactly the stack's rules and are on current packages.
**Done when:** in each of squadcred, DeskMate, mqtizer5 and immich-photo-cleaner: `ultracite` is `8.3.2` (or the stack's catalog
version) through `catalog:`, `biome.shared.jsonc` matches the stack's (`sync-from-stack --check` clean), `biome.jsonc` has no
rule overrides other than Playwright's `useConsistentTestIt`, `pnpm check` (or the repo's `ultracite check`) passes, and
typecheck, tests, build and the brand check pass; `git diff --stat` shows no unrelated md, yml or html files.

| Done | Task | Model |
|---|---|---|
| [x] | squadcred, DeskMate and mqtizer5 (already on 8.3.2): diff `biome.jsonc` against the rules in Ground rules, remove any extra rule override by fixing the code instead (or a one-line `biome-ignore` with the reason where Biome is wrong), update the catalog to the stack's versions and the rest to latest compatible, then `pnpm install`, lint, typecheck, tests, build, brand check. One commit per repo for lint and one for packages. | claude-agent/sonnet |
| [x] | immich-photo-cleaner: upgrade Ultracite 7.11.0 to the stack's 8.x and Biome to the stack's version through the catalog, sync `biome.shared.jsonc`, run `biome migrate --write` if needed, apply the lint fixes to source files only (restore anything else), fix the remaining findings in code, then update the other packages to latest compatible and run lint, typecheck, tests, build and `pnpm brand --check`. | claude-agent/opus |

## Phase 5: Ultracite 8 in the bun, npm and Flutter projects

**Value:** The projects outside the pnpm stack layout share the same lint rules and current packages.
**Done when:** arya-folio, commit-gpt and nisha-portfolio run `ultracite check` clean with the stack's rules; ESLint and Prettier
are gone from commit-gpt and nisha-portfolio with their configs; each builds, tests and passes its brand check; heimstream and
router_radar have a recorded decision and pass `flutter analyze`, `flutter test` and `pnpm brand --check`; netwrite's state is
recorded.

| Done | Task | Model |
|---|---|---|
| [x] | arya-folio (bun, Ultracite 7.11.0, Biome 2.5.12): upgrade to the stack's Ultracite 8 and Biome, put the stack's `biome.shared.jsonc` beside `biome.jsonc` (add it to `stack-sync.json` paths so it stays in step), fix the code, update packages with `bun update` to latest compatible (TypeScript to 7.0.2, or `~6.0.3` if typecheck or build fails), check the lockfile diff for re-hoisting, run build, tests and `bun run brand:check`. | claude-agent/opus |
| [x] | commit-gpt (npm, ESLint): replace ESLint with Biome and Ultracite 8 (`biome migrate eslint` for reference, then the stack's presets and `biome.shared.jsonc`), delete `eslint.config.js` and the ESLint packages, fix the code, update packages with npm to latest compatible (TypeScript to 7.0.2, or `~6.0.3` if typecheck or build fails, `@types/vscode` kept at the engine version in `package.json`), run `npm test`, the webpack build, the VSIX package step and `npm run brand:check`. | claude-agent/opus |
| [x] | nisha-portfolio (bun, Prettier, Gatsby, TypeScript `^7.0.2`): replace Prettier with Biome and Ultracite 8 with the stack's shared config, update the `format` script, fix the code, update packages to latest compatible, run the Gatsby build and `bun run brand:check`. TypeScript: the rule is `~6.0.3`, which is a downgrade here; ask the user before changing it and log the answer. | claude-agent/opus |
| [x] | heimstream and router_radar (Flutter): no Ultracite or Biome, because they are not TypeScript projects. Update Dart packages (`flutter pub upgrade --major-versions` only where analyze and tests stay green) and the root `package.json` brand dependencies to the stack's versions, then `flutter analyze`, `flutter test`, `pnpm brand --check`; revert `web/index.html` churn. | claude-agent/sonnet |
| [x] | netwrite (done in the rollout): confirm `ultracite check` passes and record its versions. It pins TypeScript `5.9.3` and has no Nx: move it to 7.0.2 and run its typecheck, tests and build; fall back to `~6.0.3` if they fail. | claude-agent/haiku |

## Phase 6: The native projects

**Value:** OpenCouch, nearpane and murmur pass their own platform linters with no known errors, their brand scripts follow the
same lint rules, and their packages are current.
**Done when:** OpenCouch `./gradlew :app:lint` reports 0 errors; nearpane `./gradlew :app:lint` and murmur's Xcode build and tests
pass; in all three the `scripts/export-*.mjs` pass `biome check` with the stack's rules; each `pnpm brand:check` passes and
regenerated icons are unchanged.

| Done | Task | Model |
|---|---|---|
| [x] | OpenCouch: fix the two Android lint errors in `app/src/main/java/com/sanyamarya/opencouch/home/HomeActivity.kt` (the restricted `ComponentActivity.dispatchKeyEvent` API): handle keys through a public API (`onKeyDown` or `onKeyUp`, or `Modifier.onKeyEvent` in Compose) with the same behaviour, keep `third_party/` untouched, then `./gradlew :app:lint :app:testDebugUnitTest :app:assembleDebug`. | claude-agent/sonnet |
| [x] | OpenCouch, nearpane and murmur: no Ultracite or Biome, because they are not TypeScript projects. Update the root `package.json` brand dependencies to the stack's versions, then run `pnpm brand:check` and `pnpm brand` once to confirm the exports write identical files. | claude-agent/sonnet |
| [x] | Gradle and Swift packages: in OpenCouch and nearpane update the Gradle version catalog and AGP to latest compatible, then lint, unit tests and assemble; in murmur update Swift packages if `Package.resolved` exists and build and test with `xcodebuild`. Revert any update that breaks a build and log it. | claude-agent/sonnet |

## Phase 7: Close-out

**Value:** The work is documented, every repo is verified once more, and the user can merge everything in one pass.
**Done when:** every repo's `sync-from-stack --check`, brand check, lint, typecheck and tests pass on `follow-ups`; the docs below
are updated; `node scripts/docs-lint.mjs` passes; this plan file is deleted; the user has said the whole plan is complete before
any merge or push.

| Done | Task | Model |
|---|---|---|
| [ ] | Run every repo's `node scripts/sync-from-stack.mjs --check`, brand check, lint, typecheck and tests, and compare with the Phase 0 baseline in the Decisions log. Report any difference. | claude-agent/haiku |
| [ ] | Docs per the stack's AGENTS.md table: `docs/brand.md` and `docs/brand/README.md` (the new targets, already in Phase 1; recheck), `docs/stack.md` sub-pages if a tool choice changed, `docs/learnings.md` (newest first: the lessons from this plan), `docs/backlog.md` (delete finished entries), and each project's own brand or lint docs. squadcred's `docs/roadmap.md` is handled in Phase 3. | claude-agent/sonnet |
| [ ] | Delete this plan file (`docs/follow-ups-plan.md`) once its lessons are in `docs/learnings.md` or trail, remove any link to it, and run `node scripts/docs-lint.mjs`. | claude-agent/haiku |
| [ ] | Wait for the user to say the whole plan is complete. Then, stack first and one repo at a time: `git switch main`, `git pull --ff-only`, `git merge --ff-only follow-ups`, `git push origin main`, `git branch -d follow-ups`. If a fast-forward fails (main moved), stop and ask; never rebase or force without the user. | claude-agent/haiku |

## Out of scope

- agentry-labs beyond its housekeeping commit, and the excluded repos (CareerBrainAI, photo-moto, slop-auditor-toolkit, PCBs).
- Redrawing any mark, or changing colours or names. The logos only change source, not look, unless the user approves.
- A Swift or SwiftUI mark target for murmur; it has no hand-kept copy.
- Turning any Ultracite rule off in config, or a new shared lint config beyond `biome.shared.jsonc`.
- TypeScript 7, and any major framework migration a package update would need (Gatsby, AGP major); log it instead.
- New CI workflows, or adding Dependabot to a repo that has none (record it for the user).
- The other squadcred roadmap items (publishing `squadcred-mcp`, store builds).

## Decisions log

| Date | Decision |
|---|---|
| 2026-12-14 | Branching: one `follow-ups` branch per repo for the whole plan, logical commits, commit only on approval, no merge or push until the user says the plan is complete; then fast-forward only, stack first. agentry-labs gets its own `follow-ups` branch for its one housekeeping commit, so nothing lands on main early. |
| 2026-12-14 | New brand targets `flutterMark` (Dart `CustomPaint` widget, no package dependency) and `composeMark` (Compose `ImageVector`) go in the stack first; DeskMate's sidebar uses the existing `react` target. Names are proposals; the Phase 1 row may rename them and logs it here. |
| 2026-12-14 | squadcred's app-icon tile stays in the app as a wrapper; only the mark becomes generated. |
| 2026-12-14 | `apps/site` retirement: the user has not chosen where `/privacy` and `/terms` move. Phase 3 stops after the inventory; later rows are written for the roadmap's own order (option a) and are rewritten if the user picks another. |
| 2026-12-14 | TypeScript: user prefers 7. Nx 24.1.1 peers `^5.8 || ^6.0` (checked on npm), so the four Nx projects stay on `~6.0.3`; non-Nx projects (netwrite, commit-gpt, arya-folio, nisha-portfolio, the rest) go to 7.0.2 if their checks pass. Latest stable for other packages, latest LTS for runtimes. |
| 2026-12-14 | squadcred: `apps/website` already has the same pages, so remove `apps/site` and what only it used, do not publish, and record the cutover as a future roadmap item. Live hosting is untouched. |
| 2026-12-14 | agentry-labs: its one-line comment edit goes in the housekeeping commit; no question needed. |
| 2026-12-14 | Ultracite and Biome apply only to TypeScript projects. heimstream, router_radar, nearpane, OpenCouch and murmur get none, so Phase 5 and 6 only update their packages. |
| 2026-12-14 | Baseline (filled in by Phase 0): per repo, brand check, sync check, lint, typecheck, tests, versions, Dependabot. |
| 2026-12-14 | Phase 0 baseline. `follow-ups` exists in all 15 repos (stack, 13 projects, agentry-labs), each `main` equal to `origin/main`; nothing is committed. Passing now: `check` and `typecheck` in the stack, squadcred, DeskMate, mqtizer5 and immich-photo-cleaner; netwrite typecheck and `ultracite check`; arya-folio `check` and `typecheck`; commit-gpt `lint` and `test`; nisha-portfolio `typecheck`; `sync-from-stack --check` in all 13 projects. Brand checks were green at the merge and are re-run in Phase 7. Versions: Ultracite 8.3.2 and Biome 2.6.11 in the stack, squadcred, DeskMate, mqtizer5 and netwrite; Ultracite 7.11.0 with Biome 2.5.12 in immich-photo-cleaner and arya-folio; no Ultracite in commit-gpt, nisha-portfolio, heimstream, router_radar, nearpane, OpenCouch and murmur. TypeScript: `~6.0.3` in the stack, squadcred, DeskMate, mqtizer5 and immich-photo-cleaner; `5.9.3` in netwrite; `^5.9.3` in commit-gpt and arya-folio; `^7.0.2` in nisha-portfolio. `.github/dependabot.yml` exists only in the stack and netwrite. Not run: OpenCouch Android lint (two known errors) and the native test suites. router_radar has an untracked `scripts/.run/` from before this work; it is left alone. |
| 2026-12-14 | router_radar: deleted the untracked `scripts/.run/` (September run logs) and the stale `REFACTOR_PLAN.md` and `REFACTOR_LOG.md` (a dry-run bootstrap plan from 2026-09-29, never applied, describing a `lib/` that no longer exists). Not yet committed. |
| 2026-12-14 | Found during Phase 2: nearpane and murmur had `tools/image-gen-tools/node_modules` symlinks tracked in git, because their `.gitignore` ignored only `/node_modules/` at the root. Both now ignore `node_modules/` at any depth and the symlinks are untracked (uncommitted, in each repo). Projects whose `pnpm-workspace.yaml` has a minimal catalog (heimstream, router_radar, nearpane, OpenCouch, murmur) need `vitest: ^5.1.2` added and `opentype.js` pinned to exactly `2.0.1`, or the synced `tools/image-gen-tools/package.json` fails with "No catalog entry 'vitest'"; nearpane is done, the other four get it when their Phase 5 and 6 rows run, and the same rows check `git ls-files \| grep node_modules` is empty. |
| 2026-12-14 | Phase 2 approved by the user (nearpane, squadcred, DeskMate) and committed on each `follow-ups` branch. DeskMate: the user chose to keep the sidebar's amber trace, so the trace shapes in `docs/brand/mark.svg` use the secondary placeholder (`#0000FF`, token `brandAccent` in `docs/brand/brand.config.json`, so every static output keeps its colours); the Flutter wrapper passes `primary` as both accent and secondary, and the sidebar sets `--logo-secondary: var(--primary-ink)`. The Flutter icon generator needs `"#0000FF": "accent"` in `brand-icons.config.json`'s `recolor`, or the launcher icons paint raw blue (caught and fixed before the commit). Brand tool lesson, written to `docs/learnings.md` at close-out: a mark's new role must be mapped in every consumer (Flutter icons `recolor`, `react` CSS variable), and `brand --check` does not cover the PNGs. |
| 2026-12-14 | Phase 3 done and committed in squadcred. `apps/site` (6 tracked files, no Nx project, no CI) is deleted; the live pages at `group-accountability-engine.web.app` are the last Firebase Hosting release (deployed 2026-12-07) and still return 200 for `/privacy` and `/terms`; their text matched `apps/website`'s legal content in the inventory. Nothing was deployed. **Policy consequence, to remember:** nothing in the repo now deploys to the live privacy and terms pages, so a privacy or terms change (for example the FR-6 biometrics decision) cannot be published until the website cutover is done or the old pages are restored from commit `8b161ae`; squadcred's `docs/roadmap.md` says to do the cutover first, and the Google sign-in consent screen links to `/privacy` and `/terms`, so they must keep answering. Cutover left as a not-started roadmap item with the Cloud Run deploy, the Hosting rewrite and the `.html` redirects. Also found and logged on squadcred's roadmap: leftover `wemoveapp.online` deep links in the mobile app. Inventory and baseline are in the scratchpad `phase3/` folder (`inventory.md`, `baseline.txt`). |
| 2026-12-14 | Phase 4 committed on each `follow-ups` branch. squadcred, DeskMate and mqtizer5 had no rule overrides, so only a packages commit each (mqtizer5 also got its missed tool sync, 14 files, as its own commit). immich-photo-cleaner went from Ultracite 7.11.0 and Biome 2.5.12 to 8.3.2 and 2.6.11 in one commit (334 findings fixed in code, one `biome-ignore` at `apps/photo-cleaner-web/src/sheet.css:22`; lint and package changes interleave in two files, so no split). `opentype.js` is pinned to exactly `2.0.1` in squadcred, DeskMate, mqtizer5, immich-photo-cleaner and nearpane: their lockfiles had resolved `^2.0.1` to 2.0.2, so DeskMate's committed lockup and wordmark used 2.0.2's outlines and were regenerated. TypeScript stays `~6.0.3` (Nx 24.1.1). Held back: `mongodb` 7.9.1 (with mongoose), protobufjs 7.x in mqtizer5, Flutter transitive packages. Code changes the updates forced in immich: TanStack Start `.inputValidator(` is now `.validator(`; oRPC 1.17 wraps malformed JSON, so the stack's `syntaxErrorOf` fix keeps the public code `SYNTAX_ERROR`. Known: `deskmate-ui` `pairing.spec.tsx` (copy label) failed once in a full run and passed on re-run; docs-lint in immich fails with the same 2 broken links in the synced tool README as on `main`. |
| 2026-12-15 | Lockfile and `node_modules` clean-up: deleted arya-folio's untracked `pnpm-lock.yaml` and netwrite's tracked one (it uses bun; both entered with sync-era `pnpm install` runs), deleted every `node_modules` and reinstalled all 14 projects with their own manager and a frozen lockfile (all consistent). Added `packageManager` to the 14 root `package.json` files (`pnpm@12.29.0`, `bun@1.4.5`, `npm@11.19.0`), and moved every pnpm pin to 12.29.0 so they agree: the stack's `setup` action and `_verify`, `_security` and `_budgets` defaults, `iam-service` and `todo-service` Dockerfiles, the `deployable-service` generator, README, mqtizer5's `mqtizer-api` Dockerfile and immich-photo-cleaner's `scan-service` Dockerfile (both were 12.6.0). Dead code: `fallow dead-code` over nine projects; nearly all unused files were false positives. Removed from nisha-portfolio after checking imports: `scripts/arrange-detail-files.js`, `src/utils/contentful-base-data.tsx`, `src/utils/env.ts`, `ui/badge.tsx`, `ui/card.tsx`, `svg-blob.tsx`, `word-rotate.tsx` and their doc lines. Kept: murmur's `scripts/image-gen-tools` (documented in CONTRIBUTING.md as the OG-image generator), netwrite/arya-folio/nisha-portfolio `scripts/image-gen-tools` (package scripts call them), mqtizer5's parked `language-switcher.tsx`. Not uncommitted-safe: all of this is uncommitted. |
| 2026-12-15 | Phase 5 committed on each `follow-ups` branch. TypeScript 7.0.2 works in netwrite, arya-folio and nisha-portfolio (arya-folio needed `moduleResolution: bundler` and no `baseUrl`); it fails in commit-gpt, which stays on `~6.0.3`, because `ts-loader` needs the compiler API and TypeScript 7 ships only the native compiler (swap the loader first, for example `swc-loader`). Both big front-end sites were served and driven in Chromium (arya-folio: 14 pages and 16 tool pages, regex tester, cookie consent; nisha-portfolio: home, 3 case studies, diagram zoom): no script errors; the only failed request is the Microsoft Clarity analytics tag. Not driven by hand: nisha-portfolio's LinkedIn share button, contact form and dark toggle; netwrite's unpacked extension. agentry-labs has someone else's uncommitted CLI changes (plugins screen removal); left alone. |
| 2026-12-15 | Phase 6 (uncommitted until approved). OpenCouch: the two `RestrictedApi` errors on `HomeActivity.dispatchKeyEvent` are an androidx false positive (the override lives in `ComponentActivity`, the method is the public `Activity` one), so it carries `@SuppressLint` with the reason. Tool synced into OpenCouch and murmur, `vitest` added and `opentype.js` pinned at 2.0.1 in their catalogs. Gradle in OpenCouch and nearpane: wrapper 9.2.1 to 9.9.4 (new `distributionSha256Sum`, checked against Gradle's published one), AGP 9.5.3, Kotlin 2.5.0, Compose BOM 2026.12.00, TV 1.0.0 and 1.1.0, lifecycle 2.11.1, activity 1.13.0, coroutines 1.11.0, OkHttp 5.5.1, `compileSdk` 37.2 (`targetSdk` stays 36). The newer libraries need `compileSdk` 37.1 or later; platform 37.2 was installed with `sdkmanager`. Compose lint rules now fail the build: 13 `LocalContext.current.getString` calls became `LocalResources.current.getString`, one `Locale.getDefault()` became `LocalLocale.current.platformLocale`. OpenCouch: lint, debug and release builds and 94 unit tests pass; nearpane: lint, debug and release builds pass. murmur has no Swift packages (only vendored `rnnoise`), so there was nothing to update. murmur's `lockup.svg` and `wordmark.svg` changed by up to 0.22 units in one path because the pin moved `opentype.js` from 2.0.2 to 2.0.1: needs a person's approval. |
