import { appErrorOpenApiCommonSchemas } from "@gentlemans-stack/contract-kit/errors";
import { createTodoInputSchema, deleteTodoResultSchema } from "@gentlemans-stack/todo-contracts";
import { todoIdSchema, todoPageSchema, todoSchema } from "@gentlemans-stack/todo-model";

export const serviceOpenApiSchemas = {
	...appErrorOpenApiCommonSchemas,
	CreateTodoInput: { schema: createTodoInputSchema },
	DeleteTodoResult: { schema: deleteTodoResultSchema },
	Todo: { schema: todoSchema },
	TodoId: { schema: todoIdSchema },
	TodoPage: { schema: todoPageSchema },
};
