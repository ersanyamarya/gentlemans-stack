import { AppError } from "@gentlemans-stack/app-errors";
import type { Todo } from "@gentlemans-stack/todo-model";
import { todoSchema } from "@gentlemans-stack/todo-model";
import type { Log } from "evlog";
import type { Connection } from "mongoose";
import type { TodoDocument } from "./todo.schema";
import { getTodoModel } from "./todo.schema";

type TodoRef = { id: string; workspaceId: string };

const toTodo = (document: TodoDocument): Todo =>
	todoSchema.parse({
		createdAt: document.createdAt.toISOString(),
		done: document.done,
		id: document._id.toHexString(),
		ownerId: document.ownerId,
		title: document.title,
		workspaceId: document.workspaceId,
	});

const notFound = () => new AppError("RESOURCE_NOT_FOUND", { resource: "todo" });

/** Every method filters by `workspaceId`, so a todo id from another workspace is the same as a missing one. */
export const createTodoDomainRepository = (mongooseConnection: Connection, logger: Log) => {
	logger.info({ message: "Initializing Todo Domain Repository" });
	const TodoModel = getTodoModel(mongooseConnection);

	return {
		complete: async ({ id, workspaceId }: TodoRef): Promise<Todo> => {
			const document = await TodoModel.findOneAndUpdate({ _id: id, workspaceId }, { done: true }, { returnDocument: "after" });
			if (!document) {
				throw notFound();
			}
			return toTodo(document);
		},
		create: async ({ ownerId, title, workspaceId }: { ownerId: string; title: string; workspaceId: string }): Promise<Todo> =>
			toTodo(await TodoModel.create({ ownerId, title, workspaceId })),
		delete: async ({ id, workspaceId }: TodoRef): Promise<Todo> => {
			const document = await TodoModel.findOneAndDelete({ _id: id, workspaceId });
			if (!document) {
				throw notFound();
			}
			return toTodo(document);
		},
		findById: async ({ id, workspaceId }: TodoRef): Promise<Todo | undefined> => {
			const document = await TodoModel.findOne({ _id: id, workspaceId });
			return document ? toTodo(document) : undefined;
		},
		list: async (workspaceId: string): Promise<Todo[]> => {
			const documents = await TodoModel.find({ workspaceId }).sort({ createdAt: 1 });
			return documents.map(toTodo);
		},
	};
};

export type TodoDomainRepository = ReturnType<typeof createTodoDomainRepository>;
