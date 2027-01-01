import type { TodoDomainRepository } from "@gentlemans-stack/todo-domain";

type PurgeOrphanedTodosDeps = {
	/** Whether the database holds any workspace at all. */
	hasAnyWorkspace: () => Promise<boolean>;
	todos: Pick<TodoDomainRepository, "countByWorkspace" | "deleteForWorkspace">;
	/** `undefined` only when the workspace is gone. It must throw when it cannot tell. */
	findWorkspace: (workspaceId: string) => Promise<unknown>;
};

const WORKSPACE_ID = /^[0-9a-f]{24}$/u;

/**
 * Deletes the todos of workspaces that no longer exist. A workspace that is still stored keeps its todos, whatever its state.
 * Every workspace is checked before the first delete, so a check that fails deletes nothing.
 */
export const createOrphanedTodoPurge =
	({ findWorkspace, hasAnyWorkspace, todos }: PurgeOrphanedTodosDeps) =>
	async ({ apply }: { apply: boolean }) => {
		const counts = await todos.countByWorkspace();
		// No workspace at all is far more likely the wrong database than every workspace deleted.
		if (counts.length > 0 && !(await hasAnyWorkspace())) {
			throw new Error("The database has todos but no workspace at all. Check MONGO_URI and MONGO_DB_NAME. Nothing was deleted.");
		}
		const orphans: { count: number; workspaceId: string }[] = [];
		for (const { count, workspaceId } of counts) {
			if (!(typeof workspaceId === "string" && WORKSPACE_ID.test(workspaceId))) {
				throw new Error(`Todos have a workspace id that is not one: ${JSON.stringify(workspaceId)}. Nothing was deleted.`);
			}
			// biome-ignore lint/performance/noAwaitInLoops: one read at a time, so a purge never floods the shared database.
			if ((await findWorkspace(workspaceId)) === undefined) {
				orphans.push({ count, workspaceId });
			}
		}
		let deleted = 0;
		if (apply) {
			for (const { workspaceId } of orphans) {
				// biome-ignore lint/performance/noAwaitInLoops: one delete at a time, for the same reason.
				deleted += await todos.deleteForWorkspace(workspaceId);
			}
		}
		return { deleted, orphans };
	};
