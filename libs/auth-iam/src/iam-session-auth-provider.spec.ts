import { isAppError } from "@gentlemans-stack/app-errors";
import { createAuthProviderChain } from "@gentlemans-stack/auth";
import { describe, expect, it, vi } from "vitest";
import type { IamSessionFetch, IamSessionLogger, IamSessionResponse } from "./iam-session-auth-provider";
import { createIamSessionAuthProvider } from "./iam-session-auth-provider";

const URL = "http://iam.test/api/auth/get-session";
// Services ask for a fresh read: Better Auth's signed cookie cache would delay a ban or revocation.
const SESSION_URL = `${URL}?disableCookieCache=true`;
const COOKIE = "better-auth.session_token=cookie-secret-123";
const BEARER = "bearer-secret-456";
const USER = { email: "ada@example.com", emailVerified: true, id: "user-1", image: null, name: "Ada", role: "admin" };

const createLogger = () => ({
	error: vi.fn<IamSessionLogger["error"]>(),
	warn: vi.fn<IamSessionLogger["warn"]>(),
});

const respond = (status: number, body: unknown = null): IamSessionResponse => ({
	json: () => Promise.resolve(body),
	ok: status >= 200 && status < 300,
	status,
});

const createFetch = (response: IamSessionResponse = respond(200, { session: {}, user: USER })) =>
	vi.fn<IamSessionFetch>(() => Promise.resolve(response));

const createRequest = (headers: Record<string, string | undefined>, logger = createLogger()) => ({
	context: { headers, logger },
	procedure: {},
});

const createClock = (start = 1_000_000) => {
	let time = start;
	return {
		advance: (ms: number) => {
			time += ms;
		},
		now: () => time,
	};
};

const createProvider = (fetch: IamSessionFetch, { cacheTtlMs = 60_000, now }: { cacheTtlMs?: number; now?: () => number } = {}) =>
	createIamSessionAuthProvider({ cacheTtlMs, fetch, getSessionUrl: () => URL, now });

/** Resolves to the error the provider rejects with, so each test asserts on it. */
const rejectionOf = (run: () => unknown): Promise<unknown> =>
	Promise.resolve()
		.then(run)
		.then(
			() => undefined,
			(error: unknown) => error
		);

const UNAUTHENTICATED = { code: "USER_UNAUTHENTICATED", metadata: { cause: "invalid_token" } };

/** The parts of an `AppError` the tests compare, or the value itself when it is not one. */
const summarize = (error: unknown) => (isAppError(error) ? { code: error.code, metadata: error.metadata } : error);

