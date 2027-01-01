# Changelog

All notable changes to `@gentlemans-stack/nx-plugin` are listed here, newest first. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.0.0/). A release publishes this package only when it has an entry for
the release version.

## Unreleased

## 2.0.0 (2027-01-01)

### Added

- New `mobile-app` apps have Riverpod, English and German, a layout for wide and narrow windows, onboarding, a screenshot mode, the offline sync engine with its tests, and `codegen` targets. Apps with native platforms get development and production flavors, and web apps a `docker:build` target. Existing apps are not touched.
- `project-files` copies an `add-synced-record` skill, and `add-flutter-page` describes the new app layout.

### Changed

- The `codegen` option of `mobile-app` does nothing; every app has the targets.

### Fixed

- `mobile-app-rename` works on an app whose Android `applicationId` differs from its namespace.

## 1.5.0 (2026-12-30)

### Added

- `deployable-service` with a database writes `src/migrate.ts` and a `migrate` target, a deploy step that runs the service's migrations.
  Existing services are not touched.
- `contract` takes `--plural`, and route paths and default collections use proper plurals (`category` gives `/categories`).

### Changed

- The `contract` and `domain` generators write a working example with `create`, `get` and `update` of a record with a
  `version`. A domain now depends on `app-errors` and `mongodb-connector`, and its tests run on a replica set.
- `deployable-service` writes the handlers when a contract and a domain of the same name are still that example, and a
  MongoDB service always keeps `Idempotency-Key` answers, so MongoDB must be a replica set.

### Fixed

- Generated code passes `pnpm check`, an `--auth=iam` service knows the web app's origin and iam-service's address, and
  `.env.example` and the README match.

## 1.4.0 (2026-12-29)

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
