# Changelog

All notable changes to `@gentlemans-stack/capture` are listed here, newest first. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.0.0/). A release publishes this package only when it has an entry for
the release version.

## Unreleased

### Added

- The npm package ships `schemas/`, `examples/` and `harnesses/` (Dart and Rust harness sources). A test checks that the Dart harness matches the `mobile-app` generator's templates.
- Harness drivers can film journeys on `offscreen` devices (frames), for example a Rust GPUI app.
- `docs/capture.md` in the stack: what the tool does, `capture.yaml`, demo data, adding a screen, journey or video format, permissions and failures.

### Fixed

- `stack-capture` did nothing when npm ran it through its symlink. The bin now checks the real path of the script.

## 1.3.0 (2026-12-27)

### Added

- The `capture` package with `stack-capture` (`run`, `check` and `list`), the `capture.yaml` schema and its JSON Schema.
- The harness protocol driver: screenshots from a project's own harness in every requested device and theme, the demo
  services, and the output checks that keep the last good captures when a run fails.
- `tools/capture/examples/harness`: a small harness that draws two screens with `sharp`, used as the end-to-end example.
