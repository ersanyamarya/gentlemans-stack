import type { RateLimiter } from "@gentlemans-stack/rate-limit/rate-limit-provider";
import type { GetHealthData } from "@gentlemans-stack/server-setup/service-server";
import type { AppleAccess } from "@gentlemans-stack/workspace-model";
import type { AuthContext, BetterAuthOptions, BetterAuthPlugin } from "better-auth";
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
	/** Origins that may post to Better Auth beside the browser apps. They get no CORS access. */
	trustedOrigins?: string[];
};

/** The part of Better Auth's context that reaches a person's linked accounts. */
export type AccountContext = Pick<AuthContext, "adapter" | "internalAdapter">;

/** What a new sign-in gave the app to show who is asking. Each method reads what it needs. */
export type AppleProof = {
	appleToken?: { type: "access_token" | "authorization_code"; value: string };
	idToken?: string;
};

type OfUser = { context: AccountContext; userId: string };

/** What deleting an account does where a method keeps its accounts. Each may run again for the same person. */
export type SignInAccounts = {
	/** Removes what the method holds about the person and Better Auth does not delete itself. */
	erase: (user: OfUser) => Promise<void>;
	/** Whether the person proved who they are in the last few minutes. */
	isFreshSignIn: (proof: OfUser & { idToken?: string; signedInAt: Date }) => Promise<boolean>;
	/** Ends Sign in with Apple's access. `pending` needs something from the person; an error may pass by itself. */
	revokeAppleAccess: (proof: OfUser & AppleProof) => Promise<AppleAccess>;
	/** Ends sign-ins the method keeps beside the sessions. The person must still be able to sign in, to restore the account. */
	signOut: (user: OfUser) => Promise<void>;
};

/** What an invitation mail says. */
export type InvitationMail = {
	expiresInDays: number;
	inviterName: string;
	to: string;
	/** Secret: it may reach the mail, never a log. */
	token: string;
	/** Who invites, for the log, where the address must not appear. */
	userId: string;
	workspaceName: string;
};

/** Returns at once and never throws. A method without mail has none, and the link is only copied. */
export type SendInvitation = (invitation: InvitationMail) => void;

/** A sign-in method with whatever it keeps running, such as a mail queue. */
export type StartedSignIn = SignInMethod & {
	accounts: SignInAccounts;
	getHealthData: GetHealthData;
	sendInvitation?: SendInvitation;
	stop: () => Promise<void>;
};

/** What `main.ts` hands to every method's `startSignIn`; a method reads what it needs. */
export type StartSignInParams<TConfig> = {
	appName: string;
	baseURL: string;
	config: TConfig;
	logger: typeof log;
	rateLimiter: RateLimiter;
	/** `false` for a job that only needs the accounts: no mail server or queue is connected. */
	sendsMail?: boolean;
};
