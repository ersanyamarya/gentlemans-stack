import { AppError } from "@gentlemans-stack/app-errors";
import { type Todo, todoSchema } from "@gentlemans-stack/todo-model";
import type { Log } from "evlog";
import type { Connection } from "mongoose";
import { getTodoModel, type TodoDocument } from "./todo.schema";

const toTodo = (document: TodoDocument): Todo =>
	todoSchema.parse({
		createdAt: document.createdAt.toISOString(),
		done: document.done,
		id: document._id.toHexString(),
		title: document.title,
	});

export const createTodoDomainRepository = (mongooseConnection: Connection, logger: Log) => {
	logger.info({ message: "Initializing Todo Domain Repository" });
	const TodoModel = getTodoModel(mongooseConnection);

	return {
		complete: async (id: string): Promise<Todo> => {
			const document = await TodoModel.findByIdAndUpdate(id, { done: true }, { returnDocument: "after" });
			if (!document) {
				throw new AppError("RESOURCE_NOT_FOUND", { resource: "todo" });
			}
			return toTodo(document);
		},
		create: async (title: string): Promise<Todo> => toTodo(await TodoModel.create({ title })),
		delete: async (id: string): Promise<Todo> => {
			const document = await TodoModel.findByIdAndDelete(id);
			if (!document) {
				throw new AppError("RESOURCE_NOT_FOUND", { resource: "todo" });
			}
			return toTodo(document);
		},
		list: async (): Promise<Todo[]> => {
			const documents = await TodoModel.find().sort({ createdAt: 1 });
			return documents.map(toTodo);
		},
	};
};

export type TodoDomainRepository = ReturnType<typeof createTodoDomainRepository>;
