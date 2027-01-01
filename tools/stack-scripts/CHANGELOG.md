# Changelog

All notable changes to `@gentlemans-stack/scripts` are listed here, newest first. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.0.0/). A release publishes this package only when it has an entry for
the release version.

## Unreleased

## 2.0.0 (2027-01-01)

### Added

- `flutter-firebase-setup`, `flutter-prepare-web-deploy` and `prepare-static-deploy`.
- `update` works on app products made with Firebase sign-in, and warns when `iam-service` is needed for new contracts.

### Changed

- `skills` writes each skill with the project's own names, and copies the Flutter skills only to a project with a Flutter app.
- `update` runs the copies without git hooks or install scripts.

### Fixed

- `docker-build` reads a Flutter app's version from `pubspec.yaml`.

## 1.5.0 (2026-12-30)

### Added

- `update` takes later stack changes into the files a project copied from the stack.
- `check-bundle-size`, `check-iam-boundary`, `check-mutations`, `docs-lint`, `review-focus` and `worktree-env`.

### Changed

- `check-mutations` leaves out `src/migrate.ts`, an entry point like `src/main.ts`.

### Fixed

- `docker-build` and `bump` accept the config file that `init-project` writes.

## 1.4.0 (2026-12-29)

### Added

- `stack-scripts skills` copies the stack's skills into a project without touching project-owned skills or agentry shelf links.

## 1.3.0 (2026-12-26)

### Added

- `design-tokens` (`--check`) generates CSS variables, Flutter constants and fonts from `ui-libs/design-tokens`.
- First release on npm: the `stack-scripts` command, with its Docker, Flutter, check, observability, release and agent stop-hook
  commands, and the `gentlemans-stack.config.json` settings.
