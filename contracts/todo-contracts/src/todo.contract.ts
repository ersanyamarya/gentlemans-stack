import { commonContractErrors, rateLimitContractError, resourceNotFoundContractError } from "@gentlemans-stack/contract-kit/errors";
import { todoIdSchema, todoSchema } from "@gentlemans-stack/todo-model";
import { oc } from "@orpc/contract";
import { z } from "zod";

export type TodoContractMeta = Readonly<{
	cache?: readonly string[];
	invalidatesCache?: readonly string[];
	/** Same shape `createRateLimitMiddleware` reads from `@gentlemans-stack/rate-limit`. Every rule is checked. */
	rateLimit?: Readonly<{
		onStoreFailure?: "closed" | "open";
		rules: readonly { by: string; limit: number; windowMs: number }[];
	}>;
}>;

const base = oc.$meta<TodoContractMeta>({}).errors(commonContractErrors);
const withNotFound = base.errors(resourceNotFoundContractError);
const withRateLimit = base.errors(rateLimitContractError);

export const createTodoInputSchema = z.object({ title: z.string().min(1) }).meta({ id: "CreateTodoInput" });

export const deleteTodoResultSchema = z.object({ id: todoIdSchema }).meta({ id: "DeleteTodoResult" });

const list = base
	.route({
		description: "List all todos.",
		method: "GET",
		path: "/",
		summary: "List todos",
	})
	.meta({ cache: ["todo"] })
	.output(z.array(todoSchema));

const create = withRateLimit
	.route({
		description: "Create a todo.",
		method: "POST",
		path: "/",
		summary: "Create todo",
	})
	.meta({ invalidatesCache: ["todo"], rateLimit: { rules: [{ by: "ip", limit: 30, windowMs: 60_000 }] } })
	.input(createTodoInputSchema)
	.output(todoSchema);

const complete = withNotFound
	.route({
		description: "Mark a todo as done.",
		method: "POST",
		path: "/{id}/complete",
		summary: "Complete todo",
	})
	.meta({ invalidatesCache: ["todo"] })
	.input(z.object({ id: todoIdSchema }))
	.output(todoSchema);

const del = withNotFound
	.route({
		description: "Delete a todo.",
		method: "DELETE",
		path: "/{id}",
		summary: "Delete todo",
	})
	.meta({ invalidatesCache: ["todo"] })
	.input(z.object({ id: todoIdSchema }))
	.output(deleteTodoResultSchema);

export const todoContract = {
	complete,
	create,
	delete: del,
	list,
};
