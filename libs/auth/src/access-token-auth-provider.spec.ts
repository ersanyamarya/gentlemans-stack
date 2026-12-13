import { describe, expect, it, vi } from "vitest";
import type { AccessTokenAuthProviderConfig, AccessTokenLogger, AccessTokenRateLimiter } from "./access-token-auth-provider";
import { createAccessTokenAuthProvider } from "./access-token-auth-provider";

type Scope = "read" | "write";
type Intent = "todo:read" | "todo:create";
type Owner = { displayName?: string; plan?: string };
type Config = AccessTokenAuthProviderConfig<AccessTokenLogger, string, string, Scope, Intent, Owner>;

const RULES = [
	{ limit: 120, windowMs: 60 * 1000 },
	{ limit: 3000, windowMs: 60 * 60 * 1000 },
];

const PREFIX = "tok_";
const TOKEN = `${PREFIX}secret`;
const OWNER_ID = "owner-1";
const RECORD = { id: "token-1", ownerId: OWNER_ID, scope: "read" as Scope };
const OWNER: Owner = { displayName: "Ada", plan: "free" };

const createLogger = (): AccessTokenLogger => ({ error: vi.fn(), set: vi.fn(), warn: vi.fn() });

const createConfig = (overrides: Partial<Config> = {}): Config => ({
	findActiveByHash: vi.fn(() => Promise.resolve(RECORD)),
	hashToken: vi.fn((token: string) => `hash:${token}`),
	isIntentAllowed: vi.fn(() => true),
	prefix: PREFIX,
	rateLimitRules: RULES,
	resolveIntent: vi.fn((): Intent => "todo:create"),
	resolveOwner: vi.fn(() => Promise.resolve(OWNER)),
	touchLastUsed: vi.fn(() => Promise.resolve(undefined)),
	...overrides,
});

const createRateLimiter = (allowed = true, retryAfterMs = 1500): AccessTokenRateLimiter & { check: ReturnType<typeof vi.fn> } => ({
	check: vi.fn(() => Promise.resolve({ allowed, remaining: 0, retryAfterMs })),
});

const createRequest = (logger = createLogger(), rateLimiter: AccessTokenRateLimiter = createRateLimiter()) => ({
	context: { logger, rateLimiter, responseHeaders: new Headers() },
	procedure: {},
});

const createProvider = (config: Config) => createAccessTokenAuthProvider(config);

/** Resolves to the error the provider rejects with, so each test asserts on it. The provider may answer synchronously or not. */
const rejectionOf = (run: () => unknown): Promise<unknown> =>
	Promise.resolve()
		.then(run)
		.then(
			() => undefined,
			(error: unknown) => error
		);

