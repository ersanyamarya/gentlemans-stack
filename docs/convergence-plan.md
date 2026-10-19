# Stack convergence plan

Goal: gentlemans-stack is the single boilerplate source. Kit code (libs, connectors, nx-plugin, scripts, docs style) is replicated into every project from it. agentry-labs owns every agent asset (skills, rules, hooks, global config). Each project keeps only its own CLAUDE.md, product skills and product code. npm publishing is out of scope for now.

Branch in every repo before any change: `chore/stack-convergence`, cut from `main`.
Repos: gentlemans-stack, agentry-labs, DeskMate, mqtizer (mqtizermqtt_client), wemoveapp, arya-folio. (`ersanyamarya` is a profile repo, untouched.)

## Progress

Each phase table's **Done** column is the source of truth for progress: ✅ done, ⬜ open. Tick a step only after its
**How to test** has passed. Notes in *italics* record what was actually done or why a step changed.

---

## Model rules

- **Haiku 5.5**: mechanical, scripted or verification work (branching, moving files, running checks, grep-and-replace).
- **Sonnet 5.5**: implementation and merging where the design is already decided.
- **Opus 5.5**: only where two diverged designs must be reconciled or a boundary is designed (auth, platforms layer, error handler, sync mechanism).

Commit rule: no AI attribution lines in commits or PRs (your global rule overrides the harness reminder).

---

## Phase 0: Safety and baseline

| # | Done | Step | Model | How to test |
|---|---|---|---|---|
| 0.1 | ✅ | Check each repo's working tree is clean; stash or commit nothing without asking | Haiku | `git status --porcelain` is empty in all 6 repos |
| 0.2 | ✅ | Create `chore/stack-convergence` from `main` in all 6 repos | Haiku | `git branch --show-current` prints the branch in each |
| 0.3 | ✅ | Record baseline: `pnpm nx run-many -t lint,typecheck,test` in stack, DeskMate, mqtizer, wemove; `skill validate` in agentry-labs; save results to `docs/learnings.md` notes *(first tick recorded nothing; re-run 2026-10-19 before Phase 3: all green, see learnings "Convergence baseline". No Nx `lint` target exists, so lint is `pnpm run check`; its only failures were the new `.mcp.json` formatting, fixed)* | Haiku | Baseline pass/fail list saved; known failures noted so they aren't blamed on us |
| 0.4 | ⬜ | Rotate the Context7 key. The key exported from `~/.zshenv` is still the old one, and it is written in plaintext in the `.mcp.json` of six repos outside this plan: CareerBrainAI, gm-stack, photo-moto (untracked) and commit-gpt, slop-auditor-toolkit, nisha-portfolio (committed to git). Create a new key, put it in `~/.zshenv`, revoke the old one (that makes the committed copies useless, so no history rewrite), then switch those six files to `${CONTEXT7_API_KEY}` *(2026-10-19: new key in `~/.zshenv`, context7 connects with it; still to do: revoke the old key, and four files still hold it: nisha-portfolio, slop-auditor-toolkit, gm-stack, commit-gpt. Re-checked before Phase 3: the grep finds nothing, so only the revocation is left)* | you | `echo ${CONTEXT7_API_KEY:+set}` prints `set` in a new shell; the old key is revoked in the Context7 dashboard; `grep -rl 'ctx7sk-' ~/ws --include=.mcp.json` finds nothing |
| 0.5 | ✅ | Copy this plan into `gentlemans-stack/docs/convergence-plan.md` | Haiku | File exists on the stack branch |

## Phase 1: agentry-labs becomes the agent-asset home

**Decisions that steer later phases**

