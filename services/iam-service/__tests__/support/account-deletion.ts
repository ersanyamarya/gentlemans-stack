import type { AccountDeletionFlow } from "../../src/lib/account-deletion";
import type { SignInAccounts } from "../../src/lib/sign-in/types";

/** For a spec that deletes no account: a call to it fails the test. */
export const noAccountDeletion = { accountDeletion: {} as AccountDeletionFlow, secret: "unused-unused-unused-unused-unused" };

/** A sign-in method that keeps nothing beside Better Auth's own records, and finds every sign-in fresh. */
export const createTestAccounts = (overrides: Partial<SignInAccounts> = {}): SignInAccounts => ({
	erase: () => Promise.resolve(),
	isFreshSignIn: () => Promise.resolve(true),
	revokeAppleAccess: () => Promise.resolve("not_needed"),
	signOut: () => Promise.resolve(),
	...overrides,
});
