import { z } from "zod";

export const createMutationResultSchema = <IdSchema extends z.ZodType>(idSchema: IdSchema) =>
	z
		.object({
			affectedCount: z.number().int().min(0),
			affectedIds: z.array(idSchema),
		})
		.meta({ id: "MutationResult" });