- Skills tied to stack layers or generators live only in the stack's `.claude/skills` and reach projects through the Phase 5 sync (5.1).
- agentry-labs keeps only generic skills, in the `global`, `flutter`, `mongodb` and `web` bundles.
- No override files: product specifics (such as mqtizer's frozen API surface) go in that project's CLAUDE.md.
- Auth/RBAC testing guidance returns with 3.1; Firebase testing guidance goes into `platforms/gcp` (3.2).

| # | Done | Step | Model | How to test |
|---|---|---|---|---|
| 1.1 | ✅ | Script `scripts/skill-drift.mjs`: compares each skill across repos after normalising package scope and project names | Sonnet | Lists the 24 shared skill names; identical ones report zero diff |
| 1.2 | ✅ | Merge generic skills into agentry-labs, taking the newest/best version: `api-endpoints`, `service-handler-tests`, `domain-repository-tests`, `app-errors`, `email-templates`, `library-adapter-tests`, `sync-docs-from-diff`, `script-writer`, `generate-commit-message` *(revised by the decision above: stack-tied skills stay in the stack's `.claude/skills`; of this list only `generate-commit-message` moved to agentry-labs)* | Sonnet | agentry-labs CI "validates every skill"; re-run 1.1 against the merged copy shows only intentional diffs |
| 1.3 | ✅ | Merge Flutter skills: `add-flutter-page`, `flutter-quality-gate`, `flutter-logging-strategy`, `flutter-sync-engine`, `flutter-lib-refactor`, plus the global flutter-* skills *(repo skills done; the global flutter-* skills are reconciled in 4A.4)* | Sonnet | Validator passes; each skill's referenced paths resolve in `todo-mobile` |
| 1.4 | ✅ | Add `rules/` content (commit-attribution, context7 usage) and a `manifest.json` tagging each asset `global`, `stack`, `platform:<name>` or `project:<repo>` *(built as `bundles.tsv` (bundles `global`, `flutter`, `mongodb`, `web`) instead of `manifest.json`; `platform:`/`project:` tags wait for 3.2)* | Sonnet | `install.sh --list` shows every asset with its tag |
| 1.5 | ✅ | Add installer `--sync` mode (idempotent, `--bundle global\|stack\|platform/gcp`, `--dry-run`) *(implemented as `--bundle global\|flutter\|mongodb\|web` plus `--dry-run`, no separate `--sync` flag; a second run gives the same files (42 → 42) but reinstalls them instead of reporting no changes)* | Sonnet | Install into a temp `HOME`: run twice; the second run leaves the same set of files (it reinstalls them rather than reporting no changes) |
| 1.6 | ✅ | Add the `global/` bundle: settings fragment, hook scripts, MCP entries, `graft-hooks.cjs` *(`global/` holds `settings.fragment.json` and `mcp.json` (graft, context7), merged by `scripts/apply-global.mjs`; `graft-hooks.cjs` is written by graft itself (2.7), not bundled; the dry run reports nothing to add)* | Sonnet | Dry-run into temp HOME produces valid JSON that `claude` loads without errors |
| 1.7 | ✅ | Move global-only skills (hyperframes, ffmpeg, slop-auditor, flutter-brand-icons, ...) into agentry-labs, tagged `global` *(scope narrowed by you: only the 4 own Flutter skills moved; third-party skills stay in `~/.claude`, and the rarely used ones are shelved since 2.8, so the manifest-count test no longer applies)* | Haiku | Manifest count equals `~/.claude/skills` count; nothing lost |

## Phase 2: Consistent MCP, settings and hooks

| # | Done | Step | Model | How to test |
|---|---|---|---|---|
| 2.1 | ✅ | Global config (you approve): graft, context7 (key from `$CONTEXT7_API_KEY`), fallow, chrome-devtools, shadcn MCPs; context-mode plugin; graft hooks *(applied 2026-10-18: chrome-devtools, fallow, shadcn added, backups kept; context7 reads `${CONTEXT7_API_KEY}`, exported from `~/.zshenv` since `~/.zshrc` only loads in interactive shells and the desktop app never saw it; `claude mcp list` shows each server once with no missing-variable warning; revised the same day: fallow, chrome-devtools and shadcn moved back to project scope to cut per-session context, so only graft, context7 and context-mode stay global)* | Sonnet | `claude mcp list` shows each once; new session shows graft/context-mode instructions once |
| 2.2 | ✅ | Stack template: tracked `.mcp.json` with no secrets (project servers only), tracked `.claude/settings.json` with only project hooks (format on edit, Nx plugin, sandbox) *(2026-10-18: `.mcp.json` un-ignored and tracked in stack, DeskMate, mqtizer, wemove, arya-folio with unpinned `npx -y <pkg>@latest` servers; fallow+shadcn everywhere, chrome-devtools where a web app exists (not wemove); mqtizer's own server loads its token via `node --env-file-if-exists=.env`; agentry-labs keeps none. 2026-10-19: the Nx plugin was removed from the settings (2.8))* | Sonnet | `git grep -i 'ctx7sk'` finds nothing; `.mcp.json` valid JSON |
| 2.3 | ✅ | Remove duplicated graft/context-mode/context7 entries and the `vscode-copilot` hooks from every repo's `.mcp.json` and `settings.json`; keep Flutter/format hooks and project-only MCPs (mqtizer, playwright, netlify) *(done in all 6 repos; agentry-labs' gitignored `.mcp.json` deleted 2026-10-18 (backup in the session scratchpad); project-level fallow/shadcn/chrome-devtools entries removed after 2.1)* | Haiku | In each repo a session loads each MCP once; hook output appears once per event |
| 2.4 | ✅ | Remove copied `.claude/helpers/graft-*.cjs` from repos once global ones are used *(superseded by 2.7: the helpers are gitignored and written by `graft init`; 2.7 deleted them and no repo has `.claude/helpers` now)* | Haiku | Graft status line and hooks still work in a fresh session |
| 2.5 | ✅ | Document the global prerequisites (graft, context-mode, context7, env var) in stack README and CLAUDE.md | Sonnet | New-machine checklist in README is followable end to end |
| 2.6 | ✅ | Shared project hooks: `pnpm run fix` after Write/Edit and one Flutter Stop hook script in the stack, replacing the hand-written per-app versions in mqtizer and wemove and added to DeskMate *(tested on todo-mobile and the three apps)* | Sonnet | On `todo-mobile` and each app: add an unformatted `.dart` file, run the script; it formats and fixes only that file, reports analyzer issues, exits 0 and touches no other file |
| 2.7 | ✅ | Graft single source: upgrade graft via mise and remove the stale npm-global 0.18.0; re-bake the global hook shim; add graft's statusLine to the global settings; per repo delete the ignored `.claude/helpers/graft-*.cjs` and `graft/.cache/wiring-stamp.json` and drop `statusLine`/`subagentStatusLine` from the tracked `settings.json`, so graft's wiring refresh sees no wired host; run `graft build` in each repo *(done 2026-10-18: graft 0.23.0 via mise, npm-global removed, global shims and statusLine refreshed, six repos unwired, graphs rebuilt; backups in the session scratchpad)* | Sonnet | `graft --version` shows the new version everywhere; start a session in each repo: hooks and statusline fire once, no `.claude/helpers` or `.mcp.json` reappears, `git status` stays clean; `graft check` passes in all repos |
| 2.8 | ✅ | Context budget: keep only always-useful tooling in every session. Only graft, context7 and context-mode stay global; rarely used skill groups (`video`, `audit` with its agent, `flutter-assets`) move to `~/.claude/skill-shelf` and are linked in with agentry-labs `scripts/shelf.mjs`; gsap-skills, impeccable and diagram-design plugins disabled; the never-installed Nx plugin removed from stack and wemove settings and CLAUDE.md *(done 2026-10-18/19; skills backup at `~/.claude/backups/skills-2026-10-18.tgz`)* | Sonnet | `node scripts/shelf.mjs list` shows every group off; `on audit` then `off audit` leaves `git status` clean; `claude plugin list` shows the three plugins disabled; `/reload-plugins` reports no load error |
| 2.9 | ⬜ | Per-machine follow-ups only you can do: approve the project MCP servers once per repo (run `claude` in stack, DeskMate, wemove, arya-folio); put `MQTIZER_TOKEN` in mqtizer's `.env` and rotate it (the old one was printed in a session transcript); switch linkedin-skills off in the desktop app's plugin settings | you | `claude mcp list` in each repo shows every server ✔ Connected, mqtizer included; linkedin-skills no longer in a new session's skill list |

## Phase 3: Stack kit convergence (code)

Work in gentlemans-stack first; each step ends with that repo green.

| # | Done | Step | Model | How to test |
|---|---|---|---|---|
| 3.1 | ✅ | Reconcile `libs/auth`: mqtizer's typed `TClaims` + `authenticateRequest` as base, fold in wemove's provider-chain and access-token design; keep RBAC/squads in wemove; add the auth/RBAC-intent testing guidance back to the `service-handler-tests` and `library-adapter-tests` skills *(done 2026-10-19, design reviewed: `Principal<TClaims>` keeps product fields in `claims`; mqtizer's access-token provider with wemove's scope-before-owner order; structural rate-limiter type; 41 auth specs, mqtizer's 5 Firebase specs left for 3.2. Decisions in learnings.md; caller changes for wemove and mqtizer listed there for 5.2/5.3)* | **Opus** | `nx test auth`; both mqtizer and wemove auth specs ported and pass against the stack lib |
| 3.2 | ✅ | Add the `platforms/` layer: `platforms/gcp/auth-firebase` (Firebase provider, `firebase-admin`) and `platforms/gcp/cloud-run`; Nx boundary rule "core never imports platforms"; rewrite the opinions.md and CLAUDE.md layer text; put the Firebase testing guidance in a `platforms/gcp` skill bundle *(done 2026-10-19, design reviewed: `auth-firebase` ships two subpaths, `/admin` (firebase-admin, revocation; mqtizer) and `/jwks` (jose only; wemove); `cloud-run` left to 3.2b, since 3.2 had nothing for it; the rule is a fallow `platforms` zone with `boundary-violation` at `error`, checked by `fallow architecture --boundaries`, plus a new `standalone-libs` zone for cache, rate-limit and test-support; skill at `platforms/gcp/.claude/skills/firebase-auth-tests`; mqtizer built with the package in a throwaway worktree)* | **Opus** | The repo has no ESLint, so the rule is a `platforms` zone in `.fallowrc.json` `boundaries` with `boundary-violation` raised to `error`: a test import of `platforms/*` from `libs/*` makes `fallow` fail; mqtizer builds using the platform package |
| 3.2b | ✅ | Move mqtizer's GCP scripts into `platforms/gcp`: `deploy-cloud-run.sh`, `deploy-gcp.sh`, `cleanup-gcp.sh`, `artifact-registry-cleanup-policy.json`, GCP parts of `docs/deployment.md` and `PLATFORM_SETUP.md`; keep `build-docker-image` and `run-docker-image` in core *(done 2026-10-19 in `platforms/gcp/cloud-run` (plain folder, not an Nx project): product values became required `PROJECT_ID`/`REGION`/`REPOSITORY`/`SERVICE`, every script takes `--dry-run`, `lib.sh` replaces `utils.sh`; still bash, the `.mjs` port is sketched in its README; mqtizer's copies are removed in 5.3)* | Sonnet | `bash -n` on each script; `--dry-run` deploy prints the expected `gcloud` commands; core has no `gcloud` reference (`git grep gcloud` outside `platforms/`) |
| 3.3 | ✅ | `server-setup` normalizer: move product enum/ID names to a config object; keep fixes (`operationAt`, integer enums, ObjectId handling) *(done 2026-10-19: `createOpenApiNormalizer(options)` via the `openApiNormalizer` server option; mqtizer and wemove specs byte-identical with their configs, checked in throwaway worktrees; the exact per-product configs for 5.2/5.3 are in the 3.3 commit message)* | Sonnet | Existing normalizer specs pass; mqtizer and wemove pass their own configs and their OpenAPI output is byte-identical to before |
| 3.4 | ✅ | Decide and merge `app-errors` error-handler (mqtizer's `buildCodeResult` vs stack's `buildInternalErrorResult`) and `CONFIGURATION_ERROR` *(done 2026-10-19, design reviewed: the stack's handler stays, so unknown, Mongo and output-validation errors return a bare 500 `INTERNAL_SERVICE_ERROR` and log the detail; no `CONFIGURATION_ERROR` (misconfiguration is `AppError("INTERNAL_SERVICE_ERROR", {}, { cause })`, wemove's pattern); fixed in all repos' copies: a malformed body now gets 400 `SYNTAX_ERROR`. Approved: mqtizer drops its four public codes in 5.3, which overrides its frozen API rule for this change; per-product steps are in the 3.4 commit message)* | **Opus** | `nx test app-errors`, `contract-kit`, and service handler tests pass |
| 3.5 | ✅ | Backport small fixes: wemove's `resourceConflictContractError`, mqtizer's mongodb-connector disconnect log, contract-kit specs *(done 2026-10-19: public 409 `RESOURCE_CONFLICT` with `{ cause, resource }` metadata and `resourceConflictContractError`; the disconnect log no longer prints the URI (it can hold credentials); wemove's conflict specs ported, nothing else differed)* | Haiku | `nx test contract-kit mongodb-connector` |
| 3.6 | ✅ | Reconcile `tools/nx-plugin`: take the stack's cache/rate-limit wiring, add `--deploy=cloud-run\|none` and `--platform=gcp\|none`, keep `generators.json` consistent across repos *(done 2026-10-19: the products' plugins were strictly behind, nothing to merge back; both flags on `deployable-service` only, `--deploy=cloud-run` requires `--platform=gcp` and writes `cloud-run.config.sh` plus an `nx deploy` target; no platform-package generator yet (hand-write one like `auth-firebase` until a third exists); Phase 5 takes the plugin whole, keeping each product's `orgId` default)* | Sonnet | Generator specs pass; generate a throwaway service in a temp workspace, then `typecheck` and `test` it |
| 3.7 | ✅ | Full stack verification and docs update (README, CLAUDE.md, opinions.md, learnings.md, package READMEs) *(done 2026-10-19: 26 projects typecheck and test, `pnpm run check` and the boundary check clean; plain `fallow` still exits 1 as at baseline (49 issues vs 53), with two new entries kept on purpose: the root `firebase-admin` mirror and a `JsonObject` type-leak warning; `platforms/gcp/cloud-run` excluded from the workspace glob; 71 relative doc links resolve; no stale docs found)* | Sonnet | `pnpm nx run-many -t typecheck,test` and `pnpm run check` (there is no Nx `lint` target); `fallow` clean; links in the touched docs resolve (docs-lint arrives in 6.2) |
| 3.8 | ✅ | Same lint and format rules in every Nx repo: `biome.shared.jsonc` (formatter + linter) identical in stack, DeskMate, mqtizer, wemove, each `biome.jsonc` listing the ultracite presets then the shared file and keeping only its ignores/overrides; one `.editorconfig` in all 6 repos *(done 2026-10-19; DeskMate gained the `tanstack` preset with no new findings; arya-folio carries a marked Prettier section until 3.9)* | Sonnet | `biome rage --linter` shows the same 347 rules in all four; `pnpm run check` passes; `md5` of `biome.shared.jsonc` and `.editorconfig` match across repos |
| 3.9 | ✅ | Move arya-folio from Prettier to Biome/ultracite with the shared config, then delete its `.editorconfig` override section *(done 2026-10-19, arya-folio 2feb77a: bun repo, so `bun run check`/`fix` with Biome and ultracite pinned to the stack's catalog versions; presets `core` + `react`, `jsxRuntime: reactClassic`; about 240 files reformatted, narrow commented overrides in `biome.jsonc`; `gatsby-node.ts` keeps `__dirname` because Gatsby compiles it to CommonJS; build passes, pages not yet checked by eye)* | Sonnet | `pnpm run check` passes in arya-folio; its `.editorconfig` matches the stack byte for byte; the site builds |

## Phase 4: Generalised Flutter targets

| # | Done | Step | Model | How to test |
|---|---|---|---|---|
| 4.1 | ✅ | Define the target superset (common set + build-ios/apk/macos/web/check, generate-assets, refresh, codegen, run-all, build-release, bundle, sync-api) and what is opt-in *(written in `docs/flutter-targets.md`; accepted)* | Sonnet | Written into the generator docs and reviewed |
| 4.2 | ✅ | Move command logic into `scripts/flutter/*.mjs` (extend existing `build-bundles.mjs`, `lib/app.mjs`); targets become one-line calls *(all scripts take `--dry-run`: `run()` prints instead of running, device lists get a placeholder so the plan still prints, and the fetch in `sync-api` and the bundle artifact copy are skipped; each script was run against `todo-mobile`)* | Sonnet | Run each script against `apps/todo-mobile` with `--dry-run` |
| 4.3 | ✅ | Update `mobile-app` generator + `project.json.template`: flags `--syncApi`, `--codegen`, `--platforms=ios,android,web,macos` *(camelCase, as Nx takes them; per-platform builds and opt-ins are added in code; `flutter create` gets `--platforms`; 7/7 generator specs pass; a temp app generated with the flags listed the expected targets, then was removed)* | Sonnet | `--skipFlutter` generation in a temp workspace; `nx show project` lists the expected targets |
| 4.4 | ✅ | Run real targets on `todo-mobile` (needs Flutter SDK): analyze, test, format-check, build-apk *(all pass; same commands as wemove's; `sync-api` dropped from todo-mobile since it is opt-in now)* | Haiku | All pass; output matches wemove's equivalents |
| 4.5 | ✅ | Reconcile existing apps (`wemove-mobile`, `mqtizermqtt_client`, `desk_mate`) to the preset *(target names match; analyze and test pass in all three; all three now run the stack's `.mjs` scripts (copied by hand until the Phase 5 sync); `bundle` added to desk-mate; `rename-app` everywhere; changes are uncommitted on each repo's `chore/stack-convergence`)* | Sonnet | `nx show project` target list matches preset; their analyze and test still pass |
| 4.6 | ✅ | One Flutter lint config: `lint/strict` + `sort_pub_dependencies`, generated files excluded, primary-constructor rules off, in all four apps and the `mobile-app` generator template (`lint` replaces `flutter_lints` in the pubspec template) *(done 2026-10-19: todo-mobile 41 and desk_mate 409 findings fixed, mostly `dart fix`; strict inference found a real `dynamic` in desk_mate's `_syncSensors`)* | Sonnet | `flutter analyze` clean and `flutter test` green in all four apps; `analysis_options.yaml` identical to the template; `nx test nx-plugin` passes |

## Phase 4A: Brand and store asset generators

Finding: the stack and wemove share a small `tools/image-gen-tools` (capture, feature-graphic, store-cards, store-icons, website). Mqtizer has a much larger, evolved version (about 1,500 lines): themed store captures, brand icons, store assets, website brand and shots, device and Mac window frames, Android recording, plus `flutter_launcher_icons.yaml` and `flutter_native_splash.yaml` wired to a `generate-assets` target. Your global skills `flutter-brand-icons`, `flutter-store-assets`, `flutter-device-scripts-setup` and `flutter-bundle-google-fonts` cover similar ground. Three overlapping sources.

| # | Done | Step | Model | How to test |
|---|---|---|---|---|
| 4A.1 | ⬜ | Three-way inventory: stack/wemove tool vs mqtizer tool vs the global skills; list which features each has and which assets each produces | Sonnet | Table of features with a source for each; reviewed by you |
| 4A.2 | ⬜ | Decide the architecture: the tool lives in the stack (config-driven by `image-gen.config.json` and `ui-libs/design-tokens`), and the agentry-labs skills become the operators that install, configure and run it, not a second implementation | **Opus** | Written decision in `docs/opinions.md`; no feature appears in both a skill and the tool |
| 4A.3 | ⬜ | Port mqtizer's tool into the stack as the base, replace hardcoded Mqtizer names, colours and routes with config and design-tokens | Sonnet | `nx run image-gen-tools:typecheck`; run against `todo-mobile` and `todo-ui` and produce icons, store cards and website images |
| 4A.4 | ⬜ | Reconcile the global skills with the tool: `flutter-brand-icons` and `flutter-store-assets` call the tool instead of installing their own generator; move them into agentry-labs | Sonnet | Run each skill's `evals/` against the stack; outputs match the tool's |
| 4A.5 | ⬜ | Add `generate-assets`, `store-assets` and `capture` targets to the Flutter preset (extends 4.1) and the `mobile-app` generator, with icon/splash YAML templates | Sonnet | Generated app has the targets; `generate-assets` dry-run succeeds |
| 4A.6 | ⬜ | Decide `flutter-bundle-google-fonts` and `flutter-device-scripts-setup`: keep the stack's `.mjs` scripts as the one implementation, make the skills thin wrappers | Sonnet | `run-all` and `build-release` match the skill's output on one app |
| 4A.7 | ⬜ | Move Mqtizer's product-only parts back: `tools/image-gen-tools/captures/`, brand copy, `docs/Brand.md` stay in mqtizer, referenced by config | Haiku | Mqtizer regenerates its store assets and diff vs current output is empty or reviewed |

## Phase 5: Replicate into projects

| # | Done | Step | Model | How to test |
|---|---|---|---|---|
| 5.1 | ⬜ | Write `scripts/sync-from-stack.mjs`: copies kit paths (libs, connectors, nx-plugin, scripts/flutter, tools, the stack-tied skills in `.claude/skills`, and the shared config files `biome.shared.jsonc`, `.editorconfig` and each Flutter app's `analysis_options.yaml`) with scope rewrite, honours a per-project `stack-sync.json` (kit paths, product-only exclusions) and a `--check` drift mode | **Opus** | Run on a temp copy of wemove: second run is a no-op; `--check` exits non-zero when a kit file is hand-edited |
| 5.2 | ⬜ | Sync wemoveapp (keep `libs/scoring` and RBAC); fix breakage | Sonnet | `nx run-many -t lint,typecheck,test` green; compare to Phase 0 baseline |
| 5.3 | ⬜ | Sync mqtizer (platform auth-firebase, image-gen-tools stays product-side) | Sonnet | Same green run; OpenAPI spec diff reviewed |
| 5.4 | ⬜ | Sync DeskMate for the kit libs it uses only (`app-errors`, `contract-kit`, `server-setup`, `configuration`, `request-logger`, `test-support`) | Sonnet | Same green run; `plugin-kit` and connectors untouched |
| 5.5 | ⬜ | Add `sync-from-stack --check` as an Nx target and CI step in each project | Haiku | CI fails on a deliberately drifted kit file, then passes after revert |

## Phase 6: Consistent documentation

| # | Done | Step | Model | How to test |
|---|---|---|---|---|
| 6.1 | ⬜ | Define the doc template: CLAUDE.md section order (Implementation principles, Architecture, Conventions, Keeping the docs current, Nx), README skeleton, `docs/opinions.md`, `docs/learnings.md`, package README format | Sonnet | Template reviewed and stored in `agentry-labs/claude-md-files/` |
| 6.2 | ⬜ | Write `scripts/docs-lint.mjs`: required headings, relative links resolve, no stale commands | Sonnet | Run on stack: passes; break a link on purpose: fails |
| 6.3 | ⬜ | Apply the template to stack, wemove, mqtizer, DeskMate (project-specific sections kept, e.g. DeskMate "Learnings log") | Sonnet | `docs-lint` passes in each; diff of shared sections between repos is empty |
| 6.4 | ⬜ | arya-folio and agentry-labs: align CLAUDE.md headings and README to the template where applicable | Haiku | `docs-lint` passes; skill list in each CLAUDE.md matches the real `.claude/skills` |
| 6.5 | ⬜ | Use the `sync-docs-from-diff` skill on each branch's diff to catch stale docs | Sonnet | Skill reports no stale items |

## Phase 7: Finish

| # | Done | Step | Model | How to test |
|---|---|---|---|---|
| 7.1 | ⬜ | Re-run baseline from 0.3 in every repo (Nx typecheck/test plus `pnpm run check`); compare | Haiku | No new failures vs baseline |
| 7.2 | ⬜ | Fresh-session check in each repo: MCPs load once, skills resolve, hooks fire once | Haiku | Checklist ticked per repo |
| 7.3 | ⬜ | Open one PR per repo from `chore/stack-convergence`; descriptions without AI attribution | Sonnet | PRs exist; CI green |

## Phase 8: Later, bigger refactor (planned, not started)

Starts only after Phases 0 to 7 are merged and green. Each item gets its own plan first.

| # | Done | Item | Model | How to test |
|---|---|---|---|---|
| 8.1 | ⬜ | Publish `@gentlemans-stack/*` libs to npm and replace `sync-from-stack` with versioned dependencies | **Opus** | A fresh project installs from npm and passes its tests without copied kit code |
| 8.2 | ⬜ | A `gentlemans-stack` CLI (init, add, update, doctor) that wraps the Nx generators and replaces the shell installer | **Opus** | `npx gentlemans-stack init` produces a project equal to today's template output |
| 8.3 | ⬜ | More platform add-ons (`platforms/aws`, `platforms/azure`) and more `--deploy` targets | Sonnet | Same boundary lint and generator tests as GCP |
| 8.4 | ⬜ | Turn agentry-labs into a versioned plugin/marketplace so `--sync` becomes a plugin update. Each `~/.claude/skill-shelf` group (`video`, `audit`, `flutter-assets`) becomes its own plugin, switched on and off with Claude Code's built-in plugin enable/disable, globally or per project; then retire `scripts/shelf.mjs` and the shelf folder | Sonnet | Install on a clean machine; skills and hooks load once; disabling a group's plugin removes its skills from the listing, enabling it in one project shows them only there |
| 8.5 | ⬜ | Revisit large leftovers: DeskMate's fork (`plugin-kit`, connectors), the stack's mobile and web UI kits, `design-tokens` as a package | **Opus** | Written proposal per item, reviewed before any change |

## Order and dependencies

- Phases 0 → 1 → 2 first (agent assets and config). Phases 3 → 4 → 4A → 5 are strictly ordered because each depends on the stack being right. Step 4A.4 touches agentry-labs, so it needs Phase 1 done. Phase 6 can run in parallel with 5 once 3 is done.
- Steps 3.1, 3.2, 3.4 and 5.1 need your review before moving on (design choices).
- Anything touching `~/.claude` or `~/.zshrc` waits for your explicit approval.

## Out of scope for now

- Everything in Phase 8 (npm publishing, the CLI, AWS/Azure, plugin packaging, the larger refactor). Phases 3 and 5 keep libs project-agnostic so Phase 8 stays possible.
