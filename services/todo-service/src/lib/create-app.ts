import { createAuthenticateMiddleware, createDevAuthProvider, requireRole } from "@gentlemans-stack/auth";
import { createCacheMiddleware } from "@gentlemans-stack/cache/cache.middleware";
import type { CacheStore } from "@gentlemans-stack/cache/cache-store";
import type { RequestContext } from "@gentlemans-stack/server-setup/context";
import { type GetHealthData, serviceServerApp } from "@gentlemans-stack/server-setup/service-server";
import { todoContract } from "@gentlemans-stack/todo-contracts";
import type { TodoDomainRepository } from "@gentlemans-stack/todo-domain";
import { implement } from "@orpc/server";
import { serviceOpenApiSchemas } from "./openapi-schemas";

export type TodoServiceDomains = {
	todo: TodoDomainRepository;
};

type CreateTodoServiceAppParams = {
	cache: CacheStore;
	domains: TodoServiceDomains;
	getHealthData: GetHealthData | undefined;
	serviceName: string;
	serviceVersion: string;
};

export const createTodoServiceApp = ({
	cache,
	domains,
	getHealthData,
	serviceName,
	serviceVersion,
}: CreateTodoServiceAppParams) => {
	const authenticate = createAuthenticateMiddleware<RequestContext>(createDevAuthProvider());
	const cacheMiddleware = createCacheMiddleware<RequestContext>();
	// cache/invalidation apply repo-wide, purely from each procedure's own contract metadata.
	const publicImplementer = implement(todoContract).$context<RequestContext>().use(cacheMiddleware);
	// list stays open (no auth); create/complete/delete require an authenticated caller.
	const protectedImplementer = publicImplementer.use(authenticate).use(requireRole());

	const router = publicImplementer.router({
		complete: protectedImplementer.complete.handler(({ input }) => domains.todo.complete(input.id)),
		create: protectedImplementer.create.handler(({ input }) => domains.todo.create(input.title)),
		delete: protectedImplementer.delete.handler(({ input }) => domains.todo.delete(input.id)),
		list: publicImplementer.list.handler(() => domains.todo.list()),
	});

	return {
		...serviceServerApp(router, {
			cache,
			commonSchemas: serviceOpenApiSchemas,
			getHealthData,
			includeBearerAuth: true,
			serviceName,
			serviceVersion,
		}),
		domains,
	};
};
