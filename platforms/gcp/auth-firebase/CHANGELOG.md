# Changelog

All notable changes to `@gentlemans-stack/auth-firebase` are listed here, newest first. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.0.0/). A release publishes this package only when it has an entry for
the release version.

## 1.3.0 (2026-12-26)

### Added

- First release on npm, as compiled JavaScript with type declarations.
- `./emulator` export, `createFirebaseEmulatorAuthProvider`, for local development and tests. It accepts unsigned tokens, so it refuses to start unless `NODE_ENV` is `development` or `test` and `FIREBASE_AUTH_EMULATOR_HOST` is set. It also refuses to start on Cloud Run (`K_SERVICE` set).
