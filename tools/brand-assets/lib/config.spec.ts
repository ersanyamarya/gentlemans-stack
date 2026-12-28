import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { appTarget, loadConfig } from "./config.ts";
import { resolveAppRoot } from "./context.ts";

// A copy of the todo-mobile example's two files, not the files themselves: `init-project --drop-example` deletes that app.
const captureYaml = `version: 1
app: todo-mobile
driver: flutter
demo:
  method: fakes
  wipesAppData: false
devices:
  iphone:
    kind: ios-simulator
screens:
  - name: home
    open: /
  - name: design-tokens
    open: /design-tokens
`;
const brandConfig: Record<string, unknown> = {
	app: {
		brandName: "Todo",
	},
	brand: {
		colors: {
			accent: "info",
		},
	},
	featureGraphic: {
		screens: ["home", "design-tokens"],
		title: "Plan the day\n*one list at a time.*",
	},
	store: {
		cards: [
			{
				body: "Add tasks, check them off, and see what is left, on every device.",
				cover: true,
				name: "cover",
				position: "center",
				screen: "home",
				title: "Plan the day\n*one list at a time.*",
			},
			{
				body: "Type a task, tap it when it is done. The list keeps your place.",
				name: "tasks",
				position: "left",
				screen: "home",
				title: "Add a task,\n*check it off.*",
			},
			{
				body: "Colours, type and radius come from one JSON file, shared by the web and Flutter apps.",
				name: "design-tokens",
				position: "right",
				screen: "design-tokens",
				title: "One set of tokens,\n*every platform.*",
			},
			{
				body: "The same screens in both themes.",
				name: "themes",
				pair: true,
				position: "center",
				screen: "home",
				title: "Light and dark,\n*on every screen.*",
			},
		],
		slots: ["ios", "android"],
	},
	website: {
		publicDir: "../todo-ui/public",
		shareCard: {
			title: "Plan the day, one list at a time.",
		},
		shots: [
			{
				device: "iphone",
				screen: "home",
				width: 640,
			},
		],
	},
};
const captureBlock = {
	devices: ["iphone"],
	screens: [
		{ name: "home", route: "/" },
		{ name: "design-tokens", route: "/design-tokens" },
	],
};

const BOTH_SOURCES = /Both capture\.yaml and the capture block/u;
const MISSING_SOURCE = /Missing capture\.yaml/u;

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

	it("reads the pictures where capture.yaml says, under the name it gives", () => {
		write(brandConfig, captureYaml.replace("app: todo-mobile", "app: tray\noutput: build/pictures"));
		expect(appTarget(appRoot, root)).toEqual({ dist: path.join(root, "build", "pictures"), name: "tray" });
		expect(loadConfig(appRoot, root).capture?.devices).toEqual(["iphone"]);
	});

	it("takes the name and dist/ from the folder without a capture.yaml", () => {
		write({ ...brandConfig, capture: captureBlock });
		expect(appTarget(appRoot, root)).toEqual({ dist: path.join(root, "dist", "todo-mobile"), name: "todo-mobile" });
	});

	it("needs no iPhone for a Mac app without a feature graphic", () => {
		const { featureGraphic: _, ...macConfig } = brandConfig as { featureGraphic: unknown; store: object };
		write({
			...macConfig,
			capture: { ...captureBlock, devices: ["macos"] },
			store: { ...(macConfig.store as object), slots: ["macos"] },
			website: { publicDir: "public" },
		});
		expect(loadConfig(appRoot, root).capture?.devices).toEqual(["macos"]);
	});

	it("needs an iPhone when there is a feature graphic", () => {
		write({
			...brandConfig,
			capture: { ...captureBlock, devices: ["macos"] },
			store: { ...(brandConfig as { store: object }).store, slots: ["macos"] },
			website: { publicDir: "public" },
		});
		expect(() => loadConfig(appRoot, root)).toThrow('"iphone" is required');
	});

	it("finds an app by name under apps/, by folder anywhere, and alone without --app", () => {
		write({ ...brandConfig, capture: captureBlock });
		expect(resolveAppRoot("todo-mobile", root)).toBe(appRoot);
		expect(resolveAppRoot(undefined, root)).toBe(appRoot);
		const elsewhere = path.join(root, "crates", "app");
		fs.mkdirSync(elsewhere, { recursive: true });
		expect(resolveAppRoot("crates/app", root)).toBe(elsewhere);
		expect(resolveAppRoot("nothing", root)).toBe(path.join(root, "apps", "nothing"));
		fs.writeFileSync(path.join(root, "brand-assets.config.json"), "{}");
		expect(() => resolveAppRoot(undefined, root)).toThrow("Several folders");
		fs.rmSync(appRoot, { recursive: true });
		expect(resolveAppRoot(undefined, root)).toBe(root);
		fs.rmSync(path.join(root, "brand-assets.config.json"));
		expect(() => resolveAppRoot(undefined, root)).toThrow("No brand-assets.config.json");
	});
});
