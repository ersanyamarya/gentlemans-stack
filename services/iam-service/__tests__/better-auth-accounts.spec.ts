import { generateKeyPairSync } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createBetterAuthAccounts } from "../src/lib/sign-in/better-auth/accounts";
import { createBetterAuthSignIn } from "../src/lib/sign-in/better-auth/method";
import type { AccountContext } from "../src/lib/sign-in/types";
import { startApp } from "./support/start-app";

/** The claims of a JWT. This sign-in method has no JWT library to read them with. */
const claimsOf = (token: string): unknown => JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString());

const { privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
const apple = {
	clientIds: ["com.example.web", "com.example.app"],
	keyId: "KEY",
	privateKey: privateKey.export({ format: "pem", type: "pkcs8" }).toString(),
	teamId: "TEAM",
};
const linked = (...accounts: object[]) =>
	({ internalAdapter: { findAccounts: async () => accounts } }) as unknown as AccountContext;

describe("Better Auth accounts", () => {
	it("calls a session fresh for ten minutes", async () => {
		const { isFreshSignIn } = createBetterAuthAccounts({});
		const fresh = (minutes: number) =>
			isFreshSignIn({ context: linked(), signedInAt: new Date(Date.now() - minutes * 60_000), userId: "1" });
		expect(await fresh(9.9)).toBe(true);
		expect(await fresh(10.1)).toBe(false);
	});

	it("revokes the Apple token that is stored with the account", async () => {
		const fetch = vi.fn<typeof globalThis.fetch>(async () => new Response());
		const { revokeAppleAccess } = createBetterAuthAccounts({ apple, fetch });
		const google = { accessToken: "google-token", providerId: "google" };

		expect(await revokeAppleAccess({ context: linked(google), userId: "1" })).toBe("not_needed");
		expect(fetch).not.toHaveBeenCalled();
		const row = { accessToken: "access", providerId: "apple", refreshToken: "refresh" };
		expect(await revokeAppleAccess({ context: linked(google, row), userId: "1" })).toBe("revoked");

		expect(fetch).toHaveBeenCalledTimes(1);
		const [url, init] = fetch.mock.calls[0] ?? [];
		expect(url).toBe("https://appleid.apple.com/auth/revoke");
		const body = Object.fromEntries(init?.body as URLSearchParams);
		expect(body).toMatchObject({ client_id: "com.example.web", token: "refresh", token_type_hint: "refresh_token" });
		expect(claimsOf(body.client_secret ?? "")).toMatchObject({ iss: "TEAM", sub: "com.example.web" });

		await revokeAppleAccess({ context: linked({ ...row, refreshToken: null }), userId: "1" });
		expect(Object.fromEntries(fetch.mock.calls[1]?.[1]?.body as URLSearchParams)).toMatchObject({
			token: "access",
			token_type_hint: "access_token",
		});
	});

	it("says what is missing, and fails when Apple refuses", async () => {
		const fetch = vi.fn<typeof globalThis.fetch>(async () => new Response(null, { status: 400 }));
		const row = { accessToken: null, providerId: "apple", refreshToken: "refresh" };
		const revoke = (deps: Parameters<typeof createBetterAuthAccounts>[0], account: object) =>
			createBetterAuthAccounts(deps).revokeAppleAccess({ context: linked(account), userId: "1" });

		expect(await revoke({ fetch }, row)).toBe("pending");
		expect(await revoke({ apple, fetch }, { ...row, refreshToken: null })).toBe("pending");
		expect(fetch).not.toHaveBeenCalled();
		await expect(revoke({ apple, fetch }, row)).rejects.toThrow("Apple refused to revoke access: 400");
	});
});

describe("erasing a Better Auth account", () => {
	let app: Awaited<ReturnType<typeof startApp>>;

	beforeAll(async () => {
		app = await startApp({
			accounts: createBetterAuthAccounts({}),
			baseURL: "http://localhost:33001",
			signIn: createBetterAuthSignIn({
				appName: "test-app",
				baseURL: "http://localhost:33001",
				mailer: { send: () => undefined },
			}),
			trustedOrigins: [],
		});
	}, 60_000);

	afterAll(() => app.close());

	it("removes the person's passkeys, second factor and open resets, and nobody else's", async () => {
		const { adapter, internalAdapter } = await app.auth.$context;
		const people = await Promise.all(
			["one", "two"].map((name) =>
				internalAdapter.createUser({ email: `${name}@example.com`, emailVerified: true, name }, { method: "admin" })
			)
		);
		for (const { id: userId } of people) {
			const passkey = { backedUp: false, counter: 0, credentialID: userId, deviceType: "singleDevice", publicKey: "key", userId };
			// biome-ignore lint/performance/noAwaitInLoops: two people
			await adapter.create({ data: passkey, model: "passkey" });
			await adapter.create({ data: { backupCodes: "codes", secret: "secret", userId }, model: "twoFactor" });
			await internalAdapter.createVerificationValue({
				expiresAt: new Date(Date.now() + 60_000),
				identifier: `reset-password:${userId}`,
				value: userId,
			});
		}
		const [one, two] = people.map(({ id }) => id) as [string, string];

		await app.accountDeletion.request({ userId: one });
		await app.connection.collection("accountDeletions").updateOne({ _id: one as never }, { $set: { purgeAt: new Date(0) } });
		expect(await app.accountDeletion.purgeDue({ dryRun: false })).toEqual({ due: 1, failed: 0, purged: 1 });

		for (const [model, field] of [
			["passkey", "userId"],
			["twoFactor", "userId"],
			["verification", "value"],
			["user", "id"],
		] as const) {
			// biome-ignore lint/performance/noAwaitInLoops: one after another, so a failure names the model
			expect([model, await adapter.count({ model, where: [{ field, value: one }] })]).toEqual([model, 0]);
			expect([model, await adapter.count({ model, where: [{ field, value: two }] })]).toEqual([model, 1]);
		}
	});
});
