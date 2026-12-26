---
title: "A release rehearsal must never touch the developer's own npm settings"
author: Sanyam
date: 2026-12-26
branch: feat/publish-packages
cost: { minutes: 19, tokens: 183991 }
id: l-e5e76e27
scope: repo
status: active
src: agent
touches:
  - package.json
  - docs/ci-cd.md
---

## Decided
Rehearse publishing against a local registry with temporary npm settings, because the maintainer's real npm login must not be read or changed.
In the code: the local-registry target in package.json sets location "none"; the steps are in docs/ci-cd.md, "Releasing".

## Watch out
The Nx registry executor by default rewrites the user's npm and yarn settings. An empty local registry also makes an already published package with its own build (brand-assets) look new to first-publish, so publish an older version of it first.
