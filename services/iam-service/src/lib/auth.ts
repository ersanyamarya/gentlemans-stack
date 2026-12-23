import { passkey } from "@better-auth/passkey";
import type { AuditEventInput } from "@gentlemans-stack/audit-model";
import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { admin, bearer, openAPI, twoFactor } from "better-auth/plugins";
import { createAccountAuditHook } from "./account-audit";
import type { AuthMailer } from "./email/auth-mailer";

type AdapterOptions = NonNullable<Parameters<typeof mongodbAdapter>[1]>;

/** The slice of the evlog logger the auth callbacks use. */
export type AuthLogger = {
	error?: (event: { message: string; [key: string]: unknown }) => void;
	info: (event: { message: string; [key: string]: unknown }) => void;
};

type SocialProviderCredentials = { clientId: string; clientSecret: string };

export type CreateIamAuthParams = {
	/** Where account events (sign-in, password, two-factor, passkey, sessions, deletion) are recorded. Off when omitted. */
	auditRepository?: { record: (event: AuditEventInput) => Promise<unknown> };
	/** Cookie name prefix, so this app's cookies never clash with another app on the same domain. */
	appName: string;
	/** Public URL of the auth endpoints' origin, for example `http://localhost:33001`. */
	baseURL: string;
	/** The client behind `db`. Passing it turns on transactions, so the MongoDB deployment must be a replica set. */
	client: NonNullable<AdapterOptions["client"]>;
	/** Seconds a browser request trusts the signed session cookie before re-reading the database. */
	cookieCacheSeconds: number;
	/** Header the client IP is read from for rate limiting. Only name one your edge overwrites; clients can set any other. */
	clientIpHeader?: string;
	/** Scope cookies to this parent domain so sibling subdomains share the session. Leave unset for a single host. */
	cookieDomain?: string;
	/** The database Better Auth owns. */
	db: Parameters<typeof mongodbAdapter>[0];
	logger: AuthLogger;
	/** Sends the password reset and verification mails. */
	mailer: Pick<AuthMailer, "send">;
	/** Relying-party ID for passkeys: the registrable domain the web app runs on. Defaults to the auth host name. */
	passkeyRpId?: string;
	/** Signing secret for session cookies. Env only, never logged. */
	secret: string;
	sessionExpiresDays: number;
	/** Account deletions per client IP per minute. The default (3) suits production; the e2e run raises it to clean up after itself. */
	deleteUserRateLimit?: number;
	/** Sign-ups per client IP per minute. The default (5) suits production; the e2e run raises it. */
	signUpRateLimit?: number;
	/** OAuth apps users can link in their account. A provider without credentials stays off. */
	socialProviders?: { discord?: SocialProviderCredentials; github?: SocialProviderCredentials };
	/** Proxy IPs or CIDRs that may append to a multi-hop `clientIpHeader`. */
	trustedProxies?: string[];
	/** Browser origins allowed to call the auth endpoints, for example the todo-ui origin. */
	trustedOrigins: string[];
};

const SECONDS_PER_DAY = 86_400;

/**
 * Builds the Better Auth instance. The adapter gets `client` as well as `db`, so its multi-document writes run in
 * transactions. That needs a replica set: the local infra runs a single-node one (`rs0`), and production must too.
 *
 * The mail callbacks hand over the token and return at once, so a slow mail server never shows that an account exists. Better
 * Auth's own `url` is not used: its verify link acts as soon as it is opened, which a mail scanner would do.
 */
