import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { DeviceKind } from "./device-frame.ts";
import { deviceFrame, heightPerWidth, screenShare, widthForHeight } from "./device-frame.ts";
import { FRAMES, frameFor, framePage, planFrames } from "./frame.ts";

const shot = (device: string, kind: string, width: number, height: number) => ({
	device,
	file: `${device}/a.png`,
	height,
	kind,
	theme: "light" as const,
	width,
});

describe("deviceFrame", () => {
	const kinds = Object.values(FRAMES) as DeviceKind[];

	it.each(kinds)("draws %s around the screenshot", (kind) => {
		const html = deviceFrame("data:shot", { aspect: 2, kind, left: 10, tiltDeg: 3, top: 20, width: 400 });

		expect(html).toContain('src="data:shot"');
		expect(html).toContain("left:10px;top:20px;width:400px");
		expect(html).toContain("rotate(3deg)");
	});

	it.each(kinds)("sizes %s from the screenshot, so it is not cropped", (kind) => {
		const width = 1000;
		const screen = width * screenShare(kind);

		expect(widthForHeight(kind, 2, width * heightPerWidth(kind, 2))).toBeCloseTo(width);
		expect(heightPerWidth(kind, 2) * width).toBeGreaterThanOrEqual(screen * 2 - 0.001);
		expect(heightPerWidth(kind, 2) - heightPerWidth(kind, 1)).toBeCloseTo(screenShare(kind));
	});
});

describe("frameFor", () => {
	it.each([
		["flutter", "iphone", "ios-simulator", 1206, 2622, "iphone"],
		["flutter", "ipad", "ios-simulator", 2064, 2752, "ipad"],
		["flutter", "duo", "ios-simulator", 1854, 1300, "duo"],
		["flutter", "duo-closed", "ios-simulator", 935, 1340, "duo-closed"],
		["maestro", "phone", "android-emulator", 1080, 2400, "android"],
		["maestro", "tablet", "android-emulator", 1600, 2560, "android-tablet"],
		["maestro", "tv", "android-emulator", 1920, 1080, "tv"],
		["playwright", "browser", "browser", 2560, 1600, "browser"],
		["vscode", "window", "browser", 2560, 1600, "mac"],
		["harness", "window", "offscreen", 1000, 1520, "mac"],
		["vhs", "term", "terminal", 2468, 1212, "terminal"],
	])("%s %s (%s %ix%i) gets %s", (driver, device, kind, width, height, expected) => {
		expect(frameFor(driver, shot(device, kind, width, height))).toBe(expected);
	});

	it("has no frame for a kind it does not know", () => {
		expect(frameFor("x", shot("a", "hologram", 1, 1))).toBeUndefined();
	});
});

describe("planFrames and framePage", () => {
	let dir: string;
	const picture = async (file: string, alpha: number) => {
		fs.mkdirSync(path.dirname(file), { recursive: true });
		await sharp({ create: { background: { alpha, b: 0, g: 0, r: 0 }, channels: 4, height: 100, width: 200 } })
			.png()
			.toFile(file);
		return file;
	};
	const writeIndex = (kind: string) =>
		fs.writeFileSync(
			path.join(dir, "captures", "index.json"),
			JSON.stringify({ driver: "vhs", screenshots: [{ ...shot("term", kind, 200, 100), theme: "dark" }] })
		);

	beforeEach(() => {
		dir = fs.mkdtempSync(path.join(os.tmpdir(), "frame-"));
		fs.mkdirSync(path.join(dir, "captures"));
	});
	afterEach(() => fs.rmSync(dir, { force: true, recursive: true }));

	it("frames what a captures folder lists, into a sibling folder", () => {
		writeIndex("terminal");

		expect(planFrames([path.join(dir, "captures")], {})).toEqual([
			{
				frame: "terminal",
				input: path.join(dir, "captures", "term/a.png"),
				output: path.join(dir, "framed", "term/a.png"),
				theme: "dark",
			},
		]);
	});

	it("says what to pass when it cannot choose", async () => {
		const file = await picture(path.join(dir, "a.png"), 1);

		expect(() => planFrames([file], {})).toThrow("--frame=<name> is needed");
		expect(() => planFrames([dir], {})).toThrow("has no index.json");
		expect(() => planFrames([path.join(dir, "no.png")], {})).toThrow("does not exist");
		writeIndex("hologram");
		expect(() => planFrames([path.join(dir, "captures")], {})).toThrow("No frame");
	});

	it("draws the picture at its own pixel size", async () => {
		const input = await picture(path.join(dir, "a.png"), 1);
		const [job] = planFrames([input], { frame: "terminal" });
		const page = await framePage(job as NonNullable<typeof job>);

		expect(page?.width).toBe(240);
		expect(page?.html).toContain("width:200px");
	});

	it("leaves a picture that already has a window alone", async () => {
		const input = await picture(path.join(dir, "a.png"), 0);
		const [job] = planFrames([input], { frame: "mac" });

		expect(await framePage(job as NonNullable<typeof job>)).toBeUndefined();
	});
});
