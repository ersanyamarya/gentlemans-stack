/**
 * `@gentlemans-stack/brand-assets/kit`: the pieces `brand-assets` draws its images with, for image generators in other
 * projects. Load the brand once with {@link loadBrand}, then either list cards and let {@link renderCards} draw and write
 * them, or render your own HTML with {@link withRenderer}.
 *
 * Every path is explicit. The kit never assumes the `apps/<app>/` or `docs/brand/` layout the CLI uses.
 *
 * ## What is public (semver)
 *
 * Public, and changed only in a major release: the exports of this module and their types; the fields of
 * {@link LayoutInput}; the CSS custom properties {@link renderCards} injects (names and meanings, listed on
 * {@link renderCards}); the {@link Card} fields and their defaults, which are also the fields of a `cards` entry in
 * `brand.targets.json`; the built-in layout names `text` and `phones` and the `data` fields they accept; the rule that a
 * layout module's default export is the layout.
 *
 * Breaking (major): removing or renaming any of those, changing a default, or making a value that was valid invalid.
 * Not breaking (minor): a new optional field, a new export, a new CSS custom property, a new built-in layout. Not breaking
 * (patch or minor): the look of a built-in layout, error message text.
 *
 * Not public: every other file in the package (`lib/*` is internal, and the `exports` map makes deep imports fail with
 * `ERR_PACKAGE_PATH_NOT_EXPORTED`), and the HTML a built-in layout returns.
 */

import type { PngOptions } from "sharp";
import { recolor } from "./brand/mark.ts";
import { readBrand } from "./kit/brand.ts";
import { withRenderer as render } from "./render.ts";

/** A card's colour scheme. Same values as the `theme` of a `banner` target. */
export type Theme = "dark" | "light";

/**
 * The colours the brand's identity names, for one theme. They come from `brand.identity.json` (token names) and
 * `tokens.json` (values).
 */
export type BrandRoles = {
	/** The identity's `colors.accent` token: the name's accented word, the mark's red placeholder, eyebrows. */
	readonly accent: string;
	/** The `background` token: the ground the mark sits on. */
	readonly background: string;
	/** The identity's `colors.text` token: the name's other words and the mark's black placeholder. */
	readonly ink: string;
	/** The identity's `colors.secondary` token, when it names one: the mark's blue placeholder. */
	readonly secondary?: string;
	/** The identity's `colors.tertiary` token, when it names one: the mark's green placeholder. */
	readonly tertiary?: string;
};

/** A font from `tokens.json`. */
export type BrandFont = {
	/** The CSS family name, such as `Inter`. Its `@font-face` rules are in {@link Brand.fontFaces}. */
	readonly family: string;
};

/** The brand drawn in one theme. */
export type BrandTheme = {
	/** Every colour token of this theme in `tokens.json`, by token name, such as `{ border: "#…", textSecondary: "#…" }`. */
	readonly colors: Readonly<Record<string, string>>;
	/** The lockup (mark and name) as an inline `<svg>` with explicit fills in {@link BrandRoles}, no fixed size. */
	readonly lockup: string;
	/** The mark as an inline `<svg>`, recoloured with {@link BrandRoles}, no fixed size: CSS sizes it. */
	readonly mark: string;
	readonly roles: BrandRoles;
};

/** What {@link loadBrand} returns: the whole brand, both themes. */
export type Brand = {
	/** The identity's font token name, such as `sans`: the font the name is drawn in. A key of {@link Brand.fonts}. */
	readonly font: string;
	/** `@font-face` rules for every weight of every font token, the files inlined as base64, so a render needs no network. */
	readonly fontFaces: string;
	/** Every font token in `tokens.json`, by token name. */
	readonly fonts: Readonly<Record<string, BrandFont>>;
	/** The mark's SVG source as drawn, with its placeholder fills. Recolour it with {@link recolorMark}. */
	readonly mark: string;
	/** The brand's name from `brand.identity.json`. */
	readonly name: string;
	readonly themes: Readonly<Record<Theme, BrandTheme>>;
};

/** The brand a layout gets: one theme of {@link Brand}, flattened, plus the theme-independent fields it needs. */
export type LayoutBrand = BrandTheme & Pick<Brand, "font" | "fonts" | "name">;

