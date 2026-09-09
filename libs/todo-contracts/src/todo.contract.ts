import { commonContractErrors, resourceNotFoundContractError } from "@gentlemans-stack/app-errors";
import { mongoObjectIdSchema } from "@gentlemans-stack/global-types/custom-schemas/mongodb";
import { oc } from "@orpc/contract";
import { z } from "zod";

const todoZodSchema = z
	.object({
		createdAt: z.coerce.date(),
		done: z.boolean(),
		id: mongoObjectIdSchema,
		title: z.string(),
	})
	.meta({ id: "Todo" });

const base = oc.errors(commonContractErrors);
const withNotFound = base.errors(resourceNotFoundContractError);

const list = base
	.route({
		description: "List all todos.",
		method: "GET",
		path: "/",
		summary: "List todos",
	})
	.output(z.array(todoZodSchema));

const create = base
	.route({
		description: "Create a todo.",
		method: "POST",
		path: "/",
		summary: "Create todo",
	})
	.input(z.object({ title: z.string().min(1) }))
	.output(todoZodSchema);

const complete = withNotFound
	.route({
		description: "Mark a todo as done.",
		method: "POST",
		path: "/{id}/complete",
		summary: "Complete todo",
	})
	.input(z.object({ id: mongoObjectIdSchema }))
	.output(todoZodSchema);

const del = withNotFound
	.route({
		description: "Delete a todo.",
		method: "DELETE",
		path: "/{id}",
		summary: "Delete todo",
	})
	.input(z.object({ id: mongoObjectIdSchema }))
	.output(z.object({ id: mongoObjectIdSchema }));

export const todoContract = {
	complete,
	create,
	delete: del,
	list,
};
