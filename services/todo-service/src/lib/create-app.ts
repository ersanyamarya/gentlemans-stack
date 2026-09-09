import { createAuthenticateMiddleware, createDevAuthProvider, requireRole } from "@gentlemans-stack/auth";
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
	domains: TodoServiceDomains;
	getHealthData: GetHealthData | undefined;
	serviceName: string;
	serviceVersion: string;
};

export const createTodoServiceApp = ({ domains, getHealthData, serviceName, serviceVersion }: CreateTodoServiceAppParams) => {
	const authenticate = createAuthenticateMiddleware<RequestContext>(createDevAuthProvider());
	const publicImplementer = implement(todoContract).$context<RequestContext>();
	// list stays open (no auth); create/complete/delete require an authenticated caller.
	const protectedImplementer = publicImplementer.use(authenticate).use(requireRole());

	const router = publicImplementer.router({
		complete: protectedImplementer.complete.handler(({ input }) => domains.todo.complete(input.id.toString())),
		create: protectedImplementer.create.handler(({ input }) => domains.todo.create(input.title)),
		delete: protectedImplementer.delete.handler(({ input }) => domains.todo.delete(input.id.toString())),
		list: publicImplementer.list.handler(() => domains.todo.list()),
	});

	return {
		...serviceServerApp(router, {
			commonSchemas: serviceOpenApiSchemas,
			getHealthData,
			includeBearerAuth: true,
			serviceName,
			serviceVersion,
		}),
		domains,
	};
};
