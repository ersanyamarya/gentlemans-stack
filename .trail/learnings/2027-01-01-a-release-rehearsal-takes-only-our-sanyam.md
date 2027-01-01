---
title: A release rehearsal takes only our own packages from the local registry
author: Sanyam
date: 2027-01-01
branch: feat/starter
cost: { minutes: 27, tokens: 167012 }
id: l-2f3d7f49
scope: repo
status: active
src: agent
touches:
  - docs/ci-cd.md
---

## Decided
After publishing the candidate, point only the stack's scope at the local registry before creating a project from it. Everything else must come from the public registry.
In the code: docs/ci-cd.md, "Releasing", step 5.

## Tried and ruled out
Sending every package through the local registry: its proxy times out after 30 seconds on large tarballs, so the project's install fails with truncated downloads.

## Watch out
A half-made project cannot be finished: init-project removes itself before it installs, so delete the folder and start again.
