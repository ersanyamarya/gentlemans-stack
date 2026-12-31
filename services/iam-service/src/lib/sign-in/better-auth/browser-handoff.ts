import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type { BetterAuthPlugin } from "better-auth";
import { APIError, addOAuthServerContext, createAuthEndpoint, createAuthMiddleware, getOAuthState } from "better-auth/api";
import { parseUserOutput } from "better-auth/db";
import { generateIdTokenNonce, generateState, getOAuthCallbackPath } from "better-auth/oauth2";
import { z } from "zod";

/** A SHA-256 hash as base64url. */
const CHALLENGE = /^[\w-]{43}$/u;
const CODE_LIFETIME_MS = 60_000;
/** The key under which a handoff rides in the OAuth state. */
const STATE_KEY = "browserHandoff";
const WEB_PROTOCOLS = new Set(["http:", "https:"]);

const handoffSchema = z.object({ challenge: z.string(), returnTo: z.string() });
const grantSchema = z.object({ challenge: z.string(), userId: z.string() });

const hash = (value: string) => createHash("sha256").update(value).digest("base64url");
const codeIdentifier = (code: string) => `browser-handoff:${hash(code)}`;

/**
 * An address the browser may return to: in the form a URL parser gives back, with nothing after the path. An app's own scheme
 * needs a dot (RFC 8252, 7.1), which also keeps out `javascript:` and `data:`.
 */
export const isReturnAddress = (value: string) => {
	if (!URL.canParse(value) || value.includes("?") || value.includes("#")) {
		return false;
	}
	const { href, protocol } = new URL(value);
	return href === value && (WEB_PROTOCOLS.has(protocol) || protocol.includes("."));
};

/**
 * Signs an app in through the browser, for providers that give it no ID token.
 *
 * 1. The app makes a random secret and opens `start` in the browser with the secret's SHA-256 hash, a provider and its own address.
 * 2. Better Auth runs its normal flow there, held to that browser by its state cookie.
 * 3. The callback goes back to the app with a code after `#`, which browsers send to no server. The browser keeps no session.
 * 4. The app trades the code and the secret for a session at `exchange`. One try, right or wrong, uses the code up.
 *
 * Another app can claim the same scheme and see the code, but not the secret. It can also start a handoff of its own, which only
 * an `https` address that the system ties to one app prevents (RFC 8252, 8.6).
 */
