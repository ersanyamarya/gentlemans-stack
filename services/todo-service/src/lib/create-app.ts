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
import type { ClientSession } from "mongoose";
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
	/** How repeated `create` and `update` calls are recognized and answered. */
	idempotency: {
		/** Commits a handler's writes together with its saved answer. A store that cannot join a transaction needs none. */
		runInTransaction?: <T>(work: (dbSession: ClientSession) => Promise<T>) => Promise<T>;
		store: IdempotencyStore;
		/** How long a finished answer is replayed. */
		ttlMs: number;
	};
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
	idempotency,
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
	const replayed = createIdempotencyMiddleware<AuthenticatedContext, ClientSession>({
		createError: (refusal) => new AppError("RESOURCE_CONFLICT", { cause: refusal, resource: "request" }),
		resolveSubject: (context) => context.principal.id,
		resultTtlMs: idempotency.ttlMs,
		runInTransaction: idempotency.runInTransaction,
		store: idempotency.store,
	});
	// Rate limiting runs first so refused calls count. Every procedure is authenticated and intent-checked before the cache
	// is read, so a cached list is never served to a caller who may not read it. The cache key carries the input, which
	// includes `workspaceId`, so workspaces never share an entry.
	const guarded = implement(todoContract)
		// `dbSession` is set for a call with a key: handlers pass it to every read and write.
		.$context<RequestContext & { dbSession?: ClientSession }>()
		.use(rateLimitMiddleware)
		.use(authenticate)
		.use(audited)
		.use(requireIntent)
		.use(traced)
		.use(cacheMiddleware)
		// Innermost, so it saves only the handler's output and a replay has passed every check above.
		.use(replayed);

	const callerId = (context: { principal?: Principal<unknown> }): string => {
		if (!context.principal) {
			throw new AppError("USER_UNAUTHENTICATED", { cause: "missing_token" });
		}
		return context.principal.id;
	};

	const router = implement(todoContract)
		.$context<RequestContext & { dbSession?: ClientSession }>()
		.router({
			complete: guarded.complete.handler(({ input }) => domains.todo.complete({ id: input.id, workspaceId: input.workspaceId })),
			create: guarded.create.handler(({ context, input }) =>
				domains.todo.create({
					ownerId: callerId(context),
					session: context.dbSession,
					title: input.title,
					workspaceId: input.workspaceId,
				})
			),
			delete: guarded.delete.handler(async ({ context, input }) => {
				const { id, version, workspaceId } = input;
				const todo = await domains.todo.findById({ id, workspaceId });
				if (!todo) {
					throw new AppError("RESOURCE_NOT_FOUND", { resource: "todo" });
				}
				// Members delete only their own todos; admins and owners delete any.
				if (context.membership.role === "member" && todo.ownerId !== callerId(context)) {
					throw new AppError("USER_UNAUTHORIZED", { cause: "insufficient_role" }, { intent: "todo:delete" });
				}
				await domains.todo.delete({ id, version, workspaceId });
				return { id };
			}),
			list: guarded.list.handler(({ input }) => domains.todo.list(input.workspaceId)),
			update: guarded.update.handler(({ context, input }) =>
				domains.todo.update({
					done: input.done,
					id: input.id,
					session: context.dbSession,
					title: input.title,
					version: input.version,
					workspaceId: input.workspaceId,
				})
			),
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
