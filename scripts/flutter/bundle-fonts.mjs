/**
 * Replace the `google_fonts` package with fonts bundled in a Flutter app.
 *
 * Three commands: `scan` lists the `GoogleFonts` usages and weights as JSON; `fetch` downloads static TTFs from
 * github.com/google/fonts into `assets/fonts` and prints the pubspec `fonts:` block; `verify` exits 1 while a `google_fonts`
 * reference or a missing font asset remains. Editing the Dart files and the pubspec is left to the caller. Fonts the design tokens
 * declare are copied by `design-tokens:generate`, not by this script.
 *
 * Used by: you, or the `flutter-bundle-google-fonts` skill. It is not an Nx target.
 */
import { spawnSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { isHelpRequested, printHelp } from "../lib/help.mjs";
import { DEFAULT_APP, resolveApp } from "./lib/app.mjs";
import { DRY_RUN, step } from "./lib/devices.mjs";

const HELP = {
	description:
		"Replace the google_fonts package with fonts bundled in a Flutter app. `scan` lists the GoogleFonts usages and weights as JSON, `fetch` downloads static TTFs from github.com/google/fonts into assets/fonts and prints the pubspec fonts: block, `verify` exits 1 while a google_fonts reference or a missing font asset remains. Editing the Dart files and pubspec is left to the caller (see the flutter-bundle-google-fonts skill). Fonts the design tokens declare are copied by `design-tokens:generate`, not by this script.",
	options: [
		{ description: "Show this help message.", flag: "--help, -h" },
		{ description: "scan | fetch | verify.", flag: "<command>" },
		{ description: `Flutter app under apps/ (default: ${DEFAULT_APP}).`, flag: "[app]" },
		{ description: "fetch: family folder name in google/fonts, lowercase (the scan's `dir`).", flag: "--family <dir>" },
		{ description: "fetch: comma-separated weights (default 400).", flag: "--weights 400,700" },
		{ description: "fetch: also download italics.", flag: "--italic" },
		{ description: "fetch: let it pip-install fonttools into a temp venv to cut a variable font.", flag: "--allow-install" },
		{ description: "fetch: print what would be downloaded without downloading.", flag: "--dry-run" },
	],
	usage: "node scripts/flutter/bundle-fonts.mjs <scan|fetch|verify> [app] [--family <dir> --weights 400,700 --italic]",
};

const SKIP = new Set(["build", ".dart_tool", ".git", "node_modules", "Pods", ".gradle", "graft", ".trail", ".idea"]);
const WEIGHTS = {
	bold: 700,
	normal: 400,
	w100: 100,
	w200: 200,
	w300: 300,
	w400: 400,
	w500: 500,
	w600: 600,
	w700: 700,
	w800: 800,
	w900: 900,
};
const NAMES = {
	100: "Thin",
	200: "ExtraLight",
	300: "Light",
	400: "Regular",
	500: "Medium",
	600: "SemiBold",
	700: "Bold",
	800: "ExtraBold",
	900: "Black",
};
const DYNAMIC = new Set(["getFont", "getTextTheme", "asMap", "config", "pendingFonts", "families"]);
const GF_USE = /GoogleFonts\.(?<family>\w+)/gu;
const GF_MENTION = /google_?fonts|GoogleFonts/iu;
const GF_IMPORT = /package:google_fonts\//u;
const SOURCE_FILE = /\.(?:dart|md|yaml|yml)$/u;
const CALL_OPEN = /^\s*\(/u;
const FONT_WEIGHT_ARG = /fontWeight\s*:\s*(?<weight>[^,\n)]+)/u;
const FONT_WEIGHT_NAME = /^FontWeight\.(?<name>\w+)$/u;
const GF_DEP_LINE = /^\s+google_fonts\s*:/u;
const ASSET_DECL = /asset:\s*(?<path>\S+)/gu;
const ASSET_ENTRY = /^\s*-\s*(?<path>\S*google_fonts\S*)\s*$/gmu;
const VARIANT_SPLIT = /[-[]/u;
const LICENSE_FILE = /^(?:OFL|LICENSE|UFL)\.txt$/iu;
const NON_ALNUM = /[^a-z0-9]/gu;
const RAW = "https://github.com/google/fonts/raw/main";
const FLAGS_WITH_VALUE = new Set(["--family", "--weights"]);

const args = process.argv.slice(2);
if (isHelpRequested(args) || args.length === 0) {
	printHelp(HELP);
	process.exit(args.length === 0 ? 1 : 0);
}

const flagValue = (name) => {
	const i = args.indexOf(name);
	return i === -1 ? undefined : args[i + 1];
};
const positionals = args.filter((arg, i) => !(arg.startsWith("-") || FLAGS_WITH_VALUE.has(args[i - 1])));
const [command, appName = DEFAULT_APP] = positionals;
const app = resolveApp(appName);

const walk = (dir, files = []) => {
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		if (SKIP.has(entry.name) || entry.name.startsWith(".")) {
			continue;
		}
		const path = join(dir, entry.name);
		if (entry.isDirectory()) {
			walk(path, files);
		} else if (SOURCE_FILE.test(entry.name)) {
			files.push(path);
		}
	}
	return files;
};

/** Text between the parens that open at `open`, skipping quoted strings. */
const callArgs = (text, open) => {
	let depth = 0;
	let quote = null;
	for (let i = open; i < text.length; i += 1) {
		const c = text[i];
		if (quote) {
			if (c === "\\") {
				i += 1;
			} else if (c === quote) {
				quote = null;
			}
		} else if (c === "'" || c === '"') {
			quote = c;
		} else if (c === "(") {
			depth += 1;
		} else if (c === ")") {
			depth -= 1;
			if (depth === 0) {
				return text.slice(open + 1, i);
			}
		}
	}
	return text.slice(open + 1);
};

const newFamily = (name) => ({
	calls: 0,
	dir: name.toLowerCase(),
	files: new Set(),
	italic: false,
	unresolvedWeights: [],
	weights: new Set(),
});

const addWeight = (entry, callText, where) => {
	const weight = callText.match(FONT_WEIGHT_ARG);
	const known = weight?.[1].trim().match(FONT_WEIGHT_NAME);
	if (!weight) {
		entry.weights.add(400);
	} else if (known && WEIGHTS[known[1]]) {
		entry.weights.add(WEIGHTS[known[1]]);
	} else {
		entry.unresolvedWeights.push(`${where} fontWeight: ${weight[1].trim().slice(0, 40)}`);
	}
};

const recordFamilyUse = ({ dynamic, families, file, line, match, name, paren, text }) => {
	const entry = families[name] ?? newFamily(name);
	families[name] = entry;
	entry.calls += 1;
	entry.files.add(file);
	const callText = paren ? callArgs(text, match.index + match[0].length + paren[0].length - 1) : "";
	addWeight(entry, callText, `${file}:${line}`);
	entry.italic ||= callText.includes("FontStyle.italic");
	if (!paren) {
		dynamic.push({ file, line, symbol: `${name} (tear-off, no call)` });
	}
};

/** Records every GoogleFonts.* use in one Dart file; returns how many there were. */
const scanDartUses = ({ dynamic, families, file, text, textThemes }) => {
	let hits = 0;
	for (const match of text.matchAll(GF_USE)) {
		hits += 1;
		const [, name] = match;
		const line = text.slice(0, match.index).split("\n").length;
		const paren = text.slice(match.index + match[0].length).match(CALL_OPEN);
		if (DYNAMIC.has(name)) {
			dynamic.push({ file, line, symbol: name });
		} else if (name.endsWith("TextTheme")) {
			textThemes.push({ family: name.slice(0, -9), file, line });
		} else {
			recordFamilyUse({ dynamic, families, file, line, match, name, paren, text });
		}
	}
	return hits;
};

const scanPubspec = () => {
	const pubspec = readFileSync(join(app.root, "pubspec.yaml"), "utf8");
	const depLine = pubspec.split("\n").findIndex((l) => GF_DEP_LINE.test(l));
	const declared = [...pubspec.matchAll(ASSET_DECL)].map((m) => m[1]);
	return {
		assetEntries: [...pubspec.matchAll(ASSET_ENTRY)].map((m) => m[1]),
		declared,
		depLine,
		missingAssets: declared.filter((a) => !existsSync(join(app.root, a))),
	};
};

const scan = () => {
	const rel = (path) => relative(app.root, path);
	const families = {};
	const textThemes = [];
	const dynamic = [];
	const mentions = [];
	let importCount = 0;
	let runtimeFetching = false;

	for (const path of walk(app.root)) {
		const file = rel(path);
		const text = readFileSync(path, "utf8");
		const isDart = path.endsWith(".dart");
		runtimeFetching ||= isDart && text.includes("allowRuntimeFetching");
		if (!GF_MENTION.test(text)) {
			continue;
		}
		if (!isDart) {
			if (!path.endsWith("pubspec.yaml")) {
				mentions.push(file);
			}
			continue;
		}
		const imports = GF_IMPORT.test(text);
		importCount += imports ? 1 : 0;
		const hits = scanDartUses({ dynamic, families, file, text, textThemes });
		if (hits === 0 && !imports) {
			mentions.push(file);
		}
	}

	const { assetEntries, declared, depLine, missingAssets } = scanPubspec();
	const remaining =
		importCount +
		Object.keys(families).length +
		textThemes.length +
		dynamic.length +
		(depLine >= 0 ? 1 : 0) +
		mentions.length +
		assetEntries.length;

	return {
		dartFilesImportingPackage: importCount,
		dynamicUsages: dynamic,
		families: Object.fromEntries(
			Object.entries(families).map(([name, f]) => [
				name,
				{ ...f, files: [...f.files], weights: [...f.weights].sort((a, b) => a - b) },
			])
		),
		missingAssets,
		otherFilesMentioning: mentions,
		pubspec: {
			dependencyLine: depLine >= 0 ? depLine + 1 : null,
			fontAssetsDeclared: declared.length,
			googleFontsAssetEntries: assetEntries,
		},
		remainingReferences: remaining,
		root: app.root,
		runtimeFetchingConfigured: runtimeFetching,
		textThemeCalls: textThemes,
	};
};

const getJson = async (url) => {
	const res = await fetch(url, { headers: { "User-Agent": "gentlemans-stack-bundle-fonts" } });
	return res.ok ? res.json() : null;
};

const download = async (url, dest) => {
	const res = await fetch(url, { redirect: "follow" });
	const buf = Buffer.from(await res.arrayBuffer());
	if (!res.ok || buf.length < 1000 || buf.subarray(0, 15).toString().includes("<")) {
		throw new Error(`download failed: ${url}`);
	}
	writeFileSync(dest, buf);
};

const fonttoolsBin = (allowInstall) => {
	if (spawnSync("fonttools", ["--version"]).status === 0) {
		return "fonttools";
	}
	const venv = join(tmpdir(), "flutter-fonts-venv");
	const bin = join(venv, "bin", "fonttools");
	if (!existsSync(bin)) {
		if (!allowInstall) {
			console.error(
				"fonttools is required to cut static weights from a variable font. Ask the user, then re-run with --allow-install."
			);
			process.exit(2);
		}
		if (
			spawnSync("python3", ["-m", "venv", venv]).status !== 0 ||
			spawnSync(join(venv, "bin", "pip"), ["-q", "install", "fonttools"]).status !== 0
		) {
			throw new Error("Could not install fonttools with python3/pip.");
		}
	}
	return bin;
};

const findListing = async (dir) => {
	for (const candidate of ["ofl", "apache", "ufl"]) {
		// biome-ignore lint/performance/noAwaitInLoops: stops at the first license folder that exists
		const listing = await getJson(`https://api.github.com/repos/google/fonts/contents/${candidate}/${dir}`);
		if (Array.isArray(listing)) {
			return { license: candidate, listing };
		}
	}
	throw new Error(
		`No family folder "${dir}" under ofl/, apache/ or ufl/ in google/fonts. Check the name; the font may not be on Google Fonts.`
	);
};

/** Cuts one static weight out of a downloaded variable font. */
const cutWeight = ({ dest, src, variable, weight }) => {
	const bin = fonttoolsBin(args.includes("--allow-install"));
	const cut = (extra) =>
		spawnSync(bin, ["varLib.instancer", ...extra, src, `wght=${weight}`, "-o", dest, "-q"], { encoding: "utf8" });
	const result = cut(["--static"]).status === 0 ? null : cut([]);
	if (result && result.status !== 0) {
		throw new Error(`fonttools failed for ${variable} wght=${weight}: ${result.stderr.slice(0, 300)}`);
	}
};

/** Downloads one weight/style: the static TTF when it exists, else cut from the variable font. */
const bundleWeight = async ({ base, dest, downloaded, dir, name, prefix, style, tmp, ttfs, weight }) => {
	if (ttfs.includes(name)) {
		await download(`${base}/${encodeURIComponent(name)}`, dest);
		return;
	}
	const variable = ttfs.find((f) => f.startsWith(style === "italic" ? `${prefix}-Italic[` : `${prefix}[`));
	if (!variable) {
		throw new Error(
			`Neither ${name} nor a variable font exists for ${style} ${weight} in ${dir}. Available: ${ttfs.slice(0, 8).join(", ")}`
		);
	}
	const src = join(tmp, variable);
	if (!downloaded.has(variable)) {
		await download(`${base}/${encodeURIComponent(variable)}`, src);
		downloaded.add(variable);
	}
	cutWeight({ dest, src, variable, weight });
};

const appendLicense = async ({ base, listing, out, prefix, tmp }) => {
	const licenseFile = listing.find((f) => LICENSE_FILE.test(f.name))?.name;
	if (!licenseFile) {
		return;
	}
	const dest = join(tmp, licenseFile);
	await download(`${base}/${licenseFile}`, dest);
	const licenses = join(out, "LICENSES.txt");
	const existing = existsSync(licenses) ? readFileSync(licenses, "utf8") : "";
	if (!existing.includes(`== ${prefix} ==`)) {
		appendFileSync(licenses, `${existing ? "\n\n" : ""}== ${prefix} ==\n\n${readFileSync(dest, "utf8")}`);
	}
};

const fetchFamily = async () => {
	const family = flagValue("--family");
	if (!family) {
		throw new Error("fetch needs --family <dir> (the scan's `dir`).");
	}
	const dir = family.toLowerCase().replace(NON_ALNUM, "");
	const weights = (flagValue("--weights") ?? "400").split(",").map(Number);
	const styles = args.includes("--italic") ? ["normal", "italic"] : ["normal"];
	const out = join(app.root, "assets/fonts");
	const outRel = "assets/fonts";

	if (DRY_RUN) {
		console.log(`[dry-run] download ${dir} weights ${weights.join(",")} (${styles.join("+")}) from google/fonts into ${out}`);
		return;
	}

	const { license, listing } = await findListing(dir);
	const ttfs = listing.filter((f) => f.name.endsWith(".ttf")).map((f) => f.name);
	const [prefix] = ttfs.length > 0 ? ttfs[0].split(VARIANT_SPLIT) : [];
	if (!prefix) {
		throw new Error(`No .ttf files in ${license}/${dir}.`);
	}
	const staticName = (w, style) =>
		style === "italic" ? `${prefix}-${w === 400 ? "" : NAMES[w]}Italic.ttf` : `${prefix}-${NAMES[w]}.ttf`;
	const base = `${RAW}/${license}/${dir}`;

	const tmp = mkdtempSync(join(tmpdir(), "gfont-"));
	mkdirSync(out, { recursive: true });
	const entries = [];
	const downloaded = new Set();
	step(`Bundling ${prefix} (${license}) into apps/${app.name}/${outRel}...`);
	for (const style of styles) {
		for (const weight of weights) {
			const name = staticName(weight, style);
			// biome-ignore lint/performance/noAwaitInLoops: a few files, one at a time
			await bundleWeight({ base, dest: join(out, name), dir, downloaded, name, prefix, style, tmp, ttfs, weight });
			entries.push({ name, style, weight });
		}
	}

	await appendLicense({ base, listing, out, prefix, tmp });
	rmSync(tmp, { force: true, recursive: true });

	const block = [
		`    - family: ${prefix}`,
		"      fonts:",
		...entries.flatMap((e) => [
			`        - asset: ${outRel}/${e.name}`,
			`          weight: ${e.weight}`,
			...(e.style === "italic" ? ["          style: italic"] : []),
		]),
	].join("\n");
	console.log(
		JSON.stringify({ family: prefix, files: entries.map((e) => `${outRel}/${e.name}`), license, pubspecFontsBlock: block }, null, 2)
	);
};

if (command === "scan") {
	const { remainingReferences: _r, missingAssets: _m, ...report } = scan();
	console.log(JSON.stringify(report, null, 2));
} else if (command === "verify") {
	const report = scan();
	const ok = report.remainingReferences === 0 && report.missingAssets.length === 0;
	console.log(
		JSON.stringify({ missingAssets: report.missingAssets, ok, remainingReferences: report.remainingReferences }, null, 2)
	);
	process.exit(ok ? 0 : 1);
} else if (command === "fetch") {
	await fetchFamily();
} else {
	printHelp(HELP);
	process.exit(1);
}
