import { run } from "./devices.mjs";

/**
 * Runs a target of `tools/brand-assets` for one app: `pnpm nx run brand-assets:<target> -- --app=<app> <extra>`.
 * The tool reads `apps/<app>/brand-assets.config.json`, so no app data is passed here.
 */
export const runBrandAssets = (target, app, extra) => {
	run("pnpm", ["nx", "run", `brand-assets:${target}`, "--", `--app=${app}`, ...extra]);
};

/** The app name (first non-flag argument) and everything else except `--dry-run`, which this repo's scripts handle. */
export const splitArgs = (args, defaultApp) => {
	const rest = args.filter((arg) => arg !== "--dry-run");
	const app = rest.find((arg) => !arg.startsWith("-")) ?? defaultApp;
	return { app, extra: rest.filter((arg) => arg !== app) };
};
