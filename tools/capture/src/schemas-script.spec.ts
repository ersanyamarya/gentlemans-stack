import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { SCHEMA_NAMES } from "./lib/schemas.ts";
import { runSchemas } from "./schemas.ts";

let dir = "";

beforeAll(() => {
	dir = fs.mkdtempSync(path.join(os.tmpdir(), "capture-schemas-"));
});

afterAll(() => {
	fs.rmSync(dir, { force: true, recursive: true });
});

describe("schema script", () => {
	it("reports every schema as stale when none is written yet", () => {
		const target = path.join(dir, "missing");
		const result = runSchemas({ check: true, dir: target });
		expect(result.written).toEqual([]);
		expect(result.stale).toHaveLength(SCHEMA_NAMES.length);
	});

	it("writes every schema, and then the check finds nothing stale", () => {
		const target = path.join(dir, "written");
		const written = runSchemas({ check: false, dir: target });
		expect(written.stale).toEqual([]);
		expect(written.written).toHaveLength(SCHEMA_NAMES.length);
		expect(runSchemas({ check: true, dir: target }).stale).toEqual([]);
	});

	it("reports a schema file that was changed by hand", () => {
		const target = path.join(dir, "edited");
		runSchemas({ check: false, dir: target });
		const [first] = SCHEMA_NAMES;
		fs.writeFileSync(path.join(target, `${first}.schema.json`), "{}");
		expect(runSchemas({ check: true, dir: target }).stale).toEqual([path.join(target, `${first}.schema.json`)]);
	});
});
