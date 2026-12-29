# Changelog

All notable changes to `@gentlemans-stack/scripts` are listed here, newest first. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.0.0/). A release publishes this package only when it has an entry for
the release version.

## Unreleased

### Changed

- `check-mutations` leaves out `src/migrate.ts`, an entry point like `src/main.ts`.

## 1.4.0 (2026-12-29)

### Added

- `stack-scripts skills` copies the stack's skills into a project without touching project-owned skills or agentry shelf links.

## 1.3.0 (2026-12-26)

### Added

- `design-tokens` (`--check`) generates CSS variables, Flutter constants and fonts from `ui-libs/design-tokens`.
- First release on npm: the `stack-scripts` command, with its Docker, Flutter, check, observability, release and agent stop-hook
  commands, and the `gentlemans-stack.config.json` settings.
