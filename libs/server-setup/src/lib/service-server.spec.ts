import { AppError } from "@gentlemans-stack/app-errors";
import type { CacheStore } from "@gentlemans-stack/cache/cache-store";
import { authenticationContractErrors } from "@gentlemans-stack/contract-kit/errors";
import type { RateLimiter } from "@gentlemans-stack/rate-limit/rate-limit-provider";
import { os } from "@orpc/server";
import { describe, expect, it, vi } from "vitest";
import type { RequestContext } from "./context";
import { mergeOpenApiDocuments } from "./openapi-document-merge";
import { createOpenApiNormalizer } from "./openapi-schema-normalizer";
import { createOrpcServer } from "./orpc-server";
import type { ServiceMount } from "./service-server";
import { serviceServerApp } from "./service-server";

const base = os.$context<RequestContext>();
const router = base.router({
	ping: base.route({ method: "GET", path: "/ping" }).handler(() => ({ pong: true })),
});

const serviceOptions = {
	// The ping procedure never touches the cache or the rate limiter.
	cache: {} as CacheStore,
	commonSchemas: {},
	rateLimiter: {} as RateLimiter,
	serviceName: "test-service",
	serviceVersion: "0.0.1",
};

const createApp = (mounts?: ServiceMount[]) => serviceServerApp(router, { ...serviceOptions, mounts });

const baselineSpec = () =>
	createOrpcServer(router, {
		apiUrl: "/api",
		commonSchemas: serviceOptions.commonSchemas,
		serviceName: serviceOptions.serviceName,
		serviceVersion: serviceOptions.serviceVersion,
	}).openApiSpec;

type SpecForAssertions = {
	components: Record<string, Record<string, unknown>>;
	info: unknown;
	paths: Record<string, Record<string, { security?: unknown }>>;
	servers: unknown;
};

const getSpec = async (app: ReturnType<typeof createApp>): Promise<SpecForAssertions> =>
	(await app.fetch(new Request("http://localhost/openapi.json"))).json() as Promise<SpecForAssertions>;

/** An enum component the normalizer would rewrite (it adds `x-enum-varnames`), so it proves the normalizer skipped it. */
const PROVIDER_SCHEMA = { enum: ["email-password"], type: "string" };

/** Shaped like Better Auth's `generateOpenAPISchema()` output, paths relative to the auth base path. */
const authDocument = () => ({
	components: {
		schemas: {
			Provider: PROVIDER_SCHEMA,
			User: { properties: { email: { type: "string" }, provider: { $ref: "#/components/schemas/Provider" } }, type: "object" },
		},
		securitySchemes: { bearerAuth: { scheme: "bearer", type: "http" } },
	},
	info: { title: "Better Auth", version: "1.1.0" },
	openapi: "3.1.1",
	paths: {
		"/sign-in/email": {
			post: {
				operationId: "signInEmail",
				responses: { "200": { content: { "application/json": { schema: { $ref: "#/components/schemas/User" } } } } },
				security: [{ bearerAuth: [] }],
			},
		},
	},
	servers: [{ url: "http://localhost:33001/api/auth" }],
});

const echoHandler = vi.fn(async (request: Request) =>
	Response.json({ body: request.method === "POST" ? await request.text() : null, method: request.method, url: request.url })
);

const COMPONENT_REF = /#\/components\/schemas\/(?<name>\w+)/gu;
const ICON_LINK = /<link rel="icon" href="(?<href>[^"]*)" \/>/u;
const SVG_DATA_URI = /^data:image\/svg\+xml/u;

const docsIcon = async (favicon?: string) => {
	const app = serviceServerApp(router, { ...serviceOptions, favicon });
	const html = await (await app.fetch(new Request("http://localhost/docs"))).text();
	return ICON_LINK.exec(html)?.groups?.href;
};

describe("the request body limit", () => {
	const send = (app: ReturnType<typeof createApp>, body: ReadableStream | string) =>
		app.fetch(new Request("http://localhost/api/auth/echo", { body, duplex: "half", method: "POST" } as RequestInit));
	const streamOf = (text: string) => new Response(text).body as ReadableStream;
	const mounts = [{ handler: echoHandler, path: "/api/auth" }];

	it("accepts one mebibyte and refuses one byte more", async () => {
		const app = createApp(mounts);

		expect((await send(app, "x".repeat(1_048_576))).status).toBe(200);
		expect((await send(app, "x".repeat(1_048_577))).status).toBe(413);
	});

	it("is the service's own when given, and counts a body sent without a length", async () => {
		const app = serviceServerApp(router, { ...serviceOptions, maxBodyBytes: 5, mounts });

		expect(await (await send(app, streamOf("12345"))).json()).toMatchObject({ body: "12345" });
		const refused = await send(app, streamOf("123456"));
		expect(refused.status).toBe(413);
		expect(await refused.text()).toBe("Request body too large");
	});
});

