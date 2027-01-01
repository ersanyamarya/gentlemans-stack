import { describe, expect, it, vi } from "vitest";
import { createAccountApi } from "./account-api";
import { reasonOf } from "./failure";

const config = { apiKey: "web key", iamUrl: "https://iam.example.com" };

const answer = (status: number, body: unknown, headers: Record<string, string> = {}) =>
	new Response(JSON.stringify(body), { headers, status });

const apiWith = (response: Response) => {
	const fetcher = vi.fn<typeof fetch>(async () => response);
	return { api: createAccountApi({ config, fetcher }), fetcher };
};

const reason = async (action: Promise<unknown>) => reasonOf(await action.catch((error: unknown) => error));

describe("createAccountApi", () => {
	it.each([
		["password", "sign-in-with-email"],
		["google", "sign-in-with-google"],
		["apple", "sign-in-with-google"],
	] as const)("signs a %s person in at %s", async (method, path) => {
		const { api, fetcher } = apiWith(answer(200, {}, { "set-auth-token": "session" }));

		await api.iamSignIn({ idToken: "id-token", method });

		expect(fetcher.mock.calls[0]?.[0]).toBe(`https://iam.example.com/api/auth/firebase-auth/${path}`);
	});

	it("takes the session token from the header", async () => {
		const { api } = apiWith(answer(200, { user: {} }, { "set-auth-token": "session" }));

		expect(await api.iamSignIn({ idToken: "id-token", method: "password" })).toEqual({ token: "session" });
	});

	it("reads a deleted account out of a refused sign-in", async () => {
		const account = { appleAccess: "not_needed", deletedAt: "2027-01-01T00:00:00.000Z", purgeAt: "2027-01-31T00:00:00.000Z" };
		const { api } = apiWith(answer(403, { ...account, code: "ACCOUNT_DELETED", restoreToken: "restore" }));

		expect(await api.iamSignIn({ idToken: "id-token", method: "password" })).toEqual({
			deleted: { ...account, restoreToken: "restore" },
		});
	});

	it.each([
		[401, "refused"],
		[409, "linkedElsewhere"],
		[429, "tooMany"],
		[503, "unavailable"],
		[500, "generic"],
	])("reads a sign-in refused with %i", async (status, expected) => {
		const { api } = apiWith(answer(status, {}));

		expect(await reason(api.iamSignIn({ idToken: "id-token", method: "password" }))).toBe(expected);
	});

	it.each([
		[403, "fresh_sign_in_required", "freshSignIn"],
		[409, "new_owner_required", "newOwner"],
		[409, "account_not_restorable", "notRestorable"],
		[401, "expired_token", "linkExpired"],
		[401, "invalid_token", "linkExpired"],
	])("reads %i %s", async (status, cause, expected) => {
		const { api } = apiWith(answer(status, { data: { cause } }));

		expect(await reason(api.restore("token"))).toBe(expected);
	});

	it("sends the session as a bearer token and no cookie", async () => {
		const { api, fetcher } = apiWith(answer(200, { restoreDays: 30, workspaces: [] }));

		expect(await api.preview("session")).toEqual({ restoreDays: 30, workspaces: [] });

		expect(fetcher).toHaveBeenCalledWith("https://iam.example.com/api/account/deletion", {
			body: undefined,
			credentials: "omit",
			headers: { authorization: "Bearer session" },
			method: "GET",
		});
	});

	it("sends the ID token with the deletion", async () => {
		const { api, fetcher } = apiWith(answer(200, {}));

		await api.requestDeletion({ idToken: "id-token", token: "session" });

		expect(JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body))).toEqual({ idToken: "id-token" });
	});

	it("revokes Apple's access with the restore token and no session", async () => {
		const { api, fetcher } = apiWith(answer(200, { appleAccess: "revoked" }));
		const body = { appleToken: { type: "access_token" as const, value: "apple" }, idToken: "id-token", restoreToken: "restore" };

		expect(await api.revokeApple(body)).toEqual({ appleAccess: "revoked" });

		const [url, init] = fetcher.mock.calls[0] ?? [];
		expect(url).toBe("https://iam.example.com/api/account/deletion/apple-access");
		expect(JSON.parse(String(init?.body))).toEqual(body);
		expect(init?.headers).not.toHaveProperty("authorization");
	});

	it("says when the server cannot be reached, and never fails a sign-out", async () => {
		const api = createAccountApi({
			config,
			fetcher: () => Promise.reject(new TypeError("fetch failed")),
		});

		expect(await reason(api.preview("session"))).toBe("offline");
		await expect(api.signOut("session")).resolves.toBeUndefined();
	});

	it("does not take an answer that is not JSON for a result", async () => {
		const { api } = apiWith(new Response("<html></html>", { status: 200 }));

		expect(await reason(api.preview("session"))).toBe("generic");
	});

	it("treats an unknown error as generic", () => {
		expect(reasonOf(undefined)).toBe("generic");
	});
});
