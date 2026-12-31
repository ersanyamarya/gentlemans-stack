/**
 * Makes the demo user, workspace and todos through the real services. Then it serves the user's session cookie on
 * localhost, so that every browser can sign in without using up the sign-in rate limit (5 a minute), and puts the todos
 * back before each screen and journey.
 *
 * Used by: `capture.yaml`, as a demo service after iam-service and todo-service. `session.js` calls it from the page.
 */
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import path from "node:path";
import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";

process.loadEnvFile(path.resolve(import.meta.dirname, "../../../.env"));

const IAM_URL = process.env.VITE_IAM_SERVICE_URL ?? "http://localhost:33001";
const TODO_URL = process.env.VITE_TODO_SERVICE_URL ?? "http://localhost:33002";
const UI_URL = `http://localhost:${process.env.UI_PORT ?? 4200}`;
const SESSION_PORT = 35_099;

// A made-up user of a database that is deleted before every run; the password opens nothing else.
const response = await fetch(`${IAM_URL}/api/auth/sign-up/email`, {
	body: JSON.stringify({ email: "ava@example.com", name: "Ava Fischer", password: randomUUID() }),
	headers: { "content-type": "application/json", origin: UI_URL },
	method: "POST",
});
if (!response.ok) {
	throw new Error(`Sign-up failed with HTTP ${response.status}.`);
}
const cookies = response.headers.getSetCookie();
const headers = { cookie: cookies.map((cookie) => cookie.split(";")[0]).join("; "), origin: UI_URL };
const client = (url) => createORPCClient(new RPCLink({ headers, url }));

const workspace = await client(`${IAM_URL}/rpc`).workspaces.create({ name: "Launch Week" });
const todos = client(`${TODO_URL}/rpc`);
const titles = ["Draft the release notes", "Record the product tour", "Check the sign-up flow", "Invite the beta testers"];
const wanted = titles.map((title, index) => ({ done: index < 2, title }));

/**
 * A journey adds and completes todos, so every screen and journey starts from the same list again. Nothing is done when
 * the list is unchanged, which keeps the run under the limit of 30 new todos a minute.
 */
const reset = async () => {
	const workspaceId = workspace.id;
	const { items: found } = await todos.list({ workspaceId });
	const same =
		found.length === wanted.length &&
		wanted.every((todo) => found.some((other) => other.title === todo.title && other.done === todo.done));
	if (same) {
		return;
	}
	// One at a time, last title first: the list shows the newest on top.
	for (const { id } of found) {
		// biome-ignore lint/performance/noAwaitInLoops: the service limits how fast todos change
		await todos.delete({ id, workspaceId });
	}
	for (const { done, title } of wanted.toReversed()) {
		// biome-ignore lint/performance/noAwaitInLoops: the list is ordered by when each todo was made
		const todo = await todos.create({ title, workspaceId });
		if (done) {
			await todos.complete({ id: todo.id, workspaceId });
		}
	}
};
await reset();

createServer(async (_request, reply) => {
	await reset();
	reply.writeHead(204, {
		"access-control-allow-credentials": "true",
		"access-control-allow-origin": UI_URL,
		"set-cookie": cookies,
	});
	reply.end();
}).listen(SESSION_PORT, "localhost", () => process.stdout.write("demo data ready\n"));
