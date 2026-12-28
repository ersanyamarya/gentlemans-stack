// biome-ignore-all lint/suspicious/useAwait: the fake browser has the async methods of the real one
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { planShotJobs } from "../checks.ts";
import type { CaptureConfig, DeviceConfig } from "../config/index.ts";
import { loadConfig } from "../config/index.ts";
import { planJourneyJobs } from "../video/journeys.ts";
import type { LoadChromium, PlaywrightRunOptions } from "./playwright.ts";
import { loadChromium, preflightPlaywright, runPlaywrightDevice } from "./playwright.ts";
import { playwrightKey } from "./playwright-steps.ts";

let root = "";

const PAGE_CALLS = /^(?<call>context|goto|seed|screenshot)/u;
const PLAYWRIGHT_LINE = /^playwright: .*\n/mu;

beforeAll(() => {
	root = fs.mkdtempSync(path.join(os.tmpdir(), "capture-playwright-"));
	fs.mkdirSync(path.join(root, "ext"));
	fs.writeFileSync(path.join(root, "ext/manifest.json"), "{}");
	fs.writeFileSync(path.join(root, "feed.html"), "<p>made up</p>");
	fs.writeFileSync(path.join(root, "seed.js"), "localStorage.setItem('a', '1')");
});

afterEach(() => {
	vi.unstubAllGlobals();
});

afterAll(() => {
	fs.rmSync(root, { force: true, recursive: true });
});

const yaml = (body: {
	journey?: string;
	playwright?: string;
	seed?: boolean;
	steps?: string;
	open?: string;
	timeouts?: string;
}): string => `version: 1
app: web
driver: playwright
playwright: ${body.playwright ?? '{ baseUrl: "http://localhost:4200" }'}
demo:
  method: storage
  wipesAppData: false
${body.seed ? "  seed: seed.js\n" : ""}devices:
  browser: { kind: browser, size: [400, 300] }
themes: [light, dark]
${body.timeouts ?? ""}screens:
  - name: home
    open: "${body.open ?? "/"}"
    waitMs: 0
${body.steps ? `    steps:\n${body.steps}` : ""}
${body.journey ?? ""}`;

const configOf = (text: string): CaptureConfig => {
	const file = path.join(root, "capture.yaml");
	fs.writeFileSync(file, text);
	return loadConfig(file, root, "capture.yaml");
};

type Element = { count?: number };

