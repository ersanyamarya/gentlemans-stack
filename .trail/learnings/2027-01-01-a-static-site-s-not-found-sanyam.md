---
title: "A static site's not-found page runs without app scripts, and capture needs a simulator with no Apple Account"
author: Sanyam
date: 2027-01-01
branch: feat/starter
cost: { minutes: 1, tokens: 1501 }
id: l-2a4a3f67
scope: repo
status: active
src: agent
touches:
  - apps/todo-mobile/capture.yaml
  - scripts/project/init-project.mjs
---

## Decided
- `apps/todo-site/src/routes/__root.tsx` leaves the app scripts off the 404 page: the host serves that one prerendered page at every unknown address, and React cannot take it over there (hydration error 418).
- Pictures from `apps/todo-mobile/capture.yaml` come from a simulator that is not signed in to an Apple Account.

## Watch out
- A password dialog on a signed-in simulator covers the app. Capture then rejects every picture as identical and they show only the launch splash, which looks like an app bug.
- Capture does not support a physical phone.
- `scripts/project/init-project.mjs` does not know the website app yet, so its script tests fail until it does.

In the code: `scripts/web/prepare-static-deploy.mjs`, `apps/todo-site/e2e/accessibility.spec.ts`. Run `pnpm nx run todo-site:e2e` and `pnpm test:scripts`.
