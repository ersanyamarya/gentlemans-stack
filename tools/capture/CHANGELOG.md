# Changelog

All notable changes to `@gentlemans-stack/capture` are listed here, newest first. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.0.0/). A release publishes this package only when it has an entry for
the release version.

## 1.3.0 (2026-12-27)

### Added

- The `capture` package with `stack-capture` (`run`, `check` and `list`), the `capture.yaml` schema and its JSON Schema.
- The harness protocol driver: screenshots from a project's own harness in every requested device and theme, the demo
  services, and the output checks that keep the last good captures when a run fails.
- `tools/capture/examples/harness`: a small harness that draws two screens with `sharp`, used as the end-to-end example.
