import { verify } from "node:crypto";
import { afterAll, afterEach, beforeAll, describe, expect, it, it as test, vi } from "vitest";
import { createBetterAuthSignIn } from "../src/lib/sign-in/better-auth/method";
import type { SocialApp } from "./support/social-app";
import { APP_ADDRESS, APPLE_KEYS, BASE_URL, startSocialApp, WEB_ORIGIN } from "./support/social-app";
import type { Person } from "./support/stand-in-provider";

const PROVIDERS = ["apple", "discord", "github", "google"] as const;
const CHALLENGE = "x".repeat(43);

let app: SocialApp;
let lastPerson = 0;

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

/** Someone new at the provider, with a verified address unless told otherwise. */
const newPerson = (changes: Partial<Person> = {}): Person => {
	lastPerson += 1;
	return { email: `person${lastPerson}@example.com`, emailVerified: true, id: `${1000 + lastPerson}`, name: "Person", ...changes };
};

/** Signs in through the browser, and tells who that was, or the error. */
const signIn = async (provider: string, person: Person) => {
	const browser = app.createClient();
	const query = new URLSearchParams({ challenge: CHALLENGE, provider, returnTo: APP_ADDRESS });
	const started = await browser.send(`/api/auth/browser-handoff/start?${query}`);
	const returned = await browser.send(app.provider.visit(started.headers.get("location") ?? "", person));
	return Object.fromEntries(new URLSearchParams(returned.headers.get("location")?.split("#")[1])) as {
		code?: string;
		error?: string;
	};
};

const userOf = (email: string | undefined) => app.db.collection("user").findOne({ email });

/** The sign-in methods of the account with this address. */
const methodsOf = async (email: string | undefined) => {
	const user = await userOf(email);
	const accounts = await app.db.collection("account").find({ userId: user?._id }).toArray();
	return accounts.map(({ providerId }) => providerId as string).sort();
};

/** Someone with a password, and the client they are signed in with. */
const signUp = async (email: string | undefined, emailVerified: boolean) => {
	const client = app.createClient();
	await client.post("/sign-up/email", { email, name: "Person", password: "a-test-password-12345" });
	await app.db.collection("user").updateOne({ email }, { $set: { emailVerified } });
	return client;
};

describe.each(PROVIDERS)("joining accounts through %s", (provider) => {
	test("joins the account with the same address when both sides have verified it", async () => {
		const person = newPerson();
		await signUp(person.email, true);

		expect(await signIn(provider, person)).toEqual({ code: expect.any(String) });
		expect(await methodsOf(person.email)).toEqual(["credential", provider].sort());
	});

	test("does not join when the provider has not verified the address", async () => {
		const person = newPerson({ emailVerified: false });
		await signUp(person.email, true);

		expect(await signIn(provider, person)).toEqual({ error: "account_not_linked" });
		expect(await methodsOf(person.email)).toEqual(["credential"]);
	});

	test("does not join when the account has not verified the address, so nobody can wait there for its owner", async () => {
		const person = newPerson();
		await signUp(person.email, false);

		expect(await signIn(provider, person)).toEqual({ error: "account_not_linked" });
		expect(await methodsOf(person.email)).toEqual(["credential"]);
	});

	test("knows a returning person by the provider's id, also after their address changed", async () => {
		const person = newPerson();
		await signIn(provider, person);

		const moved = { ...person, email: `moved-${person.email}` };

		expect(await signIn(provider, moved)).toEqual({ code: expect.any(String) });
		expect(await userOf(moved.email)).toBeNull();
		expect(await methodsOf(person.email)).toEqual([provider]);
	});
});

describe("joining accounts", () => {
	it("makes a separate account for Apple's private relay address", async () => {
		const person = newPerson();
		await signUp(person.email, true);
		const relay = { ...person, email: `r${person.id}@privaterelay.appleid.com` };

		expect(await signIn("apple", relay)).toEqual({ code: expect.any(String) });
		expect(await methodsOf(person.email)).toEqual(["credential"]);
		expect(await methodsOf(relay.email)).toEqual(["apple"]);
	});

	const link = async (client: ReturnType<SocialApp["createClient"]>, person: Person) => {
		const started = await client.post("/link-social", { callbackURL: `${WEB_ORIGIN}/account`, provider: "github" });
		const { url } = (await started.json()) as { url: string };
		return (await client.send(app.provider.visit(url, person))).headers.get("location");
	};

	it("lets a signed-in person link a provider with the same address", async () => {
		const person = newPerson();
		const client = await signUp(person.email, true);

		expect(await link(client, person)).toBe(`${WEB_ORIGIN}/account`);
		expect(await methodsOf(person.email)).toEqual(["credential", "github"]);
	});

	it("does not link a provider with another address yet", async () => {
		const person = newPerson();
		const client = await signUp(person.email, true);

		expect(await link(client, newPerson())).toContain("error=");
		expect(await methodsOf(person.email)).toEqual(["credential"]);
	});

	it("never merges two accounts", async () => {
		const other = newPerson();
		await signIn("github", other);
		const person = newPerson();
		const client = await signUp(person.email, true);

		expect(await link(client, { ...other, email: person.email })).toContain("error=account_already_linked_to_different_user");
		expect(await methodsOf(person.email)).toEqual(["credential"]);
		expect(await methodsOf(other.email)).toEqual(["github"]);
	});
});