export const createBrowserHandoff = ({ returnAddresses }: { returnAddresses: string[] }) =>
	({
		endpoints: {
			exchangeBrowserHandoff: createAuthEndpoint(
				"/browser-handoff/exchange",
				{
					body: z.object({
						code: z.string().meta({ description: "The code from the return address" }),
						secret: z.string().meta({ description: "The secret whose hash the app gave to start" }),
					}),
					metadata: {
						openapi: {
							description: "Trade the code of a browser sign-in for a session",
							operationId: "exchangeBrowserHandoff",
							responses: {
								"200": {
									content: {
										"application/json": {
											schema: {
												properties: {
													token: { type: "string" },
													user: { $ref: "#/components/schemas/User", type: "object" },
												},
												required: ["token", "user"],
												type: "object",
											},
										},
									},
									description: "The new session's token, also in the `set-auth-token` header",
								},
							},
						},
					},
					method: "POST",
				},
				async (ctx) => {
					const { internalAdapter } = ctx.context;
					const stored = await internalAdapter.consumeVerificationValue(codeIdentifier(ctx.body.code));
					const grant = stored && grantSchema.parse(JSON.parse(stored.value));
					const user =
						grant && timingSafeEqual(Buffer.from(hash(ctx.body.secret)), Buffer.from(grant.challenge))
							? await internalAdapter.findUserById(grant.userId)
							: null;
					// One answer for every reason, so it tells nothing about a code.
					if (!user) {
						throw new APIError("UNAUTHORIZED", { code: "INVALID_HANDOFF", message: "This sign-in is no longer valid" });
					}
					const session = await internalAdapter.createSession(user.id);
					// No cookie: a page that posts its own code here must not be able to sign a browser in.
					ctx.setHeader("set-auth-token", session.token);
					ctx.setHeader("access-control-expose-headers", "set-auth-token");
					return ctx.json({ token: session.token, user: parseUserOutput(ctx.context.options, user) });
				}
			),
			startBrowserHandoff: createAuthEndpoint(
				"/browser-handoff/start",
				{
					// Opened by a browser, so Better Auth's typed client has no method for it.
					metadata: { scope: "server" as const },
					method: "GET",
					query: z.object({
						challenge: z.string().regex(CHALLENGE),
						provider: z.string(),
						returnTo: z.string(),
					}),
				},
				async (ctx) => {
					const { challenge, provider: providerId, returnTo } = ctx.query;
					if (!returnAddresses.includes(returnTo)) {
						throw new APIError("FORBIDDEN", { code: "RETURN_ADDRESS_NOT_ALLOWED", message: "This return address is not allowed" });
					}
					const provider = ctx.context.socialProviders.find(({ id }) => id === providerId);
					if (!provider) {
						throw new APIError("NOT_FOUND", { code: "PROVIDER_NOT_FOUND", message: "This provider is not set up" });
					}
					// Server context, because a caller of Better Auth's own routes can put anything in the rest of the state.
					await addOAuthServerContext({ [STATE_KEY]: { challenge, returnTo } });
					const idTokenNonce = generateIdTokenNonce(provider);
					const { codeVerifier, state } = await generateState(
						{ ...ctx, body: { callbackURL: returnTo, errorCallbackURL: returnTo } },
						{ idTokenNonce }
					);
					const url = await provider.createAuthorizationURL({
						codeVerifier,
						idTokenNonce,
						redirectURI: `${ctx.context.baseURL}${getOAuthCallbackPath(provider)}`,
						state,
					});
					throw ctx.redirect(url.toString());
				}
			),
		},
		hooks: {
			after: [
				{
					handler: createAuthMiddleware(async (ctx) => {
						const { internalAdapter, newSession, responseHeaders } = ctx.context;
						const location = responseHeaders?.get("location");
						if (!(responseHeaders && location)) {
							return;
						}
						const handoff = handoffSchema.safeParse((await getOAuthState())?.serverContext?.[STATE_KEY]).data;
						// A state that has run out or belongs to another browser is not read, but Better Auth still returns to its address.
						const returnTo = handoff?.returnTo ?? returnAddresses.find((address) => location.startsWith(`${address}?`));
						if (!returnTo) {
							return;
						}
						if (!(handoff && newSession)) {
							const error = new URL(location).searchParams.get("error") ?? "unknown";
							throw ctx.redirect(`${returnTo}#${new URLSearchParams({ error })}`);
						}
						// The app gets a session of its own at the exchange. This one ends here, and its token never reaches the browser.
						await internalAdapter.deleteSession(newSession.session.token);
						const stateCookie = ctx.context.createAuthCookie("state").name;
						const cookies = responseHeaders.getSetCookie().filter((cookie) => cookie.startsWith(`${stateCookie}=`));
						responseHeaders.delete("set-auth-token");
						responseHeaders.delete("set-cookie");
						for (const cookie of cookies) {
							responseHeaders.append("set-cookie", cookie);
						}
						const code = randomBytes(32).toString("base64url");
						await internalAdapter.createVerificationValue({
							expiresAt: new Date(Date.now() + CODE_LIFETIME_MS),
							identifier: codeIdentifier(code),
							value: JSON.stringify({ challenge: handoff.challenge, userId: newSession.user.id }),
						});
						throw ctx.redirect(`${returnTo}#${new URLSearchParams({ code })}`);
					}),
					matcher: ({ path }) => path === "/callback/:id",
				},
			],
		},
		id: "browser-handoff",
	}) satisfies BetterAuthPlugin;
