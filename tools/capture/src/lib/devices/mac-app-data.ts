import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { ProgramRunner } from "./program.ts";
import { runProgram } from "./program.ts";

/**
 * SPEC 6, Mac windows: a Mac demo build uses the user's own library, so one that clears its data may run only when its app
 * ID has no data yet, or when an earlier capture created it. The data is only looked for, never read.
 */
const BUNDLE_ID = /^\s*PRODUCT_BUNDLE_IDENTIFIER = (?<id>\S+)\s*$/mu;
/** Flutter hands each of these variables to xcodebuild as a build setting, so the ID has to be read with them too. */
const XCODE_PREFIX = "FLUTTER_XCODE_";

/** The bundle ID the debug build of `<appRoot>/macos` will have. */
export const macBundleId = (appRoot: string, env: NodeJS.ProcessEnv, programs: ProgramRunner = runProgram): string => {
	const overrides = Object.entries(env)
		.filter(([name]) => name.startsWith(XCODE_PREFIX))
		.map(([name, value]) => `${name.slice(XCODE_PREFIX.length)}=${value}`);
	const project = path.join(appRoot, "macos/Runner.xcodeproj");
	const result = programs("xcodebuild", [
		"-project",
		project,
		"-target",
		"Runner",
		"-configuration",
		"Debug",
		"-showBuildSettings",
		...overrides,
	]);
	const id = result.status === 0 ? BUNDLE_ID.exec(result.stdout)?.groups?.id : undefined;
	if (id === undefined) {
		throw new Error(`Cannot read the app ID of the Mac build from ${project}: ${result.error ?? result.stderr.trim()}`);
	}
	return id;
};

const dataPaths = (home: string, id: string): string[] =>
	["Containers", "Application Support", `Preferences/${id}.plist`].map((place) =>
		path.join(home, "Library", place.endsWith(".plist") ? place : `${place}/${id}`)
	);

const readOwned = (file: string): string[] => (fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, "utf-8")) as string[]) : []);

/** Throws unless the Mac demo build may clear its data, and records an ID that a capture is about to create. */
export const guardMacData = (options: {
	appId?: string;
	appRoot: string;
	device: string;
	env: NodeJS.ProcessEnv;
	home?: string;
	log?: (line: string) => void;
	programs?: ProgramRunner;
}): void => {
	const id = macBundleId(options.appRoot, options.env, options.programs);
	if ((options.appId ?? id) !== id) {
		throw new Error(`demo.appId is "${options.appId}", but the build uses "${id}"`);
	}
	options.log?.(`The demo build clears the data of ${id} on ${options.device}.`);
	const home = options.home ?? os.homedir();
	const ownedFile = path.join(home, "Library/Application Support/stack-capture/owned-apps.json");
	const owned = readOwned(ownedFile);
	if (owned.includes(id)) {
		return;
	}
	const found = dataPaths(home, id).find((entry) => fs.existsSync(entry));
	if (found !== undefined) {
		throw new Error(
			`Refusing to run on ${options.device}: ${id} already has data in ${found}, and the demo build would clear it. Give the demo build its own app ID.`
		);
	}
	fs.mkdirSync(path.dirname(ownedFile), { recursive: true });
	fs.writeFileSync(ownedFile, `${JSON.stringify([...owned, id])}\n`);
};
