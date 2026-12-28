# `@gentlemans-stack/capture`

Screenshots and journey videos of an app from one `capture.yaml`, on made-up data, checked before they replace the last good
output. Six drivers run today: `flutter` (iOS simulators, Android emulators and this Mac's windows), `harness` (the project's own
script or test, drawing offscreen frames, for any stack), `playwright` (web apps and browser extensions in Chromium), `vhs`
(terminal apps), `maestro` (native iOS and Android apps) and `vscode` (VS Code extensions). The contract is [SPEC.md](./SPEC.md). The guide for this repo is
[docs/capture.md](../../docs/capture.md). The package is not on npm yet.

A Mac demo build that clears its data (`demo.wipesAppData`) uses your own library, so the tool refuses it when its app ID already has data that no capture created. Give the demo build its own app ID.

A Mac capture brings the app to the front every second while it runs, because a hidden window can stop drawing. Leave the Mac alone until it finishes.

After each Flutter device the tool rewrites the Xcode build settings without the demo defines. A run whose checks fail keeps its pictures in `<output>/rejected/`.

Journey videos need `ffmpeg` and `ffprobe`. Filming a Mac window also needs Screen Recording permission for your terminal, and resizing the window needs Accessibility.

## Usage

```bash
# Validate capture.yaml and report features this version does not have yet. Starts nothing.
node tools/capture/src/cli.ts check --root <project>

# Capture every selected screen, check the result, replace the output only when every check passes.
node tools/capture/src/cli.ts run --root <project> [--app=<name>] [--device=<name>] [--theme=<light|dark>] [--only=<screen or journey>]

# Print the apps, devices, themes, screens, journeys and outputs. Starts nothing.
node tools/capture/src/cli.ts list --root <project>
```

`run` is the default command. `--device`, `--theme` and `--only` may be repeated. `--only` takes a screen or a journey name.
Exit codes: `0` success, `1` something ran and failed (a device, permission, port, service, harness, recording or check),
`2` wrong usage or an invalid `capture.yaml` (nothing started), `130`/`143` interrupted. The published bin is `stack-capture`
(`run`, `check`, `list`).

`capture.yaml` starts with `version: 1`. The JSON Schema is at `schemas/capture.schema.json`. Every problem in the file,
with its path, is listed at once.

The `harness` driver runs the project's own Node script (or any command) with a plan file (`CAPTURE_PLAN_FILE`). The script
writes its pictures and reports events as `CAPTURE {...}` lines. [examples/harness](./examples/harness) is a working example,
and [harnesses/](./harnesses) holds the reusable Dart and Rust harness sources (see its README).

The `playwright` driver (SPEC 5.2) needs nothing in the app but its demo data: `playwright.baseUrl` or `playwright.extension`,
`playwright.routes` for pages served from disk, and `demo.seed` for a script that fills the browser's storage. It uses the
Chromium of `playwright-core` (`npx playwright-core install chromium`).

The `vhs` driver (SPEC 5.2) needs [VHS](https://github.com/charmbracelet/vhs) 2 (`brew install vhs`). `open` is the shell
command that starts the app, with an empty `HOME` that the command fills with made-up data.

The `maestro` driver (SPEC 5.2) needs Maestro 2 (`brew tap mobile-dev-inc/tap && brew install mobile-dev-inc/tap/maestro`) and a
build of the app with made-up data. See [examples/ios-swiftui](./examples/ios-swiftui).

On `android-emulator` devices, `flutter` and `maestro` need `adb`, and journey videos need `scrcpy`. Phones are never used.

The `flutter` driver runs a Flutter app's own harness (SPEC 6 and 7): `flutter drive` runs
`integration_test/capture_harness_test.dart` on each `ios-simulator` device, and the Mac window (`mac-window`) is grabbed
with `screencapture` after each `CAPTURE_SHOT`. The app's part of the harness is `integration_test/capture_app.dart`
(start, ready, open a route, set a theme, named steps). An app whose harness file is missing but has the 1.3.0
`integration_test/capture_test.dart` still runs through the old harness; its `index.json` reports protocol 0.

`pnpm nx run <app>:capture` runs `brand-assets capture`, which runs this tool for an app with `capture.yaml`. Before any
service or build starts, `run` checks that Flutter is installed, that each simulator resolves to exactly one booted device
(it never boots or wipes one), and that no two devices name the same simulator.

The npm package ships `schemas/`, `examples/` and `harnesses/`.

## API

The package exports these from `src/index.ts`:

- `runCapture(options)`: validate, capture and check a project; returns the exit code and messages.
- `loadConfig(file, root)` and `validateConfig(raw, root)`: read and validate a `capture.yaml`. `loadConfig` throws an error
  whose message lists every problem.
- `checkOutputSafety(config, appFile, root)`: the safe-output rule of SPEC section 8.3.
- `checkCaptures(options)`, `planShotJobs`, `readIndex`: the screenshot checks and the `index.json` reader.
- `checkAvailable(config)`: the features this version cannot run yet.
- `startDemoServices(options)`, `portIsFree`, `urlAnswers`: the demo services.
- `writePlan`, `parseProtocolLine`: the harness protocol (SPEC 6).
- `runCommand`, `startCommand`, `runProgram`, `killAll`: process helpers.
- `findBootedSimulator`, `listSimulators`, `captureWindow`, `resizeWindow`, `windowId`: device helpers.
- `findProjectRoot`, `resolveCaptureFile`, `findCaptureFiles`: project lookup.
- `BUILT_IN_PROFILES`, `PROTOCOL_VERSION`, `TOOL_VERSION`, and the types of `src/lib/config/`.

## Development

```bash
pnpm nx test capture
pnpm nx typecheck capture
pnpm nx run capture:schemas -- --check
```
