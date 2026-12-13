import { describe, expect, expectTypeOf, it } from "vitest";
import { z } from "zod";
import { createMutationResultSchema } from "./mutation-result";

const TODO_ID_PATTERN = /^todo-/u;

describe("createMutationResultSchema", () => {
	it("uses transport-neutral mutation fields and the injected ID schema", () => {
		const schema = createMutationResultSchema(z.string().regex(TODO_ID_PATTERN));
		const result = schema.parse({ affectedCount: 1, affectedIds: ["todo-1"] });

		expect(result).toEqual({ affectedCount: 1, affectedIds: ["todo-1"] });
		expectTypeOf(result.affectedIds).toEqualTypeOf<string[]>();
	});

	it("rejects invalid counts and IDs", () => {
		const schema = createMutationResultSchema(z.string().uuid());

		expect(schema.safeParse({ affectedCount: -1, affectedIds: ["not-a-uuid"] }).success).toBe(false);
	});
});
