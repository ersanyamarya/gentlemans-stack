import { describe, expect, it, vi } from "vitest";
import type { AuthProvider, Principal } from "./provider";
import { createAuthProviderChain } from "./provider-chain";

const principal = (id: string): Principal => ({ claims: {}, id, roles: [] });
const request = { context: {}, procedure: {} };

describe("createAuthProviderChain", () => {
	it("resolves with the first provider that returns a principal and skips the rest", async () => {
		const second = vi.fn(() => principal("second"));
		const chain = createAuthProviderChain([{ verifyToken: () => principal("first") }, { verifyToken: second }]);

		await expect(chain.verifyToken("token", request)).resolves.toEqual(principal("first"));
		expect(second).not.toHaveBeenCalled();
	});

	it("passes a token on when a provider returns undefined, and calls the next one once", async () => {
		const fallback = vi.fn(async () => principal("second"));
		const chain = createAuthProviderChain([{ verifyToken: () => undefined }, { verifyToken: fallback }]);

		await expect(chain.verifyToken("token", request)).resolves.toEqual(principal("second"));
		expect(fallback).toHaveBeenCalledTimes(1);
	});

	it("resolves undefined when no provider claims the token", async () => {
		const chain = createAuthProviderChain([{ verifyToken: () => undefined }, { verifyToken: () => undefined }]);

		await expect(chain.verifyToken("token", request)).resolves.toBeUndefined();
	});

	it("stops at a provider that throws and never calls the providers after it", async () => {
		const later = vi.fn(() => principal("later"));
		const failure = new Error("token rejected");
		const chain = createAuthProviderChain([
			{
				verifyToken: () => {
					throw failure;
				},
			},
			{ verifyToken: later },
		]);

		await expect(chain.verifyToken("token", request)).rejects.toBe(failure);
		expect(later).not.toHaveBeenCalled();
	});

	it("hands every provider the same token and request", async () => {
		const seen: unknown[] = [];
		const provider: AuthProvider<{ id: string }> = {
			verifyToken: (token, received) => {
				seen.push([token, received]);
			},
		};
		const authRequest = { context: { id: "ctx" }, procedure: { name: "proc" } };

		await createAuthProviderChain([provider, provider]).verifyToken("abc", authRequest);

		expect(seen).toEqual([
			["abc", authRequest],
			["abc", authRequest],
		]);
	});
});
