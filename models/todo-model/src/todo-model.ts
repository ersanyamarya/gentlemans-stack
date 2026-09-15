import { z } from "zod";

export const todoIdSchema = z
	.string()
	.regex(/^[0-9a-fA-F]{24}$/)
	.meta({ id: "TodoId" });

export const todoSchema = z
	.object({
		createdAt: z.iso.datetime(),
		done: z.boolean(),
		id: todoIdSchema,
		title: z.string(),
	})
	.meta({ id: "Todo" });

export type Todo = z.infer<typeof todoSchema>;
