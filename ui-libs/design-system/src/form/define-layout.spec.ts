import { describe, expect, it } from "vitest";
import { z } from "zod";
import { defineLayout, leafPaths } from "./define-layout";
import { profileSchema } from "./profile-form.fixture";

const schema = z.object({
	address: z.object({ city: z.string(), country: z.string(), geo: z.object({ lat: z.number() }) }),
	employed: z.boolean(),
	languages: z.array(z.object({ level: z.string() })),
	name: z.string(),
});

describe("defineLayout", () => {
	it("returns the layout unchanged", () => {
		const layout = { fields: { name: { visibleWhen: () => true } }, rows: [["name", "employed"]] } as const;
		expect(defineLayout(schema, { fields: layout.fields, rows: [["name", "employed"]] }).rows).toEqual(layout.rows);
	});

	it("types the paths and the values a condition reads", () => {
		defineLayout(schema, {
			fields: {
				"address.city": { visibleWhen: (values) => values.employed },
				"address.geo.lat": { visibleWhen: (values) => values.address.country === "DE" },
			},
			rows: [["name", "employed"], "address.city"],
			steps: [{ fields: ["name", "address"], id: "one", title: () => "One" }],
		});
		defineLayout(schema, {
			// @ts-expect-error "nickname" is not a path of the schema
			fields: { nickname: { visibleWhen: () => true } },
		});
		defineLayout(schema, {
			// @ts-expect-error "age" is not a field of the values
			fields: { name: { visibleWhen: (values) => values.age > 18 } },
		});
		defineLayout(schema, {
			// @ts-expect-error "address.zip" is not a path of the schema
			rows: [["name", "address.zip"]],
		});
		expect(true).toBe(true);
	});
});

describe("leafPaths", () => {
	it("expands a group into its leaves, nested groups included, and leaves arrays and leaves as they are", () => {
		expect(leafPaths(schema, ["name", "address", "languages"])).toEqual([
			"name",
			"address.city",
			"address.country",
			"address.geo.lat",
			"languages",
		]);
	});

	it("keeps a nested path as one leaf and expands a nested group", () => {
		expect(leafPaths(schema, ["address.city", "address.geo"])).toEqual(["address.city", "address.geo.lat"]);
	});

	it("expands the profile address group", () => {
		expect(leafPaths(profileSchema, ["address"])).toEqual([
			"address.city",
			"address.country",
			"address.line",
			"address.postalCode",
			"address.state",
		]);
	});
});
