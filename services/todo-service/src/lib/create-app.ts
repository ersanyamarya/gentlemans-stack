import { AppError } from "@gentlemans-stack/app-errors";
import type { AuditDomainRepository } from "@gentlemans-stack/audit-domain";
import { createAuditMiddleware } from "@gentlemans-stack/audit-domain";
import type { AuthProvider, Principal } from "@gentlemans-stack/auth";
import { createAuthenticateMiddleware } from "@gentlemans-stack/auth";
import { createRequireIntent } from "@gentlemans-stack/auth-iam";
import { createCacheMiddleware } from "@gentlemans-stack/cache/cache.middleware";
import type { CacheStore } from "@gentlemans-stack/cache/cache-store";
import { createIdempotencyMiddleware } from "@gentlemans-stack/idempotency/idempotency.middleware";
import type { IdempotencyStore } from "@gentlemans-stack/idempotency/idempotency-store";
import { createMetrics } from "@gentlemans-stack/observability";
import { createSpanMiddleware } from "@gentlemans-stack/observability/orpc-middleware";
import type { RateLimiter } from "@gentlemans-stack/rate-limit/rate-limit-provider";
import { createClientIpRateLimitMiddleware } from "@gentlemans-stack/server-setup/client-ip-rate-limit";
import type { RequestContext } from "@gentlemans-stack/server-setup/context";
import type { GetHealthData } from "@gentlemans-stack/server-setup/service-server";
import { serviceServerApp } from "@gentlemans-stack/server-setup/service-server";
import { todoContract } from "@gentlemans-stack/todo-contracts";
import type { TodoDomainRepository } from "@gentlemans-stack/todo-domain";
import type { WorkspaceIntent, WorkspaceRole } from "@gentlemans-stack/workspace-model";
import { isRoleAllowed } from "@gentlemans-stack/workspace-model";
import { implement } from "@orpc/server";
import { serviceOpenApiSchemas } from "./openapi-schemas";

export type TodoServiceDomains = {
	audit: AuditDomainRepository;
	todo: TodoDomainRepository;
};

/** The context after authentication: `principal` is always set, so the intent guard and the handlers can rely on it. */
type AuthenticatedContext = RequestContext & { principal: Principal<unknown> };

/** The caller's role in a workspace, or `undefined` when they are not a member. */
type ResolveRole = (params: { userId: string; workspaceId: string }) => Promise<WorkspaceRole | undefined>;

type CreateTodoServiceAppParams = {
	/** Verifies the caller's credential (the IAM session provider in production). */
	authProvider: AuthProvider<RequestContext, unknown>;
	cache: CacheStore;
	/** Browser origins allowed to call `/rpc` and `/api` with cookies. */
	corsOrigins: readonly string[];
	domains: TodoServiceDomains;
	getHealthData: GetHealthData | undefined;
	idempotencyStore: IdempotencyStore;
	rateLimiter: RateLimiter;
	resolveRole: ResolveRole;
	serviceName: string;
	serviceVersion: string;
};

export const createTodoServiceApp = ({
	authProvider,
	cache,
	corsOrigins,
	domains,
	getHealthData,
	idempotencyStore,
	rateLimiter,
	resolveRole,
	serviceName,
	serviceVersion,
}: CreateTodoServiceAppParams) => {
	const { authFailures } = createMetrics();
	// Prometheus cannot see a series' first value as an increase, so start at zero and the first event counts.
	authFailures.add(0);
	const authenticate = createAuthenticateMiddleware<RequestContext, unknown>(authProvider, {
		onFailure: () => authFailures.add(1),
	});
	const requireIntent = createRequireIntent<AuthenticatedContext, WorkspaceIntent, WorkspaceRole>({
		isIntentAllowed: isRoleAllowed,
		resolveRole: ({ userId, workspaceId }) => resolveRole({ userId, workspaceId }),
	});
	// Before the intent guard, so a denied attempt is recorded too.
	const audited = createAuditMiddleware<AuthenticatedContext>({ auditRepository: domains.audit, service: serviceName });
	// After the intent guard, so the span carries the caller and the workspace.
	const traced = createSpanMiddleware();
	const cacheMiddleware = createCacheMiddleware<RequestContext>();
	const rateLimitMiddleware = createClientIpRateLimitMiddleware();
	const idempotency = createIdempotencyMiddleware<AuthenticatedContext>({
		createError: (refusal) => new AppError("RESOURCE_CONFLICT", { cause: refusal, resource: "request" }),
		// A Redis outage must not stop people from adding todos; a rare duplicate is easy to delete.
		onStoreFailure: "open",
		resolveSubject: (context) => context.principal.id,
		store: idempotencyStore,
	});
	// Rate limiting runs first so refused calls count. Every procedure is authenticated and intent-checked before the cache
	// is read, so a cached list is never served to a caller who may not read it. The cache key carries the input, which
	// includes `workspaceId`, so workspaces never share an entry.
	const guarded = implement(todoContract)
		.$context<RequestContext>()
		.use(rateLimitMiddleware)
		.use(authenticate)
		.use(audited)
		.use(requireIntent)
		.use(traced)
		.use(cacheMiddleware)
		// Innermost, so it saves only the handler's output and a replay has passed every check above.
		.use(idempotency);

	const callerId = (context: { principal?: Principal<unknown> }): string => {
		if (!context.principal) {
			throw new AppError("USER_UNAUTHENTICATED", { cause: "missing_token" });
		}
		return context.principal.id;
	};

	const router = implement(todoContract)
		.$context<RequestContext>()
		.router({
			complete: guarded.complete.handler(({ input }) => domains.todo.complete({ id: input.id, workspaceId: input.workspaceId })),
			create: guarded.create.handler(({ context, input }) =>
				domains.todo.create({ ownerId: callerId(context), title: input.title, workspaceId: input.workspaceId })
			),
			delete: guarded.delete.handler(async ({ context, input }) => {
				const { id, workspaceId } = input;
				const todo = await domains.todo.findById({ id, workspaceId });
				if (!todo) {
					throw new AppError("RESOURCE_NOT_FOUND", { resource: "todo" });
				}
				// Members delete only their own todos; admins and owners delete any.
				if (context.membership.role === "member" && todo.ownerId !== callerId(context)) {
					throw new AppError("USER_UNAUTHORIZED", { cause: "insufficient_role" }, { intent: "todo:delete" });
				}
				await domains.todo.delete({ id, workspaceId });
				return { id };
			}),
			list: guarded.list.handler(({ input }) => domains.todo.list(input.workspaceId)),
		});

	return {
		...serviceServerApp(router, {
			cache,
			commonSchemas: serviceOpenApiSchemas,
			corsOrigins,
			getHealthData,
			includeBearerAuth: true,
			rateLimiter,
			serviceName,
			serviceVersion,
		}),
		domains,
	};
};
