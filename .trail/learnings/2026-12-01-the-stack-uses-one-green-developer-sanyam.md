---
title: "The stack uses one green developer brand, set in tokens.json, with fonts bundled in each app"
author: Sanyam
date: 2026-12-01
branch: main
cost: { minutes: 1093, tokens: 7255721 }
id: l-777acc6e
scope: repo
status: active
src: agent
touches:
  - apps/docs/DESIGN.md
  - apps/docs/README.md
  - apps/docs/package.json
  - apps/docs/public/logo-lockup.svg
  - apps/docs/vite.config.mts
  - docs/learnings.md
  - package.json
  - scripts/check-built-links.mjs
  - scripts/lib/built-links.mjs
  - scripts/serve-static.mjs
---

## Decided
The docs site, web app, Flutter app and email share the green developer brand of the maintainer's portfolio (By Sanyam), set only in tokens.json with a light and a dark palette. JetBrains Mono is a font token for headings and code; Inter stays for body text. Fonts are files in the repo and never come from a CDN.

## Tried and ruled out
Copying the portfolio's CSS, its full-page scanline overlay, and a docs-only override. Each would let the docs drift from the stack's own apps, and the overlay hurts reading.

## Watch out
The light-mode green is a darker green than the dark-mode one so it keeps 5:1 contrast. In the rebrand demos the old orange stays as one choice, not the default.

In the code: ui-libs/design-tokens/src/tokens.json, ui-libs/design-tokens/fonts/, DESIGN.md.
