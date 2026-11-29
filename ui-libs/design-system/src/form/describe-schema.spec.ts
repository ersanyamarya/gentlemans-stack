import { describe, expect, it } from "vitest";
import { z } from "zod";
import { describeSchema } from "./describe-schema";
import { ui } from "./form-meta";

const label = () => "Label";

describe("describeSchema", () => {
	it("infers a widget from each base type", () => {
		expect(describeSchema(z.string()).widget).toBe("text");
		expect(describeSchema(z.number()).widget).toBe("number");
		expect(describeSchema(z.boolean()).widget).toBe("switch");
		expect(describeSchema(z.date()).widget).toBe("date");
		expect(describeSchema(z.enum(["a", "b"])).widget).toBe("select");
		expect(describeSchema(z.array(z.string())).widget).toBe("tags");
		expect(describeSchema(z.array(z.enum(["a"]))).widget).toBe("multiSelect");
		expect(describeSchema(z.array(z.object({ a: z.string() }))).widget).toBe("array");
		expect(describeSchema(z.object({ a: z.string() })).widget).toBe("group");
		expect(describeSchema(z.bigint()).widget).toBeUndefined();
	});

	it("takes the widget from the meta over the inferred one", () => {
		expect(describeSchema(ui.password(z.string(), { label })).widget).toBe("password");
		expect(describeSchema(ui.textarea(z.string().optional(), { label })).widget).toBe("textarea");
	});

	it("reads the checks of a string, a number and an array", () => {
		expect(describeSchema(z.string().min(2).max(9)).checks).toEqual({ maxLength: 9, minLength: 2 });
		expect(describeSchema(z.number().min(18).max(99)).checks).toEqual({ max: 99, min: 18 });
		expect(describeSchema(z.array(z.string()).min(1).max(10)).checks).toEqual({ max: 10, min: 1 });
		expect(describeSchema(z.string()).checks).toEqual({});
	});

	it("looks through an email() style pipe: type email, limits from the input side", () => {
		const info = describeSchema(z.string().trim().min(1).max(254).pipe(z.email()));
		expect(info.base).toBe("string");
		expect(info.format).toBe("email");
		expect(info.checks.maxLength).toBe(254);
		expect(describeSchema(z.email()).format).toBe("email");
	});

	it("unwraps optional, default and nullable and records them", () => {
		expect(describeSchema(z.string().optional())).toMatchObject({ base: "string", optional: true });
		expect(describeSchema(z.string().nullable())).toMatchObject({ base: "string", optional: true });
		expect(describeSchema(z.boolean().default(true))).toMatchObject({ defaultValue: true, hasDefault: true, optional: true });
		expect(describeSchema(z.string())).toMatchObject({ hasDefault: false, optional: false });
	});

	it("reads meta from the outermost schema, whatever wraps the base", () => {
		const outer = describeSchema(
			ui.text(
				z
					.string()
					.meta({ placeholder: () => "inner" })
					.optional(),
				{ label }
			)
		);
		expect(outer.meta.label).toBe(label);
		expect(outer.meta.placeholder).toBeDefined();
		// the gotcha: meta set before .optional() sits on the inner schema, and is still found
		expect(describeSchema(z.string().meta({ label }).optional()).meta.label).toBe(label);
		// a key set on both: the outer wins
		const inner = () => "inner";
		const winner = describeSchema(ui.text(z.string().meta({ label: inner }), { label }));
		expect(winner.meta.label).toBe(label);
	});

	it("lists enum options, an array's element and an object's shape", () => {
		expect(describeSchema(z.enum(["a", "b"])).options).toEqual(["a", "b"]);
		expect(describeSchema(z.array(z.string())).element).toBeDefined();
		expect(Object.keys(describeSchema(z.object({ a: z.string(), b: z.number() })).shape ?? {})).toEqual(["a", "b"]);
	});

	it("describes an object that carries a superRefine", () => {
		const schema = z.object({ a: z.string() }).superRefine(() => undefined);
		expect(describeSchema(schema)).toMatchObject({ base: "object", widget: "group" });
	});

	it("describes a discriminated union and a literal", () => {
		const contact = z.discriminatedUnion("kind", [
			z.object({ address: z.string(), kind: z.literal("email") }),
			z.object({ kind: z.literal("phone"), number: z.string() }),
		]);
		const info = describeSchema(contact);
		expect(info).toMatchObject({ base: "union", widget: "group" });
		expect(info.union?.discriminator).toBe("kind");
		expect(info.union?.options).toHaveLength(2);
		expect(describeSchema(z.literal("email")).options).toEqual(["email"]);
	});
});
