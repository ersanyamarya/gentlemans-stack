---
title: Design tokens
description: How one tokens.json file sets the colours, radii, fonts and motion of the web apps, every Flutter app and the email templates.
---

# Design tokens

## What it does

`ui-libs/design-tokens/src/tokens.json` is the only place colours, radii, fonts and motion are defined. A generator turns
it into the CSS, Dart and TypeScript each platform reads, so the web, mobile and email look like one product.

## How it works

![tokens.json generates the web CSS, the Flutter themes and the email constants, and generate-check fails when one is stale](diagrams/design-tokens-pipeline.svg)

Edit `tokens.json`, then run `pnpm nx run design-tokens:generate`. It rewrites these outputs.

- Web: `tokens.css` for every `ui-libs/*` design system whose `globals.css` imports it, with WOFF2 fonts compressed
  from the TTFs.
- Flutter: `lib/core/theme/app_tokens.g.dart` and the bundled fonts in every Flutter app under `apps/`.
- Email: `apps/email-templates/src/email-tokens.g.ts`, with literal colours, because mail clients ignore CSS variables.
- Docs: [the token table](design-tokens.md), a generated page with every value in light and dark.

Status colours (danger, info, success and warning, each in base, on, container and onContainer) map to shadcn class
names such as `bg-success`, and to Material's `error*` roles plus `context.status` in Flutter.

A project may add its own colours, radii and fonts. They are generated under their token names (`glassRim` is
`--glass-rim` and `color-glass-rim`; `onKit` is `--kit-foreground` when there is a `kit`), and a name the shadcn mapping
already uses, such as `--accent`, keeps the mapped value. A project needs no copy of the generator: it runs
`stack-scripts design-tokens`.

## Why it's this way

- One source means a brand change is one edit, and no platform drifts from the others.
- Fonts are files in `ui-libs/design-tokens/fonts/`, bundled into each app, so nothing loads from a font CDN and the apps
  work offline. The emoji font (`font.emoji`, `flutterOnly`) is for Flutter in a browser, which would otherwise fetch
  emoji from Google; web apps and phones use their own.
- Generated files can be checked: `pnpm nx run design-tokens:generate-check` fails when an output is stale.

## In the code

- `ui-libs/design-tokens/src/tokens.json` is the source; the [package README](../ui-libs/design-tokens/README.md) covers
  the generator. It formats the Flutter themes with `dart format`, so it needs the Dart SDK.
- The live view is the `/design` route in `apps/todo-ui` and the Design tokens screen in `apps/todo-mobile`.
- Shadows are not tokens yet: they are written in `ui-libs/design-system/src/styles/globals.css`.

## Rules

- Never hand-edit a generated file: `tokens.css`, `app_tokens.g.dart`, `email-tokens.g.ts`, `design-tokens.md` or the
  bundled fonts.
- Never write a colour, radius or font name in app code; use a token.
- Run `design-tokens:generate-check` after changing `tokens.json` or a theme file.
