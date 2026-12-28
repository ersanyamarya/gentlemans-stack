// biome-ignore-all lint/suspicious/useAwait: the fake VS Code has the async methods of the real one
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { planShotJobs } from "../checks.ts";
import type { CaptureConfig, DeviceConfig } from "../config/index.ts";
import { loadConfig } from "../config/index.ts";
import { planJourneyJobs } from "../video/journeys.ts";
import type { LoadElectron, VscodeRunOptions } from "./vscode.ts";
import { loadElectron, preflightVscode, runVscodeDevice } from "./vscode.ts";

let root = "";

beforeAll(() => {
	root = fs.mkdtempSync(path.join(os.tmpdir(), "capture-vscode-"));
	fs.mkdirSync(path.join(root, "ext/dist"), { recursive: true });
	fs.writeFileSync(path.join(root, "ext/package.json"), JSON.stringify({ main: "./dist/extension" }));
	fs.writeFileSync(path.join(root, "ext/dist/extension.js"), "");
	fs.mkdirSync(path.join(root, "packing-list"));
	fs.writeFileSync(path.join(root, "packing-list/README.md"), "# Packing list\n");
	fs.writeFileSync(path.join(root, "Code"), "");
});

afterAll(() => {
	fs.rmSync(root, { force: true, recursive: true });
});

const yaml = (vscode: string, extra = ""): string => `version: 1
app: ext
driver: vscode
vscode: ${vscode}
demo:
  method: fakes
  wipesAppData: false
devices:
  window: { kind: browser, size: [800, 600] }
themes: [light, dark]
screens:
  - name: panel
    open: "Demo: Open Panel"
    waitMs: 0
${extra}`;

const configOf = (text: string): CaptureConfig => {
	const file = path.join(root, "capture.yaml");
	fs.writeFileSync(file, text);
	return loadConfig(file, root, "capture.yaml");
};

const BLOCK = (more = "") => `{ executable: ${path.join(root, "Code")}, extension: ext${more} }`;

type Launch = { args: string[]; env: Record<string, string>; settings: Record<string, unknown>; files: string[] };

/** A VS Code that records how it was started and what was typed into it. */
const fakeVscode = (behaviour: { commands?: string[]; shown?: [number, number] } = {}) => {
	const calls: string[] = [];
	const launches: Launch[] = [];
	const commands = behaviour.commands ?? ["Demo: Open Panel"];
	const [width, height] = behaviour.shown ?? [800, 600];
	const row = (title: string) => ({
		click: async () => calls.push(`run ${title}`),
		isVisible: async () => commands.includes(title),
	});
	const page = {
		addStyleTag: async () => calls.push("style"),
		evaluate: async (script: () => unknown) => (script.toString().includes("innerWidth") ? [width, height] : undefined),
		keyboard: {
			press: async (key: string) => calls.push(`press ${key}`),
			type: async (text: string, options: { delay: number }) => calls.push(`type ${text} ${options.delay}`),
		},
		locator: (selector: string) => {
			if (selector === ".monaco-workbench" || selector.endsWith("input")) {
				return { waitFor: async () => undefined };
			}
			if (selector === ".label-name") {
				return { getByText: (title: string) => title };
			}
			return { filter: ({ has }: { has: string }) => ({ first: () => row(has) }) };
		},
		screencast: {
			start: async ({ path: file }: { path: string }) => fs.writeFileSync(file, "video"),
			stop: async () => undefined,
		},
		screenshot: async ({ path: file }: { path: string }) => calls.push(`screenshot ${path.basename(file)}`),
		setDefaultTimeout: () => undefined,
		waitForFunction: async () => {
			if (width !== 800 || height !== 600) {
				throw new Error("timeout");
			}
		},
		waitForTimeout: async () => undefined,
	};
	const load: LoadElectron = async () =>
		({
			launch: async ({ args, env }: { args: string[]; env: Record<string, string> }) => {
				const profile = args[0]?.split("=")[1] as string;
				launches.push({
					args,
					env,
					files: fs.readdirSync(args.at(-1) as string),
					settings: JSON.parse(fs.readFileSync(path.join(profile, "User/settings.json"), "utf8")),
				});
				return {
					close: async () => calls.push("close"),
					evaluate: async () => calls.push("resize"),
					firstWindow: async () => page,
				};
			},
		}) as never;
	return { calls, launches, load };
};

const run = (config: CaptureConfig, vscode: ReturnType<typeof fakeVscode>, extra: Partial<VscodeRunOptions> = {}) =>
	runVscodeDevice({
		capturesDir: path.join(root, "captures"),
		config,
		device: "window",
		deviceConfig: config.devices.window as DeviceConfig,
		jobs: planShotJobs(config.screens, config.devices, config.themes, {}),
		journeys: planJourneyJobs(config.journeys, config.devices, {}),
		loadElectron: vscode.load,
		rawDir: path.join(root, "raw"),
		root,
		tempDir: path.join(root, "temp"),
		...extra,
	});

