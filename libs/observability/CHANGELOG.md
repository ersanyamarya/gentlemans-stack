# Changelog

All notable changes to `@gentlemans-stack/observability` are listed here, newest first. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.0.0/). A release publishes this package only when it has an entry for
the release version.

## 1.3.0 (2026-12-26)

### Added

- First release on npm, as compiled JavaScript with type declarations.

### Changed

- Compared with the 1.2.0 source: browser errors are sent as log records with the stack, masked page path, release and trace id.
- Plain log lines carry trace ids.
- First events are counted, browser metrics add up, and INP and CLS are recorded.
