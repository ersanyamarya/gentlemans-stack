import { describe, expect, it } from "vitest";
import { z } from "zod";

// The Zod 4.5.4 behaviour the form builder relies on. If an upgrade breaks one of these, the builder breaks with it.
describe("Zod 4 meta facts", () => {
	it("(a) .meta(x) returns a new schema and leaves the original's meta unchanged", () => {
		const original = z.string().meta({ label: "kept" });
		const copy = original.meta({ widget: "text" });
		expect(copy).not.toBe(original);
		expect(original.meta()).toEqual({ label: "kept" });
	});

	it("(b) meta is lost on the outer schema by .optional(), .default() and .nullable(), and kept by .min()", () => {
		const base = z.string().meta({ k: 1 });
		expect(base.optional().meta()).toBeUndefined();
		expect(base.default("x").meta()).toBeUndefined();
		expect(base.nullable().meta()).toBeUndefined();
		expect(base.optional().unwrap().meta()).toEqual({ k: 1 });
		expect(base.min(3).meta()).toEqual({ k: 1 });
	});

	it("(c) a clone made with .meta() does not inherit `id` but does inherit Zod's `description`", () => {
		const named = z.string().meta({ description: "d", id: "Name" });
		const clone = named.meta({ widget: "text" });
		expect(clone.meta()).toEqual({ description: "d", widget: "text" });
		expect(named.meta()).toEqual({ description: "d", id: "Name" });
	});

	it("(d) spreading an existing meta with an `id` into .meta() does not throw (the helpers still never spread)", () => {
		const named = z.string().meta({ id: "Name2" });
		expect(() => named.meta({ ...named.meta(), widget: "x" })).not.toThrow();
	});

	it("(e) a function stored in meta comes back as the same function", () => {
		const label = () => "Name";
		expect(z.string().meta({ label }).meta()?.label).toBe(label);
	});

	it("(f) a pipe keeps the format on its output side and the length checks on its input side", () => {
		const piped = z.string().trim().min(1).max(254).pipe(z.email());
		expect(piped.def.in.maxLength).toBe(254);
		expect(piped.def.out.format).toBe("email");
	});
});
