import type { CacheStore } from "@gentlemans-stack/cache/cache-store";
import type { RateLimiter } from "@gentlemans-stack/rate-limit/rate-limit-provider";
import { getRequestLogger } from "@gentlemans-stack/request-logger";
import type { HttpBindings } from "@hono/node-server";
import type { ContractRouter, Router } from "@orpc/server";
import type { EvlogVariables } from "evlog/hono";
import { evlog as honoEvlog } from "evlog/hono";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { compress } from "hono/compress";
import { cors } from "hono/cors";
import { secureHeaders } from "hono/secure-headers";
import { brandFavicon } from "./brand-favicon.g";
import type { RequestContext } from "./context";
import type { ExtraOpenApiDocument } from "./openapi-document-merge";
import { createOpenApiSpecLoader } from "./openapi-document-merge";
import type { OrpcServerOptions } from "./orpc-server";
import { createOrpcServer } from "./orpc-server";
export type GetHealthData = () => Record<string, unknown> | Promise<Record<string, unknown>>;

/** A plain Fetch-API handler mounted beside the oRPC routes, for example Better Auth's `auth.handler` at `/api/auth`. */
export type ServiceMount = {
	/** Browser origins allowed to call the mount with credentials (cookies). Exact origins only, never `*`. Omit for no CORS. */
	corsOrigins?: readonly string[];
	/** Receives the raw request (full URL, body unread); its response is passed through, compressed like any other. */
	handler: (request: Request) => Response | Promise<Response>;
	/** Merges the handler's own OpenAPI document, whose paths are relative to `path`, into `/openapi.json`. */
	openApi?: Pick<ExtraOpenApiDocument, "document" | "namespace">;
	/** Answers `path` and everything under it, ahead of `/api/*`. Must start with `/`; with `openApi` it must sit under `/api/`. */
	path: string;
};

export type ServiceServerOptions = Omit<OrpcServerOptions, "apiUrl"> & {
	cache: CacheStore;
	/** Icon of the `/docs` page, as a URL or data URI. Defaults to the Gentleman's Stack icon. */
	favicon?: string;
	getHealthData?: GetHealthData;
	/** Where the health/metadata document is served. Defaults to `/`; set it when `/` belongs to a UI. */
	healthRoute?: string;
	/** Route globs the request logger skips, for paths that carry credentials, such as `/api/auth/reset-password/**`. */
	logExclude?: string[];
	/** Largest request body in bytes, for every route and mount; a larger one is refused with 413. Defaults to 1 MiB. */
	maxBodyBytes?: number;
	mounts?: readonly ServiceMount[];
	rateLimiter: RateLimiter;
};

const API_PREFIX = "/api";
const DEFAULT_MAX_BODY_BYTES = 1_048_576;
const TRAILING_SLASHES_PATTERN = /\/+$/u;

const resolveMountPath = ({ openApi, path }: ServiceMount): string => {
	const mountPath = path.replace(TRAILING_SLASHES_PATTERN, "");
	if (!mountPath.startsWith("/")) {
		throw new Error(`Mount path "${path}" must start with "/"`);
	}
	if (openApi && !mountPath.startsWith(`${API_PREFIX}/`)) {
		throw new Error(`Mount path "${path}" has an OpenAPI document, so it must sit under ${API_PREFIX}/ (the document's server)`);
	}
	return mountPath;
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

// `traceparent` and `tracestate` let the browser continue its trace into the service (W3C Trace Context); without them
// the preflight fails and every call from the UI breaks. oRPC's own routes echo the requested headers instead.
const MOUNT_ALLOW_HEADERS = ["content-type", "authorization", "idempotency-key", "traceparent", "tracestate"];

export const serviceServerApp = <T extends { [k: string]: ContractRouter<Record<string, unknown>> }>(
	router: Router<T, RequestContext>,
	options: ServiceServerOptions
) => {
	const {
		cache,
		commonSchemas,
		corsOrigins,
		favicon = brandFavicon,
		getHealthData,
		healthRoute = "/",
		includeBearerAuth,
		logExclude,
		maxBodyBytes = DEFAULT_MAX_BODY_BYTES,
		mounts = [],
		openApiNormalizer,
		rateLimiter,
		serviceName,
		serviceVersion,
	} = options;
	const resolvedMounts = mounts.map((mount) => ({ ...mount, path: resolveMountPath(mount) }));
	const app = new Hono<HonoContext>();
	app.use(honoEvlog(logExclude ? { exclude: logExclude } : undefined));
	app.use(compress());
	// Browsers call these APIs cross-origin with CORS, so the resource and embedder policies stay off; the rest keep Hono's defaults.
	app.use(secureHeaders({ crossOriginEmbedderPolicy: false, crossOriginResourcePolicy: false }));
	app.use(bodyLimit({ maxSize: maxBodyBytes, onError: (c) => c.text("Request body too large", 413) }));
	// Registered before `/api/*` (Hono runs the first matching handler), so `/api/auth/...` never reaches oRPC's 404.
	for (const { corsOrigins: mountOrigins, handler, path } of resolvedMounts) {
		for (const route of [path, `${path}/*`]) {
			if (mountOrigins?.length) {
				app.use(route, cors({ allowHeaders: MOUNT_ALLOW_HEADERS, credentials: true, origin: [...mountOrigins] }));
			}
			app.all(route, async (c) => {
				const response = await handler(c.req.raw);
				// A copy with mutable headers, since middleware (compress's Vary) may set headers on a handler's immutable response.
				const copy = new Response(response.body, response);
				// Appended here, because `cors()`'s `exposeHeaders` would replace the handler's own list (Better Auth's `set-auth-token`).
				if (mountOrigins?.length) {
					copy.headers.append("access-control-expose-headers", "retry-after");
				}
				return copy;
			});
		}
	}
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
		corsOrigins,
		includeBearerAuth,
		openApiNormalizer,
		serviceName,
		serviceVersion,
	});

	// Mount documents merge into the normalized oRPC spec; see openapi-document-merge.ts for why the normalizer skips them.
	const getOpenApiSpec = createOpenApiSpecLoader(
		openApiSpec,
		resolvedMounts.flatMap(({ openApi, path }) => (openApi ? [{ ...openApi, pathPrefix: path.slice(API_PREFIX.length) }] : []))
	);
	app.get("/openapi.json", async (c) => c.json(await getOpenApiSpec()));

	app.get("/docs", (c) =>
		c.html(openAPIDocsHTML({ favicon, openApiJsonUrl: "/openapi.json", title: `${serviceName} API Reference` }))
	);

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
		mainRoutes: [healthRoute, "/docs", "/openapi.json", "/rpc", "/api", ...resolvedMounts.map(({ path }) => path)],
	};
};

const escapeAttribute = (value: string) => value.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");

const openAPIDocsHTML = ({ favicon, openApiJsonUrl, title }: { favicon: string; openApiJsonUrl: string; title: string }) => `
<!DOCTYPE html>
<html>
  <head>
    <title>${title}</title>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <link rel="icon" href="${escapeAttribute(favicon)}" />
    <style>body { margin: 0; }</style>
  </head>
  <body>
    <script id="api-reference" data-url="${openApiJsonUrl}"></script>
    <script src="https://cdn.jsdelivr.net/npm/@scalar/api-reference"></script>
  </body>
</html>
`;

export type ServiceServerApp = typeof serviceServerApp;
