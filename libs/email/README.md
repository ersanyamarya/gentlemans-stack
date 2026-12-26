# email

Transport-agnostic React Email rendering for services.

## Install

```bash
pnpm add @gentlemans-stack/email react
```

Required peer: `react` ^19.3.1.
Optional peer `@types/react` ^19.3.4: needed only in a TypeScript project that uses the React types.
`@react-email/render` installs with it as a dependency.

The stack packages are released together; upgrade them together.

## Example

```ts
import { sendEmail } from "@gentlemans-stack/email";
import { createElement } from "react";

const sender = {
	send: (message: { html: string; subject: string; text: string; to: string | string[] }) => Promise.resolve(message.to),
};

const welcome = (props: { name: string }) => createElement("p", null, `Welcome, ${props.name}`);

const delivered = await sendEmail(sender, {
	props: { name: "Ada" },
	subject: "Welcome",
	template: welcome,
	to: "ada@example.com",
});
console.log(delivered); // "ada@example.com"
```

## API

`sendEmail(sender, input)` renders a template to HTML and plaintext, then calls the injected sender. An optional `from` in the input overrides the transport's default sender for that message; it is passed to the sender only when set. The sender's delivery result type is inferred and returned unchanged. A connected `smtp-email-connector` client is one compatible sender, but this package does not depend on SMTP or any other delivery adapter.

- `sendEmail` (input: `SendEmailInput`) sends a rendered template through an `EmailSender`.
- Types: `EmailSender`, `EmailTemplate`, `SendEmailInput`.

## Contributor commands

```bash
pnpm nx run email:typecheck   # type-check the package
pnpm nx run email:test        # run the Vitest suite
```
