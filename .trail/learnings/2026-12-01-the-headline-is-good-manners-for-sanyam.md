---
title: "The headline is Good manners for AI-written code, signed Vibing with values"
author: Sanyam
date: 2026-12-01
branch: main
cost: { minutes: 48, tokens: 412561 }
id: l-aa4df01b
scope: repo
status: active
replaces: l-fbfae67f
src: agent
touches:
  - apps/docs/src/routes/index.tsx
  - README.md
  - PRODUCT.md
  - apps/docs/README.md
  - apps/docs/public/favicon.svg
  - apps/docs/public/logo-lockup.svg
  - apps/docs/public/logo.svg
  - apps/docs/public/og-image.png
  - apps/docs/src/lib/seo.ts
  - apps/docs/src/routes/docs/$.tsx
---

## Decided
- Headline: "Good manners for AI-written code." Sanyam picked it from four options; it plays on the gentleman name and the hat. "Vibing with values" is Sanyam's own phrase for vibe coding done right and sits with it as the eyebrow above the hero headline, on the share card, and as the README's sign-off.
- Because the headline doesn't say SaaS or production, the line under it opens with "A production-grade SaaS foundation".
- The promise is still production-grade code, never "deployable": anything can be deployed. The earlier, longer headline "The SaaS foundation that holds AI-written code to production grade" was rejected as too long and not catchy.
- Still holds from the earlier copy learnings: calm senior-engineer voice, claims tied to a file or command, workspaces as soft tenancy renamed by asking the AI, credit to Sanyam Arya (https://sanyamarya.com), the low 28° hat logo.
The docs were split into short pages (one part of the system each, about 80 to 120 lines) and grouped in the site nav as Start here, How it works, Guides, Why it is this way, and Project. The pages stay as flat files in docs/, and the groups come from Fumadocs separators in docs/meta.json. Sanyam agreed to this on 2026-12-01.

## Watch out
- The hero headline's words are their own React keys; keep it free of repeated words.
- The generator names deployable-service and deployable-web-app are code names, not copy.

In the code: apps/docs/src/routes/index.tsx (HEADLINE, eyebrow, HOME_TITLE), apps/docs/src/lib/seo.ts (card alt), tools/image-gen-tools/docs-card.ts (rerun pnpm nx run image-gen-tools:docs-card after a headline change), README.md, PRODUCT.md (Positioning).
architecture.md, stack.md and principles.md are now short index pages kept at their old paths so existing links and the sitemap keep working; do not delete them. A long page gets split into sub-pages next to it (stack-<area>.md, code-design.md, correctness.md, anti-patterns.md), and a new page must be added to site-pages.json, meta.json, the architecture index and the AGENTS.md doc table.

In the code: apps/docs/site-pages.json, docs/meta.json, docs/DOC_TEMPLATE.md section 6, AGENTS.md "Keeping the docs current".

## Tried and ruled out
Real folders (docs/how-it-works/layers.md, URLs like /docs/how-it-works/layers). Every part of the pipeline assumes a flat folder: site-pages.json holds bare basenames, siteUrl() in apps/docs/source.config.ts only maps files whose dirname is "docs", only the root meta.json is loaded, docs-lint shares the page list, image and relative links would break one level down, and the docs-site generator emits the same config. Folders would also change published URLs, and GitHub Pages has no redirects.
