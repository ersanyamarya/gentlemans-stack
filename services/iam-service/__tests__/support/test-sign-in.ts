import type { SignInMethod } from "../../src/lib/sign-in/types";

const GENEROUS = { max: 1000, window: 60 };

/**
 * The smallest sign-in that gives a spec a signed-in person, for what behaves the same whichever method a project has. A
 * project keeps one method's folder, so these specs import neither.
 */
export const createTestSignIn = () =>
	({
		options: { emailAndPassword: { enabled: true } },
		plugins: [],
		// Better Auth's own limit on these two is three requests in ten seconds, which a spec passes.
		rateLimits: { "/sign-in/email": GENEROUS, "/sign-up/email": GENEROUS },
		signInPaths: ["/sign-in/email"],
	}) satisfies SignInMethod;
