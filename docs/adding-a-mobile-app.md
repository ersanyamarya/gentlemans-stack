---
title: Adding a mobile app
description: How to generate a Flutter app, what it starts with, and how to rename it.
---

# Adding a mobile app

Generate the app with the Nx plugin. The targets it gets are in [flutter-targets.md](flutter-targets.md). It needs the
Flutter SDK, and `--skipFlutter` writes files only.

```bash
pnpm nx g @gentlemans-stack/nx-plugin:mobile-app <name> [--platforms=ios,android,web,macos] [--syncApi] [--codegen]
```

## What you get

The generator creates `apps/<name>` as a Flutter project wrapped by `project.json`, so tasks run as
`pnpm nx run <name>:analyze|test|format|run`. The app has a theme generated from `ui-libs/design-tokens` and a Design
tokens screen. It is wired through a `go_router` router (`lib/core/router`) and `package:logging` (`lib/core/logging`).

`apps/todo-mobile` is the worked example. It is a shell with no API calls yet. Add screens with the `add-flutter-page`
skill, and run the `flutter-quality-gate` skill before you finish.

## Design tokens

The app's theme and fonts are generated from `ui-libs/design-tokens`. Change a colour or font in `tokens.json`, never in
the app; [design tokens](tokens.md) explains the pipeline.

## Renaming an app

```bash
pnpm nx g @gentlemans-stack/nx-plugin:mobile-app-rename <name> [--newName] [--orgId] [--appName]
```

This changes the folder, Nx project, Dart package, bundle id or `applicationId`, and display name everywhere. Use
`--dry-run` first. A bundle id change is a new app identity on the stores.
