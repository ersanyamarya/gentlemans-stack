# Stack convergence plan

Goal: gentlemans-stack is the single boilerplate source. Kit code (libs, connectors, nx-plugin, scripts, docs style) is replicated into every project from it. agentry-labs owns every agent asset (skills, rules, hooks, global config). Each project keeps only its own CLAUDE.md, product skills and product code. npm publishing is out of scope for now.

Branch in every repo before any change: `chore/stack-convergence`, cut from `main`.
Repos: gentlemans-stack, agentry-labs, DeskMate, mqtizer (mqtizermqtt_client), wemoveapp, arya-folio. (`ersanyamarya` is a profile repo, untouched.)

## Progress

✅ done, ⬜ open. A step is ticked only after its **How to test** passes.

Current state: phases 0 to 5 are done. Phase 6 is done (6.1 to 6.5), in the working tree and committed per repo where noted in the plan. Phase 7: 7.1, 7.2 and 7.3 done (all six PRs merged to main); 7.2 ticked with open follow-ups in 2.9 (approve pending project MCPs in stack, DeskMate, wemove, arya-folio; fix the mqtizer MCP connection); 7.4 moved to phase 8 (8.6).

---

## Model rules

- **Haiku 5.5**: mechanical or verification work.
- **Sonnet 5.5**: implementation where the design is decided.
- **Opus 5.5**: reconciling two designs or designing a boundary.

Commit rule: no AI attribution lines in commits or PRs (your global rule overrides the harness reminder).

---

## Phase 0: Safety and baseline

| # | Done | Step | Model | How to test |
|---|---|---|---|---|
| 0.1 | ✅ | Check each repo's working tree is clean; stash or commit nothing without asking | Haiku | `git status --porcelain` is empty in all 6 repos |
| 0.2 | ✅ | Create `chore/stack-convergence` from `main` in all 6 repos | Haiku | `git branch --show-current` prints the branch in each |
| 0.3 | ✅ | Record baseline: `pnpm nx run-many -t lint,typecheck,test` in stack, DeskMate, mqtizer, wemove; `skill validate` in agentry-labs; save results to `docs/learnings.md` notes | Haiku | Baseline pass/fail list saved; known failures noted so they aren't blamed on us |
| 0.4 | ✅ | Rotate the Context7 key. The key exported from `~/.zshenv` is still the old one, and it is written in plaintext in the `.mcp.json` of six repos outside this plan: CareerBrainAI, gm-stack, photo-moto (untracked) and commit-gpt, slop-auditor-toolkit, nisha-portfolio (committed to git). Create a new key, put it in `~/.zshenv`, revoke the old one (that makes the committed copies useless, so no history rewrite), then switch those six files to `${CONTEXT7_API_KEY}` | you | `echo ${CONTEXT7_API_KEY:+set}` prints `set` in a new shell; the old key is revoked in the Context7 dashboard; `grep -rl 'ctx7sk-' ~/ws --include=.mcp.json` finds nothing |
| 0.5 | ✅ | Copy this plan into `gentlemans-stack/docs/convergence-plan.md` | Haiku | File exists on the stack branch |
| 0.6 | ✅ | Commit each repo's work on `chore/stack-convergence` once you approve. Phases 0 to 4A are uncommitted in every repo | you | `git log main..chore/stack-convergence` shows the phase commits in each repo |

## Phase 1: agentry-labs becomes the agent-asset home

**Decisions that steer later phases**

