/**
 * The Flutter launcher icons and native splash of one app: the schema of the `flutter` target in its `brand.targets.json` and the two YAML files
 * (`flutter_launcher_icons.yaml`, `flutter_native_splash.yaml`) that the Dart packages of those names read. The config holds only
 * Flutter choices. Every colour comes from the brand's identity (docs/brand/brand.identity.json and tokens.json), never from hex
 * written here, so a token change reaches the icons on the next `pnpm brand`.
 */
import { z } from "zod";
import { generatedHeader } from "./generated.ts";
import type { IdentityColors } from "./identity.ts";

const hex = z.string().regex(/^#[0-9a-f]{6}$/iu, "must be a #rrggbb colour");
const path = z.string().min(1);
const platform = z.boolean().default(false);

export const flutterIconsOptions = z.strictObject({
	/** The inset of the Android adaptive icon's foreground, in percent. */
	androidAdaptiveInset: z.number().int().min(0).max(50).default(16),
	/** Ready-made splash wordmark PNGs. Without them, `wordmark` is drawn into the output folder. */
	brandingImages: z.strictObject({ dark: path, light: path }).optional(),
	/** Web, Windows and macOS draw the icon as given, so give them a rounded tile (`desktop.png`) instead. */
	desktopTile: z.boolean().default(false),
	/** Where the icon and splash PNGs go, relative to the app. */
	dir: path.default("assets/icon"),
	platforms: z.strictObject({ android: platform, ios: platform, macos: platform, web: platform, windows: platform }).prefault({}),
	splash: z
		.strictObject({
			brandingBottomPadding: z.number().int().min(0).default(24),
			fullscreen: z.boolean().default(false),
		})
		.prefault({}),
	/** The single colour of the monochrome (Android themed, iOS tinted) icon. */
	tinted: hex.default("#999898"),
	/** An SVG drawn under the splash mark, relative to the app. It uses the mark's placeholder fills. */
	wordmark: path.optional(),
});
export type FlutterIconsOptions = z.infer<typeof flutterIconsOptions>;

export type FlutterIconsYamlInput = {
	readonly dark: IdentityColors;
	readonly light: IdentityColors;
	readonly options: FlutterIconsOptions;
};

const HEADER = generatedHeader("flutter.yaml");

const DESKTOP_PLATFORMS = ["web", "windows", "macos"] as const;

/** The splash wordmark is drawn from `wordmark` or taken from `brandingImages`. */
const hasBranding = (options: FlutterIconsOptions): boolean => Boolean(options.wordmark ?? options.brandingImages);

/** Whether the desktop tile is made and used: it is asked for and a desktop platform is on. */
export const usesDesktopTile = (options: FlutterIconsOptions): boolean =>
	options.desktopTile && DESKTOP_PLATFORMS.some((name) => options.platforms[name]);

const assetPath = (options: FlutterIconsOptions, file: string): string => `${options.dir}/${file}`;

export const launcherIconsYaml = ({ light, options }: FlutterIconsYamlInput): string => {
	const { platforms } = options;
	const icon = (file: string): string => assetPath(options, file);
	const desktopImage = usesDesktopTile(options) ? [`    image_path: "${icon("desktop.png")}"`] : [];
	const lines = [`${HEADER}flutter_launcher_icons:`, `  image_path: "${icon("light.png")}"`, ""];
	lines.push(`  android: ${platforms.android}`);
	if (platforms.android) {
		lines.push(
			`  adaptive_icon_background: "${light.background}"`,
			`  adaptive_icon_foreground: "${icon("light.png")}"`,
			`  adaptive_icon_foreground_inset: ${options.androidAdaptiveInset}`,
			`  adaptive_icon_monochrome: "${icon("tinted.png")}"`
		);
	}
	lines.push("", `  ios: ${platforms.ios}`);
	if (platforms.ios) {
		lines.push(
			"  remove_alpha_ios: true",
			`  background_color_ios: "${light.background}"`,
			`  image_path_ios_dark_transparent: "${icon("dark.png")}"`,
			`  image_path_ios_tinted_grayscale: "${icon("tinted.png")}"`,
			"  desaturate_tinted_to_grayscale_ios: true"
		);
	}
	if (platforms.web) {
		lines.push(
			"",
			"  web:",
			"    generate: true",
			...desktopImage,
			`    background_color: "${light.background}"`,
			`    theme_color: "${light.ink}"`
		);
	}
	for (const name of ["windows", "macos"] as const) {
		if (platforms[name]) {
			lines.push("", `  ${name}:`, "    generate: true", ...desktopImage);
		}
	}
	return `${lines.join("\n")}\n`;
};

export const nativeSplashYaml = ({ dark, light, options }: FlutterIconsYamlInput): string => {
	const { platforms, splash } = options;
	const icon = (file: string): string => assetPath(options, file);
	const branded = hasBranding(options);
	const images = options.brandingImages ?? { dark: icon("branding_dark.png"), light: icon("branding_light.png") };
	const branding = (indent: string): string[] =>
		branded ? [`${indent}branding: "${images.light}"`, `${indent}branding_dark: "${images.dark}"`] : [];
	const lines = [
		`${HEADER}flutter_native_splash:`,
		`  color: "${light.background}"`,
		`  color_dark: "${dark.background}"`,
		`  image: "${icon("light.png")}"`,
		`  image_dark: "${icon("dark.png")}"`,
		`  image_ios: "${icon("ios_splash_light.png")}"`,
		`  image_dark_ios: "${icon("ios_splash_dark.png")}"`,
		...branding("  "),
		...(branded ? [`  branding_bottom_padding: ${splash.brandingBottomPadding}`] : []),
		`  fullscreen: ${splash.fullscreen}`,
		`  android: ${platforms.android}`,
		`  ios: ${platforms.ios}`,
		`  web: ${platforms.web}`,
	];
	if (platforms.android) {
		lines.push(
			"  android_12:",
			`    color: "${light.background}"`,
			`    color_dark: "${dark.background}"`,
			`    image: "${icon("android12_light.png")}"`,
			`    image_dark: "${icon("android12_dark.png")}"`,
			...branding("    ")
		);
	}
	return `${lines.join("\n")}\n`;
};
