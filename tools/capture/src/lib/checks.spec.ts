import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { CaptureIndex, CheckShot, ScreenRule } from "./checks.ts";
import { checkCaptures, planShotJobs, readIndex } from "./checks.ts";
import type { DeviceConfig, ScreenConfig } from "./config/index.ts";
import { PROTOCOL_VERSION } from "./protocol.ts";

const PATTERN_1 = /^[0-9a-f]{64}$/u;

const W = 400;
const H = 600;
const device: DeviceConfig = { kind: "offscreen", scale: 2, size: [200, 300] };

let base = "";

beforeAll(() => {
	base = fs.mkdtempSync(path.join(os.tmpdir(), "capture-checks-"));
});

afterAll(() => {
	fs.rmSync(base, { force: true, recursive: true });
});

let counter = 0;
const freshCaptures = (): string => {
	counter += 1;
	const dir = path.join(base, `captures-${counter}`);
	fs.mkdirSync(dir, { recursive: true });
	return dir;
};

/** A picture whose pixels depend on `seed`, so two seeds never give the same picture. */
const patterned = async (file: string, seed: number, width = W, height = H): Promise<void> => {
	fs.mkdirSync(path.dirname(file), { recursive: true });
	const data = Buffer.alloc(width * height * 4);
	for (let y = 0; y < height; y += 1) {
		for (let x = 0; x < width; x += 1) {
			const offset = (y * width + x) * 4;
			data[offset] = (x * seed) % 256;
			data[offset + 1] = (y * (seed + 3)) % 256;
			data[offset + 2] = ((x + y) * seed) % 256;
			data[offset + 3] = 255;
		}
	}
	await sharp(data, { raw: { channels: 4, height, width } })
		.png()
		.toFile(file);
};

/** A picture of one colour, which the blank check must reject. */
const solid = async (file: string, rgb: [number, number, number], width = W, height = H, topRows = 0): Promise<void> => {
	fs.mkdirSync(path.dirname(file), { recursive: true });
	const data = Buffer.alloc(width * height * 4);
	for (let y = 0; y < height; y += 1) {
		for (let x = 0; x < width; x += 1) {
			const offset = (y * width + x) * 4;
			const colour = y < topRows ? [200, 10, 10] : rgb;
			data[offset] = colour[0] ?? 0;
			data[offset + 1] = colour[1] ?? 0;
			data[offset + 2] = colour[2] ?? 0;
			data[offset + 3] = 255;
		}
	}
	await sharp(data, { raw: { channels: 4, height, width } })
		.png()
		.toFile(file);
};

const shot = (overrides: Partial<CheckShot> & Pick<CheckShot, "name" | "theme">): CheckShot => ({
	device: "window",
	deviceConfig: device,
	file: `window/${overrides.theme === "dark" ? "dark/" : ""}${overrides.name}.png`,
	sameAs: [],
	sameInThemes: false,
	...overrides,
});

const options = (capturesDir: string, shots: CheckShot[], rest: Partial<Parameters<typeof checkCaptures>[0]> = {}) => ({
	app: "demo",
	capturesDir,
	driver: "harness" as const,
	filtered: false,
	finishedAt: "2026-01-01T00:00:00.000Z",
	protocol: PROTOCOL_VERSION,
	shots,
	startedAt: "2026-01-01T00:00:00.000Z",
	tool: "test",
	...rest,
});

const fourShots = (): CheckShot[] => [
	shot({ name: "home", theme: "light" }),
	shot({ name: "settings", theme: "light" }),
	shot({ name: "home", theme: "dark" }),
	shot({ name: "settings", theme: "dark" }),
];

const writeFour = async (dir: string): Promise<void> => {
	await patterned(path.join(dir, "window", "home.png"), 2);
	await patterned(path.join(dir, "window", "settings.png"), 5);
	await patterned(path.join(dir, "window", "dark", "home.png"), 7);
	await patterned(path.join(dir, "window", "dark", "settings.png"), 11);
};

