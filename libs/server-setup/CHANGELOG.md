# Changelog

All notable changes to `@gentlemans-stack/server-setup` are listed here, newest first. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.0.0/). A release publishes this package only when it has an entry for
the release version.

## 1.3.0 (2026-12-26)

### Added

- First release on npm, as compiled JavaScript with type declarations.
- An optional `favicon` setting for the API reference page.

### Changed

- Compared with the 1.2.0 source: a rate limit rule that nothing enforces now throws on the endpoint's first call. If a second limiter handles that dimension, name it: `createClientIpRateLimitMiddleware({ otherDimensions: ["user"] })`.