/** A browser that records what was asked of it. `elements` says how many visible elements each target finds. */
const fakeBrowser = (
	behaviour: {
		elements?: Record<string, Element>;
		executable?: string;
		focused?: boolean;
		scroll?: { moves?: boolean; page?: boolean };
		seedError?: string;
		status?: number;
		gotoError?: string;
		worker?: boolean;
		hang?: boolean;
	} = {}
) => {
	const calls: string[] = [];
	let routeHandler: ((route: unknown) => Promise<void>) | undefined;

	const area = () => {
		let top = 0;
		return {
			clientHeight: 10,
			scrollBy: ({ top: by }: { top: number }) => {
				top += behaviour.scroll?.moves === false ? 0 : by;
			},
			get scrollHeight() {
				return 100;
			},
			get scrollTop() {
				return top;
			},
		};
	};

	const stubPage = (): void => {
		const scrolls = behaviour.scroll?.page === false ? { clientHeight: 10, scrollHeight: 10 } : area();
		vi.stubGlobal("getComputedStyle", () => ({ overflowY: "visible" }));
		vi.stubGlobal("document", {
			activeElement: behaviour.focused
				? { getAttribute: () => null, shadowRoot: { activeElement: { getAttribute: () => null, tagName: "TEXTAREA" } } }
				: null,
			addEventListener: (_name: string, listener: () => void) => listener(),
			createElement: () => ({}),
			fonts: { ready: Promise.resolve() },
			head: { append: () => calls.push("style") },
			querySelectorAll: () => [],
			scrollingElement: scrolls,
		});
	};

	const element = (name: string) => ({
		click: async () => {
			calls.push(`click ${name}`);
		},
		elementHandle: async () => ({
			evaluate: async (fn: (node: unknown, value: unknown) => unknown, value: unknown) => fn(area(), value),
		}),
		evaluate: async (fn: (node: unknown, value: unknown) => unknown, value: unknown) =>
			fn(
				{
					scrollIntoView: () => calls.push(`into view ${name}`),
				},
				value
			),
		fill: async () => {
			calls.push(`fill ${name}`);
		},
	});

	const locator = (kind: string, value: string) => ({
		filter: () => ({
			count: async () => behaviour.elements?.[`${kind}:${value}`]?.count ?? 1,
			nth: (index: number) => element(`${kind}:${value}[${index}]`),
		}),
	});

	const page = () => ({
		evaluate: async (fn: string | ((value?: unknown) => unknown), value?: unknown) => {
			if (typeof fn === "string") {
				if (behaviour.seedError) {
					throw new Error(behaviour.seedError);
				}
				calls.push(`seed ${fn}`);
				return;
			}
			stubPage();
			return fn(value);
		},
		getByLabel: (value: string) => locator("label", value),
		getByTestId: (value: string) => locator("id", value),
		getByText: (value: string) => locator("text", value),
		goto: async (url: string) => {
			calls.push(`goto ${url}`);
			if (behaviour.gotoError) {
				throw new Error(behaviour.gotoError);
			}
			return { status: () => behaviour.status ?? 200 };
		},
		keyboard: {
			press: async (key: string) => {
				calls.push(`press ${key}`);
			},
			type: async (text: string, options: { delay: number }) => {
				calls.push(`type ${text} ${options.delay}`);
			},
		},
		screencast: {
			start: async (options: { path: string; size: { height: number; width: number } }) => {
				calls.push(`film ${options.size.width}x${options.size.height}`);
			},
			stop: async () => {
				calls.push("stop film");
			},
		},
		screenshot: async (options: { path: string }) => {
			calls.push(`screenshot ${path.basename(path.dirname(options.path))}/${path.basename(options.path)}`);
		},
		waitForTimeout: async (ms: number) => {
			calls.push(`wait ${ms}`);
			if (behaviour.hang) {
				await new Promise((_resolve, reject) => setTimeout(() => reject(new Error("closed")), 30));
			}
		},
	});

	const context = () => ({
		addInitScript: async (fn: (css: string) => void, css: string) => {
			stubPage();
			fn(css);
		},
		close: async () => {
			calls.push("close context");
		},
		newPage: async () => page(),
		pages: () => [],
		route: async (_pattern: string, handler: (route: unknown) => Promise<void>) => {
			routeHandler = handler;
		},
		serviceWorkers: () => (behaviour.worker === false ? [] : [{ url: () => "chrome-extension://abc/sw.js" }]),
		setDefaultTimeout: () => undefined,
		waitForEvent: async () => {
			throw new Error("timeout");
		},
	});

	const chromium = {
		executablePath: () => behaviour.executable ?? process.execPath,
		launch: async () => ({
			close: async () => {
				calls.push("close browser");
			},
			newContext: async (options: { colorScheme: string }) => {
				calls.push(`context ${options.colorScheme}`);
				return context();
			},
		}),
		launchPersistentContext: async (_profile: string, options: { args: string[]; colorScheme: string }) => {
			calls.push(`extension ${options.colorScheme} ${options.args.filter((arg) => arg.includes("load-extension")).length}`);
			return context();
		},
	};

	return {
		calls,
		load: (async () => chromium) as unknown as LoadChromium,
		route: async (url: string): Promise<string> => {
			let outcome = "";
			await routeHandler?.({
				abort: async () => {
					outcome = "abort";
				},
				continue: async () => {
					outcome = "continue";
				},
				fulfill: async (answer: { path: string }) => {
					outcome = `fulfill ${path.basename(answer.path)}`;
				},
				request: () => ({ url: () => url }),
			});
			return outcome;
		},
	};
};

const run = (config: CaptureConfig, browser: ReturnType<typeof fakeBrowser>, extra: Partial<PlaywrightRunOptions> = {}) =>
	runPlaywrightDevice({
		capturesDir: path.join(root, "captures"),
		config,
		device: "browser",
		deviceConfig: config.devices.browser as DeviceConfig,
		jobs: planShotJobs(config.screens, config.devices, config.themes, {}),
		journeys: planJourneyJobs(config.journeys, config.devices, {}),
		load: browser.load,
		rawDir: path.join(root, "raw"),
		root,
		tempDir: path.join(root, "temp"),
		...extra,
	});

