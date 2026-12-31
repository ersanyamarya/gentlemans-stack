import type { AuditProcedureMeta } from "@gentlemans-stack/audit-model";
import {
	commonContractErrors,
	rateLimitContractError,
	resourceConflictContractError,
	resourceNotFoundContractError,
} from "@gentlemans-stack/contract-kit/errors";
import {
	TODO_LIST_DEFAULT_LIMIT,
	TODO_LIST_MAX_LIMIT,
	TODO_TITLE_MAX_LENGTH,
	todoCursorSchema,
	todoIdSchema,
	todoPageSchema,
	todoSchema,
} from "@gentlemans-stack/todo-model";
import type { WorkspaceIntent } from "@gentlemans-stack/workspace-model";
import { workspaceIdSchema } from "@gentlemans-stack/workspace-model";
import { oc } from "@orpc/contract";
import { z } from "zod";

export type TodoContractMeta = Readonly<{
	/** What the audit middleware records for this procedure. */
	audit?: AuditProcedureMeta;
	cache?: readonly string[];
	/** The procedure replays its first response when a call repeats an `Idempotency-Key` (`createIdempotencyMiddleware`). */
	idempotent?: boolean;
	invalidatesCache?: readonly string[];
	/** The intent the caller's workspace role must allow (`createRequireIntent` reads it). */
	intent?: WorkspaceIntent;
	/** Same shape `createRateLimitMiddleware` reads from `@gentlemans-stack/rate-limit`. Every rule is checked. */
	rateLimit?: Readonly<{
		onStoreFailure?: "closed" | "open";
		rules: readonly { by: string; limit: number; windowMs: number }[];
	}>;
}>;

const base = oc.$meta<TodoContractMeta>({}).errors(commonContractErrors);
const withNotFound = base.errors(resourceNotFoundContractError);
const withRateLimit = base.errors(rateLimitContractError);

const workspaceScopeSchema = z.object({ workspaceId: workspaceIdSchema });

const titleSchema = z.string().min(1).max(TODO_TITLE_MAX_LENGTH);

export const createTodoInputSchema = z
	.object({ title: titleSchema, workspaceId: workspaceIdSchema })
	.meta({ id: "CreateTodoInput" });

export const updateTodoInputSchema = z
	.object({
		done: z.boolean().optional(),
		id: todoIdSchema,
		title: titleSchema.optional(),
		version: todoSchema.shape.version,
		workspaceId: workspaceIdSchema,
	})
	.refine(({ done, title }) => done !== undefined || title !== undefined, "Send `title`, `done` or both")
	.meta({ id: "UpdateTodoInput" });

/** With `version`, the todo is deleted only if nobody changed it since it was read. */
export const deleteTodoInputSchema = z
	.object({ id: todoIdSchema, version: todoSchema.shape.version.optional(), workspaceId: workspaceIdSchema })
	.meta({ id: "DeleteTodoInput" });

export const deleteTodoResultSchema = z.object({ id: todoIdSchema }).meta({ id: "DeleteTodoResult" });

/** `limit` is coerced because the REST form of this GET arrives as a query string. */
export const listTodosInputSchema = workspaceScopeSchema
	.extend({
		cursor: todoCursorSchema.optional(),
		limit: z.coerce.number().int().min(1).max(TODO_LIST_MAX_LIMIT).default(TODO_LIST_DEFAULT_LIMIT),
	})
	.meta({ id: "ListTodosInput" });

const list = base
	.route({
		description: "A page of a workspace's todos, newest first.",
		method: "GET",
		path: "/",
		summary: "List todos",
	})
	.meta({ cache: ["todo"], intent: "todo:read" })
	.input(listTodosInputSchema)
	.output(todoPageSchema);

const create = withRateLimit
	.errors(resourceConflictContractError)
	.route({
		description: "Create a todo. Send an Idempotency-Key header to make retries safe.",
		method: "POST",
		path: "/",
		summary: "Create todo",
	})
	.meta({
		idempotent: true,
		intent: "todo:create",
		invalidatesCache: ["todo"],
		rateLimit: { onStoreFailure: "open", rules: [{ by: "ip", limit: 30, windowMs: 60_000 }] },
	})
	.input(createTodoInputSchema)
	.output(todoSchema);

const complete = withNotFound
	.route({
		description: "Mark a todo as done.",
		method: "POST",
		path: "/{id}/complete",
		summary: "Complete todo",
	})
	.meta({ intent: "todo:complete", invalidatesCache: ["todo"] })
	.input(workspaceScopeSchema.extend({ id: todoIdSchema }))
	.output(todoSchema);

const del = withNotFound
	.errors(resourceConflictContractError)
	.route({
		description: "Delete a todo.",
		method: "DELETE",
		path: "/{id}",
		summary: "Delete todo",
	})
	.meta({
		audit: {
			action: "todo.deleted",
			target: ({ input }: { input: { id: string } }) => ({ id: input.id, type: "todo" }),
		},
		intent: "todo:delete",
		invalidatesCache: ["todo"],
	})
	.input(deleteTodoInputSchema)
	.output(deleteTodoResultSchema);

const update = withNotFound
	.errors(resourceConflictContractError)
	.route({
		description: "Change the title or done state of a todo. Send the version that was read; an old one is refused.",
		method: "PATCH",
		path: "/{id}",
		summary: "Update todo",
	})
	.meta({ idempotent: true, intent: "todo:update", invalidatesCache: ["todo"] })
	.input(updateTodoInputSchema)
	.output(todoSchema);

export const todoContract = {
	complete,
	create,
	delete: del,
	list,
	update,
};
