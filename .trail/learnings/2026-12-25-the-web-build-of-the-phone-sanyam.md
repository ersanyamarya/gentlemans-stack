---
title: "The web build of the phone app needs care around popups, fonts, reloads and the browser test"
author: Sanyam
date: 2026-12-25
branch: feat/identity
cost: { minutes: 60, tokens: 312181 }
id: l-c58fdeaf
scope: repo
status: active
src: agent
touches:
  - apps/todo-mobile/lib/core/auth/auth_controller.dart
  - apps/todo-mobile/pubspec.yaml
  - apps/todo-mobile/README.md
---

## Decided
- A sign-in popup must be opened before anything is awaited, so the sign-in call starts before the stored token is cleared. Browsers block a popup opened after the tap has been handled.
- The app bundles its own font under the name Roboto too. Otherwise Flutter's web engine downloads Roboto from Google, which breaks the no-CDN-fonts rule.
- Inner pages are child routes opened with go, not push, so the address changes and a reload keeps the page.
- The browser test runs three times with two real page reloads.
- Nothing may come from Google's font server: the app bundles an emoji font for the browser and points Flutter's fallback-font address at itself. Scripts no bundled font covers show as boxes until a font for them is bundled.

## Tried and ruled out
- Reading or relying on the address inside the browser test: Flutter's test binding never writes it and tells the app it opened at the root. The test runner sets the address and the test hands it to the app.
- Pull to refresh in a desktop browser: a mouse cannot drag a Flutter list. Reload the page instead.

## Watch out
- env/.env points at localhost, which on the Android emulator is the phone itself. Pass the 10.0.2.2 URLs as dart-defines for Android runs.
- A release web build ignores the Auth emulator flag, and the browser may keep the previous build cached on the same port.
- Stopping a serve task by its port leaves the Nx watcher alive, and the next serve waits on it.
- A strict Content-Security-Policy needs hashes for the splash screen's inline script and the two FlutterFire injects. They change with upgrades.
- Only a release build under that policy showed the inline scripts. The real Firebase hosts are still unchecked.

In the code: apps/todo-mobile/lib/core/auth/auth_controller.dart, apps/todo-mobile/pubspec.yaml, apps/todo-mobile/integration_test/web_test.dart, apps/todo-mobile/test_driver/web_test.dart, apps/todo-mobile/README.md.
