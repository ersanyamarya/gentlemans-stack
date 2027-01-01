import { ObjectId } from "mongodb";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { SignInMethod } from "../src/lib/sign-in/types";
import { startApp } from "./support/start-app";
import { STORED_BEARER, STORED_COOKIE, STORED_SESSION, STORED_USER } from "./support/stored-session";

const BASE_URL = "http://localhost:33001";
const SECURE_URL = "https://auth.example.com";
const ORIGIN = "http://localhost:4200";
const COOKIE_VALUE = /[=][^;]*/u;
const SIGNATURE_START = /\.(?<first>.)/u;

/** Names no method, so both kinds of project keep this spec. */
const signIn: SignInMethod = {
	options: { emailAndPassword: { enabled: true } },
	plugins: [],
	rateLimits: {},
	signInPaths: ["/sign-in/email"],
};

let app: Awaited<ReturnType<typeof startApp>>;
let secureApp: Awaited<ReturnType<typeof startApp>>;

beforeAll(async () => {
	[app, secureApp] = await Promise.all([
		startApp({ baseURL: BASE_URL, signIn, trustedOrigins: [ORIGIN] }),
		startApp({ baseURL: SECURE_URL, signIn, trustedOrigins: [ORIGIN] }),
	]);
	await app.db.collection("user").insertOne({
		...STORED_USER,
		_id: new ObjectId(STORED_USER._id),
		createdAt: new Date(STORED_USER.createdAt),
		updatedAt: new Date(STORED_USER.updatedAt),
	});
	await app.db.collection("session").insertOne({
		...STORED_SESSION,
		_id: new ObjectId(STORED_SESSION._id),
		createdAt: new Date(STORED_SESSION.createdAt),
		expiresAt: new Date(STORED_SESSION.expiresAt),
		updatedAt: new Date(STORED_SESSION.updatedAt),
		userId: new ObjectId(STORED_SESSION.userId),
	});
}, 120_000);

afterAll(async () => {
	await Promise.all([app.close(), secureApp.close()]);
});

const get = (path: string, headers: Record<string, string> = {}) =>
	app.fetch(new Request(`${BASE_URL}${path}`, { headers: { origin: ORIGIN, ...headers } }));

const post = (target: typeof app, url: string, body: unknown, headers: Record<string, string> = {}) =>
	target.fetch(
		new Request(url, {
			body: JSON.stringify(body),
			headers: { "content-type": "application/json", origin: ORIGIN, "x-forwarded-for": "203.0.113.2", ...headers },
			method: "POST",
		})
	);

/** A `set-cookie` line without its value. */
const shape = (cookie: string) => cookie.replace(COOKIE_VALUE, "");

const signUp = (target: typeof app, baseURL: string, email: string) =>
	post(target, `${baseURL}/api/auth/sign-up/email`, { email, name: "Person", password: "a-test-password-12345" });

/** The first character of the signature changed, so the value still parses. */
const forged = (value: string) => value.replace(SIGNATURE_START, (_, first: string) => `.${first === "A" ? "B" : "A"}`);

describe("a session made by 1.4.0", () => {
	it.each([
		["cookie", { cookie: STORED_COOKIE }],
		["bearer token", { authorization: `Bearer ${STORED_BEARER}` }],
	])("is still accepted by its %s", async (_, headers: Record<string, string>) => {
		const session = await get("/api/auth/get-session", headers);
		const workspaces = await get("/api/workspaces", headers);

		expect(await session.json()).toMatchObject({ user: { email: STORED_USER.email, id: STORED_USER._id } });
		expect(workspaces.status).toBe(200);
	});

	it.each([
		["cookie", { cookie: forged(STORED_COOKIE) }],
		["bearer token", { authorization: `Bearer ${forged(STORED_BEARER)}` }],
	])("is refused when the signature of its %s is changed", async (_, headers: Record<string, string>) => {
		expect((await get("/api/workspaces", headers)).status).toBe(401);
	});
});

describe("what a client and the database see", () => {
	it("keeps the cookie names and attributes over http", async () => {
		const response = await signUp(app, BASE_URL, "plain@example.com");

		expect(response.headers.getSetCookie().map(shape)).toEqual([
			"test-app.session_token; Max-Age=604800; Path=/; HttpOnly; SameSite=Lax",
			"test-app.session_data; Max-Age=60; Path=/; HttpOnly; SameSite=Lax",
		]);
	});

	it("adds the __Secure- prefix over https", async () => {
		const response = await signUp(secureApp, SECURE_URL, "secure@example.com");

		expect(response.headers.getSetCookie().map(shape)).toEqual([
			"__Secure-test-app.session_token; Max-Age=604800; Path=/; HttpOnly; Secure; SameSite=Lax",
			"__Secure-test-app.session_data; Max-Age=60; Path=/; HttpOnly; Secure; SameSite=Lax",
		]);
	});

	it("writes the same collections, with ids as ObjectId", async () => {
		const signedUp = await signUp(app, BASE_URL, "writer@example.com");
		const created = await post(
			app,
			`${BASE_URL}/api/workspaces`,
			{ name: "Pinned" },
			{
				authorization: `Bearer ${signedUp.headers.get("set-auth-token")}`,
			}
		);
		const names = (await app.db.listCollections().toArray()).map(({ name }) => name).sort();
		const session = await app.db.collection("session").findOne({ token: { $ne: STORED_SESSION.token } });

		expect(created.status).toBeLessThan(300);
		expect(names).toEqual(
			[
				"account",
				"accountDeletions",
				"audit_events",
				"rateLimit",
				"session",
				"user",
				"verification",
				"workspaceInvitations",
				"workspaces",
			].sort()
		);
		expect(session?._id).toBeInstanceOf(ObjectId);
		expect(session?.userId).toBeInstanceOf(ObjectId);
	});

	it("keeps the workspace paths and the routes", async () => {
		const document = (await (await get("/openapi.json")).json()) as { paths: Record<string, unknown> };
		const paths = Object.keys(document.paths)
			.filter((path) => path.includes("workspaces") || path.includes("invitations"))
			.sort();

		expect(paths).toEqual([
			"/invitations/accept",
			"/invitations/mine",
			"/invitations/{invitationId}/accept",
			"/workspaces",
			"/workspaces/{workspaceId}",
			"/workspaces/{workspaceId}/audit",
			"/workspaces/{workspaceId}/invitations",
			"/workspaces/{workspaceId}/invitations/{invitationId}",
			"/workspaces/{workspaceId}/members",
			"/workspaces/{workspaceId}/members/{userId}",
			"/workspaces/{workspaceId}/transfer-owner",
		]);
		expect(app.mainRoutes).toEqual(["/", "/docs", "/openapi.json", "/rpc", "/api", "/api/auth"]);
	});
});
