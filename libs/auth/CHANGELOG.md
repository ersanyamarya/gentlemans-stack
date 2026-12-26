# Changelog

All notable changes to `@gentlemans-stack/auth` are listed here, newest first. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.0.0/). A release publishes this package only when it has an entry for
the release version.

## 1.3.0 (2026-12-26)

### Added

- First release on npm, as compiled JavaScript with type declarations.

### Changed

- Compared with the 1.2.0 source: IAM sessions and intent guards moved to `@gentlemans-stack/auth-iam`.
- `createAuthenticateMiddleware` no longer counts failures itself. Pass `{ onFailure }` to keep the `auth.failures` metric.