/** A card's size in CSS pixels, as the layout lays it out. */
export type CardSize = {
	readonly height: number;
	/**
	 * The device pixel ratio Chromium renders at. When it is not 1 the screenshot is resized back to `width` x `height` with
	 * lanczos3, which smooths edges. The written PNG is always `width` x `height`.
	 */
	readonly scale: number;
	readonly width: number;
};

/** What a layout is called with. */
export type LayoutInput = {
	/** The brand in the card's theme. */
	readonly brand: LayoutBrand;
	/** The card's `data`, as written in the card. A layout validates it and throws a clear error when it is wrong. */
	readonly data: unknown;
	/** Absolute folder that relative paths in `data` resolve against: the `brand.targets.json` folder, or `dir` of {@link renderCards}. */
	readonly dir: string;
	readonly size: CardSize;
	readonly theme: Theme;
};

/**
 * A layout draws one card as an HTML document. It returns the HTML (or a promise of it, so it can read and inline files);
 * React users return `renderToStaticMarkup(...)`. A layout module (`layout: { module }`) has the layout as its default
 * export, in a `.mjs`, `.js` or erasable-syntax `.ts` file.
 *
 * Fonts and brand colours need no code: {@link renderCards} injects them as CSS (see there). Images must be inlined (data
 * URIs) or absolute `file://` URLs.
 */
export type Layout = (input: LayoutInput) => string | Promise<string>;

/** The built-in layouts. `text`: lockup, eyebrow, headline and footer. `phones`: lockup and title left, two phone captures right. */
export type BuiltInLayout = "phones" | "text";

/**
 * How a card's PNG is encoded: the options object of sharp's `png()`, passed through unchanged.
 *
 * Beware: in sharp, `effort`, `quality` and `colours` switch on `palette` (at most 256 colours, lossy). Without them the
 * PNG keeps every pixel. Examples: `{ compressionLevel: 9 }` (every pixel kept), `{ effort: 8, palette: true, quality: 90 }`
 * (about 4x smaller for flat type).
 */
export type PngEncoding = PngOptions;

/**
 * One card: a layout, its data and where the PNG goes. In `brand.targets.json` it is an entry of `targets.cards`, with
 * paths relative to that file's folder; `layout` cannot be a function there.
 */
export type Card = {
	/** What the layout draws. Default `{}`. Each layout documents and validates its own fields. */
	readonly data?: unknown;
	/** The PNG to write, relative to `dir` (or absolute). Required. Two cards in one call cannot share a file. */
	readonly file: string;
	/** A built-in layout, a module whose default export is a {@link Layout} (path relative to `dir`), or a layout function. Required. */
	readonly layout: BuiltInLayout | { readonly module: string } | Layout;
	/** PNG encoding, sharp's `png()` options. Default `{ compressionLevel: 9 }` (every pixel kept). */
	readonly png?: PngEncoding;
	/** Milliseconds to wait after the fonts are ready, for CSS animations or late images. Default 0. */
	readonly settleMs?: number;
	/** Default `{ height: 630, scale: 2, width: 1200 }` (Open Graph). `scale` defaults to 2 when a size is given without it. */
	readonly size?: Readonly<Pick<CardSize, "height" | "width"> & Partial<Pick<CardSize, "scale">>>;
	/** Default `"dark"`. */
	readonly theme?: Theme;
};

/** Screenshots one HTML document at the size {@link withRenderer} was given, as an unresized PNG. */
export type Renderer = (html: string) => Promise<Buffer>;

/** The colours to paint a mark with. `secondary` and `tertiary` are only applied when given. */
export type MarkColors = {
	readonly accent: string;
	readonly ink: string;
	readonly secondary?: string;
	readonly tertiary?: string;
};

const notImplemented = (name: string): never => {
	throw new Error(`${name} is not implemented yet.`);
};

/**
 * Reads the brand from its identity file and design tokens. The `tokens` key of the identity file is not read: pass the
 * paths here. The mark (`mark` in the identity file) resolves against the identity file's folder.
 *
 * @param args.fontsDir Absolute folder holding the font files `tokens.json` names.
 * @param args.identityFile Absolute path of `brand.identity.json`.
 * @param args.tokensFile Absolute path of `tokens.json`.
 * @returns The brand in both themes, with the lockup drawn and every font inlined.
 * @throws When a file is missing or does not match its schema, when the identity names a colour or font token that
 *   `tokens.json` lacks (the message lists the known ones), when the mark uses the secondary or tertiary placeholder the
 *   identity does not name, or when the mark is not a square.
 * @example
 * const brand = loadBrand({
 * 	fontsDir: path.resolve("ui-libs/design-tokens/fonts"),
 * 	identityFile: path.resolve("docs/brand/brand.identity.json"),
 * 	tokensFile: path.resolve("ui-libs/design-tokens/src/tokens.json"),
 * });
 */