describe("the /docs favicon", () => {
	it("is the stack's icon by default", async () => {
		expect(await docsIcon()).toMatch(SVG_DATA_URI);
	});

	it("is the product's own when given", async () => {
		expect(await docsIcon("https://example.com/icon.png")).toBe("https://example.com/icon.png");
	});

	it("cannot break out of the attribute", async () => {
		expect(await docsIcon('/a.png?x=1&y="><script>')).toBe("/a.png?x=1&amp;y=&quot;>&lt;script>");
	});
});

describe("a product's own unauthorized cause", () => {
	const guarded = base.router({
		report: base
			.errors(authenticationContractErrors)
			.route({ method: "GET", path: "/report" })
			.handler(() => {
				throw new AppError("USER_UNAUTHORIZED", { cause: "plan_limit" });
			}),
	});
	const logger = { error: vi.fn(), info: vi.fn(), setContext: vi.fn(), warn: vi.fn() };
	const app = createOrpcServer(guarded, { apiUrl: "/api", commonSchemas: {}, serviceName: "test", serviceVersion: "0" });

	it("reaches the client through the contract", async () => {
		const { response } = await app.openAPIHandler.handle(new Request("http://localhost/api/report"), {
			context: { logger } as unknown as RequestContext,
			prefix: "/api",
		});

		expect(response?.status).toBe(403);
		expect(await response?.json()).toMatchObject({ code: "USER_UNAUTHORIZED", data: { cause: "plan_limit" } });
	});

	it("leaves no reference to a missing schema in the OpenAPI document", async () => {
		const spec = (await app.openApiSpec) as { components?: { schemas?: Record<string, unknown> } };
		const text = JSON.stringify(spec);
		const referenced = [...text.matchAll(COMPONENT_REF)].map((match) => match.groups?.name ?? "");

		expect(Object.keys(spec.components?.schemas ?? {})).toEqual(expect.arrayContaining(referenced));
		expect(text).not.toContain("UnauthorizedReason");
	});
});

describe("serviceServerApp without mounts", () => {
	it("serves the oRPC spec exactly as createOrpcServer generates it", async () => {
		expect(await getSpec(createApp())).toEqual(await baselineSpec());
	});

	it("sets security headers on every answer without blocking cross-origin CORS calls", async () => {
		const { headers } = await createApp().fetch(new Request("http://localhost/api/ping"));

		expect(headers.get("x-content-type-options")).toBe("nosniff");
		expect(headers.get("x-frame-options")).toBe("SAMEORIGIN");
		expect(headers.get("strict-transport-security")).toContain("max-age=");
		expect(headers.get("referrer-policy")).toBeTruthy();
		expect(headers.has("cross-origin-resource-policy")).toBe(false);
	});

	it("keeps the original main routes and lets oRPC answer every /api path", async () => {
		const app = createApp();
		const notFound = await app.fetch(new Request("http://localhost/api/auth/sign-in/email", { method: "POST" }));

		expect(app.mainRoutes).toEqual(["/", "/docs", "/openapi.json", "/rpc", "/api"]);
		expect(await (await app.fetch(new Request("http://localhost/api/ping"))).json()).toEqual({ pong: true });
		expect(notFound.status).toBe(404);
		expect(await notFound.text()).toBe("Not found");
	});
});

