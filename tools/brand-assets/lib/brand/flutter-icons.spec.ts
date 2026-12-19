import { describe, expect, it } from "vitest";
import { flutterIconsOptions, launcherIconsYaml, nativeSplashYaml, usesDesktopTile } from "./flutter-icons.ts";
import type { IdentityColors } from "./identity.ts";

const light: IdentityColors = { accent: "#0A7A3C", background: "#F3F7F4", ink: "#0B1A12" };
const dark: IdentityColors = { accent: "#62F59D", background: "#020705", ink: "#E3EEE8" };

const phone = flutterIconsOptions.parse({ platforms: { android: true, ios: true }, wordmark: "../../docs/brand/wordmark.svg" });
const everywhere = flutterIconsOptions.parse({
	androidAdaptiveInset: 24,
	brandingImages: { dark: "assets/icon/branding_dark.png", light: "assets/icon/branding_light.png" },
	desktopTile: true,
	platforms: { android: true, ios: true, macos: true, web: true, windows: true },
	splash: { brandingBottomPadding: 32, fullscreen: true },
});

describe("flutterIconsOptions", () => {
	it("fills every default from an empty config", () => {
		expect(flutterIconsOptions.parse({})).toEqual({
			androidAdaptiveInset: 16,
			desktopTile: false,
			dir: "assets/icon",
			platforms: { android: false, ios: false, macos: false, web: false, windows: false },
			splash: { brandingBottomPadding: 24, fullscreen: false },
			tinted: "#999898",
		});
	});

	it("rejects the colour and path fields the config no longer carries", () => {
		for (const key of ["background", "mark", "projectRoot", "recolor", "roles", "themeSource"]) {
			expect(flutterIconsOptions.safeParse({ [key]: "x" }).success, key).toBe(false);
		}
	});

	it("rejects a tinted colour that is not #rrggbb and an unknown platform", () => {
		expect(flutterIconsOptions.safeParse({ tinted: "grey" }).success).toBe(false);
		expect(flutterIconsOptions.safeParse({ platforms: { linux: true } }).success).toBe(false);
	});

	it("makes the desktop tile only when a desktop platform is on", () => {
		expect(usesDesktopTile(everywhere)).toBe(true);
		expect(usesDesktopTile(flutterIconsOptions.parse({ desktopTile: true, platforms: { android: true } }))).toBe(false);
		expect(usesDesktopTile(flutterIconsOptions.parse({ platforms: { web: true } }))).toBe(false);
	});
});

describe("the Flutter YAML files", () => {
	it("writes the phone launcher icons from the brand's light tone", async () => {
		const yaml = launcherIconsYaml({ dark, light, options: phone });
		expect(yaml).toContain('adaptive_icon_background: "#F3F7F4"');
		expect(yaml).not.toContain("web:");
		await expect(yaml).toMatchFileSnapshot("__snapshots__/phone-launcher-icons.yaml");
	});

	it("writes the phone splash with the wordmark drawn into the output folder", async () => {
		const yaml = nativeSplashYaml({ dark, light, options: phone });
		expect(yaml).toContain('branding: "assets/icon/branding_light.png"');
		await expect(yaml).toMatchFileSnapshot("__snapshots__/phone-native-splash.yaml");
	});

	it("points web, Windows and macOS at the desktop tile", async () => {
		const yaml = launcherIconsYaml({ dark, light, options: everywhere });
		expect(yaml.match(/image_path: "assets\/icon\/desktop\.png"/gu)).toHaveLength(3);
		await expect(yaml).toMatchFileSnapshot("__snapshots__/everywhere-launcher-icons.yaml");
	});

	it("uses the ready-made branding images and leaves none out when there is no wordmark", async () => {
		await expect(nativeSplashYaml({ dark, light, options: everywhere })).toMatchFileSnapshot(
			"__snapshots__/everywhere-native-splash.yaml"
		);
		expect(nativeSplashYaml({ dark, light, options: flutterIconsOptions.parse({}) })).not.toContain("branding");
	});
});
