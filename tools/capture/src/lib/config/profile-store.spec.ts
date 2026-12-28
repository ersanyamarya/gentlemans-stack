import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadConfig } from "./load.ts";

const head = `version: 1
app: demo
driver: harness
harness:
  command: node harness.mjs
demo:
  method: fakes
  wipesAppData: false
devices:
  window: { kind: offscreen, size: [200, 300] }
screens:
  - name: home
    open: home
    steps:
      - waitFor: { id: greeting }
`;

let dir = "";

beforeAll(() => {
	dir = fs.mkdtempSync(path.join(os.tmpdir(), "capture-store-"));
});

afterAll(() => {
	fs.rmSync(dir, { force: true, recursive: true });
});

const load = (name: string, profiles: string): ReturnType<typeof loadConfig> => {
	const file = path.join(dir, `${name}.yaml`);
	fs.writeFileSync(file, `${head}profiles:\n${profiles}`);
	return loadConfig(file, dir, `${name}.yaml`);
};

describe("App Store profiles", () => {
	it.each([
		["a format other than mp4", "    format: gif\n", "format gif breaks the App Store preview rules: format must be mp4"],
		["a fit other than cover", "    fit: contain\n", "fit contain breaks the App Store preview rules: fit must be cover"],
		[
			"more frames per second than the preset",
			"    fps: 60\n",
			"fps 60 breaks the App Store preview rules: fps must not be more than 30",
		],
		[
			"a longer film than the preset",
			"    maxSeconds: 40\n",
			"maxSeconds 40 breaks the App Store preview rules: maxSeconds must not be more than 30",
		],
		[
			"a larger file than the preset",
			"    maxMegabytes: 900\n",
			"maxMegabytes 900 breaks the App Store preview rules: maxMegabytes must not be more than 500",
		],
		[
			"a shorter film than the preset",
			"    minSeconds: 1\n",
			"minSeconds 1 breaks the App Store preview rules: minSeconds must not be less than 15",
		],
		["another quality", "    quality: 10\n", "quality 10 breaks the App Store preview rules: quality must be 18"],
		["another audio setting", "    audio: none\n", "audio none breaks the App Store preview rules: audio must be silent"],
		["a poster", "    poster: true\n", "poster true breaks the App Store preview rules: poster must be false"],
		[
			"a width the preset does not allow",
			"    width: 480\n",
			"width 480 breaks the App Store preview rules: size must be 886x1920 or 1920x886",
		],
		[
			"a height the preset does not allow",
			"    height: 1000\n",
			"height 1000 breaks the App Store preview rules: size must be 886x1920 or 1920x886",
		],
	])("refuses %s", (name, change, expected) => {
		const profiles = `  bad:\n    extends: app-store-iphone\n${change}`;
		expect(() => load(name.replace(/\W+/gu, "-"), profiles)).toThrow(expected);
	});

	it("allows the values the preset sets, and a change the preset allows", () => {
		const config = load("store-allowed", "  clip: { extends: app-store-iphone, maxSeconds: 20 }\n");
		expect(config.profiles.clip).toMatchObject({ extends: "app-store-iphone", maxSeconds: 20 });
	});

	it("checks a profile that reaches the preset through another profile", () => {
		expect(() => load("store-chain", "  first: { extends: app-store-mac }\n  second: { extends: first, fps: 60 }\n")).toThrow(
			"fps 60 breaks the App Store preview rules: fps must not be more than 30"
		);
	});
});
