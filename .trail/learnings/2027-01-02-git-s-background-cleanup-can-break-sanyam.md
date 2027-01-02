---
title: "Git's background cleanup can break a local CI run that copies a freshly made repository"
author: Sanyam
date: 2027-01-02
branch: feat/starter
cost: { minutes: 29, tokens: 134799 }
id: l-5766e0d6
scope: repo
status: active
src: agent
touches:
  - docs/ci-cd.md
  - scripts/release/release-check.mjs
---

## Decided
`actCopy` in `scripts/release/release-check.mjs` commits with automatic cleanup switched off (`gc.auto=0`, `maintenance.auto=false`).

## Tried and ruled out
Blaming the shared package folder, which was new in the same run: the failing step was the checkout copy, before any install.

## Watch out
It fails at random, in about two seconds, as `actions/checkout` with `lstat .git/objects/..: no such file or directory`, or later as `ENOTEMPTY` when the copy is removed. Git 2.54 detaches `git maintenance run --auto` after a commit, so any script that commits and then copies or deletes the repository has the same race.
