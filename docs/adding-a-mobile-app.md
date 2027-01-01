---
title: Adding a mobile app
description: How to generate a Flutter app, what it starts with, and how to rename it.
---

# Adding a mobile app

Generate the app with the Nx plugin. The targets it gets are in [flutter-targets.md](flutter-targets.md). It needs the
Flutter SDK, and `--skipFlutter` writes files only.

```bash
pnpm nx g @gentlemans-stack/nx-plugin:mobile-app <name> [--platforms=ios,android,web,macos] [--syncApi]
```

## What you get

The generator creates `apps/<name>` as a Flutter project wrapped by `project.json`, so tasks run as
`pnpm nx run <name>:analyze|test|format|run`. Every app starts with the same base as `apps/todo-mobile`:

- Riverpod (`flutter_riverpod`): `main.dart` wraps the app in a `ProviderScope`.
- A `go_router` route table (`lib/core/router`) and `package:logging` (`lib/core/logging`).
- A theme and fonts generated from `ui-libs/design-tokens`, and a Design tokens screen.
- English and German texts (`assets/translations`), and a settings page with the language, the theme and the app version.
- Onboarding pages shown on the first start (`lib/features/onboarding`).
- A `development` and a `production` flavor on Android, iOS and macOS that install side by side (the development ID ends in
  `.dev`), release signing with the key outside the repository, and a check that fails a production build with a local address.
  A new app calls no service, so list each address in `lib/core/config/build_config.dart` when it does.
- With the web platform, a `Dockerfile`, `cloud-run.config.sh` and a `docker:build` target.
- The offline sync engine (`lib/core/sync`) with its tests. No record type is registered and there is no sign-in, so records
  stay on the device until you add one; the app's README, "Synced records", has the steps.
- A layout shell (`lib/core/layouts`): a sidebar on wide windows, a bottom bar on narrow ones.
- Dio, Retrofit, `swagger_parser` and `build_runner`, with the `codegen` and `codegen-check` targets.

The flavors are set up only when the generator runs `flutter create`: with `--skipFlutter` there are none.

A generated app has **no sign-in, workspaces or todos**, so no account screens. `apps/todo-mobile` is the worked example, with sign-in,
workspaces and todos against the real services. Add screens with the `add-flutter-page` skill.

Every app also gets `capture.yaml` (the screens for store pictures) and the capture harness. Add a screen to
`capture.yaml` with its route in `open`, then run `pnpm nx run <name>:capture`. The app's part of the harness,
`integration_test/capture_app.dart`, holds the start-up and theme code; `demo_data.dart` beside it is where made-up data goes. The yaml's rules are in [capture](capture.md) and
the frozen format in [tools/capture/SPEC.md](../tools/capture/SPEC.md).

## Generated Dart code

`codegen` runs `swagger_parser` on the app's `schemes/` (only once that folder exists), then `build_runner`. Run it
after the specs change. `--syncApi` adds `sync-api`, which fetches the specs from running services into `schemes/` and
then runs `codegen`. Do not run `codegen-check` at the same time as `test`: it cleans the `build_runner` output first.

## Languages

Texts live in `assets/translations/en.json` and `de.json`. `test/translations_test.dart` fails when the two files have
different keys, or when the code uses a key they lack.

To add a language:

1. Add `assets/translations/<code>.json` with every key from `en.json`.
2. Add it to `appLanguages` in `lib/core/localization/app_localization.dart`. The language setting lists it.
3. Add it to `CFBundleLocalizations` in `ios/Runner/Info.plist` and `macos/Runner/Info.plist`. The generator writes only
   `de` and `en` there.
4. Run `pnpm nx run <name>:test`.

Translate in `build` with `context.tr('key')`, so the widget rebuilds when the language changes. A text translated once
and kept (in state, or with `'key'.tr()` outside a widget) stays in the old language. `UserMessage` keeps the key
instead, for that reason.

## Layout

From 720 logical pixels (`AppShell.wideBreakpoint` in `lib/core/layouts/app_shell.dart`) the window shows a sidebar
(`sidebar_nav.dart`). Narrower, it shows a bottom bar. Both read the destinations in
`lib/core/layouts/app_destination.dart`.

To add a destination:

1. Add a `StatefulShellBranch` with its route to the `StatefulShellRoute` in `lib/core/router/app_router.dart`.
2. Add its `AppDestination` (icon, selected icon, label key) to `appDestinations`, in the same position as the branch.
3. Add the label key to both translation files.
4. Run `pnpm nx run <name>:test`.

## Keeping the base in sync

The generator's templates in `tools/nx-plugin/generators/mobile-app/files/` and `apps/todo-mobile` are one base.
`drift.spec.js` in that folder fails when a shared file differs from `apps/todo-mobile`, a package version differs, or
the codegen settings, the shared translations or the flavor, signing and address-check setup differ. A new template file must be listed there as shared or as the
generator's own. It runs with the nx-plugin tests and stays in the stack; `init-project` removes `tools/nx-plugin` from
a project.

## Design tokens

The app's theme and fonts are generated from `ui-libs/design-tokens`. Change a colour or font in `tokens.json`, never in
the app; [design tokens](tokens.md) explains the pipeline.

## Renaming an app

```bash
pnpm nx g @gentlemans-stack/nx-plugin:mobile-app-rename <name> [--newName] [--orgId] [--appName]
```

This changes the folder, Nx project, Dart package, bundle id or `applicationId`, and display name everywhere. Use
`--dry-run` first. A bundle id change is a new app identity on the stores.
