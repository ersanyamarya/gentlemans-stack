/**
 * What every key of every config file means, by its dotted path (arrays and unions add no segment, so a card's title is
 * `store.cards.title`). `lib/schemas.ts` puts these into the JSON Schemas, so the editor shows them on hover, and into the
 * config reference in README.md. A key without a line here fails `schemas.spec.ts`, so a new field cannot ship unexplained.
 */
import type { SchemaName } from "./schemas.ts";

const SCHEMA = "The JSON Schema this file follows. Only the editor reads it; the tool ignores it.";
const FILE = "The file to write, relative to the folder of this file.";

const brandConfig: Record<string, string> = {
	$schema: SCHEMA,
	accentName: "Whether the last word of the name takes the accent colour (the default) or the whole name stays in the ink colour.",
	colors: "Colour tokens (names from `tokens.json`) for each colour role of the mark.",
	"colors.accent": "Token of the accent colour: the mark's red (`#FF0000`) shapes and the accent word of the name, such as `ring`.",
	"colors.text": "Token of the text colour: the mark's black shapes (its ink) and the name, such as `text`.",
	"colors.secondary": "Token for the mark's blue (`#0000FF`) placeholder. Needed only when `mark.svg` uses that colour.",
	"colors.tertiary": "Token for the mark's green (`#00FF00`) placeholder. Needed only when `mark.svg` uses that colour.",
	font: "Font token (a key under `font` in `tokens.json`) the name is drawn with, such as `sans`. Fonts come from the bundled files, never a CDN.",
	mark: "The mark SVG, relative to `docs/brand/`. Flat fills, a square viewBox, no strokes.",
	name: "The brand's name. It is drawn in the lockup and the wordmark.",
	tokens:
		"Where the design tokens are, relative to the project root. Leave it out in a Gentleman's Stack project; set it when your tokens live elsewhere.",
	"tokens.file":
		"The tokens.json with the `color` and `font` tokens the names above refer to. Default `ui-libs/design-tokens/src/tokens.json`.",
	"tokens.fonts":
		"The folder with the font files that tokens.json lists under each font's `files`. Default `ui-libs/design-tokens/fonts`.",
};

