# Brand rollout plan

Every project under `~/ws` that uses the stack, or should look like it, gets the stack's brand system: one hand-made square
`docs/brand/mark.svg`, and `pnpm brand` running locally from a synced `tools/image-gen-tools` to generate the lockup,
favicons and Flutter icons. The three stack-synced projects also get the stack's current packages and lint tooling. When
every phase is done, each project's icons come from its own mark through the same tool, and `node scripts/sync-from-stack.mjs
--check` tells you when a project has fallen behind the stack.

## Hard rule: no commits, no pushes

**Nothing is committed or pushed, in any repo (this one, the stack, or any project), until the user specifically asks for it.**
Every "then stop" below means: leave the changes in the working tree, show the diff, and wait. Finishing a phase, getting a
review approval, or passing a check is not permission to commit. A person who says "looks good" has approved the work, not a
commit. This covers `git commit`, `git push`, `git stash`, `git reset`, `git rebase` and `git merge`, and it covers this plan
file. Creating the phase branch (`brand-rollout`, see "How to use this plan") and `git switch` are allowed, because they move no work. `git add -N` (record that a
new file exists, no content staged) is needed so `sync-from-stack` can see new stack files; ask the user once, in Phase 1, before
using it. If a task seems to need a commit, stop and ask.

## How to use this plan

- One phase per coordinator session, in order. Within Phases 2 to 5, do one project at a time and finish its row group
  before starting the next. Tick a task's box (`[ ]` → `[x]`) in this file when the task finishes; the file stays uncommitted like everything else.
- Branching (final rule, 2026-12-14): each project is its own git repo, and the whole plan lives on one branch per repo,
  `brand-rollout`, cut from an up-to-date `main` (`git checkout main && git pull`, then `git checkout -b brand-rollout`). Commit in
  logical pieces on that branch as work is done, with the user's go-ahead for each phase. **Do not merge any `brand-rollout`
  branch into `main` until every phase of this plan is complete and the user says so**; until then `main` stays as it was.
  Nothing is pushed unless the user asks. When the plan is complete and the user asks: push each branch, fast-forward `main`
  (`git merge --ff-only`), push `main`, and delete the branch locally and on the remote.
- **Model column:** `claude-agent/haiku` mechanical, `claude-agent/sonnet` normal implementation, `claude-agent/opus` only for:
  - Phase 2, squadcred sync: 141 kit files are behind and `--force` overwrites hand edits. A project change lost in a large
    diff is hard to spot in review and hard to undo after more work lands.
  - Phase 2, mqtizer5 sync: 206 files behind, on top of a branch that is one commit ahead of origin with uncommitted
    edits. The same risk, plus the user's own work in progress.
  - Phase 5, native icon placement design: Android and Xcode icon sets have strict, platform-specific layouts that
    `pnpm brand` does not produce. A wrong layout builds without error and only shows up on a device, and the approach is
    reused across three projects.
- **Roster:** small = `claude-agent/haiku`, mid = `claude-agent/sonnet`, large = `claude-agent/opus`.
- **The coordinator runs on `claude-agent/sonnet` and never switches model** (the prompt cache is per model). Sonnet rows
  run inline.
- **Haiku and Opus rows run as subagents** when the harness can choose a subagent model; otherwise run them inline. The
  brief must stand alone: task row, repo path, files, the phase's "Done when" check and, for Opus, its reason. The
  coordinator reviews the diff, runs the project's checks (listed per phase), then ticks the box.
- **Batch:** consecutive haiku rows on nearby files go to one subagent; a lone one-file haiku row runs inline. Subagents
  on the same repo run one after another.
- A task runs in its own session (the harness's new-session command with the tier's model) only if the user wants to
  steer it.
- Projects in the same phase share no files. Two of them may run in parallel in separate sessions; ask the user first.
- **A person approves every mark.** The model may convert or redraw an SVG, but the user looks at the rendered mark and
  icons and says yes before the work is called done.
- Ask before going beyond a phase's tasks. Log decisions and surprises in "Decisions log".

## Ground rules

- **The stack is the source.** `~/ws/aryantriki/gentlemans-stack`. `pnpm brand` is `node tools/image-gen-tools/brand.ts`
  (Node 26 strips the types). It reads `docs/brand/mark.svg`, `docs/brand/brand.config.json` (`name`, `mark`, `font`,
  `colors.accent`, `colors.ink` as token names) and `ui-libs/design-tokens/src/tokens.json`. Fonts come from
  `ui-libs/design-tokens/fonts/`. Both token paths are hard-coded in `tools/image-gen-tools/lib/brand/identity.ts`, and
  `REPO_ROOT` is two folders above the tool (`tools/image-gen-tools/lib/context.ts`), so the tool must sit at
  `tools/image-gen-tools` in every project.
- **tokens.json** needs `color.dark` and `color.light`, each with at least `background`, the accent token and the ink token,
  and `font.<key>` with `family` and `files` (`file`, `weight`). A dark-only project repeats its dark values in `light`
  until it has a light theme.
- **mark.svg** has a square viewBox with no padding and flat fills: exactly `#000000` for the shape and `#FF0000` for the
  accent, on a transparent background, with a `<title>`.
- **Consumers:** each app that wants files has a `brand.config.json` with `targets` (`favicons`, `shareCard`, `react`,
  `storybook`, `apiDocs`, `flutter: { config }`). The tool looks up to 4 folders deep. The Flutter target points at a
  `brand-icons.config.json`. Copy its shape from the stack's `apps/todo-mobile/brand-icons.config.json` or heimstream's
  `brand-icons.config.json`.
- **Flutter generator gap (fixed in Phase 1):** `brand.ts` runs `.claude/skills/flutter-brand-icons/assets/tool/generate-brand-icons.mjs`.
  In the stack that folder is an untracked symlink into `~/.claude/skill-shelf`, so sync cannot deliver it. The
  generator loads `sharp` with `createRequire` from the working directory, so `sharp` must be installed at the project
  root.