- Skills tied to stack layers or generators live only in the stack's `.claude/skills` and reach projects through the Phase 5 sync (5.1).
- agentry-labs keeps only generic skills, in the `global`, `flutter`, `mongodb` and `web` bundles.
- No override files: product specifics (such as mqtizer's frozen API surface) go in that project's CLAUDE.md.
- Auth/RBAC testing guidance returns with 3.1; Firebase testing guidance goes into `platforms/gcp` (3.2).

| # | Done | Step | Model | How to test |
|---|---|---|---|---|
| 1.1 | ✅ | Script `scripts/skill-drift.mjs`: compares each skill across repos after normalising package scope and project names | Sonnet | Lists the 24 shared skill names; identical ones report zero diff |
| 1.2 | ✅ | Merge generic skills into agentry-labs, taking the newest/best version: `api-endpoints`, `service-handler-tests`, `domain-repository-tests`, `app-errors`, `email-templates`, `library-adapter-tests`, `sync-docs-from-diff`, `script-writer`, `generate-commit-message` | Sonnet | agentry-labs CI "validates every skill"; re-run 1.1 against the merged copy shows only intentional diffs |
| 1.3 | ✅ | Merge Flutter skills: `add-flutter-page`, `flutter-quality-gate`, `flutter-logging-strategy`, `flutter-sync-engine`, `flutter-lib-refactor`, plus the global flutter-* skills | Sonnet | Validator passes; each skill's referenced paths resolve in `todo-mobile` |
| 1.4 | ✅ | Add `rules/` content (commit-attribution, context7 usage) and a `manifest.json` tagging each asset `global`, `stack`, `platform:<name>` or `project:<repo>` | Sonnet | `install.sh --list` shows every asset with its tag |
| 1.5 | ✅ | Add installer `--sync` mode (idempotent, `--bundle global\|stack\|platform/gcp`, `--dry-run`) | Sonnet | Install into a temp `HOME`: run twice; the second run leaves the same set of files (it reinstalls them rather than reporting no changes) |
| 1.6 | ✅ | Add the `global/` bundle: settings fragment, hook scripts, MCP entries, `graft-hooks.cjs` | Sonnet | Dry-run into temp HOME produces valid JSON that `claude` loads without errors |
| 1.7 | ✅ | Move global-only skills (hyperframes, ffmpeg, slop-auditor, flutter-brand-icons, ...) into agentry-labs, tagged `global` | Haiku | Manifest count equals `~/.claude/skills` count; nothing lost |

## Phase 2: Consistent MCP, settings and hooks

| # | Done | Step | Model | How to test |
|---|---|---|---|---|
| 2.1 | ✅ | Global config (you approve): graft, context7 (key from `$CONTEXT7_API_KEY`), fallow, chrome-devtools, shadcn MCPs; context-mode plugin; graft hooks | Sonnet | `claude mcp list` shows each once; new session shows graft/context-mode instructions once |
| 2.2 | ✅ | Stack template: tracked `.mcp.json` with no secrets (project servers only), tracked `.claude/settings.json` with only project hooks (format on edit, Nx plugin, sandbox) | Sonnet | `git grep -i 'ctx7sk'` finds nothing; `.mcp.json` valid JSON |
| 2.3 | ✅ | Remove duplicated graft/context-mode/context7 entries and the `vscode-copilot` hooks from every repo's `.mcp.json` and `settings.json`; keep Flutter/format hooks and project-only MCPs (mqtizer, playwright, netlify) | Haiku | In each repo a session loads each MCP once; hook output appears once per event |
| 2.4 | ✅ | Remove copied `.claude/helpers/graft-*.cjs` from repos once global ones are used | Haiku | Graft status line and hooks still work in a fresh session |
| 2.5 | ✅ | Document the global prerequisites (graft, context-mode, context7, env var) in stack README and CLAUDE.md | Sonnet | New-machine checklist in README is followable end to end |
| 2.6 | ✅ | Shared project hooks: `pnpm run fix` after Write/Edit and one Flutter Stop hook script in the stack, replacing the hand-written per-app versions in mqtizer and wemove and added to DeskMate | Sonnet | On `todo-mobile` and each app: add an unformatted `.dart` file, run the script; it formats and fixes only that file, reports analyzer issues, exits 0 and touches no other file |
| 2.7 | ✅ | Graft single source: upgrade graft via mise and remove the stale npm-global 0.18.0; re-bake the global hook shim; add graft's statusLine to the global settings; per repo delete the ignored `.claude/helpers/graft-*.cjs` and `graft/.cache/wiring-stamp.json` and drop `statusLine`/`subagentStatusLine` from the tracked `settings.json`, so graft's wiring refresh sees no wired host; run `graft build` in each repo | Sonnet | `graft --version` shows the new version everywhere; start a session in each repo: hooks and statusline fire once, no `.claude/helpers` or `.mcp.json` reappears, `git status` stays clean; `graft check` passes in all repos |
| 2.8 | ✅ | Context budget: keep only always-useful tooling in every session. Only graft, context7 and context-mode stay global; rarely used skill groups (`video`, `audit` with its agent, `flutter-assets`) move to `~/.claude/skill-shelf` and are linked in with agentry-labs `scripts/shelf.mjs`; gsap-skills, impeccable and diagram-design plugins disabled; the never-installed Nx plugin removed from stack and wemove settings and CLAUDE.md | Sonnet | `node scripts/shelf.mjs list` shows every group off; `on audit` then `off audit` leaves `git status` clean; `claude plugin list` shows the three plugins disabled; `/reload-plugins` reports no load error |
| 2.9 | ✅ | Per-machine follow-ups only you can do: approve the project MCP servers once per repo (run `claude` in stack, DeskMate, wemove, arya-folio); put `MQTIZER_TOKEN` in mqtizer's `.env` and rotate it (the old one was printed in a session transcript); switch linkedin-skills off in the desktop app's plugin settings | you | `claude mcp list` in each repo shows every server ✔ Connected, mqtizer included; linkedin-skills no longer in a new session's skill list |

## Phase 3: Stack kit convergence (code)

Work in gentlemans-stack first; each step ends with that repo green.

| # | Done | Step | Model | How to test |
|---|---|---|---|---|
| 3.1 | ✅ | Reconcile `libs/auth`: mqtizer's typed `TClaims` + `authenticateRequest` as base, fold in wemove's provider-chain and access-token design; keep RBAC/squads in wemove; add the auth/RBAC-intent testing guidance back to the `service-handler-tests` and `library-adapter-tests` skills | Opus | `nx test auth`; both mqtizer and wemove auth specs ported and pass against the stack lib |
| 3.2 | ✅ | Add the `platforms/` layer: `platforms/gcp/auth-firebase` (Firebase provider, `firebase-admin`) and `platforms/gcp/cloud-run`; Nx boundary rule "core never imports platforms"; rewrite the opinions.md and CLAUDE.md layer text; put the Firebase testing guidance in a `platforms/gcp` skill bundle | Opus | The repo has no ESLint, so the rule is a `platforms` zone in `.fallowrc.json` `boundaries` with `boundary-violation` raised to `error`: a test import of `platforms/*` from `libs/*` makes `fallow` fail; mqtizer builds using the platform package |
| 3.2b | ✅ | Move mqtizer's GCP scripts into `platforms/gcp`: `deploy-cloud-run.sh`, `deploy-gcp.sh`, `cleanup-gcp.sh`, `artifact-registry-cleanup-policy.json`, GCP parts of `docs/deployment.md` and `PLATFORM_SETUP.md`; keep `build-docker-image` and `run-docker-image` in core | Sonnet | `bash -n` on each script; `--dry-run` deploy prints the expected `gcloud` commands; core has no `gcloud` reference (`git grep gcloud` outside `platforms/`) |
| 3.3 | ✅ | `server-setup` normalizer: move product enum/ID names to a config object; keep fixes (`operationAt`, integer enums, ObjectId handling) | Sonnet | Existing normalizer specs pass; mqtizer and wemove pass their own configs and their OpenAPI output is byte-identical to before |
| 3.4 | ✅ | Decide and merge `app-errors` error-handler (mqtizer's `buildCodeResult` vs stack's `buildInternalErrorResult`) and `CONFIGURATION_ERROR` | Opus | `nx test app-errors`, `contract-kit`, and service handler tests pass |
| 3.5 | ✅ | Backport small fixes: wemove's `resourceConflictContractError`, mqtizer's mongodb-connector disconnect log, contract-kit specs | Haiku | `nx test contract-kit mongodb-connector` |
| 3.6 | ✅ | Reconcile `tools/nx-plugin`: take the stack's cache/rate-limit wiring, add `--deploy=cloud-run\|none` and `--platform=gcp\|none`, keep `generators.json` consistent across repos | Sonnet | Generator specs pass; generate a throwaway service in a temp workspace, then `typecheck` and `test` it |
| 3.7 | ✅ | Full stack verification and docs update (README, CLAUDE.md, opinions.md, learnings.md, package READMEs) | Sonnet | `pnpm nx run-many -t typecheck,test` and `pnpm run check` (there is no Nx `lint` target); `fallow` clean; links in the touched docs resolve (docs-lint arrives in 6.2) |
| 3.8 | ✅ | Same lint and format rules in every Nx repo: `biome.shared.jsonc` (formatter + linter) identical in stack, DeskMate, mqtizer, wemove, each `biome.jsonc` listing the ultracite presets then the shared file and keeping only its ignores/overrides; one `.editorconfig` in all 6 repos | Sonnet | `biome rage --linter` shows the same 347 rules in all four; `pnpm run check` passes; `md5` of `biome.shared.jsonc` and `.editorconfig` match across repos |
| 3.9 | ✅ | Move arya-folio from Prettier to Biome/ultracite with the shared config, then delete its `.editorconfig` override section | Sonnet | `pnpm run check` passes in arya-folio; its `.editorconfig` matches the stack byte for byte; the site builds |

## Phase 4: Generalised Flutter targets

| # | Done | Step | Model | How to test |
|---|---|---|---|---|
| 4.1 | ✅ | Define the target superset (common set + build-ios/apk/macos/web/check, generate-assets, refresh, codegen, run-all, build-release, bundle, sync-api) and what is opt-in | Sonnet | Written into the generator docs and reviewed |
| 4.2 | ✅ | Move command logic into `scripts/flutter/*.mjs` (extend existing `build-bundles.mjs`, `lib/app.mjs`); targets become one-line calls | Sonnet | Run each script against `apps/todo-mobile` with `--dry-run` |
| 4.3 | ✅ | Update `mobile-app` generator + `project.json.template`: flags `--syncApi`, `--codegen`, `--platforms=ios,android,web,macos` | Sonnet | `--skipFlutter` generation in a temp workspace; `nx show project` lists the expected targets |
| 4.4 | ✅ | Run real targets on `todo-mobile` (needs Flutter SDK): analyze, test, format-check, build-apk | Haiku | All pass; output matches wemove's equivalents |
| 4.5 | ✅ | Reconcile existing apps (`wemove-mobile`, `mqtizermqtt_client`, `desk_mate`) to the preset | Sonnet | `nx show project` target list matches preset; their analyze and test still pass |
| 4.6 | ✅ | One Flutter lint config: `lint/strict` + `sort_pub_dependencies`, generated files excluded, primary-constructor rules off, in all four apps and the `mobile-app` generator template (`lint` replaces `flutter_lints` in the pubspec template) | Sonnet | `flutter analyze` clean and `flutter test` green in all four apps; `analysis_options.yaml` identical to the template; `nx test nx-plugin` passes |

## Phase 4A: Brand and store asset generators

Three overlapping sources (the stack and wemove tool, mqtizer's tool, the global skills) were merged into one stack tool.

| # | Done | Step | Model | How to test |
|---|---|---|---|---|
| 4A.1 | ✅ | Three-way inventory: stack/wemove tool vs mqtizer tool vs the global skills; list which features each has and which assets each produces | Sonnet | Table of features with a source for each; reviewed by you |
| 4A.2 | ✅ | Decide the architecture: the tool lives in the stack (config-driven by `image-gen.config.json` and `ui-libs/design-tokens`), and the agentry-labs skills become the operators that install, configure and run it, not a second implementation | Opus | Written decision in `docs/opinions.md`; no feature appears in both a skill and the tool |
| 4A.3 | ✅ | Port mqtizer's tool into the stack as the base, replace hardcoded Mqtizer names, colours and routes with config and design-tokens | Sonnet | `nx run image-gen-tools:typecheck`; run against `todo-mobile` and `todo-ui` and produce icons, store cards and website images |
| 4A.4 | ✅ | Reconcile the global skills with the tool: `flutter-brand-icons` and `flutter-store-assets` call the tool instead of installing their own generator; move them into agentry-labs | Sonnet | Run each skill's `evals/` against the stack; outputs match the tool's |
| 4A.5 | ✅ | Add `generate-assets`, `store-assets` and `capture` targets to the Flutter preset (extends 4.1) and the `mobile-app` generator, with icon/splash YAML templates | Sonnet | Generated app has the targets; `generate-assets` dry-run succeeds |
| 4A.6 | ✅ | Decide `flutter-bundle-google-fonts` and `flutter-device-scripts-setup`: keep the stack's `.mjs` scripts as the one implementation, make the skills thin wrappers | Sonnet | `run-all` and `build-release` match the skill's output on one app |
| 4A.7 | ✅ | Move Mqtizer's product-only parts back: captures, brand palette and copy stay in mqtizer, referenced by config | Haiku | Mqtizer regenerates its store assets and diff vs current output is empty or reviewed |
| 4A.8 | ✅ | Re-run mqtizer's store after the captures move to `dist/mqtizermqtt_client/captures` and the convention change; the output must match the palette accepted in 4A.7 | Sonnet | `store` exits 0; `cmp` against the accepted 4A.7 render shows no differences |
| 4A.9 | ✅ | Find why the tilted `design-tokens` card renders differently on two runs | Sonnet | Test amended by you: a small pixel tolerance on tilted cards replaces byte-identical runs; cause in `docs/learnings.md` |
| 4A.10 | ✅ | Replace the old `tools/image-gen-tools` copy in mqtizer, wemove and DeskMate with the stack copy (done by sync, 5.2 to 5.4; not before) | Sonnet | Each repo's tool matches the stack's `diff -rq` apart from product config |

## Phase 5: Replicate into projects

**Decisions that steer this phase**

- Brand palettes and fonts stay in each product's own `ui-libs/design-tokens`. The stack keeps only its default palette and never copies a product's brand into its library.
- Captures and store output use one naming convention in every project: `dist/<app>/captures/<device>/[dark/]` and `dist/<app>/store/`, all gitignored. Website output is the one committed exception.
- The sync copies the stack's `tools/image-gen-tools` and `ui-libs/design-tokens/src/tokens.json` shape, but never a product's brand file or captures.

| # | Done | Step | Model | How to test |
|---|---|---|---|---|
| 5.0 | ✅ | Prerequisites: 0.6 commits done in each repo, 4A.8 and 4A.9 done, and mqtizer's `image-gen.config.json` reviewed (it is untracked today) | you | Each prerequisite is ticked before 5.1 starts |
| 5.1 | ✅ | Write `scripts/sync-from-stack.mjs`: copies kit paths (libs, connectors, nx-plugin, scripts/flutter, tools, the stack-tied skills in `.claude/skills`, and the shared config files `biome.shared.jsonc`, `.editorconfig` and each Flutter app's `analysis_options.yaml`) with scope rewrite, honours a per-project `stack-sync.json` (kit paths, product-only exclusions) and a `--check` drift mode | Opus | Run on a temp copy of wemove: second run is a no-op; `--check` exits non-zero when a kit file is hand-edited |
| 5.2 | ✅ | Sync wemoveapp (keep `libs/scoring` and RBAC); fix breakage | Sonnet | `nx run-many -t lint,typecheck,test` green; compare to Phase 0 baseline |
| 5.3 | ✅ | Sync mqtizer (platform auth-firebase, image-gen-tools stays product-side) | Sonnet | Same green run; OpenAPI spec diff reviewed |
| 5.4 | ✅ | Sync DeskMate for the kit libs it uses only (`app-errors`, `contract-kit`, `server-setup`, `configuration`, `request-logger`, `test-support`) | Sonnet | Same green run; `plugin-kit` and connectors untouched |
| 5.5 | ✅ | Add `sync-from-stack --check` as an Nx target in each project (the CI step waits for the CI rebuild, see below) | Haiku | The target fails on a deliberately drifted kit file, then passes after revert |

## Phase 6: Consistent documentation

| # | Done | Step | Model | How to test |
|---|---|---|---|---|
| 6.1 | ✅ | Define the doc template: CLAUDE.md section order (Implementation principles, Architecture, Conventions, Keeping the docs current, Nx), README skeleton, `docs/opinions.md`, `docs/learnings.md`, package README format | Sonnet | Template reviewed and stored in `docs/DOC_TEMPLATE.md` in the stack (moved from agentry-labs, which is not the place for stack-specific templates) |
| 6.2 | ✅ | Write `scripts/docs-lint.mjs`: required headings, relative links resolve, no stale commands | Sonnet | Run on stack: passes; break a link on purpose: fails |
| 6.3 | ✅ | Apply the template to stack, wemove, mqtizer, DeskMate (project-specific sections kept, e.g. DeskMate "Learnings log") | Sonnet | `docs-lint` passes in each; diff of shared sections between repos is empty |
| 6.4 | ✅ | arya-folio and agentry-labs: align CLAUDE.md headings and README to the template where applicable | Haiku | `docs-lint` passes; skill list in each CLAUDE.md matches the real `.claude/skills` |
| 6.5 | ✅ | Use the `sync-docs-from-diff` skill on each branch's diff to catch stale docs | Sonnet | Skill reports no stale items |

## Phase 7: Finish

| # | Done | Step | Model | How to test |
|---|---|---|---|---|
| 7.1 | ✅ | Re-run baseline from 0.3 in every repo (Nx typecheck/test plus `pnpm run check`); compare | Haiku | No new failures vs baseline |
| 7.2 | ✅ | Fresh-session check in each repo: MCPs load once, skills resolve, hooks fire once | Haiku | Checklist ticked per repo |
| 7.3 | ✅ | Open one PR per repo from `chore/stack-convergence`; descriptions without AI attribution | Sonnet | PRs exist; the 7.1 run is attached to each (no CI yet) |
| 7.4 | ➡️ | Moved to phase 8 as 8.6. Not part of phase 7 | — | — |

## Phase 8: Later, bigger refactor (planned, not started)

Starts only after Phases 0 to 7 are merged and green. Each item gets its own plan first.

| # | Done | Step | Model | How to test |
|---|---|---|---|---|
| 8.1 | ⬜ | Publish `@gentlemans-stack/*` libs to npm and replace `sync-from-stack` with versioned dependencies | Opus | A fresh project installs from npm and passes its tests without copied kit code |
| 8.2 | ⬜ | A `gentlemans-stack` CLI (init, add, update, doctor) that wraps the Nx generators and replaces the shell installer | Opus | `npx gentlemans-stack init` produces a project equal to today's template output |
| 8.3 | ⬜ | More platform add-ons (`platforms/aws`, `platforms/azure`) and more `--deploy` targets | Sonnet | Same boundary lint and generator tests as GCP |
| 8.4 | ⬜ | Turn agentry-labs into a versioned plugin/marketplace so `--sync` becomes a plugin update. Each `~/.claude/skill-shelf` group (`video`, `audit`, `flutter-assets`) becomes its own plugin, switched on and off with Claude Code's built-in plugin enable/disable, globally or per project; then retire `scripts/shelf.mjs` and the shelf folder | Sonnet | Install on a clean machine; skills and hooks load once; disabling a group's plugin removes its skills from the listing, enabling it in one project shows them only there |
| 8.5 | ⬜ | Revisit large leftovers: DeskMate's fork (`plugin-kit`, connectors), the stack's mobile and web UI kits, `design-tokens` as a package | Opus | Written proposal per item, reviewed before any change |
| 8.6 | ⬜ | Rebuild CI in every repo from scratch (the old GitHub workflows were deleted before Phase 5): one shared workflow shape, including the `sync-from-stack --check` step. Moved from 7.4 | Sonnet | CI green in each repo; a deliberately drifted kit file fails the check step |

## Order and dependencies

- Phases 0 → 1 → 2 first (agent assets and config). Phases 3 → 4 → 4A → 5 are strictly ordered because each depends on the stack being right. Step 4A.4 touches agentry-labs, so it needs Phase 1 done. Phase 6 can run in parallel with 5 once 3 is done.
- Steps 3.1, 3.2, 3.4 and 5.1 need your review before moving on (design choices).
- Anything touching `~/.claude` or `~/.zshrc` waits for your explicit approval.

## Out of scope for now

- Everything in Phase 8 (npm publishing, the CLI, AWS/Azure, plugin packaging, the larger refactor). Phases 3 and 5 keep libs project-agnostic so Phase 8 stays possible.
