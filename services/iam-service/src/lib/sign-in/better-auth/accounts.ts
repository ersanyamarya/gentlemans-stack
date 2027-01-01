import type { SignInAccounts } from "../types";
import type { AppleCredentials } from "./apple";
import { APPLE_ORIGIN, createAppleProvider } from "./apple";

const FRESH_SIGN_IN_MS = 10 * 60_000;
const REVOKE_TIMEOUT_MS = 10_000;

type BetterAuthAccountsDeps = {
	apple?: AppleCredentials;
	fetch?: typeof globalThis.fetch;
};

/** What deleting an account does when Better Auth itself signs people in. */
export const createBetterAuthAccounts = ({ apple, fetch = globalThis.fetch }: BetterAuthAccountsDeps): SignInAccounts => ({
	/** Better Auth deletes the user, the sessions and the linked accounts. These it leaves behind. */
	erase: async ({ context: { adapter }, userId }) => {
		await adapter.deleteMany({ model: "passkey", where: [{ field: "userId", value: userId }] });
		await adapter.deleteMany({ model: "twoFactor", where: [{ field: "userId", value: userId }] });
		// An open password reset.
		await adapter.deleteMany({ model: "verification", where: [{ field: "value", value: userId }] });
	},

	isFreshSignIn: ({ signedInAt }) => Promise.resolve(Date.now() - signedInAt.getTime() < FRESH_SIGN_IN_MS),

	/**
	 * Apple's token is stored with the linked account after a sign-in in the browser, so this can be tried again without the
	 * person. An app's ID token sign-in stores none: that access stays `pending`.
	 */
	revokeAppleAccess: async ({ context: { internalAdapter }, userId }) => {
		const linked = (await internalAdapter.findAccounts(userId)).filter(({ providerId }) => providerId === "apple");
		if (linked.length === 0) {
			return "not_needed";
		}
		for (const { accessToken, refreshToken } of linked) {
			const token = refreshToken ?? accessToken;
			if (!(apple && token)) {
				return "pending";
			}
			const { clientId, clientSecret } = createAppleProvider(apple);
			// biome-ignore lint/performance/noAwaitInLoops: a person has one linked Apple account
			const response = await fetch(`${APPLE_ORIGIN}/auth/revoke`, {
				body: new URLSearchParams({
					client_id: clientId[0] ?? "",
					client_secret: clientSecret,
					token,
					token_type_hint: refreshToken ? "refresh_token" : "access_token",
				}),
				method: "POST",
				signal: AbortSignal.timeout(REVOKE_TIMEOUT_MS),
			});
			if (!response.ok) {
				throw new Error(`Apple refused to revoke access: ${response.status}`);
			}
		}
		return "revoked";
	},

	/** The sessions are all there is, and they are ended for every method. */
	signOut: () => Promise.resolve(),
});
