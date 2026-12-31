import { createHash, randomBytes } from "node:crypto";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { isReturnAddress } from "../src/lib/sign-in/better-auth/browser-handoff";
import type { SocialApp } from "./support/social-app";
import { APP_ADDRESS, BASE_URL, startSocialApp, WEB_ADDRESS, WEB_ORIGIN } from "./support/social-app";
import type { Person } from "./support/stand-in-provider";

const CODE = /^[\w-]{43}$/u;
const GRANT = /^browser-handoff:/u;
const START = "/api/auth/browser-handoff/start";
const ADA: Person = { email: "ada@example.com", emailVerified: true, id: "ada", name: "Ada" };

let app: SocialApp;

beforeAll(async () => {
	app = await startSocialApp();
}, 120_000);

afterEach(() => {
	vi.useRealTimers();
});

afterAll(async () => {
	vi.unstubAllGlobals();
	await app.close();
});

const createSecret = () => {
	const secret = randomBytes(32).toString("base64url");
	return { challenge: createHash("sha256").update(secret).digest("base64url"), secret };
};

const startUrl = (query: Record<string, string>) =>
	`${START}?${new URLSearchParams({ challenge: createSecret().challenge, provider: "github", returnTo: APP_ADDRESS, ...query })}`;

/** What came back after `#`. */
const answerOf = (response: Response) => {
	const [address, fragment] = (response.headers.get("location") ?? "").split("#");
	return { address, ...Object.fromEntries(new URLSearchParams(fragment)) } as { address: string; code?: string; error?: string };
};

type Browser = ReturnType<SocialApp["createClient"]>;

/** The browser's part, up to the return to the app. */
const signInThroughBrowser = async ({
	browser = app.createClient(),
	person = ADA,
	...query
}: {
	browser?: Browser;
	challenge?: string;
	person?: Person;
	provider?: string;
	returnTo?: string;
} = {}) => {
	const started = await browser.send(startUrl(query as Record<string, string>));
	return browser.send(app.provider.visit(started.headers.get("location") ?? "", person));
};

const getSession = async (token: string) => {
	const response = await app.createClient().send("/api/auth/get-session", { headers: { authorization: `Bearer ${token}` } });
	return (await response.json()) as { user: { email: string } } | null;
};

const sessionsOf = async (email: string) => {
	const user = await app.db.collection("user").findOne({ email });
	return app.db.collection("session").countDocuments({ userId: user?._id });
};

const grantsLeft = () => app.db.collection("verification").countDocuments({ identifier: GRANT });

