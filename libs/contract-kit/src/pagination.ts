import { z } from "zod";

export const paginationInputSchema = z
	.object({
		page: z.coerce.number().int().min(1).default(1),
		pageSize: z.coerce.number().int().min(1).max(100).default(20),
	})
	.meta({ id: "PaginationInput" });

export const pageInfoSchema = z
	.object({
		page: z.number().int().min(1),
		pageSize: z.number().int().min(1).max(100),
		totalItems: z.number().int().min(0),
		totalPages: z.number().int().min(0),
	})
	.meta({ id: "PageInfo" });

export const createPaginatedResultSchema = <ItemSchema extends z.ZodType>(itemSchema: ItemSchema) =>
	z.object({
		items: z.array(itemSchema),
		pageInfo: pageInfoSchema,
	});

export type PaginationInput = z.infer<typeof paginationInputSchema>;
export type PageInfo = z.infer<typeof pageInfoSchema>;
