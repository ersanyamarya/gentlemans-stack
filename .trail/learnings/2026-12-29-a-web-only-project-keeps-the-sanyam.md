---
title: A web-only project keeps the token build settings that mention the phone app
author: Sanyam
date: 2026-12-29
branch: feat/starter
cost: { minutes: 22, tokens: 311382 }
id: l-fad6f76a
scope: repo
status: active
src: agent
touches:
  - ui-libs/design-tokens/package.json
---

## Decided
The web product removes the Flutter app, but keeps the cache inputs and outputs of the design token target that name app pubspec files and Dart outputs.

In the code: ui-libs/design-tokens/package.json keeps its globs; scripts/project/lib/product.mjs lists what goes; flutterReferences there allows this file.

## Tried and ruled out
Removing those globs with the rest of Flutter. An app added later with the mobile-app generator would hit a cached token run and get no theme file.

## Watch out
The lists in scripts/project/lib match exact text and fail when a page is reworded. The script list runs after them on the edited tree, so node --test scripts/project/product.test.mjs runs both in order.