describe("playwright driver", () => {
	it("opens each screen in its own context, light and dark, and reports the pictures", async () => {
		const browser = fakeBrowser();
		const result = await run(configOf(yaml({ seed: true })), browser);

		expect(result.shots.map((shot) => [shot.theme, shot.file])).toStrictEqual([
			["light", "browser/home.png"],
			["dark", "browser/dark/home.png"],
		]);
		expect(browser.calls.filter((call) => PAGE_CALLS.test(call)).slice(0, 5)).toStrictEqual([
			"context light",
			"goto http://localhost:4200/",
			"seed localStorage.setItem('a', '1')",
			"goto http://localhost:4200/",
			"screenshot browser/home.png",
		]);
		expect(browser.calls).toContain("style");
		expect(browser.calls.at(-1)).toBe("close browser");
	});

	it("runs every step, and films a journey at the device's full size", async () => {
		const browser = fakeBrowser({ focused: true });
		const config = configOf(
			yaml({
				journey: `journeys:
  - name: tour
    steps:
      - open: /
      - tap: { id: add }
      - type: plain
      - type: { text: named, into: { label: Title } }
      - press: cmd-shift-p
      - scroll: { by: 20 }
      - scroll: { by: 20, in: { text: List } }
      - scroll: { to: { text: End } }
      - waitFor: { text: Done }
      - wait: 5
      - open: /next
    outputs:
      - { profile: web-clip, device: browser, theme: light }
`,
			})
		);
		const result = await run(config, browser);

		expect(result.recordings).toHaveLength(1);
		expect(result.recordings[0]?.recording.file).toBe(path.join(root, "raw/browser-j1.webm"));
		expect(browser.calls).toEqual(
			expect.arrayContaining([
				"film 800x600",
				"click id:add[0]",
				"type plain 60",
				"click label:Title[0]",
				"fill label:Title[0]",
				"type named 60",
				"press Meta+Shift+p",
				"into view text:End[0]",
				"goto http://localhost:4200/next",
				"wait 500",
				"stop film",
			])
		);
	});

	it.each([
		["- tap: { id: gone }", { "id:gone": { count: 0 } }, 'step 1 (tap): no element with id "gone" within 1000 ms'],
		["- tap: { text: Two }", { "text:Two": { count: 2 } }, 'step 1 (tap): 2 elements have text "Two"; add nth'],
		[
			"- tap: { label: Two, nth: 4 }",
			{ "label:Two": { count: 2 } },
			'step 1 (tap): only 2 elements have label "Two", so nth 4 does not exist',
		],
		["- type: hello", {}, "step 1 (type): nothing is focused to type into"],
	])("names the screen and the step when %s fails", async (step, elements, message) => {
		const config = configOf(yaml({ steps: `      ${step}`, timeouts: "timeouts: { step: 1000 }\n" }));

		await expect(run(config, fakeBrowser({ elements }))).rejects.toThrow(`browser/light/home, ${message}`);
	});

	it.each([
		[{ moves: false }, "scroll did not move"],
		[{ page: false }, "nothing to scroll"],
	])("fails a scroll that does nothing (%o)", async (scroll, message) => {
		const config = configOf(yaml({ steps: "      - scroll: { by: 10 }" }));

		await expect(run(config, fakeBrowser({ scroll }))).rejects.toThrow(`step 1 (scroll): ${message}`);
	});

	it.each([
		[{ status: 404 }, 'browser/light/home, open: cannot open "/": status 404'],
		[{ gotoError: "net::ERR_CONNECTION_REFUSED" }, 'browser/light/home, open: cannot open "/": net::ERR_CONNECTION_REFUSED'],
	])("fails a page that does not open (%o)", async (behaviour, message) => {
		await expect(run(configOf(yaml({})), fakeBrowser(behaviour))).rejects.toThrow(message);
	});

	it("says when the seed script fails", async () => {
		await expect(run(configOf(yaml({ seed: true })), fakeBrowser({ seedError: "boom" }))).rejects.toThrow(
			"browser/light/home: demo.seed failed: boom"
		);
	});

	it("loads an extension, opens its pages, and serves routes while blocking the rest of the network", async () => {
		const browser = fakeBrowser();
		const lines: string[] = [];
		const config = configOf(
			yaml({
				open: "options.html",
				playwright: '{ extension: ext, routes: { "https://example.test/feed": feed.html } }',
				seed: true,
				steps: '      - open: "https://example.test/feed"',
			})
		);
		await run(config, browser, { log: (line) => lines.push(line) });

		expect(browser.calls).toEqual(
			expect.arrayContaining([
				"extension light 1",
				"extension dark 1",
				"goto chrome-extension://abc/manifest.json",
				"goto chrome-extension://abc/options.html",
				"goto https://example.test/feed",
			])
		);
		expect(await browser.route("https://example.test/feed#top")).toBe("fulfill feed.html");
		expect(await browser.route("https://tracker.example.com/x")).toBe("abort");
		expect(await browser.route("https://tracker.example.com/x")).toBe("abort");
		expect(await browser.route("http://localhost:4200/api")).toBe("continue");
		expect(await browser.route("chrome-extension://abc/options.html")).toBe("continue");
		expect(lines).toStrictEqual([
			"blocked a request to https://tracker.example.com/x; list it in playwright.routes to serve it from disk",
		]);
	});

	it("needs a service worker to find the extension", async () => {
		const config = configOf(yaml({ open: "options.html", playwright: "{ extension: ext }" }));

		await expect(run(config, fakeBrowser({ worker: false }))).rejects.toThrow("the extension has no service worker");
	});

	it("stops at the overall time limit", async () => {
		const config = configOf(yaml({ timeouts: "timeouts: { overall: 1000 }\n" }));
		config.timeouts.overall = 5;

		await expect(run(config, fakeBrowser({ hang: true }))).rejects.toThrow("browser: not finished within 5 ms (timeouts.overall)");
	});

	it("stops when the run is aborted", async () => {
		const controller = new AbortController();
		controller.abort();

		await expect(run(configOf(yaml({})), fakeBrowser({ hang: true }), { signal: controller.signal })).rejects.toMatchObject({
			name: "AbortError",
		});
	});

	it("refuses a browser device without a size", async () => {
		await expect(run(configOf(yaml({})), fakeBrowser(), { deviceConfig: { kind: "browser" } })).rejects.toThrow(
			"browser: a browser device needs a size"
		);
	});
});