describe("a browser sign-in handed to the app", () => {
	it.each(["apple", "discord", "github", "google"])("ends in a session for the app through %s", async (provider) => {
		const { challenge, secret } = createSecret();
		const person = { ...ADA, email: `${provider}@example.com`, id: provider };

		const returned = answerOf(await signInThroughBrowser({ challenge, person, provider }));
		const exchanged = await app.createClient().post("/browser-handoff/exchange", { code: returned.code, secret });
		const { token, user } = (await exchanged.json()) as { token: string; user: { email: string } };

		expect(returned).toEqual({ address: APP_ADDRESS, code: expect.stringMatching(CODE) });
		expect(exchanged.status).toBe(200);
		expect(user.email).toBe(person.email);
		expect((await getSession(token))?.user.email).toBe(person.email);
		// The app keeps the token from this header, as it does after an email sign-in.
		expect(exchanged.headers.get("set-auth-token")).toBe(token);
		expect(exchanged.headers.get("access-control-expose-headers")).toContain("set-auth-token");
		expect(exchanged.headers.getSetCookie()).toEqual([]);
	});

	it("returns to the web build's address too", async () => {
		expect(answerOf(await signInThroughBrowser({ returnTo: WEB_ADDRESS }))).toMatchObject({
			address: WEB_ADDRESS,
			code: expect.any(String),
		});
	});

	it("leaves the browser signed out, with no session but the app's", async () => {
		const browser = app.createClient();
		const person = { ...ADA, email: "traces@example.com", id: "traces" };

		const returned = await signInThroughBrowser({ browser, person });

		expect(returned.headers.get("set-auth-token")).toBeNull();
		expect(returned.headers.getSetCookie().filter((cookie) => cookie.includes("session"))).toEqual([]);
		expect([...browser.cookies.keys()]).toEqual([]);
		expect(await sessionsOf(person.email)).toBe(0);
	});

	it("does not touch or use the session of someone signed in to the website in that browser", async () => {
		const browser = app.createClient();
		await browser.post("/sign-up/email", { email: "site@example.com", name: "Site", password: "a-test-password-12345" });
		const before = new Map(browser.cookies);
		const { challenge, secret } = createSecret();

		const { code } = answerOf(await signInThroughBrowser({ browser, challenge }));
		const exchanged = await app.createClient().post("/browser-handoff/exchange", { code, secret });

		expect(before.size).toBeGreaterThan(0);
		expect(browser.cookies).toEqual(before);
		expect(await exchanged.json()).toMatchObject({ user: { email: ADA.email } });
	});

	it("is in the audit feed as a sign-in", async () => {
		const person = { ...ADA, email: "audited@example.com", id: "audited" };

		await signInThroughBrowser({ person });

		const events = await app.db.collection("audit_events").find({ "actor.email": person.email }).toArray();
		expect(events.map(({ action }) => action)).toEqual(["signed_in"]);
	});

	it("leaves a refused password change out of the audit feed", async () => {
		const client = app.createClient();
		const email = "refused@example.com";
		await client.post("/sign-up/email", { email, name: "Refused", password: "a-test-password-12345" });

		const response = await client.post("/change-password", { currentPassword: "not-it", newPassword: "another-password-1" });

		expect(response.status).toBe(400);
		expect(await app.db.collection("audit_events").countDocuments({ "actor.email": email })).toBe(0);
	});

	it("keeps the code, the secret and the token out of every log line and address", async () => {
		const lines: string[] = [];
		const keep = (...values: unknown[]) => {
			lines.push(values.map((value) => (typeof value === "string" ? value : JSON.stringify(value))).join(" "));
			return true;
		};
		const spies = [
			...(["debug", "error", "info", "log", "warn"] as const).map((level) => vi.spyOn(console, level).mockImplementation(keep)),
			vi.spyOn(process.stdout, "write").mockImplementation(keep),
			vi.spyOn(process.stderr, "write").mockImplementation(keep),
		];
		const { challenge, secret } = createSecret();
		const response = await signInThroughBrowser({ challenge });
		const { code = "" } = answerOf(response);
		const exchanged = await app.createClient().post("/browser-handoff/exchange", { code, secret });
		const again = await app.createClient().post("/browser-handoff/exchange", { code, secret });
		const { token } = (await exchanged.json()) as { token: string };
		for (const spy of spies) {
			spy.mockRestore();
		}

		expect(again.status).toBe(401);
		const log = lines.join("\n");
		expect(log).toContain("/api/auth/browser-handoff/exchange");
		for (const value of [code, secret, token]) {
			expect(value).not.toBe("");
			expect(log).not.toContain(value);
		}
		expect(response.headers.get("location")).not.toContain(token);
	});
});

