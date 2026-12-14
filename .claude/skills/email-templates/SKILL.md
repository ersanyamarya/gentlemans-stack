---
name: email-templates
description: "Create or edit React Email templates with typed props, light and dark modes, reusable shared styles, and React Email components. Use for templates under apps/email-templates/src/emails, following the welcome/notification examples."
argument-hint: "Describe the email template, its props, content, and action links"
---

# Email Templates

Create maintainable, responsive React Email components following the pattern already established by `apps/email-templates`' `welcome` and `notification` templates. This skill changes templates only — it does not add email providers, credentials, API routes, database calls, or send wiring; that's a separate concern, owned by `libs/email`'s `sendEmail`.

## When to use

- Add a new email template under `apps/email-templates/src/emails/`.
- Edit an existing template (`welcome.tsx`, `notification.tsx`) or add typed template props.
- Refine email copy, layout, responsive behavior, or light/dark mode styling.
- Extract shared email styles or primitives used by multiple templates.

## Architecture Map

- `apps/email-templates/src/emails/welcome.tsx`, `notification.tsx` — the two reference templates. Each exports a typed props type and a default component.
- `apps/email-templates/src/email-layout.tsx` — the shared `EmailLayout` wrapper: brand header, `children`, footer rule + link, and the `Head` block wiring `color-scheme`/`supported-color-schemes` meta tags plus the dark-mode `<style>` block. Every template renders through this, not its own `Html`/`Body`/`Container`.
- `apps/email-templates/src/email-styles.ts` — the single source of shared inline style objects (`emailStyles`), matching CSS class names (`emailClassNames`) for the `@media (prefers-color-scheme: dark)` overrides (`emailDarkModeStyles`), and the light-mode values every template/layout piece pulls from. Add a new style key here, not inline in a template, the moment two templates would otherwise duplicate a style object.
- `apps/email-templates/src/index.ts` — re-exports the templates and layout for consumers.
- `libs/email/src/send-email.ts` — the separate "actually sends it" concern: `sendEmail(emailClient, { to, subject, template, props })` renders a template component (from this app) to HTML + plaintext via `@react-email/render` and sends it through `connectors/smtp-email-connector`. This skill never touches that file or wires a new template into it — a template only becomes "sendable" by being passed as the `template` argument at the call site, no registration step in this app.

## Procedure

1. **Inspect the current project.** Read the target template (or the closest of `welcome.tsx`/`notification.tsx` if creating a new one), `email-layout.tsx`, and `email-styles.ts`. Confirm the requested template name, props, preview text, and CTA behavior, and whether an existing style in `emailStyles`/`emailClassNames` should be reused rather than duplicated.
2. **Define the props contract.** Add a small exported `type` for dynamic values (see `WelcomeEmailProps`: `name`, `actionUrl`, optional `actionLabel`/`brandName`/`brandUrl` with defaults). Use sensible defaults for optional props. Keep URLs, names, labels, and content data in props rather than hardcoding environment-specific values. Do not add provider or API dependencies.
3. **Write the content.** Keep copy plain and generic — this is boilerplate, not a branded product; there is no house tone document to follow, so match the neutral, direct voice of `welcome.tsx`/`notification.tsx` ("Hey {name}, welcome aboard!"). Never invent a response-time or delivery promise the surrounding system can't back up.
4. **Compose with `EmailLayout` and React Email primitives.** Wrap the template body in `EmailLayout` (passing `brandName`, `brandUrl`, `preview`), then use `Text`, `Section`, `Button`, and other `react-email` primitives (since React Email 6 every component and `render` come from that one package, and `@react-email/components` is deprecated) inside it — see both reference templates for the shape. Before composing a custom pattern, check the [React Email components docs](https://react.email/components) for a suitable existing pattern. Keep semantic structure and meaningful `alt` text for any images.
5. **Apply styles from `email-styles.ts`.** Every element pairs a `style={emailStyles.x}` (inline, for clients that ignore `<style>`/classes) with `className={emailClassNames.x}` (for the dark-mode override block) — see how `WelcomeEmail`'s `Text`/`Section`/`Button` do both. Don't invent a new ad hoc color or spacing value inline; add it to `emailStyles` if it's reusable, or scope it locally only if it's genuinely template-specific.
6. **Support both color modes.** Light mode (the values in `emailStyles`) is the baseline fallback rendered when a client ignores media queries. Dark-mode overrides live in `emailDarkModeStyles` in `email-styles.ts`, scoped by `emailClassNames`, and are already wired into `EmailLayout`'s `<Head>` — a new template automatically gets dark-mode support for anything styled through the shared `emailStyles`/`emailClassNames` pair. Only add new dark-mode CSS rules there if you introduce a genuinely new styled element the existing rules don't already cover.
7. **Centralize repeated styling.** If two or more templates would share a style, add it to `emailStyles`/`emailClassNames` (and its dark-mode counterpart) in `email-styles.ts` rather than duplicating a style object per template. Keep template-specific styles (if any) local to that template file.
8. **Keep action links safe and explicit.** Use typed URL props for CTAs and links (`actionUrl`, `brandUrl`). Never add a real provider, tracking service, secret, or API call. A placeholder default (`brandUrl = "https://example.com"`) is fine until a real one exists.
9. **Preview and validate.** From the repository root, run the app's React Email preview command and inspect the template in light and dark appearance where the preview/client allows it. Export the template to HTML/plain text and review both outputs. Run the focused Nx typecheck and repository check:
   - `pnpm nx run email-templates:email:dev` (or `pnpm --filter @gentlemans-stack/email-templates email:dev`) — local preview server; the target name is the literal `package.json` script name (`email:dev`/`email:build`/`email:export`), since these are inferred npm-script targets, not `@nx/vite`-provided `dev`/`build`
   - `pnpm nx run email-templates:email:build` / `email-templates:email:export` — build/export
   - `pnpm nx run email-templates:typecheck` — this one _is_ the standard inferred TypeScript target (`@nx/js/typescript` plugin), unlike the script-based targets above
   - the repo's lint/format check on touched files
10. **Report the integration boundary.** Summarize the template file, props, shared styles added/changed, validation performed, and explicitly state that no send wiring was introduced — mention that `libs/email`'s `sendEmail(emailClient, { to, subject, template, props })` is the separate piece that actually renders-and-sends a template once a caller wants to use it.

## Implementation checklist

- [ ] Template lives under `apps/email-templates/src/emails/` and has a descriptive kebab-case filename.
- [ ] Component has an exported props type and defaults for optional props.
- [ ] `Preview` text (passed through to `EmailLayout`) is present and matches the main subject/message intent.
- [ ] Layout wraps the template body in `EmailLayout` and uses React Email components rather than arbitrary web-only markup.
- [ ] Every styled element pairs an inline `style` from `emailStyles` with a `className` from `emailClassNames` so dark mode applies.
- [ ] Repeated styles are added to `emailStyles`/`emailDarkModeStyles` rather than duplicated inline across templates.
- [ ] Images (if any) have useful `alt` text; links and buttons have meaningful labels.
- [ ] No sending provider, API connection, database access, credentials, or environment requirement was added — that's `libs/email`'s `sendEmail`, not this skill.
- [ ] Typecheck, export, and repository checks pass.
