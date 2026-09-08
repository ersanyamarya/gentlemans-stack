import type { AuthProvider } from "./provider";

export type DevAuthProviderConfig = {
	/** Roles granted to every request. Defaults to `["admin"]` — permissive by design. */
	roles?: string[];
};

/**
 * A permissive, local/test-friendly `AuthProvider`: trusts whatever bearer token is sent as the
 * principal's id and grants it a fixed set of roles, without verifying anything. This is the
 * default a freshly generated service wires up — swapping to `createJwtAuthProvider` is a
 * one-line change once a project is ready for real auth, not something forced up front.
 */
export const createDevAuthProvider = (config: DevAuthProviderConfig = {}): AuthProvider => {
	const roles = config.roles ?? ["admin"];

	return {
		verifyToken: (token) => ({ id: token || "dev-user", roles }),
	};
};
