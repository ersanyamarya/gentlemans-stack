import type { Principal } from "./provider";

export type DevAuthProviderConfig = {
	/** Roles granted to every request. Defaults to `["admin"]` — permissive by design. */
	roles?: string[];
};

/**
 * A permissive, local/test-friendly `AuthProvider`: trusts whatever bearer token is sent as the principal's id and grants
 * it a fixed set of roles, with no claims, without verifying anything. This is the default a freshly generated service wires
 * up — swapping to `createJwtAuthProvider` is a one-line change once a project is ready for real auth.
 *
 * Typed as a one-argument `verifyToken` that always returns a `Principal`, so a service can wrap it directly; it still fits
 * any `AuthProvider` slot.
 */
export const createDevAuthProvider = (config: DevAuthProviderConfig = {}): { verifyToken: (token: string) => Principal } => {
	const roles = config.roles ?? ["admin"];

	return {
		verifyToken: (token) => ({ claims: {}, id: token || "dev-user", roles }),
	};
};
