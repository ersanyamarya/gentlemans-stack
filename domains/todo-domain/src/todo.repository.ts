import { AppError } from "@gentlemans-stack/app-errors";
import type { Log } from "evlog";
import type { Connection, Types } from "mongoose";
import { getTodoModel, type TodoDocument } from "./todo.schema";

export type Todo = {
	createdAt: Date;
	done: boolean;
	id: Types.ObjectId;
	title: string;
};

const toTodo = (document: TodoDocument): Todo => ({
	createdAt: document.createdAt,
	done: document.done,
	id: document._id as Types.ObjectId,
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