describe("createIamSessionAuthProvider", () => {
	it("forwards the cookie header unchanged as Cookie", async () => {
		const fetch = createFetch();
		await createProvider(fetch).verifyToken(COOKIE, createRequest({ cookie: COOKIE }));

		expect(fetch).toHaveBeenCalledWith(SESSION_URL, { headers: { cookie: COOKIE }, method: "GET" });
	});

	it("forwards a bearer token unchanged as Authorization", async () => {
		const fetch = createFetch();
		await createProvider(fetch).verifyToken(BEARER, createRequest({ authorization: `Bearer ${BEARER}` }));

		expect(fetch).toHaveBeenCalledWith(SESSION_URL, { headers: { authorization: `Bearer ${BEARER}` }, method: "GET" });
	});

	it("forwards only the bearer token when both a bearer token and a cookie are present", async () => {
		const fetch = createFetch();
		await createProvider(fetch).verifyToken(BEARER, createRequest({ authorization: `Bearer ${BEARER}`, cookie: COOKIE }));

		expect(fetch).toHaveBeenCalledWith(SESSION_URL, { headers: { authorization: `Bearer ${BEARER}` }, method: "GET" });
	});

	it("passes when the request carries no credential, without calling IAM", async () => {
		const fetch = createFetch();

		await expect(createProvider(fetch).verifyToken("", createRequest({}))).resolves.toBeUndefined();
		expect(fetch).not.toHaveBeenCalled();
	});

	it("maps the IAM user to a principal", async () => {
		const principal = await createProvider(createFetch()).verifyToken(COOKIE, createRequest({ cookie: COOKIE }));

		expect(principal).toEqual({
			claims: { email: "ada@example.com", emailVerified: true, image: undefined, name: "Ada" },
			id: "user-1",
			roles: ["admin"],
		});
	});

	it("reports an unverified address as unverified", async () => {
		const fetch = createFetch(respond(200, { session: {}, user: { ...USER, emailVerified: false } }));

		const principal = await createProvider(fetch).verifyToken(COOKIE, createRequest({ cookie: COOKIE }));

		expect(principal?.claims).toMatchObject({ emailVerified: false });
	});

	it.each([
		["admin", ["admin"]],
		["user, admin", ["user", "admin"]],
		["user,admin", ["user", "admin"]],
		["", []],
		[undefined, []],
	])("maps role %j to roles %j", async (role, roles) => {
		const fetch = createFetch(respond(200, { session: {}, user: { ...USER, role } }));
		const principal = await createProvider(fetch).verifyToken(COOKIE, createRequest({ cookie: COOKIE }));

		expect(principal?.roles).toEqual(roles);
	});

	it.each([401, 403])("throws USER_UNAUTHENTICATED when IAM answers %i", async (status) => {
		const logger = createLogger();
		const error = await rejectionOf(() =>
			createProvider(createFetch(respond(status))).verifyToken(COOKIE, createRequest({ cookie: COOKIE }, logger))
		);

		expect(summarize(error)).toEqual(UNAUTHENTICATED);
		expect(logger.warn).toHaveBeenCalledWith("IAM refused the session", { status });
	});

	it("throws RATE_LIMIT_EXCEEDED, not signed out, when IAM answers 429", async () => {
		const logger = createLogger();
		const error = await rejectionOf(() =>
			createProvider(createFetch(respond(429))).verifyToken(COOKIE, createRequest({ cookie: COOKIE }, logger))
		);

		expect(summarize(error)).toEqual({ code: "RATE_LIMIT_EXCEEDED", metadata: { cause: "too_many_requests" } });
		expect(logger.warn).toHaveBeenCalledWith("IAM limited the session check", { status: 429 });
	});

	it("throws USER_UNAUTHENTICATED when IAM answers 200 with a null session", async () => {
		const error = await rejectionOf(() =>
			createProvider(createFetch(respond(200, null))).verifyToken(COOKIE, createRequest({ cookie: COOKIE }))
		);

		expect(summarize(error)).toEqual(UNAUTHENTICATED);
	});

	it("throws USER_UNAUTHENTICATED for a banned user", async () => {
		const fetch = createFetch(respond(200, { session: {}, user: { ...USER, banned: true } }));
		const error = await rejectionOf(() => createProvider(fetch).verifyToken(COOKIE, createRequest({ cookie: COOKIE })));

		expect(summarize(error)).toEqual(UNAUTHENTICATED);
	});

	it("throws USER_UNAUTHENTICATED and logs an error when IAM answers 5xx", async () => {
		const logger = createLogger();
		const error = await rejectionOf(() =>
			createProvider(createFetch(respond(503))).verifyToken(COOKIE, createRequest({ cookie: COOKIE }, logger))
		);

		expect(summarize(error)).toEqual(UNAUTHENTICATED);
		expect(logger.error).toHaveBeenCalledWith("IAM get-session answered with a server error", { status: 503 });
	});

	it("throws USER_UNAUTHENTICATED on a network error and does not cache it", async () => {
		const logger = createLogger();
		const fetch = vi.fn<IamSessionFetch>().mockRejectedValueOnce(new TypeError("fetch failed"));
		fetch.mockResolvedValue(respond(200, { session: {}, user: USER }));
		const provider = createProvider(fetch);

		expect(summarize(await rejectionOf(() => provider.verifyToken(COOKIE, createRequest({ cookie: COOKIE }, logger))))).toEqual(
			UNAUTHENTICATED
		);
		expect(logger.error).toHaveBeenCalledWith("IAM get-session request failed", { errorName: "TypeError" });

		await expect(provider.verifyToken(COOKIE, createRequest({ cookie: COOKIE }))).resolves.toMatchObject({ id: "user-1" });
		expect(fetch).toHaveBeenCalledTimes(2);
	});

	it("does not cache a refused session", async () => {
		const fetch = vi.fn<IamSessionFetch>().mockResolvedValueOnce(respond(401));
		fetch.mockResolvedValue(respond(200, { session: {}, user: USER }));
		const provider = createProvider(fetch);

		expect(summarize(await rejectionOf(() => provider.verifyToken(COOKIE, createRequest({ cookie: COOKIE }))))).toEqual(
			UNAUTHENTICATED
		);
		await expect(provider.verifyToken(COOKIE, createRequest({ cookie: COOKIE }))).resolves.toMatchObject({ id: "user-1" });
		expect(fetch).toHaveBeenCalledTimes(2);
	});

	it("answers a repeated credential from the cache without calling IAM again", async () => {
		const fetch = createFetch();
		const provider = createProvider(fetch);

		const first = await provider.verifyToken(COOKIE, createRequest({ cookie: COOKIE }));
		const second = await provider.verifyToken(COOKIE, createRequest({ cookie: COOKIE }));

		expect(second).toEqual(first);
		expect(fetch).toHaveBeenCalledTimes(1);
	});

	it("asks IAM again once the cache entry expires", async () => {
		const clock = createClock();
		const fetch = createFetch();
		const provider = createProvider(fetch, { cacheTtlMs: 10_000, now: clock.now });

		await provider.verifyToken(COOKIE, createRequest({ cookie: COOKIE }));
		clock.advance(9999);
		await provider.verifyToken(COOKIE, createRequest({ cookie: COOKIE }));
		expect(fetch).toHaveBeenCalledTimes(1);

		clock.advance(1);
		await provider.verifyToken(COOKIE, createRequest({ cookie: COOKIE }));
		expect(fetch).toHaveBeenCalledTimes(2);
	});

	it("caps the cache ttl at 300 seconds", async () => {
		const clock = createClock();
		const fetch = createFetch();
		const provider = createProvider(fetch, { cacheTtlMs: 3_600_000, now: clock.now });

		await provider.verifyToken(COOKIE, createRequest({ cookie: COOKIE }));
		clock.advance(299_999);
		await provider.verifyToken(COOKIE, createRequest({ cookie: COOKIE }));
		expect(fetch).toHaveBeenCalledTimes(1);

		clock.advance(1);
		await provider.verifyToken(COOKIE, createRequest({ cookie: COOKIE }));
		expect(fetch).toHaveBeenCalledTimes(2);
	});

	it("never caches past the session's own expiry", async () => {
		const clock = createClock();
		const fetch = createFetch(respond(200, { session: { expiresAt: new Date(clock.now() + 1000).toISOString() }, user: USER }));
		const provider = createProvider(fetch, { cacheTtlMs: 60_000, now: clock.now });

		await provider.verifyToken(COOKIE, createRequest({ cookie: COOKIE }));
		clock.advance(1000);
		await provider.verifyToken(COOKIE, createRequest({ cookie: COOKIE }));

		expect(fetch).toHaveBeenCalledTimes(2);
	});

	it("keeps at most 1000 sessions and drops the oldest first", async () => {
		const fetch = createFetch();
		const provider = createProvider(fetch);
		const verify = (id: number) => provider.verifyToken(COOKIE, createRequest({ cookie: `session=${id}` }));

		await Promise.all(Array.from({ length: 1000 }, (_, id) => verify(id)));
		await verify(0);
		expect(fetch).toHaveBeenCalledTimes(1000);

		await verify(1000);
		await verify(1);
		expect(fetch).toHaveBeenCalledTimes(1001);
		await verify(0);
		expect(fetch).toHaveBeenCalledTimes(1002);
	});

	it("does not share a cache entry between two credentials", async () => {
		const fetch = vi
			.fn<IamSessionFetch>()
			.mockResolvedValueOnce(respond(200, { session: {}, user: USER }))
			.mockResolvedValueOnce(respond(200, { session: {}, user: { ...USER, id: "user-2", role: "user" } }));
		const provider = createProvider(fetch);

		const first = await provider.verifyToken(COOKIE, createRequest({ cookie: COOKIE }));
		const second = await provider.verifyToken(BEARER, createRequest({ authorization: `Bearer ${BEARER}` }));

		expect(first?.id).toBe("user-1");
		expect(second?.id).toBe("user-2");
		expect(fetch).toHaveBeenCalledTimes(2);
	});

	it("never logs the credential", async () => {
		const logger = createLogger();
		const responses = [
			respond(401),
			respond(503),
			respond(200, null),
			respond(200, { session: {}, user: { ...USER, banned: true } }),
		];
		for (const response of responses) {
			for (const headers of [{ cookie: COOKIE }, { authorization: `Bearer ${BEARER}` }]) {
				// biome-ignore lint/performance/noAwaitInLoops: each case runs on its own so every log line is collected
				await rejectionOf(() => createProvider(createFetch(response)).verifyToken("", createRequest(headers, logger)));
			}
		}
		const failingFetch = vi.fn<IamSessionFetch>(() => Promise.reject(new TypeError(`fetch failed for ${COOKIE}`)));
		await rejectionOf(() => createProvider(failingFetch).verifyToken(COOKIE, createRequest({ cookie: COOKIE }, logger)));

		const logged = JSON.stringify([...logger.warn.mock.calls, ...logger.error.mock.calls]);
		expect(logger.warn).toHaveBeenCalled();
		expect(logger.error).toHaveBeenCalled();
		expect(logged).not.toContain("cookie-secret-123");
		expect(logged).not.toContain(BEARER);
	});

	it("accepts the global fetch", () => {
		expect(createIamSessionAuthProvider({ cacheTtlMs: 0, fetch: globalThis.fetch, getSessionUrl: () => URL })).toBeDefined();
	});

	it("sits last in a chain: a token an earlier provider claims never reaches IAM, a cookie does", async () => {
		const fetch = createFetch();
		const accessTokens = {
			verifyToken: (token: string) => (token.startsWith("tok_") ? { claims: {}, id: "owner-1", roles: [] } : undefined),
		};
		const chain = createAuthProviderChain([accessTokens, createProvider(fetch)]);

		await expect(chain.verifyToken("tok_abc", createRequest({ authorization: "Bearer tok_abc" }))).resolves.toMatchObject({
			id: "owner-1",
		});
		expect(fetch).not.toHaveBeenCalled();

		await expect(chain.verifyToken(COOKIE, createRequest({ cookie: COOKIE }))).resolves.toMatchObject({ id: "user-1" });
		expect(fetch).toHaveBeenCalledTimes(1);
	});
});
