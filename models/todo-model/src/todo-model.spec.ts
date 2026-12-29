import { describe, expect, expectTypeOf, it } from "vitest";
import type { Todo } from "./todo-model";
import { todoIdSchema, todoSchema } from "./todo-model";

const todo = {
	createdAt: "2026-09-15T10:30:00.000Z",
	done: false,
	id: "507f1f77bcf86cd799439011",
	ownerId: "user-1",
	title: "Ship the refactor",
	version: 0,
	workspaceId: "507f1f77bcf86cd799439022",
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

	it("requires an owner and a workspace", () => {
		const { ownerId: _ownerId, ...withoutOwner } = todo;
		const { workspaceId: _workspaceId, ...withoutWorkspace } = todo;

		expect(todoSchema.safeParse(withoutOwner).success).toBe(false);
		expect(todoSchema.safeParse(withoutWorkspace).success).toBe(false);
		expect(todoSchema.safeParse({ ...todo, workspaceId: "not-an-id" }).success).toBe(false);
	});
});
