// biome-ignore-all lint/suspicious/useAwait: the fake page has the async methods of the real one
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { CaptureConfig } from "../config/index.ts";
import { loadConfig } from "../config/index.ts";
import { popupPages, showPopup, stageExtension } from "./playwright-popup.ts";
import type { StepContext } from "./playwright-steps.ts";
import { runStep } from "./playwright-steps.ts";

let root = "";

beforeAll(() => {
	root = fs.mkdtempSync(path.join(os.tmpdir(), "capture-popup-"));
	fs.mkdirSync(path.join(root, "ext"));
	fs.writeFileSync(path.join(root, "ext/popup.html"), "<p>made up</p>");
});

afterEach(() => {
	vi.unstubAllGlobals();
});

afterAll(() => {
	fs.rmSync(root, { force: true, recursive: true });
});

const manifest = (value: object): void => fs.writeFileSync(path.join(root, "ext/manifest.json"), JSON.stringify(value));

const configOf = (steps: string, playwright = "{ extension: ext }", driver = "playwright"): CaptureConfig => {
	const file = path.join(root, "capture.yaml");
	fs.writeFileSync(
		file,
		`version: 1
app: ext
driver: ${driver}
playwright: ${playwright}
demo: { method: fakes, wipesAppData: false }
devices:
  browser: { kind: browser, size: [800, 600] }
screens:
  - name: popup
    open: "/"
    steps:
${steps}
`
	);
	return loadConfig(file, root, "capture.yaml");
};

type Style = Record<string, string>;

/** A page with a `document` for the functions that run in it, and a frame whose size is `sizes` in turn. */
const fakePage = (behaviour: { dark?: boolean; frame?: boolean; loads?: boolean; sizes?: [number, number][] } = {}) => {
	const frame = { id: "", src: "", style: { cssText: "" } as Style };
	const html = { append: vi.fn(), style: {} as Style };
	vi.stubGlobal("document", {
		createElement: () => frame,
		documentElement: html,
		querySelector: () => (frame.id === "" ? null : { remove: vi.fn(), style: frame.style }),
	});
	vi.stubGlobal("matchMedia", () => ({ matches: behaviour.dark === true }));
	const sizes = behaviour.sizes ?? [[300, 200]];
	let looks = 0;
	const contentFrame = {
		evaluate: async () => {
			looks += 1;
			return sizes[Math.min(looks, sizes.length) - 1];
		},
		waitForURL: async () => {
			if (behaviour.loads === false) {
				throw new Error("timeout");
			}
		},
	};
	const page = {
		evaluate: async (script: (value: unknown) => unknown, value: unknown) => script(value),
		waitForSelector: async () => ({ contentFrame: async () => (behaviour.frame === false ? null : contentFrame) }),
		waitForTimeout: async () => undefined,
	};
	return { frame, html, looks: () => looks, page: page as never };
};

describe("popup config", () => {
	it("takes a page name, or a map with a side and a size", () => {
		const config = configOf("      - popup: popup.html\n      - popup: { page: /side.html, dock: side, size: [300, 400] }");

		expect(config.screens[0]?.steps).toStrictEqual([
			{ popup: { page: "popup.html" } },
			{ popup: { dock: "side", page: "/side.html", size: [300, 400] } },
		]);
		expect(popupPages(config)).toStrictEqual(["popup.html", "side.html"]);
	});

	it.each([
		["      - popup: { page: popup.html, dock: left }", 'must be "side"'],
		["      - popup: { page: popup.html, size: [300] }", "use [width, height]"],
		["      - popup: { page: popup.html, size: [900, 400] }", "size[0]"],
		["      - popup: { dock: side }", "page"],
	])("rejects %s", (step, message) => {
		expect(() => configOf(step)).toThrow(message);
	});

	it("needs an extension", () => {
		expect(() => configOf("      - popup: popup.html", '{ baseUrl: "http://localhost:1" }')).toThrow("needs playwright.extension");
	});
});

describe("stageExtension", () => {
	it.each([
		[3, [{ matches: ["<all_urls>"], resources: ["popup.html"] }]],
		[2, ["popup.html"]],
	])("lists the pages in a copy of a version %i manifest and leaves the build alone", (version, expected) => {
		manifest({ manifest_version: version });

		const copy = stageExtension(path.join(root, "ext"), ["popup.html?tab=1"], path.join(root, "copy"));

		expect(JSON.parse(fs.readFileSync(path.join(copy, "manifest.json"), "utf8")).web_accessible_resources).toStrictEqual(expected);
		expect(fs.existsSync(path.join(copy, "popup.html"))).toBe(true);
		expect(fs.readFileSync(path.join(root, "ext/manifest.json"), "utf8")).not.toContain("web_accessible");
	});

	it("names a page the extension does not have", () => {
		expect(() => stageExtension(path.join(root, "ext"), ["gone.html"], path.join(root, "copy"))).toThrow(
			"popup: gone.html not found in the extension"
		);
	});
});

