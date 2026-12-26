import { describe, expect, it as test } from "vitest";
import { createFirebaseEmulatorAuthProvider } from "./firebase-emulator-auth-provider";

// A real sign-in against the Auth emulator: `pnpm infra:firebase`, then set the host below.
const EMULATOR = process.env.FIREBASE_AUTH_EMULATOR_HOST;
const PROJECT_ID = "demo-gentlemans-stack";

describe.skipIf(!EMULATOR)("createFirebaseEmulatorAuthProvider against the emulator", () => {
	test("accepts the ID token the emulator issues", async () => {
		// Unique per run, so a long-running emulator never refuses an earlier run's address.
		const email = `emulator-${crypto.randomUUID()}@gmail.com`;
		const response = await fetch(`http://${EMULATOR}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake-key`, {
			body: JSON.stringify({ email, password: "a-test-password-12345", returnSecureToken: true }),
			headers: { "content-type": "application/json" },
			method: "POST",
		});
		expect(response.ok).toBe(true);
		const { idToken, localId } = (await response.json()) as { idToken: string; localId: string };

		const provider = createFirebaseEmulatorAuthProvider({ projectId: PROJECT_ID });

		await expect(provider.verifyToken(idToken)).resolves.toEqual({ claims: { email }, id: localId, roles: [] });
	});
});
