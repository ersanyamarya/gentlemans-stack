import type { workspaceContract } from "@gentlemans-stack/workspace-contracts";
import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import type { ContractRouterClient } from "@orpc/contract";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";

const IAM_SERVICE_URL = import.meta.env.VITE_IAM_SERVICE_URL ?? "http://localhost:33001";

type IamClientContext = {
	/** Lets iam-service replay a create or a rename instead of running it twice. */
	idempotencyKey?: string;
};

// The session cookie is httpOnly and set by iam-service, so the browser must send it cross-origin.
const link = new RPCLink<IamClientContext>({
	fetch: (request, init) => globalThis.fetch(request, { ...init, credentials: "include" }),
	headers: ({ context }): Record<string, string> => (context.idempotencyKey ? { "idempotency-key": context.idempotencyKey } : {}),
	url: `${IAM_SERVICE_URL}/rpc`,
});

export const iamClient: ContractRouterClient<typeof workspaceContract, IamClientContext> = createORPCClient(link);

export const iamOrpc = createTanstackQueryUtils(iamClient);
