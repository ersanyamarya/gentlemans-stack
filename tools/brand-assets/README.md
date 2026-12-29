# brand-assets

The one implementation of store and website images for a Flutter app: screen capture, the App Store and Play screenshot
cards (iPhone, iPad, Mac, Play phone, Play tablet), the Play feature graphic, the store listing icons and the website's
favicons, share card and screenshots. The brand files (logo, favicons, icons, share card of the docs site) are a separate command,
`pnpm brand`, described in [brand and logo](https://github.com/ersanyamarya/gentlemans-stack/blob/main/docs/brand.md). Every image is HTML/CSS rendered in Playwright's Chromium (or resized with `sharp`),
so re-run a command after a UI or brand change.

The brand command's `flutterMark` and `composeMark` targets write the mark as source code. `flutterMark` takes `{ "className": "BrandMark", "file": "lib/ui/brand_mark.g.dart" }`: the class name and a path ending in `.g.dart`. `composeMark` takes `{ "functionName": "brandMark", "file": "app/src/main/java/.../BrandMark.kt", "package": "com.example.ui" }`: a lowerCamel function name, a `.kt` path and a Kotlin package. Both take one colour parameter per role the mark uses.


## Quick start

This takes a project from nothing to its first generated brand files: the logo, lockup, wordmark and favicons. It needs Node
22.18 or newer. Inside this repository there is nothing to install: run `pnpm brand` from the repo root and read on from
[Configuration](#configuration).

**1. Install it** in the project that holds the brand.

```bash
pnpm add -D @gentlemans-stack/brand-assets   # or: npm i -D @gentlemans-stack/brand-assets
```

**2. Add the input files.** The tool reads them from the project root: the folder holding `docs/brand/brand.identity.json`,
found from the current directory upwards (or `--root=<path>`, or `BRAND_ASSETS_ROOT`).

| File | What it holds |
| --- | --- |
| `docs/brand/mark.svg` | The mark: a square with flat fills and no padding. Black (`#000000`) takes the text colour and red (`#FF0000`) the accent. |
| `docs/brand/brand.identity.json` | The name, the font and the two colours, as token names. |
| a `tokens.json` | The colours and fonts those names refer to ([Font tokens](#font-tokens)). |
| a folder of font files | The files `tokens.json` lists. They are embedded in every render, never loaded from a CDN. |
| `brand.targets.json` | In each app or package that wants brand files: which ones to write there. |

A small project, with the tokens and fonts kept in `design/`:

```text
docs/brand/mark.svg
docs/brand/brand.identity.json
design/tokens.json
design/fonts/Inter-Bold.ttf
web/brand.targets.json
```

`docs/brand/brand.identity.json`:

```json
{
  "name": "Acme Works",
  "mark": "mark.svg",
  "font": "sans",
  "colors": { "accent": "primary", "text": "foreground" },
  "tokens": { "file": "design/tokens.json", "fonts": "design/fonts" }
}
```

`design/tokens.json`:

```json
{
  "color": {
    "dark": { "background": "#101010", "foreground": "#f5f5f5", "primary": "#c026d3" },
    "light": { "background": "#ffffff", "foreground": "#111111", "primary": "#a21caf" }
  },
  "font": { "sans": { "family": "Inter", "files": [{ "file": "Inter-Bold.ttf", "weight": 700 }] } }
}
```

`web/brand.targets.json`:

```json
{ "targets": { "favicons": { "dir": "public" } } }
```

**3. Run it.**

```bash
pnpm exec brand-assets brand
# wrote docs/brand/logo.svg
# wrote docs/brand/lockup.svg
# wrote docs/brand/wordmark.svg
# wrote web/public/favicon.svg
# wrote web/public/favicon.ico
# wrote web/public/apple-touch-icon.png
pnpm exec brand-assets brand --check   # exit 1 when a generated text file no longer matches mark.svg
```

A configuration or usage mistake prints one line, `brand-assets brand: <message>`, and exits 1; set `BRAND_ASSETS_DEBUG=1`
to print the stack as well.

**4. Go on from there.**

| You want | Read |
| --- | --- |
| More brand files (share card, cards, React logo, Flutter icons, Storybook and API-docs icons) | The targets in the [config reference](#config-reference), and [Cards and layouts](#cards-and-layouts) |
| Your own image generator, with the brand's fonts and colours | [API](#api) |
| Store, website and YouTube images for a Flutter app | The list below, then [Capture](#capture), [Store cards](#store-cards) and [Commands](#commands) |

What the store, website and YouTube commands need beyond the files above:

| You need | Where | Notes |
| --- | --- | --- |
| Config | `brand-assets.config.json` in the app's folder (`apps/<name>/`, or another folder of the project) | Schema and an example: [The app config](#the-app-config). `todo-mobile` has one. |
| App icon PNGs | `apps/<app>/assets/icon/light.png`, `dark.png` | Made by `pnpm brand` (`lib/brand/flutter-icons-render.ts`); read only here. |
| Logo SVG | `docs/brand/mark.svg` | Read from the brand identity, not the app config. `website` draws the favicons from it. |
| Capture files | `capture.yaml` (the capture tool's spec), `integration_test/capture_harness_test.dart`, `integration_test/capture_app.dart`, `test_driver/integration_test.dart` | Written by the `mobile-app` generator. The spec is read by the capture tool; see [Capture](#capture). |
| Simulators, Mac | Booted iPhone and iPad simulators; Xcode; Flutter | `capture` drives each device in `capture.devices`. |
| Chromium | `pnpm nx run brand-assets:install-browser` in this repo, `npx playwright-core install chromium` elsewhere (once; with pnpm see [Troubleshooting](#troubleshooting)) | The `cards`, `shareCard` and `banner` targets, `store`, `website`, `youtube` and the kit's `withRenderer` and `renderCards` render in it. No other target runs it. |

`--app=<name or folder>` picks the app: a name under `apps/`, or a folder of the project. Without it, the only folder under `apps/` (or the project folder itself) with a `brand-assets.config.json` is used.


## Configuration

Three kinds of JSON file hold everything, and each one answers one question:

| File | How many | It answers | Schema |
| --- | --- | --- | --- |
| `docs/brand/brand.identity.json` | one per repository | What is the brand? Its name, mark, font and colours, as design-token names. | [brand-identity.schema.json](schemas/brand-identity.schema.json) |
| `apps/<app>/brand.targets.json` | one per app or library | Which brand files does this app want (favicons, React logo, Flutter icons and splash, share card...)? Run by `pnpm brand`. | [brand-targets.schema.json](schemas/brand-targets.schema.json) |
| `apps/<app>/brand-assets.config.json` | one per Flutter app | What do its store and website images say and show? Screens, card copy, store slots. Run by `capture`, `store`, `website` and `youtube`. | [brand-assets-config.schema.json](schemas/brand-assets-config.schema.json) |

`brand.targets.json` is found in any folder of the project (not only `apps/<app>/`); the other two sit where the table says.
`tokens.json` and the fonts folder are the fourth and fifth input: the identity names where they are.

The brand itself (the mark and how `pnpm brand` uses it) is explained on the gentlemans-stack docs site:
[Brand and logo](https://gentlemans-stack.sanyamarya.com/docs/brand/), also in the repository as
[docs/brand.md](https://github.com/ersanyamarya/gentlemans-stack/blob/main/docs/brand.md). The key-by-key meaning of all three
files is in the [config reference](#config-reference) below.

Every file can name its JSON Schema in a first `"$schema"` key (the files are in [schemas/](schemas/), for example
`"$schema": "../../tools/brand-assets/schemas/brand-targets.schema.json"`), and the editor then gives autocomplete, hover
text from the reference and inline errors. The tool accepts and ignores `$schema`. The schemas and the reference are made from the
Zod schemas by `pnpm nx run brand-assets:schemas` (`-- --check` fails when they are stale).

The tool holds no app data. Everything app-specific is in the app's `brand-assets.config.json`, validated with Zod in
[lib/config.ts](lib/config.ts) (screens, copy, card order, store slots, capture defines, website output). Colours
and the font are design-token *names*: [lib/tokens.ts](lib/tokens.ts) reads their values from
`ui-libs/design-tokens/src/tokens.json` and embeds the font's bundled files from `ui-libs/design-tokens/fonts`, so a
render never reaches Google Fonts. Those two paths are the defaults of `tokens.file` and `tokens.fonts` in
`docs/brand/brand.identity.json`; a project that keeps its tokens elsewhere sets them there (see
[Using it outside the stack](#using-it-outside-the-stack)).

### Font tokens

`tokens.json` has a `color` object (`dark` and `light`, each a map of token name to CSS colour) and a `font` object. A `font`
entry is one typeface and the files that hold it:

```json
{
  "font": {
    "serif": {
      "family": "Newsreader",
      "files": [
        { "file": "Newsreader-Variable.ttf", "weight": "400 800" },
        { "file": "Newsreader-Italic-Variable.ttf", "style": "italic", "weight": "400 800" }
      ]
    },
    "mono": { "family": "JetBrains Mono", "files": [{ "file": "JetBrainsMono-Regular.ttf", "weight": 400 }] }
  }
}
```

| Field | Meaning |
| --- | --- |
| `family` | The CSS family name. The brand's `@font-face` rules and the `--brand-font` custom properties use it. |
| `files[].file` | A file in the fonts folder, ending in `.ttf`, `.otf` or `.woff2`. It is embedded as base64, so a render needs no network. |
| `files[].weight` | A number such as `700`, or a range such as `"400 800"` for a variable font. |
| `files[].style` | `normal` (the default) or `italic`. |

The name in the lockup is drawn from the identity's font token: the heaviest `normal` file that is a `.ttf` or `.otf` (a range
counts as its upper bound), because opentype.js cannot read WOFF2. A font with no such file fails with its token name. A
variable font is drawn at its default instance, whatever its `weight` says, which can look light: for a bold name, add a
static bold `.ttf` with the higher weight. Colour and font token names are checked
when the brand loads: a name that `tokens.json` lacks fails with the names it has.

### Using it outside the stack

The files a project needs are listed in [Quick start](#quick-start). A Gentleman's Stack project keeps the tokens in
`ui-libs/design-tokens/src/tokens.json` and the fonts in `ui-libs/design-tokens/fonts`, and needs no setting. Anywhere else,
say where they are in `docs/brand/brand.identity.json`:

```json
{
  "name": "Acme",
  "mark": "mark.svg",
  "font": "sans",
  "colors": { "accent": "primary", "text": "foreground" },
  "tokens": { "file": "design/tokens.json", "fonts": "design/fonts" }
}
```

Both paths are relative to the project root and must stay inside it. A missing file fails with the key to set. An app's
`brand-assets.config.json` can point that app at another tokens file with `brand.tokens`.

### The app config

The app's `brand-assets.config.json` is validated by [lib/config.ts](lib/config.ts). Paths are app-relative;
colour values are token names; `font` is a key under `font` in `tokens.json`. Everything in `app` and `brand` is optional and
defaults to the brand (`docs/brand/brand.identity.json`): `app.brandName` is the brand's name, `app.icon` is
`assets/icon/{light,dark}.png`, `brand.colors.accent` is the brand's accent and `brand.font` its font; the other colours default to
`background`, `textSecondary`, `surface` and `text`. The example sets only what differs. Each store slot needs its device in
`capture.devices`.

```json
{
  "app": { "brandName": "Todo" },
  "brand": { "colors": { "accent": "info" } },
  "capture": {
    "dartDefines": { "DEMO": "true" },
    "devices": ["iphone", "ipad", "macos"],
    "screens": [{ "name": "home", "route": "/" }, { "action": "openTask", "name": "task", "route": "/", "waitMs": 2000 }]
  },
  "featureGraphic": { "screens": ["home", "task"], "title": "Plan the day\n*one list at a time.*" },
  "store": {
    "cards": [
      { "body": "Add tasks and check them off.", "screen": "home", "cover": true, "name": "cover", "title": "Plan the day\n*one list at a time.*", "position": "center" },
      { "body": "Tap a task to finish it.", "bodyDesktop": "Click a task to finish it.", "callout": { "left": 0.2, "rect": [0.04, 0.36, 0.92, 0.12], "top": 0.6, "width": 0.76 }, "screen": "task", "name": "tasks", "skip": ["android"], "title": "Add a task,\n*check it off.*", "position": "left" },
      { "body": "The same screens in both themes.", "screen": "home", "name": "themes", "pair": true, "title": "Light and dark,\n*on every screen.*", "variant": "center" }
    ],
    "slots": ["ios", "android", "ipad", "macos"]
  },
  "website": {
    "publicDir": "../todo-ui/public",
    "shareCard": { "title": "Plan the day, one list at a time." },
    "shots": [{ "screen": "home", "device": "iphone", "width": 640 }, { "screen": "home", "device": "macos", "width": 1800 }]
  }
}
```

### Words used here

| Word | Means |
| --- | --- |
| mark | The icon alone: `docs/brand/mark.svg`, drawn once. `mark.svg` uses black for the text colour and `#FF0000` for the accent |
| lockup | The mark with the brand name beside it (`lockup.svg`) |
| wordmark | The name alone, outlined from the font (`wordmark.svg`) |
| logo | The generated plain-fill copy of the mark for systems outside the repo (`logo.svg`), and the name of the React components `LogoMark` and `LogoLockup` |
| target | One brand output an app asks for in `brand.targets.json` (`favicons`, `react`, `flutterIcons`...) |
| slot | One App Store or Play screenshot size in `store.slots` (`ios`, `android`, `ipad`, `macos`...) |
| screen | One captured app screen, named in `capture.screens`. Cards, shots and graphics point at it with `screen` or `screens` |
| theme | `light` or `dark` |
| position | Where a card's device sits: `left`, `center` or `right` |
| `file` and `dir` | A file to write and a folder to write into, both relative to the file that names them |

## Config reference

Every key of the three files. Paths are dotted; a list adds no segment, so a card's title is `store.cards.title`. Colours and fonts are
design-token names, never hex values or family names.

<!-- config-reference:start (generated by `pnpm nx run brand-assets:schemas`; do not edit) -->

### `docs/brand/brand.identity.json`

Schema: `schemas/brand-identity.schema.json`.

| Key | Type | Required or default | Meaning |
| --- | --- | --- | --- |
| `$schema` | string | optional | The JSON Schema this file follows. Only the editor reads it; the tool ignores it. |
| `accentName` | boolean | `true` | Whether the last word of the name takes the accent colour (the default) or the whole name stays in the ink colour. |
| `colors` | object | required | Colour tokens (names from `tokens.json`) for each colour role of the mark. |
| `colors.accent` | string | required | Token of the accent colour: the mark's red (`#FF0000`) shapes and the accent word of the name, such as `ring`. |
| `colors.text` | string | required | Token of the text colour: the mark's black shapes (its ink) and the name, such as `text`. |
| `colors.secondary` | string | optional | Token for the mark's blue (`#0000FF`) placeholder. Needed only when `mark.svg` uses that colour. |
| `colors.tertiary` | string | optional | Token for the mark's green (`#00FF00`) placeholder. Needed only when `mark.svg` uses that colour. |
| `font` | string | required | Font token (a key under `font` in `tokens.json`) the name is drawn with, such as `sans`. Fonts come from the bundled files, never a CDN. |
| `mark` | string | required | The mark SVG, relative to `docs/brand/`. Flat fills, a square viewBox, no strokes. |
| `name` | string | required | The brand's name. It is drawn in the lockup and the wordmark. |
| `tokens` | object | `{}` | Where the design tokens are, relative to the project root. Leave it out in a Gentleman's Stack project; set it when your tokens live elsewhere. |
| `tokens.file` | string | `"ui-libs/design-tokens/src/tokens.json"` | The tokens.json with the `color` and `font` tokens the names above refer to. Default `ui-libs/design-tokens/src/tokens.json`. |
| `tokens.fonts` | string | `"ui-libs/design-tokens/fonts"` | The folder with the font files that tokens.json lists under each font's `files`. Default `ui-libs/design-tokens/fonts`. |

### `apps/<app>/brand.targets.json`

Schema: `schemas/brand-targets.schema.json`.

| Key | Type | Required or default | Meaning |
| --- | --- | --- | --- |
| `$schema` | string | optional | The JSON Schema this file follows. Only the editor reads it; the tool ignores it. |
| `targets` | object | required | The brand outputs this app or library wants. List only the ones it needs; `pnpm brand` writes them. |
| `targets.apiDocs` | object | optional | A TypeScript file holding the favicon as a `data:` URI, for an API reference page a service serves without a static folder. |
| `targets.apiDocs.file` | string | required | The file to write, relative to the folder of this file. |
| `targets.banner` | object \\| list of object | optional | A banner image: the lockup with an optional eyebrow above and tagline below, at any size. One banner or a list of them. |
| `targets.banner.eyebrow` | string | optional | A short line above the lockup, in the accent colour and the mono font. |
| `targets.banner.height` | integer | required | Height in pixels. Every element scales with it. |
| `targets.banner.layout` | `"centre"` \\| `"left"` | `"centre"` | `centre` puts the lockup in the middle; `left` aligns it to the left edge. |
| `targets.banner.file` | string | required | The file to write, relative to the folder of this file. |
| `targets.banner.size` | number | `0.3` | The lockup's height as a share of the banner's height (0.3 by default). The text keeps its size. |
| `targets.banner.tagline` | string | optional | A line below the lockup, in the secondary text colour. |
| `targets.banner.theme` | `"dark"` \\| `"light"` | `"dark"` | Which ground to draw on: `dark` (the default) or `light`. |
| `targets.banner.width` | integer | required | Width in pixels. |
| `targets.cards` | list of object | optional | Cards: PNG images drawn by a layout (a built-in one or your own module) with the brand's fonts and colours, one entry per file. Each is drawn in Chromium at `size` times `scale` and written at `size`. |
| `targets.cards.data` | any | optional | What the layout draws; each layout checks its own fields. `text` takes `headline` (required), `eyebrow`, `facts`, `address`, and optional `fonts` and `colors` token names. `phones` takes `title`, `front`, `back` and `logo` (paths relative to this folder), and optional `name`, `font` and `colors` token names. A layout module reads whatever it wants. Default `{}`. |
| `targets.cards.file` | string | required | The PNG to write, relative to the folder of this file. Two cards cannot share a file. |
| `targets.cards.png` | object | optional | How the PNG is encoded: the options of sharp's `png()`, passed through. Default `{ compressionLevel: 9 }`, which keeps every pixel. In sharp, `effort`, `quality` and `colours` switch on `palette`: at most 256 colours, lossy. |
| `targets.cards.png.adaptiveFiltering` | boolean | optional | Use adaptive row filtering. Sharp's default is off. |
| `targets.cards.png.colors` | integer | optional | The most colours in a palette PNG, 2 to 256. The same as `colours`. |
| `targets.cards.png.colours` | integer | optional | The most colours in a palette PNG, 2 to 256. Setting it switches `palette` on. |
| `targets.cards.png.compressionLevel` | integer | optional | zlib level, 0 (fastest) to 9 (smallest). Lossless. |
| `targets.cards.png.dither` | number | optional | Floyd-Steinberg error diffusion for a palette PNG, 0 to 1. |
| `targets.cards.png.effort` | integer | optional | CPU effort for a palette PNG, 1 (fast) to 10 (slow). Setting it switches `palette` on. |
| `targets.cards.png.palette` | boolean | optional | Quantise to an 8-bit palette (lossy), which makes flat images several times smaller. |
| `targets.cards.png.progressive` | boolean | optional | Write an interlaced (Adam7) PNG. |
| `targets.cards.png.quality` | integer | optional | Palette quality, 0 to 100. Setting it switches `palette` on. |
| `targets.cards.settleMs` | integer | optional | Milliseconds to wait after the fonts are ready and before the screenshot, for CSS animations or late images. Default 0. |
| `targets.cards.size` | object | optional | The card's size in CSS pixels. `scale` is the device pixel ratio the page is drawn at (default 2); the PNG is always `width` by `height`. Default 1200 by 630 at scale 2 (Open Graph). |
| `targets.cards.size.height` | integer | required | Height in pixels. |
| `targets.cards.size.scale` | number | optional | The device pixel ratio the page is drawn at before it is scaled down to `width` by `height`. Default 2; 1 draws with no supersampling. |
| `targets.cards.size.width` | integer | required | Width in pixels. |
| `targets.cards.theme` | `"dark"` \\| `"light"` | optional | Which colours the layout gets: `dark` (the default) or `light`. |
| `targets.cards.layout` | `"phones"` \\| `"text"` \\| object | required | What draws the card: `text` (lockup, eyebrow, headline and footer), `phones` (lockup and title beside two phone captures), or `{ "module": "./layout.mjs" }`, a file inside the project whose default export is a function from `{ brand, data, dir, size, theme }` to an HTML string. The module is code that runs when you run the command. |
| `targets.cards.layout.module` | string | required | The layout module, relative to the folder of this file and inside the project: `.mjs`, `.js` or `.ts` (erasable syntax only, imports with their extensions; no `.tsx`). |
| `targets.composeMark` | object | optional | The mark as a Jetpack Compose `ImageVector` (Kotlin), one `Color` parameter per colour role of the mark. |
| `targets.composeMark.functionName` | string | required | The Kotlin function's name, which is also the vector's name, such as `brandMark`. |
| `targets.composeMark.file` | string | required | The `.kt` file to write, relative to the folder of this file. |
| `targets.composeMark.package` | string | required | The Kotlin package of the file, such as `com.example.ui`. |
| `targets.favicons` | object | optional | The web favicons: `favicon.svg`, `favicon.ico`, the PNG sizes and `apple-touch-icon.png`. |
| `targets.favicons.dir` | string | required | The folder to write them to, relative to this folder, such as `public`. |
| `targets.flutterIcons` | object | optional | The Flutter launcher icons and native splash. Needs `flutter_launcher_icons` and `flutter_native_splash` in the app's `pubspec.yaml`. Colours come from the brand, never from this file. |
| `targets.flutterIcons.androidAdaptiveInset` | integer | `16` | How far the Android adaptive icon's foreground is inset, in percent (16 by default). |
| `targets.flutterIcons.brandingImages` | object | optional | Ready-made splash wordmark PNGs. Without them, `wordmark` is drawn into `dir`. |
| `targets.flutterIcons.brandingImages.dark` | string | required | The wordmark PNG for the dark splash, relative to the app. |
| `targets.flutterIcons.brandingImages.light` | string | required | The wordmark PNG for the light splash, relative to the app. |
| `targets.flutterIcons.desktopTile` | boolean | `false` | Web, Windows and macOS draw the icon as given. When true (and one of them is on) a rounded tile `desktop.png` is made for them. |
| `targets.flutterIcons.dir` | string | `"assets/icon"` | Where the icon and splash PNGs go, relative to the app (`assets/icon` by default). |
| `targets.flutterIcons.platforms` | object | `{}` | Which platforms get icons and a splash. All are off until set. |
| `targets.flutterIcons.platforms.android` | boolean | `false` | Android launcher icon (adaptive and monochrome) and splash. |
| `targets.flutterIcons.platforms.ios` | boolean | `false` | iOS icon (light, dark and tinted) and splash. |
| `targets.flutterIcons.platforms.macos` | boolean | `false` | macOS icon. |
| `targets.flutterIcons.platforms.web` | boolean | `false` | Web icons and splash. |
| `targets.flutterIcons.platforms.windows` | boolean | `false` | Windows icon. |
| `targets.flutterIcons.splash` | object | `{}` | Native splash options. |
| `targets.flutterIcons.splash.brandingBottomPadding` | integer | `24` | Space below the splash wordmark, in logical pixels (24 by default). |
| `targets.flutterIcons.splash.fullscreen` | boolean | `false` | Hide the status bar during the splash (false by default). |
| `targets.flutterIcons.tinted` | string | `"#999898"` | The one colour of the monochrome icon (Android themed icons, iOS tinted), as `#rrggbb` (`#999898` by default). |
| `targets.flutterIcons.wordmark` | string | optional | An SVG drawn under the splash mark, relative to the app, such as `../../docs/brand/wordmark.svg`. |
| `targets.flutterMark` | object | optional | The mark as a Flutter widget (Dart `CustomPaint`), one `Color` parameter per colour role, so the app needs no SVG package. |
| `targets.flutterMark.className` | string | required | The widget's class name, such as `BrandMark`. |
| `targets.flutterMark.file` | string | required | The `.g.dart` file to write, relative to the folder of this file. |
| `targets.react` | object | optional | The React components `LogoMark` and `LogoLockup`, for a design system. |
| `targets.react.file` | string | required | The file to write, relative to the folder of this file. |
| `targets.shareCard` | object | optional | A 1200x630 share card PNG: the lockup, an eyebrow, a headline and a footer on the dark ground. It is a `text` card; use `cards` for another size, theme or layout. |
| `targets.shareCard.address` | string | required | The address shown in the footer, such as the site's host name. |
| `targets.shareCard.eyebrow` | string | required | The small line above the headline. |
| `targets.shareCard.facts` | string | required | The line of facts in the footer. |
| `targets.shareCard.headline` | string | required | The main text of the card. |
| `targets.shareCard.file` | string | required | The file to write, relative to the folder of this file. |
| `targets.storybook` | object | optional | Storybook's static folder: the lockup for the sidebar, the favicon and the manager page head (font faces, description and link-preview tags). |
| `targets.storybook.description` | string | optional | A sentence for search results and link previews. |
| `targets.storybook.dir` | string | required | The `.storybook` folder, relative to this folder. |
| `targets.storybook.image` | string (uri) | optional | The absolute URL of a share image, 1200 x 630. |
| `targets.storybook.url` | string (uri) | optional | The absolute public address of the Storybook, with a trailing slash. |

### `apps/<app>/brand-assets.config.json`

Schema: `schemas/brand-assets-config.schema.json`.

| Key | Type | Required or default | Meaning |
| --- | --- | --- | --- |
| `$schema` | string | optional | The JSON Schema this file follows. Only the editor reads it; the tool ignores it. |
| `app` | object | `{}` | App details. Every key defaults to the brand's own, so this block can be left out. |
| `app.brandName` | string | optional | The name drawn on cards and the website. Defaults to the brand's name. |
| `app.icon` | object | `{}` | The app icon PNGs that `pnpm brand` makes. They are read here, never made. |
| `app.icon.dark` | string | `"assets/icon/dark.png"` | The dark icon, relative to the app (`assets/icon/dark.png` by default). |
| `app.icon.light` | string | `"assets/icon/light.png"` | The light icon, relative to the app (`assets/icon/light.png` by default). |
| `appleHeader` | object | optional | The App Store product page header (21:9 and 16:9) and search image: one screen per device kind, side by side. |
| `appleHeader.screens` | object | required | Which screen to show per device, as `{ "iphone": "<screen>", "ipad": "<screen>", "macos": "<screen>" }`. Any subset; each device must be in `capture.devices`. |
| `appleHeader.title` | string | required | The title centred over the devices. Keep it short: Apple crops the header per device. |
| `brand` | object | `{}` | Colours and font for the images. Every key defaults to the brand's own, so most apps leave this out. |
| `brand.colors` | object | `{}` | Colour tokens (names from `tokens.json`) the cards use. |
| `brand.colors.accent` | string | optional | Token of the accent colour that marks the key word of a headline. Defaults to the brand's accent. |
| `brand.colors.background` | string | `"background"` | Token of the card ground (`background` by default). |
| `brand.colors.body` | string | `"textSecondary"` | Token of the body text (`textSecondary` by default). |
| `brand.colors.surface` | string | `"surface"` | Token of raised surfaces (`surface` by default). |
| `brand.colors.text` | string | `"text"` | Token of headline text (`text` by default). |
| `brand.font` | string | optional | Font token for the cards. Defaults to the brand's font. |
| `brand.tokens` | string | optional | A tokens.json for this app only, relative to the project root. Leave it out to use the project's (`tokens.file` in `docs/brand/brand.identity.json`). |
| `capture` | object | optional | How the app's screens are captured by `flutter drive`. |
| `capture.dartDefines` | object | `{}` | Extra `--dart-define` values for the capture run, such as `{ "DEMO": "true" }`. Demo data is app code behind a flag, never in the tool. |
| `capture.devices` | list of `"iphone"` \\| `"ipad"` \\| `"duo"` \\| `"duo-closed"` \\| `"macos"` | `["iphone"]` | Which devices to capture: `iphone`, `ipad`, `duo`, `duo-closed`, `macos`. `iphone` is required. Each store slot needs its device here. |
| `capture.screens` | list of object | required | The screens to capture, in order. Each is captured in light and dark. |
| `capture.screens.action` | string | optional | Legacy block only: the name of an entry in `captureActions` (`integration_test/capture_app.dart`) to run once the route is open. In capture.yaml a screen names its steps with `do`. |
| `capture.screens.name` | string | required | The screen's name. It becomes the file name, and cards, shots and graphics refer to it. |
| `capture.screens.route` | string (starts_with) | required | The route to open, starting with `/`. |
| `capture.screens.waitMs` | integer | optional | Milliseconds to wait before the screenshot, when the screen needs time to settle. |
| `featureGraphic` | object | optional | The Play Store feature graphic (1024x500): the lockup and a title beside one or two screens. |
| `featureGraphic.screens` | list of string | required | One or two screen names from `capture.screens`. |
| `featureGraphic.title` | string | required | The title. `\n` breaks a line and `*word*` takes the accent colour. |
| `store` | object | required | The App Store and Play screenshot cards. |
| `store.cards` | list of object | required | The cards, rendered in order. They alternate a dark and a light ground by position. |
| `store.cards.body` | string | required | The line under the title. `bodyTablet` and `bodyDesktop` replace it on those slots. |
| `store.cards.bodyDesktop` | string | optional | The body on the `macos` slot, where the phone wording would overclaim. |
| `store.cards.bodyTablet` | string | optional | The body on the `ipad` and `android-tablet` slots. |
| `store.cards.callout` | object | optional | A crop of the capture shown in front of the phone. All values are fractions from 0 to 1. |
| `store.cards.callout.left` | number | required | Left edge of the crop on the canvas. |
| `store.cards.callout.rect` | [number, number, number, number] | required | The crop of the capture as `[x, y, width, height]`. |
| `store.cards.callout.top` | number | required | Top edge of the crop on the canvas. |
| `store.cards.callout.width` | number | required | Width of the crop on the canvas. |
| `store.cards.screen` | string | required | The screen to show, a name from `capture.screens`. |
| `store.cards.closed` | boolean | optional | `ios-fold` only: also show the closed (outer display) phone beside the open one. |
| `store.cards.cover` | boolean | optional | The cover card: the brand lockup and two devices. |
| `store.cards.name` | string | required | A lowercase name with digits and dashes. It becomes part of the file name and must be unique. |
| `store.cards.pair` | boolean | optional | Show both themes of the screen side by side. |
| `store.cards.skip` | list of `"ios"` \\| `"ios-6.3"` \\| `"ios-fold"` \\| `"android"` \\| `"ipad"` \\| `"android-tablet"` \\| `"macos"` | optional | Store slots this card is left out of. |
| `store.cards.title` | string | required | The headline. `\n` breaks a line and `*word*` takes the accent colour. |
| `store.cards.position` | `"center"` \\| `"left"` \\| `"right"` | required | Where the device sits: `left`, `center` or `right`. |
| `store.slots` | list of `"ios"` \\| `"ios-6.3"` \\| `"ios-fold"` \\| `"android"` \\| `"ipad"` \\| `"android-tablet"` \\| `"macos"` | `["ios","android"]` | The store slots to render: `ios`, `ios-6.3`, `ios-fold`, `android`, `ipad`, `android-tablet`, `macos` (`ios` and `android` by default). |
| `website` | object | required | Images for the app's website. |
| `website.publicDir` | string | required | The web app's public folder, relative to the app. Favicons, the share card and the shots are written there. |
| `website.shareCard` | object | optional | A 1200x630 share card (`og-default.png`). |
| `website.shareCard.title` | string | required | The card's title. |
| `website.shots` | list of object | `[]` | Screenshots for the website, written as `shots/<device>-<screen>-<light\|dark>.webp`. |
| `website.shots.screen` | string | required | The screen to show, a name from `capture.screens`. |
| `website.shots.device` | `"iphone"` \\| `"ipad"` \\| `"duo"` \\| `"duo-closed"` \\| `"macos"` | `"iphone"` | The device frame to draw it in (`iphone` by default). It must be in `capture.devices`. |
| `website.shots.width` | integer | required | The image's width in pixels. |
| `youtube` | object | optional | The YouTube channel images. The profile picture and watermark need no config. |
| `youtube.banner` | object | optional | The channel banner (2048x1152). Only the centre 1235x338 px shows on phones. |
| `youtube.banner.screens` | list of string | required | One or two iPhone screens from `capture.screens`, kept at the edges. |
| `youtube.banner.title` | string | required | The title, placed in the centre area. |

<!-- config-reference:end -->

## Cards and layouts

A card is one PNG drawn from HTML by a **layout**. Two layouts ship with the package, `text` and `phones`, and a project can
add its own ([Custom layouts](#custom-layouts)). Every card is drawn in Chromium with the brand's fonts and colours already in
the page as CSS, so a layout writes no font file and no hex colour.

There are two ways in. List cards in the `cards` target of a `brand.targets.json` and run `brand-assets brand`, or call
`renderCards` from your own script ([API](#api)). Both take the same fields.

```json
{
  "targets": {
    "cards": [{ "data": { "headline": "Good manners for AI-native code." }, "file": "public/og.png", "layout": "text" }]
  }
}
```

### The card

| Field | Meaning | Default |
|---|---|---|
| `file` | The PNG to write. In `brand.targets.json` it is relative to that file's folder; in `renderCards`, to `dir` (or absolute). Two cards cannot share a file. | required |
| `layout` | `"text"` or `"phones"` (built in), or `{ "module": "./path.mjs" }`, a module whose default export is a layout. `renderCards` also takes a function. | required |
| `data` | What the layout draws. Each layout documents and checks its own fields; an unknown field fails. | `{}` |
| `size` | `{ "height", "width", "scale" }`: see below. | `{ "height": 630, "scale": 2, "width": 1200 }` |
| `theme` | `"dark"` or `"light"`: which colours the layout gets. | `"dark"` |
| `png` | How the PNG is encoded: the options of sharp's `png()`, passed through. | `{ "compressionLevel": 9 }` |
| `settleMs` | Milliseconds to wait after the fonts are ready, for CSS animations or late images. | `0` |

**Size and scale.** `width` and `height` are the card's size in CSS pixels: the layout is laid out in a viewport that big, and
the PNG written is exactly that many pixels. `scale` is the device pixel ratio Chromium draws at (2 by default), so a
1200 by 630 card is drawn as 2400 by 1260 pixels and scaled back down with lanczos3. That smooths text and diagonal edges.
Use `"scale": 1` to draw with no scaling, which keeps hard pixel edges. A size given without `scale` gets 2. For a PNG twice
as big, ask for twice the `width` and `height`.

**The PNG.** The default keeps every pixel. In sharp, setting `effort`, `quality` or `colours` switches on `palette`: at most
256 colours, lossy. `{ "effort": 8, "palette": true, "quality": 90 }` is about 4 times smaller for flat type and graphics.

### The `text` layout

The lockup, an eyebrow, a headline and a footer on the brand's ground, with a faint grid and an accent glow. It is laid out
for 1200 px wide and every length scales with `width / 1200`, so it fits other card sizes. Strings are plain text: markup in
them is escaped.

| `data` field | Meaning |
|---|---|
| `headline` | The main text. Required. |
| `eyebrow` | The small line above the headline, in the accent colour and the mono font. Not drawn when absent. |
| `facts` | The footer's left side. |
| `address` | The footer's right side, in the accent colour. The footer is not drawn when both are absent. |
| `fonts.sans`, `fonts.mono` | Font token names for the text and for the eyebrow and footer. Default `sans` and `mono`; when the brand has no such token, its own font. |
| `colors.border`, `colors.muted` | Colour token names for the grid and the footer text. Default `border` and `textSecondary`; when the brand has no such token, the ink colour. |

```json
{
  "data": {
    "address": "gentlemans-stack.sanyamarya.com",
    "eyebrow": "Vibing with values",
    "facts": "web · mobile · APIs",
    "headline": "Good manners for AI-native code."
  },
  "file": "public/og-image.png",
  "layout": "text"
}
```

A token name that `tokens.json` lacks fails with the names it has, for example
`data.fonts.mono: no font token "code". Known: sans, mono.`

### The `phones` layout

The lockup and a title on the left, two phone captures on the right: the light-theme screen in front and the dark-theme one
behind. It is the layout of the Play feature graphic and of the website's `og-default.png`. It is laid out for 1024 px wide
and scales with `width / 1024`, and it is drawn in the card's theme.

| `data` field | Meaning |
|---|---|
| `title` | The headline. `\n` is a line break and `*word*` takes the accent colour. Required. |
| `front` | The capture on the phone in front, usually the light-theme screen. A PNG. Required. |
| `back` | The capture on the phone behind, usually the dark-theme screen. A PNG. Required. |
| `logo` | The icon beside the name. A PNG, SVG, JPEG or WebP. Required. |
| `name` | The name drawn beside the icon, upper-cased. Default: the brand's name. |
| `font` | The font token for the title and the name. Default: the brand's font. |
| `colors.accent`, `colors.background`, `colors.text`, `colors.surface` | Colour token names. Defaults: the brand's accent, background and ink roles, and the `surface` token (the background when there is none). |

The three paths are relative to the folder of `brand.targets.json` (or to `dir`), or absolute. Both captures must have the
same proportions.

```json
{
  "data": {
    "back": "captures/dark/home.png",
    "front": "captures/home.png",
    "logo": "assets/icon.png",
    "title": "Plan the day,\n*one list at a time.*"
  },
  "file": "public/og-default.png",
  "layout": "phones"
}
```

### How the other targets relate to cards

- `shareCard` is a `text` card at 1200 by 630 on the dark ground, with its own short form (`address`, `eyebrow`, `facts`,
  `headline`, `file`). Its output is the same as before layouts existed. Use `cards` for any other size, theme or text.
- `banner` is not a layout. It keeps its own renderer and options: the lockup, an optional eyebrow and tagline, at any size.
- `website` draws `og-default.png` as a `phones` card from `website.shareCard.title` and the app's captures, and the store's
  Play feature graphic uses the same banner document. Neither needs a `cards` entry.

## Custom layouts

A layout is a function from the card to an HTML string. Write one when `text` and `phones` do not fit: a blog post card, a
release announcement, a certificate. This one is plain HTML. It names no colour and no font; they come from the custom
properties `renderCards` puts in the page (the table under `renderCards` in the [API](#api)).

```js title="examples/custom-layout.mjs"
// A card layout in plain HTML: the lockup on top, a kicker and a title below.
// The colours and the font come from the CSS custom properties that renderCards injects (`--brand-*`), so no brand
// value is written here and the card follows the brand when it changes.
// data: { title: string, kicker?: string }
const escapeHtml = (text) => String(text).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

export default ({ brand, data, size }) => {
	if (typeof data?.title !== "string") {
		throw new Error('This layout needs data.title, for example { "title": "Hello" }.');
	}
	const kicker = data.kicker ? `<p class="kicker">${escapeHtml(data.kicker)}</p>` : "";
	return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<style>
	* { box-sizing: border-box; margin: 0; }
	body { width: ${size.width}px; height: ${size.height}px; padding: 64px; display: flex; flex-direction: column;
		justify-content: space-between; background: var(--brand-background); color: var(--brand-ink); font-family: var(--brand-font); }
	.lockup svg { height: 72px; width: auto; }
	.kicker { color: var(--brand-accent); font-size: 28px; letter-spacing: 0.12em; text-transform: uppercase; margin-bottom: 20px; }
	h1 { font-size: 84px; line-height: 1.05; max-width: 900px; }
</style>
</head>
<body>
	<div class="lockup">${brand.lockup}</div>
	<div>${kicker}<h1>${escapeHtml(data.title)}</h1></div>
</body>
</html>`;
};
```

Point a card at it with `layout: { "module": "./custom-layout.mjs" }`. The path is relative to the folder of
`brand.targets.json`, and in the `cards` target it must stay inside the project. A card list that uses all three layouts:

```json title="examples/brand.targets.example.json"
{
  "$schema": "../node_modules/@gentlemans-stack/brand-assets/schemas/brand-targets.schema.json",
  "targets": {
    "cards": [
      {
        "data": {
          "address": "acme.example",
          "eyebrow": "Acme Works",
          "facts": "web · mobile · APIs",
          "headline": "Good manners for AI-native code."
        },
        "file": "out/share.png",
        "layout": "text"
      },
      {
        "data": { "kicker": "Release notes", "title": "Version 2 is out" },
        "file": "out/release.png",
        "layout": { "module": "./custom-layout.mjs" }
      },
      {
        "data": {
          "back": "captures/dark/home.png",
          "front": "captures/home.png",
          "logo": "captures/icon.png",
          "title": "Plan the day,\n*one list at a time.*"
        },
        "file": "out/phones.png",
        "layout": "phones",
        "png": { "compressionLevel": 9, "effort": 10 },
        "size": { "height": 630, "scale": 2, "width": 1200 },
        "theme": "dark"
      }
    ]
  }
}
```

Copy it to `brand.targets.json`, next to `custom-layout.mjs`, and run `brand-assets brand`. From your own script, with no
`brand.targets.json`, call `renderCards`. This draws one card per post:

```js title="examples/kit-script.mjs"
// Draws one Open Graph card per post, with the brand's fonts and colours, from your own script.
// Run it from the project root, after `npx playwright-core install chromium`: node examples/kit-script.mjs
// The three paths are the ones of the Quick start; change them to where your brand files are.
import path from "node:path";
import { loadBrand, renderCards } from "@gentlemans-stack/brand-assets/kit";

const posts = [
	{ slug: "hello", title: "Hello, world" },
	{ slug: "launch", title: "We shipped it" },
];

const brand = loadBrand({
	fontsDir: path.resolve("design/fonts"),
	identityFile: path.resolve("docs/brand/brand.identity.json"),
	tokensFile: path.resolve("design/tokens.json"),
});

const written = await renderCards({
	brand,
	cards: posts.map((post) => ({
		data: { kicker: "Blog", title: post.title },
		file: `public/og/${post.slug}.png`,
		layout: { module: path.join(import.meta.dirname, "custom-layout.mjs") },
	})),
	dir: process.cwd(),
});
console.log(written.join("\n"));
```

### What a layout receives

The input is `{ brand, data, dir, size, theme }`: [The layout types](#the-layout-types) lists each field. `brand` is the
brand in the card's theme, so `brand.lockup` is the lockup in that theme's colours and `brand.roles` and `brand.colors` hold
the colour values, in case a layout needs the value itself (for `color-mix` in a script, say). The layout returns a whole
document or just markup; the CSS lands right after the opening `<head>` tag, else after `<!doctype>`, so the layout's own
styles come later and win. Images must be inlined as data URIs or given as absolute `file://` URLs, because the page has no
address to resolve a relative one against.

### Which files Node can load

| File | Works? |
|---|---|
| `.mjs`, `.js` (in a project of `"type": "module"`) | Yes. |
| `.ts` | Yes, if it uses **erasable syntax**: Node removes the types and runs the rest. No `enum`, `namespace` or parameter properties. |
| `.tsx`, JSX | No. Build the HTML as a string. |
| a `.ts` file under `node_modules` | No. Compile it to `.js`. |

Write the extension in every import (`import { wrap } from "./wrap.ts"`). The default export must be the layout. Here is the
same layout in TypeScript:

```ts title="examples/custom-layout.ts"
// The same layout in TypeScript. Node runs it by stripping the types, so use erasable syntax only (no enum, namespace or
// parameter properties) and write the extension in every import (`./helper.ts`).
// data: { title: string, kicker?: string }
import type { Layout } from "@gentlemans-stack/brand-assets/kit";

type Data = { readonly kicker?: string; readonly title: string };

const escapeHtml = (text: string): string => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

const isData = (data: unknown): data is Data =>
	typeof data === "object" && data !== null && "title" in data && typeof data.title === "string";

const layout: Layout = ({ brand, data, size }) => {
	if (!isData(data)) {
		throw new Error('This layout needs data.title, for example { "title": "Hello" }.');
	}
	const kicker = data.kicker ? `<p class="kicker">${escapeHtml(data.kicker)}</p>` : "";
	return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<style>
	* { box-sizing: border-box; margin: 0; }
	body { width: ${size.width}px; height: ${size.height}px; padding: 64px; display: flex; flex-direction: column;
		justify-content: space-between; background: var(--brand-background); color: var(--brand-ink); font-family: var(--brand-font); }
	.lockup svg { height: 72px; width: auto; }
	.kicker { color: var(--brand-accent); font-size: 28px; letter-spacing: 0.12em; text-transform: uppercase; margin-bottom: 20px; }
	h1 { font-size: 84px; line-height: 1.05; max-width: 900px; }
</style>
</head>
<body>
	<div class="lockup">${brand.lockup}</div>
	<div>${kicker}<h1>${escapeHtml(data.title)}</h1></div>
</body>
</html>`;
};

export default layout;
```

With React, build the markup with `createElement` and return `renderToStaticMarkup(...)` from a `.js` or `.ts` file:

```js
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

export default ({ data }) =>
  `<!doctype html>${renderToStaticMarkup(createElement("h1", { style: { color: "var(--brand-accent)" } }, data.title))}`;
```

### Testing a layout

A layout is a function, so test it as one: call it with a `brand` from `loadBrand` and check the string. Then draw it once
and look at the PNG, for example with the script above. This package does the same for its own examples in `lib/docs.spec.ts`:
each example shown in this README is compared with the file, and each example layout is called.

### Errors

| Message starts with | Cause |
|---|---|
| `Card <file> is not valid:` | A card field is missing, unknown or out of range. Each line names the field. |
| `Two cards write the same file:` | Two cards resolve to one path. |
| `Card <file>: cannot load the layout <path> (<code>)` | Node could not load the module. The text after it says what to do for `ERR_UNKNOWN_FILE_EXTENSION` (`.tsx`), `ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING`, `ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX` and `ERR_MODULE_NOT_FOUND`. |
| `Card <file>: the layout <path> has no default export` | The module has no default export, or it is not a function. |
| `Card <file>: the layout failed:` | The layout threw. The rest is its own message. |
| `Card <file>: the layout returned <type>, not an HTML string.` | A layout returned something other than a string. |
| `The text layout's data is not valid:` | A `data` field is missing or unknown (also for `phones`). From `renderCards` or a card list it follows `the layout failed:`, as does an unknown token name. |
| `Card <file>: the layout module <path> is outside the project` | A `cards` target points at a module above the project root. |

A layout module is code. It runs with your permissions when you run `brand-assets brand` or your script, like any other
script in the repository, so review it as you would one.

## YouTube

`youtube` makes the channel's profile picture (800x800) and video watermark (150x150) from `app.icon.light`, with no config.
The banner (2048x1152) needs `youtube.banner`: `{ "title": "...", "screens": ["<screen>", "<screen>"] }`, one or two iPhone
screens. Only the centre 1235x338 px shows on phones, so the title sits there and the phones stay at the edges.

## Capture

`capture` reads the `capture.yaml` in the app's folder and runs the capture tool (`@gentlemans-stack/capture`, SPEC 7 in
`tools/capture/SPEC.md`). The pictures land in the `output` folder of that file (default `dist/<app>`), where `store`, `website` and `youtube` read them. The `app` and `output` keys are read from `capture.yaml`, so the app's name and output folder do not have to match its folder name. The
config's `capture` block is optional: an app with only that block (the 1.3.0 form) keeps the old run, which passes the
screen list as `--dart-define=CAPTURE_PLAN=<json>` and the output folder in `CAPTURE_DIR`, with a screen's `action` naming
an entry in `captureActions`. An app may not have both `capture.yaml` and the `capture` block. Demo data is app code behind
a flag (`DEMO`), never in the tool.

On the Mac, Flutter cannot screenshot, so the run adds `--dart-define=CAPTURE_DESKTOP=true`; the test prints
`CAPTURE_SHOT <name>` and holds still while the tool resizes the window to 1440x900 pt and grabs it with `screencapture`.
That needs Screen Recording permission (and Accessibility for the resize) for the terminal. The window is found by
`PRODUCT_NAME` in `macos/Runner/Configs/AppInfo.xcconfig`. With several simulators of one kind booted, the first is used.

## Frames

`frame` puts captured pictures in a device or window frame on a transparent background. It needs no brand config.

```bash
brand-assets frame dist/my-app/captures                      # every picture, the frame chosen by its kind
brand-assets frame shot.png --frame=browser --out=framed     # picture files need --frame
```

The frames are `android`, `android-tablet`, `browser`, `duo`, `duo-closed`, `ipad`, `iphone`, `mac`, `terminal` and `tv`.
They are drawn in HTML and CSS ([lib/device-frame.ts](lib/device-frame.ts)) and take their screen shape from the picture,
so nothing is cropped or scaled. Output goes to a `framed` folder beside the captures folder or the file, unless `--out`
names one. A picture that already has its own window (a see-through corner) is skipped rather than given a second Mac
window. The browser frame's address field is empty.

## Store cards

Cards render in array order, alternating a dark and a light ground by position. Keys: `name`, `title` (`\n` breaks a
line, `*word*` is the accent colour), `body` (optional `bodyTablet`, `bodyDesktop`), `screen` (a screen name from `capture.screens`), `position`
(`left`, `center`, `right`), and the optional `cover` (brand lockup, two devices), `pair` (both themes), `callout`
(a crop of the capture in front of a phone; `rect` is `[x, y, w, h]` of the capture, `left`/`top`/`width` of the canvas,
all fractions) and `skip` (store slots). The layouts are a fixed set in [lib/store-design.ts](lib/store-design.ts): a
new layout is a change there for every app, not a per-app template.

| Slot | Shows | Output |
| --- | --- | --- |
| `ios` | iPhone captures, iPhone frame | 1320x2868 |
| `ios-6.3` | iPhone captures, iPhone frame (the App Store's 6.1"/6.3" slot) | 1206x2622 |
| `android` | iPhone captures, CSS Android phone frame | 1080x1920 |
| `ios-fold` | iPhone Duo captures, open Duo frame, closed Duo on some cards (the App Store iPhone Duo slot) | 2007x2853 |
| `ipad` | iPad captures, iPad frame | 2064x2752 |
| `android-tablet` | iPad captures, CSS tablet frame | 2064x2752 |
| `macos` | Mac captures, window frame | 2880x1800 |

## App Store header

With an `appleHeader` entry (`{ "title": "...", "screens": { "iphone": "<screen>", "ipad": "<screen>", "macos": "<screen>" } }`,
any subset of devices, each in `capture.devices`), `store` also writes the App Store Connect product page header in both sizes.
`apple-header/apple-header-21x9.png` (3840x1646), `apple-header-16x9.png` (5244x2950, which also fits the search result
slot) and `apple-search-3x2.png` (3840x2560, the search result slot). The title sits centred over the devices, the Mac in the middle in the light theme and the tablet and phone in front
of its corners in the dark one ([lib/header.ts](lib/header.ts)). Apple crops these per device and orientation, so keep the
title short. Both are opaque RGB.

Each target needs its device (`iphone`, `ipad`, `macos`) in `capture.devices`. The feature graphic (1024x500) and share
card (1200x630) are flattened to opaque RGB, like every card; the App Store icon (1024) has no alpha, the Play icon (512)
has.

`featureGraphic` is optional. Without it no Play feature graphic and no `og-default.png` share card are made. An iPhone is
required only when `featureGraphic` or `youtube.banner` is set, so a Mac-only app can capture `macos` alone and use
`"store": { "slots": ["macos"] }`.

## Not covered

- Android video (`record-android.ts`) stays in mqtizer.
- Brand icons and splash: `pnpm brand` makes them from `docs/brand/mark.svg` and the tokens (`lib/brand/flutter-icons.ts` is the
  schema of the `flutterIcons` target in the app's `brand.targets.json`).
- The capture test files (`mobile-app` generator) and the skills that run this tool.

## Commands

In another project, install it and run `brand-assets <command>`:

```bash
pnpm add -D @gentlemans-stack/brand-assets
pnpm exec brand-assets brand       # or capture, frame, store, website, youtube
npx @gentlemans-stack/brand-assets brand   # without installing
```

The project root is the folder holding `docs/brand/brand.identity.json` at or above the current directory, or `--root=<path>`, or `BRAND_ASSETS_ROOT`. `--app=<name or folder>` picks the app when several have a config. A configuration or usage mistake prints one line, `brand-assets <command>: <message>`, and exits 1; set `BRAND_ASSETS_DEBUG=1` to print the stack as well.

Inside this repo, run it from the repo root as `pnpm nx run brand-assets:<command> [-- --app=<name>]` or `pnpm brand`. The normal loop is `capture`, then `store`, `website` and `youtube`. `schemas` is a maintainer command and only runs here.

```bash
pnpm nx run brand-assets:install-browser   # once: download Playwright's Chromium (writes Playwright's cache)
pnpm nx run brand-assets:capture           # optionally name devices (iphone ipad duo macos): run the capture test with flutter drive on each booted simulator and on this Mac, light then dark (writes dist/<app>/captures/<device>/[dark/]<screen>.png)
pnpm nx run brand-assets:store             # optionally name slots to render only their cards: cards for each store.slots entry, the feature graphic, the App Store header (with appleHeader) and the listing icons (writes dist/<app>/store/)
pnpm brand                                    # the brand files of every app that has a brand.targets.json: lockup, favicons, share cards, React logo, Storybook and API-docs icons, Flutter icons (see docs/brand.md); --check compares the text files
pnpm nx run brand-assets:website           # favicon.svg, favicon.ico, apple-touch-icon.png, og-default.png and shots/<device>-<screen>-<light|dark>.webp (writes website.publicDir)
pnpm nx run brand-assets:youtube           # profile-picture-800.png, watermark-150.png and, with youtube.banner, banner-2048x1152.png, from lib/youtube.ts (writes dist/<app>/youtube/)
pnpm nx run brand-assets:schemas           # write schemas/*.schema.json from the Zod schemas; -- --check fails when one is out of date
pnpm nx run brand-assets:typecheck         # type-check the tool
pnpm nx run brand-assets:build             # compile into dist-npm/ with its generated package.json
pnpm nx release publish --dry-run          # build, then show what `npm publish` would send; a release workflow does the real publish
```

## API

The CLI is the main interface; its commands are under [Commands](#commands). For image generators in other projects the
package also exports a small library, `@gentlemans-stack/brand-assets/kit`. It is the same code the CLI runs, and every
path it takes is explicit: it never assumes the `apps/<app>/` or `docs/brand/` layout.

```ts
import { loadBrand, recolorMark, renderCards, withRenderer } from "@gentlemans-stack/brand-assets/kit";
```

Inside the stack the package is an Nx project in `tools/brand-assets` and runs as plain Node (type stripping runs `.ts`
files directly, no build step). Published to npm, the `brand-assets` bin runs compiled JavaScript from `dist-npm`. The
reasoning is in
[docs/stack-tooling.md](https://github.com/ersanyamarya/gentlemans-stack/blob/main/docs/stack-tooling.md#store-and-website-images).

The kit ships its own type declarations (`dist-npm/lib/kit.d.ts`). They use Node's `Buffer`, so a TypeScript project needs
`@types/node`.

**What is public.** The four functions below and the types in this section; the fields of `LayoutInput`; the CSS custom
properties `renderCards` injects; the `Card` fields and their defaults; the built-in layout names `text` and `phones` and
the `data` fields they accept; and the rule that a layout module's default export is the layout. Changing any of these
needs a major version: removing or renaming one, changing a default, or making a value that was valid invalid. A new
optional field, export, custom property or built-in layout is a minor version. The look of a built-in layout and the text
of an error message may change in a patch. Every other file in the package is internal, and deep imports fail with
`ERR_PACKAGE_PATH_NOT_EXPORTED`.

### `loadBrand({ fontsDir, identityFile, tokensFile })`

Reads the brand from its identity file and design tokens. The `tokens` key of `brand.identity.json` is not read here: pass
the paths. The mark (`mark` in the identity file) is read from the identity file's folder.

- `fontsDir`: absolute folder holding the font files `tokens.json` names.
- `identityFile`: absolute path of `brand.identity.json`.
- `tokensFile`: absolute path of `tokens.json`.

Returns a `Brand`: `name`, `font` (the identity's font token), `fonts` (every font token: `{ family }`), `fontFaces`
(`@font-face` rules for every weight of every font, files inlined as base64, so a render needs no network), `mark` (the
SVG as drawn, with its placeholder fills) and `themes`, with a `BrandTheme` for `dark` and for `light`:

| Field | What it holds |
|---|---|
| `colors` | every colour token of the theme by name, such as `{ border: "#…", textSecondary: "#…" }` |
| `roles` | the colours the identity names: `accent`, `background`, `ink`, and `secondary` and `tertiary` when the identity has them |
| `mark` | the mark as an inline `<svg>` recoloured with the roles, with no fixed size (CSS sizes it) |
| `lockup` | the mark and the name as an inline `<svg>` with explicit fills, with no fixed size |

Throws when a file is missing or does not match its schema, when the identity names a colour or font token that
`tokens.json` lacks (the message lists the known ones), when the mark uses the secondary or tertiary placeholder and the
identity names no such colour, or when the mark is not a square.

```ts
import path from "node:path";
import { loadBrand } from "@gentlemans-stack/brand-assets/kit";

const brand = loadBrand({
	fontsDir: path.resolve("ui-libs/design-tokens/fonts"),
	identityFile: path.resolve("docs/brand/brand.identity.json"),
	tokensFile: path.resolve("ui-libs/design-tokens/src/tokens.json"),
});
console.log(brand.name, brand.themes.dark.roles.accent);
```

### `withRenderer(options, work)`

Starts one headless Chromium, calls `work` with a `render` function for pages of the given size, and closes the browser
when `work` settles. Each `render(html)` loads the HTML, waits for `document.fonts.ready`, then `settleMs`, then takes a
screenshot. The PNG is `width * scale` by `height * scale` pixels; resizing and encoding are yours.

- `options.width`, `options.height`: the viewport in CSS pixels.
- `options.scale`: the device pixel ratio.
- `options.settleMs`: milliseconds to wait after the fonts are ready. Default 0.
- `work`: `(render: (html: string) => Promise<Buffer>) => Promise<T>`. Its result is returned.

Throws when Chromium is not installed (run `playwright-core install chromium`), or whatever `work` throws.

```ts
import { withRenderer } from "@gentlemans-stack/brand-assets/kit";

const png = await withRenderer({ height: 396, scale: 2, settleMs: 600, width: 1584 }, (render) => render(html));
```

### `recolorMark({ colors, mark })`

Returns the mark with its placeholder fills replaced (black by `ink`, red by `accent`, blue by `secondary`, green by
`tertiary`) and its `width` and `height` attributes dropped, so CSS sizes it. `ink` and `accent` are required. A
`secondary` or `tertiary` placeholder whose colour is not given keeps its placeholder fill.

- `colors`: `{ accent, ink, secondary?, tertiary? }`, CSS colours.
- `mark`: the mark's SVG source, such as `brand.mark`.

```ts
import { recolorMark } from "@gentlemans-stack/brand-assets/kit";

const svg = recolorMark({ colors: { accent: "#c026d3", ink: "#111111" }, mark: brand.mark });
```

### `renderCards({ brand, cards, dir })`

Draws each card with its layout and writes it as a PNG, creating folders. One Chromium serves the whole call. Returns the
absolute paths written, in card order.

- `brand`: from `loadBrand`.
- `cards`: the cards, drawn in order. A `Card` has the fields of [The card](#the-card): `file` and `layout` are required, the
  rest have defaults. Here `layout` may also be a layout function.
- `dir`: absolute folder that `file`, `layout.module` and the layouts' own paths resolve against.

Before rendering, `renderCards` puts a `<style>` right after the layout's opening `<head>` tag (else after the
`<!doctype>`, else at the start), so the layout's own styles come after it and win. It holds `brand.fontFaces` and these
custom properties on `:root`, for the card's theme:

| Custom property | Value |
|---|---|
| `--brand-accent`, `--brand-background`, `--brand-ink` | the theme's `roles` |
| `--brand-secondary`, `--brand-tertiary` | the theme's `roles`, only when the identity names them |
| `--brand-color-<token>` | every colour token, the name in kebab case (`textSecondary` is `--brand-color-text-secondary`) |
| `--brand-font` | the identity font's family with system fallbacks, for `font-family` |
| `--brand-font-<token>` | the same for every font token (`--brand-font-mono`) |

Throws when a card is invalid or two cards share a `file` (naming the card), when a layout module cannot be loaded or its
default export is not a function (naming the card, the file and Node's error code), or when a layout throws (its error,
prefixed with the card's `file`).

```ts
import { renderCards } from "@gentlemans-stack/brand-assets/kit";

await renderCards({
	brand,
	cards: [{ data: { headline: "Hello" }, file: "public/og.png", layout: "text" }],
	dir: process.cwd(),
});
```

### The layout types

A layout draws one card as an HTML document. It is a function, `(input: LayoutInput) => string | Promise<string>`: it
returns the HTML, or a promise of it so it can read and inline files. React users return `renderToStaticMarkup(...)`.
Fonts and brand colours need no code, because `renderCards` injects them as CSS. Images must be inlined as data URIs or
given as absolute `file://` URLs.

| `LayoutInput` field | Meaning |
|---|---|
| `brand` | the brand in the card's theme: that theme's `colors`, `lockup`, `mark` and `roles`, plus `font`, `fonts` and `name` |
| `data` | the card's `data`, as written. A layout validates it and throws a clear error when it is wrong |
| `dir` | absolute folder that relative paths in `data` resolve against |
| `size` | `{ height, scale, width }` in CSS pixels, as the layout lays it out |
| `theme` | `"dark"` or `"light"` |

A layout module (`layout: { module }`) has the layout as its **default export**, in a `.mjs`, `.js` or erasable-syntax
`.ts` file.

## Recipes

Each recipe assumes the brand files of the [Quick start](#quick-start). Run the commands and scripts from the project root.

### An Open Graph card for a site without Flutter

No `apps/` folder is needed. One run writes every target of every `brand.targets.json` in the project, so the
Quick start's logo and favicons are written again along with the card. If your tokens are not in `ui-libs/design-tokens`, set the `tokens` key in
`brand.identity.json` ([Using it outside the stack](#using-it-outside-the-stack)). Then add `brand.targets.json` at the
project root:

```json
{
  "targets": {
    "cards": [
      {
        "data": { "address": "acme.example", "headline": "Good manners for AI-native code." },
        "file": "static/og.png",
        "layout": "text",
        "size": { "height": 630, "scale": 1, "width": 1200 }
      }
    ]
  }
}
```

```bash
npx playwright-core install chromium   # once
npx brand-assets brand
```

### One card per page, from a list

The list is code, so call `renderCards` from your own script instead of writing each card in JSON.
[`examples/kit-script.mjs`](#custom-layouts) draws one card per post with a custom layout. Put
`custom-layout.mjs` next to the script: it loads the layout from its own folder.

### The mark in another colour

`recolorMark` returns SVG. The mark has no `width` or `height`, so set them before you rasterize it, here with `sharp`
(add it to your project: `npm i -D sharp`).

```js
import path from "node:path";
import { loadBrand, recolorMark } from "@gentlemans-stack/brand-assets/kit";
import sharp from "sharp";

const brand = loadBrand({
	fontsDir: path.resolve("design/fonts"),
	identityFile: path.resolve("docs/brand/brand.identity.json"),
	tokensFile: path.resolve("design/tokens.json"),
});

const svg = recolorMark({ colors: { accent: "#c026d3", ink: "#c026d3" }, mark: brand.mark });
await sharp(Buffer.from(svg.replace("<svg ", '<svg width="1024" height="1024" ')))
	.png({ compressionLevel: 9 })
	.toFile("mark-pink.png");
```

### A smaller PNG

A card takes sharp's `png()` options. Setting `quality`, `effort` or `colours` switches on a palette of at most 256
colours, which is lossy and suits flat type and graphics:

```json
{
  "data": { "headline": "Hello" },
  "file": "static/og.png",
  "layout": "text",
  "png": { "effort": 8, "palette": true, "quality": 90 }
}
```

Look at gradients and photos before you keep it. With `withRenderer` the screenshot is yours, so encode it as you like.

## Troubleshooting

| What you see | What to do |
|---|---|
| `brand.identity.json: font "…" is not in tokens.json (…)` or `No font token "…"` | Use one of the names listed in the message, or add the font under `font` in `tokens.json`. |
| `brand.font: no font token "…" in …` | Same, for `brand.font` in an app's `brand-assets.config.json`. |
| `data.fonts.…: no font token` or `data.colors.…: no colour token` | A card's `data` names a token that `tokens.json` lacks. The message lists the known ones. |
| `ENOENT: no such file or directory, open '…ttf'` | `tokens.json` names a font file that is not in the fonts folder. Add the file or fix the name. |
| `brand.identity.json: tokens.… is not a file` or `is not a directory` | Set `tokens.file` and `tokens.fonts` in `brand.identity.json`, relative to the project root. |
| `Missing … capture(s) for …` | `store` and `website` read screen captures. Run `brand-assets capture` first. |
| `browserType.launch: Executable doesn't exist at …` | Chromium is not downloaded. Run `npx playwright-core install chromium` (`pnpm nx run brand-assets:install-browser` in the stack). Run it again after an update of the package. Playwright's own box suggests `npx playwright install`; use the command here, which matches the installed version. |
| `npx playwright-core`: command not found | pnpm does not link a dependency's commands. Run `pnpm dlx playwright-core@<version> install chromium`, with the version `pnpm why playwright-core` prints. |
| `Card …: cannot load the layout …` or `the layout failed` | See [Errors](#errors) and [Which files Node can load](#which-files-node-can-load). |
| `No docs/brand/brand.identity.json above …` | Run inside the project, or pass `--root=<folder>`. |

For the stack trace of a CLI error, set `BRAND_ASSETS_DEBUG=1`.
