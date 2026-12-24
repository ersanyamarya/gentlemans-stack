import type { AuditProcedureMeta } from "@gentlemans-stack/audit-model";
import {
	commonContractErrors,
	rateLimitContractError,
	resourceConflictContractError,
	resourceNotFoundContractError,
} from "@gentlemans-stack/contract-kit/errors";
import { todoIdSchema, todoSchema } from "@gentlemans-stack/todo-model";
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

export const createTodoInputSchema = z
	.object({ title: z.string().min(1), workspaceId: workspaceIdSchema })
	.meta({ id: "CreateTodoInput" });

export const deleteTodoResultSchema = z.object({ id: todoIdSchema }).meta({ id: "DeleteTodoResult" });

const list = base
	.route({
		description: "List the todos of a workspace.",
		method: "GET",
		path: "/",
		summary: "List todos",
	})
	.meta({ cache: ["todo"], intent: "todo:read" })
	.input(workspaceScopeSchema)
	.output(z.array(todoSchema));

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
	.input(workspaceScopeSchema.extend({ id: todoIdSchema }))
	.output(deleteTodoResultSchema);

export const todoContract = {
	complete,
	create,
	delete: del,
	list,
};
