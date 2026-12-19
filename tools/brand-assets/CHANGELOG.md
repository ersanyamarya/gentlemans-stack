# Changelog

All notable changes to `@gentlemans-stack/brand-assets` are listed here, newest first. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.0.0/). A release publishes this package only when it has an entry for
the release version.

## 1.1.0 (2026-12-19)

### Added

- The `brand-assets` CLI (`brand`, `capture`, `store`, `website`, `youtube`), published to npm as compiled JavaScript.
- `tokens.file` and `tokens.fonts` in `brand.identity.json`, so a project outside the stack can say where its design tokens live.
- A note at the top of every generated text file saying it is generated.
- `BRAND_ASSETS_ROOT` and `--root`, so the tool runs on a project other than the one above the current folder.

### Changed

- Renamed from `@gentlemans-stack/image-gen-tools` (the old name stays on npm at 0.1.0): the bin is `brand-assets`, the per-app
  config is `brand-assets.config.json` and the environment variables start with `BRAND_ASSETS_`.
- A failing command prints one line, `brand-assets <command>: <message>`. `BRAND_ASSETS_DEBUG=1` adds the stack.
