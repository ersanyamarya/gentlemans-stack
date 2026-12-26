---
title: "First release of new packages: two-factor, trusted publishing and the flaky test job"
author: Sanyam
date: 2026-12-26
branch: main
cost: { minutes: 1, tokens: 6133 }
id: l-fa19f855
scope: repo
status: active
src: agent
touches:
  - scripts/release/first-publish.mjs
  - ".github/workflows/release.yml"
  - connectors/mongodb-connector/src/transaction.spec.ts
---

When `scripts/release/first-publish.mjs` adds new packages to npm, run `--publish` and `--trust` under a real terminal and, on npm's approval page, tick "Skip two-factor authentication for the next 5 minutes". Why: without a TTY npm stops with EOTP, and without the box it asks again for every package. Both commands skip what is done, so rerun them after a failure.

A trusted publisher that has not published within 2 days expires, so push the release tag soon after `--trust`.

`.github/workflows/release.yml` run for v1.3.0 failed before publishing in `connectors/mongodb-connector/src/transaction.spec.ts` with `UnableToUnlockLockfileError`: two MongoDB spec files downloaded the mongodb-memory-server binary at once on a runner without it. `gh run rerun --failed` passed with no code change. So `.github/workflows/release.yml` and `.github/actions/setup/action.yml` now download it once before any test runs.

Right after publishing, npm can show the old `latest` for some packages for a few minutes; recheck before treating them as missing.
