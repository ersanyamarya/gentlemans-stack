# @gentlemans-stack/smtp-email-connector

Source-only Nodemailer SMTP adapter.

`createSMTPEmailConnector(logger, config)` verifies and closes an SMTP transport and exposes the
small `EmailClient` contract consumed by `libs/email`. This package owns only the Nodemailer
dependency set.

## Commands

- `pnpm nx typecheck smtp-email-connector`
- `pnpm nx test smtp-email-connector`
