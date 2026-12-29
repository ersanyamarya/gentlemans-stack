#!/usr/bin/env node
// Generates web CSS variables (for every ui-libs/* design system importing ./tokens.css), Flutter Dart constants (one file per apps/*/pubspec.yaml app), the email-templates color constants and a swatch doc from src/tokens.json.
// Usage: node generate.mjs [--check]   (--check exits 1 if generated files are stale)
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { compress } from "wawoff2";
import { isHelpRequested, printHelp } from "../../../scripts/lib/help.mjs";
import { findProjectRoot } from "../../../scripts/lib/project.mjs";

if (isHelpRequested(process.argv.slice(2))) {
	printHelp({
		description:
			"Generate the web CSS variables, Flutter constants and fonts, email colors and a swatch page from ui-libs/design-tokens/src/tokens.json.",
		options: [
			{ description: "Show this help message.", flag: "--help, -h" },
			{ description: "Write nothing; exit 1 when a generated file is stale.", flag: "--check" },
		],
		usage: "node ui-libs/design-tokens/scripts/generate.mjs [--check]",
	});
	process.exit(0);
}

// Run as `stack-scripts design-tokens`, the file is inside the installed package, so the project is where it was started.
const root = process.env.STACK_SCRIPTS_COMMAND ? findProjectRoot() : resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const tokens = JSON.parse(readFileSync(resolve(root, "ui-libs/design-tokens/src/tokens.json"), "utf8"));
const check = process.argv.includes("--check");
const banner = "GENERATED from ui-libs/design-tokens/src/tokens.json. Do not edit; run `pnpm nx run design-tokens:generate`.";

// ---- CSS ----------------------------------------------------------------
// Semantic token -> shadcn custom properties. A project's own colors keep their token names and never replace these.
const cssVars = (c) => ({
	...extraVars(c),
	"--accent": c.surface,
	"--accent-foreground": c.text,
	"--background": c.background,
	"--border": c.border,
	"--card": c.raised,
	"--card-foreground": c.text,
	...statusVars(c),
	"--foreground": c.text,
	"--input": c.input,
	"--muted": c.surface,
	"--muted-foreground": c.textSecondary,
	"--popover": c.raised,
	"--popover-foreground": c.text,
	"--primary": c.accent,
	"--primary-foreground": c.onAccent,
	"--ring": c.ring,
	"--secondary": c.surfaceHigh ?? c.surface,
	"--secondary-foreground": c.text,
});
// A status is any color that has a `<name>Container` sibling. danger keeps shadcn's `destructive` names; the rest are new variables.
const colorKeys = Object.keys(tokens.color.light);
const onPrefix = /^on[A-Z]/u;
const cap = (word) => word[0].toUpperCase() + word.slice(1);
const statuses = colorKeys.filter((k) => !onPrefix.test(k) && colorKeys.includes(`${k}Container`));
const cssName = (status) => (status === "danger" ? "destructive" : status);
const statusVars = (c) =>
	Object.fromEntries(
		statuses.flatMap((s) => [
			[`--${cssName(s)}`, c[s]],
			[`--${cssName(s)}-foreground`, c[`on${cap(s)}`]],
			[`--${cssName(s)}-container`, c[`${s}Container`]],
			[`--${cssName(s)}-container-foreground`, c[`on${cap(s)}Container`]],
		])
	);
// Every color the mapping above does not read is the project's own: `glassRim` becomes `--glass-rim`, and `onKit` becomes
// `--kit-foreground` when there is a `kit` color.
const SHADCN_SOURCES = new Set([
	"accent",
	"background",
	"border",
	"input",
	"onAccent",
	"raised",
	"ring",
	"surface",
	"surfaceHigh",
	"text",
	"textSecondary",
	...statuses.flatMap((s) => [s, `on${cap(s)}`, `${s}Container`, `on${cap(s)}Container`]),
]);
const kebab = (name) => name.replace(/[A-Z]/gu, (letter) => `-${letter.toLowerCase()}`);
const extraName = (key) => {
	const base = onPrefix.test(key) ? `${key[2].toLowerCase()}${key.slice(3)}` : key;
	return base !== key && colorKeys.includes(base) ? `${kebab(base)}-foreground` : kebab(key);
};
const extraKeys = colorKeys.filter((key) => !SHADCN_SOURCES.has(key));
const extraVars = (c) => Object.fromEntries(extraKeys.map((key) => [`--${extraName(key)}`, c[key]]));
const block = (selector, vars) =>
	`${selector} {\n${Object.entries(vars)
		.map(([k, v]) => `\t${k}: ${v};`)
		.join("\n")}\n}\n`;

