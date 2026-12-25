# Handler and Transport Patterns

Adapt these patterns to actual contracts and dependency types. Build valid data from shared schemas; do not silence invalid fixtures with casts. The examples drive iam-service's workspace procedures; `services/iam-service/__tests__/workspaces.spec.ts` covers the same routes with real repositories.

## Transport Spec (recommended default)

Drive the service's real composition root through its Fetch-compatible `app.fetch`, with doubles for the repositories and for Better Auth's `getSession`. A service that does not depend on the test helpers yet needs `pnpm add @gentlemans-stack/test-support --filter <service> --workspace -D` first:

```typescript
import type { AuditDomainRepository } from "@gentlemans-stack/audit-domain";
import { createCacheStore } from "@gentlemans-stack/cache/cache-store";
import { createMemoryCacheProvider } from "@gentlemans-stack/cache/memory-cache-provider";
import { createMemoryRateLimitProvider } from "@gentlemans-stack/rate-limit/memory-rate-limit-provider";
import { createRateLimiter } from "@gentlemans-stack/rate-limit/rate-limiter";
import { createDependencyDouble, generateObjectId } from "@gentlemans-stack/test-support";
import type { InvitationDomainRepository, WorkspaceDomainRepository } from "@gentlemans-stack/workspace-domain";
import { expect, it, vi } from "vitest";
import type { IamAuth } from "../src/lib/auth";
import { createIamServiceApp } from "../src/lib/create-app";

const workspaceFixture = () => ({
	createdAt: new Date().toISOString(),
	id: generateObjectId(),
	members: [{ role: "owner" as const, userId: "user-1" }],
	name: "Home",
});

const createApp = () => {
	const workspace = createDependencyDouble<WorkspaceDomainRepository>(["create", "findById", "findMemberRole"]);
	const audit = createDependencyDouble<AuditDomainRepository>(["record"]);
	const getSession = vi.fn().mockResolvedValue({ user: { email: "person@example.com", id: "user-1", role: "user" } });
	const app = createIamServiceApp({
		auth: { api: { generateOpenAPISchema: vi.fn(), getSession }, handler: vi.fn() } as unknown as IamAuth,
		cache: createCacheStore(createMemoryCacheProvider()),
		corsOrigins: [],
		domains: { audit, invitation: {} as InvitationDomainRepository, workspace },
		getHealthData: undefined,
		rateLimiter: createRateLimiter(createMemoryRateLimitProvider()),
		serviceName: "iam-service",
		serviceVersion: "0.0.1",
	});
	return { app, getSession, workspace };
};

const createRequest = (headers: Record<string, string> = { authorization: "Bearer test-token" }) =>
	new Request("http://localhost/api/workspaces", {
		body: JSON.stringify({ name: "Home" }),
		headers: { "content-type": "application/json", ...headers },
		method: "POST",
	});

it("creates a workspace owned by the caller", async () => {
	const { app, workspace } = createApp();
	workspace.create.mockResolvedValue(workspaceFixture());

	const response = await app.fetch(createRequest());

	expect(response.status).toBe(200);
	expect(workspace.create).toHaveBeenCalledWith({ name: "Home", ownerId: "user-1" });
});
```

## Auth Denial

```typescript
it("rejects creating a workspace without a credential", async () => {
	const { app, workspace } = createApp();

	const response = await app.fetch(createRequest({}));

	expect(response.status).toBe(401);
	expect(workspace.create).not.toHaveBeenCalled();
});
```

## Dependency Failure

```typescript
it("answers 500 when the repository fails", async () => {
	const { app, workspace } = createApp();
	workspace.create.mockRejectedValue(new Error("database unavailable"));

	const response = await app.fetch(createRequest());

	expect(response.status).toBe(500);
});
```
