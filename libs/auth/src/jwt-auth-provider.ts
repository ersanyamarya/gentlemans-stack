import type { JWTVerifyGetKey, JWTVerifyOptions } from "jose";
import { createRemoteJWKSet, jwtVerify } from "jose";
import type { Principal } from "./provider";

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

/** The standard OIDC profile claims a JWT principal carries, each present only when the token has it as a string. */
export type JwtProfileClaims = {
	email?: string;
	name?: string;
	picture?: string;
};

/**
 * Verifies a standard signed JWT (HS256 via a shared secret, or any asymmetric algorithm via a remote JWKS URL). Any token
 * issuer that speaks JWT — self-rolled, Auth0, Clerk, Cognito, Firebase, ... — works against this, so the stack ships a
 * genuine adapter without coupling to a vendor. The principal's `id` is `sub`, its roles come from `rolesClaim`, and its
 * claims are the token's OIDC profile (`email`, `name`, `picture`).
 *
 * Typed as a one-argument `verifyToken` that always resolves a `Principal` (it throws on a bad token), so a vendor provider
 * can wrap it; it still fits any `AuthProvider` slot.
 */
export const createJwtAuthProvider = (
	config: JwtAuthProviderConfig
): { verifyToken: (token: string) => Promise<Principal<JwtProfileClaims>> } => {
	if (!(config.secret || config.jwksUrl)) {
		throw new Error("createJwtAuthProvider requires exactly one of `secret` or `jwksUrl`");
	}

	const rolesClaim = config.rolesClaim ?? "roles";
	const verifyOptions: JWTVerifyOptions = { audience: config.audience, issuer: config.issuer };
	const key: JWTVerifyGetKey | Uint8Array = config.jwksUrl
		? createRemoteJWKSet(new URL(config.jwksUrl))
		: new TextEncoder().encode(config.secret);

	return {
		verifyToken: async (token) => {
			const { payload } = await jwtVerify(token, key, verifyOptions);
			const rawRoles = payload[rolesClaim];
			const roles = Array.isArray(rawRoles) ? rawRoles.filter((role): role is string => typeof role === "string") : [];
			const id = typeof payload.sub === "string" ? payload.sub : "";
			const claims: JwtProfileClaims = {
				...(typeof payload.email === "string" && { email: payload.email }),
				...(typeof payload.name === "string" && { name: payload.name }),
				...(typeof payload.picture === "string" && { picture: payload.picture }),
			};

			return { claims, id, roles };
		},
	};
};
