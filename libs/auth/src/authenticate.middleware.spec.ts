import { AppError } from "@gentlemans-stack/app-errors";
import { call, os } from "@orpc/server";
import type { Mock } from "vitest";
import { describe, expect, it, vi } from "vitest";
import type { AccessTokenRequestContext } from "./access-token-auth-provider";
import { createAccessTokenAuthProvider } from "./access-token-auth-provider";
import { authenticateRequest, createAuthenticateMiddleware } from "./authenticate.middleware";
import { createDevAuthProvider } from "./dev-auth-provider";
import type { AuthProvider, Principal } from "./provider";
import { createAuthProviderChain } from "./provider-chain";
import { requireRole } from "./require-role.middleware";

const metrics = vi.hoisted(() => ({ authFailures: { add: vi.fn() }, invitesAccepted: { add: vi.fn() } }));
vi.mock("@gentlemans-stack/observability", () => ({ createMetrics: () => metrics }));

type TestContext = AccessTokenRequestContext & {
	headers: Record<string, string | undefined>;
	logger: AccessTokenRequestContext["logger"] & { setUser: Mock<(userId: string, userName?: string) => void> };
	principal?: Principal<unknown>;
};

const createContext = (authorization?: string, cookie?: string): TestContext => ({
	headers: { authorization, cookie },
	logger: { error: vi.fn(), set: vi.fn(), setUser: vi.fn(), warn: vi.fn() },
	rateLimiter: { check: vi.fn(async () => ({ allowed: true, retryAfterMs: 0 })) },
	responseHeaders: new Headers(),
});

const providerReturning = (result: Principal | undefined): AuthProvider => ({ verifyToken: vi.fn(() => result) });

describe("authenticateRequest", () => {
	it("verifies the bearer token without its prefix and returns the principal", async () => {
		const authProvider = providerReturning({ claims: { plan: "pro" }, id: "user-1", roles: ["admin"] });
		const context = createContext("Bearer abc");

		await expect(authenticateRequest({ authProvider, context, procedure: { name: "p" } })).resolves.toEqual({
			claims: { plan: "pro" },
			id: "user-1",
			roles: ["admin"],
		});
		expect(authProvider.verifyToken).toHaveBeenCalledWith("abc", { context, procedure: { name: "p" } });
	});

	it("rejects a request with no bearer token as missing_token, without asking the provider", async () => {
		const authProvider = providerReturning(undefined);

		await expect(authenticateRequest({ authProvider, context: createContext(), procedure: {} })).rejects.toMatchObject({
			code: "USER_UNAUTHENTICATED",
			metadata: { cause: "missing_token" },
		});
		expect(authProvider.verifyToken).not.toHaveBeenCalled();
	});

	it("passes the cookie header as the credential when there is no bearer token", async () => {
		const authProvider = providerReturning({ claims: {}, id: "user-1", roles: [] });
		const context = createContext(undefined, "better-auth.session_token=abc");

		await expect(authenticateRequest({ authProvider, context, procedure: {} })).resolves.toMatchObject({ id: "user-1" });
		expect(authProvider.verifyToken).toHaveBeenCalledWith("better-auth.session_token=abc", { context, procedure: {} });
	});

	it("prefers the bearer token when both a bearer token and a cookie are present", async () => {
		const authProvider = providerReturning({ claims: {}, id: "user-1", roles: [] });

		await authenticateRequest({ authProvider, context: createContext("Bearer abc", "session=xyz"), procedure: {} });

		expect(authProvider.verifyToken).toHaveBeenCalledWith("abc", expect.anything());
	});

	it("rejects a request with neither a bearer token nor a cookie as missing_token", async () => {
		await expect(
			authenticateRequest({ authProvider: providerReturning(undefined), context: createContext(undefined, ""), procedure: {} })
		).rejects.toMatchObject({ code: "USER_UNAUTHENTICATED", metadata: { cause: "missing_token" } });
	});

	it("rejects a token no provider claims as invalid_token", async () => {
		await expect(
			authenticateRequest({ authProvider: providerReturning(undefined), context: createContext("Bearer x"), procedure: {} })
		).rejects.toMatchObject({ code: "USER_UNAUTHENTICATED", metadata: { cause: "invalid_token" } });
	});

	it("turns a provider's plain error into invalid_token and logs it", async () => {
		const context = createContext("Bearer x");
		const authProvider: AuthProvider = {
			verifyToken: () => {
				throw new Error("signature mismatch");
			},
		};

		await expect(authenticateRequest({ authProvider, context, procedure: {} })).rejects.toMatchObject({
			code: "USER_UNAUTHENTICATED",
			metadata: { cause: "invalid_token" },
		});
		expect(context.logger.error).toHaveBeenCalledWith("Error verifying auth token", { error: expect.any(Error) });
	});

	it("passes a provider's own AppError through unchanged", async () => {
		const refusal = new AppError("RATE_LIMIT_EXCEEDED", { cause: "too_many_requests" });
		const authProvider: AuthProvider = {
			verifyToken: () => Promise.reject(refusal),
		};

		await expect(authenticateRequest({ authProvider, context: createContext("Bearer x"), procedure: {} })).rejects.toBe(refusal);
	});
});

