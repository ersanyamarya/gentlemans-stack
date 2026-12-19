import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { faviconOutputs, writeFavicons } from "./favicons.ts";
import { stampGenerated } from "./generated.ts";

const args = {
	colors: { accent: "#62F59D", background: "#020705", ink: "#E3EEE8" },
	mark: '<svg viewBox="0 0 10 10" xmlns="http://www.w3.org/2000/svg"><rect height="10" width="10"/></svg>',
	title: "Temp",
};

describe("writeFavicons", () => {
	it("writes the favicon exactly as `brand-assets brand` does, stamp included", async () => {
		const outDir = fs.mkdtempSync(path.join(os.tmpdir(), "favicons-"));
		await writeFavicons({ ...args, outDir });
		const generated = await faviconOutputs({ ...args, outDir });
		for (const { data, file } of generated) {
			expect(fs.readFileSync(file).equals(Buffer.from(stampGenerated(file, data)))).toBe(true);
		}
		fs.rmSync(outDir, { force: true, recursive: true });
	});
});
