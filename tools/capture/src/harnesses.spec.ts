import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(import.meta.dirname, "..");
const templates = path.resolve(root, "../nx-plugin/generators/mobile-app/files/integration_test");
const read = (file: string): string => fs.readFileSync(file, "utf8");
/** Everything but the imports and the app's class name, which the generator fills in. */
const body = (text: string): string => text.slice(text.indexOf("/// The theme")).replace("<%= className %>", "MyApp");

describe("published Dart harness", () => {
	it("is the shared harness the generator writes", () => {
		expect(read(path.join(root, "harnesses/dart/capture_harness_test.dart"))).toBe(
			read(path.join(templates, "capture_harness_test.dart.template"))
		);
	});

	it("has the app part the generator writes", () => {
		expect(body(read(path.join(root, "harnesses/dart/capture_app.dart")))).toBe(
			body(read(path.join(templates, "capture_app.dart.template")))
		);
	});
});
