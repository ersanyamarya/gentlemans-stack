---
title: "Git's background cleanup can break a local CI run that copies a freshly made repository"
author: Sanyam
date: 2027-01-02
branch: feat/starter
cost: { minutes: 83, tokens: 219713 }
id: l-5766e0d6
scope: repo
status: active
src: agent
touches:
  - docs/ci-cd.md
  - scripts/release/release-check.mjs
  - CHANGELOG.md
  - CLAUDE.md
  - pnpm-lock.yaml
  - pnpm-workspace.yaml
  - lefthook.yml
  - scripts/release/release-check.test.mjs
---

## Decided
`actCopy` in `scripts/release/release-check.mjs` commits with automatic cleanup switched off (`gc.auto=0`, `maintenance.auto=false`).
The `release tag` pre-push job in `lefthook.yml` names `files` and puts `{files}` in a shell comment of its `run`, only so lefthook runs it. A test in `scripts/release/release-check.test.mjs` asserts both.

## Tried and ruled out
Blaming the shared package folder, which was new in the same run: the failing step was the checkout copy, before any install.
`files` alone, `files` at hook level, and `setup` (it runs, but its failure does not stop the push). With lefthook 2.3.3 a tag push has no changed files, and such jobs are skipped with `no matching push files` while the push succeeds. v2.0.1 was pushed with the check skipped.

## Watch out
It fails at random, in about two seconds, as `actions/checkout` with `lstat .git/objects/..: no such file or directory`, or later as `ENOTEMPTY` when the copy is removed. Git 2.54 detaches `git maintenance run --auto` after a commit, so any script that commits and then copies or deletes the repository has the same race.
A unit test of `release-plan.mjs` cannot show this. Test the hook by pushing a tag to a throwaway bare repository, once without a record (must be refused) and once with it.
