---
title: "A Mac capture must keep the app window in front, or the run stalls"
author: Sanyam
date: 2026-12-28
branch: feat/capture-tool
cost: { minutes: 141, tokens: 864239 }
id: l-e2daecfc
scope: repo
status: active
src: agent
touches:
  - docs/capture-tool-plan.md
  - tools/capture/README.md
  - tools/capture/src/lib/devices/mac-app-data.spec.ts
  - tools/capture/src/lib/devices/mac-app-data.ts
  - tools/capture/src/lib/run-capture.ts
  - apps/todo-mobile/brand-assets.config.json
  - apps/todo-mobile/capture.yaml
  - apps/todo-mobile/integration_test/capture_app.dart
  - apps/todo-mobile/integration_test/capture_harness_test.dart
---

## Decided
The capture tool brings the Mac app to the front every second during a run, although this steals focus, because a hidden window can stop drawing and the harness then waits for a frame that never comes.
## Tried and ruled out
Activating only once at the first screenshot was not enough: without repeated activation 1 of 3 runs stalled, with it 0 of 3 did (small sample).
## Watch out
Flutter keeps the demo build's defines in Xcode's generated config after a capture, so a later debug run from Xcode starts in demo mode on the real app ID and can clear its data. Run a config-only build to reset them until the tool does it.
In the code: tools/capture/src/lib/devices/mac-window.ts (keepInFront); reset with flutter build ios|macos --config-only.
