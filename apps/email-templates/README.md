# email-templates

React Email templates for welcome, notification, password reset, email verification and invitation emails.

## API

- `WelcomeEmail`: welcome email component, props `{ actionUrl, name }`.
- `NotificationEmail`: notification email component, props `{ title, body }`.
- `ResetPasswordEmail`, `VerifyEmailEmail`: account mails, props `{ actionUrl, expiresInMinutes, name }`.
- `InvitationEmail`: workspace invitation, props `{ actionUrl, expiresInDays, inviterName, workspaceName }`.
- `renderEmail`: server-side function to render an email to HTML string.
- `RenderedEmail`: type for the rendered email result.

## Commands

```bash
pnpm nx run email-templates:email:build    # compile templates
pnpm nx run email-templates:email:dev       # run dev server at http://localhost:4300
pnpm nx run email-templates:email:export    # export compiled emails to dist/emails
```