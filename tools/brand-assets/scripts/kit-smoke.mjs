// Proves the built package works for a project outside this repo: `pnpm nx run brand-assets:kit-smoke` (it builds first).
// It makes a temp project, copies tools/brand-assets/dist-npm to node_modules/@gentlemans-stack/brand-assets the way an
// install would, and links the runtime dependencies from tools/brand-assets/node_modules (no network). Then it:
//   1. imports `@gentlemans-stack/brand-assets/kit` with plain Node and runs loadBrand, recolorMark and withRenderer
//      against this repo's brand files (needs Chromium: `pnpm nx run brand-assets:install-browser`);
//   2. type-checks a consumer.ts that uses every export, and the shipped examples/custom-layout.ts, with tsc under `nodenext`
//      and under `bundler` resolution;
//   3. checks that a deep import (`lib/render.js`) fails with ERR_PACKAGE_PATH_NOT_EXPORTED;
//   4. runs `brand-assets.js --help` from the installed copy;
//   5. runs the installed `brand-assets.js brand` on a project with the shipped examples/ (a `text` card, a `phones` card, a
//      custom `.mjs` layout and a custom `.ts` layout) and checks every PNG's size, then runs examples/kit-script.mjs.
// Usage: node tools/brand-assets/scripts/kit-smoke.mjs   (run from the repo root; exits 1 on the first failed step)
import { spawnSync } from "node:child_process";
import {
	cpSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	realpathSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const packageDir = join(dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = join(packageDir, "..", "..");
const distDir = join(packageDir, "dist-npm");
const PACKAGE = "@gentlemans-stack/brand-assets";
const sharp = createRequire(join(packageDir, "package.json"))("sharp");

if (!existsSync(join(distDir, "package.json"))) {
	throw new Error(`${distDir} does not exist. Run pnpm nx run brand-assets:build first.`);
}

/** Runs a command in `cwd`, stops the script with its output when it fails, and returns its stdout. */
const run = (step, command, args, cwd) => {
	const result = spawnSync(command, args, { cwd, encoding: "utf8" });
	if (result.status !== 0) {
		console.error(`kit-smoke: ${step} failed\n${result.stdout}${result.stderr}`);
		process.exit(1);
	}
	console.log(`ok  ${step}`);
	return result.stdout;
};

const project = mkdtempSync(join(tmpdir(), "kit-smoke-"));
try {
	// 1. An installed package: real files for the package, symlinks for its dependencies.
	const installed = join(project, "node_modules", PACKAGE);
	mkdirSync(dirname(installed), { recursive: true });
	cpSync(distDir, installed, { recursive: true });
	// The examples, as a user copies them out of the package into the project.
	cpSync(join(distDir, "examples"), join(project, "examples"), { recursive: true });
	const dependencies = Object.keys(JSON.parse(readFileSync(join(distDir, "package.json"), "utf8")).dependencies);
	for (const name of [...dependencies, "@types/node"]) {
		const target = join(project, "node_modules", name);
		mkdirSync(dirname(target), { recursive: true });
		symlinkSync(realpathSync(join(packageDir, "node_modules", name)), target);
	}
	writeFileSync(join(project, "package.json"), JSON.stringify({ name: "kit-smoke-consumer", private: true, type: "module" }));

	// 2. The kit at run time, with plain Node and this repo's brand files.
	const brandFiles = {
		fontsDir: join(repoRoot, "ui-libs/design-tokens/fonts"),
		identityFile: join(repoRoot, "docs/brand/brand.identity.json"),
		tokensFile: join(repoRoot, "ui-libs/design-tokens/src/tokens.json"),
	};
	writeFileSync(
		join(project, "run.mjs"),
		`import { loadBrand, recolorMark, renderCards, withRenderer } from "${PACKAGE}/kit";
const brand = loadBrand(${JSON.stringify(brandFiles)});
if (!brand.fontFaces.includes("@font-face") || !brand.themes.dark.lockup.startsWith("<svg")) {
	throw new Error("loadBrand returned no fonts or no lockup");
}
const mark = recolorMark({ colors: { accent: "#123456", ink: "#654321" }, mark: brand.mark });
if (!mark.includes("#123456")) {
	throw new Error("recolorMark did not paint the accent");
}
if (typeof renderCards !== "function") {
	throw new Error("renderCards is not exported");
}
const html = \`<!doctype html><style>\${brand.fontFaces}</style><body style="margin:0;background:#fff">\${mark}</body>\`;
const png = await withRenderer({ height: 40, scale: 2, width: 60 }, (render) => render(html));
const signature = png.subarray(0, 8).toString("hex");
if (signature !== "89504e470d0a1a0a") {
	throw new Error(\`withRenderer returned no PNG (starts with \${signature})\`);
}
`
	);
	run("kit runs under plain node (loadBrand, recolorMark, withRenderer)", "node", ["run.mjs"], project);

	// 3. The types, under both resolution modes a consumer may use.
	writeFileSync(
		join(project, "consumer.ts"),
		`import type { Brand, BuiltInLayout, Card, Layout, LayoutInput, MarkColors, PngEncoding, Theme } from "${PACKAGE}/kit";
import { loadBrand, recolorMark, renderCards, withRenderer } from "${PACKAGE}/kit";

const brand: Brand = loadBrand({ fontsDir: "/fonts", identityFile: "/brand.identity.json", tokensFile: "/tokens.json" });
const colors: MarkColors = { accent: "#fff", ink: "#000" };
const svg: string = recolorMark({ colors, mark: brand.mark });
const theme: Theme = "dark";
const builtIn: BuiltInLayout = "text";
const png: PngEncoding = { compressionLevel: 9 };
const layout: Layout = ({ brand: themed, data, dir, size, theme: chosen }: LayoutInput) =>
	\`<p style="width:\${size.width}px">\${themed.name} \${chosen} \${dir} \${String(data)}</p>\`;
const cards: readonly Card[] = [
	{ file: "a.png", layout: builtIn },
	{ data: { headline: "Hi" }, file: "b.png", layout: { module: "./layout.mjs" }, png, settleMs: 100, size: { height: 630, width: 1200 }, theme },
	{ file: "c.png", layout },
];
// @ts-expect-error a built-in layout name that does not exist
const unknownLayout: Card = { file: "d.png", layout: "carousel" };
const written: Promise<readonly string[]> = renderCards({ brand, cards, dir: "/out" });
const rendered: Promise<Buffer> = withRenderer({ height: 1, scale: 1, width: 1 }, (render) => render(svg));
export { rendered, unknownLayout, written };
`
	);
	for (const [mode, options] of [
		["nodenext", ["--module", "nodenext", "--moduleResolution", "nodenext"]],
		["bundler", ["--module", "esnext", "--moduleResolution", "bundler"]],
	]) {
		const tsc = join(repoRoot, "node_modules", ".bin", "tsc");
		run(
			`consumer.ts type-checks under ${mode}`,
			tsc,
			["--noEmit", "--strict", "--target", "es2023", "--types", "node", ...options, "consumer.ts", "examples/custom-layout.ts"],
			project
		);
	}

	// 4. A deep import must not resolve.
	writeFileSync(
		join(project, "deep.mjs"),
		`try {
	await import("${PACKAGE}/lib/render.js");
} catch (error) {
	if (error.code === "ERR_PACKAGE_PATH_NOT_EXPORTED") {
		process.exit(0);
	}
	throw error;
}
throw new Error("a deep import resolved, so the exports map does not hide internals");
`
	);
	run("a deep import fails with ERR_PACKAGE_PATH_NOT_EXPORTED", "node", ["deep.mjs"], project);

	// 5. The CLI from the installed copy.
	run("the installed CLI prints its help", "node", [join(installed, "brand-assets.js"), "--help"], project);

	// 6. The shipped examples, run through the installed CLI and a script: project code loaded from the built package.
	mkdirSync(join(project, "docs/brand"), { recursive: true });
	cpSync(join(repoRoot, "docs/brand/mark.svg"), join(project, "docs/brand/mark.svg"));
	cpSync(join(repoRoot, "ui-libs/design-tokens/fonts"), join(project, "design/fonts"), { recursive: true });
	cpSync(brandFiles.tokensFile, join(project, "design/tokens.json"));
	const identity = JSON.parse(readFileSync(brandFiles.identityFile, "utf8"));
	writeFileSync(
		join(project, "docs/brand/brand.identity.json"),
		JSON.stringify({ ...identity, tokens: { file: "design/tokens.json", fonts: "design/fonts" } })
	);
	cpSync(join(project, "examples/brand.targets.example.json"), join(project, "examples/brand.targets.json"));
	const png = (width, height, background) =>
		sharp({ create: { background, channels: 3, height, width } })
			.png()
			.toBuffer();
	mkdirSync(join(project, "examples/captures/dark"), { recursive: true });
	writeFileSync(join(project, "examples/captures/home.png"), await png(90, 180, "#ffffff"));
	writeFileSync(join(project, "examples/captures/dark/home.png"), await png(90, 180, "#101010"));
	writeFileSync(join(project, "examples/captures/icon.png"), await png(32, 32, "#62f59d"));
	mkdirSync(join(project, "typescript"), { recursive: true });
	writeFileSync(
		join(project, "typescript/brand.targets.json"),
		JSON.stringify({
			targets: {
				cards: [
					{
						data: { title: "From a TypeScript layout" },
						file: "ts.png",
						layout: { module: "../examples/custom-layout.ts" },
						size: { height: 315, scale: 1, width: 600 },
					},
				],
			},
		})
	);
	run(
		"the installed CLI draws the example cards",
		"node",
		[join(installed, "brand-assets.js"), "brand", "--root", project],
		project
	);
	const expectSize = async (file, width, height) => {
		const meta = await sharp(join(project, file)).metadata();
		if (meta.width !== width || meta.height !== height) {
			console.error(`kit-smoke: ${file} is ${meta.width}x${meta.height}, expected ${width}x${height}`);
			process.exit(1);
		}
	};
	await expectSize("examples/out/share.png", 1200, 630);
	await expectSize("examples/out/release.png", 1200, 630);
	await expectSize("examples/out/phones.png", 1200, 630);
	await expectSize("typescript/ts.png", 600, 315);
	console.log("ok  the text, custom .mjs, phones and custom .ts cards have the right size");
	run("examples/kit-script.mjs draws a card per post", "node", ["examples/kit-script.mjs"], project);
	await expectSize("public/og/hello.png", 1200, 630);
	await expectSize("public/og/launch.png", 1200, 630);
	console.log("ok  the kit script wrote both cards");
} finally {
	rmSync(project, { force: true, recursive: true });
}
console.log("kit-smoke: all steps passed");