describe("playwright preflight", () => {
	const extension = () => configOf(yaml({ open: "options.html", playwright: "{ extension: ext }" }));

	it("passes when the browser and every file are there", async () => {
		await expect(preflightPlaywright(configOf(yaml({ seed: true })), root, fakeBrowser().load)).resolves.toBeUndefined();
	});

	it("gives the install command when Chromium is missing", async () => {
		await expect(preflightPlaywright(extension(), root, fakeBrowser({ executable: "/nope" }).load)).rejects.toThrow(
			"Chromium is not installed. Run: npx playwright-core install chromium"
		);
	});

	it.each([
		["extension", (config: CaptureConfig) => Object.assign(config.playwright as object, { extension: "none" }), "no manifest.json"],
		[
			"route",
			(config: CaptureConfig) => Object.assign(config.playwright as object, { routes: { "https://a.test/": "none.html" } }),
			"playwright.routes: file not found",
		],
		["seed", (config: CaptureConfig) => Object.assign(config.demo, { seed: "none.js" }), "demo.seed not found"],
	])("names a missing %s file", async (_name, change, message) => {
		const config = extension();
		change(config);

		await expect(preflightPlaywright(config, root, fakeBrowser().load)).rejects.toThrow(message);
	});

	it("refuses an output folder inside the extension", async () => {
		const config = extension();
		config.output = "ext/shots";

		await expect(preflightPlaywright(config, root, fakeBrowser().load)).rejects.toThrow(
			'output "ext/shots" is inside playwright.extension'
		);
	});

	it("loads playwright-core only when asked", async () => {
		expect((await loadChromium()).executablePath).toBeTypeOf("function");
	});
});

describe("playwright configuration", () => {
	it.each([
		[{ playwright: "{}" }, "playwright.baseUrl: is required"],
		[{ playwright: '{ baseUrl: "http://localhost:1", extension: "../out" }' }, "playwright.extension"],
		[{ playwright: '{ baseUrl: "http://localhost:1", routes: [] }' }, "playwright.routes: must be a map"],
		[{ playwright: '{ baseUrl: "http://localhost:1", routes: { "file:///x": feed.html } }' }, "must be an http or https URL"],
		[{ playwright: '{ baseUrl: "http://localhost:1", routes: { "https://a.test/": "../x" } }' }, "must be inside the project root"],
		[{ open: "options.html" }, 'screens[0].open: must start with "/"'],
		[{ open: "https://a.test/" }, "or be a URL listed in playwright.routes"],
		[{ steps: '      - open: "https://a.test/"' }, "or be a URL listed in playwright.routes"],
	])("rejects %o", (body, message) => {
		expect(() => configOf(yaml(body))).toThrow(message);
	});

	it("allows demo.seed for a browser only, inside the project", () => {
		expect(() => configOf(yaml({}).replace("driver: playwright", "driver: flutter").replace(PLAYWRIGHT_LINE, ""))).not.toThrow(
			"demo.seed"
		);
		expect(() => configOf(yaml({ seed: true }).replace("seed: seed.js", "seed: ../seed.js"))).toThrow(
			"must be inside the project root"
		);
		expect(() =>
			configOf(yaml({ seed: true }).replace("driver: playwright", "driver: flutter").replace(PLAYWRIGHT_LINE, ""))
		).toThrow('demo.seed: only for driver "playwright"');
	});

	it("writes keys the way the browser names them", () => {
		expect(["escape", "cmd-3", "ctrl-alt-f5", "shift-minus", "space"].map(playwrightKey)).toStrictEqual([
			"Escape",
			"Meta+3",
			"Control+Alt+F5",
			"Shift+-",
			"Space",
		]);
		expect(() => playwrightKey("nope")).toThrow('unknown key "nope"');
	});
});
