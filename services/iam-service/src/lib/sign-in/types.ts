import type { RateLimiter } from "@gentlemans-stack/rate-limit/rate-limit-provider";
import type { GetHealthData } from "@gentlemans-stack/server-setup/service-server";
import type { BetterAuthOptions, BetterAuthPlugin } from "better-auth";
import type { log } from "evlog";

/** How people prove who they are. Everything else (sessions, cookies, roles, audit) is the same for every method. */
export type SignInMethod = {
	options: Pick<
		BetterAuthOptions,
		"account" | "disabledPaths" | "emailAndPassword" | "emailVerification" | "logger" | "socialProviders" | "user"
	>;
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

/** What `main.ts` hands to every method's `startSignIn`; a method reads what it needs. */
export type StartSignInParams<TConfig> = {
	appName: string;
	baseURL: string;
	config: TConfig;
	logger: typeof log;
	rateLimiter: RateLimiter;
};
