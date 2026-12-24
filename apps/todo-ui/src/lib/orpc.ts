import type { todoContract } from "@gentlemans-stack/todo-contracts";
import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import type { ContractRouterClient } from "@orpc/contract";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";

const TODO_SERVICE_URL = import.meta.env.VITE_TODO_SERVICE_URL ?? "http://localhost:33002";

// todo-service verifies the IAM session cookie, so the browser must send it cross-origin (same site, credentialed CORS).
type TodoClientContext = {
	/** Lets todo-service replay a create instead of running it twice. */
	idempotencyKey?: string;
};

const link = new RPCLink<TodoClientContext>({
	fetch: (request, init) => globalThis.fetch(request, { ...init, credentials: "include" }),
	headers: ({ context }): Record<string, string> => (context.idempotencyKey ? { "idempotency-key": context.idempotencyKey } : {}),
	url: `${TODO_SERVICE_URL}/rpc`,
});

export const todoClient: ContractRouterClient<typeof todoContract, TodoClientContext> = createORPCClient(link);

export const orpc = createTanstackQueryUtils(todoClient);