const brandTargets: Record<string, string> = {
	$schema: SCHEMA,
	targets: "The brand outputs this app or library wants. List only the ones it needs; `pnpm brand` writes them.",
	"targets.apiDocs":
		"A TypeScript file holding the favicon as a `data:` URI, for an API reference page a service serves without a static folder.",
	"targets.apiDocs.file": FILE,
	"targets.banner":
		"A banner image: the lockup with an optional eyebrow above and tagline below, at any size. One banner or a list of them.",
	"targets.banner.eyebrow": "A short line above the lockup, in the accent colour and the mono font.",
	"targets.banner.height": "Height in pixels. Every element scales with it.",
	"targets.banner.layout": "`centre` puts the lockup in the middle; `left` aligns it to the left edge.",
	"targets.banner.file": FILE,
	"targets.banner.size": "The lockup's height as a share of the banner's height (0.3 by default). The text keeps its size.",
	"targets.banner.tagline": "A line below the lockup, in the secondary text colour.",
	"targets.banner.theme": "Which ground to draw on: `dark` (the default) or `light`.",
	"targets.banner.width": "Width in pixels.",
	"targets.cards":
		"Cards: PNG images drawn by a layout (a built-in one or your own module) with the brand's fonts and colours, one entry per file. Each is drawn in Chromium at `size` times `scale` and written at `size`.",
	"targets.cards.data":
		"What the layout draws; each layout checks its own fields. `text` takes `headline` (required), `eyebrow`, `facts`, `address`, and optional `fonts` and `colors` token names. `phones` takes `title`, `front`, `back` and `logo` (paths relative to this folder), and optional `name`, `font` and `colors` token names. A layout module reads whatever it wants. Default `{}`.",
	"targets.cards.file": "The PNG to write, relative to the folder of this file. Two cards cannot share a file.",
	"targets.cards.layout":
		'What draws the card: `text` (lockup, eyebrow, headline and footer), `phones` (lockup and title beside two phone captures), or `{ "module": "./layout.mjs" }`, a file inside the project whose default export is a function from `{ brand, data, dir, size, theme }` to an HTML string. The module is code that runs when you run the command.',
	"targets.cards.layout.module":
		"The layout module, relative to the folder of this file and inside the project: `.mjs`, `.js` or `.ts` (erasable syntax only, imports with their extensions; no `.tsx`).",
	"targets.cards.png":
		"How the PNG is encoded: the options of sharp's `png()`, passed through. Default `{ compressionLevel: 9 }`, which keeps every pixel. In sharp, `effort`, `quality` and `colours` switch on `palette`: at most 256 colours, lossy.",
	"targets.cards.png.adaptiveFiltering": "Use adaptive row filtering. Sharp's default is off.",
	"targets.cards.png.colors": "The most colours in a palette PNG, 2 to 256. The same as `colours`.",
	"targets.cards.png.colours": "The most colours in a palette PNG, 2 to 256. Setting it switches `palette` on.",
	"targets.cards.png.compressionLevel": "zlib level, 0 (fastest) to 9 (smallest). Lossless.",
	"targets.cards.png.dither": "Floyd-Steinberg error diffusion for a palette PNG, 0 to 1.",
	"targets.cards.png.effort": "CPU effort for a palette PNG, 1 (fast) to 10 (slow). Setting it switches `palette` on.",
	"targets.cards.png.palette": "Quantise to an 8-bit palette (lossy), which makes flat images several times smaller.",
	"targets.cards.png.progressive": "Write an interlaced (Adam7) PNG.",
	"targets.cards.png.quality": "Palette quality, 0 to 100. Setting it switches `palette` on.",
	"targets.cards.settleMs":
		"Milliseconds to wait after the fonts are ready and before the screenshot, for CSS animations or late images. Default 0.",
	"targets.cards.size":
		"The card's size in CSS pixels. `scale` is the device pixel ratio the page is drawn at (default 2); the PNG is always `width` by `height`. Default 1200 by 630 at scale 2 (Open Graph).",
	"targets.cards.size.height": "Height in pixels.",
	"targets.cards.size.scale":
		"The device pixel ratio the page is drawn at before it is scaled down to `width` by `height`. Default 2; 1 draws with no supersampling.",
	"targets.cards.size.width": "Width in pixels.",
	"targets.cards.theme": "Which colours the layout gets: `dark` (the default) or `light`.",
	"targets.composeMark": "The mark as a Jetpack Compose `ImageVector` (Kotlin), one `Color` parameter per colour role of the mark.",
	"targets.composeMark.functionName": "The Kotlin function's name, which is also the vector's name, such as `brandMark`.",
	"targets.composeMark.file": "The `.kt` file to write, relative to the folder of this file.",
	"targets.composeMark.package": "The Kotlin package of the file, such as `com.example.ui`.",
	"targets.favicons": "The web favicons: `favicon.svg`, `favicon.ico`, the PNG sizes and `apple-touch-icon.png`.",
	"targets.favicons.dir": "The folder to write them to, relative to this folder, such as `public`.",
	"targets.flutterIcons":
		"The Flutter launcher icons and native splash. Needs `flutter_launcher_icons` and `flutter_native_splash` in the app's `pubspec.yaml`. Colours come from the brand, never from this file.",
	"targets.flutterIcons.androidAdaptiveInset":
		"How far the Android adaptive icon's foreground is inset, in percent (16 by default).",
	"targets.flutterIcons.brandingImages": "Ready-made splash wordmark PNGs. Without them, `wordmark` is drawn into `dir`.",
	"targets.flutterIcons.brandingImages.dark": "The wordmark PNG for the dark splash, relative to the app.",
	"targets.flutterIcons.brandingImages.light": "The wordmark PNG for the light splash, relative to the app.",
	"targets.flutterIcons.desktopTile":
		"Web, Windows and macOS draw the icon as given. When true (and one of them is on) a rounded tile `desktop.png` is made for them.",
	"targets.flutterIcons.dir": "Where the icon and splash PNGs go, relative to the app (`assets/icon` by default).",
	"targets.flutterIcons.platforms": "Which platforms get icons and a splash. All are off until set.",
	"targets.flutterIcons.platforms.android": "Android launcher icon (adaptive and monochrome) and splash.",
	"targets.flutterIcons.platforms.ios": "iOS icon (light, dark and tinted) and splash.",
	"targets.flutterIcons.platforms.macos": "macOS icon.",
	"targets.flutterIcons.platforms.web": "Web icons and splash.",
	"targets.flutterIcons.platforms.windows": "Windows icon.",
	"targets.flutterIcons.splash": "Native splash options.",
	"targets.flutterIcons.splash.brandingBottomPadding": "Space below the splash wordmark, in logical pixels (24 by default).",
	"targets.flutterIcons.splash.fullscreen": "Hide the status bar during the splash (false by default).",
	"targets.flutterIcons.tinted":
		"The one colour of the monochrome icon (Android themed icons, iOS tinted), as `#rrggbb` (`#999898` by default).",
	"targets.flutterIcons.wordmark":
		"An SVG drawn under the splash mark, relative to the app, such as `../../docs/brand/wordmark.svg`.",
	"targets.flutterMark":
		"The mark as a Flutter widget (Dart `CustomPaint`), one `Color` parameter per colour role, so the app needs no SVG package.",
	"targets.flutterMark.className": "The widget's class name, such as `BrandMark`.",
	"targets.flutterMark.file": "The `.g.dart` file to write, relative to the folder of this file.",
	"targets.react": "The React components `LogoMark` and `LogoLockup`, for a design system.",
	"targets.react.file": FILE,
	"targets.shareCard":
		"A 1200x630 share card PNG: the lockup, an eyebrow, a headline and a footer on the dark ground. It is a `text` card; use `cards` for another size, theme or layout.",
	"targets.shareCard.address": "The address shown in the footer, such as the site's host name.",
	"targets.shareCard.eyebrow": "The small line above the headline.",
	"targets.shareCard.facts": "The line of facts in the footer.",
	"targets.shareCard.headline": "The main text of the card.",
	"targets.shareCard.file": FILE,
	"targets.storybook":
		"Storybook's static folder: the lockup for the sidebar, the favicon and the manager page head (font faces, description and link-preview tags).",
	"targets.storybook.description": "A sentence for search results and link previews.",
	"targets.storybook.dir": "The `.storybook` folder, relative to this folder.",
	"targets.storybook.image": "The absolute URL of a share image, 1200 x 630.",
	"targets.storybook.url": "The absolute public address of the Storybook, with a trailing slash.",
};