export const loadBrand = (args: { readonly fontsDir: string; readonly identityFile: string; readonly tokensFile: string }): Brand =>
	readBrand(args);

/**
 * Starts one headless Chromium, runs `work` with a {@link Renderer} for pages of the given size, and closes the browser
 * when `work` settles. Each render loads the HTML, waits for `document.fonts.ready`, then `settleMs`, then screenshots.
 * The PNG is `width * scale` x `height * scale` pixels; resizing and encoding are the caller's.
 *
 * @param options.height Viewport height in CSS pixels.
 * @param options.scale Device pixel ratio.
 * @param options.settleMs Milliseconds to wait after the fonts are ready. Default 0.
 * @param options.width Viewport width in CSS pixels.
 * @param work Gets the renderer; its result is returned.
 * @throws When Chromium is not installed (run `playwright-core install chromium`), or whatever `work` throws.
 * @example
 * const png = await withRenderer({ height: 396, scale: 2, settleMs: 600, width: 1584 }, (render) => render(html));
 */
export const withRenderer = <T>(
	options: { readonly height: number; readonly scale: number; readonly settleMs?: number; readonly width: number },
	work: (render: Renderer) => Promise<T>
): Promise<T> => render(options, work);

/**
 * The mark with its placeholder fills replaced (black by `ink`, red by `accent`, blue by `secondary`, green by
 * `tertiary`) and its `width` and `height` attributes dropped, so CSS sizes it.
 *
 * @param args.colors CSS colours. A placeholder whose colour is not given keeps its placeholder fill.
 * @param args.mark The mark's SVG source, such as {@link Brand.mark}.
 * @returns The recoloured SVG source.
 * @example
 * const svg = recolorMark({ colors: { accent: brand.themes.dark.colors.developer, ink: brand.themes.dark.colors.leader }, mark: brand.mark });
 */
export const recolorMark = (args: { readonly colors: MarkColors; readonly mark: string }): string =>
	recolor(args.mark, args.colors);

/**
 * Draws each card with its layout and writes it as a PNG, creating folders. One Chromium serves the whole call.
 *
 * Before rendering, a `<style>` is inserted into the layout's HTML, right after the opening `<head>` tag (else after the
 * `<!doctype>`, else at the start), so the layout's own styles come after it and win. It holds {@link Brand.fontFaces}
 * and these custom properties on `:root`, for the card's theme:
 *
 * - `--brand-accent`, `--brand-background`, `--brand-ink`: {@link BrandRoles}.
 * - `--brand-secondary`, `--brand-tertiary`: {@link BrandRoles}, only when the identity names them.
 * - `--brand-color-<token>`: every colour token of the theme, the name in kebab case (`textSecondary` is
 *   `--brand-color-text-secondary`).
 * - `--brand-font`: the identity font's family with fallbacks, for `font-family`.
 * - `--brand-font-<token>`: the same for every font token, in kebab case (`--brand-font-mono`).
 *
 * @param args.brand From {@link loadBrand}.
 * @param args.cards The cards, drawn in order. Defaults are on {@link Card}.
 * @param args.dir Absolute folder that `file`, `layout.module` and the layouts' own paths resolve against.
 * @returns The absolute paths written, in card order.
 * @throws When a card is invalid or two share a `file` (naming the card), when a layout module cannot be loaded or its
 *   default export is not a function (naming the card, the file and Node's error code), or when a layout throws (its
 *   error, prefixed with the card's `file`).
 * @example
 * await renderCards({
 * 	brand,
 * 	cards: [{ data: { headline: "Hello" }, file: "public/og.png", layout: "text" }],
 * 	dir: process.cwd(),
 * });
 */
export const renderCards = (args: {
	readonly brand: Brand;
	readonly cards: readonly Card[];
	readonly dir: string;
}): Promise<readonly string[]> => notImplemented(`renderCards(${args.cards.length} cards in ${args.dir})`);
