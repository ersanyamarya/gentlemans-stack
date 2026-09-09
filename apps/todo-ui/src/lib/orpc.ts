import type { todoContract } from "@gentlemans-stack/todo-contracts";
import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import type { ContractRouterClient } from "@orpc/contract";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";

const TODO_SERVICE_URL = import.meta.env.VITE_TODO_SERVICE_URL ?? "http://localhost:3000";

// DevAuthProvider accepts any bearer token as the caller's id — swap this for a real
// session token once todo-service is switched to createJwtAuthProvider.
const link = new RPCLink({
	headers: () => ({ authorization: "Bearer todo-ui-dev-user" }),
	url: `${TODO_SERVICE_URL}/rpc`,
});

export const todoClient: ContractRouterClient<typeof todoContract> = createORPCClient(link);

export const orpc = createTanstackQueryUtils(todoClient);
