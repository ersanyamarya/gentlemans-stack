# Docs site design brief

Status: shipped (set piece A plus C: layer walk, then a live rebrand demo; the hero claim is the sharper line on the page). Covers two pages of `apps/docs`. It does not replace
the root `PRODUCT.md` and `DESIGN.md`, which describe the boilerplate's own Operate-mode design system.

## Job and audience

- **Landing page (Persuade).** A developer or tech lead who found the repo and decides in one scroll whether to fork it, and
  the product person who has to trust that choice. They are skeptical of boilerplates and of AI-written code. They need to see
  what it is, what it is not, and why the choices are defensible. The voice is in the root `PRODUCT.md` under Brand Commitments.
- **Docs pages (Read).** The same people, later, looking up a rule, a recipe or a reason.

## Outcome and proof

- Landing success: the visitor clicks into `/docs` or the GitHub repo.
- Evidence on hand: the README feature table, `docs/principles.md`, `docs/stack.md`, the roadmap. No customers, logos,
  numbers or testimonials exist, so none appear. Every claim links to the page that backs it.
- Product truth: the repo is a boilerplate you download under your own name with one command (`tiged` plus `scripts/project/init-project.mjs`), not a published package. Say so on the page.

## Selected direction

- **Visual authority.** Reuse the Terminal matte world from the root `DESIGN.md`: green-tinted ground, near-black ink, one
  signal green, Inter body with JetBrains Mono headings, hairline borders. The site then shows the stack's own design system. Colors and type come from the
  tokens (mapped to `--color-fd-*` in Phase 5); no new palette.
- **Structure.** One long page, six short sections, one interactive set piece. Docs pages stay in the Fumadocs layout,
  restyled by tokens only.
- **Motion.** Behind `prefers-reduced-motion: no-preference`. Content is prerendered HTML first; motion only reveals it.

## Proposed section order

1. Hero: the claim, what it is in one line, two actions (Read the docs, View on GitHub).
2. What you get: the eight areas from the README table, one line each, each linking into the docs.
3. Set piece (see options below).
4. Principles: six lines (contract-first, one job per package, generate don't copy, YAGNI, boundaries enforced, no classes),
   linking to `/docs/principles`.
5. AI-native: `AGENTS.md`, repo skills, the docs map. The one place that says the docs are the agent rulebook.
6. Honest status: what it is not, and the roadmap's top items with their markers.
7. Footer: docs, GitHub, license status.

## Set piece options

| Option | What the visitor sees | Cost | Motion | Performance |
| --- | --- | --- | --- | --- |
| **A. Layer walk** | Scrolling steps down the monorepo layers (models, libs, contracts, domains, services, apps); each layer lights up with its real package names | Low. CSS only, static markup | CSS scroll-driven animations, fallback is all layers visible | No JS, no layout shift |
| **B. One request, end to end** | A trace waterfall from browser to oRPC handler to Mongo, spans drawing in; ties to the OpenTelemetry claim | Medium. Inline SVG, hand-authored from the real span names | Spans animate in once on view | Small, no JS if driven by CSS |
| **C. Rebrand live** | A mock card in web, Flutter and email frames; three palette swatches re-theme all three at once, and the real logo mark in each frame follows the accent. Ties to "one token file" | Medium. One small client island | Colors transition 150 ms | One island of JS, lazy on view |

Recommendation: **A** as the base because it is the cheapest and teaches the architecture. **C** is the most memorable but
the only one that needs JavaScript, and the three frames must be real, not mocked from invented screens. B needs care so
the span names are real.

## Boundaries and anti-goals

- No stock illustrations, no gradient text, no hero metric row, no logo wall, no invented numbers.
- No scroll-jacking. Native scroll always.
- No client-only render of the main copy.

## Constraints

- Static prerender at the root of `gentlemans-stack.sanyamarya.com`; assets use `import.meta.env.BASE_URL`.
- WCAG AA in light and dark, visible focus, no horizontal scroll at 375, 768 and 1280 px.
- Reduced motion removes scroll-driven and autoplay motion.
- Core Web Vitals: hero text in the first HTML, fonts preloaded, no layout shift.
