/**
 * The identity a verified token resolves to. Deliberately minimal — an id and a flat list of
 * role strings — so any token issuer (self-rolled, Auth0, Clerk, Cognito, Firebase, ...) can be
 * adapted to it without the rest of the stack knowing which one is in play.
 */
export type Principal = {
	id: string;
	roles: string[];
};

/**
 * The seam every concrete auth mechanism implements. `requireRole`/`createAuthenticateMiddleware`
 * depend only on this contract, never on a specific provider.
 */
export type AuthProvider = {
	verifyToken: (token: string) => Promise<Principal> | Principal;
};