- **Sync:** `scripts/sync-from-stack.mjs [--check | --dry-run] [--force] [--stack <dir>]` copies the git-tracked stack files
  listed under `paths` in `stack-sync.json`, applies `replace`, writes `stack-sync.lock.json`, and refuses to overwrite a
  hand-edited file without `--force`. **The sync reads the working-tree content of the files git tracks, so uncommitted stack edits are synced.** A new, untracked stack file
  is not seen until `git add -N` (with the user's OK). Before each sync, record `git -C ~/ws/aryantriki/gentlemans-stack status --short`
  in the "Decisions log", so you know which uncommitted stack state a project was synced from. `stack-sync.lock.json` records the stack's
  HEAD SHA, which will not move while the stack stays uncommitted, so the recorded SHA is older than the content.
- **Lessons from squadcred (apply them to DeskMate and mqtizer5 before syncing):**
  1. Bump the catalog (Ultracite 8.3.2, Biome 2.6.11) and run `pnpm install` before the first sync, or the formatter fails and the lock records unformatted text.
  2. The project's `UnauthorizedReason` must list `insufficient_role` and `not_a_member` (`libs/auth/README.md`); DeskMate has only the first, mqtizer5 has `insufficient_plan_tier` and `insufficient_role`. Add `not_a_member` and, if the project has a generated Flutter client, put it in `schemes/openapi.json` and run `dart run swagger_parser` then `dart format lib/data/api` (the generated enum already falls back to `$unknown`, so nothing breaks without it).
  3. Add `libs/server-setup/src/lib/brand-favicon.g.ts` to `exclude` in `stack-sync.json`: `pnpm brand` draws it from the project's mark, and the sync would otherwise call it hand-edited. If the project's lock already lists it, delete that entry first.
  4. Add the root `brand` script (`node tools/image-gen-tools/brand.ts`), and put `!docs/brand/lockup.svg`, `!docs/brand/logo.svg` and `!docs/brand/wordmark.svg` in the project's Biome `files.includes`, because `pnpm brand --check` compares their exact text.
  5. A mark must have no padding: squadcred's viewBox `0 0 96 96` became `10 10 76 76` to fit its circles. Set `"desktopTile": true` in `brand-icons.config.json` when web, Windows or macOS is on.
  6. Run `pnpm fix` afterwards: hand-written JSON configs need the project formatter.
  7. **Standard Biome rules (decided 2026-12-14).** `biome.shared.jsonc` has the formatter and one retuned rule, `useConsistentTypeDefinitions: type`, so object shapes stay `type`s. After the sync remove every rule-changing override from `biome.jsonc` (Playwright's `useConsistentTestIt` is the one the stack keeps) and fix the code: wrap `scrollbar-*`, `backdrop-filter` and similar properties in `@supports`, give a pseudo-element or media condition a one-line `biome-ignore`, and write a handler in a JSX prop as a `useCallback` or a small per-item component, never an inline arrow. Do not run the type autofix over `declare module` blocks (`interface Register` must stay an interface, with its ignore).
  8. **Lessons from mqtizer5 (2026-12-14).** (a) A script that edits the catalog must stop at the `catalog:` block: `pnpm-workspace.yaml` has other two-space `key: value` blocks (`allowBuilds`), and a blanket regex rewrote them. Copy the catalog lines the synced kit's `package.json` files reference (`libs/observability` needs 16 `@opentelemetry/*`, `@orpc/otel` and `web-vitals`; `tools/image-gen-tools` needs `opentype.js`) into the project's catalog, inside the block, before `pnpm install`. (b) Run `pnpm nx sync` after the sync: the new kit packages need `tsconfig.json` references, or `pnpm typecheck` stops with "workspace is out of sync". (c) A service that bundles `libs/auth` needs `@opentelemetry/api` in its deploy manifest: `node scripts/sync-bundle-dependencies.mjs <service> --skip-build`, then `pnpm fix`, since the script writes two-space JSON. (d) Ultracite 8's `noUndeclaredDependencies` wants `vitest` (and `mongodb-memory-server`, `esbuild`) declared in the package that imports it. (e) The project's own files carry Ultracite 8 findings the kit does not (regex rules: `useUnicodeRegex`, `useNamedCaptureGroup`, `useTopLevelRegex`, plus `noAwaitInLoops`). `biome lint --only=style/useUnicodeRegex --write --unsafe` fixes most; a `new RegExp(<unescaped text>)` cannot take the `u` flag, so use `replaceAll`. (f) `sync-api` needs the backend on port 33002: `MQTIZER_API_PORT=33002 pnpm nx serve mqtizer-api` when 3000 is taken. (g) A regenerated Flutter client can add an enum case that an exhaustive Dart `switch` must cover (`UnauthorizedReason.notAMember`); `flutter analyze` finds it.
- **Biome ignore for the vendored generator:** `tools/image-gen-tools/flutter/` must be excluded in the project's `biome.jsonc` (`"!tools/image-gen-tools/flutter"` in `files.includes`),
  because `ultracite fix` reformats it and then it no longer matches its source. Projects without Biome need nothing.
- **Minimal brand footprint** (proven in heimstream): `stack-sync.json` with `paths` `scripts/lib/help.mjs`,
  `scripts/sync-from-stack.mjs` and `tools/image-gen-tools`, `exclude` `tools/image-gen-tools/assets/source/**`, `replace`
  `"@gentlemans-stack/"` → `"@<project>/"`, and `stack` as the relative path to the stack. Copy the two scripts by hand
  once to bootstrap. Also add a root `package.json` with `"brand": "node tools/image-gen-tools/brand.ts"` and devDependencies
  `@types/node`, `opentype.js`, `playwright-core`, `sharp` and `zod`, a `pnpm-workspace.yaml` with `packages: ["tools/*"]`,
  those five catalog entries copied from the stack's `pnpm-workspace.yaml` and `onlyBuiltDependencies: [sharp]`, the
  tokens and fonts (the stack's `Inter-Medium.ttf`, `Inter-SemiBold.ttf`, `Inter-Bold.ttf` and `LICENSES.txt`), and
  `docs/brand/mark.svg` and `brand.config.json`. The synced `tools/image-gen-tools/project.json` is unused outside Nx.
  That is harmless.
- **Stack path per project:** `../gentlemans-stack` for `~/ws/aryantriki/*`, `../aryantriki/gentlemans-stack` for
  `~/ws/immich-photo-cleaner`, `~/ws/arya-folio` and `~/ws/nisha-portfolio`, and `../../../aryantriki/gentlemans-stack` for mqtizer5.
- **Target versions for Tier 1** come from the stack's `pnpm-workspace.yaml` catalog, never from memory. Today that means
  `ultracite` 8.3.2, `@biomejs/biome` 2.6.11, `vite` ^8.4.2 and `@tanstack/react-table` ^9.3.1. The stack's `lefthook.yml`
  runs `pnpm exec ultracite fix`, but squadcred, DeskMate, mqtizer5 and immich-photo-cleaner still run `pnpm dlx ultracite fix`.
- **Package managers differ:** netwrite, arya-folio and nisha-portfolio use bun (`bun.lock`), and commit-gpt uses npm
  (`package-lock.json`). bun and npm do not read pnpm's `catalog:` versions, so Phase 4 settles the footprint for them
  before anything is written.
- **Safety:** never stash, reset, discard or commit anything, including the user's uncommitted work. A dirty repo waits for the user. Never use
  `--force` on sync until the coordinator has listed the hand-edited files and the user agrees, file by file. Store icons
  are out of scope (see below).
- **No pre-commit hook runs, because nothing is committed.** In the Tier 1 repos the hook (`pnpm exec ultracite fix`) is the only thing that
  would catch a bad auto-fix, as it caught a corrupted `hero-start.tsx` once. Run `pnpm fix` yourself at the end of each Tier 1 project and
  read the diff for stray fragments such as `bimport;` before showing it to the user.
- **Checks are real commands only:** `pnpm install`, `pnpm brand`, `pnpm brand --check`, `node scripts/sync-from-stack.mjs
  --check`, `flutter analyze` for Flutter apps, and `pnpm fix` and `pnpm verify` for Tier 1. Where a project's own
  build or test command is unknown, the phase's first row reads its README and CLAUDE.md and records the command in
  "Decisions log".

## Phase 0: Baseline and safety

**Value:** every repo's starting state is on record, the user has dealt with their own uncommitted work, and each repo has
a clean `brand-from-stack` branch, so nothing in later phases can lose work.
**Done when:** the "Baseline" table below has one row per project with branch, HEAD, ahead/behind and dirty-file count. Every
project except heimstream has a `brand-from-stack` branch whose HEAD equals the recorded `main` HEAD. The user has
confirmed in writing what happens to each dirty repo's files.

| Done | Task | Model |
|---|---|---|
| [x] | For each of the 15 repos (the stack plus the 14 projects listed in "Baseline"), record `git branch --show-current`, `git rev-parse --short HEAD`, `git status --porcelain` line count and `git rev-list --left-right --count @{u}...HEAD` in the Baseline table. Confirm each folder exists, and add any missing one to "Not found". | claude-agent/haiku |
| [x] | List the dirty files in each dirty repo: mqtizer5 (including `apps/mqtizermqtt_client/image-gen.config.json` and `integration_test/capture_test.dart`), nearpane, netwrite, commit-gpt, router_radar, murmur and nisha-portfolio. Show the list to the user and ask whether each repo should be committed by them, stashed by them, or carried onto the branch. Record the answers. Do not act on them yourself. | claude-agent/sonnet |
| [x] | After the user's answers, run `git switch -c brand-from-stack` in each repo except heimstream, which already has the branch. In repos the user chose to carry, the uncommitted files move with the branch. Record any repo that was skipped. | claude-agent/haiku |

### Baseline

Recorded 2026-12-14, before any commit. All 15 folders exist. No repo has a `brand-from-stack` branch yet except heimstream.

| Repo | Branch | HEAD | Ahead/behind | Dirty files |
|---|---|---|---|---|
| aryantriki/gentlemans-stack | main | fbb62ca | 0 / 0 | 1 (this plan file) |
| aryantriki/squadcred | main | 550cef3 | 0 / 0 | 0 |
| aryantriki/DeskMate | main | a67ca39 | 0 / 0 | 0 |
| mqtizer/mqtizer5/mqtizermqtt_client | main | 915d51f | behind 0 / ahead 1 | 7 |
| aryantriki/heimstream | brand-from-stack | 04a1bef | no upstream | 141 (the pilot) |
| aryantriki/router_radar | main | a41eeaa | behind 0 / ahead 2 | 31 |
| aryantriki/netwrite | main | 5ca2b82 | behind 2 / ahead 14 | 8 |
| aryantriki/commit-gpt | main | 0208e14 | 0 / 0 | 8 |
| aryantriki/agentry-labs | main | c3630e9 | 0 / 0 | 0 |
| immich-photo-cleaner | main | 1cdfcf0 | 0 / 0 | 0 |
| arya-folio | main | c582636 | 0 / 0 | 0 |
| nisha-portfolio | main | 54bb5a5 | behind 1 / ahead 0 | 8 |
| aryantriki/nearpane | main | 9e2729c | behind 0 / ahead 7 | 1 |
| aryantriki/OpenCouch | main | 5fc1cd8 | 0 / 0 | 0 |
| aryantriki/murmur | main | 35d1b62 | 0 / 0 | 3 |

Not found: `airplay-receiver` (no folder anywhere under `~/ws`). It is not planned.

### Phase 0 outcome (2026-12-14)

The user asked for every repo's uncommitted work to be committed and pushed, so this was done once, outside the "no commits" rule
below, which applies again from Phase 1. Each repo's own work went on a topic branch from local `main`, not on `brand-from-stack` (these topic branches are now merged and gone, see below):

| Repo | Branch | What was committed |
|---|---|---|
| aryantriki/gentlemans-stack | brand-from-stack | this plan |
| aryantriki/heimstream | brand-from-stack | the pilot, 3 commits |
| mqtizer/mqtizer5/mqtizermqtt_client | feat/sparkplug-store-card | Sparkplug demo data and store card, plus a trail learning |
| aryantriki/router_radar | feat/wifi-discovery-and-measurement | graft to trail, then the Wi-Fi discovery feature |
| aryantriki/netwrite, commit-gpt, nisha-portfolio, murmur | chore/graft-to-trail | graft to trail (nisha-portfolio also has two content commits) |
| aryantriki/nearpane | chore/graft-to-trail | trail's .gitignore |

Left out on purpose: router_radar's `scripts/.run/` (device run state) and netwrite's `.impeccable/` (design-tool session files).
On the same day the user had the seven topic branches (all but the stack and heimstream) merged into `main`, pushed, and deleted locally
and on the remote, together with nisha-portfolio's merged `design/insta`; each of those repos now has `main` equal to `origin/main`, and a
fresh local `brand-from-stack` branch from it. The topic branches were created from local `main`, so they carried each repo's earlier unpushed commits (nearpane 7, netwrite 14,
router_radar 2, mqtizer5 1). (Superseded: every `brand-from-stack` branch was later merged into `main` and deleted, and each phase now
uses one `brand-rollout` branch per repo, see "How to use this plan".)

## Phase 1: Vendor the Flutter icon generator into the stack

**Value:** `pnpm brand` works on any machine and in any synced project, because the Flutter generator becomes a tracked
file in `tools/image-gen-tools` and travels with sync.
**Done when:** in the stack, `git ls-files tools/image-gen-tools` lists the generator (after `git add -N`, which needs the user's OK). `grep -n "flutter-brand-icons"
tools/image-gen-tools/brand.ts` finds nothing. The agentry-labs skill has the stack-detection step on its `brand-from-stack` branch, left uncommitted. `pnpm brand` regenerates `apps/todo-mobile`'s icons with no image change
beyond anti-aliasing. `pnpm brand --check`, `node scripts/docs-lint.mjs` and `pnpm verify` pass. The user has approved
the diff. Nothing is committed or pushed; `git status --porcelain` lists the new and changed files, and `git add -N` was used on the new files only if the user agreed.

| Done | Task | Model |
|---|---|---|
| [x] | Copy `~/ws/aryantriki/agentry-labs/skills/flutter-brand-icons/assets/tool/generate-brand-icons.mjs` (the tracked source, not the symlink; it is byte-identical to the skill-shelf copy at planning) to `tools/image-gen-tools/flutter/generate-brand-icons.mjs`. Copy, never move: the skill keeps its own script. Put a comment on the first lines of the stack's copy naming its origin (`agentry-labs`, `skills/flutter-brand-icons`) and the agentry-labs commit SHA it was copied from. Change the `generator` path in `tools/image-gen-tools/brand.ts` (line 77) to it. Keep the `createRequire(path.join(process.cwd(), …))('sharp')` lookup as it is, because the tool runs with `cwd: REPO_ROOT`. Run `pnpm fix`, then `pnpm brand` and `pnpm brand --check`, and confirm that `apps/todo-mobile`'s icons match the previous ones. | claude-agent/sonnet |
| [x] | Update the skill in `~/ws/aryantriki/agentry-labs/skills/flutter-brand-icons` on a `brand-from-stack` branch there, and keep it self-contained, because other people use it in projects that have no stack: the default flow stays (save the logo, write the config, run the bundled script from the skill folder, never copy it into the project). Add one detection step: if the project has `tools/image-gen-tools`, write only the config and tell the user to run `pnpm brand`; do not run the skill's own script there. Update the description and the stale text (`docs/brand/mark.svg` and `pnpm brand` for stack projects; store icons belong to the stack's `store` target). Run the skill's own checks (`scripts/check-config.mjs`, `scripts/check-svg.mjs`) and its `evals/evals.json` if there is a way to run them; otherwise read the file back and say so. Do not edit `~/.claude/skill-shelf`; tell the user the shelf copy is behind and let them decide how it updates. | claude-agent/sonnet |
| [x] | Update `tools/image-gen-tools/README.md`, the "In the code" list in `docs/brand.md` and `docs/brand/README.md` to name the vendored generator. Add a dated `docs/learnings.md` entry: the symlinked skill was untracked, so sync could not deliver it. Add a second entry for the two-copy rule: the agentry-labs skill is the source, so fix the script there first and then copy it into `tools/image-gen-tools/flutter/` and update the origin comment. Run `node scripts/docs-lint.mjs`. | claude-agent/haiku |
| [x] | Show the diff and ask the user about `git add -N` for the new stack files. Get the user's approval of the work, then stop with it uncommitted. Record the output of `git -C <stack> status --short` here, because Phases 2 to 5 sync from this working-tree state. | claude-agent/sonnet |

## Phase 2: Tier 1, the stack-synced projects

**Value:** squadcred, DeskMate and mqtizer5 run the stack's current kit, packages and lint rules, and draw their icons from
their own mark with `pnpm brand`.
**Done when:** for each of the three projects, `node scripts/sync-from-stack.mjs --check`, `pnpm install`, `pnpm fix`,
`pnpm verify`, `pnpm brand` and `pnpm brand --check` pass. `flutter analyze` passes in its Flutter app. The user has
approved the mark and the regenerated icons, and the work stays uncommitted for the user's review.

| Done | Task | Model |
|---|---|---|
| [x] | **squadcred** (`~/ws/aryantriki/squadcred`): `stack-sync.json` already lists `tools/image-gen-tools`, so the vendored generator arrives with it and no `.claude/skills` path is needed. Run `node scripts/sync-from-stack.mjs --dry-run`, then list every file it reports as hand-edited and say whether the project's change should survive. | claude-agent/sonnet |
| [x] | squadcred: apply the sync. Overwrite only the files the user agreed to, and re-apply the project changes they want to keep to the rest. Then copy the catalog versions from the stack's `pnpm-workspace.yaml`, set the `lefthook.yml` job to `pnpm exec ultracite fix`, align `biome.jsonc` with the stack's preset list, and run `pnpm install`, `pnpm fix` and `pnpm verify` until they pass. | claude-agent/opus |
| [x] | squadcred: turn `docs/brand/logo/squadcred-mark.svg` into `docs/brand/mark.svg` following the mark rules. The heimstream method: widen the viewBox to a square centred on the art, map the shape fill to `#000000` and the accent to `#FF0000`, and add a `<title>`. Write `docs/brand/brand.config.json` with the project's own token names, add a `brand.config.json` to `apps/squadcred-mobile` with a `flutter` target, and add its `brand-icons.config.json`. (Those folders, the export script and the unused Squiggle mascot were deleted afterwards; see the decision log.) | claude-agent/sonnet |
| [x] | squadcred: run `pnpm brand`, `pnpm brand --check` and `flutter analyze` in `apps/squadcred-mobile`, and render the mark and the launcher icons for the user. Then show the diff, get approval, then stop with it uncommitted. | claude-agent/sonnet |
| [x] | **DeskMate** (`~/ws/aryantriki/DeskMate`): add `tools/image-gen-tools` to `paths` and `tools/image-gen-tools/assets/source/**` to `exclude` in `stack-sync.json`. Run `--dry-run`, review any hand-edited files with the user, apply the sync, then do the same version, `lefthook.yml` and `biome.jsonc` updates as squadcred. Run `pnpm install`, `pnpm fix` and `pnpm verify`. | claude-agent/sonnet |
| [x] | DeskMate: draw or convert `docs/brand/mark.svg` (there is no brand folder yet, so ask the user for the source art or draw a first mark for them to judge). Then add `docs/brand/brand.config.json`, plus a `brand.config.json` and `brand-icons.config.json` in `apps/desk_mate`. Run `pnpm brand`, `pnpm brand --check` and `flutter analyze`, show the rendered icons and the diff, get approval, then stop with it uncommitted. | claude-agent/sonnet |
| [x] | **mqtizer5** (`~/ws/mqtizer/mqtizer5/mqtizermqtt_client`): following the user's Phase 0 answer about the uncommitted files, run `--dry-run` against `../../../aryantriki/gentlemans-stack`. Review the hand-edited files with the user (including any that touch `apps/mqtizermqtt_client/image-gen.config.json`), apply the sync, update versions, `lefthook.yml` and `biome.jsonc`, and run `pnpm install`, `pnpm fix` and `pnpm verify`. | claude-agent/opus |
| [x] | mqtizer5: draw or convert `docs/brand/mark.svg`, and add `docs/brand/brand.config.json`, plus a `brand.config.json` and `brand-icons.config.json` in `apps/mqtizermqtt_client`. Run `pnpm brand`, `pnpm brand --check` and `flutter analyze`, show the rendered icons and the diff, get approval, then stop with it uncommitted. | claude-agent/sonnet |

## Phase 3: Flutter projects, brand only

**Value:** heimstream and router_radar draw their launcher icons and splash from their own mark with `pnpm brand`, and
need no private copy of the generator.
**Done when:** in each project, `pnpm install`, `pnpm brand`, `pnpm brand --check`, `node scripts/sync-from-stack.mjs
--check` and `flutter analyze` pass, and `.claude/skills/flutter-brand-icons` is gone. The user has approved the icons, and
each branch is committed on the project's `brand-rollout` branch once approved (merged to `main` only when the whole plan is complete).

| Done | Task | Model |
|---|---|---|
| [x] | **heimstream** (`~/ws/aryantriki/heimstream`, branch `brand-rollout` from `main`; the pilot is already merged): delete the copied `.claude/skills/flutter-brand-icons/`, re-run `node scripts/sync-from-stack.mjs` so the vendored generator arrives, and run `pnpm install`, `pnpm brand` and `pnpm brand --check`. Confirm with sharp that the icons still match the pilot's output. | claude-agent/sonnet |
| [x] | heimstream: check that `README.md` and `PRODUCT.md` no longer mention `tool/brand_icons` or `assets/icon/source/logo.svg`, run `flutter analyze`, and list the pilot's whole diff for the user (removed old tool, `store-icons/` moved to the root, new footprint). Get approval, then stop with it uncommitted. | claude-agent/haiku |
| [x] | **router_radar** (`~/ws/aryantriki/router_radar`): read `README.md` and `CLAUDE.md`, record the build and test commands, and find the current icon source (any `flutter_launcher_icons` config or art in `assets/`). | claude-agent/haiku |
| [x] | router_radar: add the minimal brand footprint from "Ground rules" (stack `../gentlemans-stack`, scope `@router-radar/`). Write `tokens.json` from the app's theme colours, convert or draw `docs/brand/mark.svg`, and add the root `brand.config.json` with a `flutter` target and `brand-icons.config.json`. Remove any old icon tool the same way heimstream did. Run the phase's checks, show the icons and diff, get approval, then stop with it uncommitted. | claude-agent/sonnet |

## Phase 4: Node projects, brand only

**Value:** the Node and personal-site projects carry the same mark-driven favicons and lockup, generated by the same tool,
without changing their package manager or their other tooling.
**Done when:** in each project, the brand script runs and its `--check` passes, `node scripts/sync-from-stack.mjs --check`
passes, and the project's own recorded build command still passes. The user has approved the favicons, and each branch is
committed on the project's `brand-rollout` branch once approved (merged to `main` only when the whole plan is complete). arya-folio and nisha-portfolio change nothing but brand files.

| Done | Task | Model |
|---|---|---|
| [x] | Settle the footprint for non-pnpm projects in netwrite: try root devDependencies pinned to the stack's catalog versions (no `catalog:`, no `pnpm-workspace.yaml`, no `workspaces` field), run with the project's own runner (`bun run brand`). Check that `bun install` leaves `bun.lock` consistent and that `bun run brand` finds `sharp` and `opentype.js`. Write the result and the chosen pattern in "Decisions log" and get the user's approval before Phase 4 goes on. **Outcome: pinned root devDependencies, no `catalog:` and no workspaces, run through the project's own runner; bun and npm both keep their lockfile consistent** (see `docs/brand.md`). | claude-agent/sonnet |
| [x] | For netwrite, commit-gpt, immich-photo-cleaner, arya-folio, nisha-portfolio and agentry-labs: read `README.md` and `CLAUDE.md`, record each build or test command and each favicon or icon location (for example the Gatsby sites' `static/` or manifest icon), and note whether `tokens.json` already exists. | claude-agent/haiku |
| [x] | **immich-photo-cleaner** (`~/ws/immich-photo-cleaner`, pnpm and Nx, already has `tokens.json`, fonts and `biome.shared.jsonc`): add `stack-sync.json` with the three brand paths (stack `../aryantriki/gentlemans-stack`), sync, add the `brand` script and devDependencies through its catalog, draw or convert the mark, and add `brand.config.json` files with `favicons` for each web app. Run the phase's checks, show the result, get approval, then stop with it uncommitted. | claude-agent/sonnet |
| [x] | **netwrite** and **commit-gpt**: apply the approved non-pnpm footprint (bun for netwrite, npm for commit-gpt, with `npm run brand`), add `tokens.json` with their colours and the Inter fonts, the mark and `brand.config.json` with `favicons` aimed at their public icon folder (for commit-gpt, the extension icon in `assets/`, which may need a PNG size the favicons target does not make; if so, record it as a gap rather than hand-making one). Run the checks per project, get approval and stop with each project uncommitted. | claude-agent/sonnet |
| [x] | **arya-folio** and **nisha-portfolio** (branding only): apply the approved bun footprint, tokens, mark and a `favicons` (and `shareCard` if the site has an Open Graph image) `brand.config.json` for each site's static folder. Touch no other file. Run each site's recorded build, get approval and stop with each project uncommitted. | claude-agent/sonnet |
| [x] | **agentry-labs** (no root `package.json`): ask the user whether a root `package.json` for branding is acceptable in a CLI and skills repo. If yes, apply the non-pnpm footprint and generate the lockup and logo for `README.md`. If no, record "not adopted" in "Decisions log". **Outcome: not adopted.** The user declined a root `package.json` in the CLI and skills repo (2026-12-14); its `skills/flutter-brand-icons` remains the source of the vendored generator. | claude-agent/sonnet |

## Phase 5: Native projects without Node

**Value:** nearpane, OpenCouch (Android) and murmur (macOS) use icons from their own mark, made by the same `pnpm brand`
footprint, even though the tool does not write Gradle or Xcode asset files.
**Done when:** in each project, `pnpm brand --check` and `node scripts/sync-from-stack.mjs --check` pass, and the project's
recorded build command passes. **A person has opened the app in Android Studio or Xcode, checked the icon at every size
the platform shows (launcher, adaptive and round on Android, the Dock and Finder on macOS), and approved it.** Each branch is
committed on the project's `brand-rollout` branch once approved (merged to `main` only when the whole plan is complete). This is the riskiest phase: an icon set can build cleanly and still look wrong.

| Done | Task | Model |
|---|---|---|
| [x] | For nearpane, OpenCouch and murmur: read `README.md`, `CLAUDE.md` and `scripts/`, record the build command, and list where the current icons live (`app/src/main/res/mipmap-*` and adaptive-icon XML on Android, the `AppIcon.appiconset` under `App/` or `assets/` in murmur), with every size and file name. | claude-agent/haiku |
| [x] | Design how PNGs get from the mark into those folders. It is either a small script in each project that exports the sizes from `docs/brand/logo.svg` with the `sharp` that the footprint installs, or a documented manual export. Name the exact files it writes, how the Android adaptive foreground and background are built, and how `Contents.json` stays valid. Put the design in "Decisions log" and get the user's approval. Do not invent a stack command. **Outcome: approved 2026-12-14**: one export script per native project (`scripts/export-android-icons.mjs`, `scripts/export-macos-icons.mjs`) run by `pnpm brand`, writing named files into the existing icon folders. | claude-agent/opus |
| [x] | **nearpane**: add the minimal brand footprint (a Node footprint in an Android repo: `package.json`, `pnpm-workspace.yaml`, `ui-libs/`, and `node_modules` git-ignored). Convert or draw the mark (art may already be in `art/`), run `pnpm brand`, apply the approved export, and build. Ask the user to check in Android Studio, then show the diff, get approval, then stop with it uncommitted. **Outcome: first not adopted (the old `art/` renderer was deleted and the Google Fonts call replaced with the app's bundled JetBrains Mono), then adopted on 2026-12-14** once the tool gained a secondary and tertiary colour, `accentName` and the `banner` target: `docs/brand/mark.svg` has the two screens and their outline as three colour roles, the banner and Play graphic come from `banner`, `scripts/export-android-assets.mjs` writes the launcher, splash and Play icons, and `docs/assets/logo.svg` and `scripts/image-gen-tools` are deleted. | claude-agent/sonnet |
| [x] | **OpenCouch**: the same steps as nearpane, leaving `third_party/` untouched. | claude-agent/sonnet |
| [x] | **murmur**: the same footprint, then apply the approved export into the Xcode asset catalog and build with the recorded command. Ask the user to check in Xcode, then show the diff, get approval, then stop with it uncommitted. | claude-agent/sonnet |

## Phase 6: Close-out

**Value:** the next project can adopt the brand from one documented recipe, and drift across all projects is one command
away from being seen.
**Done when:** `docs/brand.md`'s "Using it in another project" section describes the minimal footprint and the non-pnpm
variant. `node scripts/docs-lint.mjs` passes in the stack. The sweep reports every adopted project as up to date. Every row
in this plan is ticked or carries a dated reason in "Decisions log", and the stack's changes are left uncommitted for the user's
permission.

| Done | Task | Model |
|---|---|---|
| [x] | Expand "Using it in another project" in `docs/brand.md` with the minimal footprint, the stack path rule, the non-pnpm variant from Phase 4 and the native export from Phase 5, and link to this plan. Add a dated `docs/learnings.md` entry for each surprise worth keeping. Run `node scripts/docs-lint.mjs`. | claude-agent/sonnet |
| [x] | Add a checklist section to this file: for each adopted project, the command that shows drift (`node scripts/sync-from-stack.mjs --check`) and the brand check. Run it once and record the results. Write a script only if the user asks for one. | claude-agent/haiku |
| [x] | Compare the stack's `tools/image-gen-tools/flutter/generate-brand-icons.mjs` with `agentry-labs/skills/flutter-brand-icons/assets/tool/generate-brand-icons.mjs` (ignoring the origin comment). Record whether they match and the agentry-labs SHA in "Decisions log". If they differ, show the diff to the user and let them say which one wins. | claude-agent/haiku |
| [x] | Update this plan's status and the "Decisions log". Show the stack diff, get approval, then stop with it uncommitted. | claude-agent/haiku |

## Adoption checklist

Run on 2026-12-14 after Phase 5, with every project on its `brand-rollout` branch. Drift is `node scripts/sync-from-stack.mjs --check`;
the brand check is the project's own `brand --check` command. All of them passed; a project is done when both do and its
own build and tests pass.

| Project | Runner | Brand check | Own gate (run) | Mark |
|---|---|---|---|---|
| gentlemans-stack | pnpm | `pnpm brand --check` | `pnpm verify` | its own |
| squadcred | pnpm | `pnpm brand --check` | `pnpm verify`, `flutter analyze` | converted |
| DeskMate | pnpm | `pnpm brand --check` | `pnpm verify` | converted |
| mqtizer5 | pnpm | `pnpm brand --check` | `pnpm verify`, tests, `flutter analyze` | converted |
| heimstream | pnpm | `pnpm brand --check` | `flutter analyze` | pilot |
| router_radar | pnpm | `pnpm brand --check` | `flutter analyze`, `flutter test` | **drawn (needs approval)** |
| immich-photo-cleaner | pnpm | `pnpm brand --check` | `pnpm verify`, tests | **drawn (needs approval)** |
| netwrite | bun | `bun run brand --check` | typecheck, 244 tests, build, lint | converted |
| commit-gpt | npm | `npm run brand:check` | tsc, eslint, webpack | converted (strokes to fills) |
| arya-folio | bun | `bun run brand:check` | typecheck, lint, Gatsby build | traced from the PNGs |
| nisha-portfolio | bun | `bun run brand:check` | typecheck, Gatsby build | NK outlined (Playfair Display) |
| OpenCouch | pnpm | `pnpm brand:check` | `./gradlew assembleDebug` | **drawn (needs approval)** |
| murmur | pnpm | `pnpm brand:check` | `xcodebuild` Debug | traced from the strokes |
| nearpane | pnpm | `pnpm brand:check` | `./gradlew :app:processDebugResources` | converted (three colours, outline as fills) |
| agentry-labs | not adopted | none | none | see "Decisions log" |

OpenCouch's icons were not opened in Android Studio; the user accepted the static checks instead (2026-12-14): all 10 layer PNGs are 108 dp at their density, the adaptive XML names background, foreground and monochrome, the mark sits inside the 66 dp safe zone and survives circle, squircle and rounded masks, and Android lint reports no icon error (two unrelated errors in `HomeActivity.kt`, untouched by this work). murmur's were checked on 2026-12-14 by rendering the built app's icon through macOS (`NSWorkspace`, the call Finder and the Dock use) at 16 to 256 pt, and the catalog PNGs and the menu bar glyph on light and dark grounds; the Xcode asset catalog is valid and every size is in `Assets.car`.

Generator copies: the stack's `tools/image-gen-tools/flutter/generate-brand-icons.mjs` and `agentry-labs/skills/flutter-brand-icons/assets/tool/generate-brand-icons.mjs`
(commit abd18bc) are identical apart from the two-line origin comment.

## Out of scope

- Store-listing icons (App Store, Play Store). The stack's `store` target owns them and needs its own config per project.
  heimstream's two icons were moved to `store-icons/` as a holding place. Each project should get this as a follow-up.
- Redesigning any app's theme, colours or typography beyond what `tokens.json` needs for the mark.
- Full stack sync, Nx or lint migration for Tier 2 and Tier 3 projects, and any change in arya-folio and nisha-portfolio
  beyond branding.
- Teaching `pnpm brand` to write Gradle resources or Xcode asset catalogs. Phase 5 exports PNGs only.
- `airplay-receiver` (not found), and the excluded repos: CareerBrainAI, photo-moto, slop-auditor-toolkit, PCBs,
  `ersanyamarya/assets`, and folders without git or code.
- Changing `~/.claude/skill-shelf`. The skill is edited in `agentry-labs`; how the shelf copy gets the update is the user's call.
- Publishing the generator as an npm package so the skill and the stack share one copy. Note it in the backlog if the two copies drift.

## Decisions log

| Date | Decision |
|---|---|
| 2026-12-13 | Every project gets `tools/image-gen-tools` through a minimal `stack-sync.json` so `pnpm brand` runs locally (the user's choice). |
| 2026-12-13 | One branch per repo, `brand-from-stack`. No commit or push in any repo until the user specifically asks (the "Hard rule" section); each project ends with show the diff, approval, then stop uncommitted. |
| 2026-12-13 | Tiers: Tier 1 is squadcred, DeskMate and mqtizer5 (sync plus upgrades plus brand). Tier 2 is nearpane, netwrite, commit-gpt and agentry-labs. Tier 3 is heimstream, router_radar, OpenCouch, murmur, immich-photo-cleaner, arya-folio and nisha-portfolio (brand only; the two portfolios get branding only). mqtizer5 is the only mqtizer project kept. |
| 2026-12-13 | The Flutter generator is vendored into `tools/image-gen-tools/flutter/` before any rollout, because the stack's `.claude/skills/flutter-brand-icons` is an untracked symlink that sync cannot deliver (heimstream pilot, finding 1). The path is a proposal and Phase 1 may rename it. |
| 2026-12-13 | The `flutter-brand-icons` skill (source: `agentry-labs`) stays self-contained, with its own script, because others use it outside the stack. The stack carries a copy (never a move) of the script, with an origin comment. The skill gains one step: if `tools/image-gen-tools` exists, write only the config and use `pnpm brand`. The agentry-labs skill is the source of truth; Phase 6 compares the two copies. |
| 2026-12-14 | squadcred done in the working tree, uncommitted (347 changed files, of which about 130 are native icon files regenerated by `pnpm brand`). The user approved the icons and chose: force-resync of the 8 lock-flagged files (content unchanged, only the lock changed); add `not_a_member` only to the error model; keep the `globals.css` baseline override; rename `body_map.svg` to `body-map.svg` and drop its exception; desktop-tile support in the generator (option A). `sync-api` was not run because it needs the backend running; `schemes/openapi.json` got the one enum value by hand and `swagger_parser` regenerated the client, giving two changed files. Verified: `pnpm verify`, `ultracite check`, 36 of 36 test tasks, 271 Flutter tests, `flutter analyze`, `pnpm brand --check` and `sync --check` pass. |
| 2026-12-14 | Package updates: only the three stack-synced projects (squadcred, DeskMate, mqtizer5) get their catalog aligned with the stack's. The brand-only projects keep their packages; the user can ask for the Node ones (netwrite, commit-gpt, immich-photo-cleaner) later, and the two personal sites get branding only. squadcred is at the stack's level: its only outdated entries are `typescript` (held at 6, TypeScript 7 breaks Nx), `mongodb` (pinned to mongoose's version) and `@react-email/components` (deprecated, see below); its `marked` was bumped 18.4.0 to 18.4.1. Flutter `pubspec` dependencies are untouched everywhere. |
| 2026-12-14 | Standard rules everywhere (the user's call), with one exception the user chose: object shapes stay `type`s (`useConsistentTypeDefinitions: type` in the shared config). The shared config lost its other deviations (the `useBaseline` allow-list, a no-op `noBarrelFile`), and the code was fixed instead: the shadcn overrides, `noJsxPropsBind` in DeskMate (about 277 sites), squadcred's glass CSS. The stack went to `interface` and back within a day, so the interface-only edits were restored to the committed code. squadcred and DeskMate follow the same steps; mqtizer5 and the brand-only projects with Biome do too. |
| 2026-12-14 | React Email 6: the deprecated `@react-email/components` was only an unused dependency in the stack and squadcred (the templates already import from `react-email`; an earlier note here said they imported the old package, which was wrong). It is removed from `package.json`, the catalog, the fallow ignore list and the lockfiles, the email-templates skill text and `docs/stack-frontend.md` are corrected, and `docs/learnings.md` has an entry. `@react-email/render` is not deprecated and stays. DeskMate and mqtizer5 get the same removal in their Phase 2 rows if they declare it. |
| 2026-12-14 | Desktop tiles: the skill's generator (agentry-labs, uncommitted) writes `desktop.png` when `desktopTile` is true, matching squadcred's hand-made tile (0.5% of visible pixels differ), and the stack's copy has the same code. The stack's `sync-from-stack.mjs` no longer plans to delete an excluded file. Both are uncommitted; heimstream (macOS, Windows and web on) needs `desktopTile` and a re-sync in Phase 3. |
| 2026-12-14 | Phase 1 done in the working tree, uncommitted: the generator is copied to `tools/image-gen-tools/flutter/generate-brand-icons.mjs` (agentry-labs commit e8cff99, origin comment after the shebang), `brand.ts` points at it, Biome ignores it, `pnpm brand` leaves todo-mobile's icons unchanged, and `pnpm verify`, `pnpm brand --check` and docs-lint pass. The skill in agentry-labs (`brand-from-stack`) has a stack-mode step and a new eval. Sync state for Phase 2: the stack has 6 modified files and one new folder, `tools/image-gen-tools/flutter/`, which needs `git add -N` before it syncs. |
| 2026-12-14 | The user asked to commit and push all uncommitted work in every repo (Phase 0 outcome above). The rule against commits applies again from Phase 1. |
| 2026-12-13 | heimstream pilot: an existing logo becomes the mark without a redraw by squaring the viewBox (`0 -56.5 967 967` for a 967 x 854 logo) and mapping its fills to `#000000` and `#FF0000`. The regenerated icons differed in 0.06% of pixels, all anti-aliasing. |
| 2026-12-13 | Found at planning: netwrite, arya-folio and nisha-portfolio use bun, and commit-gpt uses npm. pnpm's `catalog:` does not apply there, so Phase 4 tests a pinned-version footprint in netwrite first and needs the user's approval before the rest of the phase. |
| 2026-12-13 | Found at planning: DeskMate's `stack-sync.json` does not list `tools/image-gen-tools`, and squadcred and mqtizer5 do. squadcred's existing mark is `docs/brand/logo/squadcred-mark.svg`. immich-photo-cleaner already has `tokens.json` and fonts. |
| 2026-12-13 | This plan is not listed in `apps/docs/site-pages.json`, so it is not published on the docs site, and docs-lint does not check it as a site page. |
| 2026-12-14 | mqtizer5 Phase 2 synced and verified (uncommitted on `brand-from-stack`): kit synced from d3a8438, catalog aligned, Ultracite 8 rules fixed in its own code, mark taken from the website logo (`docs/brand/mark.svg`, viewBox `0 0 960 960`, one colour), brand configs added, `not_a_member` added to the model, the spec and Dart client. The mark and icons await the user's approval. DeskMate's two rows are ticked: it was synced, branded and deployed on 2026-12-14. |
| 2026-12-14 | squadcred finished: `scripts/export-brand-assets.mjs` and `docs/brand/logo/` (placeholder mark and wordmark, seven colour variants) are deleted, and the splash wordmark and the website favicons are drawn by `pnpm brand` from `mark.svg`. Moving the wordmark exposed two stack bugs, both fixed: a one-word name was painted entirely in the accent role (now plain ink), and the wordmark's box cut off descenders (now includes them). The Squiggle mascot was unused (no screen, no asset, no code), so `docs/brand/mascot/` and its Brand.md section are deleted rather than kept as an unbuilt spec. DeskMate's `docs/logo/cube-mascot.svg` is deleted too. `.impeccable` is in every repo's `.gitignore`. Rule for the remaining projects: a project is done when `docs/brand/` holds only `mark.svg`, `brand.config.json` and what `pnpm brand` writes. |
| 2026-12-14 | Branching changed: the `brand-from-stack` branches were merged into `main`, pushed and deleted in every repo (netwrite's last, with its dependency update). All remaining phases use one `brand-rollout` branch per repo, cut from an up-to-date `main`, committed in logical pieces after the user approves the marks and icons, and pushed, fast-forwarded into `main` and deleted only when the user asks. The "Hard rule" still applies to commit, push and merge: they happen on request, not on phase completion. |
| 2026-12-14 | Phases 3 to 6 done on one `brand-rollout` branch per repo (the user chose one branch for all remaining phases). Marks drawn by me and awaiting approval: router_radar (a radar screen with a sweep), immich-photo-cleaner (a contact sheet with one frame crossed out), OpenCouch (a couch with a lit seat). Converted or traced from existing art: netwrite, commit-gpt, arya-folio (traced portrait), nisha-portfolio (NK outlined), murmur (traced wave). |
| 2026-12-14 | Decisions at the Phase 4 and 5 gates (the user): arya-folio is traced and adopted; nisha-portfolio's NK is outlined from Playfair Display (SIL OFL) and adopted; agentry-labs is not adopted (no root `package.json` there); the native export design is approved; nearpane first kept its own generator (adopted later the same day, see below). |
| 2026-12-14 | netwrite's lint was moved to Ultracite's standard rules (no overrides; the code fixed, 9 commits) because the dependency update had made it red; commit-gpt's `tsconfig.json` got `"include": ["src"]` so the brand tool's TypeScript is not compiled into the extension. |
| 2026-12-14 | The user asked for both extensions after the rollout: a secondary (`#0000FF`) and tertiary (`#00FF00`) colour role in the mark with token names in `brand.config.json`, and a `banner` target (the lockup with an optional eyebrow and tagline, any size, one or a list) with `size`, `layout` and `tone`; plus `accentName: false` for a brand whose name is not coloured. Output for two-colour marks is byte-identical, so the 11 adopted projects only took a sync commit. nearpane moved onto the tool (above) and OpenCouch's TV banner is now a `banner` with the tagline Home · Services · Entities. |
| 2026-12-14 | Final branching rule (the user): every repo keeps one `brand-rollout` branch for the whole plan, commits go only there, and nothing is merged to `main` until all phases are done and the user says so. The earlier rule of merging after each phase is withdrawn. Open before the merge: the user's own check of the OpenCouch launcher in Android Studio and the murmur icon in Xcode (at every size the platform shows). |
| 2026-12-14 | murmur's icon check done by the assistant at the user's request: every `Contents.json` entry matches its file, `assetutil` lists all sizes and the glyph at 1x and 2x in the built app, the macOS render of the icon reads at 16 to 256 pt, and the glyph is clear in black on light and white on dark at menu bar size. Not exercised: importing the Icon Composer layers (Liquid Glass) and the live menu bar. Only the OpenCouch check in Android Studio remains with the user. |
| 2026-12-14 | Plan complete. The user chose to treat OpenCouch's visual check as passed after the assistant's static checks (see the checklist), which satisfies the condition for merging: every `brand-rollout` branch is fast-forwarded into `main`, pushed, and deleted. |
