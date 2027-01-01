---
title: Git hooks
description: What runs on your machine when you commit and push, what each check stops, and how to skip a hook.
---

# Git hooks

## What it does

Two git hooks catch a mistake before it leaves your machine. The pre-commit hook formats and checks the files you staged.
The pre-push hook runs checks that CI also runs, so a pull request rarely fails on something you could have seen
locally.

## How it works

![git commit formats the staged files and checks staged docs, scripts and workflows; git push checks a release tag, runs pnpm verify and then the affected tests, and stops at the first failure](diagrams/git-hooks.svg)

`pnpm install` sets the hooks up through `lefthook install`, so there is nothing to turn on.

### On git commit

Each check runs only when a matching file is staged. A failure stops the commit.

| Check | Runs when you stage | What it does |
| --- | --- | --- |
| `format` (`ultracite fix`) | JS, TS, JSON, CSS or SVG, `.mjs` and `.mts` included | Fixes format and lint problems in the staged files only and stages the fixes. Stops the commit when one needs you |
| `docs-lint` | Markdown | Checks required headings, relative links, and that the `pnpm` and `node` commands exist |
| `scripts-doc` | A script, or `docs/scripts.md` | Fails when [Scripts](scripts.md) no longer matches the scripts' header comments |
| `actionlint` | A YAML file under `.github/` | Checks the workflow. Skipped when `actionlint` is not installed (`brew install actionlint`) |

### On git push

The checks run in this order, and the first failure stops the push.

| Check | Runs | What it does |
| --- | --- | --- |
| `release tag` | Every push | Rejects a `v*` tag whose versions or changelogs are not ready. Ignores other refs |
| `verify` | A push that changes a file | `pnpm verify`: types, lint, the IAM boundary, the layer rules, the scripts page and every build |
| `script tests` | When the push touches `scripts/` or an app's `lib/firebase_options.dart` | `pnpm test:scripts` |
| `affected tests` | A push that changes a file | Tests of the projects your commits affect, compared with `origin/main`. Leaves Flutter to CI |

The end-to-end test, the Flutter checks, the size and Lighthouse budgets and the security scans run only in
[CI](ci-cd.md).

### Skipping a hook

`git commit --no-verify` and `git push --no-verify` skip the hooks once. That skips nothing on GitHub: `main` accepts only
pull requests whose checks pass.

## Why it's this way

- `glob_matcher: doublestar` makes `**/*` match files in the repository root. Lefthook's default matcher skips them.
- The slow checks wait for the push, so a commit stays quick.
- Hooks are for fast feedback and can be skipped. CI cannot, so it is the gate.
- The pre-push hook reads your working tree, not only the commits you push. Commit or stash loose changes first, or it
  checks them too.

## In the code

- `lefthook.yml` lists every check, its file patterns and its order.
- `scripts/checks/` and `scripts/release/release-plan.mjs` hold the checks that belong to this repo; [Scripts](scripts.md)
  explains each one.

## Rules

- Fix what a hook reports. Do not make `--no-verify` a habit.
- Add a slow check to pre-push or CI, never to pre-commit.
- Update this page and its diagram when `lefthook.yml` changes.
