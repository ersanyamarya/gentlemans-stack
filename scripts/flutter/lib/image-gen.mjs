import { run } from "./devices.mjs";

/**
 * Runs a target of `tools/image-gen-tools` for one app: `pnpm nx run image-gen-tools:<target> -- --app=<app> <extra>`.
 * The tool reads `apps/<app>/image-gen.config.json`, so no app data is passed here.
 */
export const runImageGen = (target, app, extra) => {
	run("pnpm", ["nx", "run", `image-gen-tools:${target}`, "--", `--app=${app}`, ...extra]);
};

/** The app name (first non-flag argument) and everything else except `--dry-run`, which this repo's scripts handle. */
export const splitArgs = (args, defaultApp) => {
	const rest = args.filter((arg) => arg !== "--dry-run");
	const app = rest.find((arg) => !arg.startsWith("-")) ?? defaultApp;
	return { app, extra: rest.filter((arg) => arg !== app) };
};
