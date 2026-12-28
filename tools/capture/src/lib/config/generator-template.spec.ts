import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { validateConfig } from "./index.ts";

const root = path.resolve(import.meta.dirname, "../../../../..");
const template = path.join(root, "tools/nx-plugin/generators/mobile-app/files/capture.yaml.template");

describe("the capture.yaml the mobile-app generator writes", () => {
	it("is valid, so a new app can be captured", () => {
		const text = fs.readFileSync(template, "utf8").replaceAll("<%= projectName %>", "new-app");
		expect(validateConfig(parse(text), root).problems).toEqual([]);
	});
});