export const createIamAuth = ({
	appName,
	auditRepository,
	baseURL,
	client,
	clientIpHeader,
	cookieCacheSeconds,
	cookieDomain,
	db,
	logger,
	mailer,
	passkeyRpId,
	secret,
	sessionExpiresDays,
	signUpRateLimit = 5,
	deleteUserRateLimit = 3,
	socialProviders,
	trustedOrigins,
	trustedProxies,
}: CreateIamAuthParams) => {
	// Late-bound so the hook can resolve a bearer token too: user hooks run before the bearer plugin rewrites it to a cookie.
	const sessionUserId = async (headers: Headers | undefined): Promise<string | undefined> =>
		headers ? (await auth.api.getSession({ headers }))?.user.id : undefined;
	const auth = betterAuth({
		account: { accountLinking: { enabled: true } },
		advanced: {
			cookiePrefix: appName,
			...(clientIpHeader ? { ipAddress: { ipAddressHeaders: [clientIpHeader], trustedProxies } } : {}),
			...(cookieDomain ? { crossSubDomainCookies: { domain: cookieDomain, enabled: true } } : {}),
		},
		appName,
		baseURL,
		database: mongodbAdapter(db, { client }),
		emailAndPassword: {
			enabled: true,
			// A reset often follows a stolen password, so whoever else is signed in has to sign in again.
			revokeSessionsOnPasswordReset: true,
			sendResetPassword: ({ token, user }) => {
				mailer.send({ kind: "resetPassword", name: user.name, to: user.email, token, userId: user.id });
				return Promise.resolve();
			},
		},
		emailVerification: {
			sendOnSignUp: true,
			sendVerificationEmail: ({ token, user }) => {
				mailer.send({ kind: "verifyEmail", name: user.name, to: user.email, token, userId: user.id });
				return Promise.resolve();
			},
		},
		hooks: {
			...(auditRepository
				? { after: createAccountAuditHook({ auditRepository, logger: { error: (event) => logger.error?.(event) } }) }
				: {}),
			// Better Auth already refuses an admin banning or removing themselves; changing their own role it allows.
			before: createAuthMiddleware(async (ctx) => {
				const changesRole =
					ctx.path === "/admin/set-role" || (ctx.path === "/admin/update-user" && ctx.body?.data?.role !== undefined);
				if (!changesRole) {
					return;
				}
				const userId = await sessionUserId(ctx.headers);
				if (userId && userId === ctx.body?.userId) {
					throw new APIError("BAD_REQUEST", { code: "CANNOT_CHANGE_OWN_ROLE", message: "You cannot change your own role" });
				}
			}),
		},
		plugins: [
			admin({
				adminRoles: ["admin"],
				// An admin may act as another user for an hour, never as another admin.
				allowImpersonatingAdmins: false,
				defaultRole: "user",
				impersonationSessionDuration: 60 * 60,
			}),
			bearer(),
			openAPI({ disableDefaultReference: true }),
			passkey({ rpID: passkeyRpId ?? new URL(baseURL).hostname, rpName: appName }),
			twoFactor({ issuer: appName }),
		],
		rateLimit: {
			customRules: {
				"/admin/ban-user": { max: 10, window: 60 },
				"/admin/create-user": { max: 10, window: 60 },
				"/admin/impersonate-user": { max: 10, window: 60 },
				"/admin/remove-user": { max: 10, window: 60 },
				"/admin/set-user-password": { max: 5, window: 60 },
				"/change-password": { max: 5, window: 60 },
				"/delete-user": { max: deleteUserRateLimit, window: 60 },
				"/get-session": { max: 300, window: 60 },
				"/request-password-reset": { max: 3, window: 60 },
				"/reset-password": { max: 3, window: 60 },
				"/sign-in/email": { max: 5, window: 60 },
				"/sign-up/email": { max: signUpRateLimit, window: 60 },
				"/two-factor/verify-totp": { max: 5, window: 60 },
			},
			enabled: true,
			storage: "database",
		},
		secret,
		session: {
			cookieCache: { enabled: true, maxAge: cookieCacheSeconds },
			expiresIn: sessionExpiresDays * SECONDS_PER_DAY,
		},
		socialProviders: {
			...(socialProviders?.discord ? { discord: socialProviders.discord } : {}),
			...(socialProviders?.github ? { github: socialProviders.github } : {}),
		},
		trustedOrigins,
		user: { changeEmail: { enabled: true }, deleteUser: { enabled: true } },
	});
	return auth;
};

export type IamAuth = ReturnType<typeof createIamAuth>;
