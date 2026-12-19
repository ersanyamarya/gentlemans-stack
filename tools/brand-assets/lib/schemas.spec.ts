import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { docGaps, SCHEMA_NAMES, schemaJson, withReference } from "./schemas.ts";

const dir = path.join(import.meta.dirname, "..", "schemas");

describe("config JSON Schemas", () => {
	for (const name of SCHEMA_NAMES) {
		it(`${name}.schema.json is up to date`, () => {
			expect(fs.readFileSync(path.join(dir, `${name}.schema.json`), "utf8")).toBe(schemaJson(name));
		});
	}

	for (const name of SCHEMA_NAMES) {
		it(`${name} explains every key and nothing else`, () => {
			expect(docGaps(name)).toEqual({ missing: [], unused: [] });
		});
	}

	it("keeps the README reference up to date", () => {
		const readme = fs.readFileSync(path.join(import.meta.dirname, "..", "README.md"), "utf8");
		expect(withReference(readme)).toBe(readme);
	});

	it("rejects unknown keys and asks for targets", () => {
		const schema = JSON.parse(schemaJson("brand-targets")) as { additionalProperties: boolean; required?: string[] };
		expect(schema.additionalProperties).toBe(false);
		expect(schema.required).toEqual(["targets"]);
	});

	it("lets a file name its schema", () => {
		expect(JSON.parse(schemaJson("brand-targets")).properties.$schema.type).toBe("string");
	});
});