describe("a handoff code", () => {
	const refused = { body: { code: "INVALID_HANDOFF", message: "This sign-in is no longer valid" }, status: 401 };
	const exchange = async (body: object) => {
		const response = await app.createClient().post("/browser-handoff/exchange", body);
		return { body: await response.json(), status: response.status };
	};

	it("works once", async () => {
		const { challenge, secret } = createSecret();
		const { code } = answerOf(await signInThroughBrowser({ challenge }));

		expect((await exchange({ code, secret })).status).toBe(200);
		expect(await exchange({ code, secret })).toEqual(refused);
	});

	it("gives one session when it is used twice at the same time", async () => {
		const { challenge, secret } = createSecret();
		const { code } = answerOf(await signInThroughBrowser({ challenge }));

		const answers = await Promise.all([exchange({ code, secret }), exchange({ code, secret })]);

		expect(answers.map(({ status }) => status).sort()).toEqual([200, 401]);
	});

	it("is used up by a wrong secret, and gives no session", async () => {
		const person = { ...ADA, email: "intercepted@example.com", id: "intercepted" };
		const { challenge, secret } = createSecret();
		const { code } = answerOf(await signInThroughBrowser({ challenge, person }));

		expect(await exchange({ code, secret: createSecret().secret })).toEqual(refused);
		expect(await exchange({ code, secret })).toEqual(refused);
		expect(await sessionsOf(person.email)).toBe(0);
	});

	it("is refused when nobody was given it", async () => {
		expect(await exchange({ code: "made-up", secret: "made-up" })).toEqual(refused);
	});

	it.each([
		[59_000, 200],
		[61_000, 401],
	])("lives a minute (%i ms: %i)", async (elapsed, status) => {
		const { challenge, secret } = createSecret();
		vi.useFakeTimers({ now: Date.now(), toFake: ["Date"] });
		const { code } = answerOf(await signInThroughBrowser({ challenge }));

		vi.setSystemTime(Date.now() + elapsed);

		expect((await exchange({ code, secret })).status).toBe(status);
	});

	it("is stored only as a hash", async () => {
		const { code = "" } = answerOf(await signInThroughBrowser());

		const stored = JSON.stringify(await app.db.collection("verification").find().toArray());

		expect(stored).toContain(createHash("sha256").update(code).digest("base64url"));
		expect(stored).not.toContain(code);
	});

	it("gives nothing to a person banned in the meantime", async () => {
		const person = { ...ADA, email: "banned@example.com", id: "banned" };
		const { challenge, secret } = createSecret();
		const { code } = answerOf(await signInThroughBrowser({ challenge, person }));
		await app.db.collection("user").updateOne({ email: person.email }, { $set: { banned: true } });

		expect((await exchange({ code, secret })).status).toBe(403);
		expect(answerOf(await signInThroughBrowser({ person }))).toEqual({ address: APP_ADDRESS, error: "BANNED_USER" });
	});
});

describe("starting a handoff", () => {
	it.each([
		"https://evil.example.com/sign-in",
		`${WEB_ORIGIN}/other`,
		`${WEB_ADDRESS}/../other`,
		`${WEB_ADDRESS}?next=https://evil.example.com`,
		"com.example.app:/other",
		"com.example.app.evil:/sign-in",
		"/sign-in",
		"",
	])("refuses the unlisted return address %j without a redirect", async (returnTo) => {
		const response = await app.createClient().send(startUrl({ returnTo }));

		expect(response.status).toBe(403);
		expect(await response.json()).toMatchObject({ code: "RETURN_ADDRESS_NOT_ALLOWED" });
		expect(response.headers.get("location")).toBeNull();
	});

	it("refuses a provider that is not set up", async () => {
		const response = await app.createClient().send(startUrl({ provider: "facebook" }));

		expect(response.status).toBe(404);
		expect(await response.json()).toMatchObject({ code: "PROVIDER_NOT_FOUND" });
	});

	it.each(["", "short", "x".repeat(44), `${"x".repeat(42)}!`])("refuses %j, which is no SHA-256 hash", async (challenge) => {
		expect((await app.createClient().send(startUrl({ challenge }))).status).toBe(400);
	});

	it.each([
		["start", () => startUrl({ provider: "facebook" }), {}],
		["exchange", () => "/api/auth/browser-handoff/exchange", { body: "{}", method: "POST" }],
	])("allows ten calls of %s a minute", async (_name, url, init) => {
		const client = app.createClient();
		const statuses: number[] = [];
		for (let attempt = 0; attempt < 11; attempt += 1) {
			const headers = { "content-type": "application/json" };
			// biome-ignore lint/performance/noAwaitInLoops: the calls must be sequential so the limiter counts them in order
			statuses.push((await client.send(url(), { ...init, headers })).status);
		}

		expect(statuses.slice(0, 10)).not.toContain(429);
		expect(statuses[10]).toBe(429);
	});
});

