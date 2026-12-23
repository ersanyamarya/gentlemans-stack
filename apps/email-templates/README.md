# email-templates

React Email templates for welcome and notification emails.

## API

- `WelcomeEmail`: welcome email component, props `{ name, url }`.
- `NotificationEmail`: notification email component, props `{ heading, body }`.
- `renderEmail`: server-side function to render an email to HTML string.
- `RenderedEmail`: type for the rendered email result.

## Commands

```bash
pnpm nx run email-templates:email:build    # compile templates
pnpm nx run email-templates:email:dev       # run dev server at http://localhost:4300
pnpm nx run email-templates:email:export    # export compiled emails to dist/emails
```