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
import { loadConfig } from "./config.ts";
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
	/** The name drawn on cards and the website: `app.brandName`, else the brand's name. */
	readonly brandName: string;
	readonly captures: string;
	/** Where the captures of `device` live: dist/<app>/captures/<device>/ (`dark/` inside for the dark theme). */
	readonly captureDir: (device: Device, tone: Tone) => string;
	readonly config: Config;
	readonly dist: string;
	/** The project the tool runs in (docs/brand and apps/<app> live under it). */
	readonly repoRoot: string;
	/** The brand's identity (docs/brand/brand.identity.json): its name, mark and token names. */
	readonly identity: Identity;
};

/** The app is `--app`, or the only one under apps/ that has an brand-assets.config.json. */
const resolveApp = (requested: string | undefined, root: string): string => {
	if (requested) {
		return requested;
	}
	const found = appsWithConfig(path.join(root, "apps"));
	const [only] = found;
	if (found.length !== 1 || !only) {
		throw new Error(
			found.length === 0
				? "No apps/*/brand-assets.config.json found."
				: `Several apps have an brand-assets.config.json (${found.join(", ")}). Pass --app=<name>.`
		);
	}
	return only;
};

export const createContext = (requested: string | undefined, root?: string): Context => {
	const repoRoot = resolveRepoRoot(root);
	const app = resolveApp(requested, repoRoot);
	const appRoot = path.join(repoRoot, "apps", app);
	const config = loadConfig(appRoot, repoRoot);
	const identity = readIdentity(repoRoot);
	const dist = path.join(repoRoot, "dist", app);
	const captures = path.join(dist, "captures");
	return {
		app,
		appFile: (relative) => path.join(appRoot, relative),
		appIcon: (file) => {
			const absolute = path.join(appRoot, file);
			if (!fs.existsSync(absolute)) {
				throw new Error(`Missing apps/${app}/${file}: run "brand-assets brand" first.`);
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
