import { workspaceIdSchema } from "@gentlemans-stack/workspace-model";
import { z } from "zod";

export const todoIdSchema = z
	.string()
	.regex(/^[0-9a-fA-F]{24}$/u)
	.meta({ id: "TodoId" });

export const todoSchema = z
	.object({
		createdAt: z.iso.datetime(),
		done: z.boolean(),
		id: todoIdSchema,
		ownerId: z.string(),
		title: z.string(),
		workspaceId: workspaceIdSchema,
	})
	.meta({ id: "Todo" });

export type Todo = z.infer<typeof todoSchema>;
