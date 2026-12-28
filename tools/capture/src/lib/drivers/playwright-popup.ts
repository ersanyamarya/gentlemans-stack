/// <reference lib="dom" />
import fs from "node:fs";
import path from "node:path";
import type { Page } from "playwright-core";
import type { CaptureConfig, PopupValue } from "../config/index.ts";

/** The frame a `popup` step draws over the page. */
export const POPUP = "#capture-popup";
/** Chrome's own limits for a toolbar popup. */
const MIN = 25;
const MAX = { height: 600, width: 800 };
const SIDE_WIDTH = 360;
const SETTLE_MS = 200;
const SETTLE_TRIES = 10;
const LEADING_SLASHES = /^\/+/u;
const QUERY = /[?#]/u;

/** Every extension page that a screen or a journey draws over a web page. */
export const popupPages = (config: CaptureConfig): string[] => {
	const steps = [...config.screens.flatMap((screen) => screen.steps), ...config.journeys.flatMap((journey) => journey.steps)];
	return [...new Set(steps.flatMap((step) => ("popup" in step ? [step.popup.page.replace(LEADING_SLASHES, "")] : [])))];
};

/**
 * A web page may only frame an extension page that the manifest lists. The list is added to a copy of the built
 * extension, so the project's build stays as it is.
 */
export const stageExtension = (folder: string, pages: readonly string[], copy: string): string => {
	for (const page of pages) {
		const file = page.split(QUERY)[0] ?? "";
		if (!fs.existsSync(path.join(folder, file))) {
			throw new Error(`popup: ${file} not found in the extension`);
		}
	}
	fs.rmSync(copy, { force: true, recursive: true });
	fs.cpSync(folder, copy, { recursive: true });
	const manifestFile = path.join(copy, "manifest.json");
	const manifest = JSON.parse(fs.readFileSync(manifestFile, "utf8")) as {
		manifest_version?: number;
		web_accessible_resources?: unknown[];
	};
	const resources = pages.map((page) => page.split(QUERY)[0] as string);
	manifest.web_accessible_resources = [
		...(manifest.web_accessible_resources ?? []),
		...(manifest.manifest_version === 2 ? resources : [{ matches: ["<all_urls>"], resources }]),
	];
	fs.writeFileSync(manifestFile, JSON.stringify(manifest));
	return copy;
};

/** Runs in the page: puts the frame in place, at the largest size a popup may have. */
const addFrame = ({ side, src, width }: { side: boolean; src: string; width: number }): void => {
	document.querySelector("#capture-popup")?.remove();
	const frame = document.createElement("iframe");
	frame.id = "capture-popup";
	frame.src = src;
	const dark = matchMedia("(prefers-color-scheme: dark)").matches;
	const place = side
		? `top:0;right:0;width:${width}px;height:100%;border-left:1px solid ${dark ? "#444" : "#ddd"}`
		: "top:8px;right:8px;width:800px;height:600px;border-radius:10px;box-shadow:0 8px 32px rgb(0 0 0 / 35%)";
	frame.style.cssText = `position:fixed;z-index:2147483647;border:0;margin:0;background:${dark ? "#202124" : "#fff"};${place}`;
	// A side panel takes its room from the page; a popup lies on top of it.
	document.documentElement.style.marginRight = side ? `${width}px` : "";
	document.documentElement.append(frame);
};

/** Runs in the frame: the size the popup asks for. */
const naturalSize = (): [number, number] => {
	const root = document.documentElement;
	const before = root.style.width;
	root.style.width = "max-content";
	const { height, width } = root.getBoundingClientRect();
	root.style.width = before;
	return [Math.ceil(width), Math.ceil(height)];
};

export const showPopup = async (page: Page, extensionUrl: string, popup: PopupValue, timeoutMs: number): Promise<void> => {
	const side = popup.dock === "side";
	const src = new URL(popup.page.replace(LEADING_SLASHES, ""), extensionUrl).href;
	await page.evaluate(addFrame, { side, src, width: popup.size?.[0] ?? SIDE_WIDTH });
	const frame = await (await page.waitForSelector(POPUP, { timeout: timeoutMs })).contentFrame();
	if (frame === null) {
		throw new Error(`popup "${popup.page}" did not load`);
	}
	await frame.waitForURL(src, { timeout: timeoutMs, waitUntil: "load" }).catch(() => {
		throw new Error(`popup "${popup.page}" did not load`);
	});
	if (side) {
		return;
	}
	let [width, height] = popup.size ?? [0, 0];
	if (popup.size === undefined) {
		// A popup often fills itself in after it loads: wait until its size holds still.
		for (let tries = 0; tries < SETTLE_TRIES; tries += 1) {
			// biome-ignore lint/performance/noAwaitInLoops: one look after the other
			await page.waitForTimeout(SETTLE_MS);
			const [nextWidth, nextHeight] = await frame.evaluate(naturalSize);
			const settled = nextWidth === width && nextHeight === height;
			[width, height] = [nextWidth, nextHeight];
			if (settled) {
				break;
			}
		}
	}
	const clamp = (value: number, max: number): number => Math.min(max, Math.max(MIN, value));
	await page.evaluate(
		([wide, high]) => {
			const element = document.querySelector<HTMLElement>("#capture-popup");
			if (element !== null) {
				element.style.width = `${wide}px`;
				element.style.height = `${high}px`;
			}
		},
		[clamp(width, MAX.width), clamp(height, MAX.height)]
	);
};
