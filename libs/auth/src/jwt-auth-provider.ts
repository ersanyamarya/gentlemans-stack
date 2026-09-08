import { createRemoteJWKSet, type JWTVerifyGetKey, type JWTVerifyOptions, jwtVerify } from "jose";
import type { AuthProvider, Principal } from "./provider";

export type JwtAuthProviderConfig = {
	/** Expected `aud` claim. Omit to skip audience verification. */
	audience?: string;
	/** Expected `iss` claim. Omit to skip issuer verification. */
	issuer?: string;
	/** HS256 shared secret. Provide exactly one of `secret` or `jwksUrl`. */
	secret?: string;
	/** RS256 (or other asymmetric-algorithm) remote JWKS endpoint. Provide exactly one of `secret` or `jwksUrl`. */
	jwksUrl?: string;
	/** Claim carrying the caller's roles, expected to be a string array. Defaults to `"roles"`. */
	rolesClaim?: string;
};

/**
 * The one real, working `AuthProvider` adapter this boilerplate ships: verifies a standard signed
 * JWT (HS256 via a shared secret, or any asymmetric algorithm via a remote JWKS URL). Any token
 * issuer that speaks JWT — self-rolled, Auth0, Clerk, Cognito, Firebase, ... — works against this,
 * so it demonstrates a genuine adapter without coupling the boilerplate to a specific vendor.
 */
export const createJwtAuthProvider = (config: JwtAuthProviderConfig): AuthProvider => {
	if (!(config.secret || config.jwksUrl)) {
		throw new Error("createJwtAuthProvider requires exactly one of `secret` or `jwksUrl`");
	}

	const rolesClaim = config.rolesClaim ?? "roles";
	const verifyOptions: JWTVerifyOptions = { audience: config.audience, issuer: config.issuer };
	const key: JWTVerifyGetKey | Uint8Array = config.jwksUrl
		? createRemoteJWKSet(new URL(config.jwksUrl))
		: new TextEncoder().encode(config.secret);

	return {
		verifyToken: async (token): Promise<Principal> => {
			const { payload } = await jwtVerify(token, key, verifyOptions);
			const rawRoles = payload[rolesClaim];
			const roles = Array.isArray(rawRoles) ? rawRoles.filter((role): role is string => typeof role === "string") : [];
			const id = typeof payload.sub === "string" ? payload.sub : "";

			return { id, roles };
		},
	};
};
