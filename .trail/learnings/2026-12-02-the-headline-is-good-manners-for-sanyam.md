---
title: "The headline is Good manners for AI-native code, signed Vibing with values"
author: Sanyam
date: 2026-12-02
branch: main
cost: { minutes: 57, tokens: 611081 }
id: l-e92d6010
scope: repo
status: active
replaces: l-aa4df01b
src: agent
touches:
  - tools/nx-plugin/generators/docs-site/template-drift.spec.js
  - docs/backlog.md
  - scripts/docs-lint.mjs
  - tools/nx-plugin/package.json
  - apps/docs/src/components/status-heading.tsx
  - apps/docs/src/routes/docs/$.tsx
  - tools/nx-plugin/generators/docs-site/files/app/src/components/status-heading.tsx.template
  - tools/nx-plugin/generators/docs-site/files/app/src/routes/docs/$.tsx.template
  - apps/todo-mobile/CLAUDE.md
  - apps/todo-mobile/README.md
---

## Decided
- Headline is now "Good manners for AI-native code." (was "AI-written"): "AI-native" says the stack is built for AI agents to work in, not that it polices their output. "Vibing with values" still signs it.
- Still holds: the line under it opens with "A production-grade SaaS foundation"; the promise is production-grade, never "deployable".

## Tried and ruled out
- "AI-written code" read like a guide. Longer headlines naming rules, skills and boilerplate were not chosen: Sanyam wanted to keep the short "good manners" line.

In the code: PRODUCT.md, README.md, apps/docs/src/routes/index.tsx, apps/docs/src/lib/seo.ts, tools/image-gen-tools/docs-card.ts, apps/docs/public/og-image.png.
