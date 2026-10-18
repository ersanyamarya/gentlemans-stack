# Stack convergence plan

Goal: gentlemans-stack is the single boilerplate source. Kit code (libs, connectors, nx-plugin, scripts, docs style) is replicated into every project from it. agentry-labs owns every agent asset (skills, rules, hooks, global config). Each project keeps only its own CLAUDE.md, product skills and product code. npm publishing is out of scope for now.

Branch in every repo before any change: `chore/stack-convergence`, cut from `main`.
Repos: gentlemans-stack, agentry-labs, DeskMate, mqtizer (mqtizermqtt_client), wemoveapp, arya-folio. (`ersanyamarya` is a profile repo, untouched.)

## Checklist

Source of truth for progress. Tick a step only after its test in the tables below has passed.


**Phase 0: Safety and baseline**

- [x] 0.1 Check each repo's working tree is clean; stash or commit nothing without asking (Haiku)
- [x] 0.2 Create chore/stack-convergence from main in all 6 repos (Haiku)
- [x] 0.3 Record baseline: pnpm nx run-many -t lint,typecheck,test in stack, DeskMate, mqtizer, wemove; skill validate i... (Haiku)
- [ ] 0.4 CONTEXT7_API_KEY is exported in ~/.zshrc (done). Still to do: rotate the old key that is written in plaintext ... (you) (key exported; rotating the old key is still open)
- [x] 0.5 Copy this plan into gentlemans-stack/docs/convergence-plan.md (Haiku)

**Phase 1: agentry-labs becomes the agent-asset home**

- [x] 1.1 Script scripts/skill-drift.mjs: compares each skill across repos after normalising package scope and project n... (Sonnet)
- [x] 1.2 Merge generic skills into agentry-labs, taking the newest/best version: api-endpoints, service-handler-tests, ... (Sonnet)
- [x] 1.3 Merge Flutter skills: add-flutter-page, flutter-quality-gate, flutter-logging-strategy, flutter-sync-engine, f... (Sonnet) (repo skills done; the global flutter-* skills are reconciled in 4A.4)
- [x] 1.4 Add rules/ content (commit-attribution, context7 usage) and a manifest.json tagging each asset global, stack, ... (Sonnet)
- [x] 1.5 Add installer --sync mode (idempotent, --bundle global|stack|platform/gcp, --dry-run) (Sonnet)
- [x] 1.6 Add the global/ bundle: settings fragment, hook scripts, MCP entries, graft-hooks.cjs (Sonnet)
- [x] 1.7 Move global-only skills (hyperframes, ffmpeg, slop-auditor, flutter-brand-icons, ...) into agentry-labs, tagge... (Haiku) (scope narrowed by you: only the 4 own Flutter skills moved; hyperframes, ffmpeg, slop-auditor and other third-party skills stay in ~/.claude)

**Phase 2: Consistent MCP, settings and hooks**

- [x] 2.1 Global config (you approve): graft, context7 (key from $CONTEXT7_API_KEY), fallow, chrome-devtools, shadcn MCP... (Sonnet) (applied 2026-10-18: chrome-devtools, fallow, shadcn added, backups kept; context7 reads `${CONTEXT7_API_KEY}`, exported from `~/.zshenv` since `~/.zshrc` only loads in interactive shells and the desktop app never saw it; `claude mcp list` shows each server once with no missing-variable warning; revised the same day: fallow, chrome-devtools and shadcn moved back to project scope to cut per-session context, so only graft, context7 and context-mode stay global)
- [x] 2.2 Stack template: tracked .mcp.json with no secrets (project servers only), tracked .claude/settings.json with o... (Sonnet) (2026-10-18: `.mcp.json` un-ignored and tracked in stack, DeskMate, mqtizer, wemove, arya-folio with unpinned `npx -y <pkg>@latest` servers; fallow+shadcn everywhere, chrome-devtools where a web app exists (not wemove); mqtizer's own server loads its token via `node --env-file-if-exists=.env`; agentry-labs keeps none)
- [x] 2.3 Remove duplicated graft/context-mode/context7 entries and the vscode-copilot hooks from every repo's .mcp.json... (Haiku) (done in all 6 repos; agentry-labs' gitignored `.mcp.json` emptied 2026-10-18, its old context-mode/context7/chrome-devtools entries backed up in the session scratchpad; project-level fallow/shadcn/chrome-devtools entries removed after 2.1)
- [ ] 2.4 Remove copied .claude/helpers/graft-*.cjs from repos once global ones are used (Haiku) (revised: helpers are gitignored and written by `graft init`, so nothing to delete; see risk note)
- [x] 2.5 Document the global prerequisites (graft, context-mode, context7, env var) in stack README and CLAUDE.md (Sonnet)

