import { commonContractErrors, resourceNotFoundContractError } from "@gentlemans-stack/contract-kit/errors";
import { todoIdSchema, todoSchema } from "@gentlemans-stack/todo-model";
import { oc } from "@orpc/contract";
import { z } from "zod";

const base = oc.errors(commonContractErrors);
const withNotFound = base.errors(resourceNotFoundContractError);

export const createTodoInputSchema = z.object({ title: z.string().min(1) }).meta({ id: "CreateTodoInput" });

export const deleteTodoResultSchema = z.object({ id: todoIdSchema }).meta({ id: "DeleteTodoResult" });

const list = base
	.route({
		description: "List all todos.",
		method: "GET",
		path: "/",
		summary: "List todos",
	})
	.output(z.array(todoSchema));

const create = base
	.route({
		description: "Create a todo.",
		method: "POST",
		path: "/",
		summary: "Create todo",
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
	.input(z.object({ id: todoIdSchema }))
	.output(todoSchema);

const del = withNotFound
	.route({
		description: "Delete a todo.",
		method: "DELETE",
		path: "/{id}",
		summary: "Delete todo",
	})
	.input(z.object({ id: todoIdSchema }))
	.output(deleteTodoResultSchema);

export const todoContract = {
	complete,
	create,
	delete: del,
	list,
};