describe("the API description", () => {
	it("tells a generated client what the exchange takes and gives", async () => {
		const { paths } = (await (await app.createClient().send("/openapi.json")).json()) as { paths: Record<string, unknown> };

		expect(paths["/auth/browser-handoff/exchange"]).toMatchObject({
			post: {
				operationId: "exchangeBrowserHandoff",
				requestBody: { content: { "application/json": { schema: { required: ["code", "secret"] } } } },
				responses: {
					"200": {
						content: {
							"application/json": {
								schema: { properties: { token: { type: "string" }, user: expect.any(Object) }, required: ["token", "user"] },
							},
						},
					},
				},
			},
		});
	});
});

describe("a browser sign-in that does not finish", () => {
	it("tells the app that the person cancelled", async () => {
		const browser = app.createClient();
		const started = await browser.send(startUrl({}));
		const before = await grantsLeft();

		const returned = await browser.send(app.provider.visit(started.headers.get("location") ?? ""));

		expect(returned.status).toBe(302);
		expect(answerOf(returned)).toEqual({ address: APP_ADDRESS, error: "access_denied" });
		expect(await grantsLeft()).toBe(before);
	});

	it("gives no code to a browser that did not start it", async () => {
		const started = await app.createClient().send(startUrl({}));
		const callback = app.provider.visit(started.headers.get("location") ?? "", ADA);

		const returned = await app.createClient().send(callback);

		expect(answerOf(returned)).toEqual({ address: APP_ADDRESS, error: "state_mismatch" });
	});

	it("gives no code for a provider's answer used again", async () => {
		const browser = app.createClient();
		const started = await browser.send(startUrl({}));
		const callback = app.provider.visit(started.headers.get("location") ?? "", ADA);
		await browser.send(callback);

		const returned = await browser.send(callback);

		expect(returned.headers.get("location")).toContain(`${BASE_URL}/api/auth/error`);
	});
});

describe("Better Auth's own social sign-in", () => {
	const signInOnWebsite = async (body: object) => {
		const browser = app.createClient();
		const started = await browser.post("/sign-in/social", { callbackURL: `${WEB_ORIGIN}/dashboard`, provider: "github", ...body });
		const { url } = (await started.json()) as { url: string };
		return { browser, returned: await browser.send(app.provider.visit(url, ADA)) };
	};

	it("still signs the browser in and returns to the website", async () => {
		const { browser, returned } = await signInOnWebsite({});

		expect(returned.headers.get("location")).toBe(`${WEB_ORIGIN}/dashboard`);
		expect([...browser.cookies.keys()].some((name) => name.includes("session_token"))).toBe(true);
	});

	it("cannot be turned into a handoff through the data a caller adds to the state", async () => {
		const browserHandoff = { challenge: createSecret().challenge, returnTo: "https://evil.example.com/" };

		const { returned } = await signInOnWebsite({
			additionalData: { browserHandoff, serverContext: { browserHandoff } },
		});

		expect(returned.headers.get("location")).toBe(`${WEB_ORIGIN}/dashboard`);
	});
});

describe("isReturnAddress", () => {
	it.each(["com.example.app:/sign-in", "com.example.app://sign-in", "https://app.example.com/", "http://localhost:8080/sign-in"])(
		"accepts %s",
		(address) => {
			expect(isReturnAddress(address)).toBe(true);
		}
	);

	it.each([
		"app:/sign-in",
		"javascript:alert(1)",
		"data:text/html,x",
		"https://app.example.com",
		"https://app.example.com/?a=b",
		"https://app.example.com/?",
		"https://app.example.com/#",
		"https://app.example.com/a/../b",
		"/sign-in",
		"",
	])("refuses %j", (address) => {
		expect(isReturnAddress(address)).toBe(false);
	});
});