const EXTENSION = "chrome-extension://abc/";

describe("showPopup", () => {
	it("draws the popup at the size it settles on, within Chrome's limits", async () => {
		const fake = fakePage({
			sizes: [
				[10, 100],
				[900, 700],
				[900, 700],
			],
		});

		await showPopup(fake.page, EXTENSION, { page: "/popup.html" }, 1000);

		expect(fake.frame.src).toBe("chrome-extension://abc/popup.html");
		expect(fake.frame.style).toMatchObject({ height: "600px", width: "800px" });
		expect(fake.frame.style.cssText).toContain("background:#fff");
		expect(fake.looks()).toBe(3);
		expect(fake.html.style.marginRight).toBe("");
	});

	it("never goes under the smallest popup, and follows the dark theme", async () => {
		const fake = fakePage({ dark: true, sizes: [[1, 1]] });

		await showPopup(fake.page, EXTENSION, { page: "popup.html" }, 1000);

		expect(fake.frame.style).toMatchObject({ height: "25px", width: "25px" });
		expect(fake.frame.style.cssText).toContain("background:#202124");
	});

	it("takes a given size without measuring", async () => {
		const fake = fakePage();

		await showPopup(fake.page, EXTENSION, { page: "popup.html", size: [320, 240] }, 1000);

		expect(fake.frame.style).toMatchObject({ height: "240px", width: "320px" });
		expect(fake.looks()).toBe(0);
	});

	it.each([
		[undefined, "360px"],
		[[420, 600] as [number, number], "420px"],
	])("docks a side panel and takes its width from the page (%j)", async (size, width) => {
		const fake = fakePage();

		await showPopup(fake.page, EXTENSION, { dock: "side", page: "popup.html", ...(size ? { size } : {}) }, 1000);

		expect(fake.html.style.marginRight).toBe(width);
		expect(fake.frame.style.cssText).toContain(`width:${width};height:100%`);
		expect(fake.looks()).toBe(0);
	});

	it.each([{ frame: false }, { loads: false }])("fails when the popup does not load (%j)", async (behaviour) => {
		await expect(showPopup(fakePage(behaviour).page, EXTENSION, { page: "popup.html" }, 1000)).rejects.toThrow(
			'popup "popup.html" did not load'
		);
	});
});

describe("steps with a popup open", () => {
	/** `counts` is how many visible elements the popup and the page each have. */
	const roots = (counts: [number, number], focus: { page: boolean; popup: boolean }) => {
		const clicks: string[] = [];
		const typed: string[] = [];
		const place = (name: string, count: number) => ({
			getByText: () => ({
				filter: () => ({
					count: async () => count,
					nth: (index: number) => ({ click: async () => clicks.push(`${name} ${index}`) }),
				}),
			}),
		});
		const page = {
			...place("page", counts[1]),
			evaluate: async () => focus.page,
			frameLocator: () => ({ ...place("popup", counts[0]), locator: () => ({ evaluate: async () => focus.popup }) }),
			keyboard: { type: async (text: string) => typed.push(text) },
			waitForTimeout: async () => undefined,
		};
		const context: StepContext = { journey: false, page: page as never, popup: true, timeoutMs: 0 };
		return { clicks, context, typed };
	};

	it.each([
		[[1, 0], undefined, "popup 0"],
		[[0, 1], undefined, "page 0"],
		[[2, 2], 1, "popup 1"],
		[[2, 2], 2, "page 0"],
	] as const)("finds a target in the popup, then in the page (%j, nth %s)", async (counts, nth, clicked) => {
		const fake = roots([counts[0], counts[1]], { page: false, popup: false });

		await runStep(fake.context, { tap: { text: "Save", ...(nth === undefined ? {} : { nth }) } });

		expect(fake.clicks).toStrictEqual([clicked]);
	});

	it("does not pick between the popup and the page on its own", async () => {
		const fake = roots([1, 1], { page: false, popup: false });

		await expect(runStep(fake.context, { tap: { text: "Save" } })).rejects.toThrow('2 elements have text "Save"');
	});

	it("types into a field focused inside the popup", async () => {
		const fake = roots([0, 0], { page: false, popup: true });

		await runStep(fake.context, { type: { text: "hello" } });

		expect(fake.typed).toStrictEqual(["hello"]);
	});

	it("looks in the popup once one is drawn", async () => {
		const fake = fakePage();
		const context: StepContext = { extensionUrl: EXTENSION, journey: false, page: fake.page, timeoutMs: 0 };

		await runStep(context, { popup: { page: "popup.html" } });

		expect(context.popup).toBe(true);
		expect(fake.frame.src).toBe("chrome-extension://abc/popup.html");
	});

	it("needs an extension to draw one", async () => {
		const { context } = roots([0, 0], { page: false, popup: false });

		await expect(runStep(context, { popup: { page: "popup.html" } })).rejects.toThrow("popup needs an extension");
	});
});
