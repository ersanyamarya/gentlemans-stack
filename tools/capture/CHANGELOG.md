# Changelog

All notable changes to `@gentlemans-stack/capture` are listed here, newest first. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.0.0/). A release publishes this package only when it has an entry for
the release version.

## Unreleased

### Added

- A `popup` step for browser extensions: the toolbar popup or a side panel is drawn over the web page it works on.
- VS Code extensions: the `vscode` driver captures the installed VS Code with an empty profile and a made-up workspace, in both themes, with video.
- Native macOS apps: the `harness` driver films journeys on `mac-window` devices, and `harnesses/swift` draws SwiftUI and AppKit views without Screen Recording permission.
- Android emulators: screenshots and journey videos with the `flutter` and `maestro` drivers on `android-emulator` devices, with TV remote keys, a fixed status bar and `scrcpy` recording.
- The `maestro` driver: screenshots and journey videos of native iOS apps (SwiftUI, UIKit, React Native) on iOS simulators, with no test code in the app, and an example in `examples/ios-swiftui`. It needs Maestro 2.
- The `vhs` driver: screenshots and journey videos of terminal apps on `terminal` devices, in both themes. It needs VHS 2 (`brew install vhs`).
- The `playwright` driver: screenshots and journey videos of web apps and browser extensions in Chromium.
- `playwright.extension`, `playwright.routes` (pages served from disk) and `demo.seed` (a script that fills the browser's storage) in `capture.yaml`. `playwright.baseUrl` is not needed with an extension.
- The npm package ships `schemas/`, `examples/` and `harnesses/` (Dart and Rust harness sources). A test checks that the Dart harness matches the `mobile-app` generator's templates.
- Harness drivers can film journeys on `offscreen` devices (frames), for example a Rust GPUI app.
- `docs/capture.md` in the stack: what the tool does, `capture.yaml`, demo data, adding a screen, journey or video format, permissions and failures.

### Fixed

- `check` refused `press: enter` and `press: backspace` for the `maestro` driver, and accepted keys Maestro cannot press.
- A run without journeys failed with `ENOENT` when the last output had videos.
- `stack-capture` did nothing when npm ran it through its symlink. The bin now checks the real path of the script.

## 1.3.0 (2026-12-27)

### Added

- The `capture` package with `stack-capture` (`run`, `check` and `list`), the `capture.yaml` schema and its JSON Schema.
- The harness protocol driver: screenshots from a project's own harness in every requested device and theme, the demo
  services, and the output checks that keep the last good captures when a run fails.
- `tools/capture/examples/harness`: a small harness that draws two screens with `sharp`, used as the end-to-end example.
