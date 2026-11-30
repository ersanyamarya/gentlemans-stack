import { describe, expect, it, vi } from "vitest";
import { createOpenApiSpecLoader, mergeOpenApiDocuments } from "./openapi-document-merge";

type Json = Record<string, unknown>;

/** Every `$ref` in `document`, each paired with whether it resolves as a JSON pointer inside `document`. */
const collectRefs = (document: Json): { ref: string; resolves: boolean }[] => {
	const refs: string[] = [];
	const walk = (value: unknown): void => {
		if (Array.isArray(value)) {
			value.forEach(walk);
		} else if (typeof value === "object" && value !== null) {
			for (const [key, child] of Object.entries(value)) {
				if (key === "$ref" && typeof child === "string") {
					refs.push(child);
				} else {
					walk(child);
				}
			}
		}
	};
	walk(document);
	return refs.map((ref) => {
		const target = ref
			.slice(2)
			.split("/")
			.map((segment) => segment.replaceAll("~1", "/").replaceAll("~0", "~"))
			.reduce<unknown>((node, segment) => (node as Json | undefined)?.[segment], document);
		return { ref, resolves: ref.startsWith("#/") && target !== undefined };
	});
};

const createServiceDocument = () => ({
	components: {
		schemas: { User: { properties: { id: { type: "string" } }, type: "object" } },
		securitySchemes: { bearerAuth: { scheme: "bearer", type: "http" } },
	},
	info: { title: "iam-service", version: "0.0.1" },
	openapi: "3.1.1",
	paths: {
		"/users": {
			get: {
				operationId: "users.list",
				responses: { "200": { content: { "application/json": { schema: { $ref: "#/components/schemas/User" } } } } },
				security: [{ bearerAuth: [] }],
			},
		},
	},
	servers: [{ url: "/api" }],
});

/** Shaped like Better Auth's `generateOpenAPISchema()` output. */
const createAuthDocument = () => ({
	components: {
		schemas: {
			Session: { properties: { user: { $ref: "#/components/schemas/User" } }, type: "object" },
			User: { properties: { email: { type: "string" } }, type: "object" },
		},
		securitySchemes: {
			apiKeyCookie: { in: "cookie", name: "apiKeyCookie", type: "apiKey" },
			bearerAuth: { scheme: "bearer", type: "http" },
		},
	},
	info: { title: "Better Auth", version: "1.1.0" },
	openapi: "3.1.1",
	paths: {
		"/get-session": {
			get: {
				operationId: "getSession",
				responses: { "200": { content: { "application/json": { schema: { $ref: "#/components/schemas/Session" } } } } },
				tags: ["Default"],
			},
		},
		"/sign-in/email": {
			parameters: [{ in: "query", name: "redirect", schema: { type: "string" } }],
			post: {
				operationId: "signInEmail",
				responses: { "200": { content: { "application/json": { schema: { $ref: "#/components/schemas/User" } } } } },
				security: [{ bearerAuth: [] }],
				tags: ["Default"],
			},
		},
	},
	security: [{ apiKeyCookie: [], bearerAuth: [] }],
	servers: [{ url: "http://localhost:33001/api/auth" }],
	tags: [{ description: "Better Auth endpoints", name: "Default" }],
});

const mergeAuth = (authDocument: Json = createAuthDocument(), serviceDocument: Json = createServiceDocument()) =>
	mergeOpenApiDocuments(serviceDocument, [{ document: authDocument, namespace: "Auth", pathPrefix: "/auth" }]) as Json & {
		components: Record<string, Json>;
		paths: Record<string, Record<string, Json>>;
	};

