# Changelog

All notable changes to `@gentlemans-stack/idempotency` are listed here, newest first. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.0.0/). A release publishes this package only when it has an entry for
the release version.

## Unreleased

## 1.5.0 (2026-12-30)

### Changed

- **Breaking for code that calls `save` with a session and no claim:** in the MongoDB store it now replaces only a pending claim
  and throws when there is none. This stops a call that outlived its claim from applying its write a second time.

## 1.4.0 (2026-12-29)

### Added

- `createMongoIdempotencyStore`, a MongoDB store that can join the handler's transaction.
- `runInTransaction` commits the handler's writes and its saved response together. The handler gets the session as `context.dbSession`.
- `resultTtlMs` sets how long a finished response is replayed (24 hours by default).

### Changed

- A custom store's `save` takes an optional fourth argument, `{ session }`, and records can carry a `subject`.

## 1.3.0 (2026-12-26)

### Added

- First release on npm, as compiled JavaScript with type declarations.
- Idempotency key middleware with memory and Redis stores.
