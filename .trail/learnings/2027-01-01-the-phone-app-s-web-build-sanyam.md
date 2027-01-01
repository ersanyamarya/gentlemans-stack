---
title: "The phone app's web build deploys as a plain web server image whose security headers are made from the build"
author: Sanyam
date: 2027-01-01
branch: feat/starter
cost: { minutes: 9, tokens: 130426 }
id: l-5cf331cb
scope: repo
status: active
src: agent
touches:
  - tools/stack-scripts/package.json
  - scripts/project/lib/scripts.mjs
---

## Decided
- The web build is served by a Docker image (unprivileged nginx), so any Docker host works and Cloud Run stays optional.
- The security policy is generated at build time from the same service addresses the app is built with, so they cannot drift.
- Every file is revalidated, because Flutter's file names carry no content hash.

## Tried and ruled out
- Firebase Hosting or a storage bucket: ties the core to one cloud and needs the headers in that host's format.

## Watch out
- The browser logs that a cross-origin opener policy would block window.closed during Google's popup. It appears with no headers at all, so our header is not the cause.
- A new script that a Flutter app calls must also ship in the stack's script package, or project creation tests fail.

In the code: scripts/flutter/prepare-web-deploy.mjs, scripts/flutter/lib/web-deploy.mjs, apps/todo-mobile/Dockerfile, tools/stack-scripts/package.json, scripts/project/lib/scripts.mjs. Run `pnpm test:scripts`.
