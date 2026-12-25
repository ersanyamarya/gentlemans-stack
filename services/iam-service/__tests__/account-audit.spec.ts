import { describe, expect, it } from "vitest";
import type { AccountAuditState } from "../src/lib/account-audit";
import { resolveAccountAction } from "../src/lib/account-audit";
import { createBetterAuthSignIn } from "../src/lib/sign-in/better-auth/method";

const state = (overrides: Partial<AccountAuditState>): AccountAuditState => ({
	failed: false,
	hasNewSession: false,
	path: "/unknown",
	signInPaths: createBetterAuthSignIn({ appName: "test-app", baseURL: "http://localhost:33001", mailer: { send: () => undefined } })
		.signInPaths,
	twoFactorWasEnabled: false,
	...overrides,
});

describe("resolveAccountAction", () => {
	it.each([
		["/sign-in/email", "signed_in"],
		["/sign-in/social", "signed_in"],
		["/callback/:id", "signed_in"],
		["/passkey/verify-authentication", "signed_in"],
		["/two-factor/verify-totp", "signed_in"],
	])("%s with a new session is %s", (path, expected) => {
		expect(resolveAccountAction(state({ hasNewSession: true, path, twoFactorWasEnabled: true }))).toBe(expected);
	});

	it("does not call a sign-in that stops at the second factor a sign-in", () => {
		expect(resolveAccountAction(state({ hasNewSession: false, path: "/sign-in/email" }))).toBeUndefined();
	});

	it("records two-factor as enabled when a user without it verifies a code and no new session starts", () => {
		expect(resolveAccountAction(state({ path: "/two-factor/verify-totp" }))).toBe("two_factor_enabled");
		expect(resolveAccountAction(state({ path: "/two-factor/verify-totp", twoFactorWasEnabled: true }))).toBeUndefined();
	});

	it.each([
		["/change-password", "password_changed"],
		["/passkey/verify-registration", "passkey_added"],
		["/revoke-session", "session_revoked"],
		["/revoke-sessions", "session_revoked"],
		["/revoke-other-sessions", "session_revoked"],
		["/delete-user", "account_deleted"],
		["/admin/impersonate-user", "impersonation_started"],
		["/admin/stop-impersonating", "impersonation_stopped"],
	])("%s is %s", (path, expected) => {
		expect(resolveAccountAction(state({ path }))).toBe(expected);
	});

	it("records nothing for a failed request or an unrelated path", () => {
		expect(resolveAccountAction(state({ failed: true, path: "/change-password" }))).toBeUndefined();
		expect(resolveAccountAction(state({ path: "/get-session" }))).toBeUndefined();
	});
});
