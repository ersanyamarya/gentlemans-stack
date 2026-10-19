/**
 * The identity a verified token resolves to. `id` and `roles` are the minimal shared part, so any token issuer
 * (self-rolled, Auth0, Clerk, Cognito, Firebase, ...) can be adapted to it. `claims` carries whatever a service needs
 * beyond that, typed by the service that builds the provider chain.
 */
export type Principal<TClaims = Record<string, unknown>> = {
	claims: TClaims;
	id: string;
	roles: string[];
};

/** What a provider may look at besides the token: the request context and the procedure being called (for its metadata). */
export type AuthRequest<TContext = unknown> = {
	context: TContext;
	procedure: unknown;
};

/**
 * The seam every concrete auth mechanism implements. `authenticateRequest`, `createAuthenticateMiddleware` and
 * `createAuthProviderChain` depend only on this contract, never on a specific provider.
 *
 * Return `undefined` when this provider does not handle the token, so the next provider in a chain gets it. Throw when the
 * provider handles the token and rejects it.
 */
export type AuthProvider<TContext = unknown, TClaims = Record<string, unknown>> = {
	verifyToken: (
		token: string,
		request: AuthRequest<TContext>
	) => Promise<Principal<TClaims> | undefined> | Principal<TClaims> | undefined;
};