describe("mergeOpenApiDocuments", () => {
	it("keeps the service's paths, server and info, and adds the extra paths under the prefix", () => {
		const merged = mergeAuth();

		expect(Object.keys(merged.paths)).toEqual(["/users", "/auth/get-session", "/auth/sign-in/email"]);
		expect(merged.paths["/users"]).toEqual(createServiceDocument().paths["/users"]);
		expect(merged.servers).toEqual([{ url: "/api" }]);
		expect(merged.info).toEqual({ title: "iam-service", version: "0.0.1" });
		expect(merged.openapi).toBe("3.1.1");
		expect(merged).not.toHaveProperty("security");
	});

	it("namespaces the extra components in every section without touching the service's own", () => {
		const merged = mergeAuth();

		expect(merged.components.schemas).toEqual({
			AuthSession: { properties: { user: { $ref: "#/components/schemas/AuthUser" } }, type: "object" },
			AuthUser: { properties: { email: { type: "string" } }, type: "object" },
			User: { properties: { id: { type: "string" } }, type: "object" },
		});
		expect(merged.components.securitySchemes).toEqual({
			AuthApiKeyCookie: { in: "cookie", name: "apiKeyCookie", type: "apiKey" },
			AuthBearerAuth: { scheme: "bearer", type: "http" },
			bearerAuth: { scheme: "bearer", type: "http" },
		});
	});

	it("points every $ref of the merged document at a component that exists", () => {
		const refs = collectRefs(mergeAuth());

		expect(refs.map(({ ref }) => ref)).toEqual(
			expect.arrayContaining(["#/components/schemas/User", "#/components/schemas/AuthUser", "#/components/schemas/AuthSession"])
		);
		expect(refs.filter(({ resolves }) => !resolves)).toEqual([]);
	});

	it("renames security requirements and moves the extra document's top-level security onto its own operations", () => {
		const merged = mergeAuth();

		expect(merged.paths["/auth/sign-in/email"].post.security).toEqual([{ AuthBearerAuth: [] }]);
		expect(merged.paths["/auth/get-session"].get.security).toEqual([{ AuthApiKeyCookie: [], AuthBearerAuth: [] }]);
		expect(merged.paths["/users"].get.security).toEqual([{ bearerAuth: [] }]);
	});

	it("adds only tags the service does not already declare", () => {
		const serviceDocument = { ...createServiceDocument(), tags: [{ description: "Service users", name: "Users" }] };

		expect(mergeAuth(createAuthDocument(), serviceDocument).tags).toEqual([
			{ description: "Service users", name: "Users" },
			{ description: "Better Auth endpoints", name: "Default" },
		]);
		expect(mergeAuth(createAuthDocument(), { ...serviceDocument, tags: [{ name: "Default" }] }).tags).toEqual([
			{ name: "Default" },
		]);
	});

	it("maps the extra document's root path to the prefix itself", () => {
		const authDocument = { paths: { "/": { get: { responses: {} } } } };

		expect(Object.keys(mergeAuth(authDocument).paths)).toEqual(["/users", "/auth"]);
	});

	it("leaves both input documents unchanged", () => {
		const serviceDocument = createServiceDocument();
		const authDocument = createAuthDocument();
		mergeAuth(authDocument, serviceDocument);

		expect(serviceDocument).toEqual(createServiceDocument());
		expect(authDocument).toEqual(createAuthDocument());
	});

	it.each([
		["a path", { paths: { "/users": { get: { responses: {} } } } }, "/users"],
		["a component", { components: { schemas: { Account: {} } } }, "schemas/AuthAccount"],
		["an operationId", { paths: { "/list": { get: { operationId: "users.list", responses: {} } } } }, '"users.list"'],
	])("throws instead of overwriting %s the service already has", (_label, authDocument, conflict) => {
		const serviceDocument = {
			...createServiceDocument(),
			components: { schemas: { AuthAccount: {} } },
		};

		expect(() => mergeOpenApiDocuments(serviceDocument, [{ document: authDocument, namespace: "Auth", pathPrefix: "" }])).toThrow(
			conflict
		);
	});

	it("rejects a document that is not an object", () => {
		expect(() => mergeAuth(null as unknown as Json)).toThrow('The "Auth" OpenAPI document is not an object');
	});
});

describe("createOpenApiSpecLoader", () => {
	it("returns the base spec promise itself when there is nothing to merge", () => {
		const baseSpec = Promise.resolve(createServiceDocument());

		expect(createOpenApiSpecLoader(baseSpec, [])()).toBe(baseSpec);
	});

	it("calls the document function lazily, once, and caches the merged spec", async () => {
		const document = vi.fn(async () => createAuthDocument());
		const getSpec = createOpenApiSpecLoader(Promise.resolve(createServiceDocument()), [
			{ document, namespace: "Auth", pathPrefix: "/auth" },
		]);

		expect(document).not.toHaveBeenCalled();
		const first = await getSpec();
		expect(await getSpec()).toBe(first);
		expect(document).toHaveBeenCalledTimes(1);
		expect(first).toEqual(mergeAuth());
	});

	it("retries on the next call after a document function fails", async () => {
		const document = vi.fn().mockRejectedValueOnce(new Error("auth not ready")).mockResolvedValue(createAuthDocument());
		const getSpec = createOpenApiSpecLoader(Promise.resolve(createServiceDocument()), [
			{ document, namespace: "Auth", pathPrefix: "/auth" },
		]);

		await expect(getSpec()).rejects.toThrow("auth not ready");
		await expect(getSpec()).resolves.toEqual(mergeAuth());
	});
});
