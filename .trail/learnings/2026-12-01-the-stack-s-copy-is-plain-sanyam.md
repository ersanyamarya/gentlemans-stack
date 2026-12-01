---
title: "The stack's copy is plain and serious, credits Sanyam Arya, and claims only what the repo shows"
author: Sanyam
date: 2026-12-01
branch: main
cost: { minutes: 12, tokens: 175666 }
id: l-86ef95a3
scope: repo
status: active
src: agent
touches:
  - PRODUCT.md
  - apps/docs/DESIGN.md
  - README.md
  - apps/docs/src/routes/index.tsx
  - package.json
  - apps/docs/src/components/landing/rebrand-demo.tsx
  - apps/docs/src/components/landing/layer-walk.tsx
---

## Decided
- Brand voice for the docs site and README: a calm senior engineer talking to a peer. Explain the mechanism instead of using adjectives, tie every claim to a file, command or check, and keep the "What it is not" list on the page.
- Positioning: a foundation for SaaS built with AI. Sign-in, an admin portal and workspaces exist before the first feature, and written rules keep AI-written code deployable.
- Workspaces are soft tenancy (one shared database). To call them teams or tenants, you ask the AI assistant to rename them and the repo's rules guide it. There is no hand-written rename recipe.
- Credit: "made by Sanyam Arya", linking to https://sanyamarya.com, in the landing footer and in the README.

## Tried and ruled out
- Advertising "app management": it doesn't exist as a feature, and the admin portal already covers it.
- Saying "multi-tenancy", "production-ready", "secure" or "ultimate" without backing, or quoting token counts.

## Watch out
- The hero headline splits into words and uses each word as a React key, so a repeated word collides as a key.
- The README credit stays in forks, so it credits the stack, not the fork's product.

In the code:
- The voice rules and banned words are in PRODUCT.md under Brand Commitments; the audience is in apps/docs/DESIGN.md.
- The landing copy is in apps/docs/src/routes/index.tsx (AREAS, STATUS, HEADLINE, AUTHOR).
- The root script is `docs:dev` = `pnpm nx run docs:dev`; init-project removes it along with the docs site.
