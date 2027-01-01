import type { AuditEventInput } from "@gentlemans-stack/audit-model";
import { USER_NAME_MAX_LENGTH } from "@gentlemans-stack/workspace-model";
import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { admin, bearer, openAPI } from "better-auth/plugins";
import { createAccountAuditHook } from "./account-audit";
import type { AccountGateDeps } from "./account-gate";
import { createAccountGate, DELETE_USER_PATH } from "./account-gate";
import type { SignInMethod } from "./sign-in/types";

type AdapterOptions = NonNullable<Parameters<typeof mongodbAdapter>[1]>;

/** The slice of the evlog logger the auth callbacks use. */
export type AuthLogger = {
	error?: (event: { message: string; [key: string]: unknown }) => void;
	info: (event: { message: string; [key: string]: unknown }) => void;
};

export type CreateIamAuthParams = {
	/** Keeps deleted accounts out. Only a test that deletes none leaves it away. */
	accountGate?: AccountGateDeps;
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
	/** Signing secret for session cookies. Env only, never logged. */
	secret: string;
	sessionExpiresDays: number;
	/** How people prove who they are. */
	signIn: SignInMethod;
	/** Proxy IPs or CIDRs that may append to the header the client IP is read from (`x-forwarded-for` unless `clientIpHeader` is set). */
	trustedProxies?: string[];
	/** Browser origins allowed to call the auth endpoints, for example the todo-ui origin. */
	trustedOrigins: string[];
};

/** Spelled out, because the instance's own type depends on the hooks that read this. */
type CurrentSession = { session: { impersonatedBy?: string | null }; user: { id: string } };

const SECONDS_PER_DAY = 86_400;
/** Better Auth limits neither, on sign-up, profile and admin calls alike. */
const PROFILE_MAX_LENGTHS = { image: 2048, name: USER_NAME_MAX_LENGTH };

/**
 * Builds the Better Auth instance around a sign-in method. The adapter gets `client` as well as `db`, so its multi-document writes run in
 * transactions. That needs a replica set: the local infra runs a single-node one (`rs0`), and production must too.
 */
export const createIamAuth = ({
	accountGate,
	appName,
	auditRepository,
	baseURL,
	client,
	clientIpHeader,
	cookieCacheSeconds,
	cookieDomain,
	db,
	logger,
	secret,
	sessionExpiresDays,
	signIn,
	trustedOrigins,
	trustedProxies,
}: CreateIamAuthParams) => {
	// Late-bound so the hook can resolve a bearer token too: user hooks run before the bearer plugin rewrites it to a cookie.
	const currentSession = async (headers: Headers | undefined): Promise<CurrentSession | null> =>
		headers ? await auth.api.getSession({ headers }) : null;
	const auth = betterAuth({
		...signIn.options,
		disabledPaths: [...(signIn.options.disabledPaths ?? []), ...(accountGate?.restorable ? [DELETE_USER_PATH] : [])],
		advanced: {
			cookiePrefix: appName,
			ipAddress: {
				...(clientIpHeader ? { ipAddressHeaders: [clientIpHeader] } : {}),
				...(trustedProxies ? { trustedProxies } : {}),
			},
			...(cookieDomain ? { crossSubDomainCookies: { domain: cookieDomain, enabled: true } } : {}),
		},
		appName,
		baseURL,
		database: mongodbAdapter(db, { client }),
		hooks: {
			...(auditRepository
				? {
						after: createAccountAuditHook({
							auditRepository,
							logger: { error: (event) => logger.error?.(event) },
							signInPaths: signIn.signInPaths,
						}),
					}
				: {}),
			// Refuses overlong profile text. Better Auth already refuses an admin banning or removing themselves; changing their own role it allows.
			before: createAuthMiddleware(async (ctx) => {
				const tooLong = Object.entries(PROFILE_MAX_LENGTHS).find(([field, max]) =>
					[ctx.body?.[field], ctx.body?.data?.[field]].some((value) => typeof value === "string" && value.length > max)
				);
				if (tooLong) {
					const [field, max] = tooLong;
					throw new APIError("BAD_REQUEST", { code: "TEXT_TOO_LONG", message: `${field} must be at most ${max} characters` });
				}
				const changesRole =
					ctx.path === "/admin/set-role" || (ctx.path === "/admin/update-user" && ctx.body?.data?.role !== undefined);
				if (!changesRole) {
					return;
				}
				const userId = (await currentSession(ctx.headers))?.user.id;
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
			...signIn.plugins,
			...(accountGate
				? [
						createAccountGate({
							...accountGate,
							isImpersonating: async (headers) => Boolean((await currentSession(headers))?.session.impersonatedBy),
						}),
					]
				: []),
		],
		rateLimit: {
			customRules: {
				"/admin/ban-user": { max: 10, window: 60 },
				"/admin/create-user": { max: 10, window: 60 },
				"/admin/impersonate-user": { max: 10, window: 60 },
				"/admin/remove-user": { max: 10, window: 60 },
				"/admin/set-user-password": { max: 5, window: 60 },
				// Limited per session instead (session-check-limit.ts): servers ask for many people from one address.
				"/get-session": false,
				...signIn.rateLimits,
			},
			enabled: true,
			storage: "database",
		},
		secret,
		session: {
			cookieCache: { enabled: true, maxAge: cookieCacheSeconds },
			expiresIn: sessionExpiresDays * SECONDS_PER_DAY,
		},
		trustedOrigins: [...trustedOrigins, ...(signIn.trustedOrigins ?? [])],
	});
	return auth;
};

export type IamAuth = ReturnType<typeof createIamAuth>;