describe("serviceServerApp with a mounted Fetch handler", () => {
	it("allows the W3C trace headers on a mount's credentialed preflight", async () => {
		const origin = "http://localhost:4200";
		const app = createApp([{ corsOrigins: [origin], handler: echoHandler, path: "/api/auth" }]);
		const response = await app.fetch(
			new Request("http://localhost/api/auth/sign-in/email", {
				headers: {
					"access-control-request-headers": "content-type,traceparent,tracestate",
					"access-control-request-method": "POST",
					origin,
				},
				method: "OPTIONS",
			})
		);
		const allowed = response.headers.get("access-control-allow-headers")?.split(",") ?? [];

		expect(allowed).toEqual(expect.arrayContaining(["content-type", "traceparent", "tracestate"]));
	});

	it("routes the mount path and everything under it to the handler, ahead of /api/*", async () => {
		const app = createApp([{ handler: echoHandler, path: "/api/auth" }]);
		const signIn = await app.fetch(
			new Request("http://localhost/api/auth/sign-in/email?redirect=%2F", { body: '{"email":"a@b.c"}', method: "POST" })
		);
		const root = await app.fetch(new Request("http://localhost/api/auth"));

		expect(await signIn.json()).toEqual({
			body: '{"email":"a@b.c"}',
			method: "POST",
			url: "http://localhost/api/auth/sign-in/email?redirect=%2F",
		});
		expect(await root.json()).toMatchObject({ method: "GET", url: "http://localhost/api/auth" });
	});

	it("still serves the oRPC routes and the final 404 for everything else", async () => {
		const app = createApp([{ handler: echoHandler, path: "/api/auth" }]);

		expect(await (await app.fetch(new Request("http://localhost/api/ping"))).json()).toEqual({ pong: true });
		expect((await app.fetch(new Request("http://localhost/api/authors"))).status).toBe(404);
		expect((await app.fetch(new Request("http://localhost/elsewhere"))).status).toBe(404);
	});

	it("passes the handler's own 404 through instead of oRPC's", async () => {
		const handler = () => new Response("auth route not found", { status: 404 });
		const response = await createApp([{ handler, path: "/api/auth" }]).fetch(new Request("http://localhost/api/auth/nope"));

		expect(response.status).toBe(404);
		expect(await response.text()).toBe("auth route not found");
	});

	it("keeps every Set-Cookie header when the response is compressed", async () => {
		const payload = { padding: "x".repeat(4096) };
		const handler = () => {
			const headers = new Headers({ "content-type": "application/json" });
			headers.append("set-cookie", "session=abc; HttpOnly; Path=/");
			headers.append("set-cookie", "csrf=def; Path=/");
			return new Response(JSON.stringify(payload), { headers });
		};
		const response = await createApp([{ handler, path: "/api/auth" }]).fetch(
			new Request("http://localhost/api/auth/get-session", { headers: { "accept-encoding": "gzip" } })
		);
		const body = await new Response(response.body?.pipeThrough(new DecompressionStream("gzip"))).json();

		expect(response.headers.get("content-encoding")).toBe("gzip");
		expect(response.headers.getSetCookie()).toEqual(["session=abc; HttpOnly; Path=/", "csrf=def; Path=/"]);
		expect(body).toEqual(payload);
	});

	it("accepts a handler response with immutable headers", async () => {
		const handler = () => Response.redirect("http://localhost/dashboard", 302);
		const response = await createApp([{ handler, path: "/api/auth" }]).fetch(new Request("http://localhost/api/auth/callback/x"));

		expect(response.status).toBe(302);
		expect(response.headers.get("location")).toBe("http://localhost/dashboard");
	});

	it("appends the mount path, without a trailing slash, to the main routes", () => {
		expect(createApp([{ handler: echoHandler, path: "/api/auth/" }]).mainRoutes).toEqual([
			"/",
			"/docs",
			"/openapi.json",
			"/rpc",
			"/api",
			"/api/auth",
		]);
	});

	it("serves the unchanged oRPC spec when the mount has no OpenAPI document", async () => {
		expect(await getSpec(createApp([{ handler: echoHandler, path: "/api/auth" }]))).toEqual(await baselineSpec());
	});

	it.each([
		["auth", 'must start with "/"'],
		["/", 'must start with "/"'],
	])("rejects the mount path %j", (path, message) => {
		expect(() => createApp([{ handler: echoHandler, path }])).toThrow(message);
	});

	it("rejects an OpenAPI document on a mount outside /api/", () => {
		expect(() =>
			createApp([{ handler: echoHandler, openApi: { document: authDocument, namespace: "Auth" }, path: "/auth" }])
		).toThrow("must sit under /api/");
	});
});

