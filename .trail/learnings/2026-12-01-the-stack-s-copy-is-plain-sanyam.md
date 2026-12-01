---
title: "The stack's copy is plain and serious, credits Sanyam Arya, and claims only what the repo shows"
author: Sanyam
date: 2026-12-01
branch: main
cost: { minutes: 38, tokens: 362827 }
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
  - apps/docs/public/apple-touch-icon.png
  - apps/docs/public/favicon.ico
  - apps/docs/public/favicon.svg
---

## Decided
- Brand voice for the docs site and README: a calm senior engineer talking to a peer. Explain the mechanism instead of using adjectives, tie every claim to a file, command or check, and keep the "What it is not" list on the page.
- Positioning: a foundation for SaaS built with AI. Sign-in, an admin portal and workspaces exist before the first feature, and written rules keep AI-written code deployable.
- Workspaces are soft tenancy (one shared database). To call them teams or tenants, you ask the AI assistant to rename them and the repo's rules guide it. There is no hand-written rename recipe.
- Credit: "made by Sanyam Arya", linking to https://sanyamarya.com, in the landing footer and in the README.
- About 11 small 3D hats sit only in the side margins beside the content column, on screens 1280 px and wider. Nearer hats are bigger, less faint, and drift and turn faster on scroll. None of them pass behind text, so contrast holds.
- The logo is a low, wide hat tilted 28°, so beside the wordmark the g looks like it is wearing it. The 3D hat follows the same shape.
- Replaces the earlier margin-hat field, which was built and removed. The hero hat rests on the hero card's top-left corner, turns toward the pointer and tips its brim over links and buttons. When the footer wordmark comes into view, it drops in from above and lands on the g. Scrolling back up lifts it off and sends it home.
- The small rider in the layer walk rides the rail past the bullet points on scroll, as it did before.

## Tried and ruled out
- Advertising "app management": it doesn't exist as a feature, and the admin portal already covers it.
- Saying "multi-tenancy", "production-ready", "secure" or "ultimate" without backing, or quoting token counts.
- A full field of about 18 hats that pass behind panels: more immersive, but busier and riskier for text contrast.
- Hats only in the hero: too quiet for the immersive feel that was asked for.
- About 11 faint hats in the side margins: the user found it didn't look good.
- One hat travelling the whole page and stopping at every section: too much. Two places, plus the rail rider, read better.
- A 3D hat replacing the cursor, or a WebGL scene: not chosen.

## Watch out
- The hero headline splits into words and uses each word as a React key, so a repeated word collides as a key.
- The README credit stays in forks, so it credits the stack, not the fork's product.

In the code:
- The voice rules and banned words are in PRODUCT.md under Brand Commitments; the audience is in apps/docs/DESIGN.md.
- The landing copy is in apps/docs/src/routes/index.tsx (AREAS, STATUS, HEADLINE, AUTHOR).
- The root script is `docs:dev` = `pnpm nx run docs:dev`; init-project removes it along with the docs site.
- The layer-walk rider is found by data-hat="rail", and background hats use "drift". A new hat must set its kind, or the rider's motion grabs the wrong one.
- A hot reload between adding a component's usage and its import can leave the dev server's server-side render broken until a restart.

- apps/docs/src/components/landing/hat-field.tsx: the HATS list (depth, side, top %). Scale is 0.16 + 0.2 × depth and opacity is 0.14 + 0.3 × depth.
- hatDrift in use-landing-motion.ts: travel is 80 + 220 × depth px, the turn is 120 + 240 × depth degrees, scrub 0.8. It is inside the prefers-reduced-motion: no-preference block.
- The landing is a timeline that is built when it plays, not a scrub, so it always uses the current layout. A resize while the hat sits on the g re-places it in onRefresh.
- gsap.quickTo does not take the "scale" shorthand; use scaleX and scaleY.
- In dev the docs site serves a client-only shell, so fetching / shows no landing markup. Check prerendered HTML with pnpm docs:build.

- apps/docs/src/components/landing/journey-hat.tsx (JourneyHat, HatStop) and journey-motion.ts (hatLanding, hatGreeting).
- The rider is [data-layer-rider] in layer-walk.tsx, animated in use-landing-motion.ts.
- The landing triggers at "top 85%" of the footer wordmark. The drop takes 0.7 s, the squash-and-settle 0.55 s, and the lift-off runs at 1.7× speed.