const TTF = /\.ttf$/u;
const toWoff2 = (file) => file.replace(TTF, ".woff2");
const fonts = Object.values(tokens.font);
// A flutterOnly face gets no CSS and no WOFF2: browsers have their own.
const webFonts = fonts.filter((font) => !font.flutterOnly);
const fontFaces = webFonts
	.flatMap((font) => font.files.map((f) => ({ ...f, family: font.family })))
	.map(
		(f) =>
			`@font-face {\n\tfont-display: swap;\n\tfont-family: "${f.family}";\n\tfont-style: ${f.style ?? "normal"};\n\tfont-weight: ${f.weight};\n\tsrc: url("../../../design-tokens/fonts/${toWoff2(f.file)}") format("woff2");\n}\n`
	)
	.join("\n");
const { durationMs, easing } = tokens.motion;
// `control` is shadcn's base radius; every other radius keeps its name.
const radii = Object.entries(tokens.radius).sort(([a], [b]) => Number(b === "control") - Number(a === "control"));
let css = `/* ${banner} */\n\n${fontFaces}\n`;
css += block(":root", {
	...cssVars(tokens.color.light),
	"--duration-standard": `${durationMs}ms`,
	"--ease-standard": `cubic-bezier(${easing.join(", ")})`,
	...Object.fromEntries(
		Object.entries(tokens.font).flatMap(([key, font]) => (font.webStack ? [[`--font-${key}`, font.webStack]] : []))
	),
	"--border-width": `${tokens.border.width}px`,
	...(tokens.glass ? { "--glass-blur": `${tokens.glass.blur}px` } : {}),
	...Object.fromEntries(radii.map(([key, value]) => [key === "control" ? "--radius" : `--radius-${kebab(key)}`, `${value}px`])),
	"color-scheme": "light",
});
css += `\n${block(".dark", { ...cssVars(tokens.color.dark), "color-scheme": "dark" })}`;
// Tailwind utilities for the status colors (bg-success, text-success-container-foreground, ...). shadcn's own names are mapped in globals.css.
const themeNames = [
	...extraKeys.map(extraName),
	...statuses.flatMap((s) => ["", "-foreground", "-container", "-container-foreground"].map((suffix) => `${cssName(s)}${suffix}`)),
];
css += `\n@theme inline {\n${themeNames.map((name) => `\t--color-${name}: var(--${name});`).join("\n")}\n}\n`;

// ---- Dart ---------------------------------------------------------------
// #RRGGBB -> 0xFFRRGGBB, #RRGGBBAA -> 0xAARRGGBB.
const dartHex = (h) => {
	const hex = h.slice(1).toUpperCase();
	return `Color(0x${hex.length === 8 ? hex.slice(6) + hex.slice(0, 6) : `FF${hex}`})`;
};
const palette = (name, c) =>
	`  static const ${name} = AppPalette(\n${Object.entries(c)
		.map(([k, v]) => `    ${k}: ${dartHex(v)},`)
		.join("\n")}\n  );\n`;
let dart = `// ${banner}\n// ignore_for_file: public_member_api_docs\nimport 'package:flutter/material.dart';\n\n`;
dart += `/// Semantic colors for one brightness.\nclass AppPalette {\n  const AppPalette({\n${colorKeys
	.map((k) => `    required this.${k},`)
	.join(
		"\n"
	)}\n  });\n\n${colorKeys.map((k) => `  final Color ${k};`).join("\n")}\n\n  /// Every color by token name, for the design tokens screen.\n  Map<String, Color> get entries => {\n${colorKeys
	.map((k) => `    '${k}': ${k},`)
	.join("\n")}\n  };\n}\n\n`;
// Material's ColorScheme has error slots only, so the other statuses ride in a ThemeExtension (`context.status`).
const extraStatuses = statuses.filter((s) => s !== "danger");
const statusFields = extraStatuses.flatMap((s) => [s, `on${cap(s)}`, `${s}Container`, `on${cap(s)}Container`]);
dart += `/// Success, warning and info colors (danger is ColorScheme.error). Read with \`context.status\`.\n@immutable\nclass AppStatusColors extends ThemeExtension<AppStatusColors> {\n  const AppStatusColors({\n${statusFields
	.map((f) => `    required this.${f},`)
	.join("\n")}\n  });\n\n  factory AppStatusColors.fromPalette(AppPalette p) => AppStatusColors(\n${statusFields
	.map((f) => `    ${f}: p.${f},`)
	.join(
		"\n"
	)}\n  );\n\n${statusFields.map((f) => `  final Color ${f};`).join("\n")}\n\n  @override\n  AppStatusColors copyWith({\n${statusFields
	.map((f) => `    Color? ${f},`)
	.join("\n")}\n  }) => AppStatusColors(\n${statusFields
	.map((f) => `    ${f}: ${f} ?? this.${f},`)
	.join(
		"\n"
	)}\n  );\n\n  @override\n  AppStatusColors lerp(ThemeExtension<AppStatusColors>? other, double t) {\n    if (other is! AppStatusColors) return this;\n    return AppStatusColors(\n${statusFields
	.map((f) => `      ${f}: Color.lerp(${f}, other.${f}, t)!,`)
	.join(
		"\n"
	)}\n    );\n  }\n}\n\nextension AppStatusColorsContext on BuildContext {\n  AppStatusColors get status => Theme.of(this).extension<AppStatusColors>()!;\n}\n\n`;
