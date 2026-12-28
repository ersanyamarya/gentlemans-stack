---
title: "A Mac capture must keep the app window in front, or the run stalls"
author: Sanyam
date: 2026-12-28
branch: feat/capture-tool
cost: { minutes: 24, tokens: 37741 }
id: l-f3183aa7
scope: repo
status: active
replaces: l-e2daecfc
src: agent
touches:
  - tools/capture/src/lib/devices/mac-window.ts
  - tools/capture/src/lib/drivers/flutter.ts
---

## Decided
The capture tool brings the Mac app to the front every second during a run, although this steals focus, because a hidden window can stop drawing and the harness then waits for a frame that never comes.
## Tried and ruled out
Activating only once at the first screenshot was not enough: without repeated activation 1 of 3 runs stalled, with it 0 of 3 did (small sample).
## Watch out
Flutter keeps a demo build's defines in Xcode's generated config, so a later Xcode debug run would start in demo mode on the real app ID and clear its data. The tool now rewrites that config after each device; keep that step.
In the code: tools/capture/src/lib/devices/mac-window.ts (keepInFront) and resetBuildSettings in tools/capture/src/lib/drivers/flutter.ts.
