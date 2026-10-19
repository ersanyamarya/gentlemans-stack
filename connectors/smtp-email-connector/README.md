# @gentlemans-stack/smtp-email-connector

Source-only Nodemailer SMTP adapter.

`createSMTPEmailConnector(logger, config)` verifies and closes an SMTP transport and exposes the
small `EmailClient` contract consumed by `libs/email`. This package owns only the Nodemailer
dependency set.

Config: `from` is the default sender and `replyTo` an optional default Reply-To. A message can set its own
`from` (passed to Nodemailer only when given) or `replyTo`, which wins over the default.

## API

- `createSMTPEmailConnector` (config: `SMTPEmailConfig`): sends mail over SMTP.
- Types: `EmailClient`, `EmailDelivery`, `EmailMessage`.

## Commands

- `pnpm nx typecheck smtp-email-connector`
- `pnpm nx test smtp-email-connector`