describe("createAccessTokenAuthProvider", () => {
	it("leaves tokens without the prefix to the next provider without looking them up", async () => {
		const config = createConfig();

		expect(await createProvider(config).verifyToken("eyJhbGciOi-jwt", createRequest())).toBeUndefined();
		expect(config.findActiveByHash).not.toHaveBeenCalled();
	});

	it("resolves the intent before looking the token up", async () => {
		const calls: string[] = [];
		const config = createConfig({
			findActiveByHash: vi.fn(() => {
				calls.push("lookup");
				return Promise.resolve(RECORD);
			}),
			resolveIntent: vi.fn((): Intent => {
				calls.push("intent");
				return "todo:create";
			}),
		});

		await createProvider(config).verifyToken(TOKEN, createRequest());

		expect(calls).toEqual(["intent", "lookup"]);
	});

	it("hashes the raw token before the lookup", async () => {
		const config = createConfig();

		await createProvider(config).verifyToken(TOKEN, createRequest());

		expect(config.hashToken).toHaveBeenCalledWith(TOKEN);
		expect(config.findActiveByHash).toHaveBeenCalledWith(`hash:${TOKEN}`, expect.anything());
	});

	it("resolves the owner's claims as the principal, keyed on the owner id and naming the token and its scope", async () => {
		expect(await createProvider(createConfig()).verifyToken(TOKEN, createRequest())).toEqual({
			claims: { ...OWNER, accessTokenId: RECORD.id, accessTokenScope: RECORD.scope },
			id: OWNER_ID,
			roles: [],
		});
	});

	it("stringifies database IDs in the principal", async () => {
		const objectIdLike = (value: string) => ({ toString: () => value });
		const provider = createAccessTokenAuthProvider<AccessTokenLogger, object, object, Scope, Intent, Owner>({
			...createConfig(),
			findActiveByHash: () => Promise.resolve({ id: objectIdLike("token-9"), ownerId: objectIdLike("owner-9"), scope: "read" }),
			resolveOwner: () => Promise.resolve(OWNER),
			touchLastUsed: () => Promise.resolve(undefined),
		});

		expect(await provider.verifyToken(TOKEN, createRequest())).toMatchObject({
			claims: { accessTokenId: "token-9" },
			id: "owner-9",
		});
	});

	it("accepts a token whose owner has nothing to add when resolveOwner returns an empty object", async () => {
		const provider = createProvider(createConfig({ resolveOwner: vi.fn(() => Promise.resolve({})) }));

		expect(await provider.verifyToken(TOKEN, createRequest())).toEqual({
			claims: { accessTokenId: RECORD.id, accessTokenScope: RECORD.scope },
			id: OWNER_ID,
			roles: [],
		});
	});

	it("rejects an unknown, revoked or expired token as unauthenticated", async () => {
		const provider = createProvider(createConfig({ findActiveByHash: vi.fn(() => Promise.resolve(null)) }));

		expect(await rejectionOf(() => provider.verifyToken(`${PREFIX}gone`, createRequest()))).toMatchObject({
			code: "USER_UNAUTHENTICATED",
		});
	});

	it("rejects a token whose owner no longer exists as unauthenticated", async () => {
		const provider = createProvider(createConfig({ resolveOwner: vi.fn(() => Promise.resolve(null)) }));

		expect(await rejectionOf(() => provider.verifyToken(TOKEN, createRequest()))).toMatchObject({
			code: "USER_UNAUTHENTICATED",
		});
	});

	it("forbids an intent the token's scope does not allow, and logs why", async () => {
		const logger = createLogger();
		const config = createConfig({ isIntentAllowed: vi.fn(() => false) });

		expect(await rejectionOf(() => createProvider(config).verifyToken(TOKEN, createRequest(logger)))).toMatchObject({
			code: "USER_UNAUTHORIZED",
		});
		expect(config.isIntentAllowed).toHaveBeenCalledWith("todo:create", "read");
		expect(logger.warn).toHaveBeenCalledWith("Access token scope does not allow this intent", {
			intent: "todo:create",
			scope: "read",
		});
	});

	it("refuses a scope that does not allow the intent before the owner is loaded or the use recorded", async () => {
		const config = createConfig({ isIntentAllowed: (intent, scope) => scope === "write" || intent === "todo:read" });

		expect(await rejectionOf(() => createProvider(config).verifyToken(TOKEN, createRequest()))).toMatchObject({
			code: "USER_UNAUTHORIZED",
		});
		expect(config.resolveOwner).not.toHaveBeenCalled();
		expect(config.touchLastUsed).not.toHaveBeenCalled();
	});

	it("still authenticates when recording the token's use fails", async () => {
		const logger = createLogger();
		const provider = createProvider(
			createConfig({
				touchLastUsed: vi.fn(() => {
					throw new Error("write failed");
				}),
			})
		);

		expect(await provider.verifyToken(TOKEN, createRequest(logger))).toMatchObject({ id: OWNER_ID });
		expect(logger.warn).toHaveBeenCalledWith("Could not record access token use", { error: expect.any(Error) });
	});

	it("still authenticates when recording the token's use rejects", async () => {
		const provider = createProvider(createConfig({ touchLastUsed: vi.fn(() => Promise.reject(new Error("write failed"))) }));

		expect(await provider.verifyToken(TOKEN, createRequest())).toMatchObject({ id: OWNER_ID });
	});

	it("checks every rate limit rule, keyed on the token", async () => {
		const rateLimiter = createRateLimiter();

		await createProvider(createConfig()).verifyToken(TOKEN, createRequest(createLogger(), rateLimiter));

		expect(rateLimiter.check).toHaveBeenCalledTimes(RULES.length);
		for (const { limit, windowMs } of RULES) {
			expect(rateLimiter.check).toHaveBeenCalledWith({ key: `accessToken:${RECORD.id}:${windowMs}`, limit, windowMs });
		}
	});

	it("refuses a request over a limit with RATE_LIMIT_EXCEEDED and a rounded-up Retry-After header", async () => {
		const request = createRequest(createLogger(), createRateLimiter(false, 4500));

		expect(await rejectionOf(() => createProvider(createConfig()).verifyToken(TOKEN, request))).toMatchObject({
			code: "RATE_LIMIT_EXCEEDED",
		});
		expect(request.context.responseHeaders.get("retry-after")).toBe("5");
	});

	it("never sends a Retry-After below one second", async () => {
		const request = createRequest(createLogger(), createRateLimiter(false, 0));

		await rejectionOf(() => createProvider(createConfig()).verifyToken(TOKEN, request));

		expect(request.context.responseHeaders.get("retry-after")).toBe("1");
	});

	it("lets the request through when the rate limit store fails", async () => {
		const logger = createLogger();
		const rateLimiter = {
			check: vi.fn(() => {
				throw new Error("store down");
			}),
		};

		expect(await createProvider(createConfig()).verifyToken(TOKEN, createRequest(logger, rateLimiter))).toMatchObject({
			id: OWNER_ID,
		});
		expect(logger.error).toHaveBeenCalled();
	});

	it("uses only the rate limit rules it is given", async () => {
		const rateLimiter = createRateLimiter();
		const provider = createProvider(createConfig({ rateLimitRules: [{ limit: 5, windowMs: 1000 }] }));

		await provider.verifyToken(TOKEN, createRequest(createLogger(), rateLimiter));

		expect(rateLimiter.check).toHaveBeenCalledTimes(1);
		expect(rateLimiter.check).toHaveBeenCalledWith({ key: `accessToken:${RECORD.id}:1000`, limit: 5, windowMs: 1000 });
	});
});