describe("checkCaptures", () => {
	it("passes good pictures, writes index.json with their sizes and hashes", async () => {
		const dir = freshCaptures();
		await writeFour(dir);
		const result = await checkCaptures(options(dir, fourShots()));
		expect(result.failures).toEqual([]);
		const written = readIndex(dir);
		expect(written).not.toBeNull();
		expect(written?.screenshots.map((record) => `${record.theme}/${record.screen}`)).toEqual([
			"dark/home",
			"dark/settings",
			"light/home",
			"light/settings",
		]);
		for (const record of written?.screenshots ?? []) {
			expect(record).toMatchObject({ height: H, kind: "offscreen", width: W });
			expect(record.sha256).toMatch(PATTERN_1);
		}
		expect(result.index.videos).toEqual([]);
	});

	it("reports a missing screenshot and a file that is not a PNG", async () => {
		const dir = freshCaptures();
		await writeFour(dir);
		fs.rmSync(path.join(dir, "window", "home.png"));
		fs.writeFileSync(path.join(dir, "window", "settings.png"), "not an image");
		const { failures } = await checkCaptures(options(dir, fourShots()));
		expect(failures).toContain("window/light/home: no screenshot was written");
		expect(failures).toContain("window/light/settings: not a readable PNG");
	});

	it("reports a picture of the wrong size, and screens of one device that differ from each other", async () => {
		const dir = freshCaptures();
		await writeFour(dir);
		await patterned(path.join(dir, "window", "settings.png"), 5, 200, 300);
		const { failures } = await checkCaptures(options(dir, fourShots()));
		expect(failures).toContain("window/light/settings: is 200x300, expected 400x600");
		expect(failures.some((failure) => failure.includes("but the other screens are"))).toBe(true);
	});

	it("does not write index.json when a check fails", async () => {
		const dir = freshCaptures();
		await writeFour(dir);
		fs.rmSync(path.join(dir, "window", "home.png"));
		await checkCaptures(options(dir, fourShots()));
		expect(fs.existsSync(path.join(dir, "index.json"))).toBe(false);
	});

	it("reports a blank picture", async () => {
		const dir = freshCaptures();
		await writeFour(dir);
		await solid(path.join(dir, "window", "settings.png"), [255, 255, 255]);
		const { failures } = await checkCaptures(options(dir, fourShots()));
		expect(failures).toContain("window/light/settings: the picture is blank");
	});

	it("checks a host-grabbed Mac window without its title bar", async () => {
		const dir = freshCaptures();
		const macShots = [
			shot({ deviceConfig: { kind: "mac-window", size: [200, 300] }, device: "mac", name: "home", shotBy: "host", theme: "light" }),
		];
		await solid(path.join(dir, "mac", "home.png"), [30, 30, 30], W, H, 56);
		const hostResult = await checkCaptures(options(dir, [{ ...macShots[0], file: "mac/home.png" } as CheckShot]));
		expect(hostResult.failures).toContain("mac/light/home: the picture is blank");
		const harnessShot = { ...macShots[0], file: "mac/home.png", shotBy: "harness" } as CheckShot;
		expect((await checkCaptures(options(dir, [harnessShot]))).failures).toEqual([]);
	});

	it("reports a Duo whose posture does not match its name", async () => {
		const dir = freshCaptures();
		const duo = { kind: "ios-simulator", simulator: "duo", size: [200, 300] } as unknown as DeviceConfig;
		await patterned(path.join(dir, "duo", "home.png"), 2, W, H);
		const { failures } = await checkCaptures(
			options(dir, [{ ...shot({ name: "home", theme: "light" }), device: "duo", deviceConfig: duo, file: "duo/home.png" }])
		);
		expect(failures).toContain("duo/light/home: the Duo is closed, expected open");
	});

	it("reports two screens of one device and theme that share a picture, unless sameAs allows it", async () => {
		const dir = freshCaptures();
		await writeFour(dir);
		await patterned(path.join(dir, "window", "settings.png"), 2);
		const { failures } = await checkCaptures(options(dir, fourShots()));
		expect(failures).toContain("window/light/settings: the same picture as home; if that is right, add sameAs: [home]");

		const clean = freshCaptures();
		await patterned(path.join(clean, "window", "home.png"), 2);
		await patterned(path.join(clean, "window", "settings.png"), 2);
		const allowed = await checkCaptures(
			options(clean, [shot({ name: "home", theme: "light" }), shot({ name: "settings", sameAs: ["home"], theme: "light" })])
		);
		expect(allowed.failures).toEqual([]);
	});

	it("uses the rule of a configured screen from the yaml when the shot does not carry it", async () => {
		const dir = freshCaptures();
		await writeFour(dir);
		await patterned(path.join(dir, "window", "settings.png"), 2);
		const rules = new Map<string, ScreenRule>([["settings", { sameAs: ["home"], sameInThemes: false }]]);
		const result = await checkCaptures(options(dir, fourShots(), { screenRules: rules }));
		expect(result.failures.filter((failure) => failure.includes("same picture"))).toEqual([]);
	});

	it("reports light and dark that are the same picture, unless sameInThemes says so", async () => {
		const dir = freshCaptures();
		await writeFour(dir);
		await patterned(path.join(dir, "window", "dark", "home.png"), 2);
		const { failures } = await checkCaptures(options(dir, fourShots()));
		expect(failures).toContain("window/home: light and dark are the same picture; if that is right, add sameInThemes: true");

		const clean = freshCaptures();
		await patterned(path.join(clean, "window", "home.png"), 2);
		await patterned(path.join(clean, "window", "dark", "home.png"), 2);
		const allowed = await checkCaptures(
			options(clean, [shot({ name: "home", theme: "light", sameInThemes: true }), shot({ name: "home", theme: "dark" })])
		);
		expect(allowed.failures).toEqual([]);
	});

	it("reports a file in the captures folder that the run neither planned nor kept", async () => {
		const dir = freshCaptures();
		await writeFour(dir);
		fs.writeFileSync(path.join(dir, "window", "stray.txt"), "left over");
		fs.writeFileSync(path.join(dir, "loose.png"), "x");
		const { failures } = await checkCaptures(options(dir, fourShots()));
		expect(failures).toContain("window: unexpected file stray.txt");
		expect(failures).toContain(".: unexpected file loose.png");

		const kept = await checkCaptures(options(dir, fourShots(), { existingFiles: ["window/stray.txt", "loose.png"] }));
		expect(kept.failures).toEqual([]);
	});

	it("compares the new pictures of a filtered run with the kept ones, and keeps their records", async () => {
		const dir = freshCaptures();
		const previousDir = freshCaptures();
		await patterned(path.join(previousDir, "window", "settings.png"), 5);
		const previous: CaptureIndex = {
			app: "demo",
			driver: "harness",
			finishedAt: "2025-01-01T00:00:00.000Z",
			protocol: PROTOCOL_VERSION,
			schema: 1,
			screenshots: [
				{
					device: "window",
					file: "window/settings.png",
					height: H,
					kind: "offscreen",
					screen: "settings",
					sha256: "0".repeat(64),
					takenAt: "2025-01-01T00:00:00.000Z",
					theme: "light",
					width: W,
				},
			],
			startedAt: "2025-01-01T00:00:00.000Z",
			tool: "test",
			videos: [],
		};
		await patterned(path.join(dir, "window", "home.png"), 5);
		const result = await checkCaptures(
			options(dir, [shot({ name: "home", theme: "light" })], {
				filtered: true,
				previous: { capturesDir: previousDir, index: previous },
			})
		);
		expect(result.failures).toContain("window/light/home: the same picture as settings; if that is right, add sameAs: [settings]");
		expect(result.index.screenshots.map((record) => record.screen).sort()).toEqual(["home", "settings"]);
	});

	it("reports a light and dark pair in a filtered run that are the same picture", async () => {
		const dir = freshCaptures();
		const previousDir = freshCaptures();
		await patterned(path.join(previousDir, "window", "home.png"), 9);
		const previous: CaptureIndex = {
			app: "demo",
			driver: "harness",
			finishedAt: "2025-01-01T00:00:00.000Z",
			protocol: PROTOCOL_VERSION,
			schema: 1,
			screenshots: [
				{
					device: "window",
					file: "window/home.png",
					height: H,
					kind: "offscreen",
					screen: "home",
					sha256: "0".repeat(64),
					takenAt: "2025-01-01T00:00:00.000Z",
					theme: "light",
					width: W,
				},
			],
			startedAt: "2025-01-01T00:00:00.000Z",
			tool: "test",
			videos: [],
		};
		await patterned(path.join(dir, "window", "dark", "home.png"), 9);
		const result = await checkCaptures(
			options(dir, [shot({ name: "home", theme: "dark" })], {
				filtered: true,
				previous: { capturesDir: previousDir, index: previous },
			})
		);
		expect(result.failures).toContain("window/home: light and dark are the same picture; if that is right, add sameInThemes: true");
	});
});

