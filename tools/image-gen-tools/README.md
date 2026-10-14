# image-gen-tools

Generates the store screenshots, the Play feature graphic, the store icons and the website's images for a Flutter app.
Every image is HTML/CSS rendered in Playwright's Chromium (or resized with `sharp`), so nothing is drawn by hand: re-run a
command after a UI or brand change. The tool is an Nx project in `tools/image-gen-tools`, and it runs as plain Node
(`node file.ts`, type stripping, no build step).

The app is set in [image-gen.config.json](image-gen.config.json) (`project`, currently `todo-mobile`). Copy, screens and
output paths live there. Colours and the font family come from [ui-libs/design-tokens/src/tokens.json](../../ui-libs/design-tokens/src/tokens.json),
never from this tool.

## Before you start

| You need | Where | Notes |
| --- | --- | --- |
| App icon PNGs | `apps/<app>/assets/icon/light.png`, `dark.png` | Made by the `flutter-brand-icons` skill. `store-cards`, `feature-graphic` and `store-icons` read them. |
| Logo SVG | `apps/<app>/assets/icon/source/logo.svg` | One flat black fill, tight crop. `website` draws the favicons from it. |
| Simulator | A booted iPhone simulator | `capture` needs one. Xcode and `xcrun simctl` must work. |
| Chromium | `pnpm nx run image-gen-tools:install-browser` (once) | Downloads Playwright's Chromium. Not run by any other target. |
| Deep links | The app handles the scheme in `captures.scheme` | `capture` opens `<scheme>://<path>` per screen. go_router reads the path. |

## Commands

Run from the repo root as `pnpm nx run image-gen-tools:<command>`.

| Command | What it does | Reads | Writes |
| --- | --- | --- | --- |
| `install-browser` | Once: downloads Playwright's Chromium. | n/a | Playwright's cache |
| `capture` | Builds the app for the simulator, installs it, and screenshots every configured screen in light and dark. Pass `-- --skip-build` to reuse the installed app. | the app, config | `captures/ios/<screen>.png`, `captures/ios/dark/<screen>.png` (gitignored) |
| `store-cards` | Renders the App Store and Play screenshot cards. Pass `-- ios` or `-- android` for one. | `captures/`, icons, config | `dist/<app>/store/store-assets/<ios\|android>/` |
| `feature-graphic` | Renders the Play feature graphic, 1024x500, no alpha. | `captures/`, icons, config | `dist/<app>/store/feature-graphic/` |
| `store-icons` | Renders the App Store (1024, no alpha) and Play (512) listing icons. | the light icon | `dist/<app>/store/store-icons/` |
| `store` | `store-cards`, `feature-graphic` and `store-icons` in order. | as above | as above |
| `website` | Writes `favicon.svg`, `favicon.ico`, `apple-touch-icon.png`, `og-default.png` and `shots/*.webp` into `website.publicDir`. | `captures/`, logo SVG, config | `apps/todo-ui/public/` (committed) |
| `typecheck` | Type-checks the tool. | `*.ts` | n/a |

The normal loop is `capture`, then `store` and `website`.

## Copy and cards

Edit [image-gen.config.json](image-gen.config.json), not the generators. Each card has a `title` (`\n` breaks a line,
`*word*` sets the word in the accent colour), a `body`, the `capture` (a screen name) and a `variant` (`left`, `center`,
`right`). `cover: true` adds the brand lockup, `pair: true` shows both themes side by side, and `skip: ["android"]` leaves
a card out of one store. The copy in the repo is placeholder text: replace it with the product's.

The accent is a design-token name (`brand.accentToken`, default `info`). The text, body and ground colours are the tokens
`text`, `textSecondary`, `background` and `surface`, read from both themes.

## Output sizes

| Output | Size |
| --- | --- |
| App Store iPhone cards | 1320x2868 (440x956 pt at 3x) |
| Play phone cards | 1080x1920 (360x640 pt at 3x) |
| Play feature graphic | 1024x500, no alpha |
| App Store icon / Play icon | 1024x1024 no alpha / 512x512 with alpha |
| Website share card | 1200x630 |

Android cards show the iPhone captures: Flutter renders the same UI on both platforms. Cards are flattened to opaque RGB,
since the stores reject transparency.

## Not covered

- iPad, Mac and Play tablet sets: the app has no iPad or macOS target yet. Add a canvas to `lib/store-design.ts` and a
  capture folder when it does.
- Video capture: not part of this tool.
