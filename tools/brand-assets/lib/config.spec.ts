import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { loadConfig } from "./config.ts";

// The todo-mobile example: its brand config has no capture block, its capture.yaml has the two screens.
const example = path.resolve(import.meta.dirname, "..", "..", "..", "apps", "todo-mobile");
const captureYaml = fs.readFileSync(path.join(example, "capture.yaml"), "utf8");
const brandConfig = JSON.parse(fs.readFileSync(path.join(example, "brand-assets.config.json"), "utf8")) as Record<string, unknown>;
const captureBlock = {
	devices: ["iphone"],
	screens: [
		{ name: "home", route: "/" },
		{ name: "design-tokens", route: "/design-tokens" },
	],
};

const BOTH_SOURCES = /Both capture\.yaml and the capture block/u;
const MISSING_SOURCE = /Missing capture\.yaml/u;
const MISFIT = /does not fit brand-assets/u;

describe("loadConfig: where the captures come from (SPEC 7.4)", () => {
	let root: string;
	let appRoot: string;

	beforeEach(() => {
		root = fs.mkdtempSync(path.join(os.tmpdir(), "brand-config-"));
		appRoot = path.join(root, "apps", "todo-mobile");
		fs.mkdirSync(appRoot, { recursive: true });
	});

	afterEach(() => {
		fs.rmSync(root, { force: true, recursive: true });
	});

	const write = (config: Record<string, unknown>, yaml?: string): void => {
		fs.writeFileSync(path.join(appRoot, "brand-assets.config.json"), JSON.stringify(config));
		if (yaml !== undefined) {
			fs.writeFileSync(path.join(appRoot, "capture.yaml"), yaml);
		}
	};

	it("takes the captures from capture.yaml when only that file exists", () => {
		write(brandConfig, captureYaml);
		const config = loadConfig(appRoot, root);
		expect(config.capture?.devices).toEqual(["iphone"]);
		expect(config.capture?.screens.map((screen) => screen.name)).toEqual(["home", "design-tokens"]);
		expect(config.capture?.screens[1]?.route).toBe("/design-tokens");
	});

	it("keeps the 1.3.0 capture block when there is no capture.yaml", () => {
		write({ ...brandConfig, capture: captureBlock });
		const config = loadConfig(appRoot, root);
		expect(config.capture?.devices).toEqual(["iphone"]);
		expect(config.capture?.screens.map((screen) => screen.route)).toEqual(["/", "/design-tokens"]);
	});

	it("fails when both capture.yaml and the capture block exist", () => {
		write({ ...brandConfig, capture: captureBlock }, captureYaml);
		expect(() => loadConfig(appRoot, root)).toThrow(BOTH_SOURCES);
	});

	it("fails when neither source exists", () => {
		write(brandConfig);
		expect(() => loadConfig(appRoot, root)).toThrow(MISSING_SOURCE);
	});

	it("fails when capture.yaml does not fit brand-assets (its output folder is not the app's)", () => {
		write(brandConfig, captureYaml.replace("app: todo-mobile", "app: todo-mobile\noutput: dist/elsewhere"));
		expect(() => loadConfig(appRoot, root)).toThrow(MISFIT);
	});
});
