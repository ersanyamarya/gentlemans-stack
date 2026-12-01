---
title: "The stack promises production-grade code, not deployable code"
author: Sanyam
date: 2026-12-01
branch: main
cost: { minutes: 10, tokens: 176929 }
id: l-fbfae67f
scope: repo
status: active
replaces: l-86ef95a3
src: agent
touches:
  - apps/docs/src/components/landing/hat-object.tsx
  - apps/docs/src/components/landing/journey-hat.tsx
  - apps/docs/src/components/landing/journey-motion.ts
  - apps/docs/src/components/landing/layer-walk.tsx
  - apps/docs/src/components/landing/use-landing-motion.ts
  - apps/docs/src/routes/index.tsx
  - tools/image-gen-tools/docs-card.ts
  - apps/docs/src/lib/seo.ts
  - apps/docs/src/routes/docs/$.tsx
  - apps/docs/scripts/write-sitemap.mjs
---

## Decided
- The message is production-grade code, written by AI or by hand. Sanyam rejected "keeps AI-written code deployable": anything can be deployed, so deployability promises too little.
- Headline: "The SaaS foundation that holds AI-written code to production grade." The README tagline, share card, home title and PRODUCT.md say the same.
- On AI, name the problem as code that runs but is not production grade (untested, loosely typed, insecure, hard to change), then the fix: written rules, skills, generators and checks.
- Everything else from the earlier copy learning still holds: calm senior-engineer voice, claims tied to a file or command, workspaces as soft tenancy renamed by asking the AI, credit to Sanyam Arya (https://sanyamarya.com), the low 28° hat logo.

## Watch out
- Do not reintroduce "deployable" as the promise. The generator names deployable-service and deployable-web-app are code names, not copy.

In the code: apps/docs/src/routes/index.tsx (HEADLINE, HOME_TITLE), apps/docs/src/lib/seo.ts, tools/image-gen-tools/docs-card.ts (rerun pnpm nx run image-gen-tools:docs-card after a headline change), README.md, PRODUCT.md.
