import type { CacheStore } from "@gentlemans-stack/cache/cache-store";
import type { RateLimiter } from "@gentlemans-stack/rate-limit/rate-limit-provider";
import { getRequestLogger } from "@gentlemans-stack/request-logger";
import type { HttpBindings } from "@hono/node-server";
import type { ContractRouter, Router } from "@orpc/server";
import { type EvlogVariables, evlog as honoEvlog } from "evlog/hono";
import { Hono } from "hono";
import { compress } from "hono/compress";
import type { RequestContext } from "./context";
import { createOrpcServer, type OrpcServerOptions } from "./orpc-server";
export type GetHealthData = () => Record<string, unknown> | Promise<Record<string, unknown>>;

export type ServiceServerOptions = Omit<OrpcServerOptions, "apiUrl"> & {
	cache: CacheStore;
	getHealthData?: GetHealthData;
	/** Where the health/metadata document is served. Defaults to `/`; set it when `/` belongs to a UI. */
	healthRoute?: string;
	rateLimiter: RateLimiter;
};

type HonoContext = EvlogVariables & {
	Bindings: HttpBindings;
};

const createOrpcRequestContext = (
	c: {
		get: (key: string) => unknown;
		req: { header: () => Record<string, string | undefined>; method: string; path: string };
	},
	dependencies: Pick<RequestContext, "cache" | "rateLimiter">
): RequestContext => {
	const requestLogger = getRequestLogger(c.get("log") as Parameters<typeof getRequestLogger>[0]);
	requestLogger.setContext({
		method: c.req.method,
		path: c.req.path,
	});

	return {
		...dependencies,
		headers: c.req.header(),
		logger: requestLogger,
		principal: undefined,
		responseHeaders: new Headers(),
	};
};

/** Copies headers a middleware set on the context onto the response oRPC produced. */
const applyContextHeaders = (response: Response, context: RequestContext): Response => {
	for (const [name, value] of context.responseHeaders) {
		response.headers.set(name, value);
	}
	return response;
};

export const serviceServerApp = <T extends { [k: string]: ContractRouter<Record<string, unknown>> }>(
	router: Router<T, RequestContext>,
	options: ServiceServerOptions
) => {
	const {
		cache,
		commonSchemas,
		getHealthData,
		healthRoute = "/",
		includeBearerAuth,
		openApiNormalizer,
		rateLimiter,
		serviceName,
		serviceVersion,
	} = options;
	const app = new Hono<HonoContext>();
	app.use(honoEvlog());
	app.use(compress());
	app.get(healthRoute, async (c) =>
		c.json({
			health: getHealthData ? await getHealthData() : { status: "ok" },
			// reqHeaders: c.req.header(),
			service: {
				name: serviceName,
				version: serviceVersion,
			},
			status: "ok",
		})
	);
	const { openAPIHandler, openApiSpec, rpcHandler } = createOrpcServer(router, {
		apiUrl: "/api",
		commonSchemas,
		includeBearerAuth,
		openApiNormalizer,
		serviceName,
		serviceVersion,
	});

	app.get("/openapi.json", async (c) => c.json(await openApiSpec));

	app.get("/docs", (c) => c.html(openAPIDocsHTML(`${serviceName} API Reference`, "/openapi.json")));

	app.all("/api/*", async (c) => {
		const orpcContext = createOrpcRequestContext(c, { cache, rateLimiter });

		const { matched, response } = await openAPIHandler.handle(c.req.raw, {
			context: orpcContext,
			prefix: "/api",
		});
		if (matched) {
			const finished = applyContextHeaders(response, orpcContext);
			return c.newResponse(finished.body, finished);
		}

		return c.text("Not found", 404);
	});

	app.all("/rpc/*", async (c) => {
		const orpcContext = createOrpcRequestContext(c, { cache, rateLimiter });
		const rpcResult = await rpcHandler.handle(c.req.raw, {
			context: orpcContext, // <-- And here
			prefix: "/rpc",
		});
		if (rpcResult.matched) {
			const finished = applyContextHeaders(rpcResult.response, orpcContext);
			return c.newResponse(finished.body, finished);
		}

		return c.text("Not found", 404);
	});

	// all other routes return 404
	app.all("*", (c) => c.notFound());

	return {
		fetch: app.fetch,
		mainRoutes: [healthRoute, "/docs", "/openapi.json", "/rpc", "/api"],
	};
};

const openAPIDocsHTML = (title: string, openApiJsonUrl: string) => `
<!DOCTYPE html>
<html>
  <head>
    <title>${title}</title>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <style>body { margin: 0; }</style>
  </head>
  <body>
    <script id="api-reference" data-url="${openApiJsonUrl}"></script>
    <script src="https://cdn.jsdelivr.net/npm/@scalar/api-reference"></script>
  </body>
</html>
`;

export type ServiceServerApp = typeof serviceServerApp;
