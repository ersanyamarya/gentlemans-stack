# image-gen-tools

The one implementation of store and website images for a Flutter app: screen capture, the App Store and Play screenshot
cards (iPhone, iPad, Mac, Play phone, Play tablet), the Play feature graphic, the store listing icons and the website's
favicons, share card and screenshots. Every image is HTML/CSS rendered in Playwright's Chromium (or resized with `sharp`),
so re-run a command after a UI or brand change. The tool is an Nx project in `tools/image-gen-tools` and runs as plain
Node (type stripping runs `.ts` files directly, no build step). The reasoning is in
[docs/opinions.md](../../docs/opinions.md#store-and-website-images-one-stack-tool-configured-per-app-run-by-skills).

The tool holds no app data. Everything app-specific is in `apps/<app>/image-gen.config.json`, validated with Zod in
[lib/config.ts](lib/config.ts) (screens, copy, card order, store targets, capture defines, website output). Colours
and the font are design-token *names*: [lib/tokens.ts](lib/tokens.ts) reads their values from
`ui-libs/design-tokens/src/tokens.json` and embeds the font's bundled files from `ui-libs/design-tokens/fonts`, so a
render never reaches Google Fonts.

## API

This package exports no library API. It is a CLI; its commands are under [Commands](#commands).

## Before you start

| You need | Where | Notes |
| --- | --- | --- |
| Config | `apps/<app>/image-gen.config.json` | Schema and an example: the decision section linked above. `todo-mobile` has one. |
| App icon PNGs | `apps/<app>/assets/icon/light.png`, `dark.png` | Made by `flutter-brand-icons`; read only here. |
| Logo SVG | `apps/<app>/assets/icon/source/logo.svg` | One flat black fill, tight crop. `website` draws the favicons from it. |
| Capture harness | `integration_test/capture_test.dart`, `test_driver/integration_test.dart` | Written by the `mobile-app` generator (a later step). |
| Simulators, Mac | Booted iPhone and iPad simulators; Xcode; Flutter | `capture` drives each device in `capture.devices`. |
| Chromium | `pnpm nx run image-gen-tools:install-browser` (once) | Not run by any other target. |

`--app=<name>` picks the app under `apps/`; it can be left out while only one app has a config.

## Commands

Run from the repo root as `pnpm nx run image-gen-tools:<command> [-- --app=<name>]`.

| Command | What it does | Writes |
| --- | --- | --- |
| `install-browser` | Once: downloads Playwright's Chromium. | Playwright's cache |
| `capture [iphone ipad duo macos]` | Runs the capture test with `flutter drive` on each booted simulator (iPhone, iPad, iPhone Duo) and on this Mac, in light then dark. | `dist/<app>/captures/<device>/[dark/]<screen>.png` |
| `store [target...]` | Cards for each `store.targets` entry, the feature graphic, the App Store header (with `appleHeader`) and the listing icons. Naming targets renders only their cards. | `dist/<app>/store/` |
| `website` | `favicon.svg`, `favicon.ico`, `apple-touch-icon.png`, `og-default.png`, `shots/<device>-<screen>-<light\|dark>.webp` | `website.publicDir` |
| `youtube` | `profile-picture-800.png`, `watermark-150.png` and, with `youtube.banner`, `banner-2048x1152.png` (lib/youtube.ts). | `dist/<app>/youtube/` |
| `cut-devices [name...]` | Rebuilds the device frames from the photos in `assets/source/`: the overlay PNG with a transparent screen, its screen mask and `devices.json`. Needed only when a photo or its entry in `cut-devices.ts` changes. | `assets/` |
| `typecheck` | Type-checks the tool. | n/a |

The normal loop is `capture`, then `store`, `website` and `youtube`.

## YouTube

`youtube` makes the channel's profile picture (800x800) and video watermark (150x150) from `app.icon.light`, with no config.
The banner (2048x1152) needs `youtube.banner`: `{ "title": "...", "captures": ["<screen>", "<screen>"] }`, one or two iPhone
screens. Only the centre 1235x338 px shows on phones, so the title sits there and the phones stay at the edges.

## Capture

`capture` passes the screen list as `--dart-define=CAPTURE_PLAN=<json>` (`[{ action?, name, route, waitMs? }]`, copied from
`capture.screens`), every `capture.dartDefines` entry, and the output folder in the `CAPTURE_DIR` environment variable. The
harness opens each route and writes `<name>.png` then `dark/<name>.png` there. A screen's `action` names an entry in
`integration_test/capture_actions.dart`. Demo data is app code behind a `capture.dartDefines` flag, never in the tool.

On the Mac, Flutter cannot screenshot, so the run adds `--dart-define=CAPTURE_DESKTOP=true`; the test prints
`CAPTURE_SHOT <name>` and holds still while the tool resizes the window to 1440x900 pt and grabs it with `screencapture`.
That needs Screen Recording permission (and Accessibility for the resize) for the terminal. The window is found by
`PRODUCT_NAME` in `macos/Runner/Configs/AppInfo.xcconfig`. With several simulators of one kind booted, the first is used.

## Cards

Cards render in array order, alternating a dark and a light ground by position. Keys: `name`, `title` (`\n` breaks a
line, `*word*` is the accent colour), `body` (optional `bodyTablet`, `bodyDesktop`), `capture` (a screen name), `variant`
(`left`, `center`, `right`), and the optional `cover` (brand lockup, two devices), `pair` (both themes), `callout`
(a crop of the capture in front of a phone; `rect` is `[x, y, w, h]` of the capture, `left`/`top`/`width` of the canvas,
all fractions) and `skip` (store targets). The layouts are a fixed set in [lib/store-design.ts](lib/store-design.ts): a
new layout is a change there for every app, not a per-app template.

| Target | Shows | Output |
| --- | --- | --- |
| `ios` | iPhone captures, iPhone frame | 1320x2868 |
| `ios-6.3` | iPhone captures, iPhone frame (the App Store's 6.1"/6.3" slot) | 1206x2622 |
| `android` | iPhone captures, CSS Android phone frame | 1080x1920 |
| `ios-fold` | iPhone Duo captures, open Duo frame, closed Duo on some cards (the App Store iPhone Duo slot) | 2007x2853 |
| `ipad` | iPad captures, iPad frame | 2064x2752 |
| `android-tablet` | iPad captures, CSS tablet frame | 2064x2752 |
| `macos` | Mac captures, window frame | 2880x1800 |

## App Store header

With an `appleHeader` entry (`{ "title": "...", "captures": { "iphone": "<screen>", "ipad": "<screen>", "macos": "<screen>" } }`,
any subset of devices, each in `capture.devices`), `store` also writes the App Store Connect product page header in both sizes:
`apple-header/apple-header-21x9.png` (3840x1646), `apple-header-16x9.png` (5244x2950, which also fits the search result
slot) and `apple-search-3x2.png` (3840x2560, the search result slot). The title sits centred over the devices, the Mac in the middle in the light theme and the tablet and phone in front
of its corners in the dark one ([lib/header.ts](lib/header.ts)). Apple crops these per device and orientation, so keep the
title short. Both are opaque RGB.

Each target needs its device (`iphone`, `ipad`, `macos`) in `capture.devices`. The feature graphic (1024x500) and share
card (1200x630) are flattened to opaque RGB, like every card; the App Store icon (1024) has no alpha, the Play icon (512)
has.

## Not covered

- Android video (`record-android.ts`) stays in mqtizer.
- Brand icons and splash: `flutter-brand-icons` owns them.
- The capture harness (`mobile-app` generator) and the skills that run this tool.
