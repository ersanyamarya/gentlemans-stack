# Changelog

All notable changes to `@gentlemans-stack/audit-domain` are listed here, newest first. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.0.0/). A release publishes this package only when it has an entry for
the release version.

## 1.5.0 (unreleased)

### Added

- First release on npm, as compiled JavaScript with type declarations.
- `createAuditDomainRepository` and `getAuditEventModel`, the Mongoose repository and model for the append-only `audit_events` collection.
- `createAuditMiddleware`, the oRPC middleware that records audit events for procedures.
