import { describe, expect, expectTypeOf, it } from "vitest";
import { type Todo, todoIdSchema, todoSchema } from "./todo-model";

const todo = {
	createdAt: "2026-09-15T10:30:00.000Z",
	done: false,
	id: "507f1f77bcf86cd799439011",
	title: "Ship the refactor",
};

describe("todoIdSchema", () => {
	it("accepts a serialized MongoDB ObjectId", () => {
		expect(todoIdSchema.parse(todo.id)).toBe(todo.id);
	});

	it.each(["short", "507f1f77bcf86cd79943901g", "507F1F77BCF86CD7994390110"])("rejects invalid id %s", (id) => {
		expect(todoIdSchema.safeParse(id).success).toBe(false);
	});
});

describe("todoSchema", () => {
	it("accepts the portable Todo representation", () => {
		expect(todoSchema.parse(todo)).toEqual(todo);
		expectTypeOf(todoSchema.parse(todo)).toEqualTypeOf<Todo>();
	});

	it("rejects native Date values", () => {
		expect(todoSchema.safeParse({ ...todo, createdAt: new Date(todo.createdAt) }).success).toBe(false);
	});
});
