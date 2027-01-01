import { createHash } from "node:crypto";
import type { BetterAuthPlugin } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import type { Auth } from "firebase-admin/auth";
import { decodeJwt } from "jose";
import type { FirebaseSignInLogger } from "./errors";
import { firebaseErrorCode } from "./errors";

/** `providerId` of the `account` rows that link a user to a Firebase uid. */
export const PROVIDER_ID = "firebase";

type FirebaseSessionGuardDeps = {
	firebaseAuth: Pick<Auth, "getUser">;
	logger: FirebaseSignInLogger;
	signInPaths: readonly string[];
};

/** The claims of the request's ID token. Only for database hooks, which run after the token gate verified that same token. */
const verifiedClaims = (body: { idToken: string }) => {
	const { email, sub } = decodeJwt<{ email: string }>(body.idToken);
	return { email, uid: sub as string };
};

/**
 * The same row id for the same Firebase user. The database has no unique index on it, and two first sign-ins at once would each
 * add a row, after which Better Auth refuses that person for good. With one id the second insert fails instead.
 */
const accountRowId = (uid: string) => createHash("sha256").update(uid).digest("hex").slice(0, 24);

/**
 * What a Firebase sign-in must do around the plugin's own work. Every step runs before the session is written and refuses the
 * sign-in when it fails, so a failure never leaves a session behind.
 */
export const createFirebaseSessionGuard = ({ firebaseAuth, logger, signInPaths }: FirebaseSessionGuardDeps) => {
	const unavailable = (step: string, error: unknown) => {
		logger.error({ code: firebaseErrorCode(error), message: "Firebase sign-in stopped", step });
		return new APIError("SERVICE_UNAVAILABLE", {
			code: "SIGN_IN_UNAVAILABLE",
			message: "Sign-in is not available right now. Try again.",
		});
	};

	/** The address a Firebase user has now, empty when they removed it, or undefined when that user is gone. */
	const currentEmail = async (uid: string): Promise<string | undefined> => {
		try {
			return (await firebaseAuth.getUser(uid)).email?.toLowerCase() ?? "";
		} catch (error) {
			if (firebaseErrorCode(error) === "auth/user-not-found") {
				return undefined;
			}
			throw unavailable("check_linked_account", error);
		}
	};

	/** When Firebase last invalidated the person's tokens, for example by a password reset. NaN, which no date is before, if never. */
	const tokensValidAfter = async (uid: string): Promise<number> =>
		Date.parse((await firebaseAuth.getUser(uid)).tokensValidAfterTime ?? "");

	return {
		hooks: {
			before: [
				{
					// The plugin reads the body without checking it, and a crash there would be printed outside our logger.
					handler: createAuthMiddleware((ctx) => {
						const idToken: unknown = ctx.body?.idToken;
						if (typeof idToken !== "string" || !idToken) {
							throw new APIError("BAD_REQUEST", { message: "idToken is required" });
						}
						return Promise.resolve();
					}),
					matcher: ({ path }) => signInPaths.includes(path as string),
				},
			],
		},
		id: "firebase-session-guard",
		init: () => ({
			options: {
				databaseHooks: {
					account: {
						create: {
							/**
							 * The plugin links a new Firebase user to an existing person by email. That person may have moved their Firebase
							 * account to another address since, and whoever owns the old address now must not get into it.
							 */
							before: async (account, ctx) => {
								// Only the plugin's sign-in adds Firebase rows, so the body holds the token the gate verified.
								if (!ctx || account.providerId !== PROVIDER_ID) {
									return;
								}
								const { email } = verifiedClaims(ctx.body);
								const linked = await ctx.context.internalAdapter.findAccounts(account.userId);
								for (const { accountId } of linked.filter(({ providerId }) => providerId === PROVIDER_ID)) {
									// biome-ignore lint/performance/noAwaitInLoops: a person has one linked account, rarely two
									const linkedEmail = await currentEmail(accountId);
									if (linkedEmail !== undefined && linkedEmail !== email.toLowerCase()) {
										logger.warn({ message: "Firebase sign-in refused", reason: "email_moved" });
										throw new APIError("CONFLICT", {
											code: "EMAIL_IN_USE",
											message: "This email address belongs to another account.",
										});
									}
								}
								// A stored ID token would be a working Firebase credential in the database, and nothing here reads it back.
								return { data: { id: accountRowId(account.accountId), idToken: null } };
							},
						},
						update: { before: () => Promise.resolve({ data: { idToken: null } }) },
					},
					session: {
						create: {
							/**
							 * Ends the person's sessions from before Firebase last invalidated their tokens. It runs before the new session
							 * exists, so it can never end that one.
							 */
							before: async (session, ctx) => {
								if (!(ctx && signInPaths.includes(ctx.path))) {
									return;
								}
								const { internalAdapter } = ctx.context;
								try {
									const sessions = await internalAdapter.listSessions(session.userId);
									if (sessions.length === 0) {
										return;
									}
									const validAfter = await tokensValidAfter(verifiedClaims(ctx.body).uid);
									// Firebase rounds down to the second, so a session from the reset's own second may be older than the reset.
									const ended = sessions.filter(({ createdAt }) => createdAt.getTime() < validAfter + 1000);
									if (ended.length > 0) {
										await internalAdapter.deleteSessions(ended.map(({ token }) => token));
										logger.info({ count: ended.length, message: "Ended sessions from before a Firebase token reset" });
									}
								} catch (error) {
									throw unavailable("end_old_sessions", error);
								}
							},
						},
					},
				},
			},
		}),
	} satisfies BetterAuthPlugin;
};
