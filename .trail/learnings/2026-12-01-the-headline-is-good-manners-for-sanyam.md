---
title: "The headline is Good manners for AI-written code, signed Vibing with values"
author: Sanyam
date: 2026-12-01
branch: main
cost: { minutes: 1, tokens: 12457 }
id: l-aa4df01b
scope: repo
status: active
replaces: l-fbfae67f
src: agent
touches:
  - apps/docs/src/routes/index.tsx
  - README.md
  - PRODUCT.md
---

## Decided
- Headline: "Good manners for AI-written code." Sanyam picked it from four options; it plays on the gentleman name and the hat. "Vibing with values" is Sanyam's own phrase for vibe coding done right and sits with it as the eyebrow above the hero headline, on the share card, and as the README's sign-off.
- Because the headline doesn't say SaaS or production, the line under it opens with "A production-grade SaaS foundation".
- The promise is still production-grade code, never "deployable": anything can be deployed. The earlier, longer headline "The SaaS foundation that holds AI-written code to production grade" was rejected as too long and not catchy.
- Still holds from the earlier copy learnings: calm senior-engineer voice, claims tied to a file or command, workspaces as soft tenancy renamed by asking the AI, credit to Sanyam Arya (https://sanyamarya.com), the low 28° hat logo.

## Watch out
- The hero headline's words are their own React keys; keep it free of repeated words.
- The generator names deployable-service and deployable-web-app are code names, not copy.

In the code: apps/docs/src/routes/index.tsx (HEADLINE, eyebrow, HOME_TITLE), apps/docs/src/lib/seo.ts (card alt), tools/image-gen-tools/docs-card.ts (rerun pnpm nx run image-gen-tools:docs-card after a headline change), README.md, PRODUCT.md (Positioning).
