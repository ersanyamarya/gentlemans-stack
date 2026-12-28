/**
 * The JSON Schema of `capture.yaml`, made from the same Zod schema the JSON Schema generator uses, so editors
 * (`"$schema"` in the yaml) and the tool agree. `pnpm nx run capture:schemas` writes it; `--check` fails when it is out of date.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { captureSchema } from "./config/index.ts";
import { schemaJson } from "./schemas.ts";

describe("capture schema", () => {
	it("has no stale schemas/capture.schema.json", () => {
		const file = path.join(import.meta.dirname, "..", "..", "schemas", "capture.schema.json");
		expect(fs.existsSync(file)).toBe(true);
		expect(fs.readFileSync(file, "utf8")).toBe(schemaJson("capture"));
	});

	it("describes version 1 and the backend driver", () => {
		const schema = JSON.parse(schemaJson("capture")) as {
			properties: { version: { const?: number }; driver: { enum?: string[] } };
			description: string;
		};
		expect(schema.properties.version.const).toBe(1);
		expect(schema.properties.driver.enum).toContain("harness");
		expect(schema.description).toContain("capture.yaml");
	});

	it("produces a valid JSON Schema document", () => {
		const schema = z.toJSONSchema(captureSchema, { io: "input", target: "draft-2020-12", unrepresentable: "any" });
		expect(schema.type).toBe("object");
		expect(schema.required).toEqual(expect.arrayContaining(["app", "demo", "devices", "driver", "version"]));
	});
});