describe("createAuthenticateMiddleware with requireRole", () => {
	const buildProcedure = (authProvider: AuthProvider<TestContext>, ...roles: string[]) =>
		os
			.$context<TestContext>()
			.use(createAuthenticateMiddleware<TestContext>(authProvider))
			.use(requireRole(...roles))
			.handler(({ context }) => context.principal);

	it("attaches the principal to context and names the caller in the log", async () => {
		const context = createContext("Bearer user-7");

		await expect(call(buildProcedure(createDevAuthProvider()), undefined, { context })).resolves.toEqual({
			claims: {},
			id: "user-7",
			roles: ["admin"],
		});
		expect(context.logger.setUser).toHaveBeenCalledWith("user-7");
	});

	it("lets a caller holding any one of the required roles through", async () => {
		const procedure = buildProcedure(createDevAuthProvider({ roles: ["editor"] }), "admin", "editor");

		await expect(call(procedure, undefined, { context: createContext("Bearer u") })).resolves.toMatchObject({ id: "u" });
	});

	it("forbids a caller without a required role and logs the attempt", async () => {
		const context = createContext("Bearer u");
		const procedure = buildProcedure(createDevAuthProvider({ roles: ["viewer"] }), "admin");

		await expect(call(procedure, undefined, { context })).rejects.toMatchObject({
			code: "USER_UNAUTHORIZED",
			metadata: { cause: "insufficient_role" },
		});
		expect(context.logger.warn).toHaveBeenCalledWith("Forbidden access attempt", { requiredRoles: ["admin"], userId: "u" });
	});

	it("refuses a request with no principal in requireRole as unauthenticated", async () => {
		const procedure = os
			.$context<TestContext>()
			.use(requireRole<TestContext>())
			.handler(() => "ok");

		await expect(call(procedure, undefined, { context: createContext() })).rejects.toMatchObject({
			code: "USER_UNAUTHENTICATED",
		});
	});

	it("runs a provider chain of access tokens then a fallback provider on the service's own context", async () => {
		const accessTokens = createAccessTokenAuthProvider({
			findActiveByHash: async () => ({ id: "t1", ownerId: "owner-1", scope: "read" }),
			hashToken: (token) => token,
			isIntentAllowed: () => true,
			prefix: "pat_",
			rateLimitRules: [],
			resolveIntent: () => "todo:read",
			resolveOwner: async () => ({}),
			touchLastUsed: async () => undefined,
		});
		const chain = createAuthProviderChain<TestContext, Record<string, unknown>>([accessTokens, createDevAuthProvider()]);

		await expect(call(buildProcedure(chain), undefined, { context: createContext("Bearer pat_x") })).resolves.toMatchObject({
			claims: { accessTokenId: "t1" },
			id: "owner-1",
		});
		await expect(call(buildProcedure(chain), undefined, { context: createContext("Bearer dev") })).resolves.toMatchObject({
			id: "dev",
		});
	});
});

describe("createAuthenticateMiddleware metrics", () => {
	const run = (authProvider: AuthProvider, context: TestContext) =>
		call(
			os
				.$context<TestContext>()
				.use(createAuthenticateMiddleware<TestContext>(authProvider))
				.handler(() => "ok"),
			undefined,
			{ context }
		);

	it("starts the auth failure count at zero, then counts a rejected request", async () => {
		metrics.authFailures.add.mockClear();

		await expect(run(providerReturning(undefined), createContext("Bearer abc"))).rejects.toMatchObject({
			code: "USER_UNAUTHENTICATED",
		});

		expect(metrics.authFailures.add.mock.calls).toEqual([[0], [1]]);
	});

	it("does not count an authenticated request", async () => {
		metrics.authFailures.add.mockClear();

		await run(providerReturning({ claims: {}, id: "user-1", roles: [] }), createContext("Bearer abc"));

		expect(metrics.authFailures.add).not.toHaveBeenCalledWith(1);
	});
});
