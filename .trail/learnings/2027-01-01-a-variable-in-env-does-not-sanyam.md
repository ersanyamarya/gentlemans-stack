---
title: "A variable in .env does not prove the Firebase emulator is running, so tests ask it"
author: Sanyam
date: 2027-01-01
branch: feat/starter
cost: { minutes: 13, tokens: 145970 }
id: l-0ddb4273
scope: repo
status: active
src: agent
touches:
  - services/iam-service/package.json
  - scripts/project/lib/identity.mjs
---

## Decided
Emulator tests skip with a warning when nothing answers, and CI of a new app project starts the emulator around its tests. Nx must also key its cache on whether the emulator answers, or a skipped run is replayed as a real one.

## Tried and ruled out
- A top-level await in the specs: the service typechecks as CommonJS. A Vitest global setup unsets the variable instead.
- Making the tests fail locally without the emulator: the stack skips them, so generated projects do the same.

## Watch out
A new app project's .env sets the host, and Nx loads .env into every task. With CI set, a configured host is never skipped.
In the code: services/iam-service/__tests__/support/firebase-emulator.ts, the test inputs in services/iam-service/package.json, EMULATOR_CI in scripts/project/lib/identity.mjs.
