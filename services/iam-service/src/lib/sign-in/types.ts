import type { GetHealthData } from "@gentlemans-stack/server-setup/service-server";
import type { BetterAuthOptions, BetterAuthPlugin } from "better-auth";

/** How people prove who they are. Everything else (sessions, cookies, roles, audit) is the same for every method. */
export type SignInMethod = {
	options: Pick<BetterAuthOptions, "account" | "emailAndPassword" | "emailVerification" | "socialProviders" | "user">;
	plugins: BetterAuthPlugin[];
	/** Requests per client IP and window, in seconds, for the method's own endpoints. */
	rateLimits: Record<string, { max: number; window: number }>;
	/** Endpoints that end in a new session for the person signing in, which the audit feed records as a sign-in. */
	signInPaths: string[];
};

/** A sign-in method with whatever it keeps running, such as a mail queue. */
export type StartedSignIn = SignInMethod & {
	getHealthData: GetHealthData;
	stop: () => Promise<void>;
};
