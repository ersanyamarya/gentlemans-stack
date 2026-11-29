# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Developers starting a new SaaS product from this monorepo boilerplate. They fork it, rebrand through `ui-libs/design-tokens/src/tokens.json`, then build B2B surfaces on top: dashboards, auth, workspace and admin screens, settings, forms and data tables. The end users of the apps they build are business users doing routine work.

## Product Purpose

A production-grade stack (Nx monorepo, oRPC services, Better Auth, MongoDB, React web app, Flutter mobile app, email templates) whose design system must make a freshly forked app look like a premium SaaS product with no design work from the developer. Success: a developer changes tokens, runs one generate command, and web, Flutter and email all look like one coherent, polished product.

## Positioning

One token file drives three platforms. The web theme, every Flutter app's theme and the email colors are generated from `tokens.json`, so a rebrand is a single edit and the three stay in sync.

## Operating Context

- Web: `ui-libs/design-system` (shadcn/ui + Tailwind v4, props-only components, forms via the schema-driven form builder, `DataTable`); `apps/todo-ui` is the live worked example and `/design` shows the tokens.
- Mobile: `apps/todo-mobile` (Flutter) reads `app_tokens.g.dart`, with fonts bundled from `ui-libs/design-tokens/fonts`.
- Email: `apps/email-templates` reads `email-tokens.g.ts` (literal colors; mail clients ignore CSS variables).
- Generated outputs are never hand-edited: `pnpm nx run design-tokens:generate`, checked by `design-tokens:generate-check`.

## Capabilities and Constraints

- Tokens cover light and dark colors, status colors (danger, info, success, warning), radii, border width, font and motion. Status colors map to shadcn (`bg-success`, `bg-destructive-container`) and Material roles.
- Components stay props-only and i18n-free (apps pass labels); only `src/form/` may import `@tanstack/react-form`.
- Any change must regenerate cleanly for web, Flutter and email, and keep existing specs, stories and Storybook building.
- Current font is Inter (Bold, Medium, SemiBold bundled as TTF and WOFF2); changing it means supplying licensed font files.

## Brand Commitments

None confirmed. The user asked for a premium SaaS platform look; the visual world is decided later, not here.

## Evidence on Hand

`apps/todo-ui` pages (login, admin, workspace, settings, `/design`), Storybook stories for the design system, and the generated `docs/design-tokens.md` swatch table. No customer logos, testimonials or brand assets exist; do not invent any.

## Product Principles

- One source of truth: a visual change starts in `tokens.json`, never in a generated file.
- A fork looks finished on day one: defaults must read as premium, not as an unstyled starter.
- Rebrandable by tokens: components use semantic tokens, never hard-coded colors, so a new palette re-themes everything.
- Web, Flutter and email stay visually consistent.
- Accessible by default in light and dark.

## Accessibility & Inclusion

No product-specific standard recorded. Keep WCAG AA contrast in both light and dark and visible focus states, since this is a boilerplate others inherit.
