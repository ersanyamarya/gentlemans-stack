import { describe, expect, it } from "vitest";
import { z } from "zod";
import { schemaDefaults } from "./schema-defaults";

describe("schemaDefaults", () => {
	it("gives each type its empty value", () => {
		const schema = z.object({
			age: z.number(),
			agree: z.boolean(),
			birth: z.date(),
			list: z.array(z.string()),
			name: z.string(),
			role: z.enum(["a", "b"]),
			roleOptional: z.enum(["a", "b"]).optional(),
		});
		expect(schemaDefaults(schema)).toEqual({
			age: undefined,
			agree: false,
			birth: undefined,
			list: [],
			name: "",
			role: "",
			roleOptional: undefined,
		});
	});

	it("recurses into nested objects and uses .default() values", () => {
		const schema = z.object({
			address: z.object({ city: z.string(), country: z.enum(["DE", "US"]).default("DE") }),
			newsletter: z.boolean().default(true),
		});
		expect(schemaDefaults(schema)).toEqual({ address: { city: "", country: "DE" }, newsletter: true });
	});

	it("starts a discriminated union on its first branch", () => {
		const schema = z.object({
			contact: z.discriminatedUnion("kind", [
				z.object({ address: z.string(), kind: z.literal("email") }),
				z.object({ kind: z.literal("phone"), number: z.string() }),
			]),
		});
		expect(schemaDefaults(schema)).toEqual({ contact: { address: "", kind: "email" } });
	});
});