describe("planShotJobs", () => {
	const screens: ScreenConfig[] = [
		{
			devices: ["window"],
			name: "home",
			open: "home",
			sameAs: [],
			sameInThemes: false,
			steps: [],
			themes: ["light", "dark"],
			waitMs: 0,
		},
		{
			devices: ["window"],
			name: "settings",
			open: "settings",
			sameAs: [],
			sameInThemes: false,
			steps: [],
			themes: ["light"],
			waitMs: 0,
		},
	];
	const devices: Record<string, DeviceConfig> = { window: device };

	it("plans light screens first, then dark, one job per screen, device and theme", () => {
		const jobs = planShotJobs(screens, devices, ["light", "dark"], {});
		expect(jobs.map((job) => job.file)).toEqual(["window/home.png", "window/settings.png", "window/dark/home.png"]);
		expect(jobs[0]).toMatchObject({ device: "window", name: "home", theme: "light" });
	});

	it("applies the device, theme and screen filters", () => {
		expect(planShotJobs(screens, devices, ["light", "dark"], { themes: ["dark"] }).map((job) => job.file)).toEqual([
			"window/dark/home.png",
		]);
		expect(planShotJobs(screens, devices, ["light", "dark"], { only: ["settings"] }).map((job) => job.name)).toEqual(["settings"]);
		expect(planShotJobs(screens, devices, ["light", "dark"], { devices: ["phone"] })).toEqual([]);
	});

	it("skips a theme the project does not configure, and a device the project does not have", () => {
		const onlyHome = [screens[0] as ScreenConfig];
		expect(planShotJobs(onlyHome, devices, ["light"], {}).map((job) => job.theme)).toEqual(["light"]);
		expect(planShotJobs([{ ...(screens[0] as ScreenConfig), devices: ["gone"] }], devices, ["light"], {})).toEqual([]);
	});
});

describe("readIndex", () => {
	it("returns null for a missing, unreadable, or wrong-schema index", () => {
		const dir = freshCaptures();
		expect(readIndex(dir)).toBeNull();
		fs.writeFileSync(path.join(dir, "index.json"), "{not json");
		expect(readIndex(dir)).toBeNull();
		fs.writeFileSync(path.join(dir, "index.json"), JSON.stringify({ schema: 2, screenshots: [], videos: [] }));
		expect(readIndex(dir)).toBeNull();
		fs.writeFileSync(path.join(dir, "index.json"), JSON.stringify({ schema: 1, screenshots: [], videos: [] }));
		expect(readIndex(dir)).toMatchObject({ schema: 1 });
	});
});