describe("signing in with an ID token", () => {
	const send = (provider: "apple" | "google", token: string, nonce?: string) =>
		app.createClient().post("/sign-in/social", { idToken: { nonce, token }, provider });

	it.each([
		["google", "google-web"],
		["google", "google-ios"],
		["apple", "com.example.web"],
		["apple", "com.example.app"],
	] as const)("accepts one from %s for the listed client %s", async (provider, audience) => {
		const person = newPerson();

		const response = await send(provider, app.provider.idToken(provider, audience, person));

		expect(response.status).toBe(200);
		expect(await response.json()).toMatchObject({ token: expect.any(String), user: { email: person.email } });
	});

	it.each(["apple", "google"] as const)("refuses one from %s for another app", async (provider) => {
		const response = await send(provider, app.provider.idToken(provider, "someone-elses-app", newPerson()));

		expect(response.status).toBe(401);
	});

	it.each(["apple", "google"] as const)("refuses one from %s with another nonce", async (provider) => {
		const audience = provider === "apple" ? "com.example.app" : "google-ios";
		const token = app.provider.idToken(provider, audience, newPerson(), { nonce: "the-apps-nonce" });

		expect((await send(provider, token, "the-apps-nonce")).status).toBe(200);
		expect((await send(provider, token, "another-nonce")).status).toBe(401);
	});
});

describe("Apple in the browser", () => {
	const lastSecret = () => {
		const [header = "", claims = "", signature = ""] = (app.provider.tokenRequests.at(-1)?.get("client_secret") ?? "").split(".");
		const decode = (part: string) => JSON.parse(Buffer.from(part, "base64url").toString()) as Record<string, unknown>;
		const key = { dsaEncoding: "ieee-p1363" as const, key: APPLE_KEYS.publicKey };
		return {
			claims: decode(claims),
			header: decode(header),
			signed: verify("sha256", Buffer.from(`${header}.${claims}`), key, Buffer.from(signature, "base64url")),
		};
	};

	it("proves itself to Apple with a secret signed by the key", async () => {
		const now = Math.floor(Date.now() / 1000);

		await signIn("apple", newPerson());

		const { claims, header, signed } = lastSecret();
		expect(signed).toBe(true);
		expect(header).toEqual({ alg: "ES256", kid: "KEY1234567" });
		expect(claims).toEqual({
			aud: "https://appleid.apple.com",
			exp: (claims.iat as number) + 300,
			iat: expect.any(Number),
			iss: "TEAM123456",
			sub: "com.example.web",
		});
		expect(claims.iat).toBeGreaterThanOrEqual(now);
		expect(claims.iat).toBeLessThan(now + 60);
	});

	it("still has a valid secret after running for a year", async () => {
		const later = Date.now() + 365 * 86_400_000;
		vi.useFakeTimers({ now: later, toFake: ["Date"] });

		await signIn("apple", newPerson());

		expect(lastSecret().claims.exp).toBeGreaterThan(later / 1000);
	});

	// Apple answers with a form post from its own site. Cookies of the shared domain can come with it; the state cookie cannot.
	it.each([
		["https://appleid.apple.com", 302, `${BASE_URL}/api/auth/callback/apple?code=code&state=state`],
		["https://evil.example.com", 403, null],
	])("takes the form post from %s with %i", async (origin, status, location) => {
		const response = await app.createClient().send("/api/auth/callback/apple", {
			body: new URLSearchParams({ code: "code", state: "state" }).toString(),
			headers: { "content-type": "application/x-www-form-urlencoded", cookie: "analytics=1", origin },
			method: "POST",
		});

		expect(response.status).toBe(status);
		expect(response.headers.get("location")).toBe(location);
	});

	it("gives Apple's site no access to answers in a browser", async () => {
		const response = await app.createClient().send("/api/auth/get-session", { headers: { origin: "https://appleid.apple.com" } });

		expect(response.headers.get("access-control-allow-origin")).toBeNull();
	});
});

describe("what is set up", () => {
	const build = (extra: Partial<Parameters<typeof createBetterAuthSignIn>[0]> = {}) =>
		createBetterAuthSignIn({ appName: "test-app", baseURL: BASE_URL, mailer: { send: () => undefined }, ...extra });

	it("has no handoff, no limits for it and no extra origin by default", () => {
		const method = build();

		expect(method.plugins.map(({ id }) => id)).toEqual(["passkey", "two-factor"]);
		expect(Object.keys(method.rateLimits).filter((path) => path.includes("handoff"))).toEqual([]);
		expect(method).not.toHaveProperty("trustedOrigins");
	});

	it("limits both steps of the handoff once there is a return address", () => {
		const method = build({ returnAddresses: [APP_ADDRESS] });

		expect(method.plugins.map(({ id }) => id)).toContain("browser-handoff");
		expect(method.rateLimits).toMatchObject({
			"/browser-handoff/exchange": { max: 10, window: 60 },
			"/browser-handoff/start": { max: 10, window: 60 },
		});
	});
});
