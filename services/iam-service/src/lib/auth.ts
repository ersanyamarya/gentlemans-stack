import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { admin, bearer, openAPI } from "better-auth/plugins";

type AdapterOptions = NonNullable<Parameters<typeof mongodbAdapter>[1]>;

/** The slice of the evlog logger the auth callbacks use. */
export type AuthLogger = { info: (event: { message: string; [key: string]: unknown }) => void };

export type CreateIamAuthParams = {
	/** Cookie name prefix, so this app's cookies never clash with another app on the same domain. */
	appName: string;
	/** Public URL of the auth endpoints' origin, for example `http://localhost:3001`. */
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
	/** Signing secret for session cookies. Env only, never logged. */
	secret: string;
	sessionExpiresDays: number;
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
 * Mail callbacks only log the event and the user id: the token and URL are credentials and never reach a log line.
 */
export const createIamAuth = ({
	appName,
	baseURL,
	client,
	clientIpHeader,
	cookieCacheSeconds,
	cookieDomain,
	db,
	logger,
	secret,
	sessionExpiresDays,
	trustedOrigins,
	trustedProxies,
}: CreateIamAuthParams) =>
	betterAuth({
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
			sendResetPassword: ({ user }) => {
				logger.info({ event: "password-reset-requested", message: "Password reset email would be sent.", userId: user.id });
				return Promise.resolve();
			},
		},
		emailVerification: {
			sendVerificationEmail: ({ user }) => {
				logger.info({ event: "email-verification-requested", message: "Verification email would be sent.", userId: user.id });
				return Promise.resolve();
			},
		},
		plugins: [admin({ adminRoles: ["admin"], defaultRole: "user" }), bearer(), openAPI({ disableDefaultReference: true })],
		rateLimit: {
			customRules: {
				"/get-session": { max: 300, window: 60 },
				"/request-password-reset": { max: 3, window: 60 },
				"/reset-password": { max: 3, window: 60 },
				"/sign-in/email": { max: 5, window: 60 },
				"/sign-up/email": { max: 5, window: 60 },
			},
			enabled: true,
			storage: "database",
		},
		secret,
		session: {
			cookieCache: { enabled: true, maxAge: cookieCacheSeconds },
			expiresIn: sessionExpiresDays * SECONDS_PER_DAY,
		},
		trustedOrigins,
	});

export type IamAuth = ReturnType<typeof createIamAuth>;
