# Email

Transport-agnostic React Email rendering for services.

`sendEmail(sender, input)` renders a template to HTML and plaintext, then calls the injected sender. The sender's delivery result type is inferred and returned unchanged. A connected `@gentlemans-stack/smtp-email-connector` client is one compatible sender, but this package does not depend on SMTP or any other delivery adapter.
