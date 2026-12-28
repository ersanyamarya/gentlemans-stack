/**
 * Everything a generator needs about one app: its folder, its validated config, the brand read from the design tokens
 * and the output folders. Every generator starts from `createContext`, so nothing else hardcodes an app name, a colour,
 * a route or a path.
 */
import fs from "node:fs";
import path from "node:path";
import type { Identity } from "./brand/identity.ts";
import { readIdentity } from "./brand/identity.ts";
import { appsWithConfig } from "./cli.ts";
import type { Config, Device, Tone } from "./config.ts";
import { appTarget, loadConfig } from "./config.ts";
import type { AppBrand } from "./tokens.ts";
import { loadAppBrand } from "./tokens.ts";

const IDENTITY = path.join("docs", "brand", "brand.identity.json");

/**
 * The project root: `root` (from `--root`), else `BRAND_ASSETS_ROOT`, else the first folder at or above the working
 * directory that holds docs/brand/brand.identity.json. The tool may live in node_modules, so its own path says nothing.
 */
export const resolveRepoRoot = (root?: string): string => {
	const explicit = root ?? process.env.BRAND_ASSETS_ROOT;
	if (explicit) {
		const dir = path.resolve(explicit);
		if (!fs.existsSync(path.join(dir, IDENTITY))) {
			throw new Error(`No ${IDENTITY} in ${dir}. Pass --root to the project folder.`);
		}
		return dir;
	}
	let dir = process.cwd();
	while (!fs.existsSync(path.join(dir, IDENTITY))) {
		const parent = path.dirname(dir);
		if (parent === dir) {
			throw new Error(`No ${IDENTITY} above ${process.cwd()}. Run inside the project, or pass --root=<folder>.`);
		}
		dir = parent;
	}
	return dir;
};

export type Context = {
	readonly app: string;
	readonly appFile: (relative: string) => string;
	/** An app icon from `app.icon`, which `brand-assets brand` makes: its absolute path, or an error that says to run it. */
	readonly appIcon: (file: string) => string;
	readonly appRoot: string;
	readonly brand: AppBrand;
	/** The app's folder, relative to the project, for messages. */
	readonly appPath: string;
	/** The name drawn on cards and the website: `app.brandName`, else the brand's name. */
	readonly brandName: string;
	readonly captures: string;
	/** Where the captures of `device` live: <dist>/captures/<device>/ (`dark/` inside for the dark theme). */
	readonly captureDir: (device: Device, tone: Tone) => string;
	readonly config: Config;
	readonly dist: string;
	/** The project the tool runs in (docs/brand and the app folders live under it). */
	readonly repoRoot: string;
	/** The brand's identity (docs/brand/brand.identity.json): its name, mark and token names. */
	readonly identity: Identity;
};

/**
 * The app's folder. `--app` is a name under apps/, else a folder of the project; without it, the only folder under
 * apps/ (or the project folder itself) that has a brand-assets.config.json.
 */
export const resolveAppRoot = (requested: string | undefined, root: string): string => {
	const apps = path.join(root, "apps");
	if (requested) {
		const named = path.join(apps, requested);
		const folder = path.resolve(root, requested);
		return !fs.existsSync(named) && fs.existsSync(folder) ? folder : named;
	}
	const found = appsWithConfig(apps).map((name) => path.join(apps, name));
	if (fs.existsSync(path.join(root, "brand-assets.config.json"))) {
		found.push(root);
	}
	const [only] = found;
	if (found.length !== 1 || !only) {
		const names = found.map((folder) => path.relative(root, folder) || ".").join(", ");
		throw new Error(
			found.length === 0
				? "No brand-assets.config.json in apps/* or the project folder. Pass --app=<folder>."
				: `Several folders have a brand-assets.config.json (${names}). Pass --app=<name or folder>.`
		);
	}
	return only;
};

export const createContext = (requested: string | undefined, root?: string): Context => {
	const repoRoot = resolveRepoRoot(root);
	const appRoot = resolveAppRoot(requested, repoRoot);
	const appPath = path.relative(repoRoot, appRoot) || ".";
	const config = loadConfig(appRoot, repoRoot);
	const identity = readIdentity(repoRoot);
	const { dist, name: app } = appTarget(appRoot, repoRoot);
	const captures = path.join(dist, "captures");
	return {
		app,
		appPath,
		appFile: (relative) => path.join(appRoot, relative),
		appIcon: (file) => {
			const absolute = path.join(appRoot, file);
			if (!fs.existsSync(absolute)) {
				throw new Error(`Missing ${path.join(appPath, file)}: run "brand-assets brand" first.`);
			}
			return absolute;
		},
		appRoot,
		brand: loadAppBrand(repoRoot, config.brand, identity),
		brandName: config.app.brandName ?? identity.name,
		captureDir: (device, tone) => (tone === "dark" ? path.join(captures, device, "dark") : path.join(captures, device)),
		captures,
		config,
		dist,
		identity,
		repoRoot,
	};
};
