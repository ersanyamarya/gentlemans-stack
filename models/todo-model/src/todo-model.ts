import { workspaceIdSchema } from "@gentlemans-stack/workspace-model";
import { z } from "zod";

const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/u);

export const todoIdSchema = objectIdSchema.meta({ id: "TodoId" });

/** `nextCursor` of the page before. No schema id: OpenAPI would mark a query parameter that is a `$ref` as an object. */
export const todoCursorSchema = objectIdSchema;

/** Longest title the API accepts; the UI reads the same number. */
export const TODO_TITLE_MAX_LENGTH = 500;

export const TODO_LIST_DEFAULT_LIMIT = 50;
export const TODO_LIST_MAX_LIMIT = 100;

export const todoSchema = z
	.object({
		createdAt: z.iso.datetime(),
		done: z.boolean(),
		id: todoIdSchema,
		ownerId: z.string(),
		title: z.string(),
		/** Counts changes to what `update` edits, so an edit made on an old copy is refused. */
		version: z.number().int().min(0),
		workspaceId: workspaceIdSchema,
	})
	.meta({ id: "Todo" });

/** One page of a list, newest first. `nextCursor` is there while more follow: send it as `cursor` to get them. */
export const todoPageSchema = z
	.object({ items: z.array(todoSchema), nextCursor: todoCursorSchema.optional() })
	.meta({ id: "TodoPage" });

export type Todo = z.infer<typeof todoSchema>;
export type TodoPage = z.infer<typeof todoPageSchema>;
