# Changelog

All notable changes to `@gentlemans-stack/capture` are listed here, newest first. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.0.0/). A release publishes this package only when it has an entry for
the release version.

## Unreleased

## 2.0.0 (2027-01-01)

### Fixed

- The published Dart harness matches the one the `mobile-app` generator writes.

## 1.4.0 (2026-12-29)

First release.

### Added

- `stack-capture check` and `run`: screenshots and journey videos from one `capture.yaml`, on made-up data, checked before they replace the last good output.
- Drivers: `flutter`, `harness` (Rust, Swift or any project's own), `playwright` (web apps and browser extensions, with popups and side panels), `vhs` (terminal apps), `maestro` (native iOS and Android) and `vscode` (VS Code extensions).
- Light and dark themes, and video profiles for the App Store, the web and GIF.
- Harness sources, examples and the `capture.yaml` JSON schema ship with the package.

## 1.3.0 (2026-12-27)

### Added

- The `capture` package with `stack-capture` (`run`, `check` and `list`), the `capture.yaml` schema and its JSON Schema.
- The harness protocol driver: screenshots from a project's own harness in every requested device and theme, the demo
  services, and the output checks that keep the last good captures when a run fails.
- `tools/capture/examples/harness`: a small harness that draws two screens with `sharp`, used as the end-to-end example.
