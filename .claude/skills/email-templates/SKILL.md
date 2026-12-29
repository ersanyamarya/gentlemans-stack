---
name: email-templates
description: "Create or edit React Email templates with typed props, light and dark modes, reusable shared styles, and React Email components. Use for templates under apps/email-templates/src/emails, following the welcome/notification examples."
argument-hint: "Describe the email template, its props, content, and action links"
---

# Email Templates

Templates only: no provider, credential, route or send wiring. Sending is `libs/email`'s
`sendEmail(emailClient, { to, subject, template, props })`; iam-service wires the auth mails in `src/lib/sign-in/better-auth/email/mails.ts`.

- Templates are `apps/email-templates/src/emails/*.tsx` (`welcome`, `notification`, `invitation`, `reset-password`, `verify-email`): a
  kebab-case file, an exported props type and a default component. Export a new one from `src/index.ts`.
- Wrap the body in `EmailLayout` (`src/email-layout.tsx`: `brandName`, `brandUrl`, `preview`) and import components from
  `react-email`, not web-only markup.
- Every styled element pairs `style={emailStyles.x}` with `className={emailClassNames.x}`, both from `src/email-styles.ts`.
  Light mode is the inline fallback; `emailDarkModeStyles` overrides by class. A style two templates share goes there.
- Colors, font and radius come from `ui-libs/design-tokens` through the generated `email-tokens.g.ts`; never type a hex value.
- Put URLs and names in props. Never promise a delivery or response time the system cannot keep.

Preview with `pnpm nx run email-templates:email:dev` (port 4300; the target name is the `package.json` script), check light
and dark, then run `email-templates:email:export` and `email-templates:typecheck`.