dart += `abstract final class AppTokens {\n${palette("light", tokens.color.light)}\n${palette("dark", tokens.color.dark)}\n`;
// Flat constants too: `AppTokens.light.accent` is not a constant expression, `AppTokens.lightAccent` is.
for (const mode of ["light", "dark"]) {
	dart += `${Object.entries(tokens.color[mode])
		.map(([k, v]) => `  static const Color ${mode}${cap(k)} = ${dartHex(v)};`)
		.join("\n")}\n\n`;
}
// `font.sans` is `fontFamily`; every other font is `<key>FontFamily`. Names match the families in each app's pubspec.
const dartFontConstants = Object.entries(tokens.font).map(
	([key, font]) => `  static const ${key === "sans" ? "fontFamily" : `${key}FontFamily`} = '${font.family.replace(/ /gu, "")}';\n`
);
const dartDouble = (value) => (Number.isInteger(value) ? `${value}.0` : `${value}`);
const dartSizes = [
	...radii.map(([key, value]) => [`${key}Radius`, value]),
	["borderWidth", tokens.border.width],
	...(tokens.glass ? [["glassBlur", tokens.glass.blur]] : []),
].map(([name, value]) => `  static const ${name} = ${dartDouble(value)};\n`);
dart += `${dartFontConstants.join("")}${dartSizes.join("")}  static const motionDuration = Duration(milliseconds: ${durationMs});\n  static const motionCurve = Cubic(${easing.join(", ")});\n}\n`;

// Dart output goes through `dart format` so the committed file is stable under the app's format check.
const formatDart = (source) => {
	const file = resolve(mkdtempSync(resolve(tmpdir(), "app-tokens-")), "app_tokens.g.dart");
	writeFileSync(file, source);
	const result = spawnSync("dart", ["format", file], { encoding: "utf8" });
	if (result.status !== 0) {
		console.error(result.stderr || "dart format failed (is the Flutter/Dart SDK on PATH?)");
		process.exit(1);
	}
	return readFileSync(file, "utf8");
};

// ---- Email --------------------------------------------------------------
// Email clients cannot read CSS variables, so apps/email-templates gets the literal values as TypeScript constants (tab-indented, keys in token order, so Biome leaves the file alone).
const tsColors = (c) =>
	`{\n${Object.entries(c)
		.map(([k, v]) => `\t\t${k}: "${v}",`)
		.join("\n")}\n\t}`;
const emailTs = `// ${banner}
export const emailColors = {
	dark: ${tsColors(tokens.color.dark)},
	light: ${tsColors(tokens.color.light)},
} as const;

/** The web font first; mail clients that cannot load it fall back to Arial. */
export const emailFontFamily = "${tokens.font.sans.family}, Arial, sans-serif";

export const emailRadius = { card: ${tokens.radius.card}, control: ${tokens.radius.control} } as const;
`;

// ---- Apps ---------------------------------------------------------------
const appsDir = resolve(root, "apps");
const flutterApps = (existsSync(appsDir) ? readdirSync(appsDir, { withFileTypes: true }) : [])
	.filter((e) => e.isDirectory() && existsSync(resolve(root, "apps", e.name, "pubspec.yaml")))
	.map((e) => e.name);
// The app with the `/design` route, whatever it is called.
const designApp = (existsSync(appsDir) ? readdirSync(appsDir) : []).find((name) =>
	existsSync(resolve(appsDir, name, "src/routes/design.tsx"))
);
const dartSource = flutterApps.length > 0 ? " each Flutter app consumes `lib/core/theme/app_tokens.g.dart`;" : "";
const liveViews = [
	...(designApp ? [`the \`/design\` route in \`apps/${designApp}\``] : []),
	...(flutterApps.length > 0 ? ["the Design tokens screen in the mobile app"] : []),
].join(" and ");

