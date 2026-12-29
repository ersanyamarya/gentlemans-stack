# Changelog

All notable changes to `@gentlemans-stack/brand-assets` are listed here, newest first. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.0.0/). A release publishes this package only when it has an entry for
the release version.

## Unreleased

## 1.4.0 (2026-12-29)

### Added

- `frame` puts captured pictures in device and window frames (iPhone, iPad, Duo, Android phone, tablet and TV, browser, terminal, Mac window), with no brand config.
- `--app` takes the name of a folder under `apps/`, or a folder path in the project. Without it, the only folder with a `brand-assets.config.json` is used.
- With a `capture.yaml` in the app's folder, `app` and `output` are read from it.
- A Mac-only app can have store cards: `store.slots: ["macos"]` with `capture.devices: ["macos"]`.

### Changed

- The iPhone, iPad and Duo frames are drawn in code. The photo overlays, their source images and `cut-devices` are removed, so store cards, banners and headers look different.
- `capture` runs on `@gentlemans-stack/capture`. The `capture` block in `brand-assets.config.json` is optional and still works when there is no `capture.yaml`.
- `featureGraphic` is optional. Without it no Play feature graphic and no `og-default.png` share card are made.
- An iPhone is required only when `featureGraphic` or `youtube.banner` is set.

## 1.3.0 (2026-12-26)

No change to the published code since 1.2.0. Released with the stack because the `mobile-app` generator writes `@gentlemans-stack/brand-assets` `^1.3.0` into projects.

## 1.2.0 (2026-12-22)

### Added

- `@gentlemans-stack/brand-assets/kit`: `loadBrand`, `withRenderer`, `recolorMark` and `renderCards`, with type declarations.
- `cards` in `brand.targets.json`: images drawn by the built-in `text` or `phones` layout, or by a layout module in the project, with the brand's fonts and colours injected as CSS.
- `examples/` with a custom layout, a targets file and a kit script.
- Font tokens accept variable fonts (a `weight` range such as `"400 800"`), `style: "italic"` and WOFF2 files.
- README sections for cards and layouts, custom layouts, the API, recipes and troubleshooting.

### Changed

- `shareCard` is drawn by the `text` layout. Its text is now plain text: HTML in `headline` and the other fields is shown as written instead of being inserted as markup.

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