- [x] 2.6 Shared project hooks: `pnpm run fix` after Write/Edit and a Flutter Stop hook (`scripts/agent-hooks/flutter-stop.mjs`, changed files only) in the stack, DeskMate, mqtizer and wemove (Sonnet) (tested on todo-mobile and the three apps)

- [x] 2.7 Graft: single global install (mise, latest), global statusLine, repos "unwired" so `graft init`/refresh stops re-adding hooks, graphs rebuilt in every repo (Sonnet) (done 2026-10-18: graft 0.23.0 via mise, npm-global removed, global shims and statusLine refreshed, six repos unwired, graphs rebuilt; backups in the session scratchpad)

**Phase 3: Stack kit convergence (code)**

- [ ] 3.1 Reconcile libs/auth: mqtizer's typed TClaims + authenticateRequest as base, fold in wemove's provider-chain an... (Opus)
- [ ] 3.2 Add the platforms/ layer: platforms/gcp/auth-firebase (Firebase provider, firebase-admin) and platforms/gcp/cl... (Opus)
- [ ] 3.2b Move mqtizer's GCP scripts into platforms/gcp: deploy-cloud-run.sh, deploy-gcp.sh, cleanup-gcp.sh, artifact-re... (Sonnet)
- [ ] 3.3 server-setup normalizer: move product enum/ID names to a config object; keep fixes (operationAt, integer enums... (Sonnet)
- [ ] 3.4 Decide and merge app-errors error-handler (mqtizer's buildCodeResult vs stack's buildInternalErrorResult) and ... (Opus)
- [ ] 3.5 Backport small fixes: wemove's resourceConflictContractError, mqtizer's mongodb-connector disconnect log, cont... (Haiku)
- [ ] 3.6 Reconcile tools/nx-plugin: take the stack's cache/rate-limit wiring, add --deploy=cloud-run|none and --platfor... (Sonnet)
- [ ] 3.7 Full stack verification and docs update (README, CLAUDE.md, opinions.md, learnings.md, package READMEs) (Sonnet)

**Phase 4: Generalised Flutter targets**

- [ ] 4.1 Define the target superset (common set + build-ios/apk/macos/web/check, generate-assets, refresh, codegen, run... (Sonnet)
- [ ] 4.2 Move command logic into scripts/flutter/*.mjs (extend existing build-bundles.mjs, lib/app.mjs); targets become... (Sonnet)
- [ ] 4.3 Update mobile-app generator + project.json.template: flags --sync-api, --codegen, --platforms=ios,android,web,... (Sonnet)
- [ ] 4.4 Run real targets on todo-mobile (needs Flutter SDK): analyze, test, format-check, build-apk (Haiku)
- [ ] 4.5 Reconcile existing apps (wemove-mobile, mqtizermqtt_client, desk_mate) to the preset (Sonnet)

**Phase 4A: Brand and store asset generators**

- [ ] 4A.1 Three-way inventory: stack/wemove tool vs mqtizer tool vs the global skills; list which features each has and ... (Sonnet)
- [ ] 4A.2 Decide the architecture: the tool lives in the stack (config-driven by image-gen.config.json and ui-libs/desig... (Opus)
- [ ] 4A.3 Port mqtizer's tool into the stack as the base, replace hardcoded Mqtizer names, colours and routes with confi... (Sonnet)
- [ ] 4A.4 Reconcile the global skills with the tool: flutter-brand-icons and flutter-store-assets call the tool instead ... (Sonnet)
- [ ] 4A.5 Add generate-assets, store-assets and capture targets to the Flutter preset (extends 4.1) and the mobile-app g... (Sonnet)
- [ ] 4A.6 Decide flutter-bundle-google-fonts and flutter-device-scripts-setup: keep the stack's .mjs scripts as the one ... (Sonnet)
- [ ] 4A.7 Move Mqtizer's product-only parts back: tools/image-gen-tools/captures/, brand copy, docs/Brand.md stay in mqt... (Haiku)

**Phase 5: Replicate into projects**

- [ ] 5.1 Write scripts/sync-from-stack.mjs: copies kit paths (libs, connectors, nx-plugin, scripts/flutter, tools) with... (Opus)
- [ ] 5.2 Sync wemoveapp (keep libs/scoring and RBAC); fix breakage (Sonnet)
- [ ] 5.3 Sync mqtizer (platform auth-firebase, image-gen-tools stays product-side) (Sonnet)
- [ ] 5.4 Sync DeskMate for the kit libs it uses only (app-errors, contract-kit, server-setup, configuration, request-lo... (Sonnet)
- [ ] 5.5 Add sync-from-stack --check as an Nx target and CI step in each project (Haiku)

**Phase 6: Consistent documentation**

- [ ] 6.1 Define the doc template: CLAUDE.md section order (Implementation principles, Architecture, Conventions, Keepin... (Sonnet)
- [ ] 6.2 Write scripts/docs-lint.mjs: required headings, relative links resolve, no stale commands (Sonnet)
- [ ] 6.3 Apply the template to stack, wemove, mqtizer, DeskMate (project-specific sections kept, e.g. DeskMate "Learnin... (Sonnet)
- [ ] 6.4 arya-folio and agentry-labs: align CLAUDE.md headings and README to the template where applicable (Haiku)
- [ ] 6.5 Use the sync-docs-from-diff skill on each branch's diff to catch stale docs (Sonnet)

**Phase 7: Finish**

- [ ] 7.1 Re-run baseline from 0.3 in every repo; compare (Haiku)
- [ ] 7.2 Fresh-session check in each repo: MCPs load once, skills resolve, hooks fire once (Haiku)
- [ ] 7.3 Open one PR per repo from chore/stack-convergence; descriptions without AI attribution (Sonnet)

**Phase 8: Later, bigger refactor (planned, not started)**

- [ ] 8.1 Publish @gentlemans-stack/* libs to npm and replace sync-from-stack with versioned dependencies (Opus)
- [ ] 8.2 A gentlemans-stack CLI (init, add, update, doctor) that wraps the Nx generators and replaces the shell install... (Opus)
- [ ] 8.3 More platform add-ons (platforms/aws, platforms/azure) and more --deploy targets (Sonnet)
- [ ] 8.4 Turn agentry-labs into a versioned plugin/marketplace so --sync becomes a plugin update; each skill-shelf group becomes a plugin and `scripts/shelf.mjs` is retired (Sonnet)
- [ ] 8.5 Revisit large leftovers: DeskMate's fork (plugin-kit, connectors), the stack's mobile and web UI kits, design-... (Opus)

---

## Model rules

- **Haiku 5.5**: mechanical, scripted or verification work (branching, moving files, running checks, grep-and-replace).
- **Sonnet 5.5**: implementation and merging where the design is already decided.
- **Opus 5.5**: only where two diverged designs must be reconciled or a boundary is designed (auth, platforms layer, error handler, sync mechanism).

Commit rule: no AI attribution lines in commits or PRs (your global rule overrides the harness reminder).

---

## Phase 0: Safety and baseline

| # | Step | Model | How to test |
|---|---|---|---|
| 0.1 | Check each repo's working tree is clean; stash or commit nothing without asking | Haiku | `git status --porcelain` is empty in all 6 repos |
| 0.2 | Create `chore/stack-convergence` from `main` in all 6 repos | Haiku | `git branch --show-current` prints the branch in each |
| 0.3 | Record baseline: `pnpm nx run-many -t lint,typecheck,test` in stack, DeskMate, mqtizer, wemove; `skill validate` in agentry-labs; save results to `docs/learnings.md` notes | Haiku | Baseline pass/fail list saved; known failures noted so they aren't blamed on us |
| 0.4 | `CONTEXT7_API_KEY` is exported in `~/.zshrc` (done). Still to do: rotate the old key that is written in plaintext in some `.mcp.json` files | you | `echo ${CONTEXT7_API_KEY:+set}` prints `set` in a new shell |
| 0.5 | Copy this plan into `gentlemans-stack/docs/convergence-plan.md` | Haiku | File exists on the stack branch |

## Phase 1: agentry-labs becomes the agent-asset home

**Finding after 1.1 (changes how 1.2 and 1.3 work).** After normalising project names, most skill differences are product examples (Todo vs Squad vs Template), product-specific auth (Firebase, RBAC) and older pre-stack text in mqtizer's Flutter skills. The stack's copies are already the generic ones, so the stack version is the canonical base. Steps 1.2 and 1.3 therefore harvest only genuinely generic improvements from mqtizer and wemove, and move the product-specific parts into per-project override files (proposed: `.claude/skill-overrides/<skill>.md`, which the canonical skill reads when present). Decision (you): skills tied to gentlemans-stack layers or generators (api-endpoints, service-handler-tests, domain-repository-tests, app-errors, library-adapter-tests, email-templates, add-flutter-page, flutter-quality-gate, flutter-sync-engine, shadcn, script-writer, sync-docs-from-diff) live only in the stack's `.claude/skills` and reach projects through the Phase 5 sync (5.1 must include `.claude/skills` in the kit paths). agentry-labs keeps only generic skills in four bundles: `global`, `flutter`, `mongodb`, `web`; shadcn, sync-docs-from-diff and flutter-quality-gate were rewritten generically and moved to agentry-labs (the stack keeps their stack facts in CLAUDE.md "Skill hand-offs"); Nx and pnpm-workspace skills (nx-workspace, link-workspace-packages) also live only in the stack. No override files. Skills are generalised instead: reference-resource note, `<scope>`/`<app>` placeholders, skill-dir script paths; auth/RBAC-intent testing guidance returns with 3.1, Firebase testing guidance goes into the `platforms/gcp` bundle (3.2), and project policy (such as mqtizer's frozen API surface) goes in that project's CLAUDE.md.

| # | Step | Model | How to test |
|---|---|---|---|
| 1.1 | Script `scripts/skill-drift.mjs`: compares each skill across repos after normalising package scope and project names | Sonnet | Lists the 24 shared skill names; identical ones report zero diff |
| 1.2 | Merge generic skills into agentry-labs, taking the newest/best version: `api-endpoints`, `service-handler-tests`, `domain-repository-tests`, `app-errors`, `email-templates`, `library-adapter-tests`, `sync-docs-from-diff`, `script-writer`, `generate-commit-message` | Sonnet | agentry-labs CI "validates every skill"; re-run 1.1 against the merged copy shows only intentional diffs |
| 1.3 | Merge Flutter skills: `add-flutter-page`, `flutter-quality-gate`, `flutter-logging-strategy`, `flutter-sync-engine`, `flutter-lib-refactor`, plus the global flutter-* skills | Sonnet | Validator passes; each skill's referenced paths resolve in `todo-mobile` |
| 1.4 | Add `rules/` content (commit-attribution, context7 usage) and a `manifest.json` tagging each asset `global`, `stack`, `platform:<name>` or `project:<repo>` | Sonnet | `install.sh --list` shows every asset with its tag |
| 1.5 | Add installer `--sync` mode (idempotent, `--bundle global|stack|platform/gcp`, `--dry-run`) | Sonnet | Install into a temp `HOME`: run twice, second run reports no changes |
| 1.6 | Add the `global/` bundle: settings fragment, hook scripts, MCP entries, `graft-hooks.cjs` | Sonnet | Dry-run into temp HOME produces valid JSON that `claude` loads without errors |
| 1.7 | Move global-only skills (hyperframes, ffmpeg, slop-auditor, flutter-brand-icons, ...) into agentry-labs, tagged `global` | Haiku | Manifest count equals `~/.claude/skills` count; nothing lost |

## Phase 2: Consistent MCP, settings and hooks

| # | Step | Model | How to test |
|---|---|---|---|
| 2.1 | Global config (you approve): graft, context7 (key from `$CONTEXT7_API_KEY`), fallow, chrome-devtools, shadcn MCPs; context-mode plugin; graft hooks | Sonnet | `claude mcp list` shows each once; new session shows graft/context-mode instructions once |
| 2.2 | Stack template: tracked `.mcp.json` with no secrets (project servers only), tracked `.claude/settings.json` with only project hooks (format on edit, Nx plugin, sandbox) | Sonnet | `git grep -i 'ctx7sk'` finds nothing; `.mcp.json` valid JSON |
| 2.3 | Remove duplicated graft/context-mode/context7 entries and the `vscode-copilot` hooks from every repo's `.mcp.json` and `settings.json`; keep Flutter/format hooks and project-only MCPs (mqtizer, playwright, netlify) | Haiku | In each repo a session loads each MCP once; hook output appears once per event |
| 2.4 | Remove copied `.claude/helpers/graft-*.cjs` from repos once global ones are used | Haiku | Graft status line and hooks still work in a fresh session |
| 2.6 | Shared project hooks: `pnpm run fix` after Write/Edit and one Flutter Stop hook script in the stack, replacing the hand-written per-app versions in mqtizer and wemove and added to DeskMate | Sonnet | On `todo-mobile` and each app: add an unformatted `.dart` file, run the script; it formats and fixes only that file, reports analyzer issues, exits 0 and touches no other file |
| 2.7 | Graft single source: upgrade graft via mise and remove the stale npm-global 0.18.0; re-bake the global hook shim; add graft's statusLine to the global settings; per repo delete the ignored `.claude/helpers/graft-*.cjs` and `graft/.cache/wiring-stamp.json` and drop `statusLine`/`subagentStatusLine` from the tracked `settings.json`, so graft's wiring refresh sees no wired host; run `graft build` in each repo | Sonnet | `graft --version` shows the new version everywhere; start a session in each repo: hooks and statusline fire once, no `.claude/helpers` or `.mcp.json` reappears, `git status` stays clean; `graft check` passes in all repos |
| 2.5 | Document the global prerequisites (graft, context-mode, context7, env var) in stack README and CLAUDE.md | Sonnet | New-machine checklist in README is followable end to end |

## Phase 3: Stack kit convergence (code)

Work in gentlemans-stack first; each step ends with that repo green.

| # | Step | Model | How to test |
|---|---|---|---|
| 3.1 | Reconcile `libs/auth`: mqtizer's typed `TClaims` + `authenticateRequest` as base, fold in wemove's provider-chain and access-token design; keep RBAC/squads in wemove | **Opus** | `nx test auth`; both mqtizer and wemove auth specs ported and pass against the stack lib |
| 3.2 | Add the `platforms/` layer: `platforms/gcp/auth-firebase` (Firebase provider, `firebase-admin`) and `platforms/gcp/cloud-run`; Nx boundary rule "core never imports platforms"; rewrite the opinions.md and CLAUDE.md layer text | **Opus** | A test import of `platforms/*` from `libs/*` fails lint; mqtizer builds using the platform package |
| 3.2b | Move mqtizer's GCP scripts into `platforms/gcp`: `deploy-cloud-run.sh`, `deploy-gcp.sh`, `cleanup-gcp.sh`, `artifact-registry-cleanup-policy.json`, GCP parts of `docs/deployment.md` and `PLATFORM_SETUP.md`; keep `build-docker-image` and `run-docker-image` in core | Sonnet | `bash -n` on each script; `--dry-run` deploy prints the expected `gcloud` commands; core has no `gcloud` reference (`git grep gcloud` outside `platforms/`) |
| 3.3 | `server-setup` normalizer: move product enum/ID names to a config object; keep fixes (`operationAt`, integer enums, ObjectId handling) | Sonnet | Existing normalizer specs pass; mqtizer and wemove pass their own configs and their OpenAPI output is byte-identical to before |
| 3.4 | Decide and merge `app-errors` error-handler (mqtizer's `buildCodeResult` vs stack's `buildInternalErrorResult`) and `CONFIGURATION_ERROR` | **Opus** | `nx test app-errors`, `contract-kit`, and service handler tests pass |
| 3.5 | Backport small fixes: wemove's `resourceConflictContractError`, mqtizer's mongodb-connector disconnect log, contract-kit specs | Haiku | `nx test contract-kit mongodb-connector` |
| 3.6 | Reconcile `tools/nx-plugin`: take the stack's cache/rate-limit wiring, add `--deploy=cloud-run|none` and `--platform=gcp|none`, keep `generators.json` consistent across repos | Sonnet | Generator specs pass; generate a throwaway service in a temp workspace, then `typecheck` and `test` it |
| 3.7 | Full stack verification and docs update (README, CLAUDE.md, opinions.md, learnings.md, package READMEs) | Sonnet | `nx run-many -t lint,typecheck,test`; `fallow` clean; docs-lint (Phase 6) passes |

## Phase 4: Generalised Flutter targets

| # | Step | Model | How to test |
|---|---|---|---|
| 4.1 | Define the target superset (common set + build-ios/apk/macos/web/check, generate-assets, refresh, codegen, run-all, build-release, bundle, sync-api) and what is opt-in | Sonnet | Written into the generator docs and reviewed |
| 4.2 | Move command logic into `scripts/flutter/*.mjs` (extend existing `build-bundles.mjs`, `lib/app.mjs`); targets become one-line calls | Sonnet | Run each script against `apps/todo-mobile` with `--dry-run` |
| 4.3 | Update `mobile-app` generator + `project.json.template`: flags `--sync-api`, `--codegen`, `--platforms=ios,android,web,macos` | Sonnet | `--skipFlutter` generation in a temp workspace; `nx show project` lists the expected targets |
| 4.4 | Run real targets on `todo-mobile` (needs Flutter SDK): analyze, test, format-check, build-apk | Haiku | All pass; output matches wemove's equivalents |
| 4.5 | Reconcile existing apps (`wemove-mobile`, `mqtizermqtt_client`, `desk_mate`) to the preset | Sonnet | `nx show project` target list matches preset; their analyze and test still pass |

## Phase 4A: Brand and store asset generators

Finding: the stack and wemove share a small `tools/image-gen-tools` (capture, feature-graphic, store-cards, store-icons, website). Mqtizer has a much larger, evolved version (about 1,500 lines): themed store captures, brand icons, store assets, website brand and shots, device and Mac window frames, Android recording, plus `flutter_launcher_icons.yaml` and `flutter_native_splash.yaml` wired to a `generate-assets` target. Your global skills `flutter-brand-icons`, `flutter-store-assets`, `flutter-device-scripts-setup` and `flutter-bundle-google-fonts` cover similar ground. Three overlapping sources.

| # | Step | Model | How to test |
|---|---|---|---|
| 4A.1 | Three-way inventory: stack/wemove tool vs mqtizer tool vs the global skills; list which features each has and which assets each produces | Sonnet | Table of features with a source for each; reviewed by you |
| 4A.2 | Decide the architecture: the tool lives in the stack (config-driven by `image-gen.config.json` and `ui-libs/design-tokens`), and the agentry-labs skills become the operators that install, configure and run it, not a second implementation | **Opus** | Written decision in `docs/opinions.md`; no feature appears in both a skill and the tool |
| 4A.3 | Port mqtizer's tool into the stack as the base, replace hardcoded Mqtizer names, colours and routes with config and design-tokens | Sonnet | `nx run image-gen-tools:typecheck`; run against `todo-mobile` and `todo-ui` and produce icons, store cards and website images |
| 4A.4 | Reconcile the global skills with the tool: `flutter-brand-icons` and `flutter-store-assets` call the tool instead of installing their own generator; move them into agentry-labs | Sonnet | Run each skill's `evals/` against the stack; outputs match the tool's |
| 4A.5 | Add `generate-assets`, `store-assets` and `capture` targets to the Flutter preset (extends 4.1) and the `mobile-app` generator, with icon/splash YAML templates | Sonnet | Generated app has the targets; `generate-assets` dry-run succeeds |
| 4A.6 | Decide `flutter-bundle-google-fonts` and `flutter-device-scripts-setup`: keep the stack's `.mjs` scripts as the one implementation, make the skills thin wrappers | Sonnet | `run-all` and `build-release` match the skill's output on one app |
| 4A.7 | Move Mqtizer's product-only parts back: `tools/image-gen-tools/captures/`, brand copy, `docs/Brand.md` stay in mqtizer, referenced by config | Haiku | Mqtizer regenerates its store assets and diff vs current output is empty or reviewed |

## Phase 5: Replicate into projects

| # | Step | Model | How to test |
|---|---|---|---|
| 5.1 | Write `scripts/sync-from-stack.mjs`: copies kit paths (libs, connectors, nx-plugin, scripts/flutter, tools) with scope rewrite, honours a per-project `stack-sync.json` (kit paths, product-only exclusions) and a `--check` drift mode | **Opus** | Run on a temp copy of wemove: second run is a no-op; `--check` exits non-zero when a kit file is hand-edited |
| 5.2 | Sync wemoveapp (keep `libs/scoring` and RBAC); fix breakage | Sonnet | `nx run-many -t lint,typecheck,test` green; compare to Phase 0 baseline |
| 5.3 | Sync mqtizer (platform auth-firebase, image-gen-tools stays product-side) | Sonnet | Same green run; OpenAPI spec diff reviewed |
| 5.4 | Sync DeskMate for the kit libs it uses only (`app-errors`, `contract-kit`, `server-setup`, `configuration`, `request-logger`, `test-support`) | Sonnet | Same green run; `plugin-kit` and connectors untouched |
| 5.5 | Add `sync-from-stack --check` as an Nx target and CI step in each project | Haiku | CI fails on a deliberately drifted kit file, then passes after revert |

## Phase 6: Consistent documentation

| # | Step | Model | How to test |
|---|---|---|---|
| 6.1 | Define the doc template: CLAUDE.md section order (Implementation principles, Architecture, Conventions, Keeping the docs current, Nx), README skeleton, `docs/opinions.md`, `docs/learnings.md`, package README format | Sonnet | Template reviewed and stored in `agentry-labs/claude-md-files/` |
| 6.2 | Write `scripts/docs-lint.mjs`: required headings, relative links resolve, no stale commands | Sonnet | Run on stack: passes; break a link on purpose: fails |
| 6.3 | Apply the template to stack, wemove, mqtizer, DeskMate (project-specific sections kept, e.g. DeskMate "Learnings log") | Sonnet | `docs-lint` passes in each; diff of shared sections between repos is empty |
| 6.4 | arya-folio and agentry-labs: align CLAUDE.md headings and README to the template where applicable | Haiku | `docs-lint` passes; skill list in each CLAUDE.md matches the real `.claude/skills` |
| 6.5 | Use the `sync-docs-from-diff` skill on each branch's diff to catch stale docs | Sonnet | Skill reports no stale items |

## Phase 7: Finish

| # | Step | Model | How to test |
|---|---|---|---|
| 7.1 | Re-run baseline from 0.3 in every repo; compare | Haiku | No new failures vs baseline |
| 7.2 | Fresh-session check in each repo: MCPs load once, skills resolve, hooks fire once | Haiku | Checklist ticked per repo |
| 7.3 | Open one PR per repo from `chore/stack-convergence`; descriptions without AI attribution | Sonnet | PRs exist; CI green |

## Phase 8: Later, bigger refactor (planned, not started)

Starts only after Phases 0 to 7 are merged and green. Each item gets its own plan first.

| # | Item | Model | How to test |
|---|---|---|---|
| 8.1 | Publish `@gentlemans-stack/*` libs to npm and replace `sync-from-stack` with versioned dependencies | **Opus** | A fresh project installs from npm and passes its tests without copied kit code |
| 8.2 | A `gentlemans-stack` CLI (init, add, update, doctor) that wraps the Nx generators and replaces the shell installer | **Opus** | `npx gentlemans-stack init` produces a project equal to today's template output |
| 8.3 | More platform add-ons (`platforms/aws`, `platforms/azure`) and more `--deploy` targets | Sonnet | Same boundary lint and generator tests as GCP |
| 8.4 | Turn agentry-labs into a versioned plugin/marketplace so `--sync` becomes a plugin update. Each `~/.claude/skill-shelf` group (`video`, `audit`, `flutter-assets`) becomes its own plugin, switched on and off with Claude Code's built-in plugin enable/disable, globally or per project; then retire `scripts/shelf.mjs` and the shelf folder | Sonnet | Install on a clean machine; skills and hooks load once; disabling a group's plugin removes its skills from the listing, enabling it in one project shows them only there |
| 8.5 | Revisit large leftovers: DeskMate's fork (`plugin-kit`, connectors), the stack's mobile and web UI kits, `design-tokens` as a package | **Opus** | Written proposal per item, reviewed before any change |

## Order and dependencies

- Phases 0 → 1 → 2 first (agent assets and config). Phases 3 → 4 → 4A → 5 are strictly ordered because each depends on the stack being right. Step 4A.4 touches agentry-labs, so it needs Phase 1 done. Phase 6 can run in parallel with 5 once 3 is done.
- Steps 3.1, 3.2, 3.4 and 5.1 need your review before moving on (design choices).
- Anything touching `~/.claude` or `~/.zshrc` waits for your explicit approval.

## Out of scope for now

- Everything in Phase 8 (npm publishing, the CLI, AWS/Azure, plugin packaging, the larger refactor). Phases 3 and 5 keep libs project-agnostic so Phase 8 stays possible.
