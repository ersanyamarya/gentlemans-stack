import { AppError } from "@gentlemans-stack/app-errors";
import { matchVersion } from "@gentlemans-stack/mongodb-connector/record-version";
import type { Todo, TodoPage } from "@gentlemans-stack/todo-model";
import { todoSchema } from "@gentlemans-stack/todo-model";
import type { Log } from "evlog";
import type { ClientSession, Connection } from "mongoose";
import type { TodoDocument } from "./todo.schema";
import { getTodoModel } from "./todo.schema";

type TodoListQuery = { cursor?: string; limit: number; workspaceId: string };
type TodoRef = { id: string; workspaceId: string };

const toTodo = (document: TodoDocument): Todo =>
	todoSchema.parse({
		createdAt: document.createdAt.toISOString(),
		done: document.done,
		id: document._id.toHexString(),
		ownerId: document.ownerId,
		title: document.title,
		version: document.version,
		workspaceId: document.workspaceId,
	});

const notFound = () => new AppError("RESOURCE_NOT_FOUND", { resource: "todo" });

/** Every method filters by `workspaceId`, so a todo id from another workspace is the same as a missing one. */
export const createTodoDomainRepository = (mongooseConnection: Connection, logger: Log) => {
	logger.info({ message: "Initializing Todo Domain Repository" });
	const TodoModel = getTodoModel(mongooseConnection);

	/** Why a write filtered by version matched nothing: the todo is gone, or someone else changed it. */
	const versionMiss = async ({ id, workspaceId }: TodoRef, session?: ClientSession) =>
		(await TodoModel.exists({ _id: id, workspaceId }).session(session ?? null))
			? new AppError("RESOURCE_CONFLICT", { cause: "version_outdated", resource: "todo" })
			: notFound();

	return {
		/** Raises the version only when it changes `done`, so completing twice is harmless. */
		complete: async ({ id, workspaceId }: TodoRef): Promise<Todo> => {
			const document =
				(await TodoModel.findOneAndUpdate(
					{ _id: id, done: { $ne: true }, workspaceId },
					{ $inc: { version: 1 }, $set: { done: true } },
					{ returnDocument: "after" }
				)) ?? (await TodoModel.findOne({ _id: id, workspaceId }));
			if (!document) {
				throw notFound();
			}
			return toTodo(document);
		},
		/** How many todos each workspace has, for maintenance jobs. The only read that is not scoped to one workspace. */
		countByWorkspace: async (): Promise<{ count: number; workspaceId: string }[]> => {
			const groups = await TodoModel.aggregate<{ _id: string; count: number }>([
				{ $group: { _id: "$workspaceId", count: { $sum: 1 } } },
				{ $sort: { _id: 1 } },
			]);
			return groups.map(({ _id, count }) => ({ count, workspaceId: _id }));
		},
		create: async ({
			ownerId,
			session,
			title,
			workspaceId,
		}: {
			ownerId: string;
			session?: ClientSession;
			title: string;
			workspaceId: string;
		}): Promise<Todo> => {
			const [document] = await TodoModel.create([{ ownerId, title, workspaceId }], { session });
			// biome-ignore lint/style/noNonNullAssertion: one document in gives one document out.
			return toTodo(document!);
		},
		/** With `version`, deletes only that version of the todo. */
		delete: async ({ id, version, workspaceId }: TodoRef & { version?: number }): Promise<Todo> => {
			const document = await TodoModel.findOneAndDelete({ _id: id, workspaceId, ...matchVersion(version) });
			if (!document) {
				throw await versionMiss({ id, workspaceId });
			}
			return toTodo(document);
		},
		/** Removes every todo of one workspace for good, and returns how many there were. */
		deleteForWorkspace: async (workspaceId: string): Promise<number> => {
			const { deletedCount } = await TodoModel.deleteMany({ workspaceId });
			return deletedCount;
		},
		findById: async ({ id, workspaceId }: TodoRef): Promise<Todo | undefined> => {
			const document = await TodoModel.findOne({ _id: id, workspaceId });
			return document ? toTodo(document) : undefined;
		},
		/** Newest first. `cursor` is the last id of the page before, so a new todo never moves the pages after it. */
		list: async ({ cursor, limit, workspaceId }: TodoListQuery): Promise<TodoPage> => {
			const documents = await TodoModel.find({ workspaceId, ...(cursor ? { _id: { $lt: cursor } } : {}) })
				.sort({ _id: -1 })
				.limit(limit + 1);
			const items = documents.slice(0, limit).map(toTodo);
			return { items, ...(documents.length > limit ? { nextCursor: items.at(-1)?.id } : {}) };
		},
		/** Changes the todo if it is still at `version`, and raises the version in the same write. */
		update: async ({
			done,
			id,
			session,
			title,
			version,
			workspaceId,
		}: TodoRef & { done?: boolean; session?: ClientSession; title?: string; version: number }): Promise<Todo> => {
			const document = await TodoModel.findOneAndUpdate(
				{ _id: id, workspaceId, ...matchVersion(version) },
				// Mongoose leaves an `undefined` field as it is, so only what was sent changes.
				{ $inc: { version: 1 }, $set: { done, title } },
				{ returnDocument: "after", session }
			);
			if (!document) {
				throw await versionMiss({ id, workspaceId }, session);
			}
			return toTodo(document);
		},
	};
};

export type TodoDomainRepository = ReturnType<typeof createTodoDomainRepository>;
