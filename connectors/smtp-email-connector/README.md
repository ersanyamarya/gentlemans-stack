# smtp-email-connector

Source-only Nodemailer SMTP adapter. `createSMTPEmailConnector(logger, config)` verifies and closes an SMTP transport and exposes the small `EmailClient` contract consumed by `libs/email`.

## Install

```bash
pnpm add @gentlemans-stack/smtp-email-connector evlog
```

Required peer: `evlog` ^2.41.0 (a peer of `connector-factory`). Nodemailer installs with it as a dependency.

The stack packages are released together; upgrade them together.

## Example

```ts
import { createSMTPEmailConnector } from "@gentlemans-stack/smtp-email-connector";
import { log } from "evlog";

const smtp = createSMTPEmailConnector(log, {
	from: "Team <team@example.com>",
	smtp: { host: "localhost", port: 1025 },
});
await smtp.connect();
await smtp.getConnection().send({ html: "<p>Hi Ada</p>", subject: "Hi", text: "Hi Ada", to: "ada@example.com" });
```

## API

This package owns only the Nodemailer dependency set.

- `createSMTPEmailConnector` (config: `SMTPEmailConfig`): sends mail over SMTP.
- Types: `EmailClient`, `EmailDelivery`, `EmailMessage`.

`from` in the config is the default sender and `replyTo` an optional default Reply-To. A message can set its own
`from` (passed to Nodemailer only when given) or `replyTo`, which wins over the default.

`connect` checks the server but does not fail on it: a failed check is logged as a warning, the health check reports it,
and `send` still tries. Both throw before `connect` and after `disconnect`.

## Contributor commands

```bash
pnpm nx run smtp-email-connector:typecheck   # type-check the package
pnpm nx run smtp-email-connector:test        # run the Vitest suite
```