describe("serviceServerApp with a mounted OpenAPI document", () => {
	const createDocumentedApp = (document: () => unknown = authDocument) =>
		createApp([{ handler: echoHandler, openApi: { document, namespace: "Auth" }, path: "/api/auth" }]);

	it("merges the document into /openapi.json under the mount's path relative to /api", async () => {
		const spec = await getSpec(createDocumentedApp());

		expect(Object.keys(spec.paths)).toEqual(["/ping", "/auth/sign-in/email"]);
		expect(spec.servers).toEqual([{ url: "/api" }]);
		expect(spec.info).toEqual({ title: "test-service", version: "0.0.1" });
		expect(spec.components.securitySchemes).toHaveProperty("bearerAuth.bearerFormat", "JWT");
		expect(spec.components.securitySchemes).toHaveProperty("AuthBearerAuth");
		expect(spec.paths["/auth/sign-in/email"].post.security).toEqual([{ AuthBearerAuth: [] }]);
	});

	it("merges after the normalizer, so the mounted document's schemas arrive as written", async () => {
		const normalizedProvider = createOpenApiNormalizer()({
			components: { schemas: { Provider: { ...PROVIDER_SCHEMA } } },
			paths: {},
		}).components.schemas.Provider;
		const spec = await getSpec(createDocumentedApp());

		expect(normalizedProvider).not.toEqual(PROVIDER_SCHEMA);
		expect(spec.components.schemas.AuthProvider).toEqual(PROVIDER_SCHEMA);
		expect(spec).toEqual(
			mergeOpenApiDocuments(await baselineSpec(), [{ document: authDocument(), namespace: "Auth", pathPrefix: "/auth" }])
		);
	});

	it("builds the document only when /openapi.json is first requested", async () => {
		const document = vi.fn(authDocument);
		const app = createDocumentedApp(document);

		expect(document).not.toHaveBeenCalled();
		await getSpec(app);
		await getSpec(app);
		expect(document).toHaveBeenCalledTimes(1);
	});
});

describe("serviceServerApp corsOrigins", () => {
	const allowed = "http://localhost:4200";
	const createCorsApp = (corsOrigins?: string[]) => serviceServerApp(router, { ...serviceOptions, corsOrigins });
	const METHODS: Record<string, string> = { "/api/ping": "GET", "/rpc/ping": "POST" };
	const call = (
		app: ReturnType<typeof createCorsApp>,
		path: string,
		origin: string,
		preflight: boolean,
		requestHeaders = "authorization,content-type"
	) =>
		app.fetch(
			new Request(`http://localhost${path}`, {
				headers: preflight
					? { "access-control-request-headers": requestHeaders, "access-control-request-method": "POST", origin }
					: { origin },
				method: preflight ? "OPTIONS" : METHODS[path],
			})
		);

	for (const path of ["/api/ping", "/rpc/ping"]) {
		for (const preflight of [true, false]) {
			it(`${preflight ? "preflights" : "answers"} ${path} credentialed for a listed origin only`, async () => {
				const app = createCorsApp([allowed]);
				const ok = await call(app, path, allowed, preflight);
				const denied = await call(app, path, "http://evil.example", preflight);

				expect(ok.headers.get("access-control-allow-origin")).toBe(allowed);
				expect(ok.headers.get("access-control-allow-credentials")).toBe("true");
				if (preflight) {
					// biome-ignore lint/suspicious/noConditionalExpect: only a preflight response carries allow-headers
					expect(ok.headers.get("access-control-allow-headers")).toBe("authorization,content-type");
				}
				expect(denied.headers.get("access-control-allow-origin")).toBeNull();
			});
		}
	}

	it("lets a browser send the W3C trace headers to oRPC's routes", async () => {
		const traceHeaders = "content-type,traceparent,tracestate";
		const responses = await Promise.all(
			["/api/ping", "/rpc/ping"].map((path) => call(createCorsApp([allowed]), path, allowed, true, traceHeaders))
		);

		for (const response of responses) {
			expect(response.headers.get("access-control-allow-headers")).toBe(traceHeaders);
		}
	});

	it("lets a browser send idempotency-key and read Retry-After on oRPC's and mounted routes", async () => {
		const app = serviceServerApp(router, {
			...serviceOptions,
			corsOrigins: [allowed],
			mounts: [
				{
					corsOrigins: [allowed],
					handler: () => new Response(null, { headers: { "access-control-expose-headers": "set-auth-token" } }),
					path: "/api/auth",
				},
			],
		});
		await Promise.all(
			["/api/ping", "/rpc/ping", "/api/auth/x"].map(async (path) => {
				const preflight = await call(app, path, allowed, true, "idempotency-key");
				const answer = await app.fetch(
					new Request(`http://localhost${path}`, { headers: { origin: allowed }, method: METHODS[path] ?? "GET" })
				);

				expect(preflight.headers.get("access-control-allow-headers")).toContain("idempotency-key");
				expect(answer.headers.get("access-control-expose-headers")).toBe(
					path === "/api/auth/x" ? "set-auth-token, retry-after" : "retry-after"
				);
			})
		);
	});

	it("keeps oRPC's default CORS when the option is omitted", async () => {
		const response = await call(createCorsApp(), "/api/ping", "http://other.example", false);

		expect(response.headers.get("access-control-allow-origin")).toBe("http://other.example");
		expect(response.headers.get("access-control-allow-credentials")).toBeNull();
		expect(response.headers.get("access-control-expose-headers")).toBe("retry-after");
	});
});
