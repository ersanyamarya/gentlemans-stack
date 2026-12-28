# Changelog

All notable changes to `@gentlemans-stack/nx-plugin` are listed here, newest first. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.0.0/). A release publishes this package only when it has an entry for
the release version.

## 1.4.0 (2026-12-28)

### Changed

- The `mobile-app` generator writes a `capture.yaml`, `capture_harness_test.dart` and `capture_app.dart` instead of `capture_test.dart` and `capture_actions.dart`.
- `mobile-app-rename` also renames the app in `capture.yaml`.

## 1.3.0 (2026-12-26)

### Added

- First release on npm. The model, contract, domain, connector, MCP server and service generators work in a project outside
  the stack: new packages get the project's npm scope, stack packages come from npm, and missing catalog entries are added.
- The web app, docs site and mobile generators work outside the stack too: scripts run as `stack-scripts` commands, a starter
  `ui-libs/design-tokens` is written where there is none, and `mobile-app` takes the organisation ID from `--orgId` or
  `gentlemans-stack.config.json`.
- A `project-files` generator that writes the editor, lint, config, analysis and skill files once.
