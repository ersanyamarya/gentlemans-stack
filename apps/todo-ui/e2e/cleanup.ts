import type { APIRequestContext, APIResponse } from "@playwright/test";
import { IAM_URL, TODO_URL, UI_URL } from "./env";

// Deletes an account and what it made, through the same API the app uses, as that account: its todos, then the workspaces it
// owns (deleting a workspace removes the other members' membership), then the account itself. Better Auth lets a session that
// is still fresh delete its own account without the password, so no sign-in is spent. Errors name the step and the HTTP status,
// never a response body.

// Better Auth checks the Origin of a request that carries cookies, and Node-side requests send none.
const headers = { origin: UI_URL };

const HTTP_UNAUTHORIZED = 401;
const HTTP_NOT_FOUND = 404;

type Workspace = { id: string; members: { role: string; userId: string }[] };
type TodoPage = { items: { id: string }[] };

const ok = (step: string, response: APIResponse) => {
	if (!response.ok()) {
		throw new Error(`${step} failed with HTTP ${response.status()}`);
	}
};

const jsonOf = async <T>(step: string, response: APIResponse): Promise<T> => {
	ok(step, response);
	return (await response.json()) as T;
};

/** Deletes page after page until the list is empty. */
const deleteTodos = async (api: APIRequestContext, workspaceId: string): Promise<void> => {
	const { items } = await jsonOf<TodoPage>("list todos", await api.get(`${TODO_URL}/api/`, { headers, params: { workspaceId } }));
	if (items.length === 0) {
		return;
	}
	await Promise.all(
		items.map(async ({ id }) => ok("delete todo", await api.delete(`${TODO_URL}/api/${id}`, { data: { workspaceId }, headers })))
	);
	await deleteTodos(api, workspaceId);
};

/** Returns false when the account is already gone (its session no longer works). Throws when a step fails. */
export const deleteAccountAndData = async (api: APIRequestContext): Promise<boolean> => {
	const sessionResponse = await api.get(`${IAM_URL}/api/auth/get-session`, { headers });
	const session = sessionResponse.ok() ? ((await sessionResponse.json()) as { user?: { id: string } } | null) : null;
	if (!session?.user) {
		return false;
	}
	const userId = session.user.id;

	const workspacesResponse = await api.get(`${IAM_URL}/api/workspaces`, { headers });
	if (workspacesResponse.status() === HTTP_UNAUTHORIZED) {
		return false;
	}
	const workspaces = await jsonOf<Workspace[]>("list workspaces", workspacesResponse);
	const owned = workspaces.filter(({ members }) => members.some((m) => m.userId === userId && m.role === "owner"));
	await Promise.all(
		owned.map(async (workspace) => {
			await deleteTodos(api, workspace.id);
			ok("delete workspace", await api.delete(`${IAM_URL}/api/workspaces/${workspace.id}`, { headers }));
		})
	);

	const deleted = await api.post(`${IAM_URL}/api/auth/delete-user`, { data: {}, headers });
	if (deleted.status() === HTTP_UNAUTHORIZED || deleted.status() === HTTP_NOT_FOUND) {
		return false;
	}
	ok("delete account", deleted);
	return true;
};