describe("vscode driver", () => {
	it("gives every job a new profile and workspace in its theme, and removes the profile", async () => {
		const vscode = fakeVscode();
		const block = BLOCK(", workspace: packing-list, setup: 'echo hi > made.txt', settings: { demo.model: fake }");

		const result = await run(configOf(yaml(block)), vscode);

		expect(result.shots.map((shot) => shot.file)).toStrictEqual(["window/panel.png", "window/dark/panel.png"]);
		expect(vscode.launches.map((launch) => launch.settings["workbench.colorTheme"])).toStrictEqual([
			"Default Light Modern",
			"Default Dark Modern",
		]);
		const [first] = vscode.launches as [Launch, Launch];
		expect(first.settings["demo.model"]).toBe("fake");
		expect(first.files.sort()).toStrictEqual(["README.md", "made.txt"]);
		expect(path.basename(first.args.at(-1) as string)).toBe("packing-list");
		expect(first.args).toContain("--use-inmemory-secretstorage");
		expect(first.args).toContain(`--extensionDevelopmentPath=${path.join(root, "ext")}`);
		expect(first.env).toMatchObject({ DEMO: "true", GIT_CONFIG_NOSYSTEM: "1" });
		expect(first.env.ELECTRON_RUN_AS_NODE).toBeUndefined();
		expect(fs.readFileSync(first.env.GIT_CONFIG_GLOBAL as string, "utf8")).toContain("name = Demo User");
		expect(fs.existsSync(first.args[0]?.split("=")[1] as string)).toBe(false);
		expect(vscode.calls).toContain("run Demo: Open Panel");
		expect(vscode.calls.filter((call) => call === "close").length).toBeGreaterThan(1);
	});

	it("opens nothing for `/`, and types slower in a journey than in a picture", async () => {
		const vscode = fakeVscode();
		const journey = `journeys:
  - name: tour
    steps:
      - open: "/"
      - open: "Demo: Open Panel"
    outputs:
      - { profile: web-clip, device: window, theme: light }
`;

		const result = await run(configOf(yaml(BLOCK(), journey)), vscode);

		expect(result.recordings).toHaveLength(1);
		expect(vscode.calls).toContain("type Demo: Open Panel 0");
		expect(vscode.calls).toContain("type Demo: Open Panel 40");
		expect(vscode.calls.filter((call) => call === "press F1")).toHaveLength(3);
	});

	it("fails for a command the palette does not list", async () => {
		const vscode = fakeVscode({ commands: [] });

		await expect(run(configOf(yaml(BLOCK(), "timeouts: { step: 1000 }\n")), vscode)).rejects.toThrow(
			'no command "Demo: Open Panel" in the command palette'
		);
		expect(vscode.calls).toContain("press Escape");
	});

	it("fails when the window is not the device's size", async () => {
		await expect(run(configOf(yaml(BLOCK())), fakeVscode({ shown: [700, 600] }))).rejects.toThrow(
			"window: the window is 700 x 600, the device is 800 x 600"
		);
	});

	it("says why a setup command failed", async () => {
		const block = BLOCK(", setup: 'echo broken >&2; exit 1'");

		await expect(run(configOf(yaml(block)), fakeVscode())).rejects.toThrow("vscode.setup failed: broken");
	});

	it("loads Electron from playwright-core", async () => {
		expect(await loadElectron()).toHaveProperty("launch");
	});

	it.each([
		["executable: /nowhere/Code, extension: ext", "vscode.executable not found: /nowhere/Code"],
		["extension: packing-list", "no package.json"],
		["extension: ext, workspace: missing", "vscode.workspace not found"],
		["extension: ext, workspace: packing-list", "is inside vscode.workspace"],
	])("refuses to start with %s", (keys, message) => {
		const block = keys.startsWith("executable") ? `{ ${keys} }` : `{ executable: ${path.join(root, "Code")}, ${keys} }`;
		const output = message.startsWith("is inside") ? "output: packing-list/out\n" : "";

		expect(() => preflightVscode(configOf(`${yaml(block)}${output}`), root)).toThrow(message);
	});

	it("asks for a build when the extension's main file is missing", () => {
		fs.mkdirSync(path.join(root, "unbuilt"), { recursive: true });
		fs.writeFileSync(path.join(root, "unbuilt/package.json"), JSON.stringify({ main: "./dist/extension.js" }));
		const config = configOf(yaml(BLOCK().replace("extension: ext", "extension: unbuilt")));

		expect(() => preflightVscode(config, root)).toThrow("Build the extension first");
	});

	it("accepts a built extension", () => {
		expect(() => preflightVscode(configOf(yaml(BLOCK(", workspace: packing-list"))), root)).not.toThrow();
	});

	it.each([
		["{ extension: ext, settings: { demo.apiKey: abc } }", "looks like a secret"],
		["{ extension: ext, settings: { demo.url: 'https://api.example.com' } }", '"api.example.com" is not a local address'],
		["{ extension: ext, settings: 3 }", "vscode.settings"],
		["{ extension: ../out }", "must be inside the project root"],
		["{}", "vscode.extension: is required"],
		["3", "vscode: must be a map"],
	])("rejects the block %s", (block, message) => {
		expect(() => configOf(yaml(block))).toThrow(message);
	});

	it("accepts the project itself as the extension, and a number setting whose name mentions tokens", () => {
		const config = configOf(yaml("{ extension: ., settings: { demo.maxInputTokens: 10 } }"));

		expect(config.vscode).toMatchObject({ extension: ".", settings: { "demo.maxInputTokens": 10 } });
	});
});
