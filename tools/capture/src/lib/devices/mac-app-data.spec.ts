import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { guardMacData, macBundleId } from "./mac-app-data.ts";
import type { ProgramRunner } from "./program.ts";

let home = "";

beforeEach(() => {
	home = fs.mkdtempSync(path.join(os.tmpdir(), "mac-data-"));
});

afterEach(() => {
	fs.rmSync(home, { force: true, recursive: true });
});

/** Answers like xcodebuild: a `PRODUCT_BUNDLE_IDENTIFIER=` argument wins over the project's own. */
const xcodebuild: ProgramRunner = (_command, args) => {
	const override = args.find((arg) => arg.startsWith("PRODUCT_BUNDLE_IDENTIFIER="))?.split("=")[1];
	return { status: 0, stderr: "", stdout: `    PRODUCT_BUNDLE_IDENTIFIER = ${override ?? "app.real"}\n` };
};

const guard = (extra: Partial<Parameters<typeof guardMacData>[0]> = {}) => {
	const lines: string[] = [];
	guardMacData({
		appRoot: "/app",
		device: "macos",
		env: {},
		home,
		log: (line) => lines.push(line),
		programs: xcodebuild,
		...extra,
	});
	return lines;
};

const makeData = (place: string): void => {
	const entry = path.join(home, "Library", place);
	fs.mkdirSync(path.dirname(entry), { recursive: true });
	fs.writeFileSync(entry, "");
};

describe("the Mac data rule", () => {
	it.each(["Containers/app.real", "Application Support/app.real", "Preferences/app.real.plist"])(
		"refuses an app that already has data in %s",
		(place) => {
			makeData(place);
			expect(() => guard()).toThrow(`app.real already has data in ${path.join(home, "Library", place)}`);
		}
	);

	it("runs for an app without data, and again once the capture created some", () => {
		expect(guard()).toEqual(["The demo build clears the data of app.real on macos."]);
		makeData("Containers/app.real");
		expect(() => guard()).not.toThrow();
	});

	it("checks the ID that a FLUTTER_XCODE_ variable gives the build", () => {
		makeData("Containers/app.real");
		const env = { FLUTTER_XCODE_PRODUCT_BUNDLE_IDENTIFIER: "app.demo" };
		expect(guard({ env })).toEqual(["The demo build clears the data of app.demo on macos."]);
	});

	it("fails when demo.appId is not the ID of the build", () => {
		expect(() => guard({ appId: "app.demo" })).toThrow('demo.appId is "app.demo", but the build uses "app.real"');
	});

	it("fails when the ID cannot be read, so nothing runs unchecked", () => {
		const broken: ProgramRunner = () => ({ status: 65, stderr: "no project", stdout: "" });
		expect(() => macBundleId("/app", {}, broken)).toThrow("no project");
		const missing: ProgramRunner = () => ({ error: "spawn xcodebuild ENOENT", status: null, stderr: "", stdout: "" });
		expect(() => macBundleId("/app", {}, missing)).toThrow("ENOENT");
	});
});
