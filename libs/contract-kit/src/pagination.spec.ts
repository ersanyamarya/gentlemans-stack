import { describe, expect, expectTypeOf, it } from "vitest";
import { z } from "zod";
import { createPaginatedResultSchema, paginationInputSchema } from "./pagination";

describe("paginationInputSchema", () => {
	it("applies page defaults", () => {
		expect(paginationInputSchema.parse({})).toEqual({ page: 1, pageSize: 20 });
	});

	it("coerces valid query-string values", () => {
		expect(paginationInputSchema.parse({ page: "2", pageSize: "100" })).toEqual({ page: 2, pageSize: 100 });
	});

	it.each([{ page: 0 }, { pageSize: 0 }, { pageSize: 101 }])("rejects invalid boundaries for %o", (input) => {
		expect(paginationInputSchema.safeParse(input).success).toBe(false);
	});
});

describe("createPaginatedResultSchema", () => {
	it("preserves the injected item schema", () => {
		const schema = createPaginatedResultSchema(z.object({ id: z.string() }));
		const result = schema.parse({
			items: [{ id: "todo-1" }],
			pageInfo: { page: 1, pageSize: 20, totalItems: 1, totalPages: 1 },
		});

		expect(result.items).toEqual([{ id: "todo-1" }]);
		expectTypeOf(result.items).toEqualTypeOf<Array<{ id: string }>>();
	});
});
