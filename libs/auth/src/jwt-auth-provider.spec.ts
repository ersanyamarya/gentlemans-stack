import { SignJWT } from "jose";
import { describe, expect, it } from "vitest";
import { createDevAuthProvider } from "./dev-auth-provider";
import { createJwtAuthProvider } from "./jwt-auth-provider";

// Test-only secret: never a real signing key.
const SECRET = "test-only-secret-at-least-32-bytes-long";

const sign = (claims: Record<string, unknown>, { expiresIn = "5m", secret = SECRET } = {}) =>
	new SignJWT(claims)
		.setProtectedHeader({ alg: "HS256" })
		.setSubject("user-1")
		.setIssuer("https://issuer.test")
		.setAudience("app")
		.setExpirationTime(expiresIn)
		.sign(new TextEncoder().encode(secret));

const provider = createJwtAuthProvider({ audience: "app", issuer: "https://issuer.test", secret: SECRET });

describe("createJwtAuthProvider", () => {
	it("requires a secret or a JWKS URL", () => {
		expect(() => createJwtAuthProvider({})).toThrow("exactly one of `secret` or `jwksUrl`");
	});

	it("resolves a valid token to its subject, roles and OIDC profile claims", async () => {
		const token = await sign({ email: "ada@example.test", name: "Ada", picture: "https://img.test/a.png", roles: ["admin"] });

		await expect(provider.verifyToken(token)).resolves.toEqual({
			claims: { email: "ada@example.test", name: "Ada", picture: "https://img.test/a.png" },
			id: "user-1",
			roles: ["admin"],
		});
	});

	it("leaves out profile claims the token lacks or carries as non-strings", async () => {
		const token = await sign({ name: 42, roles: [] });

		await expect(provider.verifyToken(token)).resolves.toMatchObject({ claims: {} });
	});

	it("reads roles from the configured claim and drops non-string entries", async () => {
		const custom = createJwtAuthProvider({ rolesClaim: "groups", secret: SECRET });
		const token = await sign({ groups: ["editor", 7] });

		await expect(custom.verifyToken(token)).resolves.toMatchObject({ roles: ["editor"] });
	});

	it("gives an empty roles list when the roles claim is missing or malformed", async () => {
		await expect(provider.verifyToken(await sign({ roles: "admin" }))).resolves.toMatchObject({ roles: [] });
		await expect(provider.verifyToken(await sign({}))).resolves.toMatchObject({ roles: [] });
	});

	it("rejects an expired token", async () => {
		const token = await sign({}, { expiresIn: "-1m" });

		await expect(provider.verifyToken(token)).rejects.toThrow();
	});

	it("rejects a token signed with another secret", async () => {
		const token = await sign({}, { secret: "another-test-only-secret-32-bytes-x" });

		await expect(provider.verifyToken(token)).rejects.toThrow();
	});
});

describe("createDevAuthProvider", () => {
	it("trusts the token as the principal id and grants admin by default", () => {
		expect(createDevAuthProvider().verifyToken("user-9")).toEqual({ claims: {}, id: "user-9", roles: ["admin"] });
	});

	it("falls back to dev-user for an empty token and uses the configured roles", () => {
		expect(createDevAuthProvider({ roles: ["viewer"] }).verifyToken("")).toEqual({ claims: {}, id: "dev-user", roles: ["viewer"] });
	});
});