// ---- Docs ---------------------------------------------------------------
const swatchRows = colorKeys.map((k) => `| \`${k}\` | \`${tokens.color.light[k]}\` | \`${tokens.color.dark[k]}\` |`).join("\n");
const valueRows = [
	...radii.map(([key, value]) => [`radius.${key}`, `${value}px`]),
	["border.width", `${tokens.border.width}px`],
	...(tokens.glass ? [["glass.blur", `${tokens.glass.blur}px`]] : []),
	["motion.durationMs", `${durationMs}ms`],
	["motion.easing", `cubic-bezier(${easing.join(", ")})`],
	...Object.entries(tokens.font).flatMap(([key, font]) => (font.flutterOnly ? [] : [[`font.${key}`, font.family]])),
]
	.map(([name, value]) => `| \`${name}\` | ${value} |`)
	.join("\n");
const doc = `<!-- ${banner} -->
# Design tokens

Source: \`ui-libs/design-tokens/src/tokens.json\`. Web consumes \`tokens.css\`;${dartSource} email templates consume \`apps/email-templates/src/email-tokens.g.ts\`.
${liveViews ? `The live view is ${liveViews}.\n` : ""}
| Token | Light | Dark |
| ----- | ----- | ---- |
${swatchRows}

| Token | Value |
| ----- | ----- |
${valueRows}
`;

// ---- Outputs ------------------------------------------------------------
// Any ui-libs/* package whose globals.css imports ./tokens.css gets its own copy (generated design systems included).
const designSystems = readdirSync(resolve(root, "ui-libs"), { withFileTypes: true })
	.filter((e) => {
		const globals = resolve(root, "ui-libs", e.name, "src/styles/globals.css");
		return e.isDirectory() && existsSync(globals) && readFileSync(globals, "utf8").includes('@import "./tokens.css"');
	})
	.map((e) => e.name);
const outputs = [...designSystems.map((name) => [`ui-libs/${name}/src/styles/tokens.css`, css]), ["docs/design-tokens.md", doc]];
if (existsSync(resolve(root, "apps/email-templates/src"))) {
	outputs.push(["apps/email-templates/src/email-tokens.g.ts", emailTs]);
}
if (flutterApps.length > 0) {
	const formatted = formatDart(dart);
	for (const app of flutterApps) {
		outputs.push([`apps/${app}/lib/core/theme/app_tokens.g.dart`, formatted]);
	}
}

// Flutter can only bundle assets inside its own package, so the shared fonts are copied in.
const fontSourceDir = resolve(root, "ui-libs/design-tokens/fonts");
const fontFiles = [...fonts.flatMap((font) => font.files.map((f) => f.file)), "LICENSES.txt"];
let stale = false;

// The TTF files are the source; browsers get a WOFF2 built from each (Flutter cannot load WOFF2).
for (const file of webFonts.flatMap((font) => font.files.map((f) => f.file))) {
	const woff2 = toWoff2(file);
	const to = resolve(fontSourceDir, woff2);
	// biome-ignore lint/performance/noAwaitInLoops: wawoff2 shares one WASM heap, so parallel calls produce different bytes.
	const content = Buffer.from(await compress(readFileSync(resolve(fontSourceDir, file))));
	if (check) {
		if (!(existsSync(to) && content.equals(readFileSync(to)))) {
			console.error(`stale: ui-libs/design-tokens/fonts/${woff2}`);
			stale = true;
		}
	} else {
		writeFileSync(to, content);
		console.log(`wrote ui-libs/design-tokens/fonts/${woff2}`);
	}
}
for (const app of flutterApps) {
	const fontTargetDir = resolve(root, "apps", app, "assets/fonts");
	for (const file of fontFiles) {
		const from = resolve(fontSourceDir, file);
		const to = resolve(fontTargetDir, file);
		if (check) {
			if (!(existsSync(to) && readFileSync(from).equals(readFileSync(to)))) {
				console.error(`stale: apps/${app}/assets/fonts/${file}`);
				stale = true;
			}
		} else {
			mkdirSync(fontTargetDir, { recursive: true });
			copyFileSync(from, to);
			console.log(`copied apps/${app}/assets/fonts/${file}`);
		}
	}
}
for (const [rel, content] of outputs) {
	const path = resolve(root, rel);
	if (check) {
		if (!existsSync(path) || readFileSync(path, "utf8") !== content) {
			console.error(`stale: ${rel}`);
			stale = true;
		}
	} else {
		mkdirSync(dirname(path), { recursive: true });
		writeFileSync(path, content);
		console.log(`wrote ${rel}`);
	}
}
process.exit(stale ? 1 : 0);
