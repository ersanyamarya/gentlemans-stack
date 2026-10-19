import type { AuthProvider, Principal } from "./provider";

/**
 * Tries each provider in order and resolves the token with the first one that returns a `Principal`. A provider that
 * returns `undefined` passes the token on. A provider that throws stops the chain, so a token it rejects is never
 * handed to a later provider.
 */
export const createAuthProviderChain = <TContext = unknown, TClaims = Record<string, unknown>>(
	providers: AuthProvider<TContext, TClaims>[]
): AuthProvider<TContext, TClaims> => ({
	verifyToken: async (token, request): Promise<Principal<TClaims> | undefined> => {
		for (const provider of providers) {
			// biome-ignore lint/performance/noAwaitInLoops: providers run in order, so the first one that claims the token wins
			const principal = await provider.verifyToken(token, request);
			if (principal) {
				return principal;
			}
		}
		return undefined;
	},
});
