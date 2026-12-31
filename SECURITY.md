# Security

## Reporting a vulnerability

Do not open a public issue. Report it privately through GitHub: open the
[Security tab](https://github.com/ersanyamarya/gentlemans-stack/security) of this repository and choose "Report a vulnerability".
Name the affected package, the steps to reproduce and the impact. Only the maintainers see the report.

## What the stack already does

- **Identity** lives in one service (`services/iam-service`, Better Auth): httpOnly prefixed cookies, revocable database sessions,
  optional two-factor and passkeys. Only IAM reads the auth collections (`pnpm check:iam-boundary`), and
  `IAM_SERVICE_AUTH_DATABASE_NAME` can move them to their own database so other services' Mongo users cannot read password hashes.
- **Authorization** is intent-based per workspace and checked in every handler; mutations are recorded in an audit log.
- **Rate limits** are declared per procedure in the contract and enforced per client IP.
- **API responses** carry `X-Content-Type-Options`, `X-Frame-Options`, `Strict-Transport-Security` and `Referrer-Policy`.
- **The todo-ui pages** carry a Content-Security-Policy with a per-request nonce (`script-src 'self' 'nonce-…' 'strict-dynamic'`,
  no `unsafe-eval`), `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security` and `X-Content-Type-Options`.
- **CI** scans every pull request and a weekly schedule for committed secrets (gitleaks) and audits production dependencies
  (`pnpm audit`); Dependabot proposes dependency and GitHub Actions updates. See [docs/ci-cd.md](docs/ci-cd.md).
- **Telemetry** strips query strings (invite tokens) in the browser and again in the Collector.
- **Local infrastructure** binds to `127.0.0.1`.

Open items are in [docs/backlog.md](docs/backlog.md).
