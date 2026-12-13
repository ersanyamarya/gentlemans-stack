import { beforeEach, describe, expect, it, vi } from "vitest";

import { createFirebaseAdminAuthProvider } from "./firebase-admin-auth-provider";

// vi.mock is hoisted above the imports, so it can follow them.
const { verifyIdToken } = vi.hoisted(() => ({ verifyIdToken: vi.fn() }));
vi.mock("firebase-admin/auth", () => ({ getAuth: () => ({ verifyIdToken }) }));

const OWNER = { firebaseAuthID: "firebase-uid", ownerId: "owner-1", plan: "free" };

const createLogger = () => ({ error: vi.fn(), set: vi.fn(), warn: vi.fn() });

describe("createFirebaseAdminAuthProvider", () => {
	beforeEach(() => {
		verifyIdToken.mockReset();
	});

	it("resolves the owner of the verified UID into the principal", async () => {
		verifyIdToken.mockResolvedValue({ uid: "firebase-uid" });
		const resolveOwner = vi.fn(async () => OWNER);
		const provider = createFirebaseAdminAuthProvider({ resolveOwner });

		await expect(provider.verifyToken("id-token", { context: { logger: createLogger() }, procedure: {} })).resolves.toEqual({
			claims: OWNER,
			id: "firebase-uid",
			roles: [],
		});
	});

	it("loads the owner on every request, with the request's logger", async () => {
		verifyIdToken.mockResolvedValue({ uid: "firebase-uid" });
		const resolveOwner = vi.fn(async () => OWNER);
		const provider = createFirebaseAdminAuthProvider({ resolveOwner });
		const logger = createLogger();

		await provider.verifyToken("id-token", { context: { logger }, procedure: {} });
		await provider.verifyToken("id-token", { context: { logger }, procedure: {} });

		expect(resolveOwner).toHaveBeenCalledTimes(2);
		expect(resolveOwner).toHaveBeenCalledWith(expect.objectContaining({ uid: "firebase-uid" }), logger);
	});

	it("asks Firebase to check revocation, so disabled accounts are cut off at once", async () => {
		verifyIdToken.mockResolvedValue({ uid: "firebase-uid" });
		const provider = createFirebaseAdminAuthProvider({ resolveOwner: async () => OWNER });

		await provider.verifyToken("id-token", { context: { logger: createLogger() }, procedure: {} });

		expect(verifyIdToken).toHaveBeenCalledWith("id-token", true);
	});

	it("rejects a verified user with no owner as unauthenticated", async () => {
		verifyIdToken.mockResolvedValue({ uid: "firebase-uid" });
		const provider = createFirebaseAdminAuthProvider({ resolveOwner: async () => null });

		await expect(provider.verifyToken("id-token", { context: { logger: createLogger() }, procedure: {} })).rejects.toMatchObject({
			code: "USER_UNAUTHENTICATED",
		});
	});

	it("propagates a token Firebase refuses", async () => {
		verifyIdToken.mockRejectedValue(new Error("auth/id-token-expired"));
		const resolveOwner = vi.fn(async () => OWNER);
		const provider = createFirebaseAdminAuthProvider({ resolveOwner });

		await expect(provider.verifyToken("id-token", { context: { logger: createLogger() }, procedure: {} })).rejects.toThrow(
			"auth/id-token-expired"
		);
		expect(resolveOwner).not.toHaveBeenCalled();
	});
});
