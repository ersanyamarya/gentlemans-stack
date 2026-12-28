# `@gentlemans-stack/capture`

Screenshots and journey videos (Flutter on iOS simulators and Mac windows, and a harness that draws offscreen) of an app from one `capture.yaml`, on made-up data, checked before they
replace the last good output. The contract is [SPEC.md](./SPEC.md).

A Mac demo build that clears its data (`demo.wipesAppData`) uses your own library, so the tool refuses it when its app ID already has data that no capture created. Give the demo build its own app ID.

A Mac capture brings the app to the front every second while it runs, because a hidden window can stop drawing. Leave the Mac alone until it finishes.

After each Flutter device the tool rewrites the Xcode build settings without the demo defines. A run whose checks fail keeps its pictures in `<output>/rejected/`.

Journey videos need `ffmpeg` and `ffprobe`. Filming a Mac window also needs Screen Recording permission for your terminal.

## Usage

```bash
# Validate capture.yaml and report features this version does not have yet. Starts nothing.
pnpm nx run capture:schemas -- --check
node tools/capture/src/cli.ts check --root <project>

# Capture every selected screen, check the result, replace the output only when every check passes.
node tools/capture/src/cli.ts run --root <project> [--app=<name>] [--device=<name>] [--theme=<light|dark>] [--only=<screen>]

# Print the apps, devices, themes, screens, journeys and outputs. Starts nothing.
node tools/capture/src/cli.ts list --root <project>
```

`run` is the default command. `--device`, `--theme` and `--only` may be repeated. Exit codes: `0` success, `1` a device,
service, harness, recording or check failed, `2` wrong usage or an invalid `capture.yaml`, `130`/`143` interrupted.

The first version runs the `harness` driver on an `offscreen` device: the project's own Node script receives a plan file
(`CAPTURE_PLAN_FILE`) and writes `<screen>.png` and `dark/<screen>.png`, reporting events as `CAPTURE {...}` lines.
[examples/harness](./examples/harness) is a working example.

The `flutter` driver runs a Flutter app's own harness (SPEC 6 and 7): `flutter drive` runs
`integration_test/capture_harness_test.dart` on each `ios-simulator` device, and the Mac window (`mac-window`) is grabbed
with `screencapture` after each `CAPTURE_SHOT`. The app's part of the harness is `integration_test/capture_app.dart`
(start, ready, open a route, set a theme, named steps). An app whose harness file is missing but has the 1.3.0
`integration_test/capture_test.dart` still runs through the old harness; its `index.json` reports protocol 0.

`pnpm nx run <app>:capture` runs `brand-assets capture`, which runs this tool for an app with `capture.yaml`. Before any
service or build starts, `run` checks that Flutter is installed, that each simulator resolves to exactly one booted device
(it never boots or wipes one), and that no two devices name the same simulator.

`capture.yaml` starts with `version: 1`. The JSON Schema is at `schemas/capture.schema.json`. Every problem in the file,
with its path, is listed at once.

## API

The package exports its functions and types from `src/index.ts`:

- `runCapture(options)` — validate, capture and check a project, returning the exit code and messages.
- `loadConfig(file, root)` — read and validate a `capture.yaml`; throws an error whose message lists every problem.
- `validateConfig(raw, root)` — validate an already-parsed config object.
- `checkOutputSafety(config, appFile, root)` — the safe-output rule of SPEC section 8.3.
- `checkCaptures(options)` — the screenshot checks and `index.json` writer.
- Types: `CaptureConfig`, `ConfigProblem`, `ScreenConfig`, `JourneyConfig`, `DeviceConfig`, `Step`, `Target`, and the rest
  of `src/lib/config.ts`.

## Development

```bash
pnpm nx test capture
pnpm nx typecheck capture
pnpm nx run capture:schemas
```
