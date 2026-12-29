#!/usr/bin/env node
/**
 * The unified CLI: one command per job.
 *
 * Usage: brand-assets <command> [options]
 *   brand        draw the mark, lockup, wordmark and every `brand.targets.json` output in the project
 *   capture      screenshot the app's screens on simulators and this Mac
 *   frame        put captured pictures in device and window frames
 *   store        render the App Store and Play store cards, feature graphic and listing icons
 *   website      render the website's favicons, share card and screenshots
 *   youtube      render the YouTube banner and thumbnails
 *
 * Each command takes the options its own `--help` lists (`--app=<name>` when several apps have a config, `--root=<path>`
 * for a project other than the one above the current folder). `schemas` is a maintainer command: run it
 * with `pnpm nx run brand-assets:schemas` inside the stack, where the source files live.
 */
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";

const COMMANDS = {
	brand: () => import("./brand.ts"),
	capture: () => import("./capture.ts"),
	frame: () => import("./frame.ts"),
	store: () => import("./store.ts"),
	website: () => import("./website.ts"),
	youtube: () => import("./youtube.ts"),
} as const;

type Command = keyof typeof COMMANDS;

const isCommand = (name: string): name is Command => Object.hasOwn(COMMANDS, name);

const usage = (): string =>
	[
		"Generate brand files and App Store, website and YouTube images from the project's config files.",
		"",
		"Usage: brand-assets <command> [options]",
		"",
		"Commands:",
		"  brand      draw the mark, lockup, wordmark and every brand.targets.json output",
		"  capture    screenshot the app's screens on simulators and this Mac",
		"  frame      put captured pictures in device and window frames",
		"  store      render store cards, the feature graphic and listing icons",
		"  website    render the website's favicons, share card and screenshots",
		"  youtube    render the YouTube banner and thumbnails",
		"",
		"Options:",
		"  --version  print the version",
		"  --help, -h show this help message",
		"",
		"Run `brand-assets <command> --help` for a command's options.",
	].join("\n");

/** The package.json of this tool, found upwards from this file (works from source and from dist/). */
const packageJson = (): { name?: string; version?: string } => {
	let dir = import.meta.dirname;
	while (true) {
		const file = path.join(dir, "package.json");
		if (fs.existsSync(file)) {
			const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
			if (parsed.name === "@gentlemans-stack/brand-assets") {
				return parsed;
			}
		}
		const parent = path.dirname(dir);
		if (parent === dir) {
			return {};
		}
		dir = parent;
	}
};

const [command, ...rest] = process.argv.slice(2);
if (command === "--version" || command === "-v") {
	console.log(packageJson().version ?? "0.0.0");
	process.exit(0);
}
if (!command || command === "--help" || command === "-h" || command === "help") {
	console.log(usage());
	process.exit(command || command === "--help" || command === "-h" ? 0 : 1);
}
if (!isCommand(command)) {
	console.error(`Unknown command "${command}".\n\n${usage()}`);
	process.exit(1);
}

// The command modules parse their own arguments from process.argv, so drop the subcommand name first.
process.argv = [process.argv[0] ?? "node", process.argv[1] ?? "brand-assets", ...rest];
const describe = (error: unknown): string => {
	if (error instanceof z.ZodError) {
		return z.prettifyError(error);
	}
	return error instanceof Error ? error.message : String(error);
};

try {
	await COMMANDS[command]();
} catch (error) {
	// A config or usage mistake is the user's to fix: print the message, not a stack. BRAND_ASSETS_DEBUG=1 prints the stack too.
	console.error(`brand-assets ${command}: ${describe(error)}`);
	if (process.env.BRAND_ASSETS_DEBUG && error instanceof Error) {
		console.error(error.stack);
	}
	process.exit(1);
}
