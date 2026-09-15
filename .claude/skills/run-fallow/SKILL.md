---
name: run-fallow
description: Run the `fallow` CLI (installed globally, config at .fallowrc.json in repo root) to analyze this codebase for dead code, duplication, complexity/health, and boundary-layer violations — and keep .fallowrc.json itself accurate (ignorePatterns, ignoreDependencies, boundaries) when findings are noisy because the config is stale rather than the code being wrong. Use before refactoring, before opening a PR, when the user asks to "check for dead code", "find unused exports/deps", "find duplication", "check complexity/hotspots", "audit changed files", wants a codebase health report, or a fallow finding looks like a false positive. Always invoke with `--format json` and parse the output programmatically — never eyeball raw human-format output for anything beyond a quick spot check.
---

# Run Fallow

`fallow` is a read-only static analyzer for this TS/JS Nx monorepo (docs: https://www.fallow.tools/docs/).
It is installed globally and configured via [.fallowrc.json](../../../.fallowrc.json) at the repo
root. It never modifies files unless you explicitly run `fallow fix` or `fix-apply`.

## Core rule: always use `--format json`

Human output is for a person skimming a terminal. For anything you're going to reason about or
summarize, run with `--format json` (alias `--output json`) and parse it — don't paste raw JSON
into a plan or response. Pipe to a file first:

```bash
fallow --format json > /tmp/fallow.json
```

Then read specific keys with `python3 -c "import json; ..."` or `jq`, rather than dumping the
whole file. Other formats exist (`human`, `sarif`, `compact`, `markdown`) — use `markdown` only
when the output is going straight into a doc a human will read (e.g. a PR comment), not when you
need to reason about the data yourself.

## Command map

| Agent intent                                     | Command                                                         |
| ------------------------------------------------ | --------------------------------------------------------------- |
| Full sweep (dead code + dupes + health + bounds) | `fallow --format json`                                          |
| Unused files/exports/deps/types                  | `fallow dead-code --format json`                                |
| Prove a symbol is safe to delete                 | `fallow dead-code --trace <file>:<export> --format json`        |
| Prove a dependency is unused                     | `fallow dead-code --trace-dependency <name> --format json`      |
| Duplication / copy-paste                         | `fallow dupes --format json`                                    |
| Complexity + maintainability                     | `fallow health --format json`                                   |
| Rank what to refactor first                      | `fallow health --hotspots --targets --format json`              |
| Review a PR / changed files only                 | `fallow audit --format json` (exits non-zero on fail verdict)   |
| Human-readable orientation brief for a diff      | `fallow audit --brief` (always exits 0)                         |
| Architecture rules before editing a file         | `fallow guard <files>`                                          |
| Inspect one file/symbol before editing           | `fallow inspect --file <path> --format json`                    |
| Project shape (entry points, boundaries)         | `fallow list --entry-points --files --boundaries --format json` |
| Explain a rule without running analysis          | `fallow explain <issue-type>`                                   |

Scope any of the above to changed files with `--changed-since <ref>` where supported, instead of
re-running full-repo analysis for a small edit.

## This repo's `.fallowrc.json`

- `workspaces.patterns` mirrors `pnpm-workspace.yaml`'s `packages:` list exactly
  (`models/*`, `contracts/*`, `libs/*`, `connectors/*`, `ui-libs/*`, `domains/*`, `services/*`, `apps/*`, `tools/*`).
- `boundaries.zones` encodes the layering from [opinions.md](../../../docs/opinions.md):
  portable `models` → browser-safe `contract-kit`/concrete `contracts`, while backend foundation
  and connectors feed domains/transport/services. Apps consume portable contracts/models and UI
  foundation without backend packages. `rules.boundary-violation` is `warn`, matching the plan's
  "advisory, don't hard-block" stance — promote it to `error` only if the team decides boundary
  violations should fail CI.
- `rules.private-type-leaks` is also `warn` — this repo's generators template signatures that
  reference an inferred private type fairly often (e.g. `ReturnType<typeof createXConfig>`); it's
  real signal worth surfacing, not worth blocking a build over.
- `ignorePatterns` covers files fallow can't trace statically because nothing imports them —
  they're only reachable via an Nx target's `command` string (`scripts/build-docker-image.mjs`,
  `scripts/run-docker-image.mjs`). Every generator under `tools/nx-plugin/generators/*` has a
  `generator.spec.js` that imports it directly, so none of them need an `ignorePatterns` entry —
  add one for a new generator only until its spec exists, then remove it once the spec lands.
- `ignoreDependencies` lists packages a `deployable-service`'s own source never imports directly
  but that its bundle legitimately retains because `bundle: true` inlines every composed
  workspace lib — see [docs/learnings.md](../../../docs/learnings.md) for why this is a real,
  necessary divergence from fallow's dead-code check rather than a config smell. Don't remove an
  entry from this list without first running
  `node scripts/sync-bundle-dependencies.mjs <service> --check` to confirm it's actually unused
  by every service's bundle, not just unused by fallow's static source-import view.

## Updating `.fallowrc.json`

The config is not fixed — edit it whenever a finding is wrong or noisy because the config is
stale, not because the code is actually fine. Signs it's a config problem rather than a real
finding:

- A new deployable service's bundle retains an external package its own source doesn't import
  directly (same shape as the existing `ignoreDependencies` entries) — verify with
  `sync-bundle-dependencies.mjs --check` first, then add it.
- A new generator has no `generator.spec.js` yet, so `tools/nx-plugin/generators/<name>/generator.js`
  shows up as unused — either add the spec (preferred) or add it to `ignorePatterns`.
- A new zone (e.g. a second domain/contract package) needs adding to `boundaries.zones`, or an
  existing pattern needs widening from a specific package name to a glob once there's more than
  one.

Before hand-editing:

1. `fallow config --format json` — see the actual resolved config (in case of `extends`).
2. `fallow config-schema --format json` — confirm the field name/shape before adding a new key.
3. For a bigger drift (e.g. after adding several new services), `fallow recommend --format json`
   proposes a project-tailored config split into `auto` (safe to apply), `default`
   (overridable), and `taste` (ask the user) — prefer this over a blind rewrite when more than a
   key or two is stale.

After editing, re-run the relevant command and confirm the finding actually disappeared and
nothing legitimate got silenced along with it. Treat editing `.fallowrc.json` as a normal source
change — a diff is enough, no extra confirmation beyond what any other file needs — but call out
_why_ the config changed in your summary, and record the reasoning in
[docs/learnings.md](../../../docs/learnings.md) if it's the kind of thing that'll come up again
(a tool quirk, a pattern that will recur for future generated packages).

## Workflow for a refactor or PR-quality check

1. `fallow guard <files>` on any file you're about to touch, to know which boundary rules apply.
2. `fallow health --hotspots --targets --format json` to find and rank what actually needs
   splitting.
3. Make the change.
4. `fallow audit --format json` (or `--changed-since <base>`) to confirm the diff doesn't
   introduce new dead code, duplication, or boundary regressions before opening a PR.

## Don't

- Don't run `fallow fix` / `fix-apply` without explicit user confirmation — it mutates files.
- Don't re-run a full-repo `fallow` sweep for a one-file edit — scope with `--file`/
  `--changed-since` or use `fallow inspect`/`fallow guard` instead.
- Don't add an `ignoreDependencies`/`ignorePatterns` entry to silence a finding you haven't
  actually verified is a false positive — see the verification steps above.