const brandAssetsConfig: Record<string, string> = {
	$schema: SCHEMA,
	app: "App details. Every key defaults to the brand's own, so this block can be left out.",
	"app.brandName": "The name drawn on cards and the website. Defaults to the brand's name.",
	"app.icon": "The app icon PNGs that `pnpm brand` makes. They are read here, never made.",
	"app.icon.dark": "The dark icon, relative to the app (`assets/icon/dark.png` by default).",
	"app.icon.light": "The light icon, relative to the app (`assets/icon/light.png` by default).",
	appleHeader: "The App Store product page header (21:9 and 16:9) and search image: one screen per device kind, side by side.",
	"appleHeader.screens":
		'Which screen to show per device, as `{ "iphone": "<screen>", "ipad": "<screen>", "macos": "<screen>" }`. Any subset; each device must be in `capture.devices`.',
	"appleHeader.title": "The title centred over the devices. Keep it short: Apple crops the header per device.",
	brand: "Colours and font for the images. Every key defaults to the brand's own, so most apps leave this out.",
	"brand.colors": "Colour tokens (names from `tokens.json`) the cards use.",
	"brand.colors.accent": "Token of the accent colour that marks the key word of a headline. Defaults to the brand's accent.",
	"brand.colors.background": "Token of the card ground (`background` by default).",
	"brand.colors.body": "Token of the body text (`textSecondary` by default).",
	"brand.colors.surface": "Token of raised surfaces (`surface` by default).",
	"brand.colors.text": "Token of headline text (`text` by default).",
	"brand.font": "Font token for the cards. Defaults to the brand's font.",
	"brand.tokens":
		"A tokens.json for this app only, relative to the project root. Leave it out to use the project's (`tokens.file` in `docs/brand/brand.identity.json`).",
	capture: "How the app's screens are captured by `flutter drive`.",
	"capture.dartDefines":
		'Extra `--dart-define` values for the capture run, such as `{ "DEMO": "true" }`. Demo data is app code behind a flag, never in the tool.',
	"capture.devices":
		"Which devices to capture: `iphone`, `ipad`, `duo`, `duo-closed`, `macos`. `iphone` is required. Each store slot needs its device here.",
	"capture.screens": "The screens to capture, in order. Each is captured in light and dark.",
	"capture.screens.action":
		"Legacy block only: the name of an entry in `captureActions` (`integration_test/capture_app.dart`) to run once the route is open. In capture.yaml a screen names its steps with `do`.",
	"capture.screens.name": "The screen's name. It becomes the file name, and cards, shots and graphics refer to it.",
	"capture.screens.route": "The route to open, starting with `/`.",
	"capture.screens.waitMs": "Milliseconds to wait before the screenshot, when the screen needs time to settle.",
	featureGraphic: "The Play Store feature graphic (1024x500): the lockup and a title beside one or two screens.",
	"featureGraphic.screens": "One or two screen names from `capture.screens`.",
	"featureGraphic.title": "The title. `\\n` breaks a line and `*word*` takes the accent colour.",
	store: "The App Store and Play screenshot cards.",
	"store.cards": "The cards, rendered in order. They alternate a dark and a light ground by position.",
	"store.cards.body": "The line under the title. `bodyTablet` and `bodyDesktop` replace it on those slots.",
	"store.cards.bodyDesktop": "The body on the `macos` slot, where the phone wording would overclaim.",
	"store.cards.bodyTablet": "The body on the `ipad` and `android-tablet` slots.",
	"store.cards.callout": "A crop of the capture shown in front of the phone. All values are fractions from 0 to 1.",
	"store.cards.callout.left": "Left edge of the crop on the canvas.",
	"store.cards.callout.rect": "The crop of the capture as `[x, y, width, height]`.",
	"store.cards.callout.top": "Top edge of the crop on the canvas.",
	"store.cards.callout.width": "Width of the crop on the canvas.",
	"store.cards.screen": "The screen to show, a name from `capture.screens`.",
	"store.cards.closed": "`ios-fold` only: also show the closed (outer display) phone beside the open one.",
	"store.cards.cover": "The cover card: the brand lockup and two devices.",
	"store.cards.name": "A lowercase name with digits and dashes. It becomes part of the file name and must be unique.",
	"store.cards.pair": "Show both themes of the screen side by side.",
	"store.cards.skip": "Store slots this card is left out of.",
	"store.cards.title": "The headline. `\\n` breaks a line and `*word*` takes the accent colour.",
	"store.cards.position": "Where the device sits: `left`, `center` or `right`.",
	"store.slots":
		"The store slots to render: `ios`, `ios-6.3`, `ios-fold`, `android`, `ipad`, `android-tablet`, `macos` (`ios` and `android` by default).",
	website: "Images for the app's website.",
	"website.publicDir":
		"The web app's public folder, relative to the app. Favicons, the share card and the shots are written there.",
	"website.shareCard": "A 1200x630 share card (`og-default.png`).",
	"website.shareCard.title": "The card's title.",
	"website.shots": "Screenshots for the website, written as `shots/<device>-<screen>-<light|dark>.webp`.",
	"website.shots.screen": "The screen to show, a name from `capture.screens`.",
	"website.shots.device": "The device frame to draw it in (`iphone` by default). It must be in `capture.devices`.",
	"website.shots.width": "The image's width in pixels.",
	youtube: "The YouTube channel images. The profile picture and watermark need no config.",
	"youtube.banner": "The channel banner (2048x1152). Only the centre 1235x338 px shows on phones.",
	"youtube.banner.screens": "One or two iPhone screens from `capture.screens`, kept at the edges.",
	"youtube.banner.title": "The title, placed in the centre area.",
};

export const SCHEMA_DOCS: Record<SchemaName, Record<string, string>> = {
	"brand-identity": brandConfig,
	"brand-targets": brandTargets,
	"brand-assets-config": brandAssetsConfig,
};
